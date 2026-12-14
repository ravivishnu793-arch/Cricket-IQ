import { Line, LineChart, ResponsiveContainer } from "recharts";
import { formGuide, toneClass } from "@/lib/cricket";
import type { MatchInnings, PlayerStats } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function FormGuide({ player, innings }: { player: PlayerStats; innings: MatchInnings[] }) {
  if (!innings.length) return <p className="text-xs text-muted-foreground">No recent matches yet.</p>;
  const items = formGuide(player.role, innings);
  const bowler = player.role === "Bowler";
  const series = [...innings].slice(0, 5).reverse().map((i, k) => ({ k, v: bowler ? i.wickets ?? 0 : i.runs ?? 0 }));
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {items.map((it, i) => (
          <span key={i} className={cn("rounded-md bg-muted px-2 py-1 font-display text-xs", toneClass[it.tone])}>{it.label}</span>
        ))}
      </div>
      <div className="mt-2 h-10">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={series}>
            <Line type="monotone" dataKey="v" stroke="hsl(193 100% 50%)" strokeWidth={2} dot={false} isAnimationActive />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
