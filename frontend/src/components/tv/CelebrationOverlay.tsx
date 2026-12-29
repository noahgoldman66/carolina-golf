import React, { useEffect, useMemo, useState } from "react";
import {
  ActiveCelebrationState,
  getActiveCelebrations,
  ThemeSpec,
} from "../../lib/specialEvents";

interface CelebrationOverlayProps {
  /** Optional override date for testing specific holidays, birthdays, or Major weeks */
  previewDate?: Date;
  /** Live practice/leaderboard items to mix into the bottom scrolling ticker */
  liveTickerItems?: string[];
  /** How long (ms) the full-screen splash stays visible on screen before fading out */
  splashDurationMs?: number;
  /** How often (ms) the full-screen splash repeats on the locker room TV */
  splashIntervalMs?: number;
  children?: React.ReactNode;
}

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

export const CelebrationOverlay: React.FC<CelebrationOverlayProps> = ({
  previewDate,
  liveTickerItems = [],
  splashDurationMs = 9000,
  splashIntervalMs = 5 * 60 * 1000, // Re-triggers every 5 minutes on the locker room TV
  children,
}) => {
  const [now, setNow] = useState<Date>(() => previewDate ?? new Date());
  const [showSplash, setShowSplash] = useState<boolean>(false);

  // Keep clock updated every minute when not in preview mode
  useEffect(() => {
    if (previewDate) {
      setNow(previewDate);
      return;
    }
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, [previewDate]);

  const celebration: ActiveCelebrationState = useMemo(
    () => getActiveCelebrations(now),
    [now]
  );

  // Trigger full-screen splash on load and periodically throughout the day
  useEffect(() => {
    if (!celebration.splashTitle) {
      setShowSplash(false);
      return;
    }

    const triggerSplash = () => {
      setShowSplash(true);
      const hideTimer = setTimeout(() => setShowSplash(false), splashDurationMs);
      return hideTimer;
    };

    let activeHideTimer = triggerSplash();
    const repeatTimer = setInterval(() => {
      activeHideTimer = triggerSplash();
    }, splashIntervalMs);

    return () => {
      clearTimeout(activeHideTimer);
      clearInterval(repeatTimer);
    };
  }, [celebration.splashTitle, splashDurationMs, splashIntervalMs]);

  const { theme } = celebration;
  const motifEmojis = MOTIF_ICONS[theme.motif] ?? MOTIF_ICONS.classic;
  const isSpecialTheme = theme.id !== "carolina-default";

  // Combine celebration announcements with live app ticker items
  const allTickerItems = useMemo(() => {
    const items = [...celebration.tickerAnnouncements, ...liveTickerItems];
    return items.length > 0
      ? items
      : ["⛳ CAROLINA MEN'S GOLF · PRACTICE & LEADERBOARD LIVE FEED"];
  }, [celebration.tickerAnnouncements, liveTickerItems]);
  return (
    <div
      className={`relative min-h-screen w-full overflow-hidden transition-colors duration-700 ${theme.fontClass}`}
      style={
        isSpecialTheme
          ? {
              borderTop: `8px solid ${theme.secondaryColor}`,
              boxShadow: `inset 0 0 80px ${theme.primaryColor}40`,
            }
          : undefined
      }
    >
      {/* Inline keyframe animations for confetti and smooth ticker scroll */}
      <style>{`
        @keyframes tv-confetti-fall {
          0% {
            transform: translateY(-12vh) rotate(0deg);
            opacity: 1;
          }
          100% {
            transform: translateY(112vh) rotate(720deg);
            opacity: 0.85;
          }
        }
        @keyframes tv-ticker-scroll {
          0% {
            transform: translateX(0%);
          }
          100% {
            transform: translateX(-50%);
          }
        }
        .tv-confetti-piece {
          animation-name: tv-confetti-fall;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
        }
        .tv-ticker-track {
          display: flex;
          width: max-content;
          animation: tv-ticker-scroll 45s linear infinite;
        }
      `}</style>

      {/* Ambient Major Week / Holiday Header Ribbon & Corner Motifs */}
      {isSpecialTheme && (
        <>
          <div
            className="flex items-center justify-between px-6 py-2 text-sm font-bold uppercase tracking-widest shadow-md"
            style={{
              backgroundColor: theme.primaryColor,
              color: theme.textColor,
              borderBottom: `3px solid ${theme.secondaryColor}`,
            }}
          >
            <div className="flex items-center gap-2">
              <span className="text-xl">{theme.badgeIcon}</span>
              <span>
                {celebration.activeMajor
                  ? `${celebration.activeMajor.name} Week · ${celebration.activeMajor.venue}`
                  : celebration.activeCalendarEvent
                  ? celebration.activeCalendarEvent.title
                  : "Carolina Golf Celebration"}
              </span>
            </div>
            <div className="flex items-center gap-2 opacity-90">
              <span>{motifEmojis.join("  ")}</span>
            </div>
          </div>

          {/* Floating corner motifs (e.g., blooming azaleas during Masters week) */}
          <div className="pointer-events-none fixed left-4 top-14 z-20 flex gap-2 text-3xl opacity-85 drop-shadow">
            <span>{motifEmojis[0]}</span>
            {motifEmojis[1] && <span>{motifEmojis[1]}</span>}
          </div>
          <div className="pointer-events-none fixed right-4 top-14 z-20 flex gap-2 text-3xl opacity-85 drop-shadow">
            {motifEmojis[1] && <span>{motifEmojis[1]}</span>}
            <span>{motifEmojis[0]}</span>
          </div>
        </>
      )}

      {/* Main TV Display Content (Leaderboards, Live Feed, Drills) */}
      <div className="pb-16">{children}</div>

      {/* Full-Screen Celebration Splash Overlay with Confetti */}
      {showSplash && celebration.splashTitle && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-8 text-center backdrop-blur-md transition-opacity duration-500"
          style={{
            backgroundColor: `${theme.primaryColor}E8`,
            color: theme.textColor,
          }}
        >
          {/* Confetti Rain */}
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
                const bg = colors[idx % colors.length];
                const left = `${(idx * 2.4) % 100}%`;
                const delay = `${(idx % 10) * 0.25}s`;
                const duration = `${3 + (idx % 4) * 0.7}s`;
                return (
                  <span
                    key={idx}
                    className="tv-confetti-piece absolute top-0 block h-3 w-2 rounded-sm"
                    style={{
                      left,
                      backgroundColor: bg,
                      animationDelay: delay,
                      animationDuration: duration,
                    }}
                  />
                );
              })}
            </div>
          )}

          {/* Splash Card */}
          <div
            className="relative z-10 max-w-3xl rounded-3xl border-4 px-12 py-10 shadow-2xl"
            style={{
              backgroundColor: theme.secondaryColor,
              borderColor: theme.accentColor,
              color:
                theme.secondaryColor === "#FFFFFF"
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

      {/* Bottom Scrolling TV Ticker */}
      <div
        className="fixed bottom-0 left-0 right-0 z-40 flex h-14 items-center overflow-hidden border-t-2 shadow-lg"
        style={{
          backgroundColor: theme.primaryColor,
          borderColor: theme.secondaryColor,
          color: theme.textColor,
        }}
      >
        {/* Left Badge Label */}
        <div
          className="z-10 flex h-full shrink-0 items-center gap-2 px-5 text-sm font-black uppercase tracking-wider shadow-md"
          style={{
            backgroundColor: theme.secondaryColor,
            color:
              theme.secondaryColor === "#FFFFFF" ||
              theme.secondaryColor === "#FCE300"
                ? "#13294B"
                : "#FFFFFF",
          }}
        >
          <span>{theme.badgeIcon}</span>
          <span>
            {celebration.activeMajor
              ? celebration.activeMajor.name
              : "Carolina Golf"}
          </span>
        </div>

        {/* Continuous Scrolling Marquee */}
        <div className="relative flex-1 overflow-hidden whitespace-nowrap">
          <div className="tv-ticker-track">
            {[...allTickerItems, ...allTickerItems].map((item, idx) => (
              <span
                key={idx}
                className="mx-8 inline-flex items-center text-lg font-bold tracking-wide"
              >
                {item}
                <span
                  className="ml-8 inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: theme.secondaryColor }}
                />
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CelebrationOverlay;
