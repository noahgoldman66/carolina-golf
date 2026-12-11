import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, ArrowUpDown, Flame, ListChecks, Lock, Medal, Sparkles, Trash2 } from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { errMsg, formatScore, goalText, isPinError, prettyDate, shortDate, useDevicePlayer, vsText } from "@/lib/golf";
import type { OkOut, Player, StatsOut } from "@/lib/types";
import { PageHeading } from "@/components/golf/AppShell";
import { BeatPill, DirectionBadge, PbBadge, TeamBadge } from "@/components/golf/Badges";
import { PinInput, PlayerPicker } from "@/components/golf/PlayerPicker";
import { useDrills } from "./Drills";
import SeasonRecap from "@/components/golf/SeasonRecap";

interface Creds {
  id: string;
  pin: string;
}

export default function MyStats() {
  const me = useDevicePlayer();
  const qc = useQueryClient();
  const [override, setOverride] = useState<Creds | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  // Switching the device player must drop any stats unlocked for someone else (shared phones).
  const [ownerId, setOwnerId] = useState(me?.id);
  if (ownerId !== me?.id) {
    setOwnerId(me?.id);
    setOverride(null);
    setUnlocking(false);
  }
  const creds: Creds | null = override ?? (me && !unlocking ? { id: me.id, pin: me.pin } : null);

  const stats = useQuery({
    queryKey: ["stats", creds?.id, creds?.pin],
    queryFn: () => apiPost<StatsOut>("/stats", { player_id: creds!.id, pin: creds!.pin }),
    enabled: !!creds,
    retry: false,
  });

  if (!creds || (stats.isError && isPinError(stats.error))) {
    return (
      <Unlock
        onUnlock={(c) => {
          qc.removeQueries({ queryKey: ["stats", c.id, c.pin] }); // allow retrying the same PIN (e.g. after a lockout ends)
          setOverride(c);
          setUnlocking(false);
        }}
        failed={creds && stats.isError ? errMsg(stats.error, "Incorrect PIN.") : null}
        onCancel={me && unlocking ? () => setUnlocking(false) : undefined}
      />
    );
  }

  return (
    <div>
      <PageHeading title="My Stats" sub="Personal history & progression">
        <Button
          variant="outline"
          data-testid="view-other-player-button"
          className="h-11 rounded-xl border-navy/30 bg-white font-bold text-navy"
          onClick={() => {
            setOverride(null);
            setUnlocking(true);
          }}
        >
          View Another Player
        </Button>
      </PageHeading>
      {stats.isLoading && <p className="text-slate-ink">Loading stats…</p>}
      {stats.isError && (
        <p className="rounded-xl border bg-white p-4 text-sm text-slate-ink">Stats are unavailable right now.</p>
      )}
      {stats.data && creds && <StatsBody data={stats.data} pin={creds.pin} />}
    </div>
  );
}

function Unlock({
  onUnlock,
  failed,
  onCancel,
}: {
  onUnlock: (c: Creds) => void;
  failed: string | null;
  onCancel?: () => void;
}) {
  const [picked, setPicked] = useState<Player | null>(null);
  const [pin, setPin] = useState("");
  return (
    <div>
      <PageHeading title="My Stats" sub="Select a player and enter their PIN (or the Coach PIN)" />
      <div className="argyle-corner mx-auto max-w-md space-y-4 rounded-2xl border bg-white p-5" data-testid="stats-unlock-card">
        <div className="flex items-center gap-2 text-navy">
          <Lock className="size-5 text-carolina" />
          <span className="font-extrabold">Unlock Player Stats</span>
        </div>
        {picked ? (
          <div className="flex items-center justify-between rounded-xl border-2 border-carolina bg-[#EBF4FA] p-3">
            <span className="font-bold text-navy" data-testid="stats-picked-player">{picked.name}</span>
            <button type="button" className="text-sm font-semibold text-[#1e5f8e] underline" onClick={() => setPicked(null)} data-testid="stats-change-player-button">
              Change
            </button>
          </div>
        ) : (
          <PlayerPicker value="" onChange={setPicked} />
        )}
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">Player PIN or Coach PIN</Label>
          <PinInput value={pin} onChange={setPin} testId="stats-pin-input" />
        </div>
        {failed && <p className="text-sm font-semibold text-lose" data-testid="stats-pin-error">{failed}</p>}
        <Button
          data-testid="stats-unlock-button"
          className="h-14 w-full rounded-xl bg-carolina text-lg font-extrabold text-white hover:bg-[#3a8bc2]"
          onClick={() => {
            if (!picked) return toast.error("Select a player");
            if (pin.length !== 4) return toast.error("Enter a 4-digit PIN");
            onUnlock({ id: picked.id, pin });
          }}
        >
          View Stats
        </Button>
        {onCancel && (
          <Button variant="ghost" className="h-11 w-full" onClick={onCancel} data-testid="stats-unlock-cancel">
            Back to my stats
          </Button>
        )}
      </div>
    </div>
  );
}

