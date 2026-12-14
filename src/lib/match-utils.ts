import { matchImpact } from "./cricket";
import type { BatRow, Scorecard, TeamScore } from "./types";

export const teamScore = (rows: BatRow[], teamId: string): TeamScore => {
  const r = rows.filter((x) => x.teamId === teamId);
  return { runs: r.reduce((s, x) => s + x.runs, 0), wickets: r.filter((x) => x.isOut).length, balls: r.reduce((s, x) => s + x.balls, 0) };
};

export interface MomResult { playerId: string | null; name: string; runs: number; wickets: number; impact: number }

/** Player of the Match = highest impact (runs + 25 per wicket + milestone bonus). Scorecard-only names can win too. */
export function playerOfMatch(sc: Scorecard): MomResult | null {
  const m = new Map<string, { playerId: string | null; name: string; runs: number; wickets: number }>();
  const get = (id: string | null, name?: string) => {
    const k = id ?? `g:${(name ?? "").toLowerCase()}`;
    return m.get(k) ?? (m.set(k, { playerId: id, name: name ?? "", runs: 0, wickets: 0 }), m.get(k)!);
  };
  sc.batting.forEach((b) => (get(b.playerId, b.name).runs += b.runs));
  sc.bowling.forEach((b) => (get(b.playerId, b.name).wickets += b.wickets));
  let best: MomResult | null = null;
  m.forEach((v) => {
    const impact = matchImpact(v.runs, v.wickets);
    if (!best || impact > best.impact) best = { ...v, impact };
  });
  return best;
}
