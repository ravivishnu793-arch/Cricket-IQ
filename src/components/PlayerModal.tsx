import * as Dialog from "@radix-ui/react-dialog";
import { PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer } from "recharts";
import { X } from "lucide-react";
import PlayerBadges from "./PlayerBadges";
import ShareCardButton from "./ShareCardButton";
import FormGuide from "./FormGuide";
import { earnedBadges } from "@/lib/badges";
import { fmt, formatOvers, oversToBalls, pAvg, pBowlAvg, pEco, pSR } from "@/lib/cricket";
import { skillAxes } from "@/lib/skills";
import { useForm, useTeams } from "@/hooks/useCricketData";
import { cardFileName, renderPlayerCard } from "@/lib/share-stats-card";
import type { PlayerStats } from "@/lib/types";


export default function PlayerModal({ player: p, pool, onClose }: { player: PlayerStats | null; pool: PlayerStats[]; onClose: () => void }) {
  const form = useForm(p);
  const teams = useTeams();
  const myTeams = (p?.teamIds ?? []).map((id) => teams.data?.find((t) => t.id === id)).filter((t): t is NonNullable<typeof t> => !!t);
  const teamNames = myTeams.map((t) => t.name).join(", ");
  const stats = p ? [
    ["Matches", p.matches], ["Innings", p.innings], ["Runs", p.runs], ["Avg", fmt(pAvg(p))], ["SR", fmt(pSR(p))], ["HS", p.highestScore],
    ["100s / 50s / 30s", `${p.centuries}/${p.halfCenturies}/${p.thirties}`], ["4s / 6s", `${p.fours}/${p.sixes}`],
    ["Overs", formatOvers(oversToBalls(p.oversBowled))], ["Wickets", p.wickets], ["5W / 3W hauls", `${p.fiveWickets}/${p.threeWickets}`], ["Economy", fmt(pEco(p), 2)], ["Bowl avg", fmt(pBowlAvg(p))],
  ] : [];
  return (
    <Dialog.Root open={!!p} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[94vw] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-primary/30 bg-popover p-5 shadow-cyan">
          {p && (
            <>
              <Dialog.Close className="absolute right-3 top-3 grid place-items-center rounded-full hover:bg-muted" aria-label="Close"><X size={18} /></Dialog.Close>
              <div className="text-[11px] uppercase tracking-widest text-accent">{p.role}</div>
              <Dialog.Title className="text-xl text-glow">{p.name}{p.isCaptain && <span className="ml-2 text-amber-400">(C)</span>}</Dialog.Title>
              <Dialog.Description className="sr-only">Career statistics for {p.name}</Dialog.Description>

              <div className="mt-4 grid grid-cols-3 gap-2">
                {stats.map(([l, v]) => (
                  <div key={l as string} className="glass-card rounded-md p-2 text-center">
                    <div className="font-display text-base text-primary">{v}</div>
                    <div className="text-[10px] text-muted-foreground">{l}</div>
                  </div>
                ))}
              </div>

              <h4 className="mb-2 mt-5 text-xs text-muted-foreground">Recent form</h4>
              {form.isLoading ? <p className="text-xs text-muted-foreground">Loading…</p> : <FormGuide player={p} innings={form.data ?? []} />}

              <h4 className="mb-2 mt-5 text-xs text-muted-foreground">Hall of Fame</h4>
              <PlayerBadges badges={earnedBadges(p)} empty="No badges earned yet." />

              <h4 className="mb-1 mt-5 text-xs text-muted-foreground">Skill matrix</h4>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={skillAxes(p, pool)} outerRadius="75%">
                    <PolarGrid stroke="hsl(210 46% 29%)" />
                    <PolarAngleAxis dataKey="skill" tick={{ fill: "hsl(214 41% 78%)", fontSize: 11 }} />
                    <Radar dataKey="value" stroke="hsl(193 100% 50%)" fill="hsl(193 100% 50%)" fillOpacity={0.35} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>

              <ShareCardButton label="Share stats card" filename={cardFileName(p.name, "player")}
                render={() => renderPlayerCard({ player: p, pool, teamName: teamNames || undefined, logoUrl: myTeams[0]?.logoUrl })} />
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
