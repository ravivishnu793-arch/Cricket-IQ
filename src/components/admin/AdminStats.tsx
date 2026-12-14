import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useForm, type Path } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import PlayerPicker from "@/components/PlayerPicker";
import { useAdminAction } from "@/hooks/useAdminAction";
import { usePlayers } from "@/hooks/useCricketData";
import { fetchBaseline, saveStats, type StatsInput } from "@/lib/admin-api";
import { btnCls, Err, inputCls } from "./ui";

const int = z.number({ invalid_type_error: "Required" }).int("Whole number").min(0, "0 or more");
const schema = z.object({
  matches: int, innings: int, runs: int, highestScore: int, centuries: int, halfCenturies: int, thirties: int,
  fours: int, sixes: int, ballsFaced: int, notOuts: int,
  oversBowled: z.number({ invalid_type_error: "Required" }).min(0, "0 or more").refine(
    (v) => Math.abs(v * 10 - Math.round(v * 10)) < 1e-9 && Math.round(v * 10) % 10 <= 5, "Use cricket notation like 10.4 (balls 0–5)"),
  wickets: int, runsConceded: int, maidens: int, fiveWickets: int, threeWickets: int,
}).refine((v) => v.notOuts <= v.innings, { path: ["notOuts"], message: "Can’t exceed innings" })
  .refine((v) => v.highestScore <= v.runs, { path: ["highestScore"], message: "Can’t exceed total runs" });

const BAT: [Path<StatsInput>, string][] = [["matches", "Matches"], ["innings", "Innings"], ["runs", "Runs"], ["highestScore", "High score"], ["centuries", "100s"], ["halfCenturies", "50s"], ["thirties", "30s (30–49)"], ["fours", "4s"], ["sixes", "6s"], ["ballsFaced", "Balls faced"], ["notOuts", "Not outs"]];
const BOWL: [Path<StatsInput>, string][] = [["oversBowled", "Overs (e.g. 10.4)"], ["wickets", "Wickets"], ["runsConceded", "Runs conceded"], ["maidens", "Maidens"], ["fiveWickets", "5-wicket hauls (5+)"], ["threeWickets", "3-wicket hauls (3–4)"]];

export default function AdminStats() {
  const players = usePlayers();
  const list = players.data ?? [];
  const [pid, setPid] = useState<string>();
  const player = list.find((p) => p.id === pid) ?? list[0];

  // The form edits the STARTING stats (before the matches recorded in the app).
  const base = useQuery({ queryKey: ["baseline", player?.id], queryFn: () => fetchBaseline(player!.id), enabled: !!player });
  const f = useForm<StatsInput>({ resolver: zodResolver(schema) });
  useEffect(() => { if (base.data) f.reset(base.data); }, [base.data]); // eslint-disable-line
  const save = useAdminAction((v: StatsInput) => saveStats(player!.id, v), "Starting stats saved. Career totals updated.", ["players", "baseline"]);

  if (!player) return <p className="text-sm text-muted-foreground">Add a player first.</p>;
  const errs = f.formState.errors as Record<string, { message?: string }>;
  const field = ([name, label]: [Path<StatsInput>, string]) => (
    <label key={name} className="block">
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      <input type="number" step={name === "oversBowled" ? "0.1" : "1"} inputMode="decimal" {...f.register(name, { valueAsNumber: true })} className={inputCls} />
      <Err m={errs[name]?.message} />
    </label>
  );

  return (
    <div>
      <div className="mb-3 max-w-sm"><PlayerPicker label="Player" players={list} value={player.id} onChange={setPid} /></div>

      <div className="mb-4 rounded-md border border-primary/30 bg-primary/10 p-3 text-xs text-muted-foreground">
        <p className="mb-1 text-foreground">These are <b>starting stats</b>: what the player had <b>before</b> the matches recorded in this app.</p>
        <p>Imported scorecards are <b>added on top</b> and never overwrite them. Deleting a match removes only that match’s part.</p>
        <p className="mt-2 text-foreground">Career totals right now: {player.runs} runs · {player.wickets} wickets · {player.innings} innings</p>
      </div>

      {base.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : (
        <form onSubmit={f.handleSubmit((v) => save.mutate(v))} noValidate className="space-y-5">
          <section><h3 className="mb-2 text-xs text-accent">Batting (starting)</h3><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{BAT.map(field)}</div></section>
          <section><h3 className="mb-2 text-xs text-accent">Bowling (starting)</h3><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{BOWL.map(field)}</div></section>
          <p className="text-xs text-muted-foreground">Strike rate, average and economy are calculated for you.</p>
          <button disabled={save.isPending} className={btnCls + " max-w-xs"}>{save.isPending ? "Saving…" : `Save starting stats for ${player.name}`}</button>
        </form>
      )}
    </div>
  );
}
