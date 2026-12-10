import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Minus, Plus, Target, UserRound } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatScore, setDevicePlayer, useDevicePlayer } from "@/lib/golf";
import type { AttemptCreate, AttemptView, Drill, Player } from "@/lib/types";
import { DirectionBadge, TeamBadge, Avatar } from "./Badges";
import { PinInput, PlayerPicker } from "./PlayerPicker";

function Stepper({
  value,
  onChange,
  step = 1,
  min = 0,
  max,
  testId,
  suffix,
  decimals = false,
}: {
  value: string;
  onChange: (v: string) => void;
  step?: number;
  min?: number;
  max?: number;
  testId: string;
  suffix?: string;
  decimals?: boolean;
}) {
  const num = parseFloat(value) || 0;
  const clamp = (n: number) => {
    let v = Math.max(min, n);
    if (max !== undefined) v = Math.min(max, v);
    return decimals ? String(Math.round(v * 10) / 10) : String(Math.round(v));
  };
  const btn =
    "flex size-14 shrink-0 items-center justify-center rounded-xl bg-navy text-white transition-transform duration-100 active:scale-95";
  return (
    <div className="flex items-center gap-2">
      <button type="button" data-testid={`${testId}-decrement`} className={btn} onClick={() => onChange(clamp(num - step))}>
        <Minus className="size-6" strokeWidth={3} />
      </button>
      <div className="relative flex-1">
        <Input
          data-testid={testId}
          inputMode={decimals ? "decimal" : "numeric"}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(decimals ? /[^\d.]/g : /\D/g, ""))}
          className="tnum h-14 bg-white text-center text-2xl font-extrabold text-navy"
        />
        {suffix && (
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-semibold text-slate-ink">
            {suffix}
          </span>
        )}
      </div>
      <button type="button" data-testid={`${testId}-increment`} className={btn} onClick={() => onChange(clamp(num + step))}>
        <Plus className="size-6" strokeWidth={3} />
      </button>
    </div>
  );
}

function defaultScore(d: Drill) {
  if (d.scoring_type === "points") return String(Math.round(d.benchmark));
  if (d.scoring_type === "streak") return "10";
  return String(d.benchmark);
}

