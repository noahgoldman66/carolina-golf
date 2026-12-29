import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Crown, Flame, Minus, Radio, Trophy } from "lucide-react";
import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatScore, shortName, teamShort, timeAgo } from "@/lib/golf";
import type { FeedOut, LeaderRow } from "@/lib/types";
import { computePowerRankings, usePowerRounds } from "@/lib/powerRankings";
import {
  computeQualifyingStandings,
  formatQualifyingLastName,
  useQualifyingState,
} from "@/lib/qualifying";
import { getActiveCelebrations, type ThemeSpec } from "@/lib/specialEvents";

type SlideId = "qualifying-power" | "season-activity";

const MOTIF_ICONS: Record<ThemeSpec["motif"], string[]> = {
  azaleas: ["🌺", "🌸", "🌿"],
  wanamaker: ["🏆", "⛳", "✨"],
  patriotic: ["🇺🇸", "⭐", "🦅"],
  claret_jug: ["🏆", "🏴󠁧󠁢󠁳󠁣󠁴󠁿", "⛳"],
  tar_heel_argyle: ["🐏", "🏀", "🩵"],
  fireworks: ["🎆", "🎇", "✨"],
  shamrocks: ["☘️", "🍀", "💚"],
  snow: ["❄️", "🎄", "✨"],
  autumn: ["🍂", "🍁", "🦃"],
  halloween: ["🎃", "🦇", "👻"],
  hearts: ["❤️", "💖", "💕"],
  football: ["🏈", "🏟️", "🏆"],
  spring: ["🌷", "🌼", "☀️"],
  fiesta: ["🎉", "🎊", "🌶️"],
  floral: ["💐", "🌸", "🌺"],
  confetti: ["🎉", "🎂", "🎈"],
  classic: ["⛳", "🩵"],
};

