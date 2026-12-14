// Pure helpers (no Deno APIs) so they can be unit-tested anywhere.
export interface Bat { name: string; runs: number; balls: number; fours: number; sixes: number; is_out: boolean; dismissal: string | null }
export interface Bowl { name: string; overs: number; maidens: number; runs: number; wickets: number }
export interface Innings { team: string; batting: Bat[]; bowling: Bowl[] }
export interface Extracted {
  match: { date: string | null; venue: string | null; team1: string; team2: string; winner: string | null };
  innings: Innings[];
}

/** Model output -> JSON. Strips code fences, then falls back to the first {...} block. */
export function parseModelJson(text: string): unknown {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(cleaned); } catch { /* fall through */ }
  const m = cleaned.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch { /* fall through */ } }
  throw new Error("Could not read a scorecard from this file. Try a clearer photo or a PDF.");
}

const str = (v: unknown, max = 80) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const int = (v: unknown) => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? Math.min(Math.round(x), 9999) : 0; };
const overs = (v: unknown) => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? Math.round(x * 10) / 10 : 0; };
const NOT_OUT = /not\s*out|did\s*not\s*bat|\bdnb\b|retired\s*not\s*out|^\s*batting\s*$/i;

export function normalizeExtraction(raw: unknown): Extracted {
  const r = (raw ?? {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const m = (r.match ?? {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const date = typeof m.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(m.date) ? m.date : null;

  const innings: Innings[] = (Array.isArray(r.innings) ? r.innings : []).slice(0, 4).map((i: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
    team: str(i?.team),
    batting: (Array.isArray(i?.batting) ? i.batting : []).slice(0, 15).map((b: any): Bat => { // eslint-disable-line @typescript-eslint/no-explicit-any
      const dismissal = str(b?.dismissal, 120) || null;
      return {
        name: str(b?.name), runs: int(b?.runs), balls: int(b?.balls), fours: int(b?.fours), sixes: int(b?.sixes),
        is_out: typeof b?.is_out === "boolean" ? b.is_out : dismissal ? !NOT_OUT.test(dismissal) : true,
        dismissal,
      };
    }).filter((b: Bat) => b.name),
    bowling: (Array.isArray(i?.bowling) ? i.bowling : []).slice(0, 12).map((b: any): Bowl => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
      name: str(b?.name), overs: overs(b?.overs), maidens: int(b?.maidens), runs: int(b?.runs), wickets: Math.min(int(b?.wickets), 10),
    })).filter((b: Bowl) => b.name),
  })).filter((i: Innings) => i.batting.length || i.bowling.length);

  if (!innings.length) throw new Error("No batting or bowling tables were found in this file.");
  return {
    match: { date, venue: str(m.venue) || null, team1: str(m.team1) || innings[0].team, team2: str(m.team2) || innings[1]?.team || "", winner: str(m.winner) || null },
    innings,
  };
}
