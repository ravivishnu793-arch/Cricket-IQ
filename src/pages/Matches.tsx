import { useMemo, useState } from "react";
import Modal from "@/components/Modal";
import { dangerBtn } from "@/components/admin/ui";
import { useAdminAction } from "@/hooks/useAdminAction";
import { deleteMatch } from "@/lib/admin-api";
import { useAuth } from "@/lib/auth";
import { useMatches, usePlayers, useScorecard, useTeams } from "@/hooks/useCricketData";
import { formatOvers, strikeRate } from "@/lib/cricket";
import { playerOfMatch } from "@/lib/match-utils";
import type { MatchSummary, TeamScore } from "@/lib/types";
import { cn } from "@/lib/utils";

const scoreText = (s?: TeamScore) => (s && s.balls > 0 ? `${s.runs}/${s.wickets} (${formatOvers(s.balls)})` : "—");
const FILTERS = ["all", "completed", "upcoming"] as const;

export default function Matches() {
  const matches = useMatches(), teams = useTeams(), players = usePlayers();
  const { isAdmin } = useAuth();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all"), [open, setOpen] = useState<MatchSummary | null>(null), [tab, setTab] = useState<"bat" | "bowl">("bat");
  const del = useAdminAction(deleteMatch, "Match deleted. Stats have been recalculated.", ["matches", "players", "teams", "scorecard", "form"], () => setOpen(null));
  const card = useScorecard(open?.status === "upcoming" ? null : open?.id ?? null);
  const tn = useMemo(() => Object.fromEntries((teams.data ?? []).map((t) => [t.id, t.name])), [teams.data]);
  const pn = useMemo(() => Object.fromEntries((players.data ?? []).map((p) => [p.id, p.name])), [players.data]);

  if (matches.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (matches.error) return <p className="text-destructive">Could not load matches: {(matches.error as Error).message}</p>;
  const list = (matches.data ?? []).filter((m) => filter === "all" || (filter === "upcoming" ? m.status !== "completed" : m.status === "completed"));
  const mom = card.data ? playerOfMatch(card.data) : null;
  // Registered players show their current name; scorecard-only names show as printed on the scorecard.
  const who = (r: { playerId: string | null; name?: string }) => (r.playerId ? pn[r.playerId] ?? r.name ?? "Unknown" : r.name ?? "Unknown");
  const tag = (r: { playerId: string | null }) => (r.playerId ? null : <span className="ml-1 rounded bg-muted px-1 py-0.5 text-[10px] text-muted-foreground" title="Appears on the scorecard only. Not in the player list or career stats.">scorecard only</span>);

  return (
    <div>
      <h1 className="mb-3 text-2xl text-glow">Matches</h1>
      <div className="mb-4 flex gap-2">
        {FILTERS.map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={cn("rounded-full border border-input bg-popover px-4 text-sm capitalize", filter === f && "border-transparent bg-cyan font-semibold text-primary-foreground")}>{f}</button>
        ))}
      </div>
      {list.length === 0 && <p className="py-10 text-center text-muted-foreground">No matches here yet.</p>}
      <div className="space-y-3">
        {list.map((m) => (
          <button key={m.id} onClick={() => { setOpen(m); setTab("bat"); }} className="glass-card w-full rounded-lg p-4 text-left">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{m.date} · {m.venue}</span>
              <span className={cn("uppercase", m.status === "live" && "text-destructive", m.status === "completed" && "text-accent")}>{m.status}</span>
            </div>
            {[m.team1Id, m.team2Id].map((id) => (
              <div key={id} className="mt-2 flex justify-between text-sm">
                <span className={cn(m.winnerTeamId === id && "font-semibold text-primary")}>{tn[id] ?? "Team"}{m.winnerTeamId === id && " 🏆"}</span>
                <span className="font-display text-xs">{m.status === "upcoming" ? "" : scoreText(m.scores[id])}</span>
              </div>
            ))}
          </button>
        ))}
      </div>

      <Modal wide open={!!open} onClose={() => setOpen(null)} title={open ? `${tn[open.team1Id] ?? "Team 1"} vs ${tn[open.team2Id] ?? "Team 2"}` : ""} description={open ? `${open.date} · ${open.venue}` : undefined}>
        {open?.status === "upcoming" && <p className="text-sm text-muted-foreground">Scorecard will appear after the match.</p>}
        {open && open.status !== "upcoming" && (card.isLoading ? <p className="text-sm text-muted-foreground">Loading scorecard…</p> : card.data && (
          <>
            {mom && (
              <div className="winner-glow-gold mb-4 rounded-lg bg-background/50 p-3">
                <div className="text-[10px] uppercase tracking-widest text-amber-400">Player of the match</div>
                <div className="font-semibold">{mom.playerId ? pn[mom.playerId] ?? mom.name : mom.name}</div>
                <div className="text-xs text-muted-foreground">{mom.runs} runs · {mom.wickets} wkts · impact {mom.impact}</div>
              </div>
            )}
            <div className="mb-3 flex gap-2">
              {(["bat", "bowl"] as const).map((t) => (
                <button key={t} onClick={() => setTab(t)} className={cn("rounded-full border border-input px-4 text-sm", tab === t && "border-transparent bg-cyan font-semibold text-primary-foreground")}>{t === "bat" ? "Batting" : "Bowling"}</button>
              ))}
            </div>
            {[open.team1Id, open.team2Id].map((tid) => (
              <div key={tid} className="mb-4 overflow-x-auto">
                <h4 className="mb-1 text-xs text-accent">{tn[tid]}</h4>
                <table className="w-full min-w-[520px] text-xs">
                  <thead className="text-left text-muted-foreground">
                    {tab === "bat" ? <tr><th className="py-1">Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th><th>Status</th></tr>
                      : <tr><th className="py-1">Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Econ</th></tr>}
                  </thead>
                  <tbody>
                    {tab === "bat" ? card.data!.batting.filter((r) => r.teamId === tid).map((r, k) => (
                      <tr key={r.playerId ?? `g${k}`} className="border-t border-border"><td className="py-1.5">{who(r)}{tag(r)}</td><td>{r.runs}</td><td>{r.balls}</td><td>{r.fours}</td><td>{r.sixes}</td><td>{strikeRate(r.runs, r.balls).toFixed(1)}</td><td>{r.dismissal || (r.isOut ? "out" : "not out")}</td></tr>
                    )) : card.data!.bowling.filter((r) => r.teamId === tid).map((r, k) => (
                      <tr key={r.playerId ?? `g${k}`} className="border-t border-border"><td className="py-1.5">{who(r)}{tag(r)}</td><td>{r.overs.toFixed(1)}</td><td>{r.maidens}</td><td>{r.runs}</td><td>{r.wickets}</td><td>{r.economy?.toFixed(2) ?? "—"}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
            <p className="text-[11px] text-muted-foreground">Scores are the sum of batters’ runs (extras are not tracked). Names marked “scorecard only” are not in the player list and do not count toward career stats.</p>
          </>
        ))}
        {isAdmin && open && (
          <div className="mt-5 border-t border-border pt-4">
            <button disabled={del.isPending} className={dangerBtn}
              onClick={() => confirm(open.status === "completed"
                ? `Delete ${tn[open.team1Id] ?? "Team 1"} vs ${tn[open.team2Id] ?? "Team 2"} (${open.date}) and its scorecard?\n\nOnly this match’s runs and wickets are removed from the players’ career stats. Their starting stats and other matches stay. This can’t be undone.`
                : `Delete this fixture (${open.date})?`) && del.mutate(open.id)}>
              {del.isPending ? "Deleting…" : open.status === "completed" ? "Delete match & scorecard" : "Delete fixture"}
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}
