import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { saveTeam } from "@/lib/admin-api";
import { norm } from "@/lib/name-match";
import type { Team } from "@/lib/types";
import { inputCls } from "@/components/admin/ui";

const NEW = "__new_team__";
const initials = (n: string) => n.split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 3).toUpperCase();

/** Team dropdown with "Add new team…" so a team that isn't in the app yet can be created without leaving the import. */
export default function TeamPicker({ label, value, raw, teams, onPick }:
  { label: string; value: string; raw?: string; teams: Team[]; onPick: (id: string) => void }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false), [name, setName] = useState(""), [short, setShort] = useState(""), [busy, setBusy] = useState(false);
  const printed = (raw ?? "").trim();

  const start = (prefill: string) => { setName(prefill); setShort(initials(prefill)); setOpen(true); };
  const create = async () => {
    const nm = name.trim();
    if (!nm) return toast.error("Enter a team name.");
    if (teams.some((t) => norm(t.name) === norm(nm))) return toast.error("A team with this name already exists. Pick it from the list.");
    setBusy(true);
    try {
      const id = await saveTeam({ name: nm, shortName: short.trim() });
      await qc.refetchQueries({ queryKey: ["teams"] });   // so the new team is in the list before it is selected
      onPick(id); setOpen(false);
      toast.success(`Team “${nm}” created and selected.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn’t create the team.");
    } finally { setBusy(false); }
  };

  return (
    <div>
      <label className="block">
        <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
        <select value={value} onChange={(e) => (e.target.value === NEW ? start(printed) : onPick(e.target.value))} className={inputCls}>
          <option value="">Select team…</option>
          {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          <option value={NEW}>＋ Add new team…</option>
        </select>
      </label>

      {!value && printed && !open && (
        <p className="mt-1 text-[11px] text-amber-300">
          The scorecard says “{printed}”, which isn’t one of your teams.{" "}
          <button type="button" onClick={() => start(printed)} className="mobile-touch-action min-h-0 min-w-0 rounded bg-amber-400/20 px-2 py-0.5 text-amber-200">Create team “{printed}”</button>
        </p>
      )}

      {open && (
        <div className="mt-2 space-y-2 rounded-md border border-primary/30 bg-primary/10 p-3">
          <div className="text-xs text-foreground">New team</div>
          <input value={name} onChange={(e) => { setName(e.target.value); setShort(initials(e.target.value)); }} placeholder="Team name" aria-label="New team name" className={inputCls} />
          <input value={short} maxLength={4} onChange={(e) => setShort(e.target.value.toUpperCase())} placeholder="Short name (e.g. RT)" aria-label="Short name" className={inputCls} />
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={create} className="min-h-[40px] flex-1 rounded-md bg-cyan text-sm font-semibold text-primary-foreground disabled:opacity-60">{busy ? "Creating…" : "Create team"}</button>
            <button type="button" disabled={busy} onClick={() => setOpen(false)} className="min-h-[40px] rounded-md border border-input px-4 text-sm">Cancel</button>
          </div>
          <p className="text-[11px] text-muted-foreground">You can add a logo later in Admin → Teams.</p>
        </div>
      )}
    </div>
  );
}
