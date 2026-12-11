import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { mmss } from "@/lib/golf";
import { beep } from "@/lib/sound";

/** Large countdown that auto-starts on mount. onElapsed lets a drill capture elapsed time. */
export default function CountdownTimer({
  minutes,
  onRecordElapsed,
}: {
  minutes: number;
  onRecordElapsed?: (seconds: number) => void;
}) {
  const total = minutes * 60;
  const [left, setLeft] = useState(total);
  const [running, setRunning] = useState(true);
  const alerted = useRef(false);

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000);
    return () => clearInterval(t);
  }, [running]);

  useEffect(() => {
    if (left === 0 && !alerted.current) {
      alerted.current = true;
      setRunning(false);
      beep(4);
      navigator.vibrate?.([300, 150, 300, 150, 600]);
    }
  }, [left]);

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
        <button type="button" data-testid="timer-pause-button" disabled={done} onClick={() => setRunning((r) => !r)} className={cn(btn, "bg-navy text-white disabled:opacity-40")}>
          {running ? <><Pause className="size-4" /> Pause</> : <><Play className="size-4" /> Resume</>}
        </button>
        <button
          type="button"
          data-testid="timer-reset-button"
          onClick={() => {
            alerted.current = false;
            setLeft(total);
            setRunning(true);
          }}
          className={cn(btn, "border-2 border-navy bg-white text-navy")}
        >
          <RotateCcw className="size-4" /> Reset
        </button>
      </div>
      {onRecordElapsed && (
        <button
          type="button"
          data-testid="record-completion-time-button"
          onClick={() => {
            setRunning(false);
            onRecordElapsed(total - left);
          }}
          className={cn(btn, "mt-2 w-full bg-carolina text-white")}
        >
          Record Completion Time ({mmss(total - left)})
        </button>
      )}
    </div>
  );
}
