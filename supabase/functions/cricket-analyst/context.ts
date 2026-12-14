// Pure helpers (no Deno APIs) so they can be unit-tested anywhere.
/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = Record<string, any>;
export interface Msg { role: "user" | "assistant"; content: string }

const one = (x: any) => (Array.isArray(x) ? x[0] ?? null : x ?? null);
const nz = (v: unknown) => Number(v ?? 0);
const f = (v: number | null, d = 1) => (v == null || !Number.isFinite(v) ? "-" : v.toFixed(d));
const ballsOf = (o: number) => Math.floor(o) * 6 + Math.round((o - Math.floor(o)) * 10);

/** Chat history -> validated messages. Throws a user-facing Error. */
export function validateMessages(body: unknown): Msg[] {
  const arr = (body as any)?.messages;
  if (!Array.isArray(arr) || arr.length === 0) throw new Error("Send at least one message.");
  if (arr.length > 12) throw new Error("This conversation is too long. Clear the chat and start again.");
  const out: Msg[] = arr.map((m: any) => {
    const content = typeof m?.content === "string" ? m.content.trim() : "";
    if ((m?.role !== "user" && m?.role !== "assistant") || !content) throw new Error("Invalid message.");
    if (content.length > 2000) throw new Error("Messages can be at most 2000 characters.");
    return { role: m.role, content };
  });
  if (out[0].role !== "user" || out[out.length - 1].role !== "user") throw new Error("Conversation must start and end with a user message.");
  return out;
}

/** Best-effort per-key sliding window limiter (in-memory, per function instance). */
export function makeLimiter(max: number, windowMs: number, now: () => number = Date.now) {
  const hits = new Map<string, number[]>();
  return (key: string): boolean => {
    const t = now();
    const recent = (hits.get(key) ?? []).filter((x) => t - x < windowMs);
    if (recent.length >= max) { hits.set(key, recent); return false; }
    recent.push(t); hits.set(key, recent);
    if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((x) => t - x < windowMs)) hits.delete(k);
    return true;
  };
}

export interface RawData { players: Row[]; teams: Row[]; matches: Row[]; bat: Row[]; bowl: Row[] }

// ---------------------------------------------------------------------------------------------
// Player profiles and role-fit indices.
// The database has NO ball-by-ball or over-by-over data, so "finisher" or "death bowler" can only be
// estimated from patterns in ordinary stats. Batting position is known only for matches imported
// after the batting-order update. Every index is an ESTIMATE and the context says so.
// ---------------------------------------------------------------------------------------------
const MIN_BAT = { inn: 3, balls: 40 };   // innings and balls faced needed before a batter gets indices
const MIN_BOWL = { balls: 24 };          // 4 overs bowled before a bowler gets indices

interface Agg { inn: number; runs: number; balls: number; outs: number }
const emptyAgg = (): Agg => ({ inn: 0, runs: 0, balls: 0, outs: 0 });

export interface Profile {
  id: string; name: string; role: string; team: string; captain: boolean;
  bat: { inn: number; runs: number; balls: number; no: number; hs: number; avg: number | null; rpi: number | null; sr: number | null; bpi: number | null; bdry: number | null; noRate: number | null;
    thirties: number; fifties: number; hundreds: number; fours: number; sixes: number; rows: number; startRate: number | null; lowRate: number | null; ok: boolean };
  pos: { open: Agg; top: Agg; mid: Agg; low: Agg };
  bowl: { balls: number; runs: number; wkts: number; maidens: number; econ: number | null; avg: number | null; bpw: number | null; mpo: number | null; three: number; five: number; ok: boolean };
  idx: { opener?: number; anchor?: number; finisher?: number; death?: number; newBall?: number };
  adjusted?: boolean;            // opener/finisher scores were adjusted using recorded batting positions
  flags: string[];
}

