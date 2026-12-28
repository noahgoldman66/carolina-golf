import { Routes, Route, Navigate } from "react-router-dom";
import AppShell from "@/components/golf/AppShell";
import Drills from "@/pages/Drills";
import MyStats from "@/pages/MyStats";
import Plan from "@/pages/Plan";
import Leaderboards from "@/pages/Leaderboards";
import Feed from "@/pages/Feed";
import Coach from "@/pages/Coach";
import TvDisplay from "@/pages/TvDisplay";

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <Routes>
      <Route path="/tv" element={<TvDisplay />} />
      <Route element={<AppShell />}>
        <Route path="/" element={<Drills />} />
        <Route path="/plan" element={<Plan />} />
        <Route path="/my-stats" element={<MyStats />} />
        <Route path="/leaderboards" element={<Leaderboards />} />
        <Route path="/feed" element={<Feed />} />
        <Route path="/coach" element={<Coach />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
