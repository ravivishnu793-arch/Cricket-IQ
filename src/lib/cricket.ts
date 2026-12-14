import type { MatchInnings, PlayerStats } from "./types";

/** 4.2 overs -> 26 balls. Overs are base-6: the decimal digit is balls (0-5), not a fraction. */
export const oversToBalls = (overs: number): number => {
  const whole = Math.floor(overs);
  const balls = Math.round((overs - whole) * 10);
  return whole * 6 + balls;
};
/** 26 balls -> 4.2 */
export const ballsToOvers = (balls: number): number => Math.floor(balls / 6) + (balls % 6) / 10;
export const formatOvers = (balls: number): string => `${Math.floor(balls / 6)}.${balls % 6}`;

export const strikeRate = (runs: number, balls: number): number => (balls > 0 ? (runs / balls) * 100 : 0);

/** Returns null when the batter has never been dismissed (UI shows runs or "N/A"). */
export const battingAverage = (runs: number, innings: number, notOuts: number): number | null => {
  const dismissals = innings - notOuts;
  return dismissals > 0 ? runs / dismissals : null;
};

export const economyRate = (runsConceded: number, oversBowled: number): number | null => {
  const balls = oversToBalls(oversBowled);
  return balls > 0 ? (runsConceded / balls) * 6 : null;
};

/** Lower is better. Null when no wickets. */
export const bowlingAverage = (runsConceded: number, wickets: number): number | null =>
  wickets > 0 ? runsConceded / wickets : null;

export const fmt = (n: number | null | undefined, d = 1): string => (n == null ? "N/A" : n.toFixed(d));

// ---------- derived helpers over PlayerStats ----------
export const pSR = (p: PlayerStats) => strikeRate(p.runs, p.ballsFaced);
export const pAvg = (p: PlayerStats) => battingAverage(p.runs, p.innings, p.notOuts);
export const pEco = (p: PlayerStats) => economyRate(p.runsConceded, p.oversBowled);
export const pBowlAvg = (p: PlayerStats) => bowlingAverage(p.runsConceded, p.wickets);

// ---------- form guide ----------
export type FormTone = "good" | "ok" | "bad";

export const formatBatInnings = (i: MatchInnings): string =>
  `${i.runs ?? 0}${i.notOut ? "*" : ""}(${i.balls ?? 0})`;
export const formatBowlInnings = (i: MatchInnings): string => `${i.wickets ?? 0}/${i.runsConceded ?? 0}`;

/** Green: 50+ runs or 3+ wickets. Amber: 25-49 runs or 1-2 wickets. Red: otherwise. */
export const batTone = (runs: number): FormTone => (runs >= 50 ? "good" : runs >= 25 ? "ok" : "bad");
export const bowlTone = (wickets: number): FormTone => (wickets >= 3 ? "good" : wickets >= 1 ? "ok" : "bad");

export const toneClass: Record<FormTone, string> = {
  good: "text-perf-excellent", ok: "text-perf-average", bad: "text-perf-below",
};

/** Last N innings (input newest-first) as display strings with tone. */
export function formGuide(role: PlayerStats["role"], innings: MatchInnings[], n = 5) {
  const isBowler = role === "Bowler";
  return innings.slice(0, n).map((i) =>
    isBowler
      ? { label: formatBowlInnings(i), tone: bowlTone(i.wickets ?? 0) }
      : { label: formatBatInnings(i), tone: batTone(i.runs ?? 0) });
}

// ---------- match impact (Player of the Match) ----------
export const matchImpact = (runs: number, wickets: number): number => {
  const milestone = runs >= 100 ? 30 : runs >= 50 ? 15 : 0;
  return runs + 25 * wickets + milestone;
};
