import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  addDays, differenceInCalendarDays, eachDayOfInterval, eachMonthOfInterval, eachWeekOfInterval, format, parseISO,
  startOfMonth, startOfWeek, subMonths, subYears,
} from "date-fns";
import { ArrowDown, ArrowUp, ArrowUpDown, CalendarDays, Trash2 } from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip,
  XAxis, YAxis,
} from "recharts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatScore, goalText, prettyDate, shortDate, vsText, type DetailedPuttLog } from "@/lib/golf";
import { CATEGORIES, type AttemptView, type Drill, type LeaderRow, type Player, type TodayOut } from "@/lib/types";
import { BeatPill, DirectionBadge, PbBadge } from "./Badges";
import { PuttingStatsTendencies } from "./PuttingStatsTendencies";

// ---------------- Date range filter ----------------
export type Preset = "week" | "month" | "6m" | "year" | "all" | "custom";
export interface DateRange { preset: Preset; from: string; to: string }
const PRESETS: { id: Preset; label: string }[] = [
  { id: "week", label: "7D" },
  { id: "month", label: "30D" },
  { id: "6m", label: "6M" },
  { id: "year", label: "1Y" },
  { id: "all", label: "All" },
  { id: "custom", label: "Custom" },
];
const ymd = (d: Date) => format(d, "yyyy-MM-dd");
const CAT_COLORS: Record<string, string> = { Putting: "#4B9CD3", "Full Swing": "#13294B", "Short Game": "#F2B705" };
const AXIS = { fontSize: 11, fill: "#4E6178" };

export const useDateRange = () => useState<DateRange>({ preset: "all", from: "", to: "" });

export function useToday() {
  const q = useQuery({ queryKey: ["today"], queryFn: () => apiGet<TodayOut>("/today") });
  return q.data?.date ?? ymd(new Date());
}

/** Inclusive [from, to] bounds; null = open-ended. "Today" is the server-anchored date. */
export function bounds(r: DateRange, today: string): [string | null, string | null] {
  const t = parseISO(today);
  switch (r.preset) {
    case "week": return [ymd(addDays(t, -6)), today];
    case "month": return [ymd(addDays(subMonths(t, 1), 1)), today];
    case "6m": return [ymd(addDays(subMonths(t, 6), 1)), today];
    case "year": return [ymd(addDays(subYears(t, 1), 1)), today];
    case "custom": return [r.from || null, r.to || null];
    default: return [null, null];
  }
}

function useFiltered(attempts: AttemptView[], r: DateRange) {
  const today = useToday();
  const [from, to] = bounds(r, today);
  const rows = useMemo(
    () => attempts.filter((a) => (!from || a.date >= from) && (!to || a.date <= to)),
    [attempts, from, to],
  );
  return { rows, from, to, today };
}

