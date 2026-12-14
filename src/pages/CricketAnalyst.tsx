import { useEffect, useRef, useState } from "react";
import { Send, Square, Trash2 } from "lucide-react";
import Markdown from "@/components/analyst/Markdown";
import PlayerPicker from "@/components/PlayerPicker";
import { usePlayers } from "@/hooks/useCricketData";
import { streamAnalyst, type ChatMsg } from "@/lib/analyst-api";
import { isSupabaseConfigured } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const SUGGESTIONS = [
  "Who should open the batting?",
  "Who is our best finisher?",
  "Who should bowl the death overs?",
  "Who should take the new ball?",
  "Suggest the best playing XI and a captain",
  "Which team looks strongest, and why?",
];

export default function CricketAnalyst() {
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [text, setText] = useState("");
  const players = usePlayers();
  const [coachId, setCoachId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const [waited, setWaited] = useState(0);
  const last = msgs[msgs.length - 1];
  const waiting = busy && last?.role === "assistant" && !last.content;
  useEffect(() => {
    if (!waiting) { setWaited(0); return; }
    const id = setInterval(() => setWaited((w) => w + 1), 1000);
    return () => clearInterval(id);
  }, [waiting]);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs]);
  useEffect(() => () => abort.current?.abort(), []);

  const send = async (q: string) => {
    const question = q.trim();
    if (!question || busy) return;
    setError(null); setText("");
    const history: ChatMsg[] = [...msgs, { role: "user", content: question }];
    setMsgs([...history, { role: "assistant", content: "" }]);
    setBusy(true);
    const ctrl = new AbortController();
    abort.current = ctrl;
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, 75_000);
    try {
      await streamAnalyst(history.slice(-10), (d) => setMsgs((m) => m.map((x, i) => (i === m.length - 1 ? { ...x, content: x.content + d } : x))), ctrl.signal);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError(e instanceof Error ? e.message : "Something went wrong.");
      else if (timedOut) setError("The analyst took too long to answer. Please try again, or ask a shorter question.");
    } finally {
      clearTimeout(timer);
      setBusy(false);
      // drop an empty assistant bubble left by a failed/aborted request
      setMsgs((m) => (m.length && m[m.length - 1].role === "assistant" && !m[m.length - 1].content ? m.slice(0, -1) : m));
    }
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col">
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-2xl text-glow">AI Cricket Analyst</h1>
        {msgs.length > 0 && (
          <button onClick={() => { abort.current?.abort(); setMsgs([]); setError(null); }} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><Trash2 size={14} />Clear</button>
        )}
      </div>

      {!isSupabaseConfigured && <p className="mb-3 rounded-md border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-200">Connect Supabase to use the analyst.</p>}

      {msgs.length === 0 ? (
        <div className="glass-card rounded-lg p-5">
          <p className="text-sm text-muted-foreground">Ask about players, teams, form or selection. Answers use the tournament’s live stats.</p>
          <div className="mt-5 rounded-md border border-primary/30 bg-primary/10 p-3">
            <p className="mb-2 text-xs text-foreground">Player coaching report: strengths, what to work on, drills, and the situations he suits.</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex-1"><PlayerPicker label="Choose a player" players={players.data ?? []} value={coachId} onChange={setCoachId} /></div>
              <button disabled={!coachId || !isSupabaseConfigured} onClick={() => { const n = players.data?.find((p) => p.id === coachId)?.name; if (n) send(`Give me a coaching report for ${n}: strengths, weaknesses with evidence, how to improve with specific drills, and which situations (opening, anchoring, finishing, new ball, death overs) suit him best. Be clear about data limits.`); }}
                className="min-h-[44px] rounded-md bg-cyan px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">Coaching report</button>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button key={s} onClick={() => send(s)} disabled={!isSupabaseConfigured} className="rounded-full border border-primary/30 bg-primary/10 px-4 py-2 text-left text-xs hover:bg-primary/20 disabled:opacity-50">{s}</button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3 pb-4" aria-live="polite">
          {msgs.map((m, i) => (
            <div key={i} className={cn("max-w-[92%] rounded-lg px-4 py-3 text-sm", m.role === "user" ? "ml-auto bg-cyan text-primary-foreground" : "glass-card")}>
              {m.role === "user" ? m.content : m.content ? <Markdown>{m.content}</Markdown> : <span className="inline-flex items-center gap-2" aria-label="Thinking"><span className="inline-flex gap-1">{[0, 1, 2].map((d) => <span key={d} className="h-2 w-2 animate-pulse rounded-full bg-primary" style={{ animationDelay: `${d * 0.2}s` }} />)}</span>{waited >= 6 && <span className="text-xs text-muted-foreground">Still thinking… {waited}s</span>}</span>}
            </div>
          ))}
        </div>
      )}

      {error && <p role="alert" className="mb-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      <div ref={end} />

      <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="sticky bottom-20 z-20 mt-2 flex items-end gap-2 rounded-lg border border-border bg-background/95 p-2 backdrop-blur md:bottom-3">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={2000} disabled={!isSupabaseConfigured}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }}
          placeholder="Ask the analyst…" aria-label="Your question"
          className="max-h-32 min-h-[44px] flex-1 resize-none rounded-md border border-input bg-popover px-3 py-2.5 text-sm outline-none focus:border-primary" />
        {busy ? (
          <button type="button" onClick={() => abort.current?.abort()} aria-label="Stop" className="grid h-11 w-11 place-items-center rounded-md border border-input"><Square size={16} /></button>
        ) : (
          <button disabled={!text.trim() || !isSupabaseConfigured} aria-label="Send" className="grid h-11 w-11 place-items-center rounded-md bg-cyan text-primary-foreground disabled:opacity-50"><Send size={18} /></button>
        )}
      </form>
      <p className="mt-2 text-center text-[11px] text-muted-foreground">AI can make mistakes. Check important numbers on the Players and Matches pages.</p>
    </div>
  );
}
