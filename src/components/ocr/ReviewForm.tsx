import { Plus, Trash2 } from "lucide-react";
import NameCell from "./NameCell";
import TeamPicker from "./TeamPicker";
import { blankBat, blankBowl, fieldTeamOf, isAdminChoice, teamOf, type BatRowS, type BowlRowS, type InningsS, type NameFields, type ReviewState } from "@/lib/ocr";
import type { PlayerStats, Team } from "@/lib/types";
import { inputCls } from "@/components/admin/ui";

const num = "min-h-[40px] w-16 rounded-md border border-input bg-popover px-2 text-center text-xs outline-none focus:border-primary";
const toNum = (v: string) => (v === "" ? 0 : Number(v));

interface Props {
  /** Re-run matching for an edited scorecard name (for the given side's team). */
  resolveName: (raw: string, teamId: string) => NameFields;
  state: ReviewState; onChange: (s: ReviewState) => void; onTeamChange: (s: ReviewState) => void;
  players: PlayerStats[]; teams: Team[];
}

export default function ReviewForm({ state, onChange, onTeamChange, resolveName, players, teams }: Props) {
  const tn = (id: string) => teams.find((t) => t.id === id)?.name ?? "Team";
  const setInn = (idx: number, fn: (i: InningsS) => InningsS) => onChange({ ...state, innings: state.innings.map((i, k) => (k === idx ? fn(i) : i)) });
  const patchBat = (idx: number, key: string, p: Partial<BatRowS>) => setInn(idx, (i) => ({ ...i, batting: i.batting.map((r) => (r.key === key ? { ...r, ...p } : r)) }));
  const patchBowl = (idx: number, key: string, p: Partial<BowlRowS>) => setInn(idx, (i) => ({ ...i, bowling: i.bowling.map((r) => (r.key === key ? { ...r, ...p } : r)) }));

  return (
    <div className="space-y-6">
      {state.notice && <p className="rounded-md border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-200">{state.notice}</p>}

      <section className="glass-card grid gap-3 rounded-lg p-4 sm:grid-cols-2">
        <TeamPicker label="Team 1" value={state.team1Id} raw={state.team1Raw} teams={teams} onPick={(id) => onTeamChange({ ...state, team1Id: id, winnerId: "" })} />
        <TeamPicker label="Team 2" value={state.team2Id} raw={state.team2Raw} teams={teams} onPick={(id) => onTeamChange({ ...state, team2Id: id, winnerId: "" })} />
        <label className="block"><span className="mb-1 block text-xs text-muted-foreground">Date</span>
          <input type="date" value={state.date} onChange={(e) => onChange({ ...state, date: e.target.value })} className={inputCls} /></label>
        <label className="block"><span className="mb-1 block text-xs text-muted-foreground">Venue</span>
          <input value={state.venue} onChange={(e) => onChange({ ...state, venue: e.target.value })} className={inputCls} /></label>
        <label className="block sm:col-span-2"><span className="mb-1 block text-xs text-muted-foreground">Winner</span>
          <select value={state.winnerId} onChange={(e) => onChange({ ...state, winnerId: e.target.value })} className={inputCls}>
            <option value="">No result / tie</option>
            {state.team1Id && <option value={state.team1Id}>{tn(state.team1Id)}</option>}
            {state.team2Id && <option value={state.team2Id}>{tn(state.team2Id)}</option>}</select></label>
      </section>

      {state.innings.map((inn, idx) => (
        <section key={idx} className="glass-card rounded-lg p-4">
          <h3 className="mb-3 text-sm text-primary">Innings {idx + 1}: {teamOf(state, inn) ? tn(teamOf(state, inn)) : `Team ${inn.batTeam}`} batting</h3>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-xs">
              <thead className="text-left text-muted-foreground"><tr><th className="py-1">Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>Out</th><th>Dismissal</th><th /></tr></thead>
              <tbody>
                {inn.batting.map((r) => (
                  <tr key={r.key} className="border-t border-border align-top">
                    <td className="py-2 pr-2"><NameCell row={r} players={players} teamId={teamOf(state, inn)} onChange={(p) => patchBat(idx, r.key, p)} onRename={(n) => { if (!isAdminChoice(r)) patchBat(idx, r.key, resolveName(n, teamOf(state, inn))); }} /></td>
                    {(["runs", "balls", "fours", "sixes"] as const).map((f) => (
                      <td key={f} className="py-2 pr-1"><input type="number" min={0} value={r[f]} onChange={(e) => patchBat(idx, r.key, { [f]: toNum(e.target.value) })} className={num} aria-label={f} /></td>
                    ))}
                    <td className="py-2 pr-2"><input type="checkbox" checked={r.isOut} onChange={(e) => patchBat(idx, r.key, { isOut: e.target.checked })} className="h-4 w-4" aria-label="Out" /></td>
                    <td className="py-2 pr-2"><input value={r.dismissal} onChange={(e) => patchBat(idx, r.key, { dismissal: e.target.value })} placeholder="c Rao b Khan" className="min-h-[40px] w-40 rounded-md border border-input bg-popover px-2 text-xs outline-none focus:border-primary" /></td>
                    <td className="py-2"><button type="button" aria-label="Remove row" onClick={() => setInn(idx, (i) => ({ ...i, batting: i.batting.filter((x) => x.key !== r.key) }))} className="grid h-10 w-10 place-items-center text-muted-foreground hover:text-destructive"><Trash2 size={16} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" onClick={() => setInn(idx, (i) => ({ ...i, batting: [...i.batting, blankBat()] }))} className="mt-2 flex min-h-[40px] items-center gap-1 text-xs text-primary"><Plus size={14} />Add batter</button>

          <h4 className="mb-2 mt-5 text-xs text-accent">{fieldTeamOf(state, inn) ? tn(fieldTeamOf(state, inn)) : "Opposition"} bowling</h4>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-xs">
              <thead className="text-left text-muted-foreground"><tr><th className="py-1">Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th /></tr></thead>
              <tbody>
                {inn.bowling.map((r) => (
                  <tr key={r.key} className="border-t border-border align-top">
                    <td className="py-2 pr-2"><NameCell row={r} players={players} teamId={fieldTeamOf(state, inn)} onChange={(p) => patchBowl(idx, r.key, p)} onRename={(n) => { if (!isAdminChoice(r)) patchBowl(idx, r.key, resolveName(n, fieldTeamOf(state, inn))); }} /></td>
                    {(["overs", "maidens", "runs", "wickets"] as const).map((f) => (
                      <td key={f} className="py-2 pr-1"><input type="number" min={0} step={f === "overs" ? 0.1 : 1} value={r[f]} onChange={(e) => patchBowl(idx, r.key, { [f]: toNum(e.target.value) })} className={num} aria-label={f} /></td>
                    ))}
                    <td className="py-2"><button type="button" aria-label="Remove row" onClick={() => setInn(idx, (i) => ({ ...i, bowling: i.bowling.filter((x) => x.key !== r.key) }))} className="grid h-10 w-10 place-items-center text-muted-foreground hover:text-destructive"><Trash2 size={16} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" onClick={() => setInn(idx, (i) => ({ ...i, bowling: [...i.bowling, blankBowl()] }))} className="mt-2 flex min-h-[40px] items-center gap-1 text-xs text-primary"><Plus size={14} />Add bowler</button>
        </section>
      ))}
    </div>
  );
}
