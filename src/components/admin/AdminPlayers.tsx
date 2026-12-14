import { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import Modal from "@/components/Modal";
import { useAdminAction } from "@/hooks/useAdminAction";
import { usePlayers, useTeams } from "@/hooks/useCricketData";
import { deletePlayer, savePlayer } from "@/lib/admin-api";
import { teamNamesOf } from "@/lib/teams";
import type { PlayerStats, Role } from "@/lib/types";
import { btnCls, dangerBtn, Field, ghostBtn, inputCls } from "./ui";

const ROLES: Role[] = ["Batsman", "Bowler", "All-Rounder", "Wicketkeeper"];
interface Form { id?: string; name: string; role: Role; teams: Record<string, { on: boolean; captain: boolean }>; file: File | null; imageUrl?: string | null }
const blank: Form = { name: "", role: "Batsman", teams: {}, file: null };

export default function AdminPlayers() {
  const players = usePlayers(), teams = useTeams();
  const [form, setForm] = useState<Form | null>(null);
  const tn = useMemo(() => Object.fromEntries((teams.data ?? []).map((t) => [t.id, t.name])), [teams.data]);
  const preview = useMemo(() => (form?.file ? URL.createObjectURL(form.file) : form?.imageUrl ?? null), [form?.file, form?.imageUrl]);
  useEffect(() => () => { if (form?.file && preview) URL.revokeObjectURL(preview); }, [preview]); // eslint-disable-line

  const save = useAdminAction(savePlayer, "Player saved", ["players"], () => setForm(null));
  const del = useAdminAction(deletePlayer, "Player deleted", ["players"]);

  const edit = (p: PlayerStats) => setForm({
    id: p.id, name: p.name, role: p.role, file: null, imageUrl: p.imageUrl,
    teams: Object.fromEntries(p.teamIds.map((id) => [id, { on: true, captain: p.captainOf.includes(id) }])),
  });
  const setTeam = (id: string, patch: Partial<{ on: boolean; captain: boolean }>) =>
    setForm((f) => {
      if (!f) return f;
      const cur = f.teams[id] ?? { on: false, captain: false };
      const next = { ...cur, ...patch };
      if (!next.on) next.captain = false;          // can't captain a team you're not in
      return { ...f, teams: { ...f.teams, [id]: next } };
    });

  const submit = () => {
    if (!form || !form.name.trim()) return;
    save.mutate({
      id: form.id, name: form.name, role: form.role, imageFile: form.file,
      teams: Object.entries(form.teams).filter(([, v]) => v.on).map(([teamId, v]) => ({ teamId, isCaptain: v.captain })),
    });
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm">Players ({players.data?.length ?? 0})</h2>
        <button onClick={() => setForm(blank)} className="flex min-h-[44px] items-center gap-1 rounded-md bg-cyan px-4 text-sm font-semibold text-primary-foreground"><Plus size={16} />Add player</button>
      </div>
      <div className="glass-card divide-y divide-border rounded-lg">
        {(players.data ?? []).map((p) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
            <div className="flex items-center gap-3">
              {p.imageUrl ? <img src={p.imageUrl} alt="" className="h-9 w-9 rounded-full object-cover" /> : <div className="h-9 w-9 rounded-full bg-muted" />}
              <div>
                <div className="text-sm">{p.name}{p.isCaptain && <span className="ml-1 text-amber-400">(C)</span>}</div>
                <div className="text-xs text-muted-foreground">{p.role} · {teamNamesOf(p, tn) || "no team"}</div>
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => edit(p)} className={ghostBtn}>Edit</button>
              <button disabled={del.isPending} onClick={() => confirm(`Delete ${p.name}? This also removes their career stats.`) && del.mutate(p.id)} className={dangerBtn}>Delete</button>
            </div>
          </div>
        ))}
        {players.data?.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">No players yet. Add the first one.</p>}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit player" : "Add player"}>
        {form && (
          <div className="space-y-3">
            <Field label="Name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} /></Field>
            <Field label="Role"><select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })} className={inputCls}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></Field>

            <fieldset>
              <legend className="mb-1 text-xs text-muted-foreground">Teams (tick every team this player plays for)</legend>
              {(teams.data ?? []).length === 0 && <p className="text-xs text-muted-foreground">Add a team first.</p>}
              <div className="divide-y divide-border rounded-md border border-input">
                {(teams.data ?? []).map((t) => {
                  const v = form.teams[t.id] ?? { on: false, captain: false };
                  return (
                    <div key={t.id} className="flex min-h-[44px] items-center justify-between gap-3 px-3">
                      <label className="flex flex-1 cursor-pointer items-center gap-2 text-sm">
                        <input type="checkbox" checked={v.on} onChange={(e) => setTeam(t.id, { on: e.target.checked })} className="h-4 w-4" />{t.name}
                      </label>
                      <label className={`flex items-center gap-1 text-xs ${v.on ? "cursor-pointer text-amber-300" : "text-muted-foreground opacity-50"}`}>
                        <input type="checkbox" disabled={!v.on} checked={v.captain} onChange={(e) => setTeam(t.id, { captain: e.target.checked })} className="h-3.5 w-3.5" />Captain
                      </label>
                    </div>
                  );
                })}
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">Making someone captain replaces that team’s current captain.</p>
            </fieldset>

            <Field label="Photo (optional, max 5 MB)">
              <input type="file" accept="image/*" onChange={(e) => setForm({ ...form, file: e.target.files?.[0] ?? null })} className="block w-full text-xs file:mr-3 file:min-h-[36px] file:rounded-md file:border-0 file:bg-muted file:px-3 file:text-foreground" />
            </Field>
            {preview && <img src={preview} alt="Preview" className="h-20 w-20 rounded-full object-cover" />}
            <button onClick={submit} disabled={save.isPending || !form.name.trim()} className={btnCls}>{save.isPending ? "Saving…" : "Save player"}</button>
          </div>
        )}
      </Modal>
    </div>
  );
}
