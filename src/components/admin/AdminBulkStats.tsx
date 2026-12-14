import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAliases, usePlayers } from "@/hooks/useCricketData";
import { fetchBaseline, saveStats, type StatsInput } from "@/lib/admin-api";
import { checkRecord, parseBulk, TEMPLATE } from "@/lib/bulk-stats";
import { matchName } from "@/lib/name-match";
import { btnCls, ghostBtn } from "./ui";
import { cn } from "@/lib/utils";

interface Row { line: number; rawName: string; values: Partial<StatsInput>; errors: string[]; playerId: string; suggested: boolean; use: boolean }
type Result = { line: number; ok: boolean; message: string };

export default function AdminBulkStats() {
  const players = usePlayers(), aliases = useAliases(), qc = useQueryClient();
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [info, setInfo] = useState<{ columns: string[]; unknown: string[] } | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false), [results, setResults] = useState<Result[] | null>(null);
  const list = players.data ?? [];

  const preview = () => {
    setResults(null);
    const p = parseBulk(text);
    setParseError(p.error ?? null);
    if (p.error) return setRows(null);
    setInfo({ columns: p.columns, unknown: p.unknownHeaders });
    setRows(p.rows.map((r) => {
      const m = matchName(r.rawName, list, aliases.data ?? []);
      return { ...r, playerId: m.playerId, suggested: m.kind === "suggested", use: !!m.playerId && m.kind !== "suggested" && r.errors.length === 0 };
    }));
  };
  const patch = (i: number, p: Partial<Row>) => setRows((rs) => rs!.map((r, k) => (k === i ? { ...r, ...p } : r)));
  const ready = useMemo(() => rows?.filter((r) => r.use && r.playerId && !r.errors.length) ?? [], [rows]);

  const apply = async () => {
    setBusy(true); const out: Result[] = [];
    for (const r of ready) {
      try {
        const current = await fetchBaseline(r.playerId);            // columns not in the paste keep their current value
        const merged = { ...current, ...r.values } as StatsInput;
        const bad = checkRecord(merged);
        if (bad.length) throw new Error(bad.join("; "));
        await saveStats(r.playerId, merged);
        out.push({ line: r.line, ok: true, message: "saved" });
      } catch (e) { out.push({ line: r.line, ok: false, message: e instanceof Error ? e.message : "failed" }); }
    }
    setResults(out); setBusy(false);
    await qc.invalidateQueries({ queryKey: ["players"] }); await qc.invalidateQueries({ queryKey: ["baseline"] });
    const okN = out.filter((x) => x.ok).length;
    okN === out.length ? toast.success(`Saved starting stats for ${okN} player${okN === 1 ? "" : "s"}.`) : toast.warning(`${okN} saved, ${out.length - okN} failed. See the list.`);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-primary/30 bg-primary/10 p-3 text-xs text-muted-foreground">
        <p className="text-foreground">Paste starting stats for many players at once from a spreadsheet. The first line is the header.</p>
        <p className="mt-1">Columns you leave out, and blank cells, are <b>left as they are</b>. Imported matches are added on top afterwards.</p>
        <button type="button" onClick={() => navigator.clipboard?.writeText(TEMPLATE).then(() => toast.success("Header copied. Paste it into your sheet."))} className="mt-2 min-h-0 min-w-0 rounded bg-primary/20 px-2 py-1 text-primary">Copy header template</button>
      </div>

      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={7} spellCheck={false} aria-label="Pasted stats"
        placeholder={`Name\tMatches\tInnings\tRuns\tHS\t50s\tWickets\nArjun Rao\t12\t11\t412\t96\t3\t0`}
        className="w-full rounded-md border border-input bg-popover p-3 font-mono text-xs outline-none focus:border-primary" />
      <button onClick={preview} disabled={!text.trim() || players.isLoading} className={ghostBtn}>Preview</button>
      {parseError && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{parseError}</p>}

      {rows && info && (
        <>
          <p className="text-xs text-muted-foreground">Columns used: {info.columns.join(", ")}.{info.unknown.length > 0 && <span className="text-amber-300"> Ignored columns: {info.unknown.join(", ")}.</span>}</p>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[640px] text-xs">
              <thead className="bg-muted/40 text-left text-muted-foreground"><tr><th className="p-2">Use</th><th>Line</th><th>Name in paste</th><th>Player</th><th>Values</th></tr></thead>
              <tbody>
                {rows.map((r, i) => {
                  const res = results?.find((x) => x.line === r.line);
                  return (
                    <tr key={r.line} className={cn("border-t border-border align-top", res && (res.ok ? "bg-accent/10" : "bg-destructive/10"))}>
                      <td className="p-2"><input type="checkbox" checked={r.use} disabled={!r.playerId || r.errors.length > 0} onChange={(e) => patch(i, { use: e.target.checked })} className="h-4 w-4" aria-label={`Use line ${r.line}`} /></td>
                      <td>{r.line}</td>
                      <td className="pr-2">{r.rawName}{r.errors.map((e) => <div key={e} className="text-destructive">{e}</div>)}</td>
                      <td className="pr-2">
                        <select value={r.playerId} onChange={(e) => patch(i, { playerId: e.target.value, suggested: false, use: !!e.target.value && r.errors.length === 0 })}
                          className={cn("min-h-[36px] w-44 rounded-md border bg-popover px-2", r.playerId ? (r.suggested ? "border-amber-400" : "border-input") : "border-destructive")}>
                          <option value="">No player: skip</option>{list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                        {r.suggested && <div className="text-amber-300">Suggested. Check it, then tick Use.</div>}
                        {!r.playerId && <div className="text-destructive">Not found: skipped</div>}
                      </td>
                      <td className="text-muted-foreground">{Object.entries(r.values).map(([k, v]) => `${k} ${v}`).join(" · ") || "-"}{res && <div className={res.ok ? "text-accent" : "text-destructive"}>{res.ok ? "✓ saved" : `✗ ${res.message}`}</div>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <button onClick={apply} disabled={busy || ready.length === 0} className={cn(btnCls, "max-w-sm")}>{busy ? "Saving…" : `Save starting stats for ${ready.length} player${ready.length === 1 ? "" : "s"}`}</button>
        </>
      )}
    </div>
  );
}
