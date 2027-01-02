import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Crosshair, Crown, Flame, Medal, Minus, Radio, Rocket, Trophy } from "lucide-react";
import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatScore, shortName, teamShort, timeAgo } from "@/lib/golf";
import type { BadgeSummary, CrownKey, FeedOut, LeaderRow, Player } from "@/lib/types";
import { computePowerRankings, usePowerRounds } from "@/lib/powerRankings";
import {
  computeQualifyingStandings,
  DEFAULT_MENS_ROSTER,
  formatQualifyingLastName,
  useQualifyingState,
} from "@/lib/qualifying";
import { computeDrill345Standings, useDrill345State } from "@/lib/drill345";
import { supabase } from "@/lib/supabase";
import {
  calculateMomentumStats,
  calculateScoringAveragesFromPowerRounds,
  rankToughBoardPlayers,
} from "@/lib/toughBoard";
import { getActiveCelebrations } from "@/lib/specialEvents";
import { useTarHeelsOnTour } from "@/lib/tarHeelsOnTour";

type SlideId = "qualifying-power" | "tough-crowns" | "season-activity";

const GOLF_SLIDES: SlideId[] = ["qualifying-power", "tough-crowns", "season-activity"];
const SPLASH_SECONDS = 6;
const GOLF_SLIDE_SECONDS = 20;

const CROWN_META: Record<CrownKey, { title: string; subtitle: string; icon: typeof Crown }> = {
  program_one: { title: "Program #1", subtitle: "Season Points Leader", icon: Trophy },
  flatstick_royalty: { title: "Flatstick Royalty", subtitle: "Most Putting #1 Spots", icon: Crown },
  bmw_badge: { title: "BMW Badge", subtitle: "Most Full Swing #1 Spots", icon: Rocket },
  wedge_sniper: { title: "Wedge Sniper", subtitle: "Most Short Game #1 Spots", icon: Crosshair },
  twenty_one_champ: { title: "21 Champion", subtitle: "Most 21 H2H Wins", icon: Medal },
};

