import { useState } from "react";
import { Bell } from "lucide-react";
import { useNotifications } from "@/hooks/useNotifications";
import { cn } from "@/lib/utils";

function timeAgo(iso: string) {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const { items, unread, markOne, markAll, clearAll, loading } = useNotifications();
  return (
    <div className="relative">
      <button aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} onClick={() => setOpen((o) => !o)}
        className="relative grid h-11 w-11 place-items-center rounded-full hover:bg-muted">
        <Bell size={20} />
        {unread > 0 && (
          <span className="absolute right-1 top-1 grid h-4 min-w-[16px] place-items-center">
            <span className="absolute inset-0 animate-ring-pulse rounded-full bg-primary" />
            <span className="relative rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{unread > 9 ? "9+" : unread}</span>
          </span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="fixed inset-x-3 top-14 z-50 overflow-hidden rounded-lg border border-primary/30 bg-popover shadow-cyan sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96">
            <div className="flex items-center justify-between border-b border-border px-4 py-2">
              <h3 className="text-xs">Notifications</h3>
              <div className="flex gap-3 text-xs">
                <button onClick={markAll} disabled={!unread} className="min-h-0 text-primary disabled:opacity-40">Mark all read</button>
                <button onClick={clearAll} disabled={!items.length} className="min-h-0 text-muted-foreground disabled:opacity-40">Clear all</button>
              </div>
            </div>
            <ul className="max-h-[60vh] overflow-y-auto">
              {loading && <li className="px-4 py-6 text-center text-sm text-muted-foreground">Loading…</li>}
              {!loading && items.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted-foreground">You’re all caught up.</li>}
              {items.map((n) => (
                <li key={n.id}>
                  <button onClick={() => !n.read && markOne(n.id)} className={cn("block w-full border-b border-border px-4 py-3 text-left", !n.read && "bg-primary/10")}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{n.title}</span>
                      <span className="shrink-0 text-[10px] text-muted-foreground">{timeAgo(n.createdAt)}</span>
                    </div>
                    {n.message && <p className="mt-0.5 text-xs text-muted-foreground">{n.message}</p>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
