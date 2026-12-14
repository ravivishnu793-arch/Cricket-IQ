import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "./supabase";

type Result = { error?: string };
interface AuthCtx {
  configured: boolean; loading: boolean; session: Session | null; user: User | null; isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<Result>;
  signUp: (email: string, password: string) => Promise<Result & { needsConfirm?: boolean }>;
  signOut: () => Promise<void>;
  sendReset: (email: string) => Promise<Result>;
  updatePassword: (password: string) => Promise<Result>;
}
const Ctx = createContext<AuthCtx | null>(null);
const NOT_CONFIGURED = { error: "Supabase isn’t connected yet. Add your keys to .env." };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionReady, setSessionReady] = useState(!supabase);
  const [isAdmin, setIsAdmin] = useState(false);
  const [roleReady, setRoleReady] = useState(true);
  const user = session?.user ?? null;

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setSessionReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Role check via the has_role() RPC (security definer, matches the RLS policies).
  useEffect(() => {
    if (!supabase || !user) { setIsAdmin(false); setRoleReady(true); return; }
    let cancelled = false;
    setRoleReady(false);
    supabase.rpc("has_role", { user_id: user.id, check_role: "admin" }).then(({ data }) => {
      if (!cancelled) { setIsAdmin(data === true); setRoleReady(true); }
    });
    return () => { cancelled = true; };
  }, [user?.id]);

  const signIn = useCallback<AuthCtx["signIn"]>(async (email, password) => {
    if (!supabase) return NOT_CONFIGURED;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message };
  }, []);
  const signUp = useCallback<AuthCtx["signUp"]>(async (email, password) => {
    if (!supabase) return NOT_CONFIGURED;
    const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
    return { error: error?.message, needsConfirm: !error && !data.session };
  }, []);
  const signOut = useCallback(async () => { await supabase?.auth.signOut(); }, []);
  const sendReset = useCallback<AuthCtx["sendReset"]>(async (email) => {
    if (!supabase) return NOT_CONFIGURED;
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/change-password` });
    return { error: error?.message };
  }, []);
  const updatePassword = useCallback<AuthCtx["updatePassword"]>(async (password) => {
    if (!supabase) return NOT_CONFIGURED;
    const { error } = await supabase.auth.updateUser({ password });
    return { error: error?.message };
  }, []);

  const value = useMemo<AuthCtx>(() => ({
    configured: isSupabaseConfigured, loading: !sessionReady || (!!user && !roleReady),
    session, user, isAdmin, signIn, signUp, signOut, sendReset, updatePassword,
  }), [sessionReady, roleReady, session, user, isAdmin, signIn, signUp, signOut, sendReset, updatePassword]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used inside <AuthProvider>");
  return c;
}
