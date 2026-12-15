import { useState } from "react";
import { Award, Trophy } from "lucide-react";
import { motion } from "framer-motion";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import Modal from "@/components/Modal";
import ShareCardButton from "@/components/ShareCardButton";
import { cardFileName, renderTeamCard } from "@/lib/share-stats-card";
import { usePlayers, useTeams } from "@/hooks/useCricketData";
import { ROLE_PLURAL, type Role, type Team } from "@/lib/types";

const ROLES: Role[] = ["Batsman", "Wicketkeeper", "All-Rounder", "Bowler"];
const ACCENTS = ["hsl(195, 100%, 50%)", "hsl(142, 76%, 36%)", "hsl(271, 91%, 65%)", "hsl(25, 95%, 53%)"];
const formStatus = (winPercentage: number) => winPercentage >= 70
  ? { label: "🔥 Hot Streak", color: "text-orange-300" }
  : winPercentage >= 50 ? { label: "⚡ Good Form", color: "text-emerald-300" }
    : winPercentage >= 30 ? { label: "📊 Average", color: "text-yellow-300" }
      : { label: "❄️ Cold Streak", color: "text-sky-300" };

export default function Teams() {
  const teams = useTeams(), players = usePlayers();
  const [open, setOpen] = useState<Team | null>(null);
  if (teams.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  const squad = (open ? players.data ?? [] : []).filter((p) => !!open && p.teamIds.includes(open.id));

  return (
    <div>
      <h1 className="mb-4 text-2xl text-glow">Teams</h1>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {(teams.data ?? []).map((t, index) => {
          const accent = ACCENTS[index % ACCENTS.length];
          const teamPlayers = (players.data ?? []).filter((p) => p.teamIds.includes(t.id));
          const captain = teamPlayers.find((p) => p.id === t.captainId) ?? teamPlayers.find((p) => p.captainOf.includes(t.id));
          const viceCaptain = teamPlayers.find((p) => p.id === t.viceCaptainId);
          const status = formStatus(t.winPercentage);
          return (
            <button key={t.id} type="button" onClick={() => setOpen(t)} style={{ "--team-accent": accent } as React.CSSProperties}
              className="team-neon-card glass-card rounded-xl p-4 text-left transition duration-200 hover:-translate-y-0.5 md:p-5">
              <div className="flex items-center gap-3">
                {t.logoUrl ? <img src={t.logoUrl} alt={`${t.name} logo`} className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-[var(--team-accent)]/50" />
                  : <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[var(--team-accent)]/20 font-display text-sm font-black text-[var(--team-accent)] ring-2 ring-[var(--team-accent)]/50">{t.shortName.slice(0, 1).toUpperCase()}</div>}
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-lg md:text-xl">{t.name}</h3>
                  <span className={`text-xs font-semibold ${status.color}`}>{status.label}</span>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="min-w-0 rounded-lg bg-background/30 p-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-muted-foreground"><Trophy size={14} className="text-amber-300" />Captain</div>
                  <div className="mt-1 truncate text-sm font-semibold">{captain?.name ?? "Not assigned"}</div>
                </div>
                <div className="min-w-0 rounded-lg bg-background/30 p-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-muted-foreground"><Award size={14} className="text-primary" />V. Captain</div>
                  <div className="mt-1 truncate text-sm font-semibold">{viceCaptain?.name ?? "Not assigned"}</div>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-1 rounded-lg border border-border/70 bg-card/40 p-2.5 text-center backdrop-blur">
                <div><div className="text-[10px] text-muted-foreground">Matches</div><div className="font-display text-sm font-bold text-foreground">{t.matchesPlayed}</div></div>
                <div><div className="text-[10px] text-muted-foreground">Wins</div><div className="font-display text-sm font-bold text-emerald-400">{t.matchesWon}</div></div>
                <div><div className="text-[10px] text-muted-foreground">Losses</div><div className="font-display text-sm font-bold text-red-400">{t.matchesLost}</div></div>
                <div><div className="text-[10px] text-muted-foreground">Win %</div><div className="font-display text-sm font-bold text-cyan-400">{t.winPercentage.toFixed(2)}%</div></div>
              </div>

              <div className="mt-3">
                <div className="mb-2 text-xs text-muted-foreground">Squad ({teamPlayers.length} players)</div>
                {teamPlayers.length ? <div className="flex flex-wrap gap-1.5">
                  {teamPlayers.map((p) => <span key={p.id} className="rounded-full border px-2.5 py-1 text-[11px]" style={{ borderColor: accent, color: "hsl(var(--foreground))" }}>{p.name}</span>)}
                </div> : <p className="text-xs text-muted-foreground">No players assigned.</p>}
              </div>
              <span className="sr-only">Open team details</span>
            </button>
          );
        })}
      </div>

      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ""} description="Squad and season record">
        {open && (
          <>
            {open.matchesPlayed > 0 ? (
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={[{ name: "Won", value: open.matchesWon }, { name: "Lost", value: open.matchesLost }]} dataKey="value" innerRadius={42} outerRadius={64} stroke="none">
                      <Cell fill="hsl(160 84% 45%)" /><Cell fill="hsl(25 95% 58%)" />
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : <p className="text-sm text-muted-foreground">No completed matches yet.</p>}
            <div className="mt-2 text-center text-xs text-muted-foreground">{open.matchesWon} won · {open.matchesLost} lost</div>
            {squad.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">No players assigned.</p> :
              ROLES.map((r) => {
                const g = squad.filter((p) => p.role === r);
                return g.length ? (
                  <div key={r} className="mt-4">
                    <h4 className="mb-1 text-xs text-accent">{ROLE_PLURAL[r]}</h4>
                    <ul className="text-sm">{g.map((p) => <li key={p.id} className="flex justify-between py-1"><span>{p.name}</span>{open && p.captainOf.includes(open.id) && <span className="text-amber-400">(C)</span>}</li>)}</ul>
                  </div>
                ) : null;
              })}
            <ShareCardButton label="Share team card" filename={cardFileName(open.name, "team")} render={() => renderTeamCard({ team: open, squad })} />
          </>
        )}
      </Modal>
    </div>
  );
}
