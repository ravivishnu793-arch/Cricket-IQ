import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import AuthShell, { btnCls, Err, inputCls } from "@/components/AuthShell";
import { useAuth } from "@/lib/auth";

const schema = z.object({ email: z.string().trim().email("Enter a valid email") });

export default function ResetPassword() {
  const { sendReset, configured } = useAuth();
  const [sent, setSent] = useState(false), [busy, setBusy] = useState(false);
  const f = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const submit = f.handleSubmit(async ({ email }) => {
    setBusy(true);
    const { error } = await sendReset(email);
    setBusy(false);
    error ? toast.error(error) : setSent(true);
  });
  return (
    <AuthShell title="Reset password">
      {sent ? <p className="text-sm text-muted-foreground">If that email has an account, a reset link is on its way. Open it on this device.</p> : (
        <form onSubmit={submit} className="space-y-3" noValidate>
          <div><input {...f.register("email")} type="email" autoComplete="email" placeholder="Email" className={inputCls} /><Err m={f.formState.errors.email?.message} /></div>
          <button disabled={busy || !configured} className={btnCls}>{busy ? "Sending…" : "Send reset link"}</button>
        </form>
      )}
      <Link to="/auth" className="mt-4 block text-center text-xs text-primary">Back to sign in</Link>
    </AuthShell>
  );
}
