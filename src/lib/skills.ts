import type { PlayerStats } from "./types";
import { oversToBalls, pAvg, pEco } from "./cricket";

const clamp = (x: number) => Math.max(0, Math.min(100, x));

/** Radar axes (0-100), normalised against the rest of the tournament pool. */
export function skillAxes(p: PlayerStats, pool: PlayerStats[]) {
  const maxAvg = Math.max(1, ...pool.map((x) => pAvg(x) ?? 0));
  const maxWk = Math.max(1, ...pool.map((x) => x.wickets));
  const boundaryShare = p.runs > 0 ? ((p.fours * 4 + p.sixes * 6) / p.runs) * 100 : 0;
  const eco = pEco(p);
  const bowls = oversToBalls(p.oversBowled) > 0 && eco !== null;
  return [
    { skill: "Power", value: clamp(boundaryShare * 1.6) },
    { skill: "Consistency", value: clamp(((pAvg(p) ?? 0) / maxAvg) * 100) },
    { skill: "Economy", value: bowls ? clamp(((10 - eco!) / 6) * 100) : 0 },
    { skill: "Bowling", value: clamp((p.wickets / maxWk) * 100) },
  ];
}
