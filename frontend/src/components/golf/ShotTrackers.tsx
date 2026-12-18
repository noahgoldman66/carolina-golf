import { useEffect, useRef, useState } from "react";
import { Dices, PartyPopper, Undo2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { speak } from "@/lib/sound";
import type { DrillContext } from "@/lib/types";

export const LINE_TEST_CLUBS = [7, 4, 8, 3, 9, 5, 8, 4, 7, 3, 6, 2, 7, 4, 8, 3, 9, 5, 8, 4];

const fmt1 = (n: number) => (Math.round(n * 10) / 10).toString();

/** Spoken 80% pace update vs personal best and #1 leaderboard score (lower is better for both trackers). */
function paceMessage(projected: number, unit: string, ctx?: DrillContext) {
  const parts = [`You are 80 percent done, on pace for ${fmt1(projected)} ${unit}`];
  if (ctx?.pb != null) {
    const d = Math.abs(projected - ctx.pb);
    parts.push(projected <= ctx.pb ? `ahead of your personal best by ${fmt1(d)}` : `${fmt1(d)} ${unit} behind your personal best`);
  } else parts.push("this will set your first personal best");
  if (ctx?.record != null) {
    const d = Math.abs(projected - ctx.record);
    parts.push(projected <= ctx.record ? `${fmt1(d)} ${unit} ahead of the leaderboard record` : `${fmt1(d)} ${unit} behind the leaderboard record`);
  }
  return parts.join(", ") + ".";
}

function useEightyPercent(count: number, trigger: number, message: () => string) {
  const spoken = useRef(false);
  useEffect(() => {
    if (count >= trigger && !spoken.current) {
      spoken.current = true;
      speak(message());
    }
    if (count < trigger) spoken.current = false;
  }, [count, trigger, message]);
}

function ShotInput({ onAdd, placeholder, testId }: { onAdd: (v: number) => void; placeholder: string; testId: string }) {
  const [v, setV] = useState("");
  const submit = () => {
    const n = parseFloat(v);
    if (Number.isNaN(n) || n < 0) return;
    onAdd(n);
    setV("");
  };
  return (
    <div className="flex gap-2">
      <Input
        data-testid={testId}
        inputMode="decimal"
        placeholder={placeholder}
        value={v}
        onChange={(e) => setV(e.target.value.replace(/[^\d.]/g, ""))}
        onKeyDown={(e) => e.key === "Enter" && submit()}
        className="tnum h-14 flex-1 bg-white text-center text-2xl font-extrabold"
      />
      <button
        type="button"
        data-testid={`${testId}-log`}
        onClick={submit}
        className="h-14 rounded-xl bg-navy px-5 text-base font-extrabold text-white transition-transform duration-100 active:scale-95"
      >
        Log Shot
      </button>
    </div>
  );
}

export function LineTestTracker({ ctx, onTotal }: { ctx?: DrillContext; onTotal: (total: number, shots: number) => void }) {
  const [shots, setShots] = useState<number[]>([]);
  const total = shots.reduce((a, b) => a + b, 0);
  const idx = shots.length;
  const done = idx >= LINE_TEST_CLUBS.length;
  useEffect(() => onTotal(Math.round(total * 10) / 10, idx), [total, idx, onTotal]);
  useEightyPercent(idx, 16, () => paceMessage((total / idx) * 20, "feet", ctx));

  return (
    <div className="space-y-3 rounded-2xl border-2 border-carolina bg-[#EBF4FA] p-3" data-testid="line-test-tracker">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] font-bold tracking-wider text-navy uppercase">Shot {Math.min(idx + 1, 20)} of 20</p>
          <p data-testid="line-test-current-club" className="text-4xl font-extrabold text-navy">
            {done ? "Done!" : `${LINE_TEST_CLUBS[idx]}-iron`}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-bold tracking-wider text-navy uppercase">Running Total</p>
          <p data-testid="line-test-running-total" className="tnum text-4xl font-extrabold text-[#1e5f8e]">{fmt1(total)} ft</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        {LINE_TEST_CLUBS.map((c, i) => (
          <span
            key={i}
            className={cn(
              "flex size-7 items-center justify-center rounded-md text-xs font-bold",
              i < idx ? "bg-navy text-white" : i === idx ? "bg-carolina text-white ring-2 ring-navy" : "bg-white text-navy",
            )}
            title={i < idx ? `${shots[i]} ft` : undefined}
          >
            {c}
          </span>
        ))}
      </div>
      {!done && <ShotInput onAdd={(v) => setShots((s) => [...s, v])} placeholder="Feet offline" testId="line-test-shot-input" />}
      {idx > 0 && (
        <button type="button" data-testid="line-test-undo" onClick={() => setShots((s) => s.slice(0, -1))} className="flex items-center gap-1 text-sm font-semibold text-[#1e5f8e]">
          <Undo2 className="size-4" /> Undo last shot
        </button>
      )}
    </div>
  );
}