/** Percent rank of v inside values (0-100). Ties count half. */
const prank = (values: number[], v: number) => {
  if (!values.length) return 50;
  const below = values.filter((x) => x < v).length, same = values.filter((x) => x === v).length;
  return ((below + 0.5 * same) / values.length) * 100;
};
/** Weighted average of percentiles; terms without a value are skipped and the weights re-balanced. */
const blend = (terms: [number, number | null][]) => {
  const use = terms.filter((t): t is [number, number] => t[1] != null);
  const w = use.reduce((s, t) => s + t[0], 0);
  return w ? Math.round(use.reduce((s, t) => s + t[0] * t[1], 0) / w) : undefined;
};

export function buildProfiles(d: RawData): Profile[] {
  const teamName = new Map<string, string>(d.teams.map((t) => [t.id, t.name]));
  const batBy = new Map<string, Row[]>();
  for (const r of d.bat) (batBy.get(r.player_id) ?? batBy.set(r.player_id, []).get(r.player_id)!).push(r);

  const profiles: Profile[] = d.players.map((p) => {
    const b = one(p.batting_stats) ?? {}, w = one(p.bowling_stats) ?? {};
    const tps: Row[] = Array.isArray(p.team_players) ? p.team_players : p.team_players ? [p.team_players] : [];
    const inn = nz(b.innings), runs = nz(b.runs_scored), balls = nz(b.balls_faced), no = nz(b.not_outs);
    const rows = batBy.get(p.id) ?? [];
    const pos = { open: emptyAgg(), top: emptyAgg(), mid: emptyAgg(), low: emptyAgg() };
    for (const r of rows) {
      const o = r.batting_order == null ? null : Number(r.batting_order);
      if (o == null) continue;
      const a = o <= 2 ? pos.open : o <= 4 ? pos.top : o <= 6 ? pos.mid : pos.low;
      a.inn++; a.runs += nz(r.runs); a.balls += nz(r.balls); a.outs += r.is_out ? 1 : 0;
    }
    const outs = inn - no;
    const bb = ballsOf(nz(w.overs_bowled)), rc = nz(w.runs_conceded), wk = nz(w.wickets);
    const bat = {
      inn, runs, balls, no, hs: nz(b.highest_score),
      avg: outs > 0 ? runs / outs : inn > 0 ? runs : null,            // never dismissed: use total runs
      rpi: inn > 0 ? runs / inn : null,                               // runs per innings: not inflated by not-outs
      sr: balls > 0 ? (runs / balls) * 100 : null, bpi: inn > 0 ? balls / inn : null,
      bdry: runs > 0 ? (4 * nz(b.fours) + 6 * nz(b.sixes)) / runs : null, noRate: inn > 0 ? no / inn : null,
      thirties: nz(b.thirties), fifties: nz(b.half_centuries), hundreds: nz(b.centuries), fours: nz(b.fours), sixes: nz(b.sixes),
      rows: rows.length,
      startRate: rows.length >= 3 ? rows.filter((r) => nz(r.runs) >= 30).length / rows.length : null,
      lowRate: rows.length >= 3 ? rows.filter((r) => nz(r.runs) < 10).length / rows.length : null,
      ok: inn >= MIN_BAT.inn && balls >= MIN_BAT.balls,
    };
    const bowl = {
      balls: bb, runs: rc, wkts: wk, maidens: nz(w.maidens), econ: bb > 0 ? (rc / bb) * 6 : null, avg: wk > 0 ? rc / wk : null,
      bpw: wk > 0 ? bb / wk : null, mpo: bb > 0 ? nz(w.maidens) / (bb / 6) : null,
      three: nz(w.three_wicket_hauls), five: nz(w.five_wicket_hauls), ok: bb >= MIN_BOWL.balls,
    };
    return { id: p.id, name: p.name, role: p.role, team: tps.map((t) => teamName.get(t.team_id) ?? "?").join(" + ") || "no team", captain: !!p.is_captain, bat, pos, bowl, idx: {}, flags: [] };
  });

  // ---- indices: percentile of each metric among players with enough data ----
  const batters = profiles.filter((p) => p.bat.ok), bowlers = profiles.filter((p) => p.bowl.ok);
  const col = (ps: Profile[], g: (p: Profile) => number | null) => ps.map(g).filter((x): x is number => x != null);
  const bv = {
    avg: col(batters, (p) => p.bat.avg), rpi: col(batters, (p) => p.bat.rpi), sr: col(batters, (p) => p.bat.sr), bpi: col(batters, (p) => p.bat.bpi),
    bdry: col(batters, (p) => p.bat.bdry), no: col(batters, (p) => p.bat.noRate), start: col(batters, (p) => p.bat.startRate),
  };
  const wv = { econ: col(bowlers, (p) => p.bowl.econ), avg: col(bowlers, (p) => p.bowl.avg), bpw: col(bowlers, (p) => p.bowl.bpw), mpo: col(bowlers, (p) => p.bowl.mpo) };
  const hi = (arr: number[], v: number | null) => (v == null ? null : prank(arr, v));
  const lo = (arr: number[], v: number | null) => (v == null ? null : 100 - prank(arr, v));

  for (const p of batters) {
    const a = hi(bv.avg, p.bat.avg), r = hi(bv.rpi, p.bat.rpi), s = hi(bv.sr, p.bat.sr), bpi = hi(bv.bpi, p.bat.bpi), bd = hi(bv.bdry, p.bat.bdry), no = hi(bv.no, p.bat.noRate), st = hi(bv.start, p.bat.startRate);
    p.idx.opener = blend([[0.3, r], [0.2, s], [0.3, bpi], [0.2, st]]);
    p.idx.anchor = blend([[0.4, r], [0.4, bpi], [0.2, s]]);
    p.idx.finisher = blend([[0.4, s], [0.3, bd], [0.2, no], [0.1, r]]);
    // Real batting positions beat the stat estimate: openers who really opened rise, players who never opened fall.
    const known = p.pos.open.inn + p.pos.top.inn + p.pos.mid.inn + p.pos.low.inn;
    if (known >= 3) {
      const openShare = p.pos.open.inn / known, lateShare = (p.pos.mid.inn + p.pos.low.inn) / known;
      if (p.idx.opener != null) p.idx.opener = Math.round(p.idx.opener * 0.75 + 25 * openShare);
      if (p.idx.finisher != null) p.idx.finisher = Math.round(p.idx.finisher * 0.75 + 25 * lateShare);
      p.adjusted = true;
    }
    // flags that point at coaching topics
    if (p.bat.thirties >= 3 && p.bat.thirties >= 2 * (p.bat.fifties + p.bat.hundreds)) p.flags.push("gets starts (30-49) often but rarely converts to 50+");
    if (a != null && s != null && a >= 65 && s <= 35) p.flags.push("reliable but slow: high average, low strike rate");
    if (a != null && s != null && s >= 65 && a <= 35) p.flags.push("quick but fragile: high strike rate, low average");
    if (p.bat.bdry != null && p.bat.bdry >= 0.7 && p.bat.runs >= 40) p.flags.push(`relies on boundaries (${Math.round(p.bat.bdry * 100)}% of runs): few singles/twos`);
    if (p.bat.lowRate != null && p.bat.lowRate >= 0.5) p.flags.push(`fails often: ${Math.round(p.bat.lowRate * 100)}% of recorded innings under 10`);
  }
  for (const p of bowlers) {
    const e = lo(wv.econ, p.bowl.econ), av = p.bowl.avg == null ? 0 : lo(wv.avg, p.bowl.avg)!, bw = p.bowl.bpw == null ? 0 : lo(wv.bpw, p.bowl.bpw)!, mp = hi(wv.mpo, p.bowl.mpo);
    p.idx.death = blend([[0.55, e], [0.25, av], [0.2, bw]]);        // economy under pressure first
    p.idx.newBall = blend([[0.5, bw], [0.3, mp], [0.2, e]]);       // wicket speed and control first
    if (e != null && bw >= 65 && e <= 35) p.flags.push("takes wickets but expensive: work on control and lines");
    if (e != null && e >= 65 && bw <= 35) p.flags.push("tight but few wickets: work on attacking variations");
    if (p.bowl.wkts === 0) p.flags.push("no wickets yet in " + f(p.bowl.balls / 6) + " overs");
  }
  return profiles;
}

