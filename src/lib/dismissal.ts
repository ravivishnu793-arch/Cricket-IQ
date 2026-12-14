export type DismissalKind = "caught" | "stumped" | "runout" | "other";
export interface Dismissal { kind: DismissalKind; fielder?: string }

/** "c Rao b Khan" -> caught by Rao; "st Iyer b Ali"; "run out (Menon)". Sub fielders and c&b are ignored. */
export function parseDismissal(text: string | null | undefined): Dismissal {
  const t = (text ?? "").trim();
  if (!t) return { kind: "other" };
  let m = t.match(/^c\.?\s+(.+?)\s+b\.?\s+\S/i);
  if (m && !/^(&|and)$/i.test(m[1].trim()) && !/^sub\b/i.test(m[1])) return { kind: "caught", fielder: m[1].trim() };
  m = t.match(/^st\.?\s+(.+?)\s+b\.?\s+\S/i);
  if (m) return { kind: "stumped", fielder: m[1].trim() };
  m = t.match(/^run\s*out\s*\(?([^)]*)\)?/i);
  if (m && m[1].trim()) {
    const f = m[1].split(/[\/,]/)[0].trim();
    if (f && !/^sub\b/i.test(f)) return { kind: "runout", fielder: f };
  }
  return { kind: "other" };
}
