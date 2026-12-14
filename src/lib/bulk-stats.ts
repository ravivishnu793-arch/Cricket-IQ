import type { StatsInput } from "./admin-api";

/** Spreadsheet column headers we understand, after lower-casing and removing spaces and punctuation. */
const HEADERS: Record<keyof StatsInput | "name", string[]> = {
  name: ["name", "player", "playername"],
  matches: ["matches", "mat", "mats", "played"],
  innings: ["innings", "inns", "inn", "i"],
  runs: ["runs", "r", "runsscored"],
  highestScore: ["hs", "highscore", "highest", "highestscore", "best"],
  centuries: ["100s", "100", "hundreds", "centuries"],
  halfCenturies: ["50s", "50", "fifties", "halfcenturies"],
  thirties: ["30s", "30", "thirties"],
  fours: ["4s", "4", "fours"],
  sixes: ["6s", "6", "sixes"],
  ballsFaced: ["balls", "ballsfaced", "bf", "b"],
  notOuts: ["notouts", "no", "nos", "n/o"],
  oversBowled: ["overs", "o", "oversbowled"],
  wickets: ["wickets", "wkts", "w", "wk"],
  runsConceded: ["runsconceded", "conceded", "rc", "runsgiven"],
  maidens: ["maidens", "maiden", "mdn", "mdns"],
  fiveWickets: ["5w", "5wi", "fivewickets", "5wickets", "fifers"],
  threeWickets: ["3w", "3wi", "threewickets", "3wickets"],
};
const key = (h: string) => h.toLowerCase().replace(/[^a-z0-9/]/g, "");
const LOOKUP = new Map<string, keyof typeof HEADERS>();
(Object.entries(HEADERS) as [keyof typeof HEADERS, string[]][]).forEach(([k, names]) => names.forEach((n) => LOOKUP.set(n, k)));

export const TEMPLATE = ["Name", "Matches", "Innings", "Runs", "HS", "100s", "50s", "30s", "4s", "6s", "Balls", "NotOuts", "Overs", "Wickets", "RunsConceded", "Maidens", "5W", "3W"].join("\t");

export interface BulkRow { line: number; rawName: string; values: Partial<StatsInput>; errors: string[] }
export interface BulkParse { rows: BulkRow[]; columns: string[]; unknownHeaders: string[]; error?: string }

const INT_FIELDS = new Set(["matches", "innings", "runs", "highestScore", "centuries", "halfCenturies", "thirties", "fours", "sixes", "ballsFaced", "notOuts", "wickets", "runsConceded", "maidens", "fiveWickets", "threeWickets"]);

/** Parse text pasted from a spreadsheet (tab, comma or semicolon separated; the first line is the header). */
export function parseBulk(text: string): BulkParse {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], columns: [], unknownHeaders: [], error: "Paste the header line and at least one player row." };
  const sep = lines[0].includes("\t") ? "\t" : lines[0].includes(";") ? ";" : ",";
  const headers = lines[0].split(sep).map((h) => h.trim());
  const cols = headers.map((h) => LOOKUP.get(key(h)) ?? null);
  const nameCol = cols.indexOf("name");
  if (nameCol < 0) return { rows: [], columns: [], unknownHeaders: [], error: "The header line needs a Name column." };
  const unknownHeaders = headers.filter((_, i) => cols[i] === null && headers[i]);
  const columns = cols.filter((c): c is keyof StatsInput => !!c && c !== "name");
  if (!columns.length) return { rows: [], columns: [], unknownHeaders, error: "No stat columns were recognised. Check the header names (Runs, Wickets, 50s…)." };

  const rows: BulkRow[] = lines.slice(1).map((l, i) => {
    const cells = l.split(sep).map((c) => c.trim());
    const values: Partial<StatsInput> = {}, errors: string[] = [];
    cols.forEach((c, ci) => {
      if (!c || c === "name") return;
      const raw = cells[ci] ?? "";
      if (raw === "" || raw === "-") return;                 // blank means "leave as it is"
      const n = Number(raw.replace(/,/g, ""));
      if (!Number.isFinite(n) || n < 0) return void errors.push(`${headers[ci]} is not a valid number (“${raw}”)`);
      if (INT_FIELDS.has(c) && !Number.isInteger(n)) return void errors.push(`${headers[ci]} must be a whole number`);
      if (c === "oversBowled" && (Math.abs(n * 10 - Math.round(n * 10)) > 1e-9 || Math.round(n * 10) % 10 > 5)) return void errors.push("Overs must use cricket notation like 10.4");
      (values as Record<string, number>)[c] = n;
    });
    return { line: i + 2, rawName: cells[nameCol] ?? "", values, errors };
  }).filter((r) => r.rawName || Object.keys(r.values).length);
  return { rows, columns, unknownHeaders };
}

/** Cross-field checks on the finished record (after merging with the player's current starting stats). */
export function checkRecord(v: StatsInput): string[] {
  const e: string[] = [];
  if (v.notOuts > v.innings) e.push("Not outs can’t exceed innings");
  if (v.highestScore > v.runs) e.push("High score can’t exceed total runs");
  return e;
}
