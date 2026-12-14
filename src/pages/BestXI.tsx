import { useMemo, useState } from "react";
import Modal from "@/components/Modal";
import { usePlayers } from "@/hooks/useCricketData";
import { applySwap, buildBestXI, rating, ROLE_ORDER, swapCandidates, XI_SIZE } from "@/lib/best-xi";
import { ROLE_PLURAL, type PlayerStats } from "@/lib/types";

const initials = (n: string) => n.split(" ").map((w) => w[0]).slice(0, 2).join("");

export default function BestXI() {
  const players = usePlayers();
  const [override, setOverride] = useState<string[] | undefined>();
  const [out, setOut] = useState<PlayerStats | null>(null);
  const xi = useMemo(() => buildBestXI(players.data ?? [], override), [players.data, override]);

  if (players.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  const cands = out ? swapCandidates(xi, out) : [];
  const groups = ROLE_ORDER.map((role) => ({ role, list: xi.players.filter((p) => p.role === role) })).filter((g) => g.list.length);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-2xl text-glow">Tournament Best XI</h1>
        {override && <button onClick={() => setOverride(undefined)} className="rounded-full border border-input px-4 text-sm">Reset</button>}
      </div>

      {xi.missingKeeper && (
        <p className="mb-3 rounded-md border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-200">
          No wicketkeeper is registered yet, so this XI has none. Add one on the Admin page (role: Wicketkeeper).
        </p>
      )}

      <div className="rounded-2xl border-2 border-accent/40 bg-gradient-to-b from-emerald-800 to-emerald-950 p-4">
        {groups.map(({ role, list }) => (
          <div key={role} className="py-3">
            <div className="mb-2 text-center text-[10px] uppercase tracking-widest text-emerald-200/70">{ROLE_PLURAL[role]}</div>
            <div className="flex flex-wrap justify-center gap-3">
              {list.map((p) => (
                <button key={p.id} onClick={() => setOut(p)} className="flex w-24 flex-col items-center gap-1 text-center">
                  <span className="relative grid h-12 w-12 place-items-center rounded-full bg-background/85 font-display text-sm ring-2 ring-primary/60">
                    {initials(p.name)}
                    {p.id === xi.captainId && <span className="captain-badge absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full text-[10px]">C</span>}
                    {p.id === xi.keeperId && <span className="absolute -bottom-1 -left-1 grid h-5 w-5 place-items-center rounded-full bg-accent text-[10px] text-accent-foreground" title="Wicketkeeper">🧤</span>}
                  </span>
                  <span className="text-[11px] leading-tight">{p.name}</span>
                  <span className="text-[10px] leading-tight text-emerald-100/70">{p.runs}r · {p.wickets}w</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <p className="mt-3 text-center text-xs text-muted-foreground">
        {xi.players.length}/{XI_SIZE} selected · exactly 1 wicketkeeper · the other places go to the best overall players (runs and wickets both count) · tap a player to swap · captain is the highest-rated pick
      </p>

      <Modal open={!!out} onClose={() => setOut(null)} title={out ? `Swap ${out.name}` : "Swap"}
        description={out ? (out.id === xi.keeperId ? "Bench wicketkeepers" : "Bench players (any role except wicketkeeper)") : undefined}>
        {cands.length === 0 ? <p className="text-sm text-muted-foreground">{out?.id === xi.keeperId ? "No other wicketkeeper is registered." : "No other players on the bench."}</p> : (
          <ul className="divide-y divide-border">
            {cands.map((c) => (
              <li key={c.id}>
                <button onClick={() => { setOverride(applySwap(xi, out!.id, c)); setOut(null); }}
                  className="flex w-full items-center justify-between py-2 text-left text-sm hover:text-primary">
                  <span>{c.name} <span className="text-xs text-muted-foreground">({c.role}, {c.runs}r · {c.wickets}w)</span></span>
                  <span className="font-display text-xs text-muted-foreground">Rating {Math.round(rating(c))}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  );
}
