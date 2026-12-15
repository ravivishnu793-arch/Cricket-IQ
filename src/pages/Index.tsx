import { Link } from "react-router-dom";
import { Bot, Star, Swords, Trophy } from "lucide-react";
import AnimatedCounter from "@/components/AnimatedCounter";
import FloatingBackground from "@/components/FloatingBackground";
import TiltCard from "@/components/TiltCard";
import { usePlayers, useTeams } from "@/hooks/useCricketData";

const LINKS = [
  { to: "/matches", label: "Matches", icon: Trophy },
  { to: "/best-xi", label: "Best XI", icon: Star },
  { to: "/leaderboards", label: "Leaderboards", icon: Swords },
  { to: "/cricket-analyst", label: "Analyst", icon: Bot },
];

const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((part) => part[0]).slice(0, 2).join("").toUpperCase();

export default function Index() {
  const players = usePlayers(), teams = useTeams();
  if (players.isLoading) return <p className="text-muted-foreground">Loading tournament…</p>;
  if (players.error) return <p className="text-destructive">Could not load data: {(players.error as Error).message}</p>;
  const ps = players.data ?? [];
  const topScorer = [...ps].sort((a, b) => b.runs - a.runs)[0];
  const topBowler = [...ps].sort((a, b) => b.wickets - a.wickets)[0];
  const stats = [
    ["Players", ps.length], ["Teams", teams.data?.length ?? 0],
    ["Centuries", ps.reduce((s, p) => s + p.centuries, 0)], ["Fifers", ps.reduce((s, p) => s + p.fiveWickets, 0)],
  ] as const;

  return (
    <div className="space-y-5">
      <FloatingBackground />
      <h1 className="text-2xl text-glow">Tournament Dashboard</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        {topScorer && (
          <div className="glass-card flex items-center justify-between gap-4 rounded-lg p-5">
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-widest text-muted-foreground">Top scorer</div>
              <AnimatedCounter value={topScorer.runs} className="font-display text-5xl font-black text-perf-excellent drop-shadow-[0_0_12px_hsl(160_84%_45%/0.6)]" />
              <div className="mt-1 truncate font-semibold">{topScorer.name}</div>
            </div>
            {topScorer.imageUrl
              ? <img src={topScorer.imageUrl} alt={`${topScorer.name} portrait`} className="h-16 w-16 shrink-0 rounded-full border-2 border-primary/30 object-cover shadow-cyan sm:h-20 sm:w-20" />
              : <div aria-label={`${topScorer.name} avatar`} className="grid h-16 w-16 shrink-0 place-items-center rounded-full border-2 border-primary/30 bg-cyan/20 font-display text-xl font-black text-primary shadow-cyan sm:h-20 sm:w-20">{initials(topScorer.name)}</div>}
          </div>
        )}
        {topBowler && (
          <div className="glass-card flex items-center justify-between gap-4 rounded-lg p-5">
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-widest text-muted-foreground">Top wicket taker</div>
              <AnimatedCounter value={topBowler.wickets} className="font-display text-5xl font-black text-amber-400 drop-shadow-[0_0_12px_hsl(38_92%_50%/0.6)]" />
              <div className="mt-1 truncate font-semibold">{topBowler.name}</div>
            </div>
            {topBowler.imageUrl
              ? <img src={topBowler.imageUrl} alt={`${topBowler.name} portrait`} className="h-16 w-16 shrink-0 rounded-full border-2 border-primary/30 object-cover shadow-cyan sm:h-20 sm:w-20" />
              : <div aria-label={`${topBowler.name} avatar`} className="grid h-16 w-16 shrink-0 place-items-center rounded-full border-2 border-primary/30 bg-cyan/20 font-display text-xl font-black text-primary shadow-cyan sm:h-20 sm:w-20">{initials(topBowler.name)}</div>}
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(([l, v]) => (
          <div key={l} className="glass-card rounded-lg p-4 text-center">
            <AnimatedCounter value={v} className="font-display text-3xl font-black text-primary" />
            <div className="text-xs text-muted-foreground">{l}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {LINKS.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className="block">
            <TiltCard className="player-holo-card glass-card grid place-items-center gap-2 rounded-lg p-5">
              <Icon className="text-primary" />
              <span className="font-display text-xs">{label}</span>
            </TiltCard>
          </Link>
        ))}
      </div>
    </div>
  );
}
