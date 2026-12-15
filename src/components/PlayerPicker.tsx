import { useState } from "react";
import type { PlayerStats } from "@/lib/types";

export default function PlayerPicker({ players, value, onChange, label }:
  { players: PlayerStats[]; value?: string; onChange: (id: string) => void; label: string }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState("");
  const sel = players.find((p) => p.id === value);
  const filtered = players.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="relative">
      <input type="search" inputMode="search" autoComplete="off" autoCapitalize="none" aria-label={label} placeholder="Search player…" value={open ? q : sel?.name ?? ""}
        onFocus={() => { setQ(""); setOpen(true); }} onChange={(e) => setQ(e.target.value)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        className="mobile-player-search min-h-[44px] w-full rounded-md border border-input bg-popover px-3 text-sm outline-none focus:border-primary" />
      {open && (
        <ul className="mobile-player-options absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-border bg-popover shadow-cyan">
          {filtered.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">No match</li>}
          {filtered.map((p) => (
            <li key={p.id} onPointerDown={() => { onChange(p.id); setOpen(false); }}
              className="flex min-h-[44px] cursor-pointer items-center justify-between px-3 text-sm hover:bg-primary/15">
              {p.name}<span className="text-xs text-muted-foreground">{p.role}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
