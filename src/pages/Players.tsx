import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { teamNamesOf } from "@/lib/teams";
import PlayerCard from "@/components/PlayerCard";
import PlayerModal from "@/components/PlayerModal";
import { usePlayers, useTeams } from "@/hooks/useCricketData";
import type { PlayerStats } from "@/lib/types";
import { cn } from "@/lib/utils";

const ROLES = ["All", "Batsman", "Bowler", "All-Rounder", "Wicketkeeper"] as const;

export default function Players() {
  const players = usePlayers(), teams = useTeams(), nav = useNavigate();
  const [q, setQ] = useState(""), [role, setRole] = useState<(typeof ROLES)[number]>("All"), [team, setTeam] = useState("all");
  const [open, setOpen] = useState<PlayerStats | null>(null), [picked, setPicked] = useState<string[]>([]);
  const teamName = useMemo(() => Object.fromEntries((teams.data ?? []).map((t) => [t.id, t.name])), [teams.data]);

  const list = (players.data ?? []).filter((p) =>
    p.name.toLowerCase().includes(q.toLowerCase()) && (role === "All" || p.role === role) && (team === "all" || p.teamIds.includes(team)));

  const toggle = (id: string) => setPicked((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 2 ? [s[1], id] : [...s, id]));

  if (players.isLoading) return <p className="text-muted-foreground">Loading players…</p>;
  if (players.error) return <p className="text-destructive">Could not load players: {(players.error as Error).message}</p>;

  return (
    <div>
      <h1 className="mb-3 text-2xl text-glow">Players</h1>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search players…"
          className="min-h-[44px] flex-1 rounded-md border border-input bg-popover px-3 text-sm outline-none focus:border-primary" />
        <select value={team} onChange={(e) => setTeam(e.target.value)}
          className="min-h-[44px] rounded-md border border-input bg-popover px-3 text-sm outline-none focus:border-primary">
          <option value="all">All teams</option>
          {(teams.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </div>
      <div className="my-3 flex flex-wrap gap-2">
        {ROLES.map((r) => (
          <button key={r} onClick={() => setRole(r)}
            className={cn("rounded-full border border-input bg-popover px-4 text-sm", role === r && "border-transparent bg-cyan font-semibold text-primary-foreground")}>{r}</button>
        ))}
      </div>

      {list.length === 0 ? <p className="py-10 text-center text-muted-foreground">No players match.</p> : (
        <div className="columns-1 gap-4 sm:columns-2 lg:columns-3">
          {list.map((p) => (
            <PlayerCard key={p.id} player={p} teamName={teamNamesOf(p, teamName) || undefined}
              selected={picked.includes(p.id)} onSelectCompare={() => toggle(p.id)} onOpen={() => setOpen(p)} />
          ))}
        </div>
      )}

      {picked.length === 2 && (
        <button onClick={() => nav(`/compare?a=${picked[0]}&b=${picked[1]}`)}
          className="fixed bottom-20 left-1/2 z-30 -translate-x-1/2 rounded-full bg-cyan px-6 font-display text-sm font-bold text-primary-foreground shadow-cyan-lg md:bottom-6">
          Compare 2 players
        </button>
      )}
      <PlayerModal player={open} pool={players.data ?? []} onClose={() => setOpen(null)} />
    </div>
  );
}