type SortKey = "date" | "score";

function StatsBody({ data, pin }: { data: StatsOut; pin: string }) {
  const { data: drills = [] } = useDrills();
  const qc = useQueryClient();
  const [recapOpen, setRecapOpen] = useState(false);
  const del = useMutation({
    mutationFn: (id: string) => apiPost<OkOut>(`/attempts/${id}/delete`, { player_id: data.player.id, pin }),
    onSuccess: () => {
      ["stats", "leaderboard", "feed", "drill-context", "recap"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      toast.success("Score removed");
    },
    onError: (e) => toast.error(errMsg(e, "Could not remove score")),
  });
  const logged = useMemo(() => new Set(data.attempts.map((a) => a.drill_id)), [data]);
  const options = drills.filter((d) => logged.has(d.id));
  const [drillId, setDrillId] = useState<string>("");
  const drill = options.find((d) => d.id === drillId) ?? options[0];
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: "date", asc: false });

  const rows = useMemo(() => (drill ? data.attempts.filter((a) => a.drill_id === drill.id) : []), [data, drill]);
  const chartData = useMemo(
    () => [...rows].reverse().map((a) => ({ date: shortDate(a.date), score: a.score })),
    [rows],
  );
  const sorted = useMemo(() => {
    const arr = [...rows];
    arr.sort((a, b) => {
      const v = sort.key === "date" ? a.created_at.localeCompare(b.created_at) : a.score - b.score;
      return sort.asc ? v : -v;
    });
    return arr;
  }, [rows, sort]);

  const toggleSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, asc: !s.asc } : { key, asc: false }));
  const refLine = useMemo(() => {
    if (!drill) return null;
    if (drill.scoring_type === "pass_fail") return { y: 1, label: "Pass" };
    if (drill.goal_type === "pb") {
      const pb = rows.find((r) => r.is_pb);
      return pb ? { y: pb.score, label: "PB" } : null;
    }
    return { y: drill.benchmark, label: "Goal" };
  }, [drill, rows]);
  const refY = refLine?.y ?? 0;
  const SortIcon = ({ k }: { k: SortKey }) =>
    sort.key !== k ? <ArrowUpDown className="size-3.5" /> : sort.asc ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />;

  const cards = [
    { label: "Total Drills Logged", value: data.total, icon: ListChecks, id: "total" },
    { label: "Personal Bests Set", value: data.pbs, icon: Medal, id: "pbs" },
    { label: "Practice Streak", value: `${data.streak} day${data.streak === 1 ? "" : "s"}`, icon: Flame, id: "streak" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3" data-testid="stats-player-header">
        <span className="text-xl font-extrabold text-navy">{data.player.name}</span>
        <TeamBadge team={data.player.team} />
        <button
          type="button"
          data-testid="open-season-recap-button"
          onClick={() => setRecapOpen(true)}
          className="ml-auto flex h-11 items-center gap-1.5 rounded-xl bg-navy px-4 text-sm font-extrabold text-white transition-transform duration-100 active:scale-95"
        >
          <Sparkles className="size-4 text-[#F2B705]" /> Season Recap
        </button>
      </div>
      {recapOpen && <SeasonRecap playerId={data.player.id} pin={pin} onClose={() => setRecapOpen(false)} />}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {cards.map(({ label, value, icon: Icon, id }, i) => (
          <div
            key={id}
            data-testid={`stats-card-${id}`}
            className={cn(
              "animate-pop-in rounded-xl border p-3 sm:p-4",
              i === 0 ? "argyle-bg border-navy text-white" : "bg-white text-navy",
            )}
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <Icon className={cn("mb-2 size-5", i === 0 ? "text-carolina" : "text-carolina")} />
            <p className="tnum text-2xl font-extrabold sm:text-3xl">{value}</p>
            <p className={cn("text-[11px] font-semibold sm:text-xs", i === 0 ? "text-white/75" : "text-slate-ink")}>{label}</p>
          </div>
        ))}
      </div>

      {options.length === 0 ? (
        <p className="rounded-xl border bg-white p-4 text-sm text-slate-ink">No drills logged yet — head to Drills to log your first score.</p>
      ) : (
        drill && (
          <>
            <div className="space-y-1.5">
              <Label className="font-bold text-navy">Drill</Label>
              <Select value={drill.id} onValueChange={(v: string) => setDrillId(v)}>
                <SelectTrigger data-testid="stats-drill-select" className="h-12 w-full bg-white text-base font-semibold sm:w-96">
                  <SelectValue>{(v) => drills.find((d) => d.id === v)?.name ?? ""}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {options.map((d) => (
                    <SelectItem key={d.id} value={d.id} data-testid={`stats-drill-option-${d.id}`}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="rounded-2xl border bg-white p-4" data-testid="progression-chart-card">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="font-extrabold text-navy">Progression</p>
                <div className="flex flex-wrap items-center gap-2">
                  <DirectionBadge direction={drill.direction} />
                  <span className="text-xs font-bold text-slate-ink" data-testid="stats-goal-text">Goal: {goalText(drill)}</span>
                  <span data-testid="trend-goal-label" className="text-xs font-bold text-navy">
                    {drill.direction === "lower" ? "↓ Trending DOWN is the goal" : "↑ Trending UP is the goal"}
                  </span>
                </div>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  {drill.scoring_type === "pass_fail" ? (
                    <BarChart data={chartData} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid stroke="#E8EFF5" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#4E6178" }} minTickGap={16} />
                      <YAxis tick={{ fontSize: 11, fill: "#4E6178" }} domain={[0, (max: number) => Math.max(max, 1)]} />
                      <Tooltip formatter={(value: number) => [formatScore(value, drill), "Score"]} />
                      {refLine && <ReferenceLine y={refLine.y} stroke="#13294B" strokeDasharray="6 4" strokeWidth={2} label={{ value: refLine.label, fill: "#13294B", fontSize: 11, position: "insideTopRight" }} />}
                      <Bar dataKey="score" fill="#4B9CD3" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  ) : (
                    <LineChart data={chartData} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid stroke="#E8EFF5" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#4E6178" }} minTickGap={16} />
                      <YAxis tick={{ fontSize: 11, fill: "#4E6178" }} domain={[(min: number) => Math.floor(Math.min(min, refY) * 0.9), (max: number) => Math.ceil(Math.max(max, refY) * 1.05)]} />
                      <Tooltip formatter={(value: number) => [formatScore(value, drill), "Score"]} />
                      {refLine && <ReferenceLine y={refLine.y} stroke="#13294B" strokeDasharray="6 4" strokeWidth={2} label={{ value: refLine.label, fill: "#13294B", fontSize: 11, position: "insideTopRight" }} />}
                      <Line type="linear" dataKey="score" stroke="#4B9CD3" strokeWidth={3} dot={{ r: 3, fill: "#4B9CD3" }} activeDot={{ r: 6 }} />
                    </LineChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border bg-white" data-testid="history-table">
              <Table>
                <TableHeader className="bg-ice-2">
                  <TableRow>
                    <TableHead>
                      <button type="button" className="flex items-center gap-1 font-bold" onClick={() => toggleSort("date")} data-testid="history-sort-date">
                        Date <SortIcon k="date" />
                      </button>
                    </TableHead>
                    <TableHead>
                      <button type="button" className="flex items-center gap-1 font-bold" onClick={() => toggleSort("score")} data-testid="history-sort-score">
                        Score <SortIcon k="score" />
                      </button>
                    </TableHead>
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
                        <span className="flex items-center gap-1.5">
                          {formatScore(a.score, a)}
                          {a.is_pb && <PbBadge />}
                        </span>
                      </TableCell>
                      <TableCell>
                        <BeatPill beat={a.beat} text={vsText(a)} />
                      </TableCell>
                      <TableCell className="max-w-56 truncate text-xs text-slate-ink">
                        {a.notes || "—"}
                      </TableCell>
                      <TableCell className="p-1">
                        <button
                          type="button"
                          data-testid={`history-delete-${a.id}`}
                          aria-label="Delete this score"
                          disabled={del.isPending}
                          onClick={() => {
                            if (window.confirm(`Delete ${formatScore(a.score, a)} from ${prettyDate(a.date)}? It will be removed from stats and leaderboards.`)) del.mutate(a.id);
                          }}
                          className="flex size-9 items-center justify-center rounded-lg text-slate-ink transition-colors duration-150 hover:bg-lose-bg hover:text-lose"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )
      )}
    </div>
  );
}
