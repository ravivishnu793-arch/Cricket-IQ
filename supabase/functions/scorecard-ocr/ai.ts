// Provider-agnostic AI helper (Gemini free tier or Anthropic). Pure: no Deno APIs, so it is unit-testable.
// Secrets: GEMINI_API_KEY (free key from Google AI Studio) and/or ANTHROPIC_API_KEY.
// If both exist, Gemini is used unless AI_PROVIDER=anthropic.
// Optional: GEMINI_MODEL (first choice), GEMINI_FALLBACK_MODELS (comma list tried when a model is overloaded,
// missing or out of quota; set it to an empty value to disable fallbacks).

export type Provider = "gemini" | "anthropic";
export interface AiConfig { provider: Provider; key: string; model: string; models: string[] }
export type AiPart = { text: string } | { mime: string; base64: string };
export interface Chat { role: "user" | "assistant"; content: string }

export class AiError extends Error {
  constructor(message: string, public status = 502) { super(message); }
}

const DEFAULT_GEMINI = "gemini-flash-latest";
const DEFAULT_FALLBACKS = "gemini-flash-lite-latest,gemini-2.5-flash";

export function pickProvider(get: (k: string) => string | undefined, a: { modelVar: string; defaultModel: string }): AiConfig {
  const forced = get("AI_PROVIDER")?.trim().toLowerCase();
  const gem = get("GEMINI_API_KEY")?.trim(), ant = get("ANTHROPIC_API_KEY")?.trim();
  const provider: Provider | null = forced === "gemini" || forced === "anthropic" ? forced : gem ? "gemini" : ant ? "anthropic" : null;
  if (!provider) throw new AiError("No AI key is set. Add GEMINI_API_KEY (free) under Edge Functions → Secrets.", 500);
  const key = provider === "gemini" ? gem : ant;
  if (!key) throw new AiError(`${provider === "gemini" ? "GEMINI_API_KEY" : "ANTHROPIC_API_KEY"} secret is not set.`, 500);
  if (provider === "anthropic") {
    const model = get(a.modelVar)?.trim() || a.defaultModel;
    return { provider, key, model, models: [model] };
  }
  const model = get("GEMINI_MODEL")?.trim() || DEFAULT_GEMINI;
  const fb = get("GEMINI_FALLBACK_MODELS");
  const extra = (fb === undefined ? DEFAULT_FALLBACKS : fb).split(",").map((m) => m.trim()).filter(Boolean);
  return { provider, key, model, models: [...new Set([model, ...extra])] };
}

const GEMINI = "https://generativelanguage.googleapis.com/v1beta/models";

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const t = setTimeout(resolve, ms);
  signal?.addEventListener("abort", () => { clearTimeout(t); reject(new Error("aborted")); }, { once: true });
});

/** fetch() that gives up if the provider sends no response headers within `ms` (the body may then stream for longer). */
async function fetchTimed(url: string, init: RequestInit, outer: AbortSignal | undefined, ms: number): Promise<Response> {
  const ctl = new AbortController();
  const onAbort = () => ctl.abort();
  outer?.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } catch (e) {
    if (ctl.signal.aborted && !outer?.aborted) throw new AiError("The AI service didn’t respond in time. Please try again in a minute.", 504);
    throw e;
  } finally { clearTimeout(timer); }
}

/** POST with logging, a response-header timeout, and retries (default two) while the provider says it is overloaded (503). */
async function post(url: string, init: RequestInit, signal: AbortSignal | undefined, ms: number, label: string, waits: number[] = [800, 2000]): Promise<Response> {
  const t0 = Date.now();
  console.log(`[ai] ${label}: sending request`);
  let res = await fetchTimed(url, init, signal, ms);
  for (const wait of waits) {
    if (res.status !== 503) break;
    console.log(`[ai] ${label}: 503 overloaded, retrying in ${wait}ms`);
    await sleep(wait, signal);
    res = await fetchTimed(url, init, signal, ms);
  }
  console.log(`[ai] ${label}: response headers after ${Date.now() - t0}ms, status ${res.status}`);
  return res;
}

