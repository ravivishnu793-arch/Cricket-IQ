import { useState } from "react";
import { NavLink } from "react-router-dom";
import { Bot, Home, Megaphone, MoreHorizontal, Shield, Star, Swords, Trophy, Users, CalendarDays } from "lucide-react";
import Modal from "./Modal";
import AuthControls from "./AuthControls";
import { cn } from "@/lib/utils";

const ALL = [
  { to: "/", label: "Home", icon: Home }, { to: "/players", label: "Players", icon: Users },
  { to: "/teams", label: "Teams", icon: Shield }, { to: "/matches", label: "Matches", icon: CalendarDays },
  { to: "/leaderboards", label: "Leaders", icon: Trophy }, { to: "/compare", label: "Compare", icon: Swords },
  { to: "/best-xi", label: "Best XI", icon: Star }, { to: "/announcements", label: "News", icon: Megaphone },
  { to: "/cricket-analyst", label: "Analyst", icon: Bot },
];
const PRIMARY = ALL.filter((n) => ["/", "/players", "/matches", "/leaderboards"].includes(n.to));
const MORE = ALL.filter((n) => !PRIMARY.includes(n));
const link = ({ isActive }: { isActive: boolean }) => cn("flex items-center rounded-md px-3 text-sm text-muted-foreground hover:text-foreground", isActive && "bg-primary/15 text-foreground");

export default function Navigation() {
  const [more, setMore] = useState(false);
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur">
        <div className="container mobile-header-inner flex items-center justify-between py-2">
          <span className="mobile-brand font-display text-lg font-black text-primary text-glow">🏏 CRICKETIQ</span>
          <nav className="hidden gap-1 lg:flex">
            {ALL.slice(0, 7).map(({ to, label }) => <NavLink key={to} to={to} end={to === "/"} className={link}>{label}</NavLink>)}
          </nav>
          <nav className="hidden gap-1 md:flex lg:hidden">
            {PRIMARY.map(({ to, label }) => <NavLink key={to} to={to} end={to === "/"} className={link}>{label}</NavLink>)}
            <button onClick={() => setMore(true)} className="rounded-md px-3 text-sm text-muted-foreground">More</button>
          </nav>
          <AuthControls />
        </div>
      </header>

      <nav aria-label="Primary navigation" className="mobile-nav fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] md:hidden">
        {PRIMARY.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === "/"}
            className={({ isActive }) => cn("mobile-nav-item flex flex-col items-center justify-center gap-0.5 text-[10px] text-muted-foreground", isActive && "mobile-nav-active text-primary")}>
            <Icon size={20} />{label}
          </NavLink>
        ))}
        <button onClick={() => setMore(true)} className="mobile-nav-item flex flex-col items-center justify-center gap-0.5 text-[10px] text-muted-foreground"><MoreHorizontal size={20} />More</button>
      </nav>

      <Modal open={more} onClose={() => setMore(false)} title="More">
        <div className="grid grid-cols-2 gap-3">
          {MORE.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} onClick={() => setMore(false)} className="mobile-more-link glass-card flex items-center gap-2 rounded-lg p-3 text-sm"><Icon size={18} className="text-primary" />{label}</NavLink>
          ))}
        </div>
      </Modal>
    </>
  );
}
