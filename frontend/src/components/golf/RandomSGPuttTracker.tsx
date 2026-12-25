import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { RefreshCw, Check, X, RotateCcw } from 'lucide-react';
import { PuttSlope, PuttBreakAmount, PuttBreakDirection } from '@/lib/golf';

export interface RolledPuttPrompt {
  distance: number;
  slope: PuttSlope;
  slopeShort: 'Up' | 'Down' | 'Flat';
  breakAmount: PuttBreakAmount;
  breakDirection: PuttBreakDirection;
  breakDirShort: 'L→R' | 'R→L' | '';
}

interface RandomSGPuttTrackerProps {
  drillName: string;
  minDist: number;
  maxDist: number;
  onLogPuttRequest: (prompt: RolledPuttPrompt, isMade: boolean) => void;
  holesCompleted: number;
  totalHoles: number;
  onChangeTotalHoles: (holes: number) => void;
  totalSg: number;
  onResetSession: () => void;
}

const SLOPES: { label: 'Up' | 'Down' | 'Flat'; value: PuttSlope }[] = [
  { label: 'Up', value: 'uphill' },
  { label: 'Down', value: 'downhill' },
  { label: 'Flat', value: 'flat' },
];

const BREAK_AMOUNTS: PuttBreakAmount[] = ['Straight', '1%', '2%', '3%'];

const BREAK_DIRECTIONS: { short: 'L→R' | 'R→L'; value: PuttBreakDirection }[] = [
  { short: 'L→R', value: 'left-to-right' },
  { short: 'R→L', value: 'right-to-left' },
];

function rollPutt(minDist: number, maxDist: number): RolledPuttPrompt {
  const distance = Math.floor(Math.random() * (maxDist - minDist + 1)) + minDist;
  const slopeObj = SLOPES[Math.floor(Math.random() * SLOPES.length)];
  const breakAmount = BREAK_AMOUNTS[Math.floor(Math.random() * BREAK_AMOUNTS.length)];

  if (breakAmount === 'Straight') {
    return {
      distance,
      slope: slopeObj.value,
      slopeShort: slopeObj.label,
      breakAmount,
      breakDirection: 'straight',
      breakDirShort: '',
    };
  }

  const dirObj = BREAK_DIRECTIONS[Math.floor(Math.random() * BREAK_DIRECTIONS.length)];
  return {
    distance,
    slope: slopeObj.value,
    slopeShort: slopeObj.label,
    breakAmount,
    breakDirection: dirObj.value,
    breakDirShort: dirObj.short,
  };
}

export const RandomSGPuttTracker: React.FC<RandomSGPuttTrackerProps> = ({
  minDist,
  maxDist,
  onLogPuttRequest,
  holesCompleted,
  totalHoles,
  onChangeTotalHoles,
  totalSg,
  onResetSession,
}) => {
  const [currentPutt, setCurrentPutt] = useState<RolledPuttPrompt>(() =>
    rollPutt(minDist, maxDist)
  );

  const reroll = () => {
    setCurrentPutt(rollPutt(minDist, maxDist));
  };

  const isComplete = holesCompleted >= totalHoles;
  const formattedSg = `${totalSg >= 0 ? '+' : ''}${totalSg.toFixed(2)}`;

  // Expose reroll to parent via custom event after a putt is saved
  React.useEffect(() => {
    const handlePuttSaved = () => {
      setCurrentPutt(rollPutt(minDist, maxDist));
    };
    window.addEventListener('random-sg-putt-saved', handlePuttSaved);
    return () => window.removeEventListener('random-sg-putt-saved', handlePuttSaved);
  }, [minDist, maxDist]);

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
      {/* Header Row: Hole Selector + Live SG */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-lg bg-slate-200/80 p-0.5">
            {[9, 18].map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => onChangeTotalHoles(h)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition ${
                  totalHoles === h
                    ? 'bg-[#13294B] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {h}H
              </button>
            ))}
          </div>
          <span className="text-xs font-semibold text-slate-600">
            Hole {Math.min(holesCompleted + 1, totalHoles)}/{totalHoles}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className={`font-mono text-xs font-bold ${
              totalSg >= 0
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            SG: {formattedSg}
          </Badge>
          {holesCompleted > 0 && (
            <button
              type="button"
              onClick={onResetSession}
              title="Reset Session"
              className="p-1 text-slate-400 hover:text-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Prompt Card */}
      {!isComplete ? (
        <>
          <div className="flex items-center justify-between rounded-lg bg-white border border-slate-200 px-3.5 py-3 shadow-sm">
            <div className="flex items-baseline gap-2.5 min-w-0">
              <span className="text-3xl font-extrabold tracking-tight text-[#13294B] whitespace-nowrap">
                {currentPutt.distance} ft
              </span>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700 whitespace-nowrap">
                  {currentPutt.slopeShort}
                </span>
                <span className="inline-flex items-center rounded-md bg-[#4B9CD3]/15 px-2 py-0.5 text-xs font-bold text-[#13294B] whitespace-nowrap">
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
              className="h-8 w-8 shrink-0 text-slate-400 hover:text-[#13294B]"
              title="Re-roll putt"
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              onClick={() => onLogPuttRequest(currentPutt, true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold h-10"
            >
              <Check className="h-4 w-4 mr-1.5" />
              Made
            </Button>
            <Button
              type="button"
              onClick={() => onLogPuttRequest(currentPutt, false)}
              variant="outline"
              className="border-rose-200 bg-rose-50/60 hover:bg-rose-100 text-rose-700 font-semibold h-10"
            >
              <X className="h-4 w-4 mr-1.5" />
              Missed
            </Button>
          </div>
        </>
      ) : (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-center space-y-1">
          <p className="text-sm font-bold text-emerald-900">
            {totalHoles}-Hole Round Complete ({formattedSg} SG)
          </p>
          <p className="text-xs text-emerald-700">
            Click Save Score below to post your total Strokes Gained.
          </p>
        </div>
      )}
    </div>
  );
};
