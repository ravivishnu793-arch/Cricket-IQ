import type { PlayerStats } from "./types";
import { oversToBalls } from "./cricket";
import { pEco, pSR } from "./cricket";

export interface Badge { id: string; emoji: string; label: string }

export const BADGES: Badge[] = [
  { id: "century", emoji: "🏏", label: "Century Club" },
  { id: "strike-king", emoji: "🔥", label: "Strike King" },
  { id: "wicket-magnet", emoji: "🎯", label: "Wicket Magnet" },
  { id: "fifer", emoji: "⚡", label: "Fifer" },
  { id: "economy-master", emoji: "🛡️", label: "Economy Master" },
];

/** `bestMatchRuns` / `bestMatchWickets` come from match_batting / match_bowling (single-match feats). */
export function earnedBadges(p: PlayerStats, bestMatchRuns = 0, bestMatchWickets = 0): Badge[] {
  const earned = new Set<string>();
  if (p.runs >= 100 || bestMatchRuns >= 100) earned.add("century");
  if (p.ballsFaced >= 10 && pSR(p) >= 150) earned.add("strike-king");
  if (p.wickets >= 5) earned.add("wicket-magnet");
  if (p.fiveWickets > 0 || bestMatchWickets >= 5) earned.add("fifer");
  const eco = pEco(p);
  if (oversToBalls(p.oversBowled) >= 36 && eco !== null && eco < 6) earned.add("economy-master");
  return BADGES.filter((b) => earned.has(b.id));
}
