import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth";

export default function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  const { configured } = useAuth();
  return (
    <div className="mx-auto max-w-md">
      <div className="glass-card rounded-lg p-6">
        <h1 className="mb-4 text-xl text-glow">{title}</h1>
        {!configured && (
          <p className="mb-4 rounded-md border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-200">
            Supabase isn’t connected yet. Add your URL and anon key to <code>.env</code> and restart <code>npm run dev</code> to enable sign-in.
          </p>
        )}
        {children}
      </div>
    </div>
  );
}

export const inputCls = "min-h-[44px] w-full rounded-md border border-input bg-popover px-3 text-sm outline-none focus:border-primary";
export const btnCls = "min-h-[44px] w-full rounded-md bg-cyan font-display text-sm font-bold text-primary-foreground disabled:opacity-50";
export const Err = ({ m }: { m?: string }) => (m ? <p role="alert" className="mt-1 text-xs text-destructive">{m}</p> : null);
