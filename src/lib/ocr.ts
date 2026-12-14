import { parseDismissal } from "./dismissal";
import { matchName, norm, similarity, type Alias, type MatchKind } from "./name-match";
import type { PlayerStats, Team } from "./types";

// ---- shape returned by the scorecard-ocr edge function ----
export interface ExtractedBat { name: string; runs: number; balls: number; fours: number; sixes: number; is_out: boolean; dismissal: string | null }
export interface ExtractedBowl { name: string; overs: number; maidens: number; runs: number; wickets: number }
export interface Extracted {
  match: { date: string | null; venue: string | null; team1: string; team2: string; winner: string | null };
  innings: { team: string; batting: ExtractedBat[]; bowling: ExtractedBowl[] }[];
}

// ---- editable review state ----
/** `rawName` is the editable scorecard name. `auto` marks a choice made by the matcher (so it may change when the name or team changes). */
export interface NameFields { rawName: string; playerId: string; kind: MatchKind; confirmed: boolean; alias: boolean; auto: boolean; score?: number }
export interface BatRowS extends NameFields { key: string; runs: number; balls: number; fours: number; sixes: number; isOut: boolean; dismissal: string }
export interface BowlRowS extends NameFields { key: string; overs: number; maidens: number; runs: number; wickets: number }
export interface InningsS { batTeam: 1 | 2; batting: BatRowS[]; bowling: BowlRowS[] }
export interface ReviewState { team1Raw?: string; team2Raw?: string; date: string; venue: string; team1Id: string; team2Id: string; winnerId: string; innings: InningsS[]; notice?: string }
export interface Ctx { players: PlayerStats[]; aliases: Alias[]; teams: Team[] }

export const MAX_FILE = 15 * 1024 * 1024;
export const ACCEPT = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
export const validateFile = (f: File): string | null =>
  !ACCEPT.includes(f.type) ? "Use a PNG, JPG, WEBP or PDF file." : f.size > MAX_FILE ? "File must be 15 MB or smaller." : null;

let counter = 0;
const key = () => `r${++counter}`;
const none = (rawName = ""): NameFields => ({ rawName, playerId: "", kind: "none", confirmed: false, alias: false, auto: false });
export const blankBat = (): BatRowS => ({ ...none(), key: key(), runs: 0, balls: 0, fours: 0, sixes: 0, isOut: true, dismissal: "" });
export const blankBowl = (): BowlRowS => ({ ...none(), key: key(), overs: 0, maidens: 0, runs: 0, wickets: 0 });
export const blankReview = (): ReviewState => ({
  date: new Date().toISOString().slice(0, 10), venue: "", team1Id: "", team2Id: "", winnerId: "",
  innings: [{ batTeam: 1, batting: [], bowling: [] }, { batTeam: 2, batting: [], bowling: [] }],
});

export const teamOf = (s: ReviewState, i: InningsS) => (i.batTeam === 1 ? s.team1Id : s.team2Id);
export const fieldTeamOf = (s: ReviewState, i: InningsS) => (i.batTeam === 1 ? s.team2Id : s.team1Id);

function matchTeam(raw: string, teams: Team[]): string {
  const n = norm(raw);
  if (!n) return "";
  let best = { id: "", s: 0 };
  for (const t of teams) {
    const s = Math.max(similarity(n, norm(t.name)), n === norm(t.shortName) ? 1 : 0, norm(t.name).includes(n) || n.includes(norm(t.name)) ? 0.9 : 0);
    if (s > best.s) best = { id: t.id, s };
  }
  return best.s >= 0.6 ? best.id : "";
}

