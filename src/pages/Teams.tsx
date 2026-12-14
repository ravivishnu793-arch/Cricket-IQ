import { useState } from "react";
import { motion } from "framer-motion";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import Modal from "@/components/Modal";
import ShareCardButton from "@/components/ShareCardButton";
import { cardFileName, renderTeamCard } from "@/lib/share-stats-card";
import { usePlayers, useTeams } from "@/hooks/useCricketData";
import { ROLE_PLURAL, type Role, type Team } from "@/lib/types";

const ROLES: Role[] = ["Batsman", "Wicketkeeper", "All-Rounder", "Bowler"];

export default function Teams() {
  const teams = useTeams(), players = usePlayers();
  const [open, setOpen] = useState<Team | null>(null);
  if (teams.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  const squad = (open ? players.data ?? [] : []).filter((p) => !!open && p.teamIds.includes(open.id));

  return (
    <div>
      <h1 className="mb-4 text-2xl text-glow">Teams</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(teams.data ?? []).map((t) => (
          <button key={t.id} onClick={() => setOpen(t)} className="glass-card rounded-lg p-4 text-left">
            <div className="flex items-center gap-3">
              {t.logoUrl ? <img src={t.logoUrl} alt="" className="h-12 w-12 rounded-full object-cover" />
                : <div className="grid h-12 w-12 place-items-center rounded-full bg-cyan font-display text-sm font-black text-primary-foreground">{t.shortName.slice(0, 3)}</div>}
              <h3 className="text-sm">{t.name}</h3>
            </div>
            <div className="mt-3 grid grid-cols-3 text-center text-xs text-muted-foreground">
              {[["Played", t.matchesPlayed], ["Won", t.matchesWon], ["Lost", t.matchesLost]].map(([l, v]) => (
                <div key={l as string}><div className="font-display text-lg text-foreground">{v}</div>{l}</div>
              ))}
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-background/60">
              <motion.div className="h-full bg-aqua" initial={{ width: 0 }} animate={{ width: `${t.winPercentage}%` }} transition={{ duration: 0.8 }} />
            </div>
            <div className="mt-1 text-right text-xs text-accent">{t.winPercentage}% wins</div>
          </button>
        ))}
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