const pct = (n: number | null) => (n == null ? "-" : `${Math.round(n * 100)}%`);
const aggText = (label: string, a: Agg) =>
  a.inn ? `${label} ${a.inn}inn ${a.runs}r avg ${f(a.outs ? a.runs / a.outs : null)} SR ${f(a.balls ? (a.runs / a.balls) * 100 : null)}` : "";

/** Compact text snapshot of the tournament for the system prompt. */
export function buildContext(d: RawData): string {
  const teamName = new Map<string, string>(d.teams.map((t) => [t.id, t.name]));
  const mdate = (r: Row) => String(one(r.matches)?.match_date ?? "");
  const bowlBy = new Map<string, Row[]>(), batBy = new Map<string, Row[]>();
  for (const r of d.bowl) (bowlBy.get(r.player_id) ?? bowlBy.set(r.player_id, []).get(r.player_id)!).push(r);
  for (const r of d.bat) (batBy.get(r.player_id) ?? batBy.set(r.player_id, []).get(r.player_id)!).push(r);
  const newest = (rows: Row[] = []) => [...rows].sort((a, b) => mdate(b).localeCompare(mdate(a))).slice(0, 5);

  const profiles = buildProfiles(d);
  const sorted = [...profiles].sort((a, b) => (b.bat.runs + b.bowl.wkts * 25) - (a.bat.runs + a.bowl.wkts * 25));
  const shown = sorted.slice(0, 60);

  const lines = shown.map((p) => {
    const b = p.bat, w = p.bowl;
    const idx = [
      b.ok ? `opener ${p.idx.opener} | anchor ${p.idx.anchor} | finisher ${p.idx.finisher}${p.adjusted ? " (opener and finisher adjusted for recorded batting positions)" : ""}` : `batting indices n/a (needs ${MIN_BAT.inn}+ innings and ${MIN_BAT.balls}+ balls; has ${b.inn} inn, ${b.balls} balls)`,
      w.ok ? `death ${p.idx.death} | new-ball ${p.idx.newBall}` : `bowling indices n/a (needs ${MIN_BOWL.balls / 6}+ overs; has ${f(w.balls / 6)})`,
    ].join(" ; ");
    const positions = [aggText("pos1-2", p.pos.open), aggText("pos3-4", p.pos.top), aggText("pos5-6", p.pos.mid), aggText("pos7+", p.pos.low)].filter(Boolean).join(", ");
    return [
      `${p.name} | ${p.role}${p.captain ? " (C)" : ""} | ${p.team}`,
      `BAT inn ${b.inn} runs ${b.runs} HS ${b.hs} runs/inn ${f(b.rpi)} avg ${f(b.avg)} SR ${f(b.sr)} balls/inn ${f(b.bpi)} boundary% ${pct(b.bdry)} notout% ${pct(b.noRate)} 100s ${b.hundreds} 50s ${b.fifties} 30s ${b.thirties} 4s ${b.fours} 6s ${b.sixes}`,
      `BOWL overs ${f(w.balls / 6)} wkts ${w.wkts} econ ${f(w.econ, 2)} avg ${f(w.avg)} balls/wkt ${f(w.bpw)} maidens ${w.maidens} 3W ${w.three} 5W ${w.five}`,
      `INDICES (0-100, vs this tournament) ${idx}`,
      positions ? `BATTING POSITIONS ${positions}` : "BATTING POSITIONS not recorded",
      `RECENT bat(newest first) ${newest(batBy.get(p.id)).map((r) => `${r.runs}${r.is_out ? "" : "*"}(${r.balls})`).join(", ") || "-"} ; bowl ${newest(bowlBy.get(p.id)).map((r) => `${r.wickets}/${r.runs}`).join(", ") || "-"}`,
      p.flags.length ? `COACHING FLAGS ${p.flags.join("; ")}` : "",
    ].filter(Boolean).join("\n  ");
  });

  const top = (key: keyof Profile["idx"], n = 3) => {
    const list = profiles.filter((p) => p.idx[key] != null).sort((a, b) => (b.idx[key]! - a.idx[key]!)).slice(0, n);
    return list.length ? list.map((p, i) => {
      const x = key === "death" || key === "newBall"
        ? `econ ${f(p.bowl.econ, 2)}, balls/wkt ${f(p.bowl.bpw)}, ${f(p.bowl.balls / 6)} overs`
        : `${f(p.bat.rpi)} runs/inn, avg ${f(p.bat.avg)}, SR ${f(p.bat.sr)}, ${p.bat.inn} inns${p.adjusted ? ", position-adjusted" : ""}`;
      return `${i + 1}. ${p.name} (index ${p.idx[key]}; ${x})`;
    }).join("; ") : "not enough data yet";
  };

  const teams = d.teams.map((t) => `${t.name} (${t.short_name ?? "-"}): played ${nz(t.matches_played)}, won ${nz(t.matches_won)}, lost ${nz(t.matches_lost)}, win% ${nz(t.win_percentage)}`);
  const totals = new Map<string, number>(), outs = new Map<string, number>();
  for (const r of d.bat) { const k = `${r.match_id}:${r.team_id}`; totals.set(k, (totals.get(k) ?? 0) + nz(r.runs)); outs.set(k, (outs.get(k) ?? 0) + (r.is_out ? 1 : 0)); }
  const matches = [...d.matches].sort((a, b) => String(b.match_date).localeCompare(String(a.match_date))).slice(0, 15).map((m) => {
    const s = (t: string) => (totals.has(`${m.id}:${t}`) ? `${totals.get(`${m.id}:${t}`)}/${outs.get(`${m.id}:${t}`)}` : "-");
    return `${m.match_date} | ${teamName.get(m.team1_id) ?? "?"} ${s(m.team1_id)} vs ${teamName.get(m.team2_id) ?? "?"} ${s(m.team2_id)} | ${m.status}${m.winner_team_id ? ` | winner: ${teamName.get(m.winner_team_id) ?? "?"}` : ""} | ${m.venue ?? ""}`;
  });

  const withPositions = profiles.filter((p) => p.pos.open.inn + p.pos.top.inn + p.pos.mid.inn + p.pos.low.inn > 0).length;
  return [
    "DATA NOTES: there is no ball-by-ball or over-by-over data, so powerplay / middle / death phases are NOT recorded. INDICES estimate role fit from ordinary stats, ranked against the other players with enough data. " +
      `Batting positions exist for ${withPositions} of ${profiles.length} players (only matches imported after the batting-order update).`,
    "", "TOP PICKS (estimates; mention the sample size):",
    `Openers: ${top("opener")}`, `Anchors (hold the innings): ${top("anchor")}`, `Finishers (quick runs late): ${top("finisher")}`,
    `Death-over bowlers (economy under pressure): ${top("death")}`, `New-ball bowlers (wickets, maidens, control): ${top("newBall")}`,
    "", `PLAYERS${profiles.length > shown.length ? ` (top ${shown.length} of ${profiles.length})` : ` (${profiles.length})`}:`, ...lines,
    "", "TEAMS:", ...teams, "", "RECENT MATCHES (team score is sum of batters' runs/wickets lost; extras not tracked):", ...matches,
  ].join("\n");
}
