import type { Badge } from "@/lib/badges";

export default function PlayerBadges({ badges, empty }: { badges: Badge[]; empty?: string }) {
  if (!badges.length) return empty ? <p className="text-xs text-muted-foreground">{empty}</p> : null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {badges.map((b) => (
        <span key={b.id} className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px]">
          {b.emoji} {b.label}
        </span>
      ))}
    </div>
  );
}
