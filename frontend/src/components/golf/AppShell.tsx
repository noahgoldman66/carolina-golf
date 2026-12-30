import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BarChart3, Bell, CalendarDays, ClipboardList, Megaphone, Moon, Rss, ShieldCheck, Sparkles, Sun, Swords, Trophy, UserRound, X } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ApiError, apiGet, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { errMsg, openLogin, openPinSetup, openProfile, playDrill, setDevicePlayer, shortName, timeAgo, useDevicePlayer, useLoginOpen, usePlayDrill } from "@/lib/golf";
import type { ChallengeOut, Drill, Notification as AppNotification, OkOut, Player } from "@/lib/types";
import { PinInput, PlayerPicker, usePlayers } from "./PlayerPicker";
import { Avatar } from "./Badges";
import { useRealtimeSync } from "@/lib/realtime";
import { PinSetupDialog, ProfileDialog } from "./AccountDialogs";
import Fireworks from "./Fireworks";
import ScoreEntryDialog from "./ScoreEntryDialog";
import { PlayDrillButton } from "./ChallengeBoard";
import { PushBanner } from "./PushBanner";
import { usePushIdentity } from "@/lib/onesignal";

const TABS = [
  { to: "/", label: "Drills", icon: ClipboardList, id: "drills" },
  { to: "/my-stats", label: "My Stats", icon: BarChart3, id: "my-stats" },
  { to: "/leaderboards", label: "Leaders", icon: Trophy, id: "leaderboards" },
  { to: "/feed", label: "Feed", icon: Rss, id: "feed" },
  { to: "/plan", label: "Plan", icon: CalendarDays, id: "plan" },
  { to: "/coach", label: "Coach", icon: ShieldCheck, id: "coach" },
];

const NIGHT_MODE_KEY = "carolina-golf-night-mode";

function useNightMode() {
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(NIGHT_MODE_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (dark) root.classList.add("dark");
    else root.classList.remove("dark");
    try {
      localStorage.setItem(NIGHT_MODE_KEY, dark ? "1" : "0");
    } catch {
      /* ignore storage errors */
    }
  }, [dark]);

  return [dark, () => setDark((d) => !d)] as const;
}

function RematchButton({ onClick, disabled, testId }: { onClick: () => void; disabled: boolean; testId: string }) {
  return (
    <button type="button" data-testid={testId} onClick={onClick} disabled={disabled}
      className="mt-1.5 ml-0 flex h-9 items-center gap-1.5 rounded-lg bg-navy px-3 text-xs font-extrabold text-white transition-transform duration-100 hover:bg-[#1c3a69] active:scale-95 disabled:opacity-60">
      <Swords className="size-3.5 text-[#F2B705]" /> Rematch
    </button>
  );
}

/** "X challenged you" alerts (new ones carry action "play"; older ones have no challenge link at all). */
const isIncomingChallenge = (n: AppNotification) =>
  n.kind === "challenge" && !!n.drill_id && (n.action === "play" || (!n.action && !n.challenge_id));

/** One app-wide score dialog for "Play Drill Now" taps (banner, alert drawer, Challenges board). */
function PlayDrillDialog() {
  const drillId = usePlayDrill();
  const { data: drills = [] } = useQuery({ queryKey: ["drills"], queryFn: () => apiGet<Drill[]>("/drills") });
  return <ScoreEntryDialog drill={drills.find((d) => d.id === drillId) ?? null} onClose={() => playDrill(null)} />;
}

const LOGO_URL = "https://" + "customer-assets-7cd3h4nn.emergentagent.net" + "/job_carolina-links-hub--78yui1lz/artifacts/e018f22c949a2912_Logo.jpg";

