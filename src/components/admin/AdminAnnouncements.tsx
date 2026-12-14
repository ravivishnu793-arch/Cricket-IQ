import { useState } from "react";
import { useAdminAction } from "@/hooks/useAdminAction";
import { useAnnouncements } from "@/hooks/useCricketData";
import { addAnnouncement, deleteAnnouncement } from "@/lib/admin-api";
import { btnCls, dangerBtn, Field, inputCls } from "./ui";

const today = () => new Date().toISOString().slice(0, 10);

export default function AdminAnnouncements() {
  const list = useAnnouncements();
  const [title, setTitle] = useState(""), [description, setDescription] = useState(""), [date, setDate] = useState(today());
  const add = useAdminAction(addAnnouncement, "Announcement posted and users notified", ["announcements"], () => { setTitle(""); setDescription(""); setDate(today()); });
  const del = useAdminAction(deleteAnnouncement, "Announcement deleted", ["announcements"]);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="glass-card h-fit space-y-3 rounded-lg p-4">
        <h2 className="text-sm">Post announcement</h2>
        <Field label="Title"><input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} /></Field>
        <Field label="Details"><textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className={inputCls + " py-2"} /></Field>
        <Field label="Date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
        <p className="text-xs text-muted-foreground">Posting sends a notification to every signed-in user.</p>
        <button disabled={add.isPending || !title.trim()} onClick={() => add.mutate({ title, description, date })} className={btnCls}>{add.isPending ? "Posting…" : "Post announcement"}</button>
      </div>
      <div className="glass-card divide-y divide-border rounded-lg">
        {(list.data ?? []).map((a) => (
          <div key={a.id} className="flex items-start justify-between gap-3 p-4">
            <div><div className="text-sm font-medium">{a.title}</div><div className="text-xs text-muted-foreground">{a.date}</div></div>
            <button disabled={del.isPending} onClick={() => confirm(`Delete “${a.title}”?`) && del.mutate(a.id)} className={dangerBtn}>Delete</button>
          </div>
        ))}
        {list.data?.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Nothing posted yet.</p>}
      </div>
    </div>
  );
}
