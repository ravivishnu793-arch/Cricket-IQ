import { Crown } from "lucide-react";
import TiltCard from "./TiltCard";
import PlayerBadges from "./PlayerBadges";
import { earnedBadges } from "@/lib/badges";
import { fmt, pSR } from "@/lib/cricket";
import type { PlayerStats } from "@/lib/types";
import { cn } from "@/lib/utils";

const initials = (n: string) => n.split(" ").map((w) => w[0]).slice(0, 2).join("");

export default function PlayerCard({ player: p, teamName, selected, onSelectCompare, onOpen }:
  { player: PlayerStats; teamName?: string; selected: boolean; onSelectCompare: () => void; onOpen: () => void }) {
  return (
    <TiltCard onClick={onOpen} className={cn("player-holo-card glass-card relative mb-4 cursor-pointer break-inside-avoid rounded-lg p-4 shadow-card", selected && "winner-glow-cyan")}>
      {p.isCaptain && (
        <span className="captain-badge absolute right-3 top-3 grid h-7 w-7 place-items-center rounded-full text-sm" title="Captain">C</span>
      )}
      <div className="flex items-center gap-3">
        {p.imageUrl
          ? <img src={p.imageUrl} alt={p.name} className="h-14 w-14 rounded-full object-cover" />
          : <div className="grid h-14 w-14 place-items-center rounded-full bg-cyan font-display text-lg font-black text-primary-foreground">{initials(p.name)}</div>}
        <div className="min-w-0 pr-8">
          <div className="text-[11px] uppercase tracking-widest text-accent">{p.role}</div>
          <h3 className="truncate text-sm">{p.name}</h3>
          {teamName && <div className="text-xs text-muted-foreground">{teamName}</div>}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[["Runs", p.runs], ["SR", fmt(pSR(p))], ["Wkts", p.wickets]].map(([l, v]) => (
          <div key={l as string} className="rounded-md bg-background/40 py-1.5">
            <div className="font-display text-base text-primary">{v}</div>
            <div className="text-[10px] text-muted-foreground">{l}</div>
          </div>
        ))}
      </div>
      <div className="mt-3"><PlayerBadges badges={earnedBadges(p)} /></div>
      <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-muted-foreground" onClick={(e) => e.stopPropagation()}>
        <input type="checkbox" checked={selected} onChange={onSelectCompare} className="h-4 w-4 accent-[hsl(193_100%_50%)]" />
        Compare
      </label>
      {p.isCaptain && <Crown className="pointer-events-none absolute -bottom-3 -right-3 h-16 w-16 text-amber-400/10" />}
    </TiltCard>
  );
}