/** Try each Gemini model in order. Overloaded (503), unknown (404) or out-of-quota (429) models are skipped; quota is per model. */
async function geminiPost(cfg: AiConfig, suffix: string, body: string, signal: AbortSignal | undefined, ms: number): Promise<{ res: Response; used: AiConfig }> {
  let res!: Response, used = cfg;
  for (let i = 0; i < cfg.models.length; i++) {
    const last = i === cfg.models.length - 1;
    used = { ...cfg, model: cfg.models[i] };
    try {
      res = await post(`${GEMINI}/${used.model}${suffix}`,
        { method: "POST", headers: { "x-goog-api-key": cfg.key, "content-type": "application/json" }, body },
        signal, ms, `gemini ${used.model}`, last ? [800, 2000] : []);
    } catch (e) {
      if (e instanceof AiError && e.status === 504 && !last) { console.warn(`[ai] ${used.model} timed out; trying ${cfg.models[i + 1]}`); continue; }
      throw e;
    }
    if (res.ok) { if (i > 0) console.log(`[ai] answered by fallback model ${used.model}`); break; }
    if (!last && [503, 404, 429].includes(res.status)) {
      console.warn(`[ai] ${used.model} unavailable (${res.status}); trying ${cfg.models[i + 1]}`);
      await res.body?.cancel().catch(() => {});
      continue;
    }
    break;
  }
  return { res, used };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const geminiText = (j: any): string =>
  (j?.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought && typeof p.text === "string").map((p: any) => p.text).join("");

function emptyReason(j: any): string {
  if (j?.promptFeedback?.blockReason) return `The AI blocked this request (${j.promptFeedback.blockReason}). Try a different file.`;
  if (j?.candidates?.[0]?.finishReason === "MAX_TOKENS") return "The AI’s answer was cut off. Try a smaller or clearer file.";
  return "The AI returned no text. Please try again.";
}

async function failure(res: Response, cfg: AiConfig): Promise<AiError> {
  let detail = "";
  try { detail = String((await res.json())?.error?.message ?? ""); } catch { /* ignore */ }
  const s = res.status;
  console.error(`[ai] ${cfg.provider} ${cfg.model} -> ${s}: ${detail.slice(0, 300)}`); // visible in the function's Logs tab; never includes the key
  if (s === 503) return new AiError("The AI service is overloaded right now. Please try again in a minute.", 503);
  if (cfg.provider === "gemini") {
    if (s === 400 && /api key/i.test(detail)) return new AiError("The Gemini API key is not valid. Check the GEMINI_API_KEY secret.");
    if (s === 401 || s === 403) return new AiError("The Gemini API key was rejected, or isn’t allowed in your region.");
    if (s === 404) return new AiError(`Model “${cfg.model}” was not found. Set the GEMINI_MODEL secret to a current Flash model from Google AI Studio.`);
    if (s === 429) return new AiError("The free AI quota is used up for now. Try again in a minute, or tomorrow.", 429);
  } else {
    if (s === 401) return new AiError("The Anthropic API key was rejected.");
    if (s === 404) return new AiError(`Model “${cfg.model}” was not found. Set the model secret to one your account can use.`);
    if (s === 429) return new AiError("The AI provider is busy. Try again in a minute.", 429);
  }
  return new AiError(`AI provider error (${s}).`);
}

const anthropicBlock = (p: AiPart) =>
  "text" in p ? { type: "text", text: p.text }
    : p.mime === "application/pdf" ? { type: "document", source: { type: "base64", media_type: p.mime, data: p.base64 } }
    : { type: "image", source: { type: "base64", media_type: p.mime, data: p.base64 } };
const geminiPart = (p: AiPart) => ("text" in p ? { text: p.text } : { inline_data: { mime_type: p.mime, data: p.base64 } });

/** One-shot generation. `json` asks Gemini for strict JSON output. */
export async function generateText(cfg: AiConfig, o: { system: string; parts: AiPart[]; maxTokens: number; temperature: number; json?: boolean; signal?: AbortSignal; headerMs?: number }): Promise<string> {
  if (cfg.provider === "gemini") {
    const body = JSON.stringify({
      system_instruction: { parts: [{ text: o.system }] },
      contents: [{ role: "user", parts: o.parts.map(geminiPart) }],
      generationConfig: { temperature: o.temperature, maxOutputTokens: o.maxTokens, ...(o.json ? { responseMimeType: "application/json" } : {}) },
    });
    const { res, used } = await geminiPost(cfg, ":generateContent", body, o.signal, o.headerMs ?? 100_000);
    if (!res.ok) throw await failure(res, used);
    const j = await res.json();
    const text = geminiText(j);
    if (!text) throw new AiError(emptyReason(j));
    return text;
  }
  const res = await post("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": cfg.key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: cfg.model, max_tokens: o.maxTokens, temperature: o.temperature, system: o.system, messages: [{ role: "user", content: o.parts.map(anthropicBlock) }] }),
  }, o.signal, o.headerMs ?? 100_000, `anthropic ${cfg.model}`);
  if (!res.ok) throw await failure(res, cfg);
  const j = await res.json();
  const text = (j.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
  if (!text) throw new AiError("The AI returned no text. Please try again.");
  return text;
}

