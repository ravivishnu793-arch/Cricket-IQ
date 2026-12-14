import type { ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/auth";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <p className="text-muted-foreground">Loading…</p>;
  if (!user) return <Navigate to="/auth" state={{ from: loc.pathname }} replace />;
  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, isAdmin, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <p className="text-muted-foreground">Loading…</p>;
  if (!user) return <Navigate to="/auth" state={{ from: loc.pathname }} replace />;
  if (!isAdmin) return (
    <div className="glass-card rounded-lg p-6">
      <h1 className="text-xl text-glow">Admins only</h1>
      <p className="mt-2 text-sm text-muted-foreground">Your account doesn’t have admin access.</p>
      <Link to="/" className="mt-4 inline-flex items-center text-primary">Back home</Link>
    </div>
  );
  return <>{children}</>;
}
