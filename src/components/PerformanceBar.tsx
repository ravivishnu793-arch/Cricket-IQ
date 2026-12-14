import { motion, useReducedMotion } from "framer-motion";
import { fmt } from "@/lib/cricket";
import { cn } from "@/lib/utils";

export default function PerformanceBar({ label, a, b, higherBetter = true, decimals = 0 }:
  { label: string; a: number | null; b: number | null; higherBetter?: boolean; decimals?: number }) {
  const reduce = useReducedMotion();
  const max = Math.max(a ?? 0, b ?? 0) || 1;
  const winner = a == null || b == null || a === b ? null : (higherBetter ? a > b : a < b) ? "a" : "b";
  const bar = (v: number | null, side: "a" | "b") => (
    <div className={cn("flex", side === "a" ? "justify-end" : "justify-start")}>
      <motion.div className={cn("h-3 rounded-full", side === "a" ? "bg-primary" : "bg-amber-400", winner === side && (side === "a" ? "winner-glow-cyan" : "winner-glow-gold"))}
        initial={reduce ? false : { width: 0 }} animate={{ width: `${((v ?? 0) / max) * 100}%` }} transition={{ duration: 0.8, ease: "easeOut" }} />
    </div>
  );
  return (
    <div className="my-4">
      <div className="mb-1 text-center text-[11px] uppercase tracking-widest text-muted-foreground">{label}{!higherBetter && " (lower is better)"}</div>
      <div className="grid grid-cols-2 gap-1">
        <div>{bar(a, "a")}<div className={cn("mt-1 text-right font-display text-sm", winner === "a" && "text-primary text-glow")}>{fmt(a, decimals)}</div></div>
        <div>{bar(b, "b")}<div className={cn("mt-1 text-left font-display text-sm", winner === "b" && "text-amber-400")}>{fmt(b, decimals)}</div></div>
      </div>
    </div>
  );
}
