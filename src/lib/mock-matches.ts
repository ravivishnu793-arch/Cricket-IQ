import type { BatRow, BowlRow, Scorecard } from "./types";

export const MOCK_MATCHES = [
  { id: "m1", date: "2026-11-15", team1Id: "t1", team2Id: "t2", winnerTeamId: "t1", venue: "Marina Oval", status: "completed" as const },
  { id: "m2", date: "2026-11-21", team1Id: "t2", team2Id: "t3", winnerTeamId: "t3", venue: "Brabourne Ground", status: "completed" as const },
  { id: "m3", date: "2026-12-05", team1Id: "t1", team2Id: "t3", winnerTeamId: null, venue: "Marina Oval", status: "upcoming" as const },
];

// bat: player, team, runs, balls, 4s, 6s, out(1/0)    bowl: player, team, overs, maidens, runs, wickets
type Bat = [string, string, number, number, number, number, 0 | 1];
type Bowl = [string, string, number, number, number, number];
const bat = (rows: Bat[]): BatRow[] => rows.map(([playerId, teamId, runs, balls, fours, sixes, o]) => ({ playerId, teamId, runs, balls, fours, sixes, isOut: !!o }));
const bowl = (rows: Bowl[]): BowlRow[] => rows.map(([playerId, teamId, overs, maidens, runs, wickets]) => ({
  playerId, teamId, overs, maidens, runs, wickets, economy: overs > 0 ? +(runs / (Math.floor(overs) + (overs % 1) * 10 / 6) ).toFixed(2) : null }));

export const MOCK_SCORECARDS: Record<string, Scorecard> = {
  m1: {
    batting: bat([
      ["p1", "t1", 58, 38, 5, 2, 1], ["p4", "t1", 34, 26, 3, 1, 1], ["p7", "t1", 27, 19, 2, 1, 1], ["p10", "t1", 15, 14, 1, 0, 1], ["p12", "t1", 6, 5, 0, 0, 0],
      ["p2", "t2", 61, 40, 6, 3, 1], ["p5", "t2", 22, 20, 2, 0, 1], ["p8", "t2", 18, 15, 1, 1, 1], ["p11", "t2", 8, 6, 1, 0, 1], ["p14", "t2", 3, 4, 0, 0, 1],
    ]),
    bowling: bowl([
      ["p12", "t1", 4, 1, 22, 3], ["p15", "t1", 4, 0, 29, 1], ["p7", "t1", 3, 0, 24, 1],
      ["p11", "t2", 4, 0, 31, 2], ["p14", "t2", 4, 0, 34, 1], ["p8", "t2", 3, 0, 28, 1],
    ]),
  },
  m2: {
    batting: bat([
      ["p2", "t2", 24, 22, 2, 1, 1], ["p5", "t2", 41, 33, 4, 1, 1], ["p8", "t2", 12, 10, 1, 0, 1], ["p14", "t2", 5, 6, 0, 0, 1],
      ["p3", "t3", 66, 45, 7, 2, 0], ["p6", "t3", 31, 24, 3, 1, 1], ["p9", "t3", 20, 15, 2, 0, 0],
    ]),
    bowling: bowl([
      ["p13", "t3", 4, 0, 27, 2], ["p16", "t3", 4, 1, 19, 2], ["p6", "t3", 2, 0, 18, 0],
      ["p11", "t2", 4, 1, 26, 1], ["p14", "t2", 4, 0, 30, 0],
    ]),
  },
  m3: { batting: [], bowling: [] },
};