const randTarget = () => 75 + Math.floor(Math.random() * 76);

export function ThirtyForNinetyTracker({ ctx, onTotal }: { ctx?: DrillContext; onTotal: (total: number, shots: number) => void }) {
  const [shots, setShots] = useState<{ target: number; off: number }[]>([]);
  const [target, setTarget] = useState<number | null>(null);
  const total = shots.reduce((a, s) => a + s.off, 0);
  const n = shots.length;
  const pace = n ? Math.round(((total / n) * 30) * 10) / 10 : 0;
  const done = n >= 30;
  useEffect(() => onTotal(Math.round(total * 10) / 10, n), [total, n, onTotal]);
  useEightyPercent(n, 24, () => paceMessage(pace, "yards", ctx));

  return (
    <div className="space-y-3 rounded-2xl border-2 border-carolina bg-[#EBF4FA] p-3" data-testid="thirty-ninety-tracker">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-navy p-3 text-center text-white">
          <p className="text-[11px] font-bold tracking-wider uppercase opacity-80">Total Yards Off So Far</p>
          <p data-testid="thirty-ninety-total" className="tnum text-4xl font-extrabold">{fmt1(total)}</p>
        </div>
        <div className="rounded-xl border-2 border-navy bg-white p-3 text-center">
          <p className="text-[11px] font-bold tracking-wider text-navy uppercase">30-Shot Projected Pace</p>
          <p
            data-testid="thirty-ninety-pace"
            className="tnum text-4xl font-extrabold"
            style={{ color: n === 0 ? "#13294B" : pace <= 90 ? "#16A34A" : "#DC2626" }}
          >
            {n ? fmt1(pace) : "—"}
          </p>
        </div>
      </div>
      <p className="text-center text-sm font-bold text-navy">Shot {Math.min(n + 1, 30)} of 30</p>
      {!done && (
        <>
          <button
            type="button"
            data-testid="generate-target-button"
            onClick={() => setTarget(randTarget())}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-carolina text-lg font-extrabold text-white transition-transform duration-100 active:scale-95"
          >
            <Dices className="size-5" /> Generate Target Yardage
          </button>
          {target !== null && (
            <p data-testid="target-yardage" className="animate-pop-in text-center text-5xl font-extrabold text-navy">
              {target} <span className="text-xl">yds</span>
            </p>
          )}
          <ShotInput
            onAdd={(off) => {
              setShots((s) => [...s, { target: target ?? 0, off }]);
              setTarget(randTarget());
            }}
            placeholder="Yards off"
            testId="thirty-ninety-shot-input"
          />
        </>
      )}
      {n > 0 && (
        <button type="button" data-testid="thirty-ninety-undo" onClick={() => setShots((s) => s.slice(0, -1))} className="flex items-center gap-1 text-sm font-semibold text-[#1e5f8e]">
          <Undo2 className="size-4" /> Undo last shot
        </button>
      )}
    </div>
  );
}

