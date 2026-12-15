import { useMemo } from "react";
import type { NameFields } from "@/lib/ocr";
import type { PlayerStats } from "@/lib/types";
import { cn } from "@/lib/utils";

const NEW = "__new__", IGNORE = "__ignore__";

interface Props {
  row: NameFields; players: PlayerStats[]; teamId: string;
  onChange: (p: Partial<NameFields>) => void;
  /** Called when the admin finishes editing the scorecard name, so the parent can re-run matching. */
  onRename: (name: string) => void;
}

export default function NameCell({ row, players, teamId, onChange, onRename }: Props) {
  const { mine, others } = useMemo(() => ({
    mine: players.filter((p) => teamId && p.teamIds.includes(teamId)),
    others: players.filter((p) => !teamId || !p.teamIds.includes(teamId)),
  }), [players, teamId]);

  const value = row.kind === "new" ? NEW : row.kind === "ignored" ? IGNORE : row.playerId;
  const decided = row.kind === "new" || row.kind === "ignored" ? !!row.rawName.trim() : !!row.playerId && row.confirmed;
  const pending = row.kind === "suggested" && !row.confirmed;

  const choose = (v: string) => {
    if (v === NEW) return onChange({ playerId: "", kind: "new", confirmed: true, alias: false, auto: false });
    if (v === IGNORE) return onChange({ playerId: "", kind: "ignored", confirmed: true, alias: false, auto: false });
    if (!v) return onChange({ playerId: "", kind: "none", confirmed: false, alias: false, auto: false });
    onChange({ playerId: v, kind: "manual", confirmed: true, alias: !!row.rawName.trim() && row.kind !== "exact" && row.kind !== "alias", auto: false });
  };

  const border = decided ? "border-input" : pending ? "border-amber-400" : "border-destructive";

  return (
    <div className="min-w-[210px]">
      <input value={row.rawName} aria-label="Scorecard name" placeholder="Scorecard name"
        onChange={(e) => onChange({ rawName: e.target.value })} onBlur={(e) => onRename(e.target.value)}
        className={cn("mb-1 min-h-[38px] w-full rounded-md border bg-background/60 px-2 text-xs font-medium outline-none focus:border-primary", border)} />
      <select value={value} aria-label="Player" onChange={(e) => choose(e.target.value)}
        className={cn("min-h-[38px] w-full rounded-md border bg-popover px-2 text-xs", border)}>
        <option value="">— choose —</option>
        <option value={NEW}>＋ Create new player</option>
        <option value={IGNORE}>Ignore (scorecard only)</option>
        {mine.length > 0 && <optgroup label="This team">{mine.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>}
        <optgroup label={mine.length ? "Other players" : "Players"}>{others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
      </select>

      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
        {decided && (row.kind === "exact" || row.kind === "alias") && <span className="text-accent">✓ Matched{row.kind === "alias" ? " (alias)" : ""}</span>}
        {decided && (row.kind === "manual" || row.kind === "suggested") && <span className="text-accent">✓ Confirmed</span>}
        {row.kind === "new" && <span className="text-primary">＋ Will be added to Players</span>}
        {row.kind === "ignored" && <span className="text-amber-300">Scorecard only · not added to Players or career stats</span>}
        {pending && (
          <>
            <span className="text-amber-300">Suggested{row.score ? ` ${Math.round(row.score * 100)}%` : ""}</span>
            <button type="button" onClick={() => onChange({ confirmed: true, alias: !!row.rawName.trim() })} className="mobile-touch-action min-h-0 min-w-0 rounded bg-amber-400/20 px-2 py-0.5 text-amber-200">Confirm</button>
          </>
        )}
        {row.kind === "none" && <span className="text-destructive">Choose a player, create new, or ignore</span>}
        {decided && row.kind !== "exact" && row.kind !== "alias" && row.kind !== "new" && row.kind !== "ignored" && row.rawName.trim() && (
          <label className="flex min-h-0 cursor-pointer items-center gap-1 text-muted-foreground">
            <input type="checkbox" checked={row.alias} onChange={(e) => onChange({ alias: e.target.checked })} className="h-3 w-3" />
            Remember “{row.rawName.trim()}”
          </label>
        )}
      </div>
    </div>
  );
}