/** Server-sent events -> plain text chunks. Logs timing; explains an empty answer instead of hanging silently. */
export function sseToText(body: ReadableStream<Uint8Array>, pick: (event: any) => string): ReadableStream<Uint8Array> {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const t0 = Date.now();
  return new ReadableStream({
    async start(ctrl) {
      const reader = body.getReader();
      let buf = "", chars = 0, finish = "", interrupted = false;
      const handle = (raw: string) => {
        const line = raw.trim();
        if (!line.startsWith("data:")) return;
        try {
          const ev = JSON.parse(line.slice(5));
          const fr = ev?.candidates?.[0]?.finishReason;
          if (fr) finish = String(fr);
          const t = pick(ev);
          if (t) {
            if (!chars) console.log(`[ai] first text after ${Date.now() - t0}ms`);
            chars += t.length;
            ctrl.enqueue(enc.encode(t));
          }
        } catch { /* ignore keep-alives */ }
      };
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let i: number;
          while ((i = buf.indexOf("\n")) >= 0) { handle(buf.slice(0, i)); buf = buf.slice(i + 1); }
        }
        if (buf) handle(buf);
      } catch { interrupted = true; ctrl.enqueue(enc.encode("\n\n_The response was interrupted. Please try again._")); }
      if (!chars && !interrupted) {
        console.error(`[ai] stream ended with no text (finishReason=${finish || "none"})`);
        ctrl.enqueue(enc.encode(finish === "MAX_TOKENS"
          ? "_The AI ran out of room before it could answer. Please try again, or ask a shorter question._"
          : "_The AI returned no answer. Please try again._"));
      } else if (chars) console.log(`[ai] stream done: ${chars} chars after ${Date.now() - t0}ms, finishReason=${finish || "none"}`);
      ctrl.close();
    },
  });
}

/** Streaming chat. Resolves once the provider accepted the request; throws AiError otherwise. */
export async function streamText(cfg: AiConfig, o: { system: string; messages: Chat[]; maxTokens: number; temperature: number; signal?: AbortSignal; headerMs?: number }): Promise<ReadableStream<Uint8Array>> {
  if (cfg.provider === "gemini") {
    const body = JSON.stringify({
      system_instruction: { parts: [{ text: o.system }] },
      contents: o.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      generationConfig: { temperature: o.temperature, maxOutputTokens: o.maxTokens },
    });
    const { res, used } = await geminiPost(cfg, ":streamGenerateContent?alt=sse", body, o.signal, o.headerMs ?? 20_000);
    if (!res.ok || !res.body) throw await failure(res, used);
    return sseToText(res.body, geminiText);
  }
  const res = await post("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": cfg.key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: cfg.model, max_tokens: o.maxTokens, temperature: o.temperature, stream: true, system: o.system, messages: o.messages }),
  }, o.signal, o.headerMs ?? 20_000, `anthropic ${cfg.model}`);
  if (!res.ok || !res.body) throw await failure(res, cfg);
  return sseToText(res.body, (ev) => (ev.type === "content_block_delta" && ev.delta?.type === "text_delta" ? ev.delta.text : ""));
}