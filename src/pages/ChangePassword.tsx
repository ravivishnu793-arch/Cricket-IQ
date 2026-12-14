import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import AuthShell, { btnCls, Err, inputCls } from "@/components/AuthShell";
import { useAuth } from "@/lib/auth";

const schema = z.object({ password: z.string().min(8, "At least 8 characters"), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don’t match" });

export default function ChangePassword() {
  const { updatePassword } = useAuth();
  const nav = useNavigate(), [busy, setBusy] = useState(false);
  const f = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const submit = f.handleSubmit(async ({ password }) => {
    setBusy(true);
    const { error } = await updatePassword(password);
    setBusy(false);
    if (error) return toast.error(error);
    toast.success("Password updated.");
    nav("/", { replace: true });
  });
  return (
    <AuthShell title="Change password">
      <form onSubmit={submit} className="space-y-3" noValidate>
        <div><input {...f.register("password")} type="password" autoComplete="new-password" placeholder="New password" className={inputCls} /><Err m={f.formState.errors.password?.message} /></div>
        <div><input {...f.register("confirm")} type="password" autoComplete="new-password" placeholder="Confirm new password" className={inputCls} /><Err m={f.formState.errors.confirm?.message} /></div>
        <button disabled={busy} className={btnCls}>{busy ? "Saving…" : "Update password"}</button>
      </form>
    </AuthShell>
  );
}