/** Match a scorecard name to a player. No match at all means the name is scorecard-only ("ignored") until the admin decides otherwise. */
export function resolveFields(raw: string, ctx: Ctx, teamId: string): NameFields {
  if (!raw.trim()) return none(raw);
  const pool = teamId ? ctx.players.filter((p) => p.teamIds.includes(teamId)) : undefined;
  const m = matchName(raw, ctx.players, ctx.aliases, pool);
  if (m.kind === "none") return { rawName: raw, playerId: "", kind: "ignored", confirmed: true, alias: false, auto: true, score: m.score };
  return { rawName: raw, playerId: m.playerId, kind: m.kind, confirmed: m.kind === "exact" || m.kind === "alias", alias: false, auto: false, score: m.score };
}
const resolve = resolveFields;

/** Rows the matcher chose on its own can be re-evaluated; anything the admin decided is kept. */
export const isAdminChoice = (r: NameFields) => r.kind === "manual" || r.kind === "new" || (r.kind === "ignored" && !r.auto) || (r.kind === "suggested" && r.confirmed);

export function buildReview(x: Extracted, ctx: Ctx): ReviewState {
  const team1Id = matchTeam(x.match.team1, ctx.teams);
  let team2Id = matchTeam(x.match.team2, ctx.teams);
  if (team2Id === team1Id) team2Id = "";
  const winTeam = x.match.winner ? matchTeam(x.match.winner, ctx.teams) : "";
  const s: ReviewState = {
    date: x.match.date ?? new Date().toISOString().slice(0, 10), venue: x.match.venue ?? "",
    team1Raw: x.match.team1, team2Raw: x.match.team2,
    team1Id, team2Id, winnerId: winTeam && (winTeam === team1Id || winTeam === team2Id) ? winTeam : "", innings: [],
  };
  x.innings.slice(0, 2).forEach((inn, idx) => {
    const innTeam = matchTeam(inn.team, ctx.teams);
    const batTeam: 1 | 2 = innTeam && innTeam === team2Id ? 2 : innTeam && innTeam === team1Id ? 1 : idx === 0 ? 1 : 2;
    const draft: InningsS = { batTeam, batting: [], bowling: [] };
    const bt = teamOf({ ...s, innings: [] }, draft), ft = fieldTeamOf({ ...s, innings: [] }, draft);
    draft.batting = inn.batting.map((b) => ({ ...resolve(b.name, ctx, bt), key: key(), runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes, isOut: b.is_out, dismissal: b.dismissal ?? "" }));
    draft.bowling = inn.bowling.map((b) => ({ ...resolve(b.name, ctx, ft), key: key(), overs: b.overs, maidens: b.maidens, runs: b.runs, wickets: b.wickets }));
    s.innings.push(draft);
  });
  if (x.innings.length > 2) s.notice = `This scorecard has ${x.innings.length} innings. Only the first two were loaded.`;
  return s;
}

/** Re-run name matching after the admin changes a team (so suggestions use the right squad). */
export function rematch(s: ReviewState, ctx: Ctx): ReviewState {
  const redo = <T extends NameFields>(r: T, teamId: string): T => (isAdminChoice(r) ? r : { ...r, ...resolve(r.rawName, ctx, teamId) });
  return { ...s, innings: s.innings.map((i) => ({ ...i, batting: i.batting.map((r) => redo(r, teamOf(s, i))), bowling: i.bowling.map((r) => redo(r, fieldTeamOf(s, i))) })) };
}

/** A row is decided when it is a confirmed player, a new player, or scorecard-only, and it has a name. */
export const rowResolved = (r: NameFields) => (r.kind === "new" || r.kind === "ignored" ? !!r.rawName.trim() : !!r.playerId && r.confirmed);

const allRows = (s: ReviewState): NameFields[] => s.innings.flatMap((i) => [...i.batting, ...i.bowling]);

export function unresolvedCount(s: ReviewState): number {
  return allRows(s).filter((r) => !rowResolved(r)).length;
}

/** For the review banner: how many names are matched, new, or scorecard-only. */
export function summarize(s: ReviewState) {
  const rows = allRows(s);
  return {
    matched: rows.filter((r) => r.playerId && r.confirmed).length,
    created: new Set(rows.filter((r) => r.kind === "new").map((r) => norm(r.rawName))).size,
    scorecardOnly: rows.filter((r) => r.kind === "ignored" && r.rawName.trim()).length,
    unresolved: unresolvedCount(s),
  };
}