export default function ScoreEntryDialog({ drill, onClose }: { drill: Drill | null; onClose: () => void }) {
  return (
    <Dialog open={!!drill} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        data-testid="score-entry-modal"
        className="max-h-[92dvh] overflow-y-auto rounded-2xl p-0 sm:max-w-lg"
      >
        {drill && <ScoreForm key={drill.id} drill={drill} onClose={onClose} />}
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
  const [seconds, setSeconds] = useState(String(drill.benchmark));
  const [penalties, setPenalties] = useState("0");
  const [tries, setTries] = useState("20");
  const [passed, setPassed] = useState(false);
  const [notes, setNotes] = useState("");

  const usingSaved = !!me && !picked;
  const playerId = usingSaved ? me.id : picked?.id ?? "";
  const effectivePin = usingSaved ? me.pin : pin;

  const submit = useMutation({
    mutationFn: (body: AttemptCreate) => apiPost<AttemptView>("/attempts", body),
    onSuccess: (res) => {
      if (!usingSaved && remember && picked) {
        setDevicePlayer({ id: picked.id, name: picked.name, team: picked.team, pin });
      }
      qc.invalidateQueries({ queryKey: ["feed"] });
      qc.invalidateQueries({ queryKey: ["leaderboard"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
      const s = formatScore(res.score, res.scoring_type, res.unit);
      if (res.is_pb) toast.success(`New Personal Best! ${s} on ${res.drill_name}`);
      else toast.success(`Score logged: ${s}${res.beat ? " · Beat the benchmark!" : ""}`);
      onClose();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 401) {
        toast.error("Incorrect PIN — try again");
        if (usingSaved) setDevicePlayer(null);
      } else toast.error("Could not save score");
    },
  });

  const handleSubmit = () => {
    if (!playerId) return toast.error("Select your name first");
    if (effectivePin.length !== 4) return toast.error("Enter your 4-digit PIN");
    const body: AttemptCreate = { player_id: playerId, pin: effectivePin, drill_id: drill.id, score: 0, notes };
    if (drill.scoring_type === "timed") {
      const sec = parseFloat(seconds);
      if (!(sec > 0)) return toast.error("Enter your time in seconds");
      body.seconds = sec;
      body.penalties = parseInt(penalties) || 0;
    } else if (drill.scoring_type === "streak") {
      const st = parseInt(score);
      if (!(st >= 0)) return toast.error("Enter your best streak");
      body.score = st;
      body.attempts = parseInt(tries) || null;
      body.notes = notes || `${passed ? "PASS" : "FAIL"} · best streak ${st} in ${tries} putts`;
    } else {
      const v = parseFloat(score);
      if (Number.isNaN(v)) return toast.error("Enter a score");
      body.score = v;
    }
    submit.mutate(body);
  };

  const timedTotal = (parseFloat(seconds) || 0) + 30 * (parseInt(penalties) || 0);

  return (
    <div>
      <div className="argyle-bg rounded-t-2xl px-5 pt-5 pb-4 text-white">
        <DialogHeader className="text-left">
          <p className="text-[11px] font-semibold tracking-wider text-carolina uppercase">{drill.category}</p>
          <DialogTitle data-testid="score-modal-drill-name" className="text-xl font-extrabold text-white">
            {drill.name}
          </DialogTitle>
          <DialogDescription className="sr-only">Log a score for {drill.name}</DialogDescription>
        </DialogHeader>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <DirectionBadge direction={drill.direction} className="bg-white text-navy" />
          <span
            data-testid="score-modal-benchmark"
            className="tnum inline-flex items-center gap-1 rounded-full bg-carolina px-2.5 py-1 text-xs font-bold"
          >
            <Target className="size-3.5" /> Goal: {formatScore(drill.benchmark, drill.scoring_type, drill.unit)}
          </span>
        </div>
      </div>
      <div className="argyle-strip" />

      <div className="space-y-5 p-5">
        <p data-testid="score-modal-rules" className="rounded-xl border bg-ice p-3 text-sm leading-relaxed text-navy">
          {drill.instructions}
        </p>

        {/* Player */}
        <section className="space-y-2">
          <Label className="text-sm font-bold text-navy">Player</Label>
          {usingSaved ? (
            <div className="flex items-center gap-3 rounded-xl border-2 border-carolina bg-[#EBF4FA] p-3" data-testid="saved-player-card">
              <Avatar name={me.name} />
              <div className="flex-1">
                <p className="font-bold text-navy">{me.name}</p>
                <TeamBadge team={me.team} />
              </div>
              <button
                type="button"
                data-testid="score-modal-switch-player-link"
                onClick={() => setDevicePlayer(null)}
                className="text-sm font-semibold text-[#1e5f8e] underline underline-offset-2"
              >
                Switch Player
              </button>
            </div>
          ) : (
            <>
              {picked ? (
                <div className="flex items-center gap-3 rounded-xl border-2 border-carolina bg-[#EBF4FA] p-3" data-testid="picked-player-card">
                  <UserRound className="size-5 text-carolina" />
                  <span className="flex-1 font-bold text-navy">{picked.name}</span>
                  <button
                    type="button"
                    data-testid="change-picked-player-button"
                    onClick={() => setPicked(null)}
                    className="text-sm font-semibold text-[#1e5f8e] underline"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <PlayerPicker value="" onChange={setPicked} />
              )}
              <div className="space-y-1.5">
                <Label className="text-sm font-bold text-navy">4-Digit Player PIN</Label>
                <PinInput value={pin} onChange={setPin} testId="score-modal-pin-input" />
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={remember}
                data-testid="remember-me-toggle"
                onClick={() => setRemember((r) => !r)}
                className="flex w-full items-center justify-between rounded-xl border bg-white p-3 text-left"
              >
                <span>
                  <span className="block text-sm font-bold text-navy">Remember Me on This Device</span>
                  <span className="text-xs text-slate-ink">Pre-selects you everywhere in the app</span>
                </span>
                <span
                  className={cn(
                    "relative h-7 w-12 rounded-full transition-colors duration-200",
                    remember ? "bg-carolina" : "bg-hair",
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 size-6 rounded-full bg-white shadow transition-transform duration-200",
                      remember ? "translate-x-5.5" : "translate-x-0.5",
                    )}
                  />
                </span>
              </button>
            </>
          )}
        </section>

        {/* Score */}
        <section className="space-y-3">
          {drill.scoring_type === "proximity" && (
            <>
              <Label className="text-sm font-bold text-navy">Score ({drill.unit})</Label>
              <Stepper
                value={score}
                onChange={setScore}
                step={drill.unit === "strokes" ? 1 : 0.5}
                decimals={drill.unit !== "strokes"}
                suffix={drill.unit}
                testId="score-input"
              />
            </>
          )}
          {drill.scoring_type === "points" && (
            <>
              <Label className="text-sm font-bold text-navy">
                Points {drill.max_points ? `(out of ${drill.max_points})` : ""}
              </Label>
              <Stepper value={score} onChange={setScore} max={drill.max_points ?? undefined} suffix="pts" testId="score-input" />
            </>
          )}
          {drill.scoring_type === "timed" && (
            <>
              <Label className="text-sm font-bold text-navy">Completion Time (seconds)</Label>
              <Stepper value={seconds} onChange={setSeconds} step={5} suffix="sec" testId="seconds-input" />
              <Label className="text-sm font-bold text-navy">Penalty Strokes (+30 sec each)</Label>
              <Stepper value={penalties} onChange={setPenalties} suffix="pen" testId="penalties-input" />
              <p className="tnum text-sm text-slate-ink" data-testid="timed-total">
                Total: <b className="text-navy">{formatScore(timedTotal, "timed", "sec")}</b> ({timedTotal}s)
              </p>
            </>
          )}
          {drill.scoring_type === "streak" && (
            <>
              <Label className="text-sm font-bold text-navy">Result</Label>
              <div className="grid grid-cols-2 gap-2">
                {[true, false].map((p) => (
                  <button
                    key={String(p)}
                    type="button"
                    data-testid={`streak-${p ? "pass" : "fail"}-button`}
                    onClick={() => {
                      setPassed(p);
                      if (p) setScore(String(drill.benchmark));
                    }}
                    className={cn(
                      "h-14 rounded-xl border-2 text-lg font-extrabold transition-colors duration-150",
                      passed === p
                        ? p
                          ? "border-win bg-win-bg text-win"
                          : "border-lose bg-lose-bg text-lose"
                        : "border-hair bg-white text-navy",
                    )}
                  >
                    {p ? "PASS" : "FAIL"}
                  </button>
                ))}
              </div>
              <Label className="text-sm font-bold text-navy">Best Streak</Label>
              <Stepper
                value={score}
                onChange={(v) => {
                  setScore(v);
                  setPassed((parseInt(v) || 0) >= drill.benchmark);
                }}
                max={drill.benchmark}
                suffix={drill.unit}
                testId="score-input"
              />
              <Label className="text-sm font-bold text-navy">Total Putts Attempted</Label>
              <Stepper value={tries} onChange={setTries} testId="attempts-input" suffix="putts" />
            </>
          )}
          <Textarea
            data-testid="score-notes-input"
            placeholder="Notes (optional) — wind, conditions, focus…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="min-h-16 bg-white"
          />
        </section>

        <Button
          data-testid="submit-score-button"
          onClick={handleSubmit}
          disabled={submit.isPending}
          className="h-14 w-full rounded-xl bg-carolina text-lg font-extrabold text-white transition-transform duration-100 hover:bg-[#3a8bc2] active:scale-[0.98]"
        >
          {submit.isPending ? "Saving…" : "Submit Score"}
        </Button>
      </div>
    </div>
  );
}
