import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { RefreshCw, Check, X, RotateCcw } from 'lucide-react';
import { calculatePuttStrokesGained } from '@/lib/golf';

export type RandomPuttSlope = 'Uphill' | 'Downhill' | 'Flat';
export type RandomPuttBreakAmount = 'Straight' | '1%' | '2%' | '3%';
export type RandomPuttBreakDirection = 'Left-to-Right' | 'Right-to-Left' | 'Straight';

export interface RolledPuttPrompt {
  distanceFt: number;
  slope: RandomPuttSlope;
  slopeShort: 'Up' | 'Dwn' | 'Flat';
  breakAmount: RandomPuttBreakAmount;
  breakDirection: RandomPuttBreakDirection;
  breakDirShort: 'L→R' | 'R→L' | '';
}

export interface RandomSgCompletionPayload {
  seq: number;
  distanceFt: number;
  made: boolean;
  leaveFt: number;
  slope: RandomPuttSlope;
  breakAmount: RandomPuttBreakAmount;
  breakDirection: RandomPuttBreakDirection;
}

interface RandomSGPuttTrackerProps {
  minFt: number;
  maxFt: number;
  detailedLogging: boolean;
  externalCompletion: RandomSgCompletionPayload | null;
  onRequestDetailedPutt: (prompt: RolledPuttPrompt, made: boolean) => void;
  onTotal: (totalSg: number, holesCompleted: number) => void;
  onLogPutt: (prompt: RolledPuttPrompt, made: boolean, leaveFt?: number) => void;
}

const SLOPES: { label: 'Up' | 'Dwn' | 'Flat'; value: RandomPuttSlope }[] = [
  { label: 'Up', value: 'Uphill' },
  { label: 'Dwn', value: 'Downhill' },
  { label: 'Flat', value: 'Flat' },
];

const BREAK_DIRECTIONS: { short: 'L→R' | 'R→L'; value: RandomPuttBreakDirection }[] = [
  { short: 'L→R', value: 'Left-to-Right' },
  { short: 'R→L', value: 'Right-to-Left' },
];

function rollWeightedBreakAmount(): RandomPuttBreakAmount {
  const r = Math.random();
  if (r < 0.15) return 'Straight';
  if (r < 0.50) return '1%';
  if (r < 0.85) return '2%';
  return '3%';
}

function rollPutt(minFt: number, maxFt: number): RolledPuttPrompt {
  const distanceFt = Math.floor(Math.random() * (maxFt - minFt + 1)) + minFt;
  const slopeObj = SLOPES[Math.floor(Math.random() * SLOPES.length)];
  const breakAmount = rollWeightedBreakAmount();

  if (breakAmount === 'Straight') {
    return {
      distanceFt,
      slope: slopeObj.value,
      slopeShort: slopeObj.label,
      breakAmount,
      breakDirection: 'Straight',
      breakDirShort: '',
    };
  }

  const dirObj = BREAK_DIRECTIONS[Math.floor(Math.random() * BREAK_DIRECTIONS.length)];
  return {
    distanceFt,
    slope: slopeObj.value,
    slopeShort: slopeObj.label,
    breakAmount,
    breakDirection: dirObj.value,
    breakDirShort: dirObj.short,
  };
}

