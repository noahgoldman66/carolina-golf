import { NavLink, Outlet } from "react-router-dom";
import { BarChart3, ClipboardList, Rss, ShieldCheck, Trophy, UserRound } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { setDevicePlayer, shortName, useDevicePlayer } from "@/lib/golf";

const TABS = [
  { to: "/", label: "Drills", icon: ClipboardList, id: "drills" },
  { to: "/my-stats", label: "My Stats", icon: BarChart3, id: "my-stats" },
  { to: "/leaderboards", label: "Leaders", icon: Trophy, id: "leaderboards" },
  { to: "/feed", label: "Team Feed", icon: Rss, id: "feed" },
  { to: "/coach", label: "Coach", icon: ShieldCheck, id: "coach" },
];

export default function AppShell() {
  const me = useDevicePlayer();
  return (
    <div className="min-h-dvh bg-ice">
      <header className="sticky top-0 z-40 text-white shadow-[0_2px_0_rgba(19,41,75,0.08)]">
        <div className="bg-navy">
          <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
            <div className="flex size-10 shrink-0 rotate-45 items-center justify-center rounded-md bg-carolina">
              <span className="-rotate-45 text-sm font-extrabold">CG</span>
            </div>
            <div className="min-w-0 flex-1">
              <h1 data-testid="app-title" className="text-xl leading-tight font-extrabold tracking-tight sm:text-2xl">
                Carolina Golf
              </h1>
              <p className="text-[11px] font-medium tracking-wider text-carolina uppercase">Performance Practice</p>
            </div>
            {me ? (
              <div className="flex flex-col items-end" data-testid="header-active-player">
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                  <UserRound className="size-4 text-carolina" />
                  {shortName(me.name)}
                </span>
                <button
                  type="button"
                  data-testid="header-switch-player-link"
                  onClick={() => setDevicePlayer(null)}
                  className="text-xs text-carolina underline-offset-2 hover:underline"
                >
                  Switch Player
                </button>
              </div>
            ) : (
              <span className="text-xs text-white/60" data-testid="header-no-player">
                No player saved
              </span>
            )}
          </div>
        </div>
        <div className="argyle-strip" />
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-5 pb-32">
        <Outlet />
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t-4 border-carolina bg-navy pb-[env(safe-area-inset-bottom)]"
        data-testid="bottom-nav"
      >
        <div className="mx-auto grid max-w-5xl grid-cols-5">
          {TABS.map(({ to, label, icon: Icon, id }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              data-testid={`nav-tab-${id}`}
              className={({ isActive }) =>
                cn(
                  "flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors duration-150",
                  isActive ? "bg-carolina text-white" : "text-white/70 hover:text-white",
                )
              }
            >
              <Icon className="size-6" />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>
      <Toaster richColors offset={{ bottom: 96 }} mobileOffset={{ bottom: 96 }} />
    </div>
  );
}

export function PageHeading({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-navy">{title}</h2>
        {sub && <p className="text-sm text-slate-ink">{sub}</p>}
      </div>
      {children}
    </div>
  );
}
