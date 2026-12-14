import { supabase } from "./supabase";
import { validateFile, type Extracted, type ImportPayload } from "./ocr";

/* eslint-disable @typescript-eslint/no-explicit-any */
const db = () => { if (!supabase) throw new Error("Supabase isn’t connected."); return supabase; };

/** Upload to the private `scorecards` bucket and create the ocr_imports record. */
export async function uploadScorecard(file: File, userId: string): Promise<string> {
  const bad = validateFile(file);
  if (bad) throw new Error(bad);
  const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${userId}/${Date.now()}.${ext}`;
  const up = await db().storage.from("scorecards").upload(path, file, { contentType: file.type });
  if (up.error) throw new Error(up.error.message);
  const row = await db().from("ocr_imports").insert({ file_url: path, status: "pending", created_by: userId }).select("id").single();
  if (row.error) throw new Error(row.error.message);
  return (row.data as any).id as string;
}

export async function runOcr(importId: string): Promise<Extracted> {
  const { data, error } = await db().functions.invoke("scorecard-ocr", { body: { importId } });
  if (error) {
    let msg = error.message;
    try { const b = await (error as any).context?.json?.(); if (b?.error) msg = b.error; } catch { /* keep default */ }
    if (/failed to send|not found|404/i.test(msg)) msg = "The scorecard-ocr function isn’t deployed yet. Deploy it (see setup steps) or use “Enter manually”.";
    throw new Error(msg);
  }
  if ((data as any)?.error) throw new Error((data as any).error);
  return (data as any).data as Extracted;
}

/** Atomic import via the import_scorecard RPC, then best-effort alias saving. */
export async function importScorecard(payload: ImportPayload, aliases: { player_id: string; alias: string }[], importId: string | null) {
  const s = db();
  const { data, error } = await s.rpc("import_scorecard", { match_payload: payload });
  if (error) {
    const usesNewRows = [...payload.batting, ...payload.bowling].some((r: any) => r.ignore || r.new_player);
    if (usesNewRows && /unmatched player|player_name|batting_order|does not exist/i.test(error.message))
      throw new Error("Your database hasn’t been updated for scorecard-only names and new players yet. In Supabase’s SQL editor, run 007_scorecard_guests.sql, then try again.");
    throw new Error(error.message);
  }
  let aliasFailures = 0;
  for (const a of aliases) {
    const r = await s.from("player_aliases").insert(a);
    if (r.error && r.error.code !== "23505") aliasFailures++; // 23505 = alias already exists
  }
  if (importId) await s.from("ocr_imports").update({ status: "imported" }).eq("id", importId);
  return { matchId: data as string, aliasFailures };
}