export const RandomSGPuttTracker: React.FC<RandomSGPuttTrackerProps> = ({
  minFt,
  maxFt,
  detailedLogging,
  externalCompletion,
  onRequestDetailedPutt,
  onTotal,
  onLogPutt,
}) => {
  const [totalHoles, setTotalHoles] = useState<number>(18);
  const [holesCompleted, setHolesCompleted] = useState<number>(0);
  const [totalSg, setTotalSg] = useState<number>(0);
  const [lastProcessedSeq, setLastProcessedSeq] = useState<number>(0);
  const [quickMissMode, setQuickMissMode] = useState<boolean>(false);
  const [quickLeaveFt, setQuickLeaveFt] = useState<string>('2');
  const [currentPutt, setCurrentPutt] = useState<RolledPuttPrompt>(() =>
    rollPutt(minFt, maxFt)
  );

  // Reset if drill range changes
  useEffect(() => {
    setHolesCompleted(0);
    setTotalSg(0);
    setQuickMissMode(false);
    setCurrentPutt(rollPutt(minFt, maxFt));
    onTotal(0, 0);
  }, [minFt, maxFt, onTotal]);

  // Handle completion coming back from PuttLoggerModal
  useEffect(() => {
    if (!externalCompletion) return;
    if (externalCompletion.seq <= lastProcessedSeq) return;

    setLastProcessedSeq(externalCompletion.seq);
    const puttSg = calculatePuttStrokesGained(
      externalCompletion.distanceFt,
      externalCompletion.made,
      externalCompletion.made ? 0 : externalCompletion.leaveFt
    );

    const nextHoles = holesCompleted + 1;
    const nextSg = Math.round((totalSg + puttSg) * 100) / 100;

    setHolesCompleted(nextHoles);
    setTotalSg(nextSg);
    setQuickMissMode(false);
    onTotal(nextSg, nextHoles);

    if (nextHoles < totalHoles) {
      setCurrentPutt(rollPutt(minFt, maxFt));
    }
  }, [
    externalCompletion,
    lastProcessedSeq,
    holesCompleted,
    totalSg,
    totalHoles,
    minFt,
    maxFt,
    onTotal,
  ]);

  const reroll = useCallback(() => {
    setQuickMissMode(false);
    setCurrentPutt(rollPutt(minFt, maxFt));
  }, [minFt, maxFt]);

  const handleResetSession = () => {
    setHolesCompleted(0);
    setTotalSg(0);
    setQuickMissMode(false);
    setCurrentPutt(rollPutt(minFt, maxFt));
    onTotal(0, 0);
  };

  const handleChangeTotalHoles = (newTotal: number) => {
    setTotalHoles(newTotal);
    if (holesCompleted > newTotal) {
      setHolesCompleted(0);
      setTotalSg(0);
      onTotal(0, 0);
    }
  };

  const recordQuickPutt = (made: boolean, leaveFt = 0) => {
    const puttSg = calculatePuttStrokesGained(currentPutt.distanceFt, made, made ? 0 : leaveFt);
    const nextHoles = holesCompleted + 1;
    const nextSg = Math.round((totalSg + puttSg) * 100) / 100;

    onLogPutt(currentPutt, made, made ? undefined : leaveFt);
    setHolesCompleted(nextHoles);
    setTotalSg(nextSg);
    setQuickMissMode(false);
    onTotal(nextSg, nextHoles);

    if (nextHoles < totalHoles) {
      setCurrentPutt(rollPutt(minFt, maxFt));
    }
  };

  const handleMadeClick = () => {
    if (detailedLogging) {
      onRequestDetailedPutt(currentPutt, true);
    } else {
      recordQuickPutt(true, 0);
    }
  };

  const handleMissedClick = () => {
    if (detailedLogging) {
      onRequestDetailedPutt(currentPutt, false);
    } else {
      setQuickLeaveFt('2');
      setQuickMissMode(true);
    }
  };
  const isComplete = holesCompleted >= totalHoles;
  const formattedSg = `${totalSg >= 0 ? '+' : ''}${totalSg.toFixed(2)}`;

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3 dark:border-[#24456F] dark:bg-[#0E213D]">
      {/* Header Row: Hole Selector + Live SG */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-lg bg-slate-200/80 p-0.5 dark:bg-[#19355E]">
            {[9, 18].map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => handleChangeTotalHoles(h)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition ${
                  totalHoles === h
                    ? 'bg-[#13294B] text-white shadow-sm dark:bg-carolina'
                    : 'text-slate-600 hover:text-slate-900 dark:text-[#B4C7DC] dark:hover:text-white'
                }`}
              >
                {h}H
              </button>
            ))}
          </div>
          <span className="text-xs font-semibold text-slate-600 dark:text-[#B4C7DC]">
            Hole {Math.min(holesCompleted + 1, totalHoles)}/{totalHoles}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className={`font-mono text-xs font-bold ${
              totalSg >= 0
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-300'
            }`}
          >
            SG: {formattedSg}
          </Badge>
          {holesCompleted > 0 && (
            <button
              type="button"
              onClick={handleResetSession}
              title="Reset Session"
              className="p-1 text-slate-400 hover:text-slate-700 dark:text-slate-300 dark:hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Prompt Card */}
      {!isComplete ? (
        <>
          <div className="flex items-center justify-between gap-1.5 rounded-lg bg-white border border-slate-200 px-3 py-3 shadow-sm dark:border-[#2B5282] dark:bg-[#13294B]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-3xl font-extrabold tracking-tight text-[#13294B] whitespace-nowrap dark:text-white">
                {currentPutt.distanceFt} ft
              </span>

              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 text-sm font-extrabold text-slate-800 whitespace-nowrap dark:bg-[#19355E] dark:text-[#F4F7FA]">
                  {currentPutt.slopeShort}
                </span>
                <span className="inline-flex items-center rounded-lg bg-[#4B9CD3]/15 px-2.5 py-1 text-sm font-extrabold text-[#13294B] whitespace-nowrap dark:bg-carolina/25 dark:text-[#7CC2F2]">
                  {currentPutt.breakAmount === 'Straight'
                    ? 'Straight'
                    : `${currentPutt.breakAmount} ${currentPutt.breakDirShort}`}
                </span>
              </div>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={reroll}
              className="h-8 w-8 shrink-0 text-slate-400 hover:text-[#13294B] dark:text-slate-300 dark:hover:text-white"
              title="Re-roll putt"
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>

          {/* Quick Leave Distance Prompt (when Detail toggle is OFF) */}
          {quickMissMode ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-2.5 space-y-2 dark:border-rose-800 dark:bg-rose-950/60">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-rose-900 dark:text-rose-200">Leave distance (ft):</span>
                <div className="flex items-center gap-1">
                  {['1', '2', '3', '5', '8'].map((ft) => (
                    <button
                      key={ft}
                      type="button"
                      onClick={() => setQuickLeaveFt(ft)}
                      className={`px-2 py-1 text-xs font-bold rounded ${
                        quickLeaveFt === ft
                          ? 'bg-rose-700 text-white'
                          : 'bg-white text-rose-800 border border-rose-200 dark:border-rose-700 dark:bg-[#13294B] dark:text-rose-200'
                      }`}
                    >
                      {ft}ft
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => recordQuickPutt(false, parseFloat(quickLeaveFt) || 2)}
                  className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-bold h-9"
                >
                  Confirm Miss ({quickLeaveFt} ft leave)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setQuickMissMode(false)}
                  className="h-9 text-xs text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <Button
                type="button"
                onClick={handleMadeClick}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold h-11 text-sm shadow-xs"
              >
                <Check className="h-4 w-4 mr-1.5 stroke-[2.5]" />
                Made
              </Button>
              <Button
                type="button"
                onClick={handleMissedClick}
                className="border-2 border-rose-500/70 bg-rose-600/15 hover:bg-rose-600/25 text-rose-700 font-extrabold h-11 text-sm shadow-xs dark:border-rose-500 dark:bg-rose-600/30 dark:text-rose-100 dark:hover:bg-rose-600/45"
              >
                <X className="h-4 w-4 mr-1.5 stroke-[2.5]" />
                Missed
              </Button>
            </div>
          )}
        </>
      ) : (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-center space-y-1 dark:border-emerald-700 dark:bg-emerald-950/60">
          <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
            {totalHoles}-Hole Round Complete ({formattedSg} SG)
          </p>
          <p className="text-xs text-emerald-700 dark:text-emerald-300">
            Click Submit Score below to post your total Strokes Gained.
          </p>
        </div>
      )}
    </div>
  );
};
