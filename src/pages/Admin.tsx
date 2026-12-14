import { useState } from "react";
import { Link } from "react-router-dom";
import { FileUp } from "lucide-react";
import AdminAnnouncements from "@/components/admin/AdminAnnouncements";
import AdminPlayers from "@/components/admin/AdminPlayers";
import AdminStats from "@/components/admin/AdminStats";
import AdminBulkStats from "@/components/admin/AdminBulkStats";
import DbVersionBanner from "@/components/admin/DbVersionBanner";
import AdminTeams from "@/components/admin/AdminTeams";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "players", label: "Players", el: <AdminPlayers /> },
  { id: "teams", label: "Teams", el: <AdminTeams /> },
  { id: "stats", label: "Manual stats", el: <AdminStats /> },
  { id: "bulk", label: "Paste stats", el: <AdminBulkStats /> },
  { id: "news", label: "Announcements", el: <AdminAnnouncements /> },
];

export default function Admin() {
  const [tab, setTab] = useState("players");
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl text-glow">Admin</h1>
        <Link to="/scorecard-ocr" className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-primary/40 px-4 text-sm text-primary"><FileUp size={16} />Import a scorecard</Link>
      </div>
      <DbVersionBanner />
      <div className="mb-5 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={cn("rounded-full border border-input bg-popover px-4 text-sm", tab === t.id && "border-transparent bg-cyan font-semibold text-primary-foreground")}>{t.label}</button>
        ))}
      </div>
      {TABS.find((t) => t.id === tab)?.el}
    </div>
  );
}
