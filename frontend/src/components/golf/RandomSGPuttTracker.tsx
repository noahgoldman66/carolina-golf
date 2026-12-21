import React, { useEffect, useState } from "react";
import { CheckCircle2, Dices, RotateCcw } from "lucide-react";
import {
  calculatePuttStrokesGained,
  type PuttBreakAmount,
  type PuttSlope,
} from "@/lib/golf";
import { cn } from "@/lib/utils";

export interface GeneratedPuttPrompt {
  distanceFt: number;
  slope: PuttSlope;
  breakAmount: PuttBreakAmount;
}

interface RandomSGPuttTrackerProps {
  minFt: number;
  maxFt: number;
  detailedLogging?: boolean;
  externalCompletion?: {
    seq: number;
    distanceFt: number;
    made: boolean;
    leaveFt: number;
    slope: PuttSlope;
    breakAmount: PuttBreakAmount;
  } | null;
  onRequestDetailedPutt?: (prompt: GeneratedPuttPrompt, made: boolean) => void;
  onTotal: (totalSg: number, shots: number) => void;
  onLogPutt?: (prompt: GeneratedPuttPrompt, made: boolean, leaveFt?: number) => void;
}

const SLOPES: PuttSlope[] = ["Uphill", "Downhill", "Flat"];
const SLOPE_DISPLAY: Record<PuttSlope, string> = {
  Uphill: "Up",
  Downhill: "Down",
  Flat: "Flat",
};
const BREAK_AMOUNTS: PuttBreakAmount[] = ["Straight", "1%", "2%", "3%"];

function rollPutt(minFt: number, maxFt: number): GeneratedPuttPrompt {
  const distanceFt = Math.floor(Math.random() * (maxFt - minFt + 1)) + minFt;
  const slope = SLOPES[Math.floor(Math.random() * SLOPES.length)];
  const breakAmount = BREAK_AMOUNTS[Math.floor(Math.random() * BREAK_AMOUNTS.length)];
  return { distanceFt, slope, breakAmount };
}