const validOvers = (o: number) => Math.abs(o * 10 - Math.round(o * 10)) < 1e-9 && Math.round(o * 10) % 10 <= 5;

/** Problems that must be fixed before importing. */
export function validateReview(s: ReviewState, ctx?: Ctx): string[] {
  const e: string[] = [];
  if (!s.team1Id || !s.team2Id) e.push("Choose both teams.");
  else if (s.team1Id === s.team2Id) e.push("The two teams must be different.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date)) e.push("Enter a valid match date.");
  if (!s.innings.some((i) => i.batting.length)) e.push("Add at least one batting row.");
  const un = unresolvedCount(s);
  if (un) e.push(`${un} player name${un > 1 ? "s" : ""} still need a choice (match, create, or ignore).`);

  // existing players may appear once per table; scorecard-only names may repeat (two people can share a first name)
  const dup = (rows: NameFields[], pick: (r: NameFields) => string) => { const seen = new Set<string>(); return rows.some((r) => { const k = pick(r); if (!k) return false; if (seen.has(k)) return true; seen.add(k); return false; }); };
  const bat = s.innings.flatMap((i) => i.batting), bowl = s.innings.flatMap((i) => i.bowling);
  const linked = (r: NameFields) => (r.playerId && r.kind !== "new" && r.kind !== "ignored" ? r.playerId : "");
  const fresh = (r: NameFields) => (r.kind === "new" ? norm(r.rawName) : "");
  if (dup(bat, linked)) e.push("A player appears twice in the batting tables.");
  if (dup(bowl, linked)) e.push("A player appears twice in the bowling tables.");
  if (dup(bat, fresh) || dup(bowl, fresh)) e.push("Two new players have the same name. Rename one (for example “Suresh 2”) or mark it scorecard-only.");
  // a new player is created once, on one team, so every row for them must be for the same team
  const teamsByNew = new Map<string, Set<string>>();
  s.innings.forEach((i) => {
    i.batting.filter((r) => r.kind === "new").forEach((r) => teamsByNew.set(norm(r.rawName), (teamsByNew.get(norm(r.rawName)) ?? new Set()).add(teamOf(s, i))));
    i.bowling.filter((r) => r.kind === "new").forEach((r) => teamsByNew.set(norm(r.rawName), (teamsByNew.get(norm(r.rawName)) ?? new Set()).add(fieldTeamOf(s, i))));
  });
  for (const [k, teams] of teamsByNew) if (teams.size > 1) { const nm = allRows(s).find((r) => norm(r.rawName) === k)?.rawName.trim() ?? k; e.push(`“${nm}” is listed for both teams. Rename one of them, or mark one scorecard-only.`); }
  if (ctx) {
    const taken = new Set(ctx.players.map((p) => norm(p.name)));
    const clash = allRows(s).find((r) => r.kind === "new" && taken.has(norm(r.rawName)));
    if (clash) e.push(`A player named “${clash.rawName.trim()}” already exists. Choose them from the list, or rename the new player.`);
  }
  if (s.innings.some((i) => i.bowling.some((b) => !validOvers(b.overs)))) e.push("Overs must use cricket notation (for example 3.4, never 3.6).");
  if (s.innings.some((i) => i.bowling.some((b) => b.wickets > 10))) e.push("A bowler can't take more than 10 wickets.");
  return e;
}

/** Non-blocking hints, e.g. a player listed for the other team. */
export function warnings(s: ReviewState, ctx: Ctx): string[] {
  const w: string[] = [];
  const check = (rows: NameFields[], teamId: string, label: string) => rows.forEach((r) => {
    const p = ctx.players.find((x) => x.id === r.playerId);
    if (p && p.teamIds.length && teamId && !p.teamIds.includes(teamId)) w.push(`${p.name} isn’t registered to the ${label} team here.`);
  });
  s.innings.forEach((i) => { check(i.batting, teamOf(s, i), "batting"); check(i.bowling, fieldTeamOf(s, i), "bowling"); });
  return [...new Set(w)];
}

export interface ImportPayload {
  match: { date: string; team1_id: string; team2_id: string; winner_team_id: string | null; venue: string };
  batting: Record<string, unknown>[]; bowling: Record<string, unknown>[]; fielding: Record<string, unknown>[];
}

export function buildPayload(s: ReviewState, ctx: Ctx): { payload: ImportPayload; newAliases: { player_id: string; alias: string }[] } {
  const batting: Record<string, unknown>[] = [], bowling: Record<string, unknown>[] = [];
  const field = new Map<string, { catches: number; stumpings: number; run_outs: number }>();
  const aliases = new Map<string, { player_id: string; alias: string }>();
  // new players: batting-only = Batsman, bowling-only = Bowler, both = All-Rounder
  const batKeys = new Set(s.innings.flatMap((i) => i.batting).filter((r) => r.kind === "new").map((r) => norm(r.rawName)));
  const bowlKeys = new Set(s.innings.flatMap((i) => i.bowling).filter((r) => r.kind === "new").map((r) => norm(r.rawName)));
  const roleOf = (k: string) => (batKeys.has(k) && bowlKeys.has(k) ? "All-Rounder" : bowlKeys.has(k) ? "Bowler" : "Batsman");
  /** How a row is identified in the payload: existing player, new player, or scorecard-only. */
  const who = (r: NameFields) => {
    const name = r.rawName.trim();
    if (r.kind === "new") return { name, new_player: { key: norm(name), role: roleOf(norm(name)) } };
    if (r.kind === "ignored") return { name, ignore: true };
    return { name, player_id: r.playerId };
  };
  const saveAlias = (r: NameFields) => {
    if (r.alias && r.playerId && r.kind !== "new" && r.kind !== "ignored" && r.rawName.trim() && !ctx.players.some((p) => p.id === r.playerId && norm(p.name) === norm(r.rawName)))
      aliases.set(norm(r.rawName), { player_id: r.playerId, alias: r.rawName.trim() });
  };

  s.innings.forEach((i) => {
    const batTeam = teamOf(s, i), fieldTeam = fieldTeamOf(s, i);
    const squad = ctx.players.filter((p) => p.teamIds.includes(fieldTeam));
    i.batting.forEach((r, idx) => {
      saveAlias(r);
      batting.push({ ...who(r), team_id: batTeam, runs: r.runs, balls: r.balls, fours: r.fours, sixes: r.sixes, is_out: r.isOut, dismissal: r.dismissal.trim() || null, batting_order: idx + 1 });
      const d = parseDismissal(r.dismissal);
      if (d.fielder) {
        const m = matchName(d.fielder, ctx.players, ctx.aliases, squad);
        if (m.playerId && (m.kind === "exact" || m.kind === "alias" || m.score >= 0.9)) {
          const f = field.get(m.playerId) ?? { catches: 0, stumpings: 0, run_outs: 0 };
          if (d.kind === "caught") f.catches++; else if (d.kind === "stumped") f.stumpings++; else if (d.kind === "runout") f.run_outs++;
          field.set(m.playerId, f);
        }
      }
    });
    i.bowling.forEach((r) => {
      saveAlias(r);
      bowling.push({ ...who(r), team_id: fieldTeam, overs: r.overs, maidens: r.maidens, runs: r.runs, wickets: r.wickets });
    });
  });

  return {
    payload: {
      match: { date: s.date, team1_id: s.team1Id, team2_id: s.team2Id, winner_team_id: s.winnerId || null, venue: s.venue.trim() },
      batting, bowling, fielding: [...field].map(([player_id, f]) => ({ player_id, ...f })),
    },
    newAliases: [...aliases.values()],
  };
}