const ALERT = {
  dethrone: { title: "You've Been Passed!", testId: "dethrone-banner", cls: "border-[#DC2626] bg-[#FEF2F2]", tone: "text-[#DC2626]", icon: Trophy },
  nudge: { title: "Coach Reminder", testId: "coach-nudge-banner", cls: "border-carolina bg-[#E8F2FA]", tone: "text-[#1e5f8e]", icon: Megaphone },
  challenge: { title: "Challenge!", testId: "challenge-banner", cls: "border-[#F2B705] bg-[#FFF8E1]", tone: "text-[#9A6B00]", icon: Swords },
} as const;
/** Re-check the remembered player: starting PIN → force private PIN; PIN changed elsewhere → sign out. */
function useDeviceCheck() {
  const me = useDevicePlayer();
  const q = useQuery({
    queryKey: ["me-check", me?.id, me?.pin],
    queryFn: () => apiPost<Player>("/auth/verify", { player_id: me!.id, pin: me!.pin }),
    enabled: !!me,
    retry: false,
    staleTime: Infinity,
  });
  useEffect(() => {
    if (!me) return;
    if (q.data && !q.data.pin_set) openPinSetup({ ...me, remember: true });
    if (q.error instanceof ApiError && q.error.status === 401) {
      setDevicePlayer(null);
      toast.info("Your PIN was changed — please sign in again");
    }
  }, [q.data, q.error, me]);
}

