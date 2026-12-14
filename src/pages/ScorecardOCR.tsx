import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { FileUp, Loader2, PencilLine } from "lucide-react";
import { toast } from "sonner";
import DbVersionBanner from "@/components/admin/DbVersionBanner";
import ReviewForm from "@/components/ocr/ReviewForm";
import { btnCls, ghostBtn } from "@/components/admin/ui";
import { useAliases, usePlayers, useTeams } from "@/hooks/useCricketData";
import { useAuth } from "@/lib/auth";
import { blankReview, buildPayload, buildReview, rematch, resolveFields, summarize, unresolvedCount, validateReview, validateFile, warnings, type ReviewState } from "@/lib/ocr";
import { importScorecard, runOcr, uploadScorecard } from "@/lib/ocr-api";
import { cn } from "@/lib/utils";

type Step = "upload" | "reading" | "review" | "done";

export default function ScorecardOCR() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const players = usePlayers(), teams = useTeams(), aliases = useAliases();
  const ctx = { players: players.data ?? [], teams: teams.data ?? [], aliases: aliases.data ?? [] };

  const [step, setStep] = useState<Step>("upload");
  const [review, setReview] = useState<ReviewState | null>(null);
  const [importId, setImportId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const ready = !players.isLoading && !teams.isLoading && !aliases.isLoading;

  const handleFile = async (file?: File) => {
    if (!file || !user) return;
    const bad = validateFile(file);
    if (bad) return setError(bad);
    setError(null); setStep("reading");
    try {
      const id = await uploadScorecard(file, user.id);
      setImportId(id);
      const extracted = await runOcr(id);
      setReview(buildReview(extracted, ctx));
      setStep("review");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setStep("upload");
    }
  };

  const errors = review ? validateReview(review, ctx) : [];
  const sum = review ? summarize(review) : null;
  const warns = review ? warnings(review, ctx) : [];

  const doImport = async () => {
    if (!review || errors.length) return;
    setBusy(true);
    try {
      const { payload, newAliases } = buildPayload(review, ctx);
      const r = await importScorecard(payload, newAliases, importId);
      ["players", "teams", "matches", "scorecard", "form", "aliases"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      if (r.aliasFailures) toast.warning("Imported, but some aliases couldn’t be saved.");
      setStep("done");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Import failed.");
    } finally { setBusy(false); }
  };

  const reset = () => { setStep("upload"); setReview(null); setImportId(null); setError(null); };

  return (
    <div>
      <DbVersionBanner />
      <h1 className="mb-1 text-2xl text-glow">Scorecard Import</h1>
      <p className="mb-5 text-sm text-muted-foreground">Upload a scorecard photo or PDF, check what was read, then import it in one step.</p>

      {step === "upload" && (
        <div className="space-y-4">
          <div role="button" tabIndex={0} aria-label="Upload scorecard"
            onClick={() => ready && input.current?.click()} onKeyDown={(e) => e.key === "Enter" && ready && input.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); ready && handleFile(e.dataTransfer.files[0]); }}
            className={cn("glass-card grid cursor-pointer place-items-center gap-2 rounded-lg border-2 border-dashed px-6 py-14 text-center", drag ? "border-primary bg-primary/10" : "border-primary/30")}>
            <FileUp className="text-primary" size={32} />
            <div className="text-sm">Drag a scorecard here, or tap to choose a file</div>
            <div className="text-xs text-muted-foreground">PNG, JPG, WEBP or PDF · up to 15 MB</div>
            <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,application/pdf" className="hidden" onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ""; }} />
          </div>
          {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
          <button disabled={!ready} onClick={() => { setReview(blankReview()); setImportId(null); setStep("review"); }} className={cn(ghostBtn, "flex items-center gap-2")}>
            <PencilLine size={16} />Enter manually instead
          </button>
        </div>
      )}

      {step === "reading" && (
        <div className="glass-card grid place-items-center gap-3 rounded-lg py-16 text-center">
          <Loader2 className="animate-spin text-primary" size={32} />
          <div className="text-sm">Reading the scorecard…</div>
          <div className="text-xs text-muted-foreground">This usually takes 10 to 40 seconds.</div>
        </div>
      )}

      {step === "review" && review && (
        <div className="space-y-4">
          <ReviewForm state={review} onChange={setReview} onTeamChange={(s) => setReview(rematch(s, ctx))} resolveName={(raw, teamId) => resolveFields(raw, ctx, teamId)} players={ctx.players} teams={ctx.teams} />
          {sum && (
            <div className="grid gap-2 rounded-md border border-primary/30 bg-primary/10 p-3 text-xs sm:grid-cols-3">
              <div><b className="text-accent">{sum.matched}</b> matched to existing players</div>
              <div><b className="text-primary">{sum.created}</b> new player{sum.created === 1 ? "" : "s"} will be created</div>
              <div><b className="text-amber-300">{sum.scorecardOnly}</b> scorecard-only name{sum.scorecardOnly === 1 ? "" : "s"} (shown on the match, not added to Players or career stats)</div>
            </div>
          )}
          {warns.length > 0 && <ul className="space-y-1 rounded-md border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-200">{warns.map((w) => <li key={w}>• {w}</li>)}</ul>}
          {errors.length > 0 && <ul role="alert" className="space-y-1 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">{errors.map((w) => <li key={w}>• {w}</li>)}</ul>}
          <div className="sticky bottom-20 z-20 flex gap-3 rounded-lg border border-border bg-background/95 p-3 backdrop-blur md:bottom-3">
            <button onClick={reset} className={ghostBtn}>Start over</button>
            <button onClick={doImport} disabled={busy || errors.length > 0} className={cn(btnCls, "flex-1")}>
              {busy ? "Importing…" : unresolvedCount(review) ? `Decide ${unresolvedCount(review)} name${unresolvedCount(review) > 1 ? "s" : ""} to import` : "Confirm & import scorecard"}
            </button>
          </div>
        </div>
      )}

      {step === "done" && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass-card rounded-lg p-8 text-center">
          <div className="text-4xl">🏏</div>
          <h2 className="mt-2 text-lg">Scorecard imported</h2>
          <p className="mt-1 text-sm text-muted-foreground">Career stats, team records and leaderboards are updated, and users were notified.</p>
          <div className="mt-5 flex justify-center gap-3">
            <Link to="/matches" className="inline-flex min-h-[44px] items-center rounded-md bg-cyan px-5 text-sm font-semibold text-primary-foreground">View matches</Link>
            <button onClick={reset} className={ghostBtn}>Import another</button>
          </div>
        </motion.div>
      )}
    </div>
  );
}
