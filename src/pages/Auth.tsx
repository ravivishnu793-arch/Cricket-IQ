import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import AuthShell, { btnCls, Err, inputCls } from "@/components/AuthShell";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

const email = z.string().trim().email("Enter a valid email");
const signInSchema = z.object({ email, password: z.string().min(6, "At least 6 characters") });
const signUpSchema = z.object({ email, password: z.string().min(8, "At least 8 characters"), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don’t match" });
type SignIn = z.infer<typeof signInSchema>;
type SignUp = z.infer<typeof signUpSchema>;

export default function Auth() {
  const { user, signIn, signUp, configured } = useAuth();
  const nav = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? "/";
  const [mode, setMode] = useState<"in" | "up">("in");
  const [busy, setBusy] = useState(false);

  const fin = useForm<SignIn>({ resolver: zodResolver(signInSchema) });
  const fup = useForm<SignUp>({ resolver: zodResolver(signUpSchema) });

  if (user) return <Navigate to={from} replace />;

  const submitIn = fin.handleSubmit(async (v) => {
    setBusy(true);
    const { error } = await signIn(v.email, v.password);
    setBusy(false);
    if (error) return toast.error(error);
    nav(from, { replace: true });
  });
  const submitUp = fup.handleSubmit(async (v) => {
    setBusy(true);
    const { error, needsConfirm } = await signUp(v.email, v.password);
    setBusy(false);
    if (error) return toast.error(error);
    if (needsConfirm) { toast.success("Check your email to confirm your account."); setMode("in"); }
    else nav(from, { replace: true });
  });

  return (
    <AuthShell title={mode === "in" ? "Sign in" : "Create account"}>
      <div className="mb-4 flex gap-2">
        {(["in", "up"] as const).map((m) => (
          <button key={m} onClick={() => setMode(m)} className={cn("flex-1 rounded-full border border-input text-sm", mode === m && "border-transparent bg-cyan font-semibold text-primary-foreground")}>
            {m === "in" ? "Sign in" : "Sign up"}
          </button>
        ))}
      </div>

      {mode === "in" ? (
        <form onSubmit={submitIn} className="space-y-3" noValidate>
          <div><input {...fin.register("email")} type="email" autoComplete="email" placeholder="Email" className={inputCls} /><Err m={fin.formState.errors.email?.message} /></div>
          <div><input {...fin.register("password")} type="password" autoComplete="current-password" placeholder="Password" className={inputCls} /><Err m={fin.formState.errors.password?.message} /></div>
          <button disabled={busy || !configured} className={btnCls}>{busy ? "Signing in…" : "Sign in"}</button>
          <Link to="/reset-password" className="block text-center text-xs text-primary">Forgot password?</Link>
        </form>
      ) : (
        <form onSubmit={submitUp} className="space-y-3" noValidate>
          <div><input {...fup.register("email")} type="email" autoComplete="email" placeholder="Email" className={inputCls} /><Err m={fup.formState.errors.email?.message} /></div>
          <div><input {...fup.register("password")} type="password" autoComplete="new-password" placeholder="Password (8+ characters)" className={inputCls} /><Err m={fup.formState.errors.password?.message} /></div>
          <div><input {...fup.register("confirm")} type="password" autoComplete="new-password" placeholder="Confirm password" className={inputCls} /><Err m={fup.formState.errors.confirm?.message} /></div>
          <button disabled={busy || !configured} className={btnCls}>{busy ? "Creating…" : "Create account"}</button>
        </form>
      )}
    </AuthShell>
  );
}