function useNotifications() {
  const me = useDevicePlayer();
  const qc = useQueryClient();
  const seen = useRef<Set<string> | null>(null);
  const q = useQuery({
    queryKey: ["notifications", me?.id],
    queryFn: () => apiGet<AppNotification[]>(`/notifications/${me!.id}`),
    enabled: !!me,
    refetchInterval: 6000,
  });
  const items = q.isError ? [] : q.data ?? [];

  useEffect(() => {
    if (!q.data) return;
    if (seen.current === null) {
      seen.current = new Set(q.data.map((n) => n.id));
      return;
    }
    for (const n of q.data) {
      if (seen.current.has(n.id)) continue;
      seen.current.add(n.id);
      const title = ALERT[n.kind].title;
      if (n.kind !== "dethrone") toast.info(title, { description: n.message });
      else toast.warning(title, { description: n.message });
      if ("Notification" in window && Notification.permission === "granted") {
        try {
          new Notification(`${title} — Carolina Golf`, { body: n.message, icon: "/apple-touch-icon.png" });
        } catch {
          /* some mobile browsers only allow notifications from a service worker */
        }
      }
    }
  }, [q.data]);
  useEffect(() => {
    seen.current = null;
  }, [me?.id]);

  const dismiss = useMutation({
    mutationFn: (id: string) => apiPost<OkOut>(`/notifications/${id}/dismiss`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const rematch = useMutation({
    mutationFn: (n: AppNotification) => apiPost<ChallengeOut>(`/challenges/${n.challenge_id}/rematch`, { player_id: me!.id, pin: me!.pin }),
    onSuccess: (_r, n) => {
      dismiss.mutate(n.id);
      qc.invalidateQueries({ queryKey: ["challenge-board"] });
      toast.success("Rematch on! Beat their score within 7 days");
    },
    onError: (e, n) => {
      if (e instanceof ApiError && e.status === 409) dismiss.mutate(n.id);
      toast.error(errMsg(e, "Could not send rematch"));
    },
  });
  return { items, dismiss: (id: string) => dismiss.mutate(id), rematch: (n: AppNotification) => rematch.mutate(n), rematching: rematch.isPending };
}

function useYearEndWrapped(playerId?: string) {
  const [available, setAvailable] = useState(false);
  const now = new Date();
  const month = now.getMonth(); // 11 = Dec, 0 = Jan
  const day = now.getDate();
  const hour = now.getHours();
  const recapYear = month === 11 ? now.getFullYear() : now.getFullYear() - 1;
  const isWindow = (month === 11 && day === 31 && hour >= 10) || (month === 0 && day <= 7);
  const storageKey = playerId ? `carolina-golf:wrapped-dismissed:${playerId}:${recapYear}` : "";

  useEffect(() => {
    if (!playerId || !isWindow) {
      setAvailable(false);
      return;
    }
    try {
      setAvailable(localStorage.getItem(storageKey) !== "1");
    } catch {
      setAvailable(true);
    }
  }, [playerId, isWindow, storageKey]);

  const dismissWrapped = () => {
    setAvailable(false);
    try {
      if (storageKey) localStorage.setItem(storageKey, "1");
    } catch {}
  };

  return { showWrapped: available, recapYear, dismissWrapped };
}
export default function AppShell() {
  const me = useDevicePlayer();
  const [dark, toggleDark] = useNightMode();
  const { items, dismiss, rematch, rematching } = useNotifications();
  const navigate = useNavigate();
  const { showWrapped, recapYear, dismissWrapped } = useYearEndWrapped(me?.id);
  const totalAlerts = items.length + (showWrapped ? 1 : 0);
  const openWrappedRecap = () => {
    dismissWrapped();
    navigate("/my-stats?recap=1");
  };

  useDeviceCheck();
  useRealtimeSync();
  usePushIdentity(me?.id);
  const { data: roster = [] } = usePlayers();
  const myPhoto = roster.find((p) => p.id === me?.id)?.photo_url;
  const latest = items[0];

  return (
    <div className="min-h-dvh overflow-x-hidden bg-background text-foreground transition-colors duration-200">
      <header className="sticky top-0 z-40 text-white" data-testid="app-header">
        <div
          className="bg-navy"
          style={{
            paddingTop: "max(env(safe-area-inset-top, 0px), 0px)",
            paddingRight: "env(safe-area-inset-right, 0px)",
            paddingLeft: "env(safe-area-inset-left, 0px)",
          }}
          data-testid="app-header-safe-area"
        >
          <div className="mx-auto flex max-w-5xl items-center gap-1.5 px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
            <div className="flex h-9 w-12 shrink-0 items-center justify-center rounded-lg bg-white! p-1 shadow-[0_4px_14px_-6px_rgba(75,156,211,0.8)] sm:h-11 sm:w-16" data-testid="header-logo">
              <img src={LOGO_URL} alt="North Carolina" className="size-full object-contain mix-blend-multiply [filter:brightness(1.09)_saturate(1.15)]" />
            </div>
            <div className="min-w-0 flex-1 pl-0.5">
              <h1 data-testid="app-title" className="truncate text-base leading-tight font-extrabold tracking-tight sm:text-2xl">Carolina Golf</h1>
              <p className="line-clamp-2 text-[9px] leading-[1.15] font-semibold tracking-wider text-carolina uppercase sm:text-[11px]">Too Tough For Them, Just Right For Us</p>
            </div>
            <button
              type="button"
              data-testid="night-mode-toggle"
              aria-label={dark ? "Switch to light mode" : "Switch to night mode"}
              title={dark ? "Light Mode" : "Night Mode"}
              onClick={toggleDark}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10 transition-colors duration-150 hover:bg-white/20"
            >
              {dark ? <Sun className="size-5 text-[#F2B705]" /> : <Moon className="size-5 text-carolina" />}
            </button>
            {me && (
              <Popover>
                <PopoverTrigger
                  data-testid="notifications-bell"
                  className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
                >
                  <Bell className="size-5" />
                  {totalAlerts > 0 && (
                    <span data-testid="notifications-badge" className="absolute -top-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full bg-[#DC2626] text-[10px] font-extrabold">
                      {totalAlerts}
                    </span>
                  )}
                </PopoverTrigger>
                <PopoverContent align="end" className="w-80 max-w-[calc(100vw-1.5rem)] p-0">
                  <div className="border-b px-3 py-2 text-sm font-extrabold text-foreground">Alerts</div>
                  {showWrapped && (
                    <div className="flex gap-2 border-b bg-[#FFF8E1] px-3 py-2.5" data-testid="notification-season-wrapped">
                      <button
                        type="button"
                        onClick={openWrappedRecap}
                        className="flex-1 text-left text-sm text-navy"
                      >
                        <span className="flex items-center gap-1 font-extrabold text-[#9A6B00]">
                          <Sparkles className="size-3.5 text-[#F2B705]" /> {recapYear} Season Wrapped Ready!
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-ink">
                          Tap to view your year-end stats, PBs &amp; highlights →
                        </span>
                      </button>
                      <button type="button" onClick={dismissWrapped} aria-label="Dismiss" className="text-slate-ink hover:text-navy">
                        <X className="size-4" />
                      </button>
                    </div>
                  )}
                  {totalAlerts === 0 && <p className="p-3 text-sm text-muted-foreground">No new alerts — you're holding your spots.</p>}
                  {items.map((n) => (
                    <div key={n.id} className="flex gap-2 border-b px-3 py-2 last:border-b-0" data-testid="notification-item">
                      <div className="flex-1 text-sm text-foreground">
                        {n.message}
                        <span className="block text-[11px] text-muted-foreground">{timeAgo(n.created_at)}</span>
                        {n.action === "rematch" && n.challenge_id && (
                          <RematchButton onClick={() => rematch(n)} disabled={rematching} testId={`notification-rematch-${n.id}`} />
                        )}
                        {isIncomingChallenge(n) && <PlayDrillButton drillId={n.drill_id!} testId={`notification-play-${n.id}`} className="mt-1.5" />}
                      </div>
                      <button type="button" onClick={() => dismiss(n.id)} aria-label="Dismiss" className="text-muted-foreground hover:text-foreground">
                        <X className="size-4" />
                      </button>
                    </div>
                  ))}
                </PopoverContent>
              </Popover>
            )}
            {me ? (
              <div className="flex shrink-0 flex-col items-end" data-testid="header-active-player">
                <button type="button" data-testid="header-profile-button" onClick={() => openProfile()} aria-label="My profile"
                  className="flex max-w-28 items-center gap-1.5 truncate text-sm font-semibold hover:text-carolina sm:max-w-none">
                  {myPhoto ? <Avatar name={me.name} photo={myPhoto} className="size-6 text-[10px]" /> : <UserRound className="size-4 shrink-0 text-carolina" />}
                  <span className="truncate">{shortName(me.name)}</span>
                </button>
                <button type="button" data-testid="header-switch-player-link" onClick={() => setDevicePlayer(null)} className="text-xs text-carolina underline-offset-2 hover:underline">
                  Switch Player
                </button>
              </div>
            ) : (
              <button type="button" data-testid="header-select-player-button" onClick={() => openLogin()} className="h-10 shrink-0 rounded-full bg-carolina px-3 text-xs font-bold">
                Select Player
              </button>
            )}
          </div>
        </div>
        <div className="argyle-strip" />
        {showWrapped && (
          <div data-testid="season-wrapped-banner" className="animate-rise-in border-b-2 border-[#F2B705] bg-[#FFF8E1] text-navy">
            <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2.5">
              <Sparkles className="size-5 shrink-0 text-[#F2B705]" />
              <button
                type="button"
                onClick={openWrappedRecap}
                className="flex-1 text-left text-sm"
              >
                <b className="text-[#9A6B00]">{recapYear} Season Wrapped!</b> Your year-end recap is ready —{" "}
                <span className="font-extrabold text-carolina underline">Tap to open →</span>
              </button>
              <button type="button" onClick={dismissWrapped} aria-label="Dismiss wrapped alert" className="rounded-full p-1 hover:bg-white">
                <X className="size-4" />
              </button>
            </div>
          </div>
        )}
        {latest && (
          <div data-testid={ALERT[latest.kind].testId} className={`animate-rise-in border-b-2 text-navy ${ALERT[latest.kind].cls}`}>
            <div className="mx-auto flex max-w-5xl items-start gap-2 px-4 py-2.5">
              {(() => { const I = ALERT[latest.kind].icon; return <I className={`mt-0.5 size-5 shrink-0 ${ALERT[latest.kind].tone}`} />; })()}
              <p className="flex-1 text-sm" data-testid="alert-banner-message">
                <b className={ALERT[latest.kind].tone}>{ALERT[latest.kind].title}</b> {latest.message}
                {latest.action === "rematch" && latest.challenge_id && (
                  <RematchButton onClick={() => rematch(latest)} disabled={rematching} testId="banner-rematch-button" />
                )}
                {isIncomingChallenge(latest) && <PlayDrillButton drillId={latest.drill_id!} testId="banner-play-drill-button" className="mt-1.5" />}
              </p>
              <button type="button" data-testid="dethrone-banner-dismiss" onClick={() => dismiss(latest.id)} aria-label="Dismiss alert" className="rounded-full p-1 hover:bg-white">
                <X className="size-4" />
              </button>
            </div>
          </div>
        )}
      </header>
      <main className="mx-auto max-w-5xl px-4 pt-5 pb-[calc(8rem+env(safe-area-inset-bottom))]">
        <PushBanner />
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t-4 border-carolina bg-navy pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]" data-testid="bottom-nav">
        <div className="mx-auto grid max-w-5xl grid-cols-6">
          {TABS.map(({ to, label, icon: Icon, id }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              data-testid={`nav-tab-${id}`}
              className={({ isActive }) =>
                cn(
                  "flex min-h-16 flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors duration-150 sm:text-xs",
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
      <LoginDialog />
      <PlayDrillDialog />
      <PinSetupDialog />
      <ProfileDialog />
      <Fireworks />
      <Toaster richColors offset={{ bottom: 96 }} mobileOffset={{ bottom: 96 }} />
    </div>
  );
}

function LoginDialog() {
  const open = useLoginOpen();
  return (
    <Dialog open={open} onOpenChange={(o) => openLogin(o)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-md" data-testid="player-login-modal">
        <DialogHeader>
          <DialogTitle className="text-foreground">Select Your Player</DialogTitle>
          <DialogDescription>Enter your 4-digit PIN once — this phone will remember you.</DialogDescription>
        </DialogHeader>
        {open && <PlayerLoginForm onDone={() => openLogin(false)} />}
      </DialogContent>
    </Dialog>
  );
}

export function PlayerLoginForm({ onDone }: { onDone?: () => void }) {
  const [picked, setPicked] = useState<Player | null>(null);
  const [pin, setPin] = useState("");
  const verify = useMutation({
    mutationFn: () => apiPost<Player>("/auth/verify", { player_id: picked!.id, pin }),
    onSuccess: (p) => {
      if (!p.pin_set) {
        openPinSetup({ id: p.id, name: p.name, team: p.team, pin, remember: true });
        onDone?.();
        return;
      }
      setDevicePlayer({ id: p.id, name: p.name, team: p.team, pin });
      toast.success(`Welcome, ${p.name.split(" ")[0]}!`);
      if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
      onDone?.();
    },
    onError: (e) => toast.error(errMsg(e, e instanceof ApiError && e.status === 401 ? "Incorrect PIN" : "Could not sign in")),
  });
  return (
    <div className="space-y-4" data-testid="player-login-form">
      {picked ? (
        <div className="flex items-center justify-between rounded-xl border-2 border-carolina bg-[#EBF4FA] p-3">
          <span className="font-bold text-navy">{picked.name}</span>
          <button type="button" className="text-sm font-semibold text-[#1e5f8e] underline" onClick={() => setPicked(null)}>Change</button>
        </div>
      ) : (
        <PlayerPicker value="" onChange={setPicked} />
      )}
      <div className="space-y-1.5">
        <Label className="font-bold text-foreground">4-Digit PIN</Label>
        <PinInput value={pin} onChange={setPin} testId="login-pin-input" />
      </div>
      <Button
        data-testid="login-submit-button"
        disabled={!picked || pin.length !== 4 || verify.isPending}
        onClick={() => verify.mutate()}
        className="h-14 w-full rounded-xl bg-carolina text-lg font-extrabold text-white hover:bg-[#3a8bc2]"
      >
        Remember Me on This Device
      </Button>
    </div>
  );
}

export function PageHeading({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-2xl font-extrabold tracking-tight text-foreground">{title}</h2>
        {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
      </div>
      {children}
    </div>
  );
}
