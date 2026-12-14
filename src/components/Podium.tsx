import { motion, useReducedMotion } from "framer-motion";
import { Crown } from "lucide-react";
import AnimatedCounter from "./AnimatedCounter";
import { cn } from "@/lib/utils";

export interface PodiumEntry { id: string; name: string; sub?: string; value: number; decimals: number }

const SLOTS = [
  { idx: 1, rank: 2, h: "h-28", tone: "from-slate-300/90 to-slate-500/60", delay: 0.15 },
  { idx: 0, rank: 1, h: "h-40", tone: "from-amber-300 to-amber-600 winner-glow-gold", delay: 0.3 },
  { idx: 2, rank: 3, h: "h-20", tone: "from-orange-400/90 to-orange-700/60", delay: 0 },
];

export default function Podium({ entries }: { entries: PodiumEntry[] }) {
  const reduce = useReducedMotion();
  return (
    <div className="mx-auto flex max-w-md items-end justify-center gap-2 pt-10">
      {SLOTS.map(({ idx, rank, h, tone, delay }) => {
        const e = entries[idx];
        if (!e) return <div key={rank} className="w-1/3" />;
        return (
          <motion.div key={rank} className="relative w-1/3 text-center"
            initial={reduce ? false : { y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 90, damping: 14, delay }}>
            {rank === 1 && !reduce && Array.from({ length: 8 }).map((_, i) => (
              <motion.span key={i} className="absolute bottom-10 h-1.5 w-1.5 rounded-full bg-amber-300"
                style={{ left: `${10 + i * 11}%` }}
                animate={{ y: [0, -110], opacity: [0, 1, 0] }}
                transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.3, ease: "easeOut" }} />
            ))}
            {rank === 1 && <Crown className="mx-auto mb-1 h-6 w-6 text-amber-300" />}
            <div className="truncate px-1 text-xs font-semibold">{e.name}</div>
            {e.sub && <div className="truncate px-1 text-[10px] text-muted-foreground">{e.sub}</div>}
            <div className={cn("mt-2 flex flex-col items-center justify-start rounded-t-lg bg-gradient-to-b pt-3", h, tone)}>
              <span className="font-display text-lg font-black text-background">{rank}</span>
              <AnimatedCounter value={e.value} decimals={e.decimals} className="font-display text-sm font-bold text-background" />
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
