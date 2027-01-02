import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Crown, Minus, Swords } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatScore, prettyDate, shortDate, teamShort, teamSlug, useDevicePlayer } from "@/lib/golf";
import { TEAMS, type LeaderRow, type Team } from "@/lib/types";
import { PageHeading } from "@/components/golf/AppShell";
import { AchievementIcons, Avatar, DirectionBadge, TeamBadge } from "@/components/golf/Badges";
import { StreakBadge } from "@/components/StreakBadge";
import { useDrills } from "./Drills";
import { SeasonPicker } from "@/components/golf/SeasonPicker";
import { DateRangeFilter, bounds, useDateRange, useToday } from "@/components/golf/StatsViews";
import { ChallengeBoard } from "@/components/golf/ChallengeBoard";
import { H2HBoard } from "@/components/golf/HeadToHead";
import { WeeklyLeader } from "@/components/golf/WeeklyLeader";
import { TarHeelToughBoard } from "@/components/golf/TarHeelToughBoard";
import { computeHeadToHead, computePowerRankings, usePowerRounds } from "@/lib/powerRankings";
import { computeQualifyingStandings, formatQualifyingLastName, useQualifyingState } from "@/lib/qualifying";
import { computeDrill345Standings, useDrill345State } from "@/lib/drill345";

type Mode = "qualifying" | "power" | "tough" | "drill" | "season" | "challenges" | "h2h" | "drill345";
const MODES: { id: Mode; label: string }[] = [
  { id: "season", label: "Season Points" },
  { id: "tough", label: "Tough Board" },
  { id: "power", label: "Power Rankings" },
  { id: "qualifying", label: "Qualifying" },
  { id: "challenges", label: "Challenges" },
  { id: "h2h", label: "21 H2H" },
  { id: "drill345", label: "3,4,5 Tracker" },
  { id: "drill", label: "Individual Drill" },
];

