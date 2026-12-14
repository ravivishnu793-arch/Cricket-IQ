import type { PlayerStats } from "./types";

/** Names of every team a player belongs to, e.g. "Chennai Kings, Delhi Dynamos". */
export const teamNamesOf = (p: PlayerStats, names: Record<string, string>): string =>
  p.teamIds.map((id) => names[id]).filter(Boolean).join(", ");
