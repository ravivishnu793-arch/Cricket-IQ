import { motion } from "framer-motion";
import { Megaphone } from "lucide-react";
import { useAnnouncements } from "@/hooks/useCricketData";

export default function Announcements() {
  const q = useAnnouncements();
  if (q.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (q.error) return <p className="text-destructive">Could not load announcements: {(q.error as Error).message}</p>;
  const list = q.data ?? [];
  return (
    <div>
      <h1 className="mb-4 text-2xl text-glow">Announcements</h1>
      {list.length === 0 && <p className="py-10 text-center text-muted-foreground">No announcements yet.</p>}
      <div className="space-y-3">
        {list.map((a, i) => (
          <motion.article key={a.id} className="glass-card rounded-lg p-4" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <div className="flex items-start gap-3">
              <Megaphone className="mt-1 shrink-0 text-primary" size={18} />
              <div>
                <h2 className="text-sm">{a.title}</h2>
                <time className="text-[11px] text-muted-foreground">{new Date(a.date).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</time>
                {a.description && <p className="mt-2 text-sm text-muted-foreground">{a.description}</p>}
              </div>
            </div>
          </motion.article>
        ))}
      </div>
    </div>
  );
}
