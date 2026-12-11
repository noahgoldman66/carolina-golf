import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { mmss } from "@/lib/golf";
import { beep } from "@/lib/sound";

/** Large countdown that auto-starts on mount. Based on wall-clock time, so it stays accurate
 *  even if the phone sleeps or the tab is backgrounded. */
export default function CountdownTimer({
  minutes,
  onRecordElapsed,
}: {
  minutes: number;
  onRecordElapsed?: (seconds: number) => void;
}) {
  const total = minutes * 60;
  const endAt = useRef<number | null>(Date.now() + total * 1000); // null while paused
  const pausedLeft = useRef(total);
  const [left, setLeft] = useState(total);
  const [running, setRunning] = useState(true);
  const alerted = useRef(false);

  const compute = () =>
    endAt.current === null ? pausedLeft.current : Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000));

  useEffect(() => {
    if (!running) return;
    const sync = () => setLeft(compute());
    const t = window.setInterval(sync, 250);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [running]);

  useEffect(() => {
    if (left === 0 && !alerted.current) {
      alerted.current = true;
      pausedLeft.current = 0;
      endAt.current = null;
      setRunning(false);
      beep(4);
      navigator.vibrate?.([300, 150, 300, 150, 600]);
    }
  }, [left]);

  const pause = () => {
    pausedLeft.current = compute();
    endAt.current = null;
    setLeft(pausedLeft.current);
    setRunning(false);
  };
  const resume = () => {
    endAt.current = Date.now() + pausedLeft.current * 1000;
    setRunning(true);
  };
  const reset = () => {
    alerted.current = false;
    pausedLeft.current = total;
    endAt.current = Date.now() + total * 1000;
    setLeft(total);
    setRunning(true);
  };

  const done = left === 0;
  const low = left <= 60 && !done;
  const btn = "flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl text-sm font-extrabold transition-transform duration-100 active:scale-95";

  return (
    <div
      data-testid="countdown-timer"
      className={cn(
        "rounded-2xl border-2 p-4 text-center",
        done ? "animate-pulse border-lose bg-lose-bg" : low ? "border-[#F2B705] bg-[#FFF8E1]" : "border-carolina bg-[#EBF4FA]",
      )}
    >
      <p className="text-[11px] font-bold tracking-wider text-navy uppercase">{done ? "Time's up!" : "Countdown"}</p>
      <p data-testid="countdown-display" className={cn("tnum text-6xl font-extrabold tracking-tight", done ? "text-lose" : "text-navy")}>
        {mmss(left)}
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" data-testid="timer-pause-button" disabled={done} onClick={running ? pause : resume} className={cn(btn, "bg-navy text-white disabled:opacity-40")}>
          {running ? <><Pause className="size-4" /> Pause</> : <><Play className="size-4" /> Resume</>}
        </button>
        <button type="button" data-testid="timer-reset-button" onClick={reset} className={cn(btn, "border-2 border-navy bg-white text-navy")}>
          <RotateCcw className="size-4" /> Reset
        </button>
      </div>
      {onRecordElapsed && (
        <button
          type="button"
          data-testid="record-completion-time-button"
          onClick={() => {
            const l = compute();
            pause();
            onRecordElapsed(total - l);
          }}
          className={cn(btn, "mt-2 w-full bg-carolina text-white")}
        >
          Record Completion Time ({mmss(total - left)})
        </button>
      )}
    </div>
  );
}
