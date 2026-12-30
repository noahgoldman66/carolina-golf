import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Flame, ListChecks, Lock, Medal, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { errMsg, formatScore, isPinError, prettyDate, useDevicePlayer } from "@/lib/golf";
import type { AttemptView, OkOut, Player, StatsOut } from "@/lib/types";
import { PageHeading } from "@/components/golf/AppShell";
import { TeamBadge, TrophyCase } from "@/components/golf/Badges";
import { StreakBadge } from "@/components/StreakBadge";
import { H2HCard } from "@/components/golf/HeadToHead";
import { TeammateCompare } from "@/components/golf/TeammateCompare";
import { PinInput, PlayerPicker } from "@/components/golf/PlayerPicker";
import { useDrills } from "./Drills";
import SeasonRecap from "@/components/golf/SeasonRecap";
import { SeasonPicker } from "@/components/golf/SeasonPicker";
import { AllScoresView, DrillView, OverviewView, SummaryView } from "@/components/golf/StatsViews";

interface Creds {
  id: string;
  pin: string;
}

export default function MyStats() {
  const me = useDevicePlayer();
  const qc = useQueryClient();
  const [override, setOverride] = useState<Creds | null>(null);
  const [unlocking, setUnlocking] = useState(false);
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
          qc.removeQueries({ queryKey: ["stats", c.id, c.pin] });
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
function StatsBody({ data, pin }: { data: StatsOut; pin: string }) {
  const { data: drills = [] } = useDrills();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [recapOpen, setRecapOpen] = useState(false);
  const [recapSeason, setRecapSeason] = useState("current");

  useEffect(() => {
    if (searchParams.get("recap") === "1") {
      setRecapOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("recap");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const del = useMutation({
    mutationFn: (id: string) => apiPost<OkOut>(`/attempts/${id}/delete`, { player_id: data.player.id, pin }),
    onSuccess: () => {
      ["stats", "leaderboard", "feed", "drill-context", "recap", "streak-logs"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      toast.success("Score removed");
    },
    onError: (e) => toast.error(errMsg(e, "Could not remove score")),
  });
  const [drillId, setDrillId] = useState<string>("");
  const [tab, setTab] = useState("overview");
  const onDelete = (a: AttemptView) => {
    if (window.confirm(`Delete ${formatScore(a.score, a)} from ${prettyDate(a.date)}? It will be removed from stats and leaderboards.`)) del.mutate(a.id);
  };

  const cards = [
    { label: "Drills Logged", value: data.total, icon: ListChecks, id: "total" },
    { label: "Personal Bests", value: data.pbs, icon: Medal, id: "pbs" },
    { label: "Practice Streak", value: `${data.streak}d`, icon: Flame, id: "streak" },
  ];

  return (
    <div className="space-y-3.5">
           <div className="space-y-2" data-testid="stats-player-header">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-lg font-extrabold text-navy">{data.player.name}</span>
            <TeamBadge team={data.player.team} />
          </div>
          <StreakBadge playerId={data.player.id} streak={data.streak} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <SeasonPicker value={recapSeason} onChange={setRecapSeason} testId="recap-season-select" className="h-9 w-full text-xs" />
          <button
            type="button"
            data-testid="open-season-recap-button"
            onClick={() => setRecapOpen(true)}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-navy px-3 text-xs font-extrabold text-white transition-transform duration-100 active:scale-95"
          >
            <Sparkles className="size-3.5 text-[#F2B705]" /> Season Recap
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {cards.map(({ label, value, icon: Icon, id }, i) => (
          <div
            key={id}
            data-testid={`stats-card-${id}`}
            className={cn(
              "animate-pop-in rounded-xl border p-2.5",
              i === 0 ? "argyle-bg border-navy text-white" : "bg-white text-navy",
            )}
            style={{ animationDelay: `${i * 50}ms` }}
          >
            <div className="flex items-center justify-between">
              <p className="tnum text-xl font-extrabold sm:text-2xl">{value}</p>
              <Icon className="size-4 text-carolina" />
            </div>
            <p className={cn("mt-0.5 text-[11px] font-semibold", i === 0 ? "text-white/75" : "text-slate-ink")}>{label}</p>
          </div>
        ))}
      </div>

      <TrophyCase playerId={data.player.id} />
      <H2HCard playerId={data.player.id} />
      <TeammateCompare
        myId={data.player.id}
        myName={data.player.name}
        myAttempts={data.attempts}
        drills={drills}
      />
      {recapOpen && <SeasonRecap playerId={data.player.id} pin={pin} seasonId={recapSeason} onClose={() => setRecapOpen(false)} />}

      {data.attempts.length === 0 ? (
        <p className="rounded-xl border bg-white p-4 text-sm text-slate-ink" data-testid="stats-no-scores">No drills logged yet — head to Drills to log your first score.</p>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-ice-2 p-1" data-testid="stats-view-tabs">
            {(
              [
                ["overview", "Overview"],
                ["drill", "By Drill"],
                ["summary", "Summary"],
                ["scores", "All Scores"],
              ] as const
            ).map(([v, l]) => (
              <button
                key={v}
                type="button"
                data-testid={`stats-tab-${v}`}
                onClick={() => setTab(v)}
                className={cn(
                  "h-9 rounded-lg text-xs font-extrabold transition-colors",
                  tab === v ? "bg-carolina text-white shadow-xs" : "text-navy hover:bg-white",
                )}
              >
                {l}
              </button>
            ))}
          </div>

          {tab === "overview" && <OverviewView attempts={data.attempts} />}
          {tab === "drill" && (
            <DrillView attempts={data.attempts} drills={drills} drillId={drillId} setDrillId={setDrillId} onDelete={onDelete} deleting={del.isPending} />
          )}
          {tab === "summary" && <SummaryView attempts={data.attempts} onOpenDrill={(id) => { setDrillId(id); setTab("drill"); }} />}
          {tab === "scores" && <AllScoresView attempts={data.attempts} onDelete={onDelete} deleting={del.isPending} />}
        </div>
      )}
    </div>
  );
}