export function DateRangeFilter({ value, onChange, id }: { value: DateRange; onChange: (r: DateRange) => void; id: string }) {
  const today = useToday();
  const [from, to] = bounds(value, today);
  return (
    <div className="space-y-2 rounded-xl border bg-white px-3 py-2" data-testid={`${id}-date-filter`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-slate-ink uppercase">
          <CalendarDays className="size-3.5 text-carolina" />
          <span data-testid={`${id}-date-range-label`}>
            {from || to ? `${from ? shortDate(from) : "Start"} – ${to ? shortDate(to) : "Today"}` : "All Time"}
          </span>
        </div>
        <div className="flex items-center gap-1 overflow-x-auto">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              data-testid={`${id}-range-${p.id}`}
              onClick={() => onChange(p.id === "custom" ? { preset: "custom", from: value.from || from || "", to: value.to || to || today } : { ...value, preset: p.id })}
              className={cn(
                "h-7 rounded-md px-2.5 text-[11px] font-extrabold transition-colors duration-150",
                value.preset === p.id ? "bg-navy text-white" : "bg-ice text-navy hover:bg-ice-2",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      {value.preset === "custom" && (
        <div className="animate-rise-in grid grid-cols-2 gap-2 pt-1">
          <div className="space-y-1">
            <Label className="text-[11px] font-bold text-navy">From</Label>
            <Input type="date" data-testid={`${id}-custom-from`} value={value.from} max={value.to || undefined}
              onChange={(e) => onChange({ ...value, from: e.target.value })} className="h-9 text-xs" />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] font-bold text-navy">To</Label>
            <Input type="date" data-testid={`${id}-custom-to`} value={value.to} min={value.from || undefined}
              onChange={(e) => onChange({ ...value, to: e.target.value })} className="h-9 text-xs" />
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------- shared bits ----------------
function Tile({ label, value, testId, dark }: { label: string; value: string | number; testId: string; dark?: boolean }) {
  return (
    <div data-testid={testId} className={cn("animate-pop-in rounded-xl border p-2.5", dark ? "argyle-bg border-navy text-white" : "bg-white text-navy")}>
      <p className="tnum text-xl font-extrabold sm:text-2xl">{value}</p>
      <p className={cn("text-[10px] font-semibold sm:text-[11px]", dark ? "text-white/75" : "text-slate-ink")}>{label}</p>
    </div>
  );
}
function Card({ title, children, testId, right }: { title: string; children: React.ReactNode; testId: string; right?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border bg-white p-4" data-testid={testId}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="font-extrabold text-navy">{title}</p>
        {right}
      </div>
      {children}
    </div>
  );
}

const Empty = ({ testId }: { testId: string }) => (
  <p className="rounded-xl border bg-white p-4 text-sm text-slate-ink" data-testid={testId}>No scores in this date range — try a wider range.</p>
);

function DeleteBtn({ a, onDelete, disabled, prefix = "history" }: { a: AttemptView; onDelete: (a: AttemptView) => void; disabled: boolean; prefix?: string }) {
  return (
    <button type="button" data-testid={`${prefix}-delete-${a.id}`} aria-label="Delete this score" disabled={disabled} onClick={() => onDelete(a)}
      className="flex size-9 items-center justify-center rounded-lg text-slate-ink transition-colors duration-150 hover:bg-lose-bg hover:text-lose">
      <Trash2 className="size-4" />
    </button>
  );
}

type Sort<K extends string> = { key: K; asc: boolean };
function SortHead<K extends string>({ k, label, sort, setSort, testId }: { k: K; label: string; sort: Sort<K>; setSort: (s: Sort<K>) => void; testId: string }) {
  const Icon = sort.key !== k ? ArrowUpDown : sort.asc ? ArrowUp : ArrowDown;
  return (
    <button type="button" className="flex items-center gap-1 font-bold" data-testid={testId}
      onClick={() => setSort(sort.key === k ? { key: k, asc: !sort.asc } : { key: k, asc: false })}>
      {label} <Icon className="size-3.5" />
    </button>
  );
}

function bestOf(rows: AttemptView[]): AttemptView | null {
  let b: AttemptView | null = null;
  for (const r of rows) if (!b || (r.direction === "lower" ? r.score < b.score : r.score > b.score)) b = r;
  return b;
}
const avg = (rows: AttemptView[]) => (rows.length ? rows.reduce((s, r) => s + r.score, 0) / rows.length : 0);
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
const round1 = (n: number) => Math.round(n * 10) / 10;
// ---------------- Overview (graphs) ----------------
export function OverviewView({ attempts }: { attempts: AttemptView[] }) {
  const [range, setRange] = useDateRange();
  const { rows, from, to, today } = useFiltered(attempts, range);
    const [section, setSection] = useState<"putting" | "practice">("putting");
  const [chartTab, setChartTab] = useState<"volume" | "rate" | "mix" | "days">("volume");

  const chart = useMemo(() => {
    if (!rows.length) return { buckets: [], unit: "day" as const };
    const dates = rows.map((r) => r.date).sort();
    const start = parseISO(from ?? dates[0]);
    const end = parseISO(to ?? (dates[dates.length - 1] > today ? dates[dates.length - 1] : today));
    const span = differenceInCalendarDays(end, start);
    const unit = span <= 31 ? "day" : span <= 190 ? "week" : "month";
    const keyOf = (d: string) =>
      unit === "day" ? d : unit === "week" ? ymd(startOfWeek(parseISO(d), { weekStartsOn: 1 })) : ymd(startOfMonth(parseISO(d)));
    const keys = (unit === "day" ? eachDayOfInterval({ start, end }) : unit === "week" ? eachWeekOfInterval({ start, end }, { weekStartsOn: 1 }) : eachMonthOfInterval({ start, end })).map(ymd);
    const map = new Map(keys.map((k) => [k, { key: k, label: unit === "month" ? format(parseISO(k), "MMM yy") : shortDate(k), total: 0, beat: 0, Putting: 0, "Full Swing": 0, "Short Game": 0 }]));
    for (const r of rows) {
      const b = map.get(keyOf(r.date));
      if (!b) continue;
      b.total += 1;
      if (r.beat) b.beat += 1;
      if (r.category === "Putting" || r.category === "Full Swing" || r.category === "Short Game") b[r.category] += 1;
    }
    return { buckets: [...map.values()].map((b) => ({ ...b, rate: b.total ? pct(b.beat, b.total) : null })), unit };
  }, [rows, from, to, today]);

  const byCat = CATEGORIES.map((c) => ({ name: c, value: rows.filter((r) => r.category === c).length })).filter((c) => c.value);
  const byDay = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => ({
    day: d, count: rows.filter((r) => (parseISO(r.date).getDay() + 6) % 7 === i).length,
  }));
  const beat = rows.filter((r) => r.beat).length;
  const days = new Set(rows.map((r) => r.date)).size;
  const [rawPuttLogs, setRawPuttLogs] = useState<DetailedPuttLog[]>([]);
  const [rawTeamPuttLogs, setRawTeamPuttLogs] = useState<DetailedPuttLog[]>([]);
  const activePlayerId = rows[0]?.player_id;
  const playersQuery = useQuery({
    queryKey: ["players"],
    queryFn: () => apiGet<Player[]>("/players"),
  });

  const playerTeamMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of playersQuery.data ?? []) {
      map.set(p.id, p.team);
      map.set(p.name.trim().toLowerCase(), p.team);
    }
    return map;
  }, [playersQuery.data]);

  useEffect(() => {
    let cancelled = false;
    const mapRow = (row: Record<string, unknown>): DetailedPuttLog => {
      const uid = row.player_id ? String(row.player_id) : undefined;
      const uname = row.player_name ? String(row.player_name) : "Player";
      return {
        id: String(row.id),
        userId: uid,
        userName: uname,
        team: row.team ? String(row.team) : undefined,
        drillId: String(row.drill_id),
        drillName: String(row.drill_name),
        timestamp: String(row.created_at),
        distanceFt: Number(row.distance_ft),
        made: Boolean(row.made),
        slope: row.slope as DetailedPuttLog["slope"],
        breakDirection: row.break_direction as DetailedPuttLog["breakDirection"],
        breakAmount: row.break_amount as DetailedPuttLog["breakAmount"],
        missLocation: (row.miss_zone as DetailedPuttLog["missLocation"]) ?? undefined,
        missZone: (row.miss_zone as DetailedPuttLog["missZone"]) ?? undefined,
        leaveDistanceFt:
          row.leave_distance_ft !== null && row.leave_distance_ft !== undefined
            ? Number(row.leave_distance_ft)
            : undefined,
        readError: (row.read_error as DetailedPuttLog["readError"]) ?? undefined,
        executionErrors: Array.isArray(row.execution_errors)
          ? (row.execution_errors as DetailedPuttLog["executionErrors"])
          : [],
        strokesGained: Number(row.strokes_gained),
      };
    };

    async function loadPutts() {
      try {
        const saved = localStorage.getItem("carolina_golf_putt_logs");
        if (saved && !cancelled) {
          const parsed: DetailedPuttLog[] = JSON.parse(saved);
          setRawPuttLogs(activePlayerId ? parsed.filter((l) => !l.userId || l.userId === activePlayerId) : parsed);
          setRawTeamPuttLogs(parsed);
        }
      } catch {}

      const baseSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL || "")
        .trim()
        .replace(/\/+$/, "")
        .replace(/\/rest\/v1$/i, "");
      const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();
      if (!baseSupabaseUrl || !supabaseAnonKey) return;

      try {
        const res = await fetch(
          `${baseSupabaseUrl}/rest/v1/putt_logs?order=created_at.desc&limit=2000`,
          {
            headers: {
              apikey: supabaseAnonKey,
              Authorization: `Bearer ${supabaseAnonKey}`,
            },
          }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data)) {
          const allMapped = data.map(mapRow);
          setRawTeamPuttLogs(allMapped);
          if (activePlayerId) {
            setRawPuttLogs(allMapped.filter((l) => l.userId === activePlayerId));
          } else {
            setRawPuttLogs(allMapped);
          }
        }
      } catch {}
    }
    loadPutts();
    return () => { cancelled = true; };
  }, [activePlayerId]);

  const enrichTeam = useMemo(() => {
    return (list: DetailedPuttLog[]) =>
      list.map((log) => ({
        ...log,
        team:
          log.team ??
          (log.userId ? playerTeamMap.get(log.userId) : undefined) ??
          (log.userName ? playerTeamMap.get(log.userName.trim().toLowerCase()) : undefined),
      }));
  }, [playerTeamMap]);

  const puttLogs = useMemo(() => enrichTeam(rawPuttLogs), [enrichTeam, rawPuttLogs]);
  const teamPuttLogs = useMemo(() => enrichTeam(rawTeamPuttLogs), [enrichTeam, rawTeamPuttLogs]);
  return (
    <div className="space-y-3" data-testid="stats-overview">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-ice-2 p-1">
        <button
          type="button"
          onClick={() => setSection("putting")}
          className={cn(
            "h-9 rounded-lg text-xs font-extrabold transition-colors",
            section === "putting" ? "bg-navy text-white shadow-xs" : "text-navy hover:bg-white",
          )}
        >
          Putting SG ({puttLogs.length})
        </button>
        <button
          type="button"
          onClick={() => setSection("practice")}
          className={cn(
            "h-9 rounded-lg text-xs font-extrabold transition-colors",
            section === "practice" ? "bg-navy text-white shadow-xs" : "text-navy hover:bg-white",
          )}
        >
          Practice &amp; Trends
        </button>
      </div>

      {section === "putting" ? (
        <PuttingStatsTendencies logs={puttLogs} teamLogs={teamPuttLogs} />
      ) : (
        <>
          <DateRangeFilter value={range} onChange={setRange} id="overview" />
          <div className="grid grid-cols-4 gap-1.5">
            <Tile dark label="Logged" value={rows.length} testId="overview-tile-logged" />
            <Tile label="Days" value={days} testId="overview-tile-days" />
            <Tile label="Goal Hit" value={`${pct(beat, rows.length)}%`} testId="overview-tile-beat" />
            <Tile label="Drills" value={new Set(rows.map((r) => r.drill_id)).size} testId="overview-tile-drills" />
          </div>

          {!rows.length ? (
            <Empty testId="overview-empty" />
          ) : (
            <div className="rounded-2xl border bg-white p-3.5" data-testid="overview-charts-card">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-ice p-0.5">
                  {(
                    [
                      ["volume", "Volume"],
                      ["rate", "Hit Rate"],
                      ["mix", "Category"],
                      ["days", "Weekdays"],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setChartTab(id)}
                      className={cn(
                        "h-7 shrink-0 rounded-md px-2.5 text-[11px] font-extrabold transition-colors",
                        chartTab === id ? "bg-carolina text-white" : "text-navy hover:bg-white",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <span className="shrink-0 text-[10px] font-bold text-slate-ink uppercase">
                  {chartTab === "volume" ? `per ${chart.unit}` : chartTab === "rate" ? `${beat}/${rows.length} beat` : ""}
                </span>
              </div>

              {chartTab === "volume" && (
                <div className="h-52" data-testid="overview-volume-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chart.buckets} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                      <CartesianGrid stroke="#E8EFF5" vertical={false} />
                      <XAxis dataKey="label" tick={AXIS} minTickGap={14} />
                      <YAxis tick={AXIS} allowDecimals={false} />
                      <Tooltip cursor={{ fill: "#F4F7FA" }} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      {CATEGORIES.map((c, i) => (
                        <Bar key={c} dataKey={c} stackId="v" fill={CAT_COLORS[c]} radius={i === CATEGORIES.length - 1 ? [4, 4, 0, 0] : 0} />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
              {chartTab === "rate" && (
                <div className="h-52" data-testid="overview-beat-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chart.buckets} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
                      <CartesianGrid stroke="#E8EFF5" vertical={false} />
                      <XAxis dataKey="label" tick={AXIS} minTickGap={14} />
                      <YAxis tick={AXIS} domain={[0, 100]} unit="%" />
                      <Tooltip formatter={(v: number) => [`${v}%`, "Goal hit rate"]} />
                      <ReferenceLine y={pct(beat, rows.length)} stroke="#13294B" strokeDasharray="6 4" label={{ value: "Avg", fill: "#13294B", fontSize: 11, position: "insideTopRight" }} />
                      <Line type="monotone" dataKey="rate" connectNulls stroke="#4B9CD3" strokeWidth={3} dot={{ r: 3, fill: "#4B9CD3" }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              {chartTab === "mix" && (
                <div className="h-52" data-testid="overview-category-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={byCat} dataKey="value" nameKey="name" innerRadius={42} outerRadius={72} paddingAngle={3}>
                        {byCat.map((c) => <Cell key={c.name} fill={CAT_COLORS[c.name]} />)}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}

              {chartTab === "days" && (
                <div className="h-52" data-testid="overview-weekday-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={byDay} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                      <CartesianGrid stroke="#E8EFF5" vertical={false} />
                      <XAxis dataKey="day" tick={AXIS} />
                      <YAxis tick={AXIS} allowDecimals={false} />
                      <Tooltip cursor={{ fill: "#F4F7FA" }} formatter={(v: number) => [v, "Drills"]} />
                      <Bar dataKey="count" fill="#4B9CD3" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
// ---------------- By drill (progression graph + table) ----------------
export function DrillView({ attempts, drills, drillId, setDrillId, onDelete, deleting }: {
  attempts: AttemptView[]; drills: Drill[]; drillId: string; setDrillId: (id: string) => void;
  onDelete: (a: AttemptView) => void; deleting: boolean;
}) {
  const [range, setRange] = useDateRange();
  const logged = useMemo(() => new Set(attempts.map((a) => a.drill_id)), [attempts]);
  const options = drills.filter((d) => logged.has(d.id));
  const drill = options.find((d) => d.id === drillId) ?? options[0];
  const mine = useMemo(() => (drill ? attempts.filter((a) => a.drill_id === drill.id) : []), [attempts, drill]);
  const { rows } = useFiltered(mine, range);
  const [sort, setSort] = useState<Sort<"date" | "score">>({ key: "date", asc: false });
  const sorted = useMemo(() => [...rows].sort((a, b) => {
    const v = sort.key === "date" ? a.created_at.localeCompare(b.created_at) : a.score - b.score;
    return sort.asc ? v : -v;
  }), [rows, sort]);
  const chartData = useMemo(() => [...rows].reverse().map((a) => ({ date: shortDate(a.date), score: a.score })), [rows]);
  const [showRecordLine, setShowRecordLine] = useState(true);
  const drillLb = useQuery({
    queryKey: ["drill-record-line", drill?.id],
    queryFn: () => apiGet<LeaderRow[]>(`/leaderboard?mode=drill&team=all&season=all&drill_id=${drill!.id}`),
    enabled: !!drill && drill.scoring_type !== "pass_fail",
    staleTime: 60_000,
  });
  const teamRecord = drillLb.data?.[0];
  const recordY = showRecordLine && teamRecord ? teamRecord.value : null;

  if (!drill) return <p className="rounded-xl border bg-white p-4 text-sm text-slate-ink">No drills logged yet — head to Drills to log your first score.</p>;
  const pass = drill.scoring_type === "pass_fail";
  const best = bestOf(rows);
  const pb = mine.find((r) => r.is_pb);
  const refLine = pass ? { y: 1, label: "Pass" } : drill.goal_type === "pb" ? (pb ? { y: pb.score, label: "PB" } : null) : { y: drill.benchmark, label: "Goal" };
  const refY = refLine?.y ?? 0;
  const beat = rows.filter((r) => r.beat).length;

  return (
    <div className="space-y-3" data-testid="stats-by-drill">
      <div className="space-y-1">
        <Label className="text-xs font-bold text-navy">Drill</Label>
        <Select value={drill.id} onValueChange={(v: string) => setDrillId(v)}>
          <SelectTrigger data-testid="stats-drill-select" className="h-11 w-full bg-white text-sm font-semibold sm:w-96">
            <SelectValue>{(v) => drills.find((d) => d.id === v)?.name ?? ""}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {options.map((d) => <SelectItem key={d.id} value={d.id} data-testid={`stats-drill-option-${d.id}`}>{d.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <DateRangeFilter value={range} onChange={setRange} id="drill" />
      <div className="grid grid-cols-4 gap-1.5">
        <Tile dark label="Tries" value={rows.length} testId="drill-tile-attempts" />
        <Tile label={pass ? "Passes" : "Best"} value={pass ? rows.filter((r) => r.passed).length : best ? formatScore(best.score, best) : "—"} testId="drill-tile-best" />
        <Tile label={pass ? "Pass %" : "Avg"} value={pass ? `${pct(rows.filter((r) => r.passed).length, rows.length)}%` : rows.length ? formatScore(round1(avg(rows)), drill) : "—"} testId="drill-tile-avg" />
        <Tile label="Goal Hit" value={`${pct(beat, rows.length)}%`} testId="drill-tile-beat" />
      </div>
      {!rows.length ? <Empty testId="drill-empty" /> : (
        <>
                    <Card title="Progression" testId="progression-chart-card" right={
            <div className="flex flex-wrap items-center gap-2">
              <DirectionBadge direction={drill.direction} />
              <span className="text-xs font-bold text-slate-ink" data-testid="stats-goal-text">Goal: {goalText(drill)}</span>
              {!pass && teamRecord && (
                <button
                  type="button"
                  onClick={() => setShowRecordLine((v) => !v)}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold transition-colors",
                    showRecordLine
                      ? "border-[#F2B705] bg-[#FFF8E1] text-[#9A6B00]"
                      : "border-slate-200 bg-ice text-slate-ink hover:bg-ice-2",
                  )}
                  title="Toggle All-Time #1 Record reference line"
                >
                  {showRecordLine ? `★ #1: ${formatScore(teamRecord.value, drill)}` : "Show #1 Record"}
                </button>
              )}
              <span data-testid="trend-goal-label" className="text-xs font-bold text-navy">{drill.direction === "lower" ? "↓ Trending DOWN is the goal" : "↑ Trending UP is the goal"}</span>
            </div>
          }>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                {pass ? (
                  <BarChart data={chartData} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid stroke="#E8EFF5" vertical={false} />
                    <XAxis dataKey="date" tick={AXIS} minTickGap={16} />
                    <YAxis tick={AXIS} domain={[0, (max: number) => Math.max(max, 1)]} />
                    <Tooltip formatter={(value: number) => [formatScore(value, drill), "Score"]} />
                    {refLine && <ReferenceLine y={refLine.y} stroke="#13294B" strokeDasharray="6 4" strokeWidth={2} label={{ value: refLine.label, fill: "#13294B", fontSize: 11, position: "insideTopRight" }} />}
                    <Bar dataKey="score" fill="#4B9CD3" radius={[4, 4, 0, 0]} />
                  </BarChart>
                ) : (
                  <LineChart data={chartData} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid stroke="#E8EFF5" vertical={false} />
                    <XAxis dataKey="date" tick={AXIS} minTickGap={16} />
                    <YAxis
                      tick={AXIS}
                      domain={[
                        (min: number) => Math.floor(Math.min(min, refY, ...(recordY !== null ? [recordY] : [])) * 0.9),
                        (max: number) => Math.ceil(Math.max(max, refY, ...(recordY !== null ? [recordY] : [])) * 1.05),
                      ]}
                    />
                    <Tooltip formatter={(value: number) => [formatScore(value, drill), "Score"]} />
                    {refLine && <ReferenceLine y={refLine.y} stroke="#13294B" strokeDasharray="6 4" strokeWidth={2} label={{ value: refLine.label, fill: "#13294B", fontSize: 11, position: "insideTopRight" }} />}
                    {recordY !== null && (
                      <ReferenceLine
                        y={recordY}
                        stroke="#F2B705"
                        strokeDasharray="4 4"
                        strokeWidth={2}
                        label={{ value: `#1: ${formatScore(recordY, drill)}`, fill: "#9A6B00", fontSize: 11, position: "insideBottomRight" }}
                      />
                    )}
                    <Line type="linear" dataKey="score" stroke="#4B9CD3" strokeWidth={3} dot={{ r: 3, fill: "#4B9CD3" }} activeDot={{ r: 6 }} />
                  </LineChart>
                )}
              </ResponsiveContainer>
            </div>
          </Card>
          <div className="overflow-x-auto rounded-2xl border bg-white" data-testid="history-table">
            <Table>
              <TableHeader className="bg-ice-2">
                <TableRow>
                  <TableHead><SortHead k="date" label="Date" sort={sort} setSort={setSort} testId="history-sort-date" /></TableHead>
                  <TableHead><SortHead k="score" label="Score" sort={sort} setSort={setSort} testId="history-sort-score" /></TableHead>
                  <TableHead className="font-bold">vs. Goal</TableHead>
                  <TableHead className="font-bold">Notes</TableHead>
                  <TableHead className="w-10"><span className="sr-only">Delete</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((a) => (
                  <TableRow key={a.id} data-testid="history-row">
                    <TableCell className="tnum text-sm whitespace-nowrap">{prettyDate(a.date)}</TableCell>
                    <TableCell className="tnum font-bold whitespace-nowrap text-navy">
                      <span className="flex items-center gap-1.5">{formatScore(a.score, a)}{a.is_pb && <PbBadge />}</span>
                    </TableCell>
                    <TableCell><BeatPill beat={a.beat} text={vsText(a)} /></TableCell>
                    <TableCell className="max-w-56 truncate text-xs text-slate-ink">{a.notes || "—"}</TableCell>
                    <TableCell className="p-1"><DeleteBtn a={a} onDelete={onDelete} disabled={deleting} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}
// ---------------- Drill summary (table) ----------------
type SumKey = "tries" | "beat" | "latest";
export function SummaryView({ attempts, onOpenDrill }: { attempts: AttemptView[]; onOpenDrill: (id: string) => void }) {
  const [range, setRange] = useDateRange();
  const { rows } = useFiltered(attempts, range);
  const [sort, setSort] = useState<Sort<SumKey>>({ key: "tries", asc: false });
  const summary = useMemo(() => {
    const by = new Map<string, AttemptView[]>();
    for (const r of rows) by.set(r.drill_id, [...(by.get(r.drill_id) ?? []), r]);
    const out = [...by.values()].map((list) => {
      const first = list[0];
      const pass = first.scoring_type === "pass_fail";
      const passes = list.filter((r) => r.passed).length;
      const best = bestOf(list);
      return {
        id: first.drill_id, name: first.drill_name, category: first.category, ref: first, tries: list.length,
        best: pass ? `${passes} pass${passes === 1 ? "" : "es"}` : best ? formatScore(best.score, best) : "—",
        avg: pass ? `${pct(passes, list.length)}% pass` : formatScore(round1(avg(list)), first),
        latest: first.date, latestScore: formatScore(first.score, first),
        beat: pct(list.filter((r) => r.beat).length, list.length),
      };
    });
    const k = sort.key;
    out.sort((a, b) => {
      const v = k === "latest" ? a.latest.localeCompare(b.latest) : a[k] - b[k];
      return sort.asc ? v : -v;
    });
    return out;
  }, [rows, sort]);

  return (
    <div className="space-y-3" data-testid="stats-summary">
      <DateRangeFilter value={range} onChange={setRange} id="summary" />
      {!summary.length ? <Empty testId="summary-empty" /> : (
        <div className="overflow-x-auto rounded-2xl border bg-white" data-testid="summary-table">
          <Table>
            <TableHeader className="bg-ice-2">
              <TableRow>
                <TableHead className="font-bold">Drill</TableHead>
                <TableHead><SortHead k="tries" label="Tries" sort={sort} setSort={setSort} testId="summary-sort-tries" /></TableHead>
                <TableHead className="font-bold">Best</TableHead>
                <TableHead className="font-bold">Average</TableHead>
                <TableHead><SortHead k="latest" label="Latest" sort={sort} setSort={setSort} testId="summary-sort-latest" /></TableHead>
                <TableHead><SortHead k="beat" label="Goal Hit" sort={sort} setSort={setSort} testId="summary-sort-beat" /></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {summary.map((s) => (
                <TableRow key={s.id} data-testid={`summary-row-${s.id}`}>
                  <TableCell className="min-w-40">
                    <button type="button" data-testid={`summary-open-${s.id}`} onClick={() => onOpenDrill(s.id)}
                      className="text-left font-bold text-navy underline-offset-2 hover:text-carolina hover:underline">{s.name}</button>
                    <p className="flex items-center gap-1 text-[11px] text-slate-ink">
                      <span className="inline-block size-2 rounded-full" style={{ background: CAT_COLORS[s.category] }} /> {s.category}
                    </p>
                  </TableCell>
                  <TableCell className="tnum font-bold text-navy">{s.tries}</TableCell>
                  <TableCell className="tnum whitespace-nowrap">{s.best}</TableCell>
                  <TableCell className="tnum whitespace-nowrap">{s.avg}</TableCell>
                  <TableCell className="tnum text-xs whitespace-nowrap">{s.latestScore}<span className="block text-slate-ink">{shortDate(s.latest)}</span></TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-14 overflow-hidden rounded-full bg-ice-2">
                        <div className="h-full rounded-full bg-carolina transition-[width] duration-500" style={{ width: `${s.beat}%` }} />
                      </div>
                      <span className="tnum text-xs font-bold text-navy">{s.beat}%</span>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

// ---------------- All scores (table) ----------------
const PAGE = 40;
export function AllScoresView({ attempts, onDelete, deleting }: { attempts: AttemptView[]; onDelete: (a: AttemptView) => void; deleting: boolean }) {
  const [range, setRange] = useDateRange();
  const [cat, setCat] = useState<string>("All");
  const [shown, setShown] = useState(PAGE);
  const [sort, setSort] = useState<Sort<"date">>({ key: "date", asc: false });
  const { rows } = useFiltered(attempts, range);
  const list = useMemo(() => {
    const r = rows.filter((a) => cat === "All" || a.category === cat);
    return sort.asc ? [...r].reverse() : r;
  }, [rows, cat, sort]);

  return (
    <div className="space-y-3" data-testid="stats-all-scores">
      <DateRangeFilter value={range} onChange={(r) => { setRange(r); setShown(PAGE); }} id="scores" />
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-ice-2 p-1">
        {["All", ...CATEGORIES].map((c) => (
          <button key={c} type="button" data-testid={`scores-cat-${c.toLowerCase().replace(" ", "-")}`} onClick={() => { setCat(c); setShown(PAGE); }}
            className={cn("h-9 rounded-lg text-[11px] font-bold transition-colors duration-150 sm:text-xs", cat === c ? "bg-navy text-white" : "text-navy hover:bg-white")}>
            {c}
          </button>
        ))}
      </div>
      <p className="text-xs font-bold text-slate-ink" data-testid="scores-count">{list.length} score{list.length === 1 ? "" : "s"}</p>
      {!list.length ? <Empty testId="scores-empty" /> : (
        <div className="overflow-x-auto rounded-2xl border bg-white" data-testid="all-scores-table">
          <Table>
            <TableHeader className="bg-ice-2">
              <TableRow>
                <TableHead><SortHead k="date" label="Date" sort={sort} setSort={setSort} testId="scores-sort-date" /></TableHead>
                <TableHead className="font-bold">Drill</TableHead>
                <TableHead className="font-bold">Score</TableHead>
                <TableHead className="font-bold">vs. Goal</TableHead>
                <TableHead className="w-10"><span className="sr-only">Delete</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.slice(0, shown).map((a) => (
                <TableRow key={a.id} data-testid="scores-row">
                  <TableCell className="tnum text-sm whitespace-nowrap">{shortDate(a.date)}</TableCell>
                  <TableCell className="min-w-36">
                    <p className="text-sm font-bold text-navy">{a.drill_name}</p>
                    <p className="text-[11px] text-slate-ink">{a.category}</p>
                  </TableCell>
                  <TableCell className="tnum font-bold whitespace-nowrap text-navy">
                    <span className="flex items-center gap-1.5">{formatScore(a.score, a)}{a.is_pb && <PbBadge />}</span>
                  </TableCell>
                  <TableCell><BeatPill beat={a.beat} text={vsText(a)} /></TableCell>
                  <TableCell className="p-1"><DeleteBtn a={a} onDelete={onDelete} disabled={deleting} prefix="scores" /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {list.length > shown && (
            <button type="button" data-testid="scores-show-more" onClick={() => setShown((s) => s + PAGE)}
              className="h-12 w-full border-t text-sm font-bold text-carolina hover:bg-ice">Show {Math.min(PAGE, list.length - shown)} more</button>
          )}
        </div>
      )}
    </div>
  );
}
