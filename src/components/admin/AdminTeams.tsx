import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import Modal from "@/components/Modal";
import { useAdminAction } from "@/hooks/useAdminAction";
import { useTeams } from "@/hooks/useCricketData";
import { deleteTeam, saveTeam } from "@/lib/admin-api";
import type { Team } from "@/lib/types";
import { btnCls, dangerBtn, Field, ghostBtn, inputCls } from "./ui";

interface Form { id?: string; name: string; shortName: string; file: File | null; logoUrl?: string | null }

export default function AdminTeams() {
  const teams = useTeams();
  const [form, setForm] = useState<Form | null>(null);
  const preview = useMemo(() => (form?.file ? URL.createObjectURL(form.file) : form?.logoUrl ?? null), [form?.file, form?.logoUrl]);
  const save = useAdminAction(saveTeam, "Team saved", ["teams"], () => setForm(null));
  const del = useAdminAction(deleteTeam, "Team deleted", ["teams", "players"]);
  const edit = (t: Team) => setForm({ id: t.id, name: t.name, shortName: t.shortName, file: null, logoUrl: t.logoUrl });

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm">Teams ({teams.data?.length ?? 0})</h2>
        <button onClick={() => setForm({ name: "", shortName: "", file: null })} className="flex min-h-[44px] items-center gap-1 rounded-md bg-cyan px-4 text-sm font-semibold text-primary-foreground"><Plus size={16} />Add team</button>
      </div>
      <div className="glass-card divide-y divide-border rounded-lg">
        {(teams.data ?? []).map((t) => (
          <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
            <div className="flex items-center gap-3">
              {t.logoUrl ? <img src={t.logoUrl} alt="" className="h-9 w-9 rounded-full object-cover" />
                : <div className="grid h-9 w-9 place-items-center rounded-full bg-cyan font-display text-[10px] font-black text-primary-foreground">{t.shortName.slice(0, 3)}</div>}
              <div className="text-sm">{t.name} <span className="text-xs text-muted-foreground">({t.shortName})</span></div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => edit(t)} className={ghostBtn}>Edit</button>
              <button disabled={del.isPending} onClick={() => confirm(`Delete ${t.name}?`) && del.mutate(t.id)} className={dangerBtn}>Delete</button>
            </div>
          </div>
        ))}
        {teams.data?.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">No teams yet.</p>}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit team" : "Add team"}>
        {form && (
          <div className="space-y-3">
            <Field label="Team name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} /></Field>
            <Field label="Short name (e.g. CHK)"><input value={form.shortName} maxLength={4} onChange={(e) => setForm({ ...form, shortName: e.target.value.toUpperCase() })} className={inputCls} /></Field>
            <Field label="Logo (optional, max 5 MB)">
              <input type="file" accept="image/*" onChange={(e) => setForm({ ...form, file: e.target.files?.[0] ?? null })} className="block w-full text-xs file:mr-3 file:min-h-[36px] file:rounded-md file:border-0 file:bg-muted file:px-3 file:text-foreground" />
            </Field>
            {preview && <img src={preview} alt="Preview" className="h-20 w-20 rounded-full object-cover" />}
            <button disabled={save.isPending || !form.name.trim()} onClick={() => save.mutate({ id: form.id, name: form.name, shortName: form.shortName, imageFile: form.file })} className={btnCls}>{save.isPending ? "Saving…" : "Save team"}</button>
          </div>
        )}
      </Modal>
    </div>
  );
}