export default function TvDisplay() {
  const [slide, setSlide] = useState<SlideId>("qualifying-power");
  const [now, setNow] = useState(() => new Date());
  const [showSplash, setShowSplash] = useState(false);

  // Optional: pass a test date like new Date("2027-04-08T12:00:00") to preview Masters Week or a birthday
   const previewDate = useMemo(() => {
    const param = new URLSearchParams(window.location.search).get("previewDate");
    if (!param) return undefined;
    const parsed = new Date(`${param}T12:00:00`);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  }, []);
   const activeDate = previewDate ?? now;

  const dateKey = activeDate.toDateString();

  const celebration = useMemo(
    () => getActiveCelebrations(activeDate),
    [dateKey],
  );

  const { theme } = celebration;
  const isSpecialTheme = theme.id !== "carolina-default";
  const motifEmojis = MOTIF_ICONS[theme.motif] ?? MOTIF_ICONS.classic;

   // Trigger full-screen splash on load and repeat every 20 seconds on birthdays/holidays/rivalry days
   useEffect(() => {
    if (!celebration.splashTitle) {
      setShowSplash(false);
      return;
    }

    let hideTimer: ReturnType<typeof setTimeout>;

    const triggerSplash = () => {
      setShowSplash(true);
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        setShowSplash(false);
      }, 6000); // stays on screen for 6 seconds
    };

    triggerSplash();
    const repeatTimer = setInterval(triggerSplash, 26_000); // 6s visible + 20s leaderboard = 26s full cycle

    return () => {
      clearTimeout(hideTimer);
      clearInterval(repeatTimer);
    };
  }, [celebration.splashTitle]);
  
  useEffect(() => {
    const t = setInterval(() => {
      setSlide((prev) =>
        prev === "qualifying-power" ? "season-activity" : "qualifying-power",
      );
    }, 18_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let wakeLock: { release?: () => Promise<void> } | null = null;
    const requestWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock) {
          wakeLock = await nav.wakeLock.request("screen");
        }
      } catch {}
    };
    requestWakeLock();
    return () => {
      wakeLock?.release?.();
    };
  }, []);

  const { qualifying } = useQualifyingState();
  const { rounds: powerRounds } = usePowerRounds();

  const seasonLb = useQuery({
    queryKey: ["tv-season-lb"],
    queryFn: () => apiGet<LeaderRow[]>("/leaderboard?mode=season&team=Men's%20Team&season=current"),
    refetchInterval: 30_000,
  });

  const feedQuery = useQuery({
    queryKey: ["tv-feed"],
    queryFn: () => apiGet<FeedOut>("/feed?offset=0&limit=15"),
    refetchInterval: 30_000,
  });

  const qualifyingRows = useMemo(
    () => computeQualifyingStandings(qualifying.rounds),
    [qualifying.rounds],
  );
  const powerRows = useMemo(
    () => computePowerRankings(powerRounds, false),
    [powerRounds],
  );

  const seasonRows = (seasonLb.isError ? [] : seasonLb.data ?? []).slice(0, 8);
  const feedItems = (feedQuery.isError ? [] : feedQuery.data?.items ?? []).slice(0, 8);
  const feedEvents = (feedQuery.isError ? [] : feedQuery.data?.events ?? []).slice(0, 6);

  const tickerItems = useMemo(() => {
    const items: { tag: string; text: string; highlight?: boolean }[] = [];

    // 1. Player Birthdays Today
    if (celebration.birthdaysToday.length > 0) {
      const names = celebration.birthdaysToday
        .map((b) => b.player.toUpperCase())
        .join(" & ");
      items.push({
        tag: "🎂 BIRTHDAY ALERT",
        text: `HAPPY BIRTHDAY ${names}! 🎉`,
        highlight: true,
      });
    }

    // 2. Active PGA Major Week + Complete Former Champions List
    if (celebration.activeMajor) {
      const winnersSummary = celebration.activeMajor.formerWinners
        .map((w) => `${w.year} ${w.winner}`)
        .join("   •   ");
      items.push({
        tag: `${theme.badgeIcon} ${celebration.activeMajor.name.toUpperCase()} CHAMPIONS`,
        text: `${celebration.activeMajor.venue} · ${winnersSummary}`,
        highlight: true,
      });
    }

    // 3. Holiday / UNC vs. Duke Rivalry Gameday Announcement
    if (celebration.activeCalendarEvent) {
      items.push({
        tag: `${theme.badgeIcon} ${celebration.activeCalendarEvent.title.toUpperCase()}`,
        text: celebration.activeCalendarEvent.tickerMessage,
        highlight: true,
      });
    }

    if (qualifyingRows.length > 0) {
      const qSummary = qualifyingRows
        .slice(0, 8)
        .map((r) => {
          const scoreStr =
            r.roundScores.length > 1
              ? `${r.roundScores.join("-")}: ${r.total}`
              : `${r.total}`;
          const move =
            r.rankChange > 0
              ? ` ▲${r.rankChange}`
              : r.rankChange < 0
              ? ` ▼${Math.abs(r.rankChange)}`
              : "";
          return `${r.rank}. ${formatQualifyingLastName(r.player)} (${scoreStr}${move})`;
        })
        .join("   •   ");
      items.push({
        tag: qualifying.title.toUpperCase(),
        text: qSummary,
        highlight: true,
      });
    }

    feedEvents.forEach((e) => {
      const tag =
        e.kind === "crown"
          ? "CROWN CAPTURED"
          : e.kind === "match"
          ? "21 RESULT"
          : "BADGE UNLOCKED";
      const text =
        e.kind === "match"
          ? e.label
          : `${shortName(e.player_name)} (${teamShort(e.team)}) ${e.kind === "crown" ? "captured" : "earned"} ${e.label}`;
      items.push({
        tag,
        text,
        highlight: true,
      });
    });

    if (powerRows.length > 0) {
      const pSummary = powerRows
        .slice(0, 5)
        .map((r) => `${r.rank}. ${formatQualifyingLastName(r.player)} (${r.rating.toFixed(2)})`)
        .join("   •   ");
      items.push({
        tag: "MEN'S POWER RANKINGS TOP 5",
        text: pSummary,
      });
    }

    feedItems.forEach((a) => {
      const badge = a.is_record
        ? " [NEW #1 RECORD!]"
        : a.is_pb
        ? " [NEW PB]"
        : "";
      items.push({
        tag: a.is_record ? "RECORD ALERT" : "PRACTICE LOG",
        text: `${shortName(a.player_name)} (${teamShort(a.team)}) — ${a.drill_name}: ${formatScore(a.score, a)}${badge}`,
        highlight: a.is_record,
      });
    });

    if (seasonRows.length > 0) {
      const sSummary = seasonRows
        .slice(0, 6)
        .map((r) => `${r.rank}. ${r.name} (${r.value} pts)`)
        .join("   •   ");
      items.push({
        tag: "SEASON POINTS",
        text: sSummary,
      });
    }

    if (items.length === 0) {
      items.push({
        tag: "CAROLINA GOLF",
        text: "Locker Room Command Center Live · Log drills on your phone to appear here in real time",
      });
    }

    return items;
  }, [
    celebration,
    theme.badgeIcon,
    qualifying.title,
    qualifyingRows,
    powerRows,
    feedEvents,
    feedItems,
    seasonRows,
  ]);
    const tickerDurationSec = useMemo(() => {
    const totalChars = tickerItems.reduce(
      (sum, item) => sum + item.tag.length + item.text.length + 12,
      0,
    );
    return Math.max(90, Math.round(totalChars / 14));
  }, [tickerItems]);

  return (
    <div
      className={cn(
        "relative flex h-screen w-screen flex-col overflow-hidden bg-[#0B192E] text-white select-none",
        theme.fontClass,
      )}
      style={
        isSpecialTheme
          ? {
              backgroundColor: `${theme.primaryColor}22`,
              boxShadow: `inset 0 0 90px ${theme.primaryColor}66`,
            }
          : undefined
      }
    >
      <style>{`
        @keyframes carolinaTvMarquee {
          0% { transform: translate3d(0, 0, 0); }
          100% { transform: translate3d(-50%, 0, 0); }
        }
        @keyframes tv-confetti-fall {
          0% { transform: translateY(-12vh) rotate(0deg); opacity: 1; }
          100% { transform: translateY(112vh) rotate(720deg); opacity: 0.85; }
        }
        .carolina-tv-ticker-track {
          display: flex !important;
          flex-direction: row !important;
          flex-wrap: nowrap !important;
          align-items: center !important;
          width: max-content !important;
          white-space: nowrap !important;
          animation: carolinaTvMarquee 135s linear infinite;
        }
        .carolina-tv-ticker-track:hover {
          animation-play-state: paused !important;
        }
        .tv-confetti-piece {
          animation-name: tv-confetti-fall;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
        }
      `}</style>

      {/* Ambient corner motifs on Major weeks & holidays (e.g., Masters azaleas) */}
      {isSpecialTheme && (
        <>
          <div className="pointer-events-none fixed left-3 top-16 z-30 flex gap-1.5 text-2xl opacity-90 drop-shadow">
            <span>{motifEmojis[0]}</span>
            {motifEmojis[1] && <span>{motifEmojis[1]}</span>}
          </div>
          <div className="pointer-events-none fixed right-3 top-16 z-30 flex gap-1.5 text-2xl opacity-90 drop-shadow">
            {motifEmojis[1] && <span>{motifEmojis[1]}</span>}
            <span>{motifEmojis[0]}</span>
          </div>
        </>
      )}

      {/* Full-Screen Birthday / Holiday / Rivalry Confetti Splash */}
      {showSplash && celebration.splashTitle && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-8 text-center backdrop-blur-md transition-opacity duration-500"
          style={{
            backgroundColor: `${theme.primaryColor}E8`,
            color: theme.textColor,
          }}
        >
          {celebration.showConfetti && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {Array.from({ length: 42 }).map((_, idx) => {
                const colors = [
                  theme.secondaryColor,
                  theme.accentColor,
                  "#4B9CD3",
                  "#FFFFFF",
                  "#FCE300",
                ];
                return (
                  <span
                    key={idx}
                    className="tv-confetti-piece absolute top-0 block h-3 w-2 rounded-sm"
                    style={{
                      left: `${(idx * 2.4) % 100}%`,
                      backgroundColor: colors[idx % colors.length],
                      animationDelay: `${(idx % 10) * 0.25}s`,
                      animationDuration: `${3 + (idx % 4) * 0.7}s`,
                    }}
                  />
                );
              })}
            </div>
          )}

          <div
            className="relative z-10 max-w-3xl rounded-3xl border-4 px-12 py-10 shadow-2xl"
            style={{
              backgroundColor: theme.secondaryColor,
              borderColor: theme.accentColor,
              color:
                theme.secondaryColor === "#FFFFFF" ||
                theme.secondaryColor === "#FCE300"
                  ? "#13294B"
                  : theme.textColor,
            }}
          >
            <div className="mb-4 text-6xl">{theme.badgeIcon}</div>
            {celebration.splashSubtitle && (
              <p className="mb-2 text-lg font-bold uppercase tracking-[0.25em] opacity-90">
                {celebration.splashSubtitle}
              </p>
            )}
            <h1 className="text-5xl font-extrabold tracking-tight sm:text-6xl">
              {celebration.splashTitle}
            </h1>
            <div className="mt-6 flex justify-center gap-3 text-3xl">
              {motifEmojis.map((emoji, i) => (
                <span key={i}>{emoji}</span>
              ))}
            </div>
          </div>
        </div>
      )}

      <header
        className={cn(
          "flex shrink-0 items-center justify-between border-b-2 px-6 py-3 transition-colors duration-700",
          !isSpecialTheme && "argyle-bg border-carolina",
        )}
        style={
          isSpecialTheme
            ? {
                backgroundColor: theme.primaryColor,
                borderColor: theme.secondaryColor,
              }
            : undefined
        }
      >
        <div className="flex items-center gap-3.5">
          <div
            className={cn(
              "flex size-10 rotate-45 items-center justify-center rounded-xl shadow-md",
              !isSpecialTheme && "bg-carolina",
            )}
            style={
              isSpecialTheme
                ? { backgroundColor: theme.secondaryColor }
                : undefined
            }
          >
            {isSpecialTheme ? (
              <span className="-rotate-45 text-lg">{theme.badgeIcon}</span>
            ) : (
              <Trophy className="size-5 -rotate-45 text-navy" strokeWidth={2.5} />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black tracking-tight uppercase">
                Carolina Golf
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-300">
                <Radio className="size-3 animate-pulse" /> LIVE
              </span>
              {isSpecialTheme && (
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider"
                  style={{
                    backgroundColor: theme.secondaryColor,
                    color:
                      theme.secondaryColor === "#FFFFFF" ||
                      theme.secondaryColor === "#FCE300"
                        ? "#13294B"
                        : "#FFFFFF",
                  }}
                >
                  {celebration.activeMajor
                    ? `${celebration.activeMajor.name} Week`
                    : celebration.activeCalendarEvent
                    ? celebration.activeCalendarEvent.title
                    : "Birthday Celebration"}
                </span>
              )}
            </div>
            <p
              className={cn(
                "text-[11px] font-semibold tracking-wider uppercase",
                !isSpecialTheme && "text-carolina",
              )}
              style={
                isSpecialTheme ? { color: theme.secondaryColor } : undefined
              }
            >
              {celebration.activeMajor
                ? `${celebration.activeMajor.venue} · Locker Room Command Center`
                : "Locker Room Command Center"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-white/10 p-1">
          <button
            type="button"
            onClick={() => setSlide("qualifying-power")}
            className={cn(
              "rounded-lg px-3.5 py-1.5 text-xs font-extrabold uppercase transition-colors",
              slide === "qualifying-power"
                ? !isSpecialTheme
                  ? "bg-carolina text-navy"
                  : ""
                : "text-white/75 hover:text-white",
            )}
            style={
              slide === "qualifying-power" && isSpecialTheme
                ? {
                    backgroundColor: theme.secondaryColor,
                    color:
                      theme.secondaryColor === "#FFFFFF" ||
                      theme.secondaryColor === "#FCE300"
                        ? "#13294B"
                        : "#FFFFFF",
                  }
                : undefined
            }
          >
            Qualifying &amp; Power Rankings
          </button>
          <button
            type="button"
            onClick={() => setSlide("season-activity")}
            className={cn(
              "rounded-lg px-3.5 py-1.5 text-xs font-extrabold uppercase transition-colors",
              slide === "season-activity"
                ? !isSpecialTheme
                  ? "bg-carolina text-navy"
                  : ""
                : "text-white/75 hover:text-white",
            )}
            style={
              slide === "season-activity" && isSpecialTheme
                ? {
                    backgroundColor: theme.secondaryColor,
                    color:
                      theme.secondaryColor === "#FFFFFF" ||
                      theme.secondaryColor === "#FCE300"
                        ? "#13294B"
                        : "#FFFFFF",
                  }
                : undefined
            }
          >
            Season Standings &amp; Feed
          </button>
        </div>

        <div className="text-right">
          <p className="tnum text-xl font-black tracking-tight">
            {now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
          </p>
          <p className="text-[11px] font-semibold text-white/70">
            {now.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}
          </p>
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-hidden p-4">
        {slide === "qualifying-power" ? (
          <div className="grid h-full grid-cols-2 gap-4">
            <section
              className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#13294B] shadow-xl"
              style={
                isSpecialTheme
                  ? { borderColor: `${theme.secondaryColor}55` }
                  : undefined
              }
            >
              <div className="flex shrink-0 items-center justify-between border-b border-white/15 bg-white/5 px-5 py-3">
                <div>
                  <p className="text-[11px] font-extrabold tracking-wider text-carolina uppercase">
                    Active Qualifier
                  </p>
                  <h2 className="text-lg font-black text-white">{qualifying.title}</h2>
                </div>
                <span className="rounded-full bg-carolina/20 px-3 py-1 text-xs font-extrabold text-carolina">
                  {qualifying.rounds.length} Round{qualifying.rounds.length === 1 ? "" : "s"}
                </span>
              </div>

              <div className="min-h-0 flex-1 divide-y divide-white/10 overflow-hidden">
                {qualifyingRows.length === 0 ? (
                  <div className="flex h-full items-center justify-center p-6 text-center text-sm text-white/60">
                    No rounds entered yet for {qualifying.title}.
                  </div>
                ) : (
                  qualifyingRows.slice(0, 10).map((row) => {
                    const scoreDisplay =
                      row.roundScores.length > 1
                        ? `${row.roundScores.join("-")}: ${row.total}`
                        : `${row.total}`;
                    return (
                      <div
                        key={row.player}
                        className={cn(
                          "flex items-center justify-between px-5 py-2",
                          row.rank <= 5 && "border-l-4 border-l-carolina bg-carolina/10",
                        )}
                        style={
                          row.rank <= 5 && isSpecialTheme
                            ? { borderLeftColor: theme.secondaryColor }
                            : undefined
                        }
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={cn(
                              "tnum flex size-7 items-center justify-center rounded-full text-xs font-black",
                              row.rank === 1
                                ? "bg-carolina text-navy"
                                : row.rank <= 5
                                ? "bg-white text-navy"
                                : "bg-white/15 text-white",
                            )}
                          >
                            {row.rank}
                          </span>
                          <span className="text-base font-extrabold text-white">
                            {formatQualifyingLastName(row.player)}
                          </span>
                          {row.rankChange > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/20 px-2 py-0.5 text-xs font-extrabold text-emerald-300">
                              <ArrowUp className="size-3" />
                              {row.rankChange}
                            </span>
                          )}
                          {row.rankChange < 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-500/20 px-2 py-0.5 text-xs font-extrabold text-rose-300">
                              <ArrowDown className="size-3" />
                              {Math.abs(row.rankChange)}
                            </span>
                          )}
                          {row.rankChange === 0 && row.prevRank !== null && (
                            <Minus className="size-3 text-white/40" />
                          )}
                        </div>
                        <span className="tnum text-base font-black text-carolina">
                          {scoreDisplay}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            <section
              className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#13294B] shadow-xl"
              style={
                isSpecialTheme
                  ? { borderColor: `${theme.secondaryColor}55` }
                  : undefined
              }
            >
              <div className="flex shrink-0 items-center justify-between border-b border-white/15 bg-white/5 px-5 py-3">
                <div>
                  <p className="text-[11px] font-extrabold tracking-wider text-carolina uppercase">
                    Program Standings
                  </p>
                  <h2 className="text-lg font-black text-white">Men&apos;s Team Power Rankings</h2>
                </div>
                <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white/80">
                  {powerRounds.length} Rounds
                </span>
              </div>

              <div className="min-h-0 flex-1 divide-y divide-white/10 overflow-hidden">
                {powerRows.slice(0, 10).map((row) => (
                  <div
                    key={row.player}
                    className={cn(
                      "flex items-center justify-between px-5 py-2",
                      row.rank <= 3 && "border-l-4 border-l-carolina bg-carolina/10",
                    )}
                    style={
                      row.rank <= 3 && isSpecialTheme
                        ? { borderLeftColor: theme.secondaryColor }
                        : undefined
                    }
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          "tnum flex size-7 items-center justify-center rounded-full text-xs font-black",
                          row.rank === 1
                            ? "bg-carolina text-navy"
                            : row.rank <= 3
                            ? "bg-white text-navy"
                            : "bg-white/15 text-white",
                        )}
                      >
                        {row.rank}
                      </span>
                      <span className="text-base font-extrabold text-white">
                        {formatQualifyingLastName(row.player)}
                      </span>
                      {row.rankChange > 0 && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/20 px-2 py-0.5 text-xs font-extrabold text-emerald-300">
                          <ArrowUp className="size-3" />
                          {row.rankChange}
                        </span>
                      )}
                      {row.rankChange < 0 && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-500/20 px-2 py-0.5 text-xs font-extrabold text-rose-300">
                          <ArrowDown className="size-3" />
                          {Math.abs(row.rankChange)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="tnum text-base font-black text-white">
                        {row.rating.toFixed(2)}
                      </span>
                      <span className="tnum w-12 text-right text-xs font-semibold text-white/50">
                        {row.prevRating !== null ? row.prevRating.toFixed(2) : "—"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : (
          <div className="grid h-full grid-cols-2 gap-4">
            <section
              className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#13294B] shadow-xl"
              style={
                isSpecialTheme
                  ? { borderColor: `${theme.secondaryColor}55` }
                  : undefined
              }
            >
              <div className="flex shrink-0 items-center justify-between border-b border-white/15 bg-white/5 px-5 py-3">
                <div className="flex items-center gap-2">
                  <Crown className="size-5 text-carolina" />
                  <h2 className="text-lg font-black text-white">Season Points Leaders</h2>
                </div>
                <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white/80">
                  Men&apos;s Team
                </span>
              </div>
              <div className="min-h-0 flex-1 divide-y divide-white/10 overflow-hidden">
                {seasonRows.map((r) => (
                  <div
                    key={r.player_id}
                    className={cn(
                      "flex items-center justify-between px-5 py-2.5",
                      r.rank <= 3 && "border-l-4 border-l-carolina bg-carolina/10",
                    )}
                    style={
                      r.rank <= 3 && isSpecialTheme
                        ? { borderLeftColor: theme.secondaryColor }
                        : undefined
                    }
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          "tnum flex size-7 items-center justify-center rounded-full text-xs font-black",
                          r.rank === 1 ? "bg-carolina text-navy" : "bg-white/15 text-white",
                        )}
                      >
                        {r.rank}
                      </span>
                      <div>
                        <p className="text-sm font-extrabold text-white">{r.name}</p>
                        <p className="text-[11px] font-semibold text-white/60">{teamShort(r.team)}</p>
                      </div>
                    </div>
                    <span className="tnum text-base font-black text-carolina">{r.value} pts</span>
                  </div>
                ))}
              </div>
            </section>

            <section
              className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#13294B] shadow-xl"
              style={
                isSpecialTheme
                  ? { borderColor: `${theme.secondaryColor}55` }
                  : undefined
              }
            >
              <div className="flex shrink-0 items-center justify-between border-b border-white/15 bg-white/5 px-5 py-3">
                <div className="flex items-center gap-2">
                  <Flame className="size-5 text-amber-400" />
                  <h2 className="text-lg font-black text-white">Latest Team Activity</h2>
                </div>
                <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-extrabold text-emerald-300">
                  Auto-Updating
                </span>
              </div>
              <div className="min-h-0 flex-1 divide-y divide-white/10 overflow-hidden">
                {feedItems.map((a) => (
                  <div key={a.id} className="flex items-center justify-between px-5 py-2.5">
                    <div className="min-w-0 pr-4">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-extrabold text-white">
                          {shortName(a.player_name)}
                        </p>
                        {a.is_record && (
                          <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-navy uppercase">
                            #1 Record
                          </span>
                        )}
                        {!a.is_record && a.is_pb && (
                          <span className="rounded bg-carolina px-1.5 py-0.5 text-[10px] font-black text-navy uppercase">
                            PB
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11px] font-semibold text-white/65">
                        {a.drill_name} · {teamShort(a.team)} · {timeAgo(a.created_at)}
                      </p>
                    </div>
                    <span className="tnum shrink-0 text-base font-black text-carolina">
                      {formatScore(a.score, a)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>

      <footer
        className={cn(
          "relative z-20 flex h-14 w-full shrink-0 items-center overflow-hidden border-t-2 bg-[#081222]",
          !isSpecialTheme && "border-carolina",
        )}
        style={
          isSpecialTheme
            ? {
                borderColor: theme.secondaryColor,
                backgroundColor: theme.primaryColor,
              }
            : undefined
        }
      >
        <div
          className={cn(
            "z-10 flex h-full shrink-0 items-center gap-2 px-5 shadow-md",
            !isSpecialTheme && "bg-carolina text-navy",
          )}
          style={
            isSpecialTheme
              ? {
                  backgroundColor: theme.secondaryColor,
                  color:
                    theme.secondaryColor === "#FFFFFF" ||
                    theme.secondaryColor === "#FCE300"
                      ? "#13294B"
                      : "#FFFFFF",
                }
              : undefined
          }
        >
          <span className="size-2.5 animate-pulse rounded-full bg-current" />
          <span className="text-sm font-black tracking-wider uppercase whitespace-nowrap">
            {celebration.activeMajor
              ? celebration.activeMajor.name
              : "Carolina Golf"}
          </span>
        </div>

        <div className="relative flex h-full min-w-0 flex-1 items-center overflow-hidden">
                   <div
            className="carolina-tv-ticker-track"
            style={{ animationDuration: `${tickerDurationSec}s` }}
          >
            {[...tickerItems, ...tickerItems].map((item, idx) => (
              <div key={idx} className="inline-flex shrink-0 items-center gap-3 px-6 whitespace-nowrap">
                <span
                  className={cn(
                    "rounded px-2 py-0.5 text-xs font-black tracking-wide uppercase",
                    item.highlight
                      ? "bg-amber-400 text-navy"
                      : "bg-white/15 text-carolina",
                  )}
                >
                  {item.tag}
                </span>
                <span className="text-sm font-bold tracking-wide text-white">
                  {item.text}
                </span>
                <span className="pl-3 text-carolina/50">◆</span>
              </div>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
