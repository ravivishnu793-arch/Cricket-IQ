import type { PlayerStats, Role } from "./types";
import { oversToBalls, pAvg, pBowlAvg, pEco, pSR } from "./cricket";

/** The XI has exactly one wicketkeeper. Every other place goes to the best overall player, whatever their listed role. */
export const XI_SIZE = 11;

// Everyone can bat and bowl in this tournament, so a player's rating counts both. A part is 0 when they have no data for it.
const batPart = (p: PlayerStats) => (p.ballsFaced > 0 ? p.runs * 0.4 + pSR(p) * 0.3 + (pAvg(p) ?? p.runs) * 0.6 : 0);
const bowlPart = (p: PlayerStats) => {
  const balls = oversToBalls(p.oversBowled);
  if (balls === 0) return 0;
  const eco = pEco(p);
  const econBonus = eco !== null && balls >= 12 ? (8 - eco) * 8 : 0;
  return p.wickets * 12 + econBonus - (pBowlAvg(p) ?? 40) * 0.2;
};

/** Overall rating used for ranking and for choosing the captain. */
export const rating = (p: PlayerStats): number => batPart(p) + bowlPart(p);

const isKeeper = (p: PlayerStats) => p.role === "Wicketkeeper";
const keeperScore = (p: PlayerStats) => pAvg(p) ?? p.runs; // best batting average among keepers

export interface BestXI {
  players: PlayerStats[];      // the XI, best first (keeper included)
  keeperId: string | null;
  captainId: string | null;    // highest overall rating in the XI
  bench: PlayerStats[];
  missingKeeper: boolean;      // no wicketkeeper is registered, so the XI could not include one
}

const byRating = (a: PlayerStats, b: PlayerStats) => rating(b) - rating(a);

/** `overrideIds` is a hand-made XI (after swaps). It is only used if it is valid: 11 players with exactly one keeper. */
export function buildBestXI(players: PlayerStats[], overrideIds?: string[]): BestXI {
  const finish = (xi: PlayerStats[]): BestXI => {
    const ids = new Set(xi.map((p) => p.id));
    const keeper = xi.find(isKeeper) ?? null;
    const sorted = [...xi].sort(byRating);
    return {
      players: sorted, keeperId: keeper?.id ?? null, captainId: sorted[0]?.id ?? null,
      bench: players.filter((p) => !ids.has(p.id)).sort(byRating),
      missingKeeper: !players.some(isKeeper),
    };
  };

  if (overrideIds) {
    const xi = overrideIds.map((id) => players.find((p) => p.id === id)).filter((p): p is PlayerStats => !!p);
    if (xi.length === Math.min(XI_SIZE, players.length) && xi.filter(isKeeper).length === (players.some(isKeeper) ? 1 : 0)) return finish(xi);
  }

  const keeper = players.filter(isKeeper).sort((a, b) => keeperScore(b) - keeperScore(a))[0];
  // Other keepers stay on the bench: the XI has exactly one.
  const rest = players.filter((p) => !isKeeper(p)).sort(byRating).slice(0, keeper ? XI_SIZE - 1 : XI_SIZE);
  return finish(keeper ? [keeper, ...rest] : rest);
}

/** Bench players who can replace `out`: a keeper only for the keeper's place, and never a second keeper. */
export const swapCandidates = (xi: BestXI, out: PlayerStats): PlayerStats[] =>
  xi.bench.filter((p) => isKeeper(p) === isKeeper(out)).sort(byRating);

/** The new XI (as ids) after swapping `outId` for `inPlayer`. Pass it to buildBestXI as the override. */
export const applySwap = (xi: BestXI, outId: string, inPlayer: PlayerStats): string[] =>
  xi.players.map((p) => (p.id === outId ? inPlayer.id : p.id));

export const ROLE_ORDER: Role[] = ["Batsman", "Wicketkeeper", "All-Rounder", "Bowler"];
