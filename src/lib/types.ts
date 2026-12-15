export type Role = "Batsman" | "Bowler" | "All-Rounder" | "Wicketkeeper";
export const ROLE_PLURAL: Record<Role, string> = { Batsman: "Batsmen", Bowler: "Bowlers", "All-Rounder": "All-Rounders", Wicketkeeper: "Wicketkeepers" };

/** Flat player + career stats, as the UI consumes it (join players, batting_stats, bowling_stats). */
export interface PlayerStats {
  id: string;
  name: string;
  role: Role;
  isCaptain: boolean;
  imageUrl?: string | null;
  teamIds: string[];     // a player can belong to several teams
  captainOf: string[];   // the teams (subset of teamIds) this player captains
  // batting
  matches: number; innings: number; runs: number; highestScore: number;
  centuries: number; halfCenturies: number; thirties: number; fours: number; sixes: number;
  ballsFaced: number; notOuts: number;
  // bowling (oversBowled is cricket notation, e.g. 10.4)
  oversBowled: number; wickets: number; runsConceded: number; maidens: number; fiveWickets: number; threeWickets: number;
}

export interface MatchInnings {
  runs?: number; balls?: number; notOut?: boolean;   // batting
  wickets?: number; runsConceded?: number;            // bowling
}

export interface Team {
  id: string; name: string; shortName: string; logoUrl?: string | null;
  matchesPlayed: number; matchesWon: number; matchesLost: number; winPercentage: number;
  captainId?: string | null; viceCaptainId?: string | null;
}

export type MatchStatus = "upcoming" | "live" | "completed";
export interface TeamScore { runs: number; wickets: number; balls: number }
export interface MatchSummary {
  id: string; date: string; team1Id: string; team2Id: string; winnerTeamId: string | null;
  venue: string; status: MatchStatus; scores: Record<string, TeamScore>;
}
export interface BatRow { playerId: string | null; name?: string; teamId: string; runs: number; balls: number; fours: number; sixes: number; isOut: boolean; dismissal?: string | null }
export interface BowlRow { playerId: string | null; name?: string; teamId: string; overs: number; maidens: number; runs: number; wickets: number; economy: number | null }
export interface Scorecard { batting: BatRow[]; bowling: BowlRow[] }

export interface Announcement { id: string; title: string; description: string; date: string }
export interface AppNotification { id: string; title: string; message: string; type: "announcement" | "stat_update"; read: boolean; createdAt: string }
