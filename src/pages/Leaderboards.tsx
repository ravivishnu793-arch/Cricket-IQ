import { useMemo, useState } from "react";
import AnimatedCounter from "@/components/AnimatedCounter";
import Podium from "@/components/Podium";
import { usePlayers, useTeams } from "@/hooks/useCricketData";
import { teamNamesOf } from "@/lib/teams";
import { oversToBalls, pEco, pSR } from "@/lib/cricket";
import type { PlayerStats } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Cat { value: (p: PlayerStats) => number | null; desc: boolean; decimals: number }
const CATS: Record<string, Cat> = {
  "Most Runs": { value: (p) => p.runs, desc: true, decimals: 0 },
  "Highest SR": { value: (p) => (p.ballsFaced >= 10 ? pSR(p) : null), desc: true, decimals: 1 },
  "Most Wickets": { value: (p) => p.wickets, desc: true, decimals: 0 },
  "Best Economy": { value: (p) => (oversToBalls(p.oversBowled) >= 36 ? pEco(p) : null), desc: false, decimals: 2 },
  "Most 6s": { value: (p) => p.sixes, desc: true, decimals: 0 },
};

const Chip = ({ on, children, onClick }: { on: boolean; children: React.ReactNode; onClick: () => void }) => (
  <button onClick={onClick} className={cn("rounded-full border border-input bg-popover px-4 text-sm", on && "border-transparent bg-cyan font-semibold text-primary-foreground")}>{children}</button>
);

export default function Leaderboards() {
  const players = usePlayers(), teams = useTeams();
  const [cat, setCat] = useState("Most Runs"), [team, setTeam] = useState("all");
  const teamName = useMemo(() => Object.fromEntries((teams.data ?? []).map((t) => [t.id, t.name])), [teams.data]);
  const c = CATS[cat];

  const ranked = useMemo(() =>
    (players.data ?? [])
      .filter((p) => team === "all" || p.teamIds.includes(team))
      .map((p) => ({ p, v: c.value(p) }))
      .filter((x): x is { p: PlayerStats; v: number } => x.v !== null && x.v > 0)
      .sort((a, b) => (c.desc ? b.v - a.v : a.v - b.v)), [players.data, team, c]);

  if (players.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (players.error) return <p className="text-destructive">Could not load data: {(players.error as Error).message}</p>;

  return (
    <div>
      <h1 className="mb-3 text-2xl text-glow">Leaderboards</h1>
      <div className="mb-2 flex flex-wrap gap-2">
        <Chip on={team === "all"} onClick={() => setTeam("all")}>All Teams</Chip>
        {(teams.data ?? []).map((t) => <Chip key={t.id} on={team === t.id} onClick={() => setTeam(t.id)}>{t.name}</Chip>)}
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {Object.keys(CATS).map((k) => <Chip key={k} on={cat === k} onClick={() => setCat(k)}>{k}</Chip>)}
      </div>

      {ranked.length === 0 ? <p className="py-10 text-center text-muted-foreground">No qualifying players yet.</p> : (
        <>
          <Podium key={cat + team} entries={ranked.slice(0, 3).map(({ p, v }) => ({
            id: p.id, name: p.name, sub: teamNamesOf(p, teamName) || undefined, value: v, decimals: c.decimals }))} />
          <div className="glass-card mt-6 divide-y divide-border rounded-lg">
            {ranked.map(({ p, v }, i) => (
              <div key={p.id} className="flex items-center justify-between px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="w-6 font-display text-sm text-muted-foreground">{i + 1}</span>
                  <div>
                    <div className="text-sm font-medium">{p.name}</div>
                    <div className="text-xs text-muted-foreground">{teamNamesOf(p, teamName) || p.role}</div>
                  </div>
                </div>
                <AnimatedCounter key={cat + team + p.id} value={v} decimals={c.decimals} className="font-display text-lg text-primary" />
              </div>
            ))}
          </div>
          {c.desc === false && <p className="mt-2 text-xs text-muted-foreground">Minimum 6 overs bowled to qualify.</p>}
        </>
      )}
    </div>
  );
}
