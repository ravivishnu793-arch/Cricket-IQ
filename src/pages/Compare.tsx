import { motion, useReducedMotion } from "framer-motion";
import { PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer } from "recharts";
import { useSearchParams } from "react-router-dom";
import PerformanceBar from "@/components/PerformanceBar";
import PlayerPicker from "@/components/PlayerPicker";
import { usePlayers } from "@/hooks/useCricketData";
import { pAvg, pEco, pSR } from "@/lib/cricket";
import { skillAxes } from "@/lib/skills";
import type { PlayerStats } from "@/lib/types";

const METRICS: { label: string; f: (p: PlayerStats) => number | null; hi: boolean; d: number }[] = [
  { label: "Runs", f: (p) => p.runs, hi: true, d: 0 },
  { label: "Average", f: pAvg, hi: true, d: 1 },
  { label: "Strike rate", f: pSR, hi: true, d: 1 },
  { label: "Wickets", f: (p) => p.wickets, hi: true, d: 0 },
  { label: "Economy", f: pEco, hi: false, d: 2 },
  { label: "Boundaries (4s + 6s)", f: (p) => p.fours + p.sixes, hi: true, d: 0 },
];

export default function Compare() {
  const players = usePlayers(), [sp, setSp] = useSearchParams(), reduce = useReducedMotion();
  const list = players.data ?? [];
  const a = list.find((p) => p.id === sp.get("a")) ?? list[0];
  const b = list.find((p) => p.id === sp.get("b")) ?? list.find((p) => p.id !== a?.id);
  const set = (k: "a" | "b", id: string) => { const n = new URLSearchParams(sp); n.set(k, id); setSp(n, { replace: true }); };

  if (players.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!a || !b) return <p className="text-muted-foreground">Need at least two players to compare.</p>;

  const sa = skillAxes(a, list), sb = skillAxes(b, list);
  const radar = sa.map((x, i) => ({ skill: x.skill, a: x.value, b: sb[i].value }));

  return (
    <div>
      <h1 className="mb-4 text-2xl text-glow">Head to Head</h1>
      <div className="compare-pickers grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <PlayerPicker label="Player A" players={list} value={a.id} onChange={(id) => set("a", id)} />
        <motion.div className="grid h-12 w-12 place-items-center rounded-full bg-background font-display text-lg font-black text-amber-400"
          animate={reduce ? undefined : { scale: [1, 1.12, 1], boxShadow: ["0 0 8px hsl(193 100% 50%/.6)", "0 0 22px hsl(38 92% 50%/.8)", "0 0 8px hsl(193 100% 50%/.6)"] }}
          transition={{ duration: 1.8, repeat: Infinity }}>VS</motion.div>
        <PlayerPicker label="Player B" players={list} value={b.id} onChange={(id) => set("b", id)} />
      </div>
      <div className="mt-2 grid grid-cols-2 text-center text-sm font-semibold">
        <span className="compare-player-name text-primary">{a.name}</span><span className="compare-player-name text-amber-400">{b.name}</span>
      </div>

      <div className="glass-card mt-3 rounded-lg p-4" key={a.id + b.id}>
        {METRICS.map((m) => <PerformanceBar key={m.label} label={m.label} a={m.f(a)} b={m.f(b)} higherBetter={m.hi} decimals={m.d} />)}
      </div>

      <div className="glass-card mt-4 rounded-lg p-4">
        <h3 className="mb-1 text-sm">Skill overlay</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radar} outerRadius="75%">
              <PolarGrid stroke="hsl(210 46% 29%)" />
              <PolarAngleAxis dataKey="skill" tick={{ fill: "hsl(214 41% 78%)", fontSize: 11 }} />
              <Radar dataKey="a" stroke="hsl(193 100% 50%)" fill="hsl(193 100% 50%)" fillOpacity={0.3} />
              <Radar dataKey="b" stroke="hsl(38 92% 50%)" fill="hsl(38 92% 50%)" fillOpacity={0.3} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