export default function TvDisplay() {
  const [now, setNow] = useState(() => new Date());
  const [mountTime] = useState(() => Date.now());
  const [manualOffsetSeconds, setManualOffsetSeconds] = useState(0);
  const [tvScale, setTvScale] = useState(1);

  useEffect(() => {
    const updateScale = () => {
      const scaleX = window.innerWidth / 1440;
      const scaleY = window.innerHeight / 810;
      setTvScale(Math.min(scaleX, scaleY));
    };

    updateScale();
    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, []);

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

  const elapsedSeconds =
    Math.max(0, Math.floor((now.getTime() - mountTime) / 1000)) +
    manualOffsetSeconds;
  const hasSplash = Boolean(celebration.splashTitle);
  const splashDuration = hasSplash ? SPLASH_SECONDS : 0;
  const totalCycleSeconds =
    splashDuration + GOLF_SLIDES.length * GOLF_SLIDE_SECONDS;

  const cycleSecond = elapsedSeconds % totalCycleSeconds;
  const showSplash = hasSplash && cycleSecond < splashDuration;

  const golfSecondsElapsed = Math.max(0, cycleSecond - splashDuration);
  const slideIndex = Math.min(
    GOLF_SLIDES.length - 1,
    Math.floor(golfSecondsElapsed / GOLF_SLIDE_SECONDS),
  );
  const activeSlide = GOLF_SLIDES[slideIndex];

  const jumpToGolfSlide = (target: SlideId) => {
    const targetIdx = GOLF_SLIDES.indexOf(target);
    if (targetIdx === -1) return;
    const desiredCycleSecond = splashDuration + targetIdx * GOLF_SLIDE_SECONDS;
    const currentBase = Math.max(0, Math.floor((now.getTime() - mountTime) / 1000));
    const currentMod = currentBase % totalCycleSeconds;
    setManualOffsetSeconds(
      (desiredCycleSecond - currentMod + totalCycleSeconds) % totalCycleSeconds,
    );
  };

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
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
  const { state: drill345State } = useDrill345State();

  const toughQuery = useQuery({
    queryKey: ["tv-tough-board", "2026-27"],
    queryFn: async () => {
      if (!supabase) return [];
      const [{ data: statsData }, { data: scorecardsData }] = await Promise.all([
        supabase.from("tough_board_stats").select("*").eq("season", "2026-27"),
        supabase.from("tough_board_scorecards").select("player_id, pars, scores").eq("season", "2026-27"),
      ]);
      const byName = new Map<string, any>();
      for (const name of DEFAULT_MENS_ROSTER) {
        byName.set(name.toLowerCase(), { player_id: name, player_name: name, team: "Men" });
      }
      for (const s of statsData || []) {
        if (s.team === "Women") continue;
        byName.set(s.player_name.toLowerCase(), s);
      }
      const rawPlayers = Array.from(byName.values()).map((s: any) => {
        const playerCards = (scorecardsData || []).filter((c: any) => c.player_id === s.player_id);
        const momentum = calculateMomentumStats(playerCards, {
          gasPedalBase: s.gas_pedal_manual ?? null,
          bounceBackMadeBase: s.bounce_back_made ?? 0,
          bounceBackOppsBase: s.bounce_back_opps ?? 0,
        });
        const avgs = calculateScoringAveragesFromPowerRounds(powerRounds, s.player_name);
        return {
          playerId: s.player_id || s.player_name,
          playerName: s.player_name,
          team: "Men" as const,
          stats: {
            scramblePct: s.scramble_pct ?? null,
            sgSand: s.sg_sand ?? null,
            putt3to6Pct: s.putt_3_6_pct ?? null,
            threePuttPct: s.three_putt_pct ?? null,
            girPct: s.gir_pct ?? null,
            qualifyingAvg: avgs.qualifyingAvg,
            tournamentAvg: avgs.tournamentAvg,
            gasPedal: momentum.gasPedal,
            bounceBackPct: momentum.bounceBackPct,
          },
        };
      });
      return rankToughBoardPlayers(rawPlayers);
    },
    refetchInterval: 30_000,
  });
  const toughRows = toughQuery.data ?? [];

  const badgesQuery = useQuery({
    queryKey: ["tv-badges"],
    queryFn: () => apiGet<BadgeSummary>("/badges"),
    refetchInterval: 30_000,
  });

  const playersQuery = useQuery({
    queryKey: ["tv-players"],
    queryFn: () => apiGet<Player[]>("/players"),
    staleTime: 60_000,
  });
  const seasonLb = useQuery({
    queryKey: ["tv-season-lb"],
    queryFn: () => apiGet<LeaderRow[]>("/leaderboard?mode=season&team=Men's%20Team&season=current"),
    refetchInterval: 30_000,
  });

  const h2hQuery = useQuery({
    queryKey: ["tv-h2h"],
    queryFn: () => apiGet<{ player_id: string; name: string; team: string; wins: number; losses: number }[]>("/h2h/records?team=Men's%20Team&season=current"),
    refetchInterval: 30_000,
  });

  const feedQuery = useQuery({
    queryKey: ["tv-feed"],
    queryFn: () => apiGet<FeedOut>("/feed?offset=0&limit=300"),
    refetchInterval: 30_000,
  });

  const tourQuery = useTarHeelsOnTour();
  const tourScores = tourQuery.isError ? [] : tourQuery.data ?? [];

  const slackerNames = useMemo(() => {
    const ids = new Set((badgesQuery.data?.slackers ?? []).map((s) => s.player_id));
    const names = new Set<string>();
    for (const p of playersQuery.data ?? []) {
      if (ids.has(p.id)) {
        names.add(p.name.trim().toLowerCase());
      }
    }
    return names;
  }, [badgesQuery.data?.slackers, playersQuery.data]);

  const qualifyingRows = useMemo(
    () => computeQualifyingStandings(qualifying.rounds),
    [qualifying.rounds],
  );
  const powerRows = useMemo(
    () => computePowerRankings(powerRounds, false),
    [powerRounds],
  );
  const drill345Rows = useMemo(
    () => computeDrill345Standings(drill345State.records),
    [drill345State.records],
  );

  const seasonRows = (seasonLb.isError ? [] : seasonLb.data ?? []).slice(0, 8);
  const feedItems = (feedQuery.isError ? [] : feedQuery.data?.items ?? [])
    .filter((a) => a.team === "Men's Team")
    .slice(0, 8);
  const feedEvents = (feedQuery.isError ? [] : feedQuery.data?.events ?? [])
    .filter((e) => e.team === "Men's Team")
    .slice(0, 6);

  const crownHolders = useMemo(() => {
    const players = playersQuery.data ?? [];
    const byId = new Map(players.map((p) => [p.id, p]));
    const crowns = badgesQuery.data?.crowns ?? [];
    const keys: CrownKey[] = ["program_one", "flatstick_royalty", "bmw_badge", "wedge_sniper", "twenty_one_champ"];
    return keys.map((key) => {
      const c = crowns.find((item) => item.key === key);
      const player = c?.player_id ? byId.get(c.player_id) : undefined;
      return {
        key,
        ...CROWN_META[key],
        holderName: player ? player.name : null,
        count: c?.count ?? 0,
      };
    });
  }, [badgesQuery.data?.crowns, playersQuery.data]);

  const throneWatch = useMemo(() => {
    const players = playersQuery.data ?? [];
    const formatThroneName = (raw: string) => {
      const clean = raw.trim();
      const lower = clean.toLowerCase();
      const matched = players.find(
        (p) =>
          p.name.toLowerCase() === lower ||
          p.name.toLowerCase().endsWith(` ${lower}`) ||
          formatQualifyingLastName(p.name).toLowerCase() === lower,
      );
      const fullName = matched ? matched.name : clean;
      const parts = fullName.split(/\s+/);
      if (parts.length >= 2) {
        return `${parts[0]} ${parts[parts.length - 1][0]}.`;
      }
      return shortName(fullName);
    };

    const list: { crown: string; leader: string; challenger: string; gap: string }[] = [];

    if (seasonRows.length >= 2) {
      const first = seasonRows[0];
      const second = seasonRows[1];
      const diff = Math.max(0, first.value - second.value);
      list.push({
        crown: "Program #1",
        leader: formatThroneName(first.name),
        challenger: formatThroneName(second.name),
        gap: diff === 0 ? "Tied on pts" : `${diff} pt${diff === 1 ? "" : "s"} behind`,
      });
    }

    const h2hRows = (h2hQuery.isError ? [] : h2hQuery.data ?? []).filter((r) => r.wins > 0);
    if (h2hRows.length >= 2) {
      const first = h2hRows[0];
      const second = h2hRows[1];
      const diff = Math.max(0, first.wins - second.wins);
      list.push({
        crown: "21 Champion",
        leader: formatThroneName(first.name),
        challenger: formatThroneName(second.name),
        gap: diff === 0 ? "Tied on wins" : `${diff} W behind`,
      });
    } else if (h2hRows.length === 1) {
      list.push({
        crown: "21 Champion",
        leader: formatThroneName(h2hRows[0].name),
        challenger: "Open #2",
        gap: `${h2hRows[0].wins} W to beat`,
      });
    }

    if (powerRows.length >= 2) {
      const first = powerRows[0];
      const second = powerRows[1];
      const diff = Math.abs(second.rating - first.rating);
      list.push({
        crown: "Power #1",
        leader: formatThroneName(first.player),
        challenger: formatThroneName(second.player),
        gap: diff < 0.005 ? "Tied" : `${diff.toFixed(2)} behind`,
      });
    }

    return list.slice(0, 3);
  }, [playersQuery.data, seasonRows, h2hQuery.data, h2hQuery.isError, powerRows]);

  const recentDethrones = useMemo(() => {
    const out: { id: string; text: string; ago: string }[] = [];
    const allItems = (feedQuery.data?.items ?? []).filter((a) => a.team === "Men's Team");
    const allEvents = (feedQuery.data?.events ?? []).filter((e) => e.team === "Men's Team");

    for (const e of allEvents) {
      if (e.kind === "crown" || e.label.toLowerCase().includes("giant")) {
        out.push({
          id: `ev-${e.id}`,
          text: `${shortName(e.player_name)} ${e.kind === "crown" ? "captured" : "unlocked"} ${e.label}`,
          ago: timeAgo(e.created_at),
        });
      }
    }

    for (const a of allItems) {
      if (a.is_record) {
        out.push({
          id: `rec-${a.id}`,
          text: `${shortName(a.player_name)} took #1 on ${a.drill_name} (${formatScore(a.score, a)})`,
          ago: timeAgo(a.created_at),
        });
      }
    }

    return out.slice(0, 4);
  }, [feedQuery.data?.items, feedQuery.data?.events]);

  const tickerItems = useMemo(() => {
    const items: { tag: string; text: string; highlight?: boolean }[] = [];

    if (celebration.birthdaysToday.length > 0) {
      const names = celebration.birthdaysToday
        .map((b) => b.player.toUpperCase())
        .join(" & ");
      items.push({
        tag: "BIRTHDAY ALERT",
        text: `HAPPY BIRTHDAY ${names}!`,
        highlight: true,
      });
    }

    if (celebration.activeMajor) {
      const winnersSummary = celebration.activeMajor.formerWinners
        .map((w) => `${w.year} ${w.winner}`)
        .join("   •   ");
      items.push({
        tag: `${celebration.activeMajor.name.toUpperCase()} CHAMPIONS`,
        text: `${celebration.activeMajor.venue} · ${winnersSummary}`,
        highlight: true,
      });
    }

    if (celebration.activeCalendarEvent) {
      items.push({
        tag: celebration.activeCalendarEvent.title.toUpperCase(),
        text: celebration.activeCalendarEvent.tickerMessage
          .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
          .trim(),
        highlight: true,
      });
    }

    if (tourScores.length > 0) {
      const tournamentTitle = tourScores[0].tournament.toUpperCase();
      const scoresSummary = tourScores.map((s) => s.summary).join("   •   ");
      items.push({
        tag: `TAR HEELS ON TOUR · ${tournamentTitle}`,
        text: scoresSummary,
        highlight: true,
      });
    }

    recentDethrones.forEach((d) => {
      items.push({
        tag: "THRONE ALERT · DETHRONED",
        text: `${d.text} (${d.ago})`,
        highlight: true,
      });
    });

    if (toughRows.length > 0) {
      const tSummary = toughRows
        .slice(0, 5)
        .map((r, idx) => `${idx + 1}. ${formatQualifyingLastName(r.playerName)} (${r.totalPoints} pts)`)
        .join("   •   ");
      items.push({
        tag: "TAR HEEL TOUGH BOARD",
        text: tSummary,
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
          : `${shortName(e.player_name)} ${e.kind === "crown" ? "captured" : "earned"} ${e.label}`;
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
        tag: "POWER RANKINGS TOP 5",
        text: pSummary,
      });
    }

    if (drill345Rows.length > 0) {
      const dSummary = drill345Rows
        .map((r) => {
          const stat = r.isPerfect
            ? `100% (${r.makes} makes)`
            : `${r.pct.toFixed(0)}% (${r.makes}/${r.opps})`;
          const move =
            r.rankChange > 0
              ? ` ▲${r.rankChange}`
              : r.rankChange < 0
              ? ` ▼${Math.abs(r.rankChange)}`
              : "";
          return `${r.rank}. ${formatQualifyingLastName(r.player)} ${stat}${move}`;
        })
        .join("   •   ");
      items.push({
        tag: "3,4,5 TRACKER",
        text: dSummary,
        highlight: true,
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
        text: `${shortName(a.player_name)} — ${a.drill_name}: ${formatScore(a.score, a)}${badge}`,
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
        text: "Too Tough For Them, Just Right For Us • Log drills on your phone to appear here in real time",
      });
    } else {
      items.unshift({
        tag: "CAROLINA GOLF",
        text: "TOO TOUGH FOR THEM, JUST RIGHT FOR US",
      });
    }

    return items;
  }, [
    celebration,
    tourScores,
    recentDethrones,
    toughRows,
    qualifying.title,
    qualifyingRows,
    powerRows,
    drill345Rows,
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
    <div className="fixed inset-0 flex items-center justify-center overflow-hidden bg-[#0B192E]">
      <div
        className={cn(
          "relative flex shrink-0 flex-col overflow-hidden bg-[#0B192E] text-white select-none",
          theme.fontClass,
        )}
        style={{
          width: 1440,
          height: 810,
          zoom: tvScale,
          ...(isSpecialTheme
            ? {
                backgroundColor: `${theme.primaryColor}22`,
                boxShadow: `inset 0 0 90px ${theme.primaryColor}66`,
              }
            : {}),
        }}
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
        {isSpecialTheme && theme.backgroundImages && theme.backgroundImages.length > 0 && (
          <div className="pointer-events-none fixed inset-0 z-[1] overflow-hidden">
            {theme.backgroundImages.length === 1 ? (
              <img
                src={theme.backgroundImages[0]}
                alt=""
                className="h-full w-full object-contain opacity-55"
              />
            ) : (
              <div className="grid h-full w-full grid-cols-2">
                <img
                  src={theme.backgroundImages[0]}
                  alt=""
                  className="h-full w-full object-cover opacity-55"
                />
                <img
                  src={theme.backgroundImages[1]}
                  alt=""
                  className="h-full w-full object-cover opacity-55"
                />
              </div>
            )}
            <div
              className="absolute inset-0"
              style={{ backgroundColor: `${theme.primaryColor}4D` }}
            />
          </div>
        )}

        {showSplash && celebration.splashTitle && (
          <div
            className="fixed inset-0 z-50 flex flex-col items-center justify-center p-8 text-center"
            style={{
              backgroundColor: theme.primaryColor,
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
              {celebration.splashSubtitle && (
                <p className="mb-3 text-lg font-bold uppercase tracking-[0.25em] opacity-90">
                  {celebration.splashSubtitle}
                </p>
              )}
              <h1 className="text-5xl font-extrabold tracking-tight sm:text-6xl">
                {celebration.splashTitle}
              </h1>
            </div>
          </div>
        )}
        <header
          className={cn(
            "relative z-10 flex shrink-0 items-center justify-between border-b-2 px-6 py-3 transition-colors duration-700",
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
              <Trophy className="size-5 -rotate-45 text-navy" strokeWidth={2.5} />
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
                  ? `${celebration.activeMajor.venue} · Too Tough For Them, Just Right For Us`
                  : "Too Tough For Them, Just Right For Us"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl bg-white/10 p-1">
            {(
              [
                ["qualifying-power", "Qualifying & Power"],
                ["tough-crowns", "Tough Board & Crowns"],
                ["season-activity", "Season & Feed"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => jumpToGolfSlide(id)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-extrabold uppercase transition-colors",
                  activeSlide === id
                    ? !isSpecialTheme
                      ? "bg-carolina text-navy"
                      : ""
                    : "text-white/75 hover:text-white",
                )}
                style={
                  activeSlide === id && isSpecialTheme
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
                {label}
              </button>
            ))}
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

        <main className="relative z-10 min-h-0 flex-1 overflow-hidden p-4">
          {activeSlide === "qualifying-power" ? (
            <div className="grid h-full grid-cols-2 gap-4">
              <section
                className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#13294B]/75 backdrop-blur-xs shadow-xl"
                style={
                  isSpecialTheme
                    ? { borderColor: `${theme.secondaryColor}55` }
                    : undefined
                }
              >
                <div className="flex shrink-0 items-center justify-between border-b border-white/15 bg-white/5 px-5 py-3">
                  <div>
                    <p
                      className={cn(
                        "text-[11px] font-extrabold tracking-wider uppercase",
                        !isSpecialTheme && "text-carolina",
                      )}
                      style={
                        isSpecialTheme
                          ? {
                              color:
                                theme.secondaryColor === "#13294B"
                                  ? theme.accentColor
                                  : theme.secondaryColor,
                            }
                          : undefined
                      }
                    >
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
                className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#13294B]/75 backdrop-blur-xs shadow-xl"
                style={
                  isSpecialTheme
                    ? { borderColor: `${theme.secondaryColor}55` }
                    : undefined
                }
              >
                <div className="flex shrink-0 items-center justify-between border-b border-white/15 bg-white/5 px-5 py-3">
                  <div>
                    <p
                      className={cn(
                        "text-[11px] font-extrabold tracking-wider uppercase",
                        !isSpecialTheme && "text-carolina",
                      )}
                      style={
                        isSpecialTheme
                          ? {
                              color:
                                theme.secondaryColor === "#13294B"
                                  ? theme.accentColor
                                  : theme.secondaryColor,
                            }
                          : undefined
                      }
                    >
                      Program Standings
                    </p>
                    <h2 className="text-lg font-black text-white">Power Rankings</h2>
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
                          {slackerNames.has(row.player.trim().toLowerCase()) && (
                            <span className="ml-1.5" title="Slacker">🐌</span>
                          )}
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
          ) : activeSlide === "tough-crowns" ? (
            <div className="grid h-full grid-cols-2 gap-4">
              <section
                className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#13294B]/75 backdrop-blur-xs shadow-xl"
                style={
                  isSpecialTheme
                    ? { borderColor: `${theme.secondaryColor}55` }
                    : undefined
                }
              >
                <div className="flex shrink-0 items-center justify-between border-b border-white/15 bg-white/5 px-5 py-3">
                  <div>
                    <p
                      className={cn(
                        "text-[11px] font-extrabold tracking-wider uppercase",
                        !isSpecialTheme && "text-carolina",
                      )}
                      style={
                        isSpecialTheme
                          ? {
                              color:
                                theme.secondaryColor === "#13294B"
                                  ? theme.accentColor
                                  : theme.secondaryColor,
                            }
                          : undefined
                      }
                    >
                      Too Tough For Them, Just Right For Us
                    </p>
                    <h2 className="text-lg font-black text-white">Tar Heel Tough Board</h2>
                  </div>
                  <span className="rounded-full bg-[#F2B705]/20 px-3 py-1 text-xs font-extrabold text-[#F2B705]">
                    Lowest Rank Wins
                  </span>
                </div>

                <div className="min-h-0 flex-1 divide-y divide-white/10 overflow-hidden">
                  {toughRows.length === 0 ? (
                    <div className="flex h-full items-center justify-center p-6 text-center text-sm text-white/60">
                      No Tough Board stats synced yet for 2026–27.
                    </div>
                  ) : (
                    toughRows.slice(0, 10).map((row, idx) => (
                      <div
                        key={row.playerId}
                        className={cn(
                          "flex items-center justify-between px-5 py-2",
                          idx === 0 && "border-l-4 border-l-[#F2B705] bg-[#F2B705]/10",
                          idx > 0 && idx < 3 && "border-l-4 border-l-carolina bg-carolina/10",
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={cn(
                              "tnum flex size-7 items-center justify-center rounded-full text-xs font-black",
                              idx === 0
                                ? "bg-[#F2B705] text-navy"
                                : idx < 3
                                ? "bg-white text-navy"
                                : "bg-white/15 text-white",
                            )}
                          >
                            {idx + 1}
                          </span>
                          <span className="text-base font-extrabold text-white">
                            {formatQualifyingLastName(row.playerName)}
                            {slackerNames.has(row.playerName.trim().toLowerCase()) && (
                              <span className="ml-1.5" title="Slacker">🐌</span>
                            )}
                          </span>
                        </div>
                        <span className="tnum text-base font-black text-carolina">
                          {row.totalPoints} <span className="text-xs font-semibold text-white/60">pts</span>
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section
                className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#13294B]/75 backdrop-blur-xs shadow-xl"
                style={
                  isSpecialTheme
                    ? { borderColor: `${theme.secondaryColor}55` }
                    : undefined
                }
              >
                <div className="flex shrink-0 items-center justify-between border-b border-white/15 bg-white/5 px-5 py-3">
                  <div>
                    <p
                      className={cn(
                        "text-[11px] font-extrabold tracking-wider uppercase",
                        !isSpecialTheme && "text-carolina",
                      )}
                      style={
                        isSpecialTheme
                          ? {
                              color:
                                theme.secondaryColor === "#13294B"
                                  ? theme.accentColor
                                  : theme.secondaryColor,
                            }
                          : undefined
                      }
                    >
                      Live Program Honors
                    </p>
                    <h2 className="text-lg font-black text-white">Crown Holders &amp; Throne Watch</h2>
                  </div>
                  <span className="rounded-full bg-amber-400/20 px-3 py-1 text-xs font-extrabold text-amber-300">
                    Transferable Crowns
                  </span>
                </div>
                <div className="min-h-0 flex-1 flex flex-col justify-between overflow-hidden">
                  <div className="divide-y divide-white/10">
                    {crownHolders.map((c) => {
                      const Icon = c.icon;
                      return (
                        <div
                          key={c.key}
                          className="flex items-center justify-between px-5 py-2"
                        >
                          <div className="flex items-center gap-3">
                            <span className="flex size-7 items-center justify-center rounded-full bg-[#F2B705] text-navy">
                              <Icon className="size-4" strokeWidth={2.5} />
                            </span>
                            <div>
                              <p className="text-sm font-extrabold text-white">{c.title}</p>
                              <p className="text-[11px] font-semibold text-white/60">{c.subtitle}</p>
                            </div>
                          </div>
                          {c.holderName ? (
                            <div className="text-right">
                              <p className="text-sm font-black text-carolina">
                                {shortName(c.holderName)}
                              </p>
                              <p className="tnum text-[10px] font-bold text-white/60">
                                {c.key === "program_one"
                                  ? `${c.count} pts`
                                  : c.key === "twenty_one_champ"
                                  ? `${c.count} W`
                                  : `${c.count} #1s`}
                              </p>
                            </div>
                          ) : (
                            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-white/50">
                              Open Throne
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-1 flex-col justify-start border-t-2 border-carolina bg-[#081222]/85 px-5 pt-4 pb-3">
                    <div className="mb-2.5 flex items-center justify-between px-4">
                      <span className="flex items-center gap-2 text-xs font-black tracking-wider text-carolina uppercase">
                        <Crown className="size-4 text-[#F2B705]" /> Throne Watch · Closest #2 Challengers
                      </span>
                      <span className="rounded bg-white/10 px-2.5 py-0.5 text-[11px] font-extrabold text-white/75 uppercase">
                        Next In Line
                      </span>
                    </div>

                    {throneWatch.length === 0 ? (
                      <p className="px-4 py-2 text-sm text-white/60">
                        Log scores or 21 matches to put pressure on the #1 spots.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {throneWatch.map((t) => (
                          <div
                            key={t.crown}
                            className="flex items-center justify-between rounded-xl border border-white/15 bg-[#13294B]/95 px-4 py-3 shadow-sm"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="shrink-0 rounded-md bg-[#F2B705]/25 px-2 py-1 text-xs font-black text-[#F2B705] uppercase">
                                {t.crown}
                              </span>
                              <span className="truncate text-base font-black text-white">
                                #2 {t.challenger}
                              </span>
                              <span className="truncate text-xs font-semibold text-white/60">
                                chasing {t.leader}
                              </span>
                            </div>
                            <span className="tnum shrink-0 rounded-full bg-carolina px-3.5 py-1 text-sm font-black text-navy shadow-sm">
                              {t.gap}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            </div>
          ) : (
            <div className="grid h-full grid-cols-2 gap-4">
              <section
                className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#13294B]/75 backdrop-blur-xs shadow-xl"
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

              <div className="flex min-h-0 flex-col gap-4 overflow-hidden">
                {/* Top Right: 3,4,5 Tracker */}
                <section
                  className="flex shrink-0 flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#13294B]/75 backdrop-blur-xs shadow-xl"
                  style={
                    isSpecialTheme
                      ? { borderColor: `${theme.secondaryColor}55` }
                      : undefined
                  }
                >
                                  <div className="flex shrink-0 items-center justify-between border-b border-white/15 bg-white/5 px-3.5 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <Crosshair className="size-5 shrink-0 text-carolina" />
                    <h2 className="text-base font-black text-white">3,4,5 Tracker</h2>
                  </div>
                  <span className="rounded-full bg-carolina/20 px-2.5 py-0.5 text-[11px] font-extrabold text-carolina">
                    100% by Makes · Others by %
                  </span>
                </div>
                  <div className="grid grid-cols-2 divide-x divide-white/10">
                    {[drill345Rows.slice(0, 5), drill345Rows.slice(5, 10)].map((colRows, colIdx) => (
                      <div key={colIdx} className="divide-y divide-white/10">
                        {colRows.map((r) => (
                          <div
                            key={r.player}
                            className={cn(
                              "flex items-center justify-between gap-2 px-3.5 py-1.5",
                              r.isPerfect && "bg-emerald-500/10",
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span
                                className={cn(
                                  "tnum flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-black",
                                  r.rank === 1
                                    ? "bg-carolina text-navy"
                                    : r.isPerfect
                                    ? "bg-emerald-400 text-navy"
                                    : "bg-white/15 text-white",
                                )}
                              >
                                {r.rank}
                              </span>
                              <span className="truncate text-xs font-extrabold text-white">
                                {formatQualifyingLastName(r.player)}
                              </span>
                              {r.rankChange > 0 && (
                                <span className="inline-flex shrink-0 items-center text-[10px] font-extrabold text-emerald-300">
                                  <ArrowUp className="size-2.5" />
                                  {r.rankChange}
                                </span>
                              )}
                              {r.rankChange < 0 && (
                                <span className="inline-flex shrink-0 items-center text-[10px] font-extrabold text-rose-300">
                                  <ArrowDown className="size-2.5" />
                                  {Math.abs(r.rankChange)}
                                </span>
                              )}
                            </div>
                            <span
                              className={cn(
                                "tnum shrink-0 text-xs font-black",
                                r.isPerfect ? "text-emerald-300" : "text-carolina",
                              )}
                            >
                              {r.isPerfect
                                ? `100% (${r.makes})`
                                : `${r.pct.toFixed(0)}% (${r.makes}/${r.opps})`}
                            </span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </section>

                {/* Bottom Right: Latest Team Activity */}
                <section
                  className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#13294B]/75 backdrop-blur-xs shadow-xl"
                  style={
                    isSpecialTheme
                      ? { borderColor: `${theme.secondaryColor}55` }
                      : undefined
                  }
                >
                  <div className="flex shrink-0 items-center justify-between border-b border-white/15 bg-white/5 px-5 py-2.5">
                    <div className="flex items-center gap-2">
                      <Flame className="size-4 text-amber-400" />
                      <h2 className="text-base font-black text-white">Latest Team Activity</h2>
                    </div>
                    <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-300">
                      Auto-Updating
                    </span>
                  </div>
                  <div className="min-h-0 flex-1 divide-y divide-white/10 overflow-hidden">
                    {feedItems.slice(0, 5).map((a) => (
                      <div key={a.id} className="flex items-center justify-between px-5 py-2">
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
                            {a.drill_name} · {timeAgo(a.created_at)}
                          </p>
                        </div>
                        <span className="tnum shrink-0 text-sm font-black text-carolina">
                          {formatScore(a.score, a)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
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
            <span className="relative flex size-2.5 shrink-0">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
            </span>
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
                        : isSpecialTheme
                        ? "bg-[#081222]/85 text-white"
                        : "bg-white/15 text-carolina",
                    )}
                  >
                    {item.tag}
                  </span>
                  <span className="text-sm font-bold tracking-wide text-white">
                    {item.text}
                  </span>
                  <span className="pl-3 text-white/40">◆</span>
                </div>
              ))}
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
