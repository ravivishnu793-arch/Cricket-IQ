import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { downloadCanvas } from "@/lib/share-stats-card";

/** Builds a share-card canvas on demand and downloads it as a PNG. */
export default function ShareCardButton({ label, filename, render }:
  { label: string; filename: string; render: () => Promise<HTMLCanvasElement> }) {
  const [busy, setBusy] = useState(false);
  const click = async () => {
    setBusy(true);
    try {
      await downloadCanvas(await render(), filename);
      toast.success("Card saved as an image. Check your downloads.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn’t create the card.");
    } finally { setBusy(false); }
  };
  return (
    <button onClick={click} disabled={busy}
      className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-cyan font-display text-xs font-bold text-primary-foreground disabled:opacity-60">
      {busy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
      {busy ? "Creating…" : label}
    </button>
  );
}
