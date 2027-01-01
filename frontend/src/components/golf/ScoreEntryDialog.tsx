import { useState, useEffect, useCallback } from "react";
import { PuttLoggerModal } from "./PuttLoggerModal";
import { RandomSGPuttTracker } from "./RandomSGPuttTracker";
import { ScrambleSimTracker } from "./ScrambleSimTracker";
import { calculatePuttStrokesGained, type DetailedPuttLog } from "../../lib/golf";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Minus, Plus, Target, TrendingDown, TrendingUp, UserRound, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, apiGet, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { celebrate, errMsg, formatScore, goalText, isPinSetupError, openPinSetup, setDevicePlayer, useDevicePlayer } from "@/lib/golf";
import { ChallengePanel } from "./ChallengePanel";
import { H2HForm } from "./HeadToHead";
import { airHorn, cheer, primeAudio } from "@/lib/sound";
import type { AttemptCreate, AttemptView, Drill, DrillContext, Player } from "@/lib/types";
import { DirectionBadge, TeamBadge, Avatar } from "./Badges";
import { PinInput, PlayerPicker } from "./PlayerPicker";
import CountdownTimer from "./CountdownTimer";
import { LineTestTracker, RaceTo50Tracker, SGCorridorTracker, ThirtyForNinetyTracker, WedgeWindowsTracker } from "./ShotTrackers";
import { StarButton } from "./Favorites";
import { GhostModeBar } from "./GhostModeBar";

function Stepper({
  value, onChange, step = 1, min = 0, max, testId, suffix, decimals = false,
}: {
  value: string; onChange: (v: string) => void; step?: number; min?: number; max?: number;
  testId: string; suffix?: string; decimals?: boolean;
}) {
  const num = parseFloat(value) || 0;
  const clamp = (n: number) => {
    let v = Math.max(min, n);
    if (max !== undefined && max !== null) v = Math.min(max, v);
    return decimals ? String(Math.round(v * 10) / 10) : String(Math.round(v));
  };
  const allowNeg = min < 0;
  const pattern = decimals ? (allowNeg ? /[^\d.-]/g : /[^\d.]/g) : allowNeg ? /[^\d-]/g : /\D/g;
  const btn = "flex size-14 shrink-0 items-center justify-center rounded-xl bg-navy text-white transition-transform duration-100 active:scale-95";
  return (
    <div className="flex items-center gap-2">
      <button type="button" data-testid={`${testId}-decrement`} className={btn} onClick={() => onChange(clamp(num - step))}>
        <Minus className="size-6" strokeWidth={3} />
      </button>
      <div className="relative min-w-0 flex-1">
        <Input
          data-testid={testId}
          inputMode={decimals ? "decimal" : "numeric"}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(pattern, ""))}
          className="tnum h-14 bg-white text-center text-2xl font-extrabold text-navy"
        />
        {suffix && (
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-semibold text-slate-ink">{suffix}</span>
        )}
      </div>
      <button type="button" data-testid={`${testId}-increment`} className={btn} onClick={() => onChange(clamp(num + step))}>
        <Plus className="size-6" strokeWidth={3} />
      </button>
    </div>
  );
}

function defaultScore(d: Drill) {
  if (d.tool) return "";
  if (d.scoring_type === "par") return "0";
  if (d.goal_type === "value") return String(d.benchmark);
  return "";
}