const randCorridorWindow = () => {
  // Random start from 70 to 195 so start + 15 stays within 70–210 yds
  const min = 70 + Math.floor(Math.random() * 126);
  return { min, max: min + 15 };
};

export function SGCorridorTracker({ onTotal }: { onTotal: (total: number, shots: number) => void }) {
  const [shots, setShots] = useState<{ range: string; hit: boolean }[]>([]);
  const [windowTarget, setWindowTarget] = useState<{ min: number; max: number } | null>(null);

  const hits = shots.filter((s) => s.hit).length;
  const n = shots.length;
  const done = n >= 10;

  useEffect(() => onTotal(hits, n), [hits, n, onTotal]);

  const recordShot = (hit: boolean) => {
    const label = windowTarget ? `${windowTarget.min}–${windowTarget.max}` : "Any";
    setShots((s) => [...s, { range: label, hit }]);
    if (n + 1 < 10) {
      setWindowTarget(randCorridorWindow());
    } else {
      setWindowTarget(null);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border-2 border-carolina bg-[#EBF4FA] p-3" data-testid="sg-corridor-tracker">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-navy p-3 text-center text-white">
          <p className="text-[11px] font-bold tracking-wider uppercase opacity-80">Greens Hit</p>
          <p data-testid="sg-corridor-hits" className="tnum text-4xl font-extrabold">
            {hits} <span className="text-lg font-bold text-carolina">/ 10</span>
          </p>
        </div>
        <div className="rounded-xl border-2 border-navy bg-white p-3 text-center">
          <p className="text-[11px] font-bold tracking-wider text-navy uppercase">Goal Progress</p>
          <p
            data-testid="sg-corridor-status"
            className="tnum text-3xl font-extrabold leading-tight pt-1"
            style={{ color: hits >= 3 ? "#16A34A" : "#13294B" }}
          >
            {hits >= 3 ? "Goal Met! ✓" : `${3 - hits} to Goal`}
          </p>
        </div>
      </div>

      {/* 10-Ball Progress Pills */}
      <div className="grid grid-cols-10 gap-1">
        {Array.from({ length: 10 }).map((_, i) => {
          const shot = shots[i];
          return (
            <span
              key={i}
              title={shot ? `Ball ${i + 1} (${shot.range} yds): ${shot.hit ? "Hit" : "Miss"}` : `Ball ${i + 1}`}
              className={cn(
                "flex h-7 items-center justify-center rounded-md text-xs font-extrabold",
                shot
                  ? shot.hit
                    ? "bg-emerald-600 text-white"
                    : "bg-rose-500 text-white"
                  : i === n
                  ? "bg-carolina text-white ring-2 ring-navy"
                  : "bg-white text-navy/50"
              )}
            >
              {shot ? (shot.hit ? "✓" : "✕") : i + 1}
            </span>
          );
        })}
      </div>

      <p className="text-center text-sm font-bold text-navy">
        {done ? "All 10 Balls Logged!" : `Ball ${n + 1} of 10`}
      </p>

      {!done && (
        <>
          <button
            type="button"
            data-testid="sg-corridor-generate-btn"
            onClick={() => setWindowTarget(randCorridorWindow())}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-carolina text-lg font-extrabold text-white transition-transform duration-100 active:scale-95"
          >
            <Dices className="size-5" /> Generate Target Window
          </button>

          {windowTarget && (
            <div className="animate-pop-in rounded-xl border-2 border-navy/15 bg-white py-3 text-center">
              <p className="text-[11px] font-bold tracking-wider text-slate-ink uppercase">Target Green Window</p>
              <p data-testid="sg-corridor-window" className="tnum text-4xl font-extrabold text-navy">
                {windowTarget.min}–{windowTarget.max} <span className="text-lg">yds</span>
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="sg-corridor-hit-btn"
              onClick={() => recordShot(true)}
              className="h-14 rounded-xl bg-emerald-600 text-base font-extrabold text-white shadow-xs transition-transform duration-100 hover:bg-emerald-700 active:scale-95"
            >
              ✓ Hit Green (+1)
            </button>
            <button
              type="button"
              data-testid="sg-corridor-miss-btn"
              onClick={() => recordShot(false)}
              className="h-14 rounded-xl bg-navy text-base font-extrabold text-white shadow-xs transition-transform duration-100 hover:bg-[#1c3a69] active:scale-95"
            >
              ✕ Missed (0)
            </button>
          </div>
        </>
      )}

      {n > 0 && (
        <button
          type="button"
          data-testid="sg-corridor-undo"
          onClick={() => setShots((s) => s.slice(0, -1))}
          className="flex items-center gap-1 text-sm font-semibold text-[#1e5f8e]"
        >
          <Undo2 className="size-4" /> Undo last ball
        </button>
      )}
    </div>
  );
}
const RACE_50_DISTANCES =[ 6, 9, 12 ];
const RACE_50_TARGET = 50;

function FireworksOverlay() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ["#7BAFD4", "#13294B", "#16A34A", "#FACC15", "#FFFFFF", "#38BDF8"];
    type Particle = { x: number; y: number; vx: number; vy: number; alpha: number; color: string; size: number };
    let particles: Particle[] = [];

    const burst = (cx: number, cy: number) => {
      for (let i = 0; i < 65; i++) {
        const angle = (Math.PI * 2 * i) / 65 + (Math.random() - 0.5) * 0.2;
        const speed = 2.5 + Math.random() * 5.5;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          color: colors[Math.floor(Math.random() * colors.length)],
          size: 2.5 + Math.random() * 2.5,
        });
      }
    };

    burst(canvas.width * 0.5, canvas.height * 0.35);
    const t1 = setTimeout(() => burst(canvas.width * 0.25, canvas.height * 0.28), 280);
    const t2 = setTimeout(() => burst(canvas.width * 0.75, canvas.height * 0.28), 520);
    const t3 = setTimeout(() => burst(canvas.width * 0.5, canvas.height * 0.22), 800);

    let animId: number;
    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.08;
        p.alpha -= 0.014;
        if (p.alpha > 0) {
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      particles = particles.filter((p) => p.alpha > 0);
      if (particles.length > 0) {
        animId = requestAnimationFrame(render);
      }
    };
    animId = requestAnimationFrame(render);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      cancelAnimationFrame(animId);
    };
  }, []);

  return <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-50" />;
}