export default function Leaderboards() {
  const { data: drills = [] } = useDrills();
  const me = useDevicePlayer();
  const [team, setTeam] = useState<Team | "all">(me?.team ?? "all");
  const [mode, setMode] = useState<Mode>("season");

  const pillBarRef = useRef<HTMLDivElement>(null);
  const [showStartupLeftHint, setShowStartupLeftHint] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const updateScrollHint = () => {
    const el = pillBarRef.current;
    if (!el) return;
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  };

  useEffect(() => {
    updateScrollHint();
    window.addEventListener("resize", updateScrollHint);

    const el = pillBarRef.current;
    const t1 = setTimeout(() => {
      if (el && el.scrollWidth > el.clientWidth) {
        setShowStartupLeftHint(true);
        el.scrollBy({ left: 42, behavior: "smooth" });
      }
    }, 350);
    const t2 = setTimeout(() => {
      if (el) {
        el.scrollTo({ left: 0, behavior: "smooth" });
      }
    }, 850);
    const t3 = setTimeout(() => {
      setShowStartupLeftHint(false);
    }, 1250);

    return () => {
      window.removeEventListener("resize", updateScrollHint);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  const [drillId, setDrillId] = useState("");
  const [season, setSeason] = useState("current");
  const [period, setPeriod] = useState<"season" | "dates">("season");
  const [range, setRange] = useDateRange();
  const [from, to] = bounds(range, useToday());
  const drill = drills.find((d) => d.id === drillId) ?? drills[0];

  const params = new URLSearchParams({ mode, team, season: period === "dates" ? "all" : season });
  if (period === "dates") {
    if (from) params.set("start", from);
    if (to) params.set("end", to);
  }
  if (mode === "drill" && drill) params.set("drill_id", drill.id);

  const lb = useQuery({
    queryKey: ["leaderboard", params.toString()],
    queryFn: () => apiGet<LeaderRow[]>(`/leaderboard?${params.toString()}`),
    enabled:
      mode !== "qualifying" &&
      mode !== "power" &&
      mode !== "tough" &&
      mode !== "challenges" &&
      mode !== "h2h" &&
      mode !== "drill345" &&
      (mode !== "drill" || !!drill),
  });
  const rows = lb.isError ? [] : lb.data ?? [];

  const fmt = (v: number) =>
    mode === "drill" && drill
      ? drill.scoring_type === "pass_fail"
        ? `${v} pass${v === 1 ? "" : "es"}`
        : formatScore(v, drill)
      : `${v} pts`;
  return (
    <div>
      <PageHeading title="Leaderboards" sub="Men's power rankings & drill standings" />

      <div className="mb-3 space-y-2 rounded-2xl border bg-white p-2.5" data-testid="leaderboard-filters">
        <div className="relative">
          {showStartupLeftHint && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center bg-gradient-to-r from-white via-white/95 to-transparent pr-4 pl-0.5 transition-opacity duration-300 dark:from-[#13294B] dark:via-[#13294B]/95"
            >
              <span className="flex size-7 items-center justify-center rounded-full bg-navy text-white shadow-sm dark:bg-carolina">
                <ChevronLeft className="size-4 stroke-[2.5]" />
              </span>
            </div>
          )}

          <div
            ref={pillBarRef}
            onScroll={updateScrollHint}
            className={cn(
              "flex items-center gap-1.5 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
              showStartupLeftHint && "pl-8",
              canScrollRight && "pr-9",
            )}
          >
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                data-testid={`lb-mode-${m.id}`}
                onClick={(e) => {
                  setMode(m.id);
                  if (m.id === "drill") setSeason("all");
                  else if (m.id === "season") setSeason("current");
                  e.currentTarget.scrollIntoView({
                    behavior: "smooth",
                    inline: "center",
                    block: "nearest",
                  });
                }}
                className={cn(
                  "h-9 shrink-0 rounded-full border px-3 text-xs font-bold whitespace-nowrap transition-colors duration-150",
                  mode === m.id
                    ? "border-carolina bg-carolina text-white shadow-xs"
                    : "border-slate-200 bg-slate-50/70 text-navy hover:bg-ice dark:border-[#2B5282] dark:bg-[#0E213D] dark:text-[#F4F7FA]",
                )}
              >
                {m.label}
              </button>
            ))}
          </div>

          {canScrollRight && (
            <button
              type="button"
              aria-label="Scroll more leaderboards"
              onClick={() => pillBarRef.current?.scrollBy({ left: 170, behavior: "smooth" })}
              className="absolute inset-y-0 right-0 z-10 flex items-center bg-gradient-to-l from-white via-white/95 to-transparent pl-5 pr-0.5 dark:from-[#13294B] dark:via-[#13294B]/95"
            >
              <span className="flex size-7 items-center justify-center rounded-full bg-navy text-white shadow-sm dark:bg-carolina">
                <ChevronRight className="size-4 stroke-[2.5]" />
              </span>
            </button>
          )}
        </div>

        {mode !== "power" && mode !== "qualifying" && mode !== "tough" && mode !== "drill345" && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="grid flex-1 min-w-[200px] grid-cols-4 gap-0.5 rounded-lg bg-ice-2 p-0.5">
              {(["all", ...TEAMS] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  data-testid={`lb-team-${t === "all" ? "all" : teamSlug(t)}`}
                  onClick={() => setTeam(t)}
                  className={cn(
                    "h-8 rounded-md text-[11px] font-bold transition-colors duration-150",
                    team === t ? "bg-navy text-white" : "text-navy hover:bg-white",
                  )}
                >
                  {t === "all" ? "All" : teamShort(t)}
                </button>
              ))}
            </div>

            {mode !== "challenges" && (
              <div className="flex items-center gap-1.5 w-full sm:w-auto" data-testid="lb-period">
                <button
                  type="button"
                  onClick={() => setPeriod((p) => (p === "season" ? "dates" : "season"))}
                  className="h-8 shrink-0 rounded-lg border border-slate-200 bg-ice px-2.5 text-[11px] font-extrabold text-navy hover:bg-ice-2"
                  title="Switch between Season and Date Range"
                >
                  {period === "season" ? "Season ▾" : "Dates ▾"}
                </button>

                {period === "season" ? (
                  <SeasonPicker
                    value={season}
                    onChange={setSeason}
                    testId="lb-season-select"
                    className="h-8 flex-1 text-xs sm:w-40"
                  />
                ) : (
                  <DateRangeFilter value={range} onChange={setRange} id="lb" />
                )}
              </div>
            )}
          </div>
        )}

        {mode === "drill" && drill && (
          <div className="flex items-center gap-2">
            <Select value={drill.id} onValueChange={(v: string) => setDrillId(v)}>
              <SelectTrigger data-testid="lb-drill-select" className="h-9 flex-1 bg-white text-xs font-semibold sm:w-80">
                <SelectValue>{(v) => drills.find((d) => d.id === v)?.name ?? ""}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {drills.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <DirectionBadge direction={drill.direction} />
          </div>
        )}
      </div>
      {mode === "tough" ? (
        <TarHeelToughBoard season="2026-27" />
      ) : mode === "qualifying" ? (
        <QualifyingView />
      ) : mode === "power" ? (
        <PowerRankingsView />
      ) : mode === "challenges" ? (
        <ChallengeBoard team={team} />
      ) : mode === "h2h" ? (
        <H2HBoard qs={params.toString()} />
      ) : mode === "drill345" ? (
        <Drill345View />
      ) : (
        <>
          {mode === "season" && <WeeklyLeader team={team} />}
          {lb.isLoading && <p className="text-slate-ink">Loading leaderboard…</p>}
          {!lb.isLoading && rows.length === 0 && (
            <p className="rounded-xl border bg-white p-4 text-sm text-slate-ink">No scores logged for this view yet.</p>
          )}

          {rows.length > 0 && (
            <>
              <div className="mb-5 grid grid-cols-3 items-end gap-2" data-testid="podium">
                {[rows[1], rows[0], rows[2]].map((r, i) => {
                  if (!r) return <div key={i} />;
                  const first = r.rank === 1;
                  return (
                    <div
                      key={r.player_id}
                      data-testid={`podium-rank-${r.rank}`}
                      className={cn(
                        "animate-pop-in flex flex-col items-center rounded-2xl border-2 p-3 text-center",
                        first ? "argyle-bg border-carolina pt-5 pb-6 text-white" : "border-carolina/50 bg-white text-navy",
                      )}
                      style={{ animationDelay: `${i * 70}ms` }}
                    >
                      {first && <Crown className="mb-1 size-6 text-carolina" />}
                      <span
                        className={cn(
                          "mb-2 flex size-8 rotate-45 items-center justify-center rounded-md text-sm font-extrabold",
                          first ? "bg-carolina text-white" : "bg-navy text-white",
                        )}
                      >
                        <span className="-rotate-45">{r.rank}</span>
                      </span>
                      <Avatar name={r.name} photo={r.photo_url} className={cn(first ? "size-12 bg-carolina" : "size-10")} />
                      <p className="mt-2 line-clamp-2 text-sm leading-tight font-extrabold">{r.name}</p>
                      <span className="mt-1 flex flex-wrap items-center justify-center gap-1">
                        <AchievementIcons playerId={r.player_id} />
                        <StreakBadge playerId={r.player_id} />
                      </span>
                      <p className={cn("tnum mt-1 text-base font-extrabold", first ? "text-carolina" : "text-[#1e5f8e]")}>
                        {fmt(r.value)}
                      </p>
                      <p className={cn("text-[11px]", first ? "text-white/70" : "text-slate-ink")}>{shortDate(r.date)}</p>
                    </div>
                  );
                })}
              </div>

              <div className="overflow-hidden rounded-2xl border bg-white" data-testid="leaderboard-list">
                {rows.map((r) => {
                  const isMe = me?.id === r.player_id;
                  return (
                    <div
                      key={r.player_id}
                      data-testid={`lb-row-${r.rank}`}
                      className={cn(
                        "flex items-center gap-3 border-b px-3 py-3 last:border-b-0",
                        isMe
                          ? "border-l-4 border-l-carolina bg-[#DFF0FA] ring-1 ring-inset ring-carolina/50 dark:bg-[#1B4578] dark:ring-carolina"
                          : r.rank <= 3 && "border-l-4 border-l-carolina bg-[#EBF4FA]/60",
                      )}
                    >
                      <span
                        className={cn(
                          "tnum flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold",
                          r.rank === 1 ? "bg-carolina text-white" : r.rank <= 3 || isMe ? "bg-navy text-white" : "bg-ice-2 text-navy",
                        )}
                      >
                        {r.rank}
                      </span>
                      <Avatar name={r.name} photo={r.photo_url} className="size-9 text-xs" />
                      <div className="min-w-0 flex-1">
                        <p className="flex min-w-0 flex-wrap items-center gap-1.5 font-bold text-navy">
                          <span className="truncate">{r.name}</span>
                          {isMe && (
                            <span className="rounded-full bg-carolina px-2 py-0.5 text-[10px] font-black text-white uppercase">
                              You
                            </span>
                          )}
                          <AchievementIcons playerId={r.player_id} />
                          <StreakBadge playerId={r.player_id} />
                        </p>
                        <div className="flex items-center gap-2">
                          <TeamBadge team={r.team} />
                          <span className="text-[11px] text-slate-ink">{prettyDate(r.date)}</span>
                        </div>
                      </div>
                      <span className="tnum text-right text-base font-extrabold text-navy">{fmt(r.value)}</span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
function formatPowerLastName(fullName: string): string {
  const trimmed = fullName.trim();
  if (trimmed === "Niall Sheils Donegan") return "Sheils Donegan";
  const parts = trimmed.split(/\s+/);
  return parts.length > 1 ? parts.slice(1).join(" ") : trimmed;
}

function PowerRankingsView() {
  const me = useDevicePlayer();
  const { rounds } = usePowerRounds();
  const [tournamentsOnly, setTournamentsOnly] = useState(false);

  const rankings = computePowerRankings(rounds, tournamentsOnly);
  const players = rankings.map((r) => r.player);
  const [p1, setP1] = useState("Carson Bertagnole");
  const [p2, setP2] = useState("Niall Sheils Donegan");

  const activeP1 = players.includes(p1) ? p1 : players[0] ?? "";
  const activeP2 = players.includes(p2) ? p2 : players[1] ?? "";
  const h2h = activeP1 && activeP2 ? computeHeadToHead(rounds, activeP1, activeP2) : null;

  return (
    <div className="space-y-5" data-testid="power-rankings-view">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-3">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-base font-extrabold text-navy">Men&apos;s Team Power Rankings</p>
            <span className="rounded-full bg-carolina/15 px-2.5 py-0.5 text-[11px] font-extrabold text-navy">
              Men&apos;s Team
            </span>
          </div>
          <p className="text-xs text-slate-ink">Tournaments 1.5x · Qualifying 1.0x · 4-week recency decay</p>
        </div>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-ice-2 p-1">
          <button
            type="button"
            onClick={() => setTournamentsOnly(false)}
            className={cn(
              "h-9 rounded-lg px-3 text-xs font-bold transition-colors",
              !tournamentsOnly ? "bg-navy text-white" : "text-navy hover:bg-white",
            )}
          >
            All Rounds
          </button>
          <button
            type="button"
            onClick={() => setTournamentsOnly(true)}
            className={cn(
              "h-9 rounded-lg px-3 text-xs font-bold transition-colors",
              tournamentsOnly ? "bg-navy text-white" : "text-navy hover:bg-white",
            )}
          >
            Tournaments Only
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border bg-white" data-testid="power-rankings-table">
        <div className="grid grid-cols-[40px_minmax(0,1fr)_64px_64px] border-b bg-ice px-3 py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-ink">
          <span>Rank</span>
          <span>Player</span>
          <span className="text-right">Rating</span>
          <span className="text-right">Prev</span>
        </div>
        {rankings.map((row) => {
          const isMe = !!me && row.player.trim().toLowerCase() === me.name.trim().toLowerCase();
          return (
            <div
              key={row.player}
              className={cn(
                "grid grid-cols-[40px_minmax(0,1fr)_64px_64px] items-center border-b px-3 py-3 last:border-b-0",
                isMe
                  ? "border-l-4 border-l-carolina bg-[#DFF0FA] ring-1 ring-inset ring-carolina/50 dark:bg-[#1B4578] dark:ring-carolina"
                  : row.rank <= 3 && "border-l-4 border-l-carolina bg-[#EBF4FA]/60",
              )}
            >
              <span
                className={cn(
                  "tnum flex size-7 items-center justify-center rounded-full text-xs font-extrabold",
                  row.rank === 1 ? "bg-carolina text-white" : row.rank <= 3 || isMe ? "bg-navy text-white" : "bg-ice-2 text-navy",
                )}
              >
                {row.rank}
              </span>
              <div className="flex min-w-0 items-center gap-1.5 pr-1">
                <span className="truncate text-sm font-bold text-navy">{formatPowerLastName(row.player)}</span>
                {isMe && (
                  <span className="shrink-0 rounded-full bg-carolina px-2 py-0.5 text-[10px] font-black text-white uppercase">
                    You
                  </span>
                )}
                {row.rankChange > 0 && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[11px] font-extrabold text-emerald-700">
                    <ArrowUp className="size-3" />
                    {row.rankChange}
                  </span>
                )}
                {row.rankChange < 0 && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-rose-100 px-1.5 py-0.5 text-[11px] font-extrabold text-rose-700">
                    <ArrowDown className="size-3" />
                    {Math.abs(row.rankChange)}
                  </span>
                )}
                {row.rankChange === 0 && row.prevRank !== null && (
                  <span className="inline-flex shrink-0 items-center text-slate-400">
                    <Minus className="size-3" />
                  </span>
                )}
              </div>

              <span className="tnum text-right text-base font-extrabold text-navy">{row.rating.toFixed(2)}</span>

              <span className="tnum text-right text-sm font-semibold text-slate-ink">
                {row.prevRating !== null ? row.prevRating.toFixed(2) : "—"}
              </span>
            </div>
          );
        })}
      </div>

      {players.length >= 2 && h2h && (
        <div className="space-y-4 rounded-2xl border bg-white p-4" data-testid="power-h2h-card">
          <div className="flex items-center gap-2">
            <Swords className="size-5 text-carolina" />
            <p className="text-base font-extrabold text-navy">Men&apos;s Head-to-Head Matchup</p>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
            <Select value={activeP1} onValueChange={(v: string) => setP1(v)}>
              <SelectTrigger className="h-11 bg-white font-bold text-navy">
                <SelectValue>{(v) => String(v)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {players.map((pl) => (
                  <SelectItem key={pl} value={pl}>
                    {pl}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <span className="text-center text-xs font-extrabold uppercase text-slate-ink">VS</span>

            <Select value={activeP2} onValueChange={(v: string) => setP2(v)}>
              <SelectTrigger className="h-11 bg-white font-bold text-navy">
                <SelectValue>{(v) => String(v)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {players.map((pl) => (
                  <SelectItem key={pl} value={pl}>
                    {pl}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="rounded-xl bg-emerald-50 p-2.5">
              <p className="tnum text-xl font-extrabold text-emerald-700">{h2h.wins}</p>
              <p className="text-[11px] font-bold text-emerald-800">Wins</p>
            </div>
            <div className="rounded-xl bg-rose-50 p-2.5">
              <p className="tnum text-xl font-extrabold text-rose-700">{h2h.losses}</p>
              <p className="text-[11px] font-bold text-rose-800">Losses</p>
            </div>
            <div className="rounded-xl bg-ice-2 p-2.5">
              <p className="tnum text-xl font-extrabold text-navy">{h2h.ties}</p>
              <p className="text-[11px] font-bold text-slate-ink">Ties</p>
            </div>
            <div className="rounded-xl bg-ice p-2.5">
              <p
                className={cn(
                  "tnum text-xl font-extrabold",
                  h2h.plusMinus > 0 ? "text-emerald-700" : h2h.plusMinus < 0 ? "text-rose-700" : "text-navy",
                )}
              >
                {h2h.plusMinus > 0 ? `+${h2h.plusMinus}` : h2h.plusMinus}
              </p>
              <p className="text-[11px] font-bold text-slate-ink">Strokes +/-</p>
            </div>
          </div>

          {h2h.details.length === 0 ? (
            <p className="text-center text-xs text-slate-ink">No shared rounds between these two players yet.</p>
          ) : (
            <div className="overflow-hidden rounded-xl border">
              <div className="grid grid-cols-[1fr_52px_52px_82px] border-b bg-ice px-3 py-2 text-[11px] font-extrabold uppercase text-slate-ink">
                <span>Round</span>
                <span className="text-center">P1</span>
                <span className="text-center">P2</span>
                <span className="text-right">Result</span>
              </div>
              {h2h.details.map((d) => (
                <div
                  key={d.roundId}
                  className="grid grid-cols-[1fr_52px_52px_82px] items-center border-b px-3 py-2 text-xs last:border-b-0"
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-bold text-navy">{d.roundName}</p>
                    <p className="text-[10px] text-slate-ink">{d.type}</p>
                  </div>
                  <span className="tnum text-center font-bold text-navy">{d.p1Score}</span>
                  <span className="tnum text-center font-bold text-navy">{d.p2Score}</span>
                  <span
                    className={cn(
                      "tnum text-right font-extrabold",
                      d.result === "Won" ? "text-emerald-700" : d.result === "Loss" ? "text-rose-700" : "text-slate-ink",
                    )}
                  >
                    {d.result} ({d.margin > 0 ? `+${d.margin}` : d.margin})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
function QualifyingView() {
  const me = useDevicePlayer();
  const { qualifying, isLoading } = useQualifyingState();
  const standings = computeQualifyingStandings(qualifying.rounds);

  return (
    <div className="space-y-4" data-testid="qualifying-leaderboard-view">
      <div className="flex items-center justify-between gap-3 rounded-2xl border bg-white px-4 py-3.5">
        <div>
          <p className="text-lg font-extrabold text-navy">{qualifying.title}</p>
          <p className="text-xs text-slate-ink">
            {qualifying.rounds.length === 0
              ? "Awaiting Round 1 scores"
              : `${qualifying.rounds.length} Round${qualifying.rounds.length === 1 ? "" : "s"} Complete · Gross Stroke Total`}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-carolina/15 px-3 py-1 text-xs font-extrabold text-navy">
          Men&apos;s Team
        </span>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-ink">Loading qualifying standings…</p>
      ) : standings.length === 0 ? (
        <div className="rounded-2xl border bg-white p-6 text-center text-sm text-slate-ink">
          No rounds entered yet for <span className="font-bold text-navy">{qualifying.title}</span>.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-white" data-testid="qualifying-table">
          {standings.map((row) => {
            const lastName = formatQualifyingLastName(row.player);
            const isMe =
              !!me &&
              (row.player.trim().toLowerCase() === me.name.trim().toLowerCase() ||
                lastName.toLowerCase() === formatQualifyingLastName(me.name).toLowerCase());
            const scoreDisplay =
              row.roundScores.length > 1
                ? `${row.roundScores.join("-")}: ${row.total}`
                : `${row.total}`;

            return (
              <div
                key={row.player}
                className={cn(
                  "flex items-center justify-between gap-3 border-b px-4 py-3.5 last:border-b-0",
                  isMe
                    ? "border-l-4 border-l-carolina bg-[#DFF0FA] ring-1 ring-inset ring-carolina/50 dark:bg-[#1B4578] dark:ring-carolina"
                    : row.rank <= 5 && "border-l-4 border-l-carolina bg-[#EBF4FA]/40",
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={cn(
                      "tnum flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold",
                      row.rank === 1
                        ? "bg-carolina text-white"
                        : row.rank <= 5 || isMe
                        ? "bg-navy text-white"
                        : "bg-ice-2 text-navy",
                    )}
                  >
                    {row.rank}
                  </span>

                  <span className="truncate text-sm font-extrabold text-navy sm:text-base">
                    {lastName}
                  </span>

                  {isMe && (
                    <span className="shrink-0 rounded-full bg-carolina px-2 py-0.5 text-[10px] font-black text-white uppercase">
                      You
                    </span>
                  )}

                  {row.rankChange > 0 && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[11px] font-extrabold text-emerald-700">
                      <ArrowUp className="size-3" />
                      {row.rankChange}
                    </span>
                  )}
                  {row.rankChange < 0 && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-rose-100 px-1.5 py-0.5 text-[11px] font-extrabold text-rose-700">
                      <ArrowDown className="size-3" />
                      {Math.abs(row.rankChange)}
                    </span>
                  )}
                  {row.rankChange === 0 && row.prevRank !== null && (
                    <span className="inline-flex shrink-0 items-center text-slate-400">
                      <Minus className="size-3" />
                    </span>
                  )}
                </div>

                <span className="tnum shrink-0 text-right text-sm font-extrabold text-navy sm:text-base">
                  {scoreDisplay}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
function Drill345View() {
  const me = useDevicePlayer();
  const { state, isLoading } = useDrill345State();
  const standings = computeDrill345Standings(state.records);

  return (
    <div className="space-y-4" data-testid="drill-345-leaderboard-view">
      <div className="flex items-center justify-between gap-3 rounded-2xl border bg-white px-4 py-3.5">
        <div>
          <p className="text-lg font-extrabold text-navy">3,4,5 Putting Drill Tracker</p>
          <p className="text-xs text-slate-ink">
            100% players ranked by total makes · Others ranked by make %
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-carolina/15 px-3 py-1 text-xs font-extrabold text-navy">
          Men&apos;s Team
        </span>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-ink">Loading 3,4,5 standings…</p>
      ) : standings.length === 0 ? (
        <div className="rounded-2xl border bg-white p-6 text-center text-sm text-slate-ink">
          No 3,4,5 drill results entered yet.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-white" data-testid="drill-345-table">
          {standings.map((row) => {
            const isMe =
              !!me && row.player.trim().toLowerCase() === me.name.trim().toLowerCase();

            return (
              <div
                key={row.player}
                className={cn(
                  "flex items-center justify-between gap-3 border-b px-4 py-3.5 last:border-b-0",
                  isMe
                    ? "border-l-4 border-l-carolina bg-[#DFF0FA] ring-1 ring-inset ring-carolina/50 dark:bg-[#1B4578] dark:ring-carolina"
                    : row.isPerfect && "border-l-4 border-l-emerald-500 bg-emerald-50/40",
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={cn(
                      "tnum flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold",
                      row.rank === 1
                        ? "bg-carolina text-white"
                        : row.isPerfect || isMe
                        ? "bg-navy text-white"
                        : "bg-ice-2 text-navy",
                    )}
                  >
                    {row.rank}
                  </span>

                  <span className="truncate text-sm font-extrabold text-navy sm:text-base">
                    {row.player}
                  </span>

                  {isMe && (
                    <span className="shrink-0 rounded-full bg-carolina px-2 py-0.5 text-[10px] font-black text-white uppercase">
                      You
                    </span>
                  )}

                  {row.rankChange > 0 && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[11px] font-extrabold text-emerald-700">
                      <ArrowUp className="size-3" />
                      {row.rankChange}
                    </span>
                  )}
                  {row.rankChange < 0 && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-rose-100 px-1.5 py-0.5 text-[11px] font-extrabold text-rose-700">
                      <ArrowDown className="size-3" />
                      {Math.abs(row.rankChange)}
                    </span>
                  )}
                  {row.rankChange === 0 && row.prevRank !== null && (
                    <span className="inline-flex shrink-0 items-center text-slate-400">
                      <Minus className="size-3" />
                    </span>
                  )}
                </div>

                <div className="shrink-0 text-right">
                  {row.isPerfect ? (
                    <span className="tnum inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-extrabold text-emerald-800 sm:text-sm">
                      100% <span className="font-bold">({row.makes} makes)</span>
                    </span>
                  ) : (
                    <span className="tnum text-sm font-extrabold text-navy sm:text-base">
                      {row.pct.toFixed(1)}%{" "}
                      <span className="text-xs font-semibold text-slate-ink">
                        ({row.makes}/{row.opps})
                      </span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
