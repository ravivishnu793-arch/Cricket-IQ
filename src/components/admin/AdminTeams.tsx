import { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import Modal from "@/components/Modal";
import { useAdminAction } from "@/hooks/useAdminAction";
import { usePlayers, useTeams } from "@/hooks/useCricketData";
import { deleteTeam, saveTeam } from "@/lib/admin-api";
import type { Team } from "@/lib/types";
import { btnCls, dangerBtn, Field, ghostBtn, inputCls } from "./ui";

interface Form {
  id?: string; name: string; shortName: string; file: File | null; logoUrl?: string | null;
  matchesPlayed: number; wins: number; losses: number; captainId: string; viceCaptainId: string; squadIds: string[];
}

export default function AdminTeams() {
  const teams = useTeams(), players = usePlayers();
  const [form, setForm] = useState<Form | null>(null);
  const preview = useMemo(() => (form?.file ? URL.createObjectURL(form.file) : form?.logoUrl ?? null), [form?.file, form?.logoUrl]);
  useEffect(() => () => { if (form?.file && preview?.startsWith("blob:")) URL.revokeObjectURL(preview); }, [form?.file, preview]);
  const save = useAdminAction(saveTeam, "Team saved", ["teams"], () => setForm(null));
  const del = useAdminAction(deleteTeam, "Team deleted", ["teams", "players"]);
  const edit = (t: Team) => {
    const roster = (players.data ?? []).filter((p) => p.teamIds.includes(t.id));
    setForm({
      id: t.id, name: t.name, shortName: t.shortName, file: null, logoUrl: t.logoUrl,
      matchesPlayed: t.matchesPlayed, wins: t.matchesWon, losses: t.matchesLost,
      captainId: t.captainId ?? roster.find((p) => p.captainOf.includes(t.id))?.id ?? "",
      viceCaptainId: t.viceCaptainId ?? "", squadIds: roster.map((p) => p.id),
    });
  };
  const setLeader = (field: "captainId" | "viceCaptainId", playerId: string) => setForm((current) => current && ({
    ...current, [field]: playerId, squadIds: playerId ? [...new Set([...current.squadIds, playerId])] : current.squadIds,
  }));
  const setSquadMember = (playerId: string, selected: boolean) => setForm((current) => {
    if (!current) return current;
    return {
      ...current,
      squadIds: selected ? [...new Set([...current.squadIds, playerId])] : current.squadIds.filter((id) => id !== playerId),
      captainId: !selected && current.captainId === playerId ? "" : current.captainId,
      viceCaptainId: !selected && current.viceCaptainId === playerId ? "" : current.viceCaptainId,
    };
  });
  const winPercentage = form && form.matchesPlayed > 0 ? ((form.wins / form.matchesPlayed) * 100).toFixed(2) : "0.00";

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm">Teams ({teams.data?.length ?? 0})</h2>
        <button onClick={() => setForm({ name: "", shortName: "", file: null, matchesPlayed: 0, wins: 0, losses: 0, captainId: "", viceCaptainId: "", squadIds: [] })} className="flex min-h-[44px] items-center gap-1 rounded-md bg-cyan px-4 text-sm font-semibold text-primary-foreground"><Plus size={16} />Add team</button>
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
              <button disabled={players.isLoading || !players.data} onClick={() => edit(t)} className={ghostBtn}>Edit</button>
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
            {preview && <img src={preview} alt="Team logo preview" className="h-20 w-20 rounded-full border border-primary/30 object-cover" />}

            <fieldset>
              <legend className="mb-1 text-xs text-muted-foreground">Performance stats</legend>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Matches played"><input type="number" min={0} step={1} value={form.matchesPlayed} onChange={(e) => setForm({ ...form, matchesPlayed: Math.max(0, Number(e.target.value) || 0) })} className={inputCls} /></Field>
                <Field label="Wins"><input type="number" min={0} step={1} value={form.wins} onChange={(e) => setForm({ ...form, wins: Math.max(0, Number(e.target.value) || 0) })} className={inputCls} /></Field>
                <Field label="Losses"><input type="number" min={0} step={1} value={form.losses} onChange={(e) => setForm({ ...form, losses: Math.max(0, Number(e.target.value) || 0) })} className={inputCls} /></Field>
                <Field label="Win percentage"><input readOnly value={`${winPercentage}%`} className={`${inputCls} opacity-75`} /></Field>
              </div>
            </fieldset>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Captain">
                <select value={form.captainId} onChange={(e) => setLeader("captainId", e.target.value)} className={inputCls}>
                  <option value="">Not assigned</option>{(players.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </Field>
              <Field label="Vice Captain">
                <select value={form.viceCaptainId} onChange={(e) => setLeader("viceCaptainId", e.target.value)} className={inputCls}>
                  <option value="">Not assigned</option>{(players.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </Field>
            </div>

            <fieldset>
              <legend className="mb-1 text-xs text-muted-foreground">Squad ({form.squadIds.length} selected)</legend>
              <div className="grid max-h-56 grid-cols-1 gap-1 overflow-y-auto rounded-md border border-input p-2 sm:grid-cols-2">
                {(players.data ?? []).map((p) => (
                  <label key={p.id} className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded px-2 text-sm hover:bg-muted/60">
                    <input type="checkbox" checked={form.squadIds.includes(p.id)} onChange={(e) => setSquadMember(p.id, e.target.checked)} className="h-4 w-4" />
                    <span className="truncate">{p.name}</span><span className="ml-auto text-[11px] text-muted-foreground">{p.role}</span>
                  </label>
                ))}
                {players.data?.length === 0 && <p className="p-2 text-xs text-muted-foreground">Add players before selecting a squad.</p>}
              </div>
            </fieldset>

            <button disabled={save.isPending || !form.name.trim()} onClick={() => save.mutate({
              id: form.id, name: form.name, shortName: form.shortName, imageFile: form.file,
              matchesPlayed: form.matchesPlayed, wins: form.wins, losses: form.losses,
              captainId: form.captainId, viceCaptainId: form.viceCaptainId, squadIds: form.squadIds,
            })} className={btnCls}>{save.isPending ? "Saving…" : form.id ? "Update team" : "Create team"}</button>
          </div>
        )}
      </Modal>
    </div>
  );
}
