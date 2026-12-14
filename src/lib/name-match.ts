import type { PlayerStats } from "./types";

/** exact / alias / suggested come from matching; manual = the admin picked a player; new = create a player on import;
 *  ignored = scorecard only (shown on the match, never added to Players or career stats); none = not decided yet. */
export type MatchKind = "exact" | "alias" | "suggested" | "manual" | "new" | "ignored" | "none";
export interface NameMatch { playerId: string; kind: MatchKind; score: number }
export interface Alias { playerId: string; alias: string }

/** Remove scorecard markers like (c), (wk), †, *. */
export const cleanName = (s: string) => s.replace(/\((?:c|wk|c\s*&\s*wk|wk\s*&\s*c)\)/gi, " ").replace(/[†*]/g, " ").trim();
export const norm = (s: string) =>
  cleanName(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();

export function lev(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

/** Similarity 0..1 between a scorecard name and a known name. Handles "A Rao" vs "Arjun Rao". */
export function similarity(rawNorm: string, candNorm: string): number {
  if (!rawNorm || !candNorm) return 0;
  if (rawNorm === candNorm) return 1;
  const r = rawNorm.split(" "), c = candNorm.split(" ");
  const sameSurname = r.length > 1 && c.length > 1 && r[r.length - 1] === c[c.length - 1];
  if (sameSurname && r[0].length === 1 && c[0].startsWith(r[0])) return 0.92;
  if (sameSurname) return Math.max(0.85, 1 - lev(r[0], c[0]) / Math.max(r[0].length, c[0].length));
  if (r.length === 1 && c[c.length - 1] === r[0]) return 0.7; // surname only: suggest, never auto-accept
  return 1 - lev(rawNorm, candNorm) / Math.max(rawNorm.length, candNorm.length);
}

/**
 * Resolve a scorecard name. Exact name or saved alias -> confirmed automatically.
 * Otherwise the best candidate (>= 0.75) is *suggested* for the admin to confirm.
 * `pool` limits/boosts candidates (e.g. the players of the right team).
 */
export function matchName(raw: string, players: PlayerStats[], aliases: Alias[], pool?: PlayerStats[]): NameMatch {
  const n = norm(raw);
  if (!n) return { playerId: "", kind: "none", score: 0 };
  const byAlias = aliases.find((a) => norm(a.alias) === n);
  const exact = (pool ?? players).filter((p) => norm(p.name) === n);
  const exactAll = exact.length ? exact : players.filter((p) => norm(p.name) === n);
  if (exactAll.length === 1) return { playerId: exactAll[0].id, kind: "exact", score: 1 };
  if (byAlias) return { playerId: byAlias.playerId, kind: "alias", score: 1 };
  const candidates = pool && pool.length ? pool : players;
  let best: { id: string; s: number } | null = null;
  for (const p of candidates) {
    const s = similarity(n, norm(p.name));
    if (!best || s > best.s) best = { id: p.id, s };
  }
  return best && best.s >= 0.75 ? { playerId: best.id, kind: "suggested", score: best.s } : { playerId: "", kind: "none", score: best?.s ?? 0 };
}