export default function ScoreEntryDialog({ drill, onClose }: { drill: Drill | null; onClose: () => void }) {
  return (
    <Dialog open={!!drill} onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="score-entry-modal" className="max-h-[92dvh] overflow-x-hidden overflow-y-auto rounded-2xl p-0 sm:max-w-lg [&>button:last-child]:hidden">
        {drill && (drill.tool === "h2h" ? <H2HForm key={drill.id} drill={drill} onClose={onClose} /> : <ScoreForm key={drill.id} drill={drill} onClose={onClose} />)}
      </DialogContent>
    </Dialog>
  );
}
function ScoreForm({ drill, onClose }: { drill: Drill; onClose: () => void }) {
  const me = useDevicePlayer();
  const qc = useQueryClient();
  const [picked, setPicked] = useState<Player | null>(null);
  const [pin, setPin] = useState("");
  const [remember, setRemember] = useState(true);
  const [score, setScore] = useState(defaultScore(drill));
  const [mm, setMm] = useState("");
  const [ss, setSs] = useState("");
  const [passed, setPassed] = useState<boolean | null>(null);
  const [notes, setNotes] = useState("");
  const [logged, setLogged] = useState<{ attempt: AttemptView; pin: string } | null>(null);
  const isTimedDrill = Boolean(drill.timer_minutes || drill.name?.toLowerCase().includes("hurricane"));
  const [detailedLogging, setDetailedLogging] = useState<boolean>(!isTimedDrill);
  const [puttLogs, setPuttLogs] = useState<DetailedPuttLog[]>([]);
  const [pendingPutt, setPendingPutt] = useState<{
    distanceFt: number;
    made: boolean;
    slope?: "Uphill" | "Downhill" | "Flat";
    breakAmount?: "Straight" | "1%" | "2%" | "3%";
    breakDirection?: "Left-to-Right" | "Right-to-Left" | "Straight";
    fromRandomSG?: boolean;
    onScrambleSave?: (result: { made: boolean; sg: number; leaveFeet?: number }) => void;
  } | null>(null);
  const [randomSgCompletion, setRandomSgCompletion] = useState<{
    seq: number;
    distanceFt: number;
    made: boolean;
    leaveFt: number;
    slope: "Uphill" | "Downhill" | "Flat";
    breakAmount: "Straight" | "1%" | "2%" | "3%";
    breakDirection: "Left-to-Right" | "Right-to-Left" | "Straight";
  } | null>(null);

  useEffect(() => {
    if (!pendingPutt) return;
    const modalEl = document.querySelector('[data-testid="score-entry-modal"]');
    if (modalEl) {
      modalEl.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [pendingPutt]);

  useEffect(() => {
    const timed = Boolean(drill.timer_minutes || drill.name?.toLowerCase().includes("hurricane"));
    setDetailedLogging(!timed);
  }, [drill]);

  const usingSaved = !!me && !picked;
  const playerId = usingSaved ? me.id : picked?.id ?? "";
  const playerName = usingSaved ? me.name : picked?.name ?? "Player";
  const effectivePin = usingSaved ? me.pin : pin;

  const persistPuttLog = async (log: DetailedPuttLog) => {
    const enrichedLog: DetailedPuttLog = {
      ...log,
      userId: playerId || log.userId,
      userName: playerName || log.userName,
    };
    setPuttLogs((prev) => [...prev, enrichedLog]);
    try {
      const existing = JSON.parse(localStorage.getItem("carolina_golf_putt_logs") || "[]");
      localStorage.setItem("carolina_golf_putt_logs", JSON.stringify([enrichedLog, ...existing]));
    } catch {}

    const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL || "").trim();
    const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();

    if (!rawSupabaseUrl || !supabaseAnonKey) {
      toast.error("Supabase env vars missing in build — trigger a fresh Redeploy in Vercel");
      return;
    }

    if (!playerId) {
      toast.error("Select your player name before logging putts to sync to team leaderboard");
      return;
    }

    const baseSupabaseUrl = rawSupabaseUrl
      .replace(/\/+$/, "")
      .replace(/\/rest\/v1$/i, "");
    const targetUrl = `${baseSupabaseUrl}/rest/v1/putt_logs`;

    try {
      const res = await fetch(targetUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          Prefer: "return=minimal",
        },
        body: JSON.stringify({
          id: enrichedLog.id,
          player_id: playerId,
          player_name: playerName,
          drill_id: enrichedLog.drillId,
          drill_name: enrichedLog.drillName,
          created_at: enrichedLog.timestamp,
          distance_ft: enrichedLog.distanceFt,
          made: enrichedLog.made,
          slope: enrichedLog.slope,
          break_direction: enrichedLog.breakDirection,
          break_amount: enrichedLog.breakAmount,
          miss_zone: enrichedLog.missLocation ?? null,
          leave_distance_ft: enrichedLog.leaveDistanceFt ?? null,
          read_error: enrichedLog.readError ?? null,
          execution_errors: enrichedLog.executionErrors ?? [],
          strokes_gained: enrichedLog.strokesGained,
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        toast.error(`Supabase sync failed (${res.status}) at ${targetUrl}: ${errText}`);
      }
    } catch (err) {
      toast.error(`Network error syncing putt: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handlePuttRecorded = (distanceFt: number, made: boolean) => {
    if (drill.category !== "Putting") return;

    if (detailedLogging) {
      setPendingPutt({ distanceFt, made });
    } else {
      const sg = calculatePuttStrokesGained(distanceFt, made, made ? 0 : 1.5);
      persistPuttLog({
        id: crypto.randomUUID(),
        userId: playerId,
        userName: playerName,
        drillId: drill.id,
        drillName: drill.name,
        timestamp: new Date().toISOString(),
        distanceFt,
        made,
        slope: "Flat",
        breakDirection: "Straight",
        breakAmount: "Straight",
        strokesGained: sg,
      });
    }
  };

  const ctx = useQuery({
    queryKey: ["drill-context", drill.id, playerId],
    queryFn: () => apiGet<DrillContext>(`/drills/${drill.id}/context?player_id=${playerId}`),
    enabled: !!drill.tool && !!playerId,
  });
  const isSGCorridor = drill.tool === "sg_corridor" || drill.name.trim().toLowerCase() === "sg corridor challenge";
  const isRaceTo50 = drill.tool === "race_to_50" || drill.name.toLowerCase().includes("race to 50");
  const isWedgeWindows = drill.tool === "wedge_windows" || drill.name.toLowerCase().includes("wedge windows");
  const isScrambleSim = drill.tool === "scramble_sim" || drill.name.toLowerCase().includes("scramble");
  const randomSgRange = (() => {
    const key = `${drill.tool ?? ""} ${drill.name}`.toLowerCase();
    if (key.includes("random_sg_3_10") || (key.includes("random sg") && key.includes("3-10"))) return [3, 10] as const;
    if (key.includes("random_sg_7_13") || (key.includes("random sg") && key.includes("7-13"))) return [7, 13] as const;
    if (key.includes("random_sg_7_21") || (key.includes("random sg") && key.includes("7-21"))) return [7, 21] as const;
    if (key.includes("random_sg_14_20") || (key.includes("random sg") && key.includes("14-20"))) return [14, 20] as const;
    if (key.includes("random_sg_20_40") || (key.includes("random sg") && key.includes("20-40"))) return [20, 40] as const;
    if (key.includes("random_sg_30_70") || (key.includes("random sg") && key.includes("30-70"))) return [30, 70] as const;
    if (key.includes("random_sg_3_70") || (key.includes("random sg") && key.includes("3-70"))) return [3, 70] as const;
    return null;
  })();
  const [trackerShots, setTrackerShots] = useState(0);
  const trackerTarget = drill.tool === "line_test" ? 20 : drill.tool === "thirty_for_ninety" ? 30 : isSGCorridor ? 10 : isWedgeWindows ? 20 : 0;

  const onTrackerTotal = useCallback((t: number, shots: number) => {
    setTrackerShots((prev) => {
      if (shots > 0) setScore(String(t));
      else if (prev > 0) setScore("");
      return shots;
    });
  }, []);
  const submit = useMutation({
    mutationFn: (body: AttemptCreate) => apiPost<AttemptView>("/attempts", body),
    onSuccess: (res) => {
      if (!usingSaved && remember && picked) setDevicePlayer({ id: picked.id, name: picked.name, team: picked.team, pin });
      ["feed", "leaderboard", "stats", "plans", "drill-context", "badges", "challenge-board", "challenges-incoming", "notifications"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      const s = formatScore(res.score, res);
      if (res.new_badges.length) {
        const extra = res.is_record ? " · NEW #1 RECORD" : res.is_pb ? " · NEW PB" : "";
        celebrate("BADGE UNLOCKED!", `${res.new_badges.join(" · ")}${extra}`);
        if (res.is_record) { airHorn(); cheer(); }
      } else if (res.is_record) {
        celebrate("NEW #1 LEADERBOARD RECORD!", `${s} on ${res.drill_name}`);
        airHorn();
        cheer();
      } else if (res.is_pb) {
        celebrate("NEW PERSONAL BEST!", `${s} on ${res.drill_name}`);
      }
      toast.success(`Score logged: ${s}${res.beat ? " · Goal beaten!" : ""}`);
      setLogged({ attempt: res, pin: effectivePin });
    },
    onError: (e) => {
      if (isPinSetupError(e)) {
        const who = usingSaved ? me : picked;
        if (who) openPinSetup({ id: who.id, name: who.name, team: who.team, pin: effectivePin, remember: usingSaved || remember });
        if (!usingSaved) setPin("");
        toast.info("Choose your private PIN first, then save your score");
      } else if (e instanceof ApiError && (e.status === 401 || e.status === 429)) {
        toast.error(errMsg(e, "Incorrect PIN — try again"));
        if (usingSaved && e.status === 401) setDevicePlayer(null);
      } else toast.error("Could not save score");
    },
  });

  const handleSubmitWithScore = (overrideScore?: number) => {
    primeAudio();
    if (!playerId) return toast.error("Select your name first");
    if (effectivePin.length !== 4) return toast.error("Enter your 4-digit PIN");
    let value: number;
    if (overrideScore !== undefined) {
      value = overrideScore;
    } else if (drill.scoring_type === "pass_fail") {
      if (passed === null) return toast.error("Choose PASS or FAIL");
      value = passed ? 1 : 0;
    } else if (drill.scoring_type === "time") {
      const m = parseInt(mm || "0");
      const sec = parseInt(ss || "0");
      if (sec > 59) return toast.error("Seconds must be 0–59");
      value = m * 60 + sec;
      if (value <= 0) return toast.error("Enter your time (MM:SS)");
    } else {
      value = parseFloat(score);
      if (isRaceTo50 && (!value || value <= 0)) return toast.error("Reach 50 feet made first before submitting");
      if (Number.isNaN(value)) return toast.error("Enter a score");
      if (trackerTarget && trackerShots > 0 && trackerShots < trackerTarget &&
          !window.confirm(`Only ${trackerShots} of ${trackerTarget} shots logged. Submit ${value} as your final total anyway?`)) return;
    }
    submit.mutate({ player_id: playerId, pin: effectivePin, drill_id: drill.id, score: value, notes });
  };

  const handleSubmit = () => handleSubmitWithScore();

  const recordElapsed = (secs: number) => {
    setMm(String(Math.floor(secs / 60)));
    setSs(String(secs % 60).padStart(2, "0"));
    toast.success("Completion time captured");
  };

  const handleRunItBack = () => {
    setLogged(null);
    setScore(defaultScore(drill));
    setMm("");
    setSs("");
    setPassed(null);
    setNotes("");
    setTrackerShots(0);
    setPuttLogs([]);
    setRandomSgCompletion(null);
    setPendingPutt(null);
  };

  const madeCount = puttLogs.filter((l) => l.made).length;
  const sessionSG = puttLogs.reduce((sum, l) => sum + l.strokesGained, 0);

  if (logged) {
    const sgPositive = sessionSG >= 0;
    return (
      <div className="min-w-0">
        {drill.category === "Putting" && puttLogs.length > 0 && (
          <div
            className={cn(
              "mx-5 mt-4 flex items-center justify-between rounded-xl border-2 px-4 py-3 shadow-xs",
              sgPositive
                ? "border-emerald-500/40 bg-emerald-50 text-emerald-950"
                : "border-rose-500/40 bg-rose-50 text-rose-950"
            )}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-full text-white",
                  sgPositive ? "bg-emerald-600" : "bg-rose-600"
                )}
              >
                {sgPositive ? <TrendingUp className="size-5" /> : <TrendingDown className="size-5" />}
              </div>
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wide">
                  {sgPositive ? "Strokes Gained Positive" : "Strokes Gained Negative"}
                </p>
                <p className="text-xs font-medium opacity-80">
                  {madeCount}/{puttLogs.length} putts made ({Math.round((madeCount / puttLogs.length) * 100)}%)
                </p>
              </div>
            </div>
            <div
              className={cn(
                "tnum text-xl font-black",
                sgPositive ? "text-emerald-700" : "text-rose-700"
              )}
            >
              {sgPositive ? `+${sessionSG.toFixed(2)}` : sessionSG.toFixed(2)} SG
            </div>
          </div>
        )}
        <ChallengePanel attempt={logged.attempt} pin={logged.pin} onDone={onClose} />
        <div className="border-t bg-ice px-5 py-4">
          <button
            type="button"
            data-testid="run-it-back-button"
            onClick={handleRunItBack}
            className="flex h-13 w-full items-center justify-center gap-2 rounded-xl border-2 border-navy bg-navy text-base font-extrabold text-white shadow-sm transition-transform duration-100 hover:bg-[#1c3a69] active:scale-95"
          >
            🔁 Run It Back (Log Another Set)
          </button>
        </div>
      </div>
    );
  }
  const hasInteractiveTracker = Boolean(
    drill.tool || isSGCorridor || isRaceTo50 || isWedgeWindows || isScrambleSim || randomSgRange,
  );

  return (
    <div className="min-w-0">
      <div className="argyle-bg rounded-t-2xl px-4 pt-3.5 pb-3 text-white">
        <DialogHeader className="text-left">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold tracking-wider text-carolina uppercase">{drill.category}</p>
              <DialogTitle data-testid="score-modal-drill-name" className="text-lg leading-tight font-extrabold text-white">{drill.name}</DialogTitle>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <StarButton drillId={drill.id} light />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close drill"
                data-testid="score-modal-close-btn"
                className="flex h-8 items-center gap-1 rounded-lg bg-white/15 px-2.5 text-xs font-extrabold text-white transition-colors hover:bg-white/25 active:scale-95"
              >
                <X className="size-3.5" strokeWidth={2.5} />
                Close
              </button>
            </div>
          </div>
          <DialogDescription className="sr-only">Log a score for {drill.name}</DialogDescription>
        </DialogHeader>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <DirectionBadge direction={drill.direction} className="bg-white py-0.5 text-[11px] text-navy" />
          <span data-testid="score-modal-benchmark" className="tnum inline-flex items-center gap-1 rounded-full bg-carolina px-2 py-0.5 text-[11px] font-bold">
            <Target className="size-3" /> Goal: {goalText(drill)}
          </span>
        </div>
      </div>
      <div className="argyle-strip !h-3.5" />

      <div className="space-y-2.5 p-3.5">
        {drill.timer_minutes ? (
          <CountdownTimer minutes={drill.timer_minutes} onRecordElapsed={drill.tool === "record_time" ? recordElapsed : undefined} />
        ) : null}

        <div className="rounded-xl border bg-ice px-3 py-2">
          <p data-testid="score-modal-rules" className="text-xs leading-snug text-navy">{drill.instructions}</p>
        </div>

        {drill.category === "Putting" && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-white px-2.5 py-1.5 shadow-2xs">
                       {!hasInteractiveTracker ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handlePuttRecorded(10, true)}
                  className="h-8 rounded-lg bg-emerald-600 px-2.5 text-xs font-extrabold text-white transition-transform hover:bg-emerald-500 active:scale-95"
                >
                  + Made
                </button>
                <button
                  type="button"
                  onClick={() => handlePuttRecorded(10, false)}
                  className="h-8 rounded-lg bg-rose-600 px-2.5 text-xs font-extrabold text-white transition-transform hover:bg-rose-500 active:scale-95"
                >
                  + Missed
                </button>
              </div>
            ) : (
              <span className="text-xs font-bold text-slate-ink">Detailed Putt Tracking</span>
            )}

            <div className="ml-auto flex items-center gap-2">
              {!hasInteractiveTracker && puttLogs.length > 0 && (
                <span className="tnum text-xs font-bold text-navy">
                  {madeCount}/{puttLogs.length} ·{" "}
                  <span className={cn("font-extrabold", sessionSG >= 0 ? "text-emerald-700" : "text-rose-700")}>
                    {sessionSG >= 0 ? `+${sessionSG.toFixed(2)}` : sessionSG.toFixed(2)} SG
                  </span>
                </span>
              )}

              <button
                type="button"
                role="switch"
                aria-checked={detailedLogging}
                onClick={() => setDetailedLogging((prev) => !prev)}
                className={cn(
                  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border-2 px-2.5 text-xs font-extrabold transition-all active:scale-95",
                  detailedLogging
                    ? "border-carolina bg-carolina text-white shadow-2xs"
                    : "border-slate-300 bg-slate-100 text-navy hover:border-carolina dark:border-[#3A689E] dark:bg-[#0E213D] dark:text-[#F4F7FA]",
                )}
                title="Toggle detailed putt popup"
              >
                <span
                  className={cn(
                    "size-2 rounded-full",
                    detailedLogging ? "bg-white" : "bg-slate-400 dark:bg-slate-500",
                  )}
                />
                <span>Detail: {detailedLogging ? "ON" : "OFF"}</span>
              </button>
            </div>
          </div>
        )}

        <section className="space-y-1.5">
          {usingSaved ? (
            <div className="flex items-center gap-2.5 rounded-xl border-2 border-carolina bg-[#EBF4FA] px-3 py-2" data-testid="saved-player-card">
              <Avatar name={me.name} className="size-8 text-xs" />
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <p className="truncate text-sm font-bold text-navy">{me.name}</p>
                <TeamBadge team={me.team} />
              </div>
              <button type="button" data-testid="score-modal-switch-player-link" onClick={() => setDevicePlayer(null)} className="shrink-0 text-xs font-semibold text-[#1e5f8e] underline underline-offset-2">
                Switch
              </button>
            </div>
          ) : (
            <>
              {picked ? (
                <div className="flex items-center gap-2.5 rounded-xl border-2 border-carolina bg-[#EBF4FA] px-3 py-2" data-testid="picked-player-card">
                  <UserRound className="size-4 text-carolina" />
                  <span className="flex-1 text-sm font-bold text-navy">{picked.name}</span>
                  <button type="button" data-testid="change-picked-player-button" onClick={() => setPicked(null)} className="text-xs font-semibold text-[#1e5f8e] underline">
                    Change
                  </button>
                </div>
              ) : (
                <PlayerPicker value="" onChange={setPicked} />
              )}
              <div className="space-y-1">
                <Label className="text-xs font-bold text-navy">4-Digit Player PIN</Label>
                <PinInput value={pin} onChange={setPin} testId="score-modal-pin-input" />
              </div>
              <RememberToggle on={remember} onChange={setRemember} />
            </>
          )}
        </section>

        <section className="space-y-2.5">
          <GhostModeBar
            drill={drill}
            playerId={playerId}
            currentScore={score}
            mm={mm}
            ss={ss}
            trackerShots={trackerShots}
            trackerTarget={trackerTarget}
          />
          {drill.tool === "line_test" && <LineTestTracker ctx={ctx.data} onTotal={onTrackerTotal} />}
          {drill.tool === "thirty_for_ninety" && <ThirtyForNinetyTracker ctx={ctx.data} onTotal={onTrackerTotal} />}
          {isSGCorridor && <SGCorridorTracker onTotal={onTrackerTotal} />}
          {isRaceTo50 && <RaceTo50Tracker onTotal={onTrackerTotal} />}
          {isWedgeWindows && <WedgeWindowsTracker onTotal={onTrackerTotal} />}
          {isScrambleSim && (
            <ScrambleSimTracker
              onOpenPuttModal={({ distanceFeet, onSavePutt }) => {
                setPendingPutt({
                  distanceFt: distanceFeet,
                  made: true,
                  onScrambleSave: onSavePutt,
                });
              }}
              onCompleteRound={({ totalSG }) => {
                setScore(String(totalSG));
                handleSubmitWithScore(totalSG);
              }}
            />
          )}
          {randomSgRange && (
            <RandomSGPuttTracker
              minFt={randomSgRange[0]}
              maxFt={randomSgRange[1]}
              detailedLogging={detailedLogging}
              externalCompletion={randomSgCompletion}
              onRequestDetailedPutt={(prompt, made) =>
                setPendingPutt({
                  distanceFt: prompt.distanceFt,
                  made,
                  slope: prompt.slope,
                  breakAmount: prompt.breakAmount,
                  breakDirection: prompt.breakDirection,
                  fromRandomSG: true,
                })
              }
              onTotal={onTrackerTotal}
              onLogPutt={(prompt, made, leaveFt) => {
                const sg = calculatePuttStrokesGained(prompt.distanceFt, made, leaveFt ?? 0);
                persistPuttLog({
                  id: crypto.randomUUID(),
                  userId: playerId,
                  userName: playerName,
                  drillId: drill.id,
                  drillName: drill.name,
                  timestamp: new Date().toISOString(),
                  distanceFt: prompt.distanceFt,
                  made,
                  slope: prompt.slope,
                  breakDirection: prompt.breakDirection,
                  breakAmount: prompt.breakAmount,
                  leaveDistanceFt: made ? undefined : leaveFt,
                  strokesGained: sg,
                });
              }}
            />
          )}

          {drill.scoring_type === "numeric" && !hasInteractiveTracker && (
            <>
              <Label className="text-sm font-bold text-navy">
                {`Score${drill.unit ? ` (${drill.unit})` : ""}`}
                {drill.max_value ? ` — max ${drill.max_value}` : ""}
              </Label>
              <Stepper
                value={score}
                onChange={setScore}
                step={drill.step || 1}
                decimals={drill.decimal}
                min={drill.unit === "SG" ? -99 : 0}
                max={drill.max_value ?? undefined}
                suffix={drill.unit}
                testId="score-input"
              />
            </>
          )}
          {drill.scoring_type === "par" && (
            <>
              <Label className="text-sm font-bold text-navy">Score vs. Par (negative = under par, 0 = Even)</Label>
              <Stepper value={score} onChange={setScore} min={-18} max={18} testId="score-input" />
              <p className="text-center text-lg font-extrabold text-navy" data-testid="par-display">
                {formatScore(parseInt(score) || 0, drill)}
              </p>
            </>
          )}
          {drill.scoring_type === "time" && (
            <>
              <Label className="text-sm font-bold text-navy">Time to Achieve (MM:SS)</Label>
              <div className="flex items-center gap-2">
                <Input data-testid="time-mm-input" inputMode="numeric" placeholder="MM" value={mm} maxLength={3}
                  onChange={(e) => setMm(e.target.value.replace(/\D/g, ""))} className="tnum h-12 bg-white text-center text-2xl font-extrabold" />
                <span className="text-3xl font-extrabold text-navy">:</span>
                <Input data-testid="time-ss-input" inputMode="numeric" placeholder="SS" value={ss} maxLength={2}
                  onChange={(e) => setSs(e.target.value.replace(/\D/g, ""))} className="tnum h-12 bg-white text-center text-2xl font-extrabold" />
              </div>
            </>
          )}
          {drill.scoring_type === "pass_fail" && (
            <>
              <Label className="text-sm font-bold text-navy">Result</Label>
              <div className="grid grid-cols-2 gap-2">
                {[true, false].map((p) => (
                  <button
                    key={String(p)}
                    type="button"
                    data-testid={`result-${p ? "pass" : "fail"}-button`}
                    onClick={() => setPassed(p)}
                    className={cn(
                      "h-14 rounded-xl border-2 text-xl font-extrabold transition-colors duration-150",
                      passed === p ? (p ? "border-win bg-win-bg text-win" : "border-lose bg-lose-bg text-lose") : "border-hair bg-white text-navy",
                    )}
                  >
                    {p ? "PASS" : "FAIL"}
                  </button>
                ))}
              </div>
            </>
          )}
          {hasInteractiveTracker ? (
            <Input
              data-testid="score-notes-input"
              placeholder="Notes (optional) — conditions, focus…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="h-9 bg-white text-xs"
            />
          ) : (
            <Textarea
              data-testid="score-notes-input"
              placeholder="Notes (optional) — conditions, focus…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="min-h-14 bg-white"
            />
          )}
        </section>

        <Button
          data-testid="submit-score-button"
          onClick={handleSubmit}
          disabled={submit.isPending}
          className="h-12 w-full rounded-xl bg-carolina text-base font-extrabold text-white transition-transform duration-100 hover:bg-[#3a8bc2] active:scale-95"
        >
          {submit.isPending ? "Saving…" : "Submit Score"}
        </Button>

        {(drill.category === "Putting" || isScrambleSim) && pendingPutt && (
          <PuttLoggerModal
            isOpen={Boolean(pendingPutt)}
            drillId={drill.id}
            drillName={drill.name}
            distanceFt={pendingPutt.distanceFt}
            initialMade={pendingPutt.made}
            initialSlope={pendingPutt.slope}
            initialBreakAmount={pendingPutt.breakAmount}
            initialBreakDirection={pendingPutt.breakDirection}
            onSave={(log) => {
              persistPuttLog(log);
              if (pendingPutt.onScrambleSave) {
                pendingPutt.onScrambleSave({
                  made: log.made,
                  sg: log.strokesGained,
                  leaveFeet: log.leaveDistanceFt,
                });
                requestAnimationFrame(() => {
                  const modalEl = document.querySelector('[data-testid="score-entry-modal"]');
                  if (modalEl) {
                    modalEl.scrollTo({ top: modalEl.scrollHeight, behavior: "smooth" });
                  }
                });
              }
              if (pendingPutt.fromRandomSG) {
                setRandomSgCompletion((prev) => ({
                  seq: (prev?.seq ?? 0) + 1,
                  distanceFt: log.distanceFt,
                  made: log.made,
                  leaveFt: log.leaveDistanceFt ?? 0,
                  slope: log.slope,
                  breakAmount: log.breakAmount,
                  breakDirection: log.breakDirection,
                }));
              }
            }}
            onClose={() => setPendingPutt(null)}
          />
        )}
      </div>
    </div>
  );
}

export function RememberToggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} data-testid="remember-me-toggle" onClick={() => onChange(!on)}
      className="flex w-full items-center justify-between rounded-xl border bg-white p-3 text-left">
      <span>
        <span className="block text-sm font-bold text-navy">Remember Me on This Device</span>
        <span className="text-xs text-slate-ink">Stays logged in across the app</span>
      </span>
      <span className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200", on ? "bg-carolina" : "bg-hair")}>
        <span className={cn("absolute top-0.5 size-6 rounded-full bg-white shadow transition-transform duration-200", on ? "translate-x-5.5" : "translate-x-0.5")} />
      </span>
    </button>
  );
}
