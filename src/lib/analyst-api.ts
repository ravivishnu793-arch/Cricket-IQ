import { supabase, supabaseKey, supabaseUrl } from "./supabase";

export interface ChatMsg { role: "user" | "assistant"; content: string }

/** Streams the assistant's reply as plain text chunks from the cricket-analyst edge function. */
export async function streamAnalyst(messages: ChatMsg[], onDelta: (text: string) => void, signal: AbortSignal): Promise<void> {
  if (!supabaseUrl || !supabaseKey) throw new Error("Supabase isn’t connected yet.");
  const token = (await supabase?.auth.getSession())?.data.session?.access_token ?? supabaseKey;

  let res: Response;
  try {
    res = await fetch(`${supabaseUrl}/functions/v1/cricket-analyst`, {
      method: "POST", signal,
      headers: { "Content-Type": "application/json", apikey: supabaseKey, Authorization: `Bearer ${token}` },
      body: JSON.stringify({ messages }),
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new Error("Couldn’t reach the analyst. Check your connection and that the function is deployed.");
  }

  if (!res.ok) {
    let msg = `Request failed (${res.status}).`;
    try {
      const j = await res.json();
      msg = j.error ?? j.message ?? msg;
      if (res.status === 401 && /jwt/i.test(String(j.message ?? ""))) msg = "The function is rejecting signed-out visitors. In Supabase, turn off “Verify JWT” for cricket-analyst and redeploy.";
    } catch { /* keep default */ }
    if (res.status === 404) msg = "The cricket-analyst function isn’t deployed yet.";
    throw new Error(msg);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error("No response stream.");
  const dec = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    onDelta(dec.decode(value, { stream: true }));
  }
}
