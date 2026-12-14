import { ballsToOvers } from "./cricket";
import { MOCK_MATCHES } from "./mock-matches";
import type { Announcement, MatchInnings, PlayerStats, Role, Team } from "./types";

const BASE_TEAMS = [
  { id: "t1", name: "Chennai Kings", shortName: "CHK" },
  { id: "t2", name: "Mumbai Mariners", shortName: "MUM" },
  { id: "t3", name: "Delhi Dynamos", shortName: "DEL" },
];

// name, role, team, captain, runs, balls, inns, notOuts, HS, 100s, 50s, 4s, 6s, ballsBowled, runsConceded, wkts, 5W, maidens
type Row = [string, Role, number, 0 | 1, number, number, number, number, number, number, number, number, number, number, number, number, number, number];
const ROWS: Row[] = [
  ["Arjun Rao", "Batsman", 0, 1, 412, 285, 9, 1, 112, 1, 3, 38, 14, 0, 0, 0, 0, 0],
  ["Vikram Shah", "Batsman", 1, 0, 388, 230, 9, 2, 104, 1, 2, 30, 19, 0, 0, 0, 0, 0],
  ["Sam Idris", "Batsman", 2, 0, 305, 240, 8, 0, 74, 0, 3, 28, 6, 0, 0, 0, 0, 0],
  ["Rohan Das", "Batsman", 0, 0, 276, 190, 8, 1, 69, 0, 2, 22, 9, 0, 0, 0, 0, 0],
  ["Kabir Nair", "Batsman", 1, 0, 198, 150, 7, 0, 58, 0, 1, 17, 5, 0, 0, 0, 0, 0],
  ["Dev Patel", "All-Rounder", 2, 1, 254, 170, 8, 1, 72, 0, 2, 20, 10, 96, 118, 9, 0, 1],
  ["Imran Khan", "All-Rounder", 0, 0, 190, 140, 8, 2, 51, 0, 1, 15, 6, 108, 96, 11, 0, 2],
  ["Neil Brooks", "All-Rounder", 1, 0, 140, 98, 7, 1, 44, 0, 0, 11, 4, 84, 90, 6, 0, 0],
  ["Tarun Iyer", "Wicketkeeper", 2, 0, 262, 198, 8, 1, 66, 0, 2, 24, 7, 0, 0, 0, 0, 0],
  ["Yash Menon", "Wicketkeeper", 0, 0, 160, 130, 7, 1, 49, 0, 0, 14, 3, 0, 0, 0, 0, 0],
  ["Ishaan Roy", "Bowler", 1, 0, 40, 48, 5, 2, 18, 0, 0, 3, 1, 162, 170, 17, 1, 3],
  ["Faiz Ali", "Bowler", 0, 0, 22, 40, 5, 3, 12, 0, 0, 2, 0, 150, 138, 14, 1, 2],
  ["Mohit Verma", "Bowler", 2, 0, 18, 30, 4, 2, 10, 0, 0, 1, 0, 144, 172, 12, 0, 1],
  ["Zane Cole", "Bowler", 1, 0, 12, 26, 4, 1, 8, 0, 0, 1, 0, 138, 121, 10, 0, 2],
  ["Pranav Joshi", "Bowler", 0, 0, 9, 22, 4, 2, 6, 0, 0, 0, 0, 126, 120, 9, 0, 1],
  ["Leo Fernandes", "Bowler", 2, 0, 30, 36, 5, 1, 14, 0, 0, 2, 1, 132, 140, 8, 0, 0],
];

export const MOCK_PLAYERS: PlayerStats[] = ROWS.map((r, i) => ({
  id: `p${i + 1}`, name: r[0], role: r[1], teamIds: [BASE_TEAMS[r[2]].id], captainOf: r[3] ? [BASE_TEAMS[r[2]].id] : [], isCaptain: !!r[3],
  runs: r[4], ballsFaced: r[5], innings: r[6], notOuts: r[7], highestScore: r[8],
  centuries: r[9], halfCenturies: r[10], thirties: r[4] >= 150 ? 2 : r[4] >= 60 ? 1 : 0, fours: r[11], sixes: r[12],
  oversBowled: ballsToOvers(r[13]), runsConceded: r[14], wickets: r[15], fiveWickets: r[16], threeWickets: r[15] >= 8 ? 2 : r[15] >= 3 ? 1 : 0, maidens: r[17],
  matches: r[6],
}));

const rng = (seed: number) => { let s = seed; return () => (s = (s * 9301 + 49297) % 233280) / 233280; };

/** Deterministic fake last-5 innings, newest first. */
export function mockForm(p: PlayerStats): MatchInnings[] {
  const r = rng(p.runs * 31 + p.wickets * 7 + 11);
  return Array.from({ length: 5 }, () =>
    p.role === "Bowler"
      ? { wickets: Math.floor(r() * 4), runsConceded: Math.floor(12 + r() * 30) }
      : { runs: Math.floor(r() * Math.max(60, p.highestScore)), balls: Math.floor(4 + r() * 45), notOut: r() > 0.8 });
}

/** Team records derived from the completed mock matches. */
export const MOCK_TEAMS: Team[] = BASE_TEAMS.map((t) => {
  const played = MOCK_MATCHES.filter((m) => m.status === "completed" && (m.team1Id === t.id || m.team2Id === t.id));
  const won = played.filter((m) => m.winnerTeamId === t.id).length;
  return { ...t, matchesPlayed: played.length, matchesWon: won, matchesLost: played.length - won,
    winPercentage: played.length ? Math.round((won / played.length) * 100) : 0 };
});

export const MOCK_ANNOUNCEMENTS: Announcement[] = [
  { id: "a1", title: "Semi-final fixtures announced", description: "The top two teams on the table meet at Marina Oval on 5 December. Gates open at 1 PM.", date: "2026-11-25" },
  { id: "a2", title: "Scorecards updated", description: "Match 2 stats are now live. Career totals, leaderboards and the Best XI have been refreshed.", date: "2026-11-22" },
  { id: "a3", title: "Welcome to CricketIQ", description: "Track players, compare head to head, and follow the tournament in one place.", date: "2026-11-10" },
];
