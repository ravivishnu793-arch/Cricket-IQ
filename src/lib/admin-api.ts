import { supabase } from "./supabase";
import { ballsToOvers, oversToBalls } from "./cricket";
import type { Role } from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */
const db = () => {
  if (!supabase) throw new Error("Supabase isn’t connected.");
  return supabase;
};
/** Unwrap a Supabase result, throwing a real Error (PostgrestError isn't one). */
function ok<T = any>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}
const friendly = (e: unknown, what: string) => {
  const m = e instanceof Error ? e.message : String(e);
  return new Error(/foreign key|violates/i.test(m) ? `${what} has match records, so it can’t be deleted.` : m);
};

const MAX_IMG = 5 * 1024 * 1024;
async function uploadImage(bucket: "player-images" | "team-logos", id: string, file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  if (file.size > MAX_IMG) throw new Error("Image must be under 5 MB.");
  const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
  const path = `${id}/${Date.now()}.${ext}`;
  const { error } = await db().storage.from(bucket).upload(path, file, { contentType: file.type, upsert: true });
  if (error) throw new Error(error.message);
  return db().storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

// ---------- players ----------
export interface PlayerTeam { teamId: string; isCaptain: boolean }
export interface PlayerInput { id?: string; name: string; role: Role; teams: PlayerTeam[]; imageFile?: File | null }

export async function savePlayer(i: PlayerInput): Promise<string> {
  const s = db();
  const teams = [...new Map(i.teams.map((t) => [t.teamId, t])).values()]; // one row per team
  const row = { name: i.name.trim(), role: i.role, is_captain: teams.some((t) => t.isCaptain) };
  let id = i.id;
  if (id) ok(await s.from("players").update(row).eq("id", id));
  else id = ok<any>(await s.from("players").insert(row).select("id").single()).id as string;

  if (i.imageFile) {
    const url = await uploadImage("player-images", id, i.imageFile);
    ok(await s.from("players").update({ image_url: url }).eq("id", id));
  }

  // a player can belong to several teams: replace this player's memberships with the chosen set
  ok(await s.from("team_players").delete().eq("player_id", id));
  if (teams.length) ok(await s.from("team_players").insert(teams.map((t) => ({ team_id: t.teamId, player_id: id, is_captain: t.isCaptain }))));

  // a team has one captain: demote the previous captain of every team this player now captains
  const demoted = new Set<string>();
  for (const t of teams.filter((x) => x.isCaptain)) {
    const prev = (ok(await s.from("team_players").select("player_id").eq("team_id", t.teamId).eq("is_captain", true).neq("player_id", id)) ?? []) as any[];
    const ids = prev.map((m: any) => m.player_id as string);
    if (ids.length) {
      ok(await s.from("team_players").update({ is_captain: false }).eq("team_id", t.teamId).in("player_id", ids));
      ids.forEach((x) => demoted.add(x));
    }
  }
  if (demoted.size) {
    // a demoted player is still "captain" overall if they captain some other team
    const still = new Set(((ok(await s.from("team_players").select("player_id").in("player_id", [...demoted]).eq("is_captain", true)) ?? []) as any[]).map((r: any) => r.player_id as string));
    const clear = [...demoted].filter((x) => !still.has(x));
    if (clear.length) ok(await s.from("players").update({ is_captain: false }).in("id", clear));
  }

  // make sure stat rows exist so the stats editor and leaderboards have something to read
  ok(await s.from("batting_stats").upsert({ player_id: id }, { onConflict: "player_id", ignoreDuplicates: true }));
  ok(await s.from("bowling_stats").upsert({ player_id: id }, { onConflict: "player_id", ignoreDuplicates: true }));
  return id;
}

export async function deletePlayer(id: string) {
  try { ok(await db().from("players").delete().eq("id", id)); } catch (e) { throw friendly(e, "This player"); }
}

// ---------- teams ----------
export interface TeamInput {
  id?: string; name: string; shortName: string; imageFile?: File | null;
  matchesPlayed?: number; wins?: number; losses?: number; captainId?: string | null; viceCaptainId?: string | null; squadIds?: string[];
}

export async function saveTeam(i: TeamInput): Promise<string> {
  const s = db();
  const matchesPlayed = Math.max(0, Math.trunc(i.matchesPlayed ?? 0));
  const wins = Math.max(0, Math.trunc(i.wins ?? 0));
  const losses = Math.max(0, Math.trunc(i.losses ?? 0));
  const winPercentage = matchesPlayed > 0 ? Number(((wins / matchesPlayed) * 100).toFixed(2)) : 0;
  const captainId = i.captainId || null;
  const viceCaptainId = i.viceCaptainId || null;
  const squadIds = [...new Set([...(i.squadIds ?? []), ...(captainId ? [captainId] : []), ...(viceCaptainId ? [viceCaptainId] : [])])];
  const row = {
    name: i.name.trim(), short_name: i.shortName.trim() || null,
    matches_played: matchesPlayed, matches_won: wins, matches_lost: losses, wins, losses, win_percentage: winPercentage,
    captain_id: captainId, vice_captain_id: viceCaptainId,
  };
  let id = i.id;
  if (id) ok(await s.from("teams").update(row).eq("id", id));
  else id = ok<any>(await s.from("teams").insert(row).select("id").single()).id as string;
  if (i.imageFile) {
    const url = await uploadImage("team-logos", id, i.imageFile);
    ok(await s.from("teams").update({ logo_url: url }).eq("id", id));
  }

  const previous = (ok(await s.from("team_players").select("player_id").eq("team_id", id)) ?? []) as { player_id: string }[];
  const affected = [...new Set([...previous.map((m) => m.player_id), ...squadIds])];
  const removed = previous.map((m) => m.player_id).filter((playerId) => !squadIds.includes(playerId));
  if (removed.length) ok(await s.from("team_players").delete().eq("team_id", id).in("player_id", removed));
  if (squadIds.length) ok(await s.from("team_players").upsert(
    squadIds.map((playerId) => ({ team_id: id, player_id: playerId, is_captain: playerId === captainId })),
    { onConflict: "team_id,player_id" },
  ));

  if (affected.length) {
    ok(await s.from("players").update({ is_captain: false }).in("id", affected));
    const activeCaptains = (ok(await s.from("team_players").select("player_id").in("player_id", affected).eq("is_captain", true)) ?? []) as { player_id: string }[];
    const captainIds = [...new Set(activeCaptains.map((m) => m.player_id))];
    if (captainIds.length) ok(await s.from("players").update({ is_captain: true }).in("id", captainIds));
  }
  return id;
}

export async function deleteTeam(id: string) {
  try { ok(await db().from("teams").delete().eq("id", id)); } catch (e) { throw friendly(e, "This team"); }
}

// ---------- manual career stats ----------
export interface StatsInput {
  matches: number; innings: number; runs: number; highestScore: number; centuries: number; halfCenturies: number; thirties: number;
  fours: number; sixes: number; ballsFaced: number; notOuts: number;
  oversBowled: number; wickets: number; runsConceded: number; maidens: number; fiveWickets: number; threeWickets: number;
}

/** Starting stats: what a player had BEFORE the matches recorded in the app. Recorded matches are added on top. */
export async function saveStats(playerId: string, v: StatsInput) {
  const { error } = await db().rpc("set_player_baseline", {
    p_player: playerId,
    p_bat: {
      matches: v.matches, innings: v.innings, runs: v.runs, highestScore: v.highestScore, centuries: v.centuries,
      halfCenturies: v.halfCenturies, thirties: v.thirties, fours: v.fours, sixes: v.sixes, ballsFaced: v.ballsFaced, notOuts: v.notOuts,
    },
    p_bowl: {
      balls: oversToBalls(v.oversBowled), wickets: v.wickets, runsConceded: v.runsConceded, maidens: v.maidens,
      fiveWickets: v.fiveWickets, threeWickets: v.threeWickets,
    },
  });
  if (error) throw new Error(error.message);
}

export async function fetchBaseline(playerId: string): Promise<StatsInput> {
  const s = db();
  const [b, w] = await Promise.all([
    s.from("batting_baseline").select("*").eq("player_id", playerId).maybeSingle(),
    s.from("bowling_baseline").select("*").eq("player_id", playerId).maybeSingle(),
  ]);
  if (b.error) throw new Error(b.error.message);
  if (w.error) throw new Error(w.error.message);
  const x: any = b.data ?? {}, y: any = w.data ?? {};
  const n = (v: unknown) => Number(v ?? 0);
  return {
    matches: n(x.matches_played), innings: n(x.innings), runs: n(x.runs_scored), highestScore: n(x.highest_score),
    centuries: n(x.centuries), halfCenturies: n(x.half_centuries), thirties: n(x.thirties), fours: n(x.fours), sixes: n(x.sixes),
    ballsFaced: n(x.balls_faced), notOuts: n(x.not_outs),
    oversBowled: ballsToOvers(n(y.balls_bowled)), wickets: n(y.wickets), runsConceded: n(y.runs_conceded), maidens: n(y.maidens),
    fiveWickets: n(y.five_wicket_hauls), threeWickets: n(y.three_wicket_hauls),
  };
}

// ---------- announcements ----------
export async function addAnnouncement(i: { title: string; description: string; date: string }) {
  ok(await db().from("announcements").insert({ title: i.title.trim(), description: i.description.trim() || null, announcement_date: i.date }));
}
export async function deleteAnnouncement(id: string) { ok(await db().from("announcements").delete().eq("id", id)); }

// ---------- matches ----------
/** Admin only (enforced in the database): removes the match and its scorecard, then rebuilds career and team stats. */
export async function deleteMatch(id: string) {
  const { error } = await db().rpc("delete_match", { p_match_id: id });
  if (error) throw new Error(error.message);
}

// ---------- database version ----------
/** Bump when a new database script must be run. The matching script is 009_team_management.sql. */
export const REQUIRED_DB_VERSION = 9;
/** null = the check function is missing, i.e. the database is older than version 9. */
export async function fetchDbVersion(): Promise<number | null> {
  const { data, error } = await db().rpc("db_version");
  return error ? null : Number(data);
}