export function RaceTo50Tracker({ onTotal }: { onTotal: (total: number, shots: number) => void }) {
  const [putts, setPutts] = useState<{ distance: number; made: boolean }[]>([]);

  const totalPutts = putts.length;
  const totalFeetMade = putts.reduce((sum, p) => (p.made ? sum + p.distance : sum), 0);
  const done = totalFeetMade >= RACE_50_TARGET;
  const currentDistance = RACE_50_DISTANCES[totalPutts % RACE_50_DISTANCES.length];
  const progressPct = Math.min((totalFeetMade / RACE_50_TARGET) * 100, 100);

  useEffect(() => {
    onTotal(done ? totalPutts : 0, totalPutts);
  }, [done, totalPutts, onTotal]);

  const recordPutt = (made: boolean) => {
    if (done) return;
    setPutts((prev) => [...prev, { distance: currentDistance, made }]);
  };

  return (
    <div className="space-y-3 rounded-2xl border-2 border-carolina bg-[#EBF4FA] p-3" data-testid="race-50-tracker">
      {done && <FireworksOverlay />}

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-navy p-3 text-center text-white">
          <p className="text-[11px] font-bold tracking-wider uppercase opacity-80">Total Putts Hit</p>
          <p data-testid="race-50-putts" className="tnum text-4xl font-extrabold">
            {totalPutts}
          </p>
        </div>
        <div className="rounded-xl border-2 border-navy bg-white p-3 text-center">
          <p className="text-[11px] font-bold tracking-wider text-navy uppercase">Feet Made</p>
          <p data-testid="race-50-feet" className="tnum text-4xl font-extrabold text-navy">
            {totalFeetMade} <span className="text-lg font-bold text-carolina">/ 50 ft</span>
          </p>
        </div>
      </div>

      <div className="h-3.5 w-full overflow-hidden rounded-full bg-white ring-1 ring-navy/15">
        <div
          className="h-full transition-all duration-300"
          style={{
            width: `${progressPct}%`,
            backgroundColor: done ? "#16A34A" : "#7BAFD4",
          }}
        />
      </div>

      {!done ? (
        <>
          <div className="rounded-xl border-2 border-navy/15 bg-white py-3 text-center">
            <p className="text-[11px] font-bold tracking-wider text-slate-ink uppercase">
              Putt #{totalPutts + 1} Distance
            </p>
            <p data-testid="race-50-distance" className="tnum text-5xl font-extrabold text-navy">
              {currentDistance} <span className="text-xl">ft</span>
            </p>
            <p className="mt-1 text-xs font-semibold text-[#1e5f8e]">
              Order: 6 ft → 9 ft → 12 ft (repeating)
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="race-50-make-btn"
              onClick={() => recordPutt(true)}
              className="h-14 rounded-xl bg-emerald-600 text-base font-extrabold text-white shadow-xs transition-transform duration-100 hover:bg-emerald-700 active:scale-95"
            >
              ✓ Make (+{currentDistance} ft)
            </button>
            <button
              type="button"
              data-testid="race-50-miss-btn"
              onClick={() => recordPutt(false)}
              className="h-14 rounded-xl bg-navy text-base font-extrabold text-white shadow-xs transition-transform duration-100 hover:bg-[#1c3a69] active:scale-95"
            >
              ✕ Missed (0 ft)
            </button>
          </div>
        </>
      ) : (
        <div className="rounded-xl border-2 border-emerald-600 bg-emerald-50 p-4 text-center">
          <div className="flex items-center justify-center gap-2 text-emerald-700">
            <PartyPopper className="size-6" />
            <p className="text-xl font-extrabold">50 Feet Reached!</p>
          </div>
          <p className="mt-1 text-sm font-semibold text-navy">
            Completed <span className="font-extrabold">{totalFeetMade} ft</span> in{" "}
            <span className="font-extrabold text-emerald-700">{totalPutts} putts</span>. Tap Save Score below to log it!
          </p>
        </div>
      )}

      {totalPutts > 0 && (
        <button
          type="button"
          data-testid="race-50-undo"
          onClick={() => setPutts((prev) => prev.slice(0, -1))}
          className="flex items-center gap-1 text-sm font-semibold text-[#1e5f8e]"
        >
          <Undo2 className="size-4" /> Undo last putt
        </button>
      )}
    </div>
  );
}