export const RandomSGPuttTracker: React.FC<RandomSGPuttTrackerProps> = ({
  minFt,
  maxFt,
  detailedLogging = true,
  externalCompletion,
  onRequestDetailedPutt,
  onTotal,
  onLogPutt,
}) => {
  const [holes, setHoles] = useState<9 | 18>(18);
  const [current, setCurrent] = useState<GeneratedPuttPrompt>(() => rollPutt(minFt, maxFt));
  const [history, setHistory] = useState<{ prompt: GeneratedPuttPrompt; made: boolean; sg: number }[]>([]);
  const [pickingLeave, setPickingLeave] = useState<boolean>(false);
  const [leaveFt, setLeaveFt] = useState<number>(2);
  const [lastHandledSeq, setLastHandledSeq] = useState<number>(0);

  const totalSg = Number(history.reduce((sum, item) => sum + item.sg, 0).toFixed(2));
  const madeCount = history.filter((h) => h.made).length;
  const isComplete = history.length >= holes;

  const advanceWithResult = (
    prompt: GeneratedPuttPrompt,
    made: boolean,
    leave: number,
    skipOnLogPutt = false
  ) => {
    if (history.length >= holes) return;
    const sg = calculatePuttStrokesGained(prompt.distanceFt, made, made ? 0 : leave);
    const updated = [...history, { prompt, made, sg }];
    const nextTotal = Number(updated.reduce((sum, item) => sum + item.sg, 0).toFixed(2));
    setHistory(updated);
    onTotal(nextTotal, updated.length);
    if (!skipOnLogPutt) {
      onLogPutt?.(prompt, made, made ? 0 : leave);
    }
    setPickingLeave(false);
    setLeaveFt(2);
    if (updated.length < holes) {
      setCurrent(rollPutt(minFt, maxFt));
    }
  };

  useEffect(() => {
    if (!externalCompletion || externalCompletion.seq === lastHandledSeq) return;
    setLastHandledSeq(externalCompletion.seq);
    advanceWithResult(
      {
        distanceFt: externalCompletion.distanceFt,
        slope: externalCompletion.slope,
        breakAmount: externalCompletion.breakAmount,
      },
      externalCompletion.made,
      externalCompletion.leaveFt,
      true
    );
  }, [externalCompletion, lastHandledSeq]);

  const generateNext = () => {
    setPickingLeave(false);
    setCurrent(rollPutt(minFt, maxFt));
  };

  const handleHolesChange = (targetHoles: 9 | 18) => {
    if (history.length > targetHoles) return;
    setHoles(targetHoles);
  };

  const handleMadeClick = () => {
    if (isComplete) return;
    if (detailedLogging && onRequestDetailedPutt) {
      onRequestDetailedPutt(current, true);
    } else {
      advanceWithResult(current, true, 0);
    }
  };

  const handleMissedClick = () => {
    if (isComplete) return;
    if (detailedLogging && onRequestDetailedPutt) {
      onRequestDetailedPutt(current, false);
    } else {
      setPickingLeave(true);
    }
  };

  const handleReset = () => {
    setHistory([]);
    setPickingLeave(false);
    onTotal(0, 0);
    setCurrent(rollPutt(minFt, maxFt));
  };
  return (
    <div className="rounded-2xl border-2 border-carolina bg-[#EBF4FA] p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#1e5f8e]">
            Random SG ({minFt}–{maxFt} ft)
          </p>
          <p className="text-xs font-bold text-navy">
            {isComplete
              ? `Completed ${holes} Holes (${madeCount}/${holes} made)`
              : `Hole ${history.length + 1} of ${holes} · ${madeCount} made`}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex rounded-lg bg-white p-0.5 border border-slate-200 text-xs">
            {([9, 18] as const).map((h) => (
              <button
                key={h}
                type="button"
                disabled={history.length > h}
                onClick={() => handleHolesChange(h)}
                className={cn(
                  "px-2 py-1 rounded-md font-extrabold transition",
                  holes === h ? "bg-navy text-white" : "text-slate-ink hover:text-navy",
                  history.length > h && "opacity-40 cursor-not-allowed"
                )}
              >
                {h}H
              </button>
            ))}
          </div>

          <div
            className={cn(
              "tnum rounded-xl px-2.5 py-1 text-xs font-black border whitespace-nowrap",
              totalSg >= 0
                ? "bg-emerald-600 text-white border-emerald-500"
                : "bg-rose-600 text-white border-rose-500"
            )}
          >
            {totalSg >= 0 ? `+${totalSg.toFixed(2)}` : totalSg.toFixed(2)} SG
          </div>

          {history.length > 0 && (
            <button
              type="button"
              onClick={handleReset}
              title="Reset session"
              className="flex size-7 items-center justify-center rounded-lg bg-white border text-slate-ink hover:text-navy"
            >
              <RotateCcw className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {isComplete ? (
        <div
          className={cn(
            "flex items-center justify-between rounded-xl border-2 p-3",
            totalSg >= 0
              ? "border-emerald-500/40 bg-emerald-50 text-emerald-950"
              : "border-rose-500/40 bg-rose-50 text-rose-950"
          )}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2
              className={cn("size-5 shrink-0", totalSg >= 0 ? "text-emerald-600" : "text-rose-600")}
            />
            <div>
              <p className="text-xs font-extrabold uppercase">
                {holes}-Hole Round Complete ({totalSg >= 0 ? "SG Positive" : "SG Negative"})
              </p>
              <p className="text-[11px] opacity-80">Tap Submit Score below to save your result.</p>
            </div>
          </div>
          <span
            className={cn(
              "tnum text-lg font-black whitespace-nowrap",
              totalSg >= 0 ? "text-emerald-700" : "text-rose-700"
            )}
          >
            {totalSg >= 0 ? `+${totalSg.toFixed(2)}` : totalSg.toFixed(2)}
          </span>
        </div>
      ) : (
        <>
          <div className="rounded-xl bg-navy p-2.5 text-white shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="grid grid-cols-3 gap-1.5 flex-1 min-w-0 text-center">
                <div className="rounded-lg bg-white/10 px-1.5 py-1.5 min-w-0">
                  <span className="block text-[9px] uppercase tracking-wider text-carolina font-bold">Length</span>
                  <span className="tnum block text-base font-black whitespace-nowrap leading-tight">
                    {current.distanceFt} ft
                  </span>
                </div>
                <div className="rounded-lg bg-white/10 px-1.5 py-1.5 min-w-0">
                  <span className="block text-[9px] uppercase tracking-wider text-carolina font-bold">Slope</span>
                  <span className="block text-base font-extrabold whitespace-nowrap leading-tight">
                    {SLOPE_DISPLAY[current.slope]}
                  </span>
                </div>
                <div className="rounded-lg bg-white/10 px-1.5 py-1.5 min-w-0">
                  <span className="block text-[9px] uppercase tracking-wider text-carolina font-bold">Break</span>
                  <span className="block text-sm font-extrabold whitespace-nowrap leading-tight pt-0.5">
                    {current.breakAmount}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={generateNext}
                className="flex shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl bg-carolina px-2.5 py-2 text-[10px] font-extrabold text-white whitespace-nowrap transition-transform hover:bg-[#3a8bc2] active:scale-95"
              >
                <Dices className="size-4" />
                Generate Putt
              </button>
            </div>
          </div>

          {!pickingLeave ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleMadeClick}
                className="h-11 rounded-xl bg-emerald-600 text-sm font-extrabold text-white shadow-xs transition-transform hover:bg-emerald-500 active:scale-[0.98]"
              >
                ✓ Made {current.distanceFt} ft
              </button>
              <button
                type="button"
                onClick={handleMissedClick}
                className="h-11 rounded-xl bg-rose-600 text-sm font-extrabold text-white shadow-xs transition-transform hover:bg-rose-500 active:scale-[0.98]"
              >
                ✕ Missed {current.distanceFt} ft
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-rose-200 bg-white p-2.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-navy">Leave Distance:</span>
                <span className="tnum font-extrabold text-rose-600">{leaveFt.toFixed(1)} ft</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={15}
                step={0.5}
                value={leaveFt}
                onChange={(e) => setLeaveFt(Number(e.target.value))}
                className="w-full accent-rose-600 cursor-pointer"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPickingLeave(false)}
                  className="flex-1 rounded-lg border py-1.5 text-xs font-bold text-slate-ink"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => advanceWithResult(current, false, leaveFt)}
                  className="flex-1 rounded-lg bg-rose-600 py-1.5 text-xs font-extrabold text-white"
                >
                  Confirm Miss
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
