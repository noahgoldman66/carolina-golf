import React, { useState } from "react";
import { Dices, RotateCcw } from "lucide-react";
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
  onTotal: (totalSg: number, shots: number) => void;
  onLogPutt?: (prompt: GeneratedPuttPrompt, made: boolean, leaveFt?: number) => void;
}

const SLOPES: PuttSlope[] = ["Uphill", "Downhill", "Flat"];
const BREAK_AMOUNTS: PuttBreakAmount[] = ["Straight", "1%", "2%", "3%"];

function rollPutt(minFt: number, maxFt: number): GeneratedPuttPrompt {
  const distanceFt = Math.floor(Math.random() * (maxFt - minFt + 1)) + minFt;
  const slope = SLOPES[Math.floor(Math.random() * SLOPES.length)];
  const breakAmount = BREAK_AMOUNTS[Math.floor(Math.random() * BREAK_AMOUNTS.length)];
  return {
    distanceFt,
    slope,
    breakAmount,
  };
}

export const RandomSGPuttTracker: React.FC<RandomSGPuttTrackerProps> = ({
  minFt,
  maxFt,
  onTotal,
  onLogPutt,
}) => {
  const [current, setCurrent] = useState<GeneratedPuttPrompt>(() => rollPutt(minFt, maxFt));
  const [history, setHistory] = useState<{ prompt: GeneratedPuttPrompt; made: boolean; sg: number }[]>([]);
  const [pickingLeave, setPickingLeave] = useState<boolean>(false);
  const [leaveFt, setLeaveFt] = useState<number>(2);

  const totalSg = Number(history.reduce((sum, item) => sum + item.sg, 0).toFixed(2));
  const madeCount = history.filter((h) => h.made).length;

  const generateNext = () => {
    setPickingLeave(false);
    setCurrent(rollPutt(minFt, maxFt));
  };

  const recordOutcome = (made: boolean, leave = 0) => {
    const sg = calculatePuttStrokesGained(current.distanceFt, made, made ? 0 : leave);
    const updated = [...history, { prompt: current, made, sg }];
    const nextTotal = Number(updated.reduce((sum, item) => sum + item.sg, 0).toFixed(2));
    setHistory(updated);
    onTotal(nextTotal, updated.length);
    onLogPutt?.(current, made, made ? 0 : leave);
    setPickingLeave(false);
    setLeaveFt(2);
    setCurrent(rollPutt(minFt, maxFt));
  };

  const handleReset = () => {
    setHistory([]);
    setPickingLeave(false);
    onTotal(0, 0);
    setCurrent(rollPutt(minFt, maxFt));
  };

  return (
    <div className="rounded-2xl border-2 border-carolina bg-[#EBF4FA] p-3.5 space-y-3">
      {/* Header + Live Session SG */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#1e5f8e]">
            Target Putt ({minFt}–{maxFt} ft)
          </p>
          <p className="text-xs font-semibold text-slate-ink">
            {history.length} putts ({madeCount} made)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={cn(
              "tnum rounded-xl px-3 py-1 text-sm font-black border",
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
              className="flex size-8 items-center justify-center rounded-lg bg-white border text-slate-ink hover:text-navy"
            >
              <RotateCcw className="size-4" />
            </button>
          )}
        </div>
      </div>

      {/* Generated Putt Callout Card */}
      <div className="rounded-xl bg-navy p-3 text-white shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="grid grid-cols-3 gap-2 flex-1 text-center">
            <div className="rounded-lg bg-white/10 px-2 py-1.5">
              <span className="block text-[10px] uppercase tracking-wider text-carolina font-bold">Length</span>
              <span className="tnum text-lg font-black">{current.distanceFt} ft</span>
            </div>
            <div className="rounded-lg bg-white/10 px-2 py-1.5">
              <span className="block text-[10px] uppercase tracking-wider text-carolina font-bold">Slope</span>
              <span className="text-sm font-extrabold">{current.slope}</span>
            </div>
            <div className="rounded-lg bg-white/10 px-2 py-1.5">
              <span className="block text-[10px] uppercase tracking-wider text-carolina font-bold">Break</span>
              <span className="text-sm font-extrabold">{current.breakAmount}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={generateNext}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl bg-carolina px-3 py-2 text-[11px] font-extrabold text-white transition-transform hover:bg-[#3a8bc2] active:scale-95"
          >
            <Dices className="size-4" />
            Generate Putt
          </button>
        </div>
      </div>

      {/* Action Buttons: Made / Missed */}
      {!pickingLeave ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => recordOutcome(true)}
            className="h-11 rounded-xl bg-emerald-600 text-sm font-extrabold text-white shadow-xs transition-transform hover:bg-emerald-500 active:scale-[0.98]"
          >
            ✓ Made {current.distanceFt} ft
          </button>
          <button
            type="button"
            onClick={() => setPickingLeave(true)}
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
              onClick={() => recordOutcome(false, leaveFt)}
              className="flex-1 rounded-lg bg-rose-600 py-1.5 text-xs font-extrabold text-white"
            >
              Confirm Miss
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