const WEDGE_WINDOWS_TOTAL_SHOTS = 20;
const WEDGE_WINDOWS_START_MIN = 60;
const WEDGE_WINDOWS_STEP = 5;

export function WedgeWindowsTracker({ onTotal }: { onTotal: (total: number, shots: number) => void }) {
  const [shots, setShots] = useState<{ min: number; max: number; hit: boolean }[]>([]);

  const n = shots.length;
  const hits = shots.filter((s) => s.hit).length;
  const done = n >= WEDGE_WINDOWS_TOTAL_SHOTS;

  const currentMin = WEDGE_WINDOWS_START_MIN + hits * WEDGE_WINDOWS_STEP;
  const currentMax = currentMin + 4;
  const windowLabel = `${currentMin}–${currentMax}`;

  useEffect(() => {
    onTotal(n > 0 ? currentMax : 0, n);
  }, [n, currentMax, onTotal]);

  const recordShot = (hit: boolean) => {
    if (done) return;
    setShots((prev) => [...prev, { min: currentMin, max: currentMax, hit }]);
  };

  return (
    <div className="space-y-3 rounded-2xl border-2 border-carolina bg-[#EBF4FA] p-3" data-testid="wedge-windows-tracker">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-navy p-3 text-center text-white">
          <p className="text-[11px] font-bold tracking-wider uppercase opacity-80">Current Window</p>
          <p data-testid="wedge-windows-score" className="tnum text-3xl font-extrabold">
            {windowLabel} <span className="text-sm font-bold text-carolina">yds</span>
          </p>
        </div>
        <div className="rounded-xl border-2 border-navy bg-white p-3 text-center">
          <p className="text-[11px] font-bold tracking-wider text-navy uppercase">Windows Cleared</p>
          <p data-testid="wedge-windows-hits" className="tnum text-3xl font-extrabold text-navy">
            {hits} <span className="text-base font-bold text-carolina">/ {n}</span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-10 gap-1">
        {Array.from({ length: WEDGE_WINDOWS_TOTAL_SHOTS }).map((_, i) => {
          const shot = shots[i];
          return (
            <span
              key={i}
              title={shot ? `Shot ${i + 1} (${shot.min}–${shot.max} yds): ${shot.hit ? "Hit" : "Miss"}` : `Shot ${i + 1}`}
              className={cn(
                "flex h-7 items-center justify-center rounded-md text-xs font-extrabold",
                shot
                  ? shot.hit
                    ? "bg-emerald-600 text-white"
                    : "bg-rose-500 text-white"
                  : i === n
                  ? "bg-carolina text-white ring-2 ring-navy"
                  : "bg-white text-navy/50"
              )}
            >
              {shot ? (shot.hit ? "✓" : "✕") : i + 1}
            </span>
          );
        })}
      </div>

      {!done ? (
        <>
          <div className="rounded-xl border-2 border-navy/15 bg-white py-3 text-center">
            <p className="text-[11px] font-bold tracking-wider text-slate-ink uppercase">
              Shot {n + 1} of {WEDGE_WINDOWS_TOTAL_SHOTS} · Target Window
            </p>
            <p data-testid="wedge-windows-target" className="tnum text-5xl font-extrabold text-navy">
              {windowLabel} <span className="text-xl">yds</span>
            </p>
            <p className="mt-1 text-xs font-semibold text-[#1e5f8e]">
              Hit advances to {currentMin + 5}–{currentMax + 5} · Miss repeats {windowLabel}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="wedge-windows-hit-btn"
              onClick={() => recordShot(true)}
              className="h-14 rounded-xl bg-emerald-600 text-base font-extrabold text-white shadow-xs transition-transform duration-100 hover:bg-emerald-700 active:scale-95"
            >
              ✓ Hit Window (+5 yds)
            </button>
            <button
              type="button"
              data-testid="wedge-windows-miss-btn"
              onClick={() => recordShot(false)}
              className="h-14 rounded-xl bg-navy text-base font-extrabold text-white shadow-xs transition-transform duration-100 hover:bg-[#1c3a69] active:scale-95"
            >
              ✕ Missed (Stay {windowLabel})
            </button>
          </div>
        </>
      ) : (
        <div className="rounded-xl border-2 border-emerald-600 bg-emerald-50 p-4 text-center">
          <p className="text-lg font-extrabold text-emerald-700">All 20 Shots Complete!</p>
          <p className="mt-1 text-sm font-semibold text-navy">
            Final window reached: <span className="font-extrabold text-emerald-700">{windowLabel} yds</span>. Tap Submit Score below to log it!
          </p>
        </div>
      )}

      {n > 0 && (
        <button
          type="button"
          data-testid="wedge-windows-undo"
          onClick={() => setShots((prev) => prev.slice(0, -1))}
          className="flex items-center gap-1 text-sm font-semibold text-[#1e5f8e]"
        >
          <Undo2 className="size-4" /> Undo last shot
        </button>
      )}
    </div>
  );
}
