import { AnimatePresence } from "framer-motion";
import { Route, Routes, useLocation } from "react-router-dom";
import Navigation from "@/components/Navigation";
import PageTransition from "@/components/PageTransition";
import { RequireAdmin, RequireAuth } from "@/components/RouteGuards";
import Placeholder from "@/pages/Placeholder";
import Index from "@/pages/Index";
import Players from "@/pages/Players";
import Leaderboards from "@/pages/Leaderboards";
import Compare from "@/pages/Compare";
import BestXI from "@/pages/BestXI";
import Teams from "@/pages/Teams";
import Matches from "@/pages/Matches";
import Announcements from "@/pages/Announcements";
import Auth from "@/pages/Auth";
import ResetPassword from "@/pages/ResetPassword";
import ChangePassword from "@/pages/ChangePassword";
import Admin from "@/pages/Admin";
import ScorecardOCR from "@/pages/ScorecardOCR";
import CricketAnalyst from "@/pages/CricketAnalyst";

const LIVE: Record<string, JSX.Element> = {
  "/": <Index />, "/players": <Players />, "/leaderboards": <Leaderboards />,
  "/compare": <Compare />, "/best-xi": <BestXI />, "/teams": <Teams />, "/matches": <Matches />,
  "/announcements": <Announcements />, "/cricket-analyst": <CricketAnalyst />, "/auth": <Auth />, "/reset-password": <ResetPassword />,
  "/change-password": <RequireAuth><ChangePassword /></RequireAuth>,
  "/admin": <RequireAdmin><Admin /></RequireAdmin>,
  "/scorecard-ocr": <RequireAdmin><ScorecardOCR /></RequireAdmin>,
};
const ROUTES: [string, string][] = [
  ["/", "Dashboard"], ["/players", "Players"], ["/teams", "Teams"], ["/matches", "Matches"],
  ["/best-xi", "Tournament Best XI"], ["/leaderboards", "Leaderboards"], ["/compare", "Head to Head"],
  ["/announcements", "Announcements"], ["/cricket-analyst", "AI Cricket Analyst"],
  ["/auth", "Sign In"], ["/reset-password", "Reset password"], ["/change-password", "Change password"],
  ["/admin", "Admin"], ["/scorecard-ocr", "Scorecard OCR"],
];

export default function App() {
  const location = useLocation();
  return (
    <>
      <Navigation />
      <main className="container pb-24 pt-4 md:pb-8">
        <AnimatePresence mode="wait">
          <Routes location={location} key={location.pathname}>
            {ROUTES.map(([path, title]) => (
              <Route key={path} path={path} element={<PageTransition>{LIVE[path] ?? <Placeholder title={title} />}</PageTransition>} />
            ))}
            <Route path="*" element={<PageTransition><Placeholder title="Not found" /></PageTransition>} />
          </Routes>
        </AnimatePresence>
      </main>
    </>
  );
}
