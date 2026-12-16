import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Crown } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatScore, prettyDate, shortDate, teamShort, teamSlug, useDevicePlayer } from "@/lib/golf";
import { CATEGORIES, TEAMS, type LeaderRow, type Team } from "@/lib/types";
import { PageHeading } from "@/components/golf/AppShell";
import { AchievementIcons, Avatar, DirectionBadge, TeamBadge } from "@/components/golf/Badges";
import { StreakBadge } from "@/components/StreakBadge";
import { useDrills } from "./Drills";
import { SeasonPicker } from "@/components/golf/SeasonPicker";
import { DateRangeFilter, bounds, useDateRange, useToday } from "@/components/golf/StatsViews";
import { ChallengeBoard } from "@/components/golf/ChallengeBoard";
import { H2HBoard } from "@/components/golf/HeadToHead";
import { WeeklyLeader } from "@/components/golf/WeeklyLeader";

type Mode = "drill" | "category" | "season" | "challenges" | "h2h";
const MODES: { id: Mode; label: string }[] = [
  { id: "season", label: "Season Points" },
  { id: "drill", label: "Individual Drill" },
  { id: "category", label: "Category" },
  { id: "challenges", label: "Challenges" },
  { id: "h2h", label: "21 Head-to-Head" },
];

export default function Leaderboards() {
  const { data: drills = [] } = useDrills();
  const me = useDevicePlayer();
  // Players see their own team first; "All Players" shows everyone.
  const [team, setTeam] = useState<Team | "all">(me?.team ?? "all");
  const [mode, setMode] = useState<Mode>("season");
  const [drillId, setDrillId] = useState("");
  const [category, setCategory] = useState<string>("All");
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
  if (mode === "category") params.set("category", category);

  const lb = useQuery({
    queryKey: ["leaderboard", params.toString()],
    queryFn: () => apiGet<LeaderRow[]>(`/leaderboard?${params.toString()}`),
    enabled: mode !== "challenges" && mode !== "h2h" && (mode !== "drill" || !!drill),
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
      <PageHeading title="Leaderboards" sub="Ranked by each drill's scoring direction" />

      <div className="mb-5 space-y-3 rounded-2xl border bg-white p-3" data-testid="leaderboard-filters">
        {mode !== "challenges" && (
          <div className="space-y-2" data-testid="lb-period">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-ice-2 p-1 sm:w-96">
              {([["season", "By Season"], ["dates", "By Dates"]] as const).map(([v, l]) => (
                <button key={v} type="button" data-testid={`lb-period-${v}`} onClick={() => setPeriod(v)}
                  className={cn("h-10 rounded-lg text-sm font-bold transition-[background-color,color] duration-150", period === v ? "bg-navy text-white" : "text-navy hover:bg-white")}>
                  {l}
                </button>
              ))}
            </div>
            {period === "season"
              ? <SeasonPicker value={season} onChange={setSeason} testId="lb-season-select" className="w-full sm:w-96" />
              : <DateRangeFilter value={range} onChange={setRange} id="lb" />}
          </div>
        )}
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-ice-2 p-1">
          {(["all", ...TEAMS] as const).map((t) => (
            <button
              key={t}
              type="button"
              data-testid={`lb-team-${t === "all" ? "all" : teamSlug(t)}`}
              onClick={() => setTeam(t)}
              className={cn(
                "h-11 rounded-lg text-xs font-bold transition-colors duration-150 sm:text-sm",
                team === t ? "bg-navy text-white" : "text-navy hover:bg-white",
              )}
            >
              {t === "all" ? "All" : teamShort(t)}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-5">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              data-testid={`lb-mode-${m.id}`}
              onClick={() => setMode(m.id)}
              className={cn(
                "h-11 rounded-lg border text-xs font-bold transition-colors duration-150 sm:text-sm",
                mode === m.id ? "border-carolina bg-carolina text-white" : "bg-white text-navy hover:bg-ice",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
        {mode === "drill" && drill && (
          <div className="flex flex-wrap items-center gap-2">
            <Select value={drill.id} onValueChange={(v: string) => setDrillId(v)}>
              <SelectTrigger data-testid="lb-drill-select" className="h-12 w-full bg-white font-semibold sm:w-96">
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
        {mode === "category" && (
          <Select value={category} onValueChange={(v: string) => setCategory(v)}>
            <SelectTrigger data-testid="lb-category-select" className="h-12 w-full bg-white font-semibold sm:w-96">
              <SelectValue>{(v) => String(v)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {["All", ...CATEGORIES].map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {(mode === "category" || mode === "season") && (
          <p className="text-xs text-slate-ink" data-testid="lb-points-rule">Points: 1 per drill completed.</p>
        )}
      </div>

      {mode === "challenges" ? <ChallengeBoard team={team} /> : mode === "h2h" ? <H2HBoard qs={params.toString()} /> : <>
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
            {rows.map((r) => (
              <div
                key={r.player_id}
                data-testid={`lb-row-${r.rank}`}
                className={cn(
                  "flex items-center gap-3 border-b px-3 py-3 last:border-b-0",
                  r.rank <= 3 && "border-l-4 border-l-carolina bg-[#EBF4FA]/60",
                )}
              >
                <span
                  className={cn(
                    "tnum flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold",
                    r.rank === 1 ? "bg-carolina text-white" : r.rank <= 3 ? "bg-navy text-white" : "bg-ice-2 text-navy",
                  )}
                >
                  {r.rank}
                </span>
                <Avatar name={r.name} photo={r.photo_url} className="size-9 text-xs" />
                <div className="min-w-0 flex-1">
                                   <p className="flex min-w-0 flex-wrap items-center gap-1.5 font-bold text-navy">
                    <span className="truncate">{r.name}</span>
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
            ))}
          </div>
        </>
      )}
      </>}
    </div>
  );
}
