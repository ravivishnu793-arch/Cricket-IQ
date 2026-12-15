import { supabase } from "./supabase";
import { MOCK_ANNOUNCEMENTS, MOCK_PLAYERS, MOCK_TEAMS, mockForm } from "./mock-data";
import { MOCK_MATCHES, MOCK_SCORECARDS } from "./mock-matches";
import { teamScore } from "./match-utils";
import type { Announcement, BatRow, BowlRow, MatchInnings, MatchSummary, PlayerStats, Scorecard, Team } from "./types";

const one = <T,>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? x[0] ?? null : x ?? null);
const n = (v: unknown) => Number(v ?? 0);

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function fetchPlayers(): Promise<PlayerStats[]> {
  if (!supabase) return MOCK_PLAYERS;
  const { data, error } = await supabase
    .from("players")
    .select("*, batting_stats(*), bowling_stats(*), team_players(team_id,is_captain)")
    .order("name");
  if (error) throw error;
  return (data ?? []).map((r: any): PlayerStats => {
    const b = one<any>(r.batting_stats), w = one<any>(r.bowling_stats);
    const tps: any[] = Array.isArray(r.team_players) ? r.team_players : r.team_players ? [r.team_players] : [];
    return {
      id: r.id, name: r.name, role: r.role, isCaptain: r.is_captain, imageUrl: r.image_url,
      teamIds: tps.map((t) => t.team_id as string), captainOf: tps.filter((t) => t.is_captain).map((t) => t.team_id as string),
      matches: n(b?.matches_played), innings: n(b?.innings), runs: n(b?.runs_scored), highestScore: n(b?.highest_score),
      centuries: n(b?.centuries), halfCenturies: n(b?.half_centuries), thirties: n(b?.thirties), fours: n(b?.fours), sixes: n(b?.sixes),
      ballsFaced: n(b?.balls_faced), notOuts: n(b?.not_outs),
      oversBowled: n(w?.overs_bowled), wickets: n(w?.wickets), runsConceded: n(w?.runs_conceded),
      maidens: n(w?.maidens), fiveWickets: n(w?.five_wicket_hauls), threeWickets: n(w?.three_wicket_hauls),
    };
  });
}

export async function fetchTeams(): Promise<Team[]> {
  if (!supabase) return MOCK_TEAMS;
  const { data, error } = await supabase
    .from("teams").select("id,name,short_name,logo_url,matches_played,matches_won,matches_lost,win_percentage,wins,losses,captain_id,vice_captain_id").order("name");
  if (error) throw error;
  return (data ?? []).map((t: any) => ({
    id: t.id, name: t.name, shortName: t.short_name ?? t.name, logoUrl: t.logo_url,
    matchesPlayed: n(t.matches_played), matchesWon: n(t.wins ?? t.matches_won), matchesLost: n(t.losses ?? t.matches_lost), winPercentage: n(t.win_percentage),
    captainId: t.captain_id ?? null, viceCaptainId: t.vice_captain_id ?? null,
  }));
}

/** Last 5 innings, newest first. Bowlers read match_bowling; everyone else match_batting. */
export async function fetchForm(p: PlayerStats): Promise<MatchInnings[]> {
  if (!supabase) return mockForm(p);
  const bowler = p.role === "Bowler";
  const { data, error } = await supabase
    .from(bowler ? "match_bowling" : "match_batting")
    .select(bowler ? "wickets,runs,matches(match_date)" : "runs,balls,is_out,matches(match_date)")
    .eq("player_id", p.id);
  if (error) throw error;
  return (data ?? [])
    .sort((a: any, b: any) => String(one<any>(b.matches)?.match_date).localeCompare(String(one<any>(a.matches)?.match_date)))
    .slice(0, 5)
    .map((r: any) => bowler ? { wickets: r.wickets, runsConceded: r.runs } : { runs: r.runs, balls: r.balls, notOut: !r.is_out });
}

const toBat = (r: any): BatRow => ({ playerId: r.player_id ?? null, name: r.player_name ?? undefined, teamId: r.team_id, runs: n(r.runs), balls: n(r.balls), fours: n(r.fours), sixes: n(r.sixes), isOut: !!r.is_out, dismissal: r.dismissal ?? null });
const toBowl = (r: any): BowlRow => ({ playerId: r.player_id ?? null, name: r.player_name ?? undefined, teamId: r.team_id, overs: n(r.overs), maidens: n(r.maidens), runs: n(r.runs), wickets: n(r.wickets), economy: r.economy == null ? null : n(r.economy) });

export async function fetchMatches(): Promise<MatchSummary[]> {
  if (!supabase) {
    return MOCK_MATCHES.map((m) => {
      const rows = MOCK_SCORECARDS[m.id]?.batting ?? [];
      return { ...m, scores: { [m.team1Id]: teamScore(rows, m.team1Id), [m.team2Id]: teamScore(rows, m.team2Id) } };
    }).sort((a, b) => b.date.localeCompare(a.date));
  }
  const [m, b] = await Promise.all([
    supabase.from("matches").select("id,match_date,team1_id,team2_id,winner_team_id,venue,status").order("match_date", { ascending: false }),
    supabase.from("match_batting").select("match_id,team_id,runs,balls,is_out"),
  ]);
  if (m.error) throw m.error;
  if (b.error) throw b.error;
  return (m.data ?? []).map((r: any) => {
    const rows = (b.data ?? []).filter((x: any) => x.match_id === r.id).map(toBat);
    return {
      id: r.id, date: r.match_date, team1Id: r.team1_id, team2Id: r.team2_id, winnerTeamId: r.winner_team_id,
      venue: r.venue ?? "", status: r.status,
      scores: { [r.team1_id]: teamScore(rows, r.team1_id), [r.team2_id]: teamScore(rows, r.team2_id) },
    };
  });
}

export async function fetchScorecard(matchId: string): Promise<Scorecard> {
  if (!supabase) return MOCK_SCORECARDS[matchId] ?? { batting: [], bowling: [] };
  const [b, w] = await Promise.all([
    supabase.from("match_batting").select("*").eq("match_id", matchId).order("batting_order", { ascending: true, nullsFirst: false }),
    supabase.from("match_bowling").select("*").eq("match_id", matchId),
  ]);
  if (b.error) throw b.error;
  if (w.error) throw w.error;
  return { batting: (b.data ?? []).map(toBat), bowling: (w.data ?? []).map(toBowl) };
}

export async function fetchAnnouncements(): Promise<Announcement[]> {
  if (!supabase) return MOCK_ANNOUNCEMENTS;
  const { data, error } = await supabase.from("announcements").select("id,title,description,announcement_date")
    .order("announcement_date", { ascending: false }).order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r: any) => ({ id: r.id, title: r.title, description: r.description ?? "", date: r.announcement_date }));
}

export async function fetchAliases(): Promise<{ playerId: string; alias: string }[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from("player_aliases").select("player_id,alias");
  if (error) throw error;
  return (data ?? []).map((r: any) => ({ playerId: r.player_id, alias: r.alias }));
}
