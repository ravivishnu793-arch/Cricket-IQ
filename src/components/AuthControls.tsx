import { Link } from "react-router-dom";
import { LogIn, LogOut, ShieldCheck } from "lucide-react";
import NotificationBell from "./NotificationBell";
import { useAuth } from "@/lib/auth";

export default function AuthControls() {
  const { user, isAdmin, loading, signOut } = useAuth();
  if (loading) return <div className="h-11 w-11" />;
  if (!user) {
    return <Link to="/auth" className="mobile-sign-in flex items-center gap-1.5 rounded-full border border-primary/40 px-4 text-sm text-primary"><LogIn size={16} />Sign in</Link>;
  }
  return (
    <div className="flex items-center">
      {isAdmin && <Link to="/admin" aria-label="Admin" className="grid h-11 w-11 place-items-center rounded-full hover:bg-muted"><ShieldCheck size={20} className="text-accent" /></Link>}
      <NotificationBell />
      <button aria-label="Sign out" onClick={signOut} className="grid h-11 w-11 place-items-center rounded-full hover:bg-muted"><LogOut size={20} /></button>
    </div>
  );
}
