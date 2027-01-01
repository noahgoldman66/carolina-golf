import React, { useEffect, useState } from 'react';
import {
  type BreakAmount,
  type BreakDirection,
  calculatePuttStrokesGained,
  type DetailedPuttLog,
  type ExecutionError,
  type MissZone,
  type PuttSlope,
  type ReadError,
} from '../../lib/golf';

interface PuttLoggerModalProps {
  isOpen: boolean;
  drillId: string;
  drillName: string;
  distanceFt: number;
  initialMade?: boolean;
  initialSlope?: PuttSlope;
  initialBreakAmount?: BreakAmount;
  initialBreakDirection?: BreakDirection;
  onSave: (log: DetailedPuttLog) => void;
  onClose: () => void;
}

const READ_ERRORS: { id: ReadError; label: string }[] = [
  { id: 'Good Read', label: 'Good Read' },
  { id: 'Under-read', label: 'Under-Read' },
  { id: 'Over-read', label: 'Over-Read' },
  { id: 'Misread Speed', label: 'Misread Speed' },
];

const EXECUTION_ERRORS: ExecutionError[] = ['Aim', 'Stroke', 'Speed'];
const BREAK_AMOUNTS: BreakAmount[] = ['Straight', '1%', '2%', '3%'];
const QUICK_LEAVE_DISTANCES = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5];

export const PuttLoggerModal: React.FC<PuttLoggerModalProps> = ({
  isOpen,
  drillId,
  drillName,
  distanceFt,
  initialMade = true,
  initialSlope = 'Flat',
  initialBreakAmount = 'Straight',
  initialBreakDirection,
  onSave,
  onClose,
}) => {
  const resolveBreakDirection = (
    amt: BreakAmount,
    dir?: BreakDirection
  ): BreakDirection => {
    if (amt === 'Straight') return 'Straight';
    if (dir && dir !== 'Straight') return dir;
    return 'Left-to-Right';
  };

  const [made, setMade] = useState<boolean>(initialMade);
  const [distanceInput, setDistanceInput] = useState<string>(String(distanceFt || 10));
  const [slope, setSlope] = useState<PuttSlope>(initialSlope);
  const [breakDirection, setBreakDirection] = useState<BreakDirection>(() =>
    resolveBreakDirection(initialBreakAmount, initialBreakDirection)
  );
  const [breakAmount, setBreakAmount] = useState<BreakAmount>(initialBreakAmount);
  const [missZone, setMissZone] = useState<MissZone>('Short');
  const [leaveDistanceFt, setLeaveDistanceFt] = useState<number>(1.5);
  const [readError, setReadError] = useState<ReadError>('Good Read');
  const [executionErrors, setExecutionErrors] = useState<ExecutionError[]>([]);

  useEffect(() => {
    if (isOpen) {
      setMade(initialMade);
      setDistanceInput(distanceFt ? String(distanceFt) : '');
      setSlope(initialSlope);
      setBreakAmount(initialBreakAmount);
      setBreakDirection(resolveBreakDirection(initialBreakAmount, initialBreakDirection));
      setExecutionErrors([]);
      setReadError('Good Read');
      setLeaveDistanceFt(1.5);
    }
  }, [initialMade, isOpen, distanceFt, initialSlope, initialBreakAmount, initialBreakDirection]);

  if (!isOpen) return null;

  const parsedDistance = Math.max(1, Math.min(100, Number(distanceInput) || 1));
  const sgPreview = calculatePuttStrokesGained(parsedDistance, made, made ? 0 : leaveDistanceFt);

  const toggleExecutionError = (err: ExecutionError) => {
    setExecutionErrors((prev) =>
      prev.includes(err) ? prev.filter((item) => item !== err) : [...prev, err]
    );
  };

  const handleSave = () => {
    const finalDist = Math.max(1, Math.min(100, Number(distanceInput) || 1));
    const strokesGained = calculatePuttStrokesGained(finalDist, made, made ? 0 : leaveDistanceFt);
    const log: DetailedPuttLog = {
      id: crypto.randomUUID(),
      drillId,
      drillName,
      timestamp: new Date().toISOString(),
      distanceFt: finalDist,
      made,
      slope,
      breakDirection,
      breakAmount,
      strokesGained,
      ...(made ? {} : { missLocation: missZone, leaveDistanceFt, readError, executionErrors }),
    };
    onSave(log);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 p-4 text-white shadow-2xl text-xs my-auto">
        {/* Top Header: Made/Missed Toggle + Distance Input + Live SG Pill */}
        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-800">
          <div className="grid grid-cols-2 gap-1 bg-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setMade(true)}
              className={`h-9 px-3.5 rounded-lg text-xs font-extrabold transition ${
                made ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-300 hover:text-white'
              }`}
            >
              Made
            </button>
            <button
              type="button"
              onClick={() => setMade(false)}
              className={`h-9 px-3.5 rounded-lg text-xs font-extrabold transition ${
                !made ? 'bg-rose-600 text-white shadow-xs' : 'text-slate-300 hover:text-white'
              }`}
            >
              Missed
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              inputMode="decimal"
              value={distanceInput}
              onChange={(e) => setDistanceInput(e.target.value.replace(/[^0-9.]/g, ''))}
              placeholder="ft"
              className="h-9 w-16 rounded-lg bg-slate-800 border border-slate-600 px-2 text-center text-base font-extrabold text-white focus:border-sky-400 focus:outline-none"
            />
            <span className="text-slate-300 text-xs font-bold">ft</span>
          </div>

          <span
            className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold tabular-nums ${
              sgPreview >= 0
                ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                : 'bg-rose-950 text-rose-300 border border-rose-700'
            }`}
          >
            SG {sgPreview >= 0 ? `+${sgPreview.toFixed(2)}` : sgPreview.toFixed(2)}
          </span>
        </div>

        <div className="space-y-3">
          {/* Slope & Break Direction */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-300 mb-1.5">Slope</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['Uphill', 'Flat', 'Downhill'] as PuttSlope[]).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setSlope(item)}
                    className={`h-10 rounded-lg text-xs font-bold border transition active:scale-95 ${
                      slope === item
                        ? 'bg-sky-600 border-sky-400 text-white shadow-xs'
                        : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-300 mb-1.5">Break Dir</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'Left-to-Right', label: 'L → R' },
                    { id: 'Straight', label: 'Straight' },
                    { id: 'Right-to-Left', label: 'R → L' },
                  ] as { id: BreakDirection; label: string }[]
                ).map((dir) => (
                  <button
                    key={dir.id}
                    type="button"
                    onClick={() => {
                      setBreakDirection(dir.id);
                      if (dir.id === 'Straight') setBreakAmount('Straight');
                      else if (breakAmount === 'Straight') setBreakAmount('1%');
                    }}
                    className={`h-10 rounded-lg text-xs font-bold border transition active:scale-95 ${
                      breakDirection === dir.id
                        ? 'bg-sky-600 border-sky-400 text-white shadow-xs'
                        : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {dir.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Break Amount */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-300 mb-1.5">Break Amount</label>
            <div className="grid grid-cols-4 gap-1.5">
              {BREAK_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    setBreakAmount(amt);
                    if (amt === 'Straight') setBreakDirection('Straight');
                    else if (breakDirection === 'Straight') setBreakDirection('Left-to-Right');
                  }}
                  className={`h-10 rounded-lg text-xs font-extrabold border transition active:scale-95 ${
                    breakAmount === amt
                      ? 'bg-sky-600 border-sky-400 text-white shadow-xs'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {amt}
                </button>
              ))}
            </div>
          </div>
          {!made && (
            <div className="space-y-3 border-t border-slate-800 pt-3">
              {/* Miss Location 3x3 Grid */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-300 mb-1.5">Miss Location</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'Long / Left', label: 'Long / L' },
                      { id: 'Long', label: 'Long' },
                      { id: 'Long / Right', label: 'Long / R' },
                      { id: 'Left', label: 'Left' },
                      'HOLE',
                      { id: 'Right', label: 'Right' },
                      { id: 'Short / Left', label: 'Short / L' },
                      { id: 'Short', label: 'Short' },
                      { id: 'Short / Right', label: 'Short / R' },
                    ] as const
                  ).map((cell) =>
                    cell === 'HOLE' ? (
                      <div
                        key="HOLE"
                        className="flex h-10 items-center justify-center rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-400 font-extrabold tracking-wider"
                      >
                        HOLE
                      </div>
                    ) : (
                      <button
                        key={cell.id}
                        type="button"
                        onClick={() => setMissZone(cell.id)}
                        className={`h-10 px-1 rounded-lg text-xs font-bold border transition active:scale-95 ${
                          missZone === cell.id
                            ? 'bg-rose-600 border-rose-400 text-white shadow-xs'
                            : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        {cell.label}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Leave Distance: Quick Tap Buttons + Large Touch Slider */}
              <div className="rounded-xl bg-slate-800/60 border border-slate-700/80 p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold uppercase tracking-wide text-slate-300">
                    Leave Distance
                  </label>
                  <span className="rounded-md bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 text-sm font-extrabold text-sky-300 tabular-nums">
                    {leaveDistanceFt.toFixed(1)} ft
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-1.5">
                  {QUICK_LEAVE_DISTANCES.map((dist) => {
                    const active = Math.abs(leaveDistanceFt - dist) < 0.05;
                    return (
                      <button
                        key={dist}
                        type="button"
                        onClick={() => setLeaveDistanceFt(dist)}
                        className={`h-9 rounded-lg text-xs font-extrabold tabular-nums border transition active:scale-95 ${
                          active
                            ? 'bg-sky-500 border-sky-300 text-slate-950 shadow-xs'
                            : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {dist} ft
                      </button>
                    );
                  })}
                </div>

                <div className="pt-1">
                  <input
                    type="range"
                    min={0.5}
                    max={15}
                    step={0.5}
                    value={leaveDistanceFt}
                    onChange={(e) => setLeaveDistanceFt(Number(e.target.value))}
                    className="h-3 w-full cursor-pointer appearance-none rounded-full bg-slate-700 accent-sky-400 [&::-webkit-slider-thumb]:size-6 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-sky-400 [&::-webkit-slider-thumb]:shadow-md [&::-moz-range-thumb]:size-6 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-sky-400"
                  />
                  <div className="flex justify-between text-[10px] font-semibold text-slate-400 mt-1">
                    <span>0.5 ft</span>
                    <span>Drag for 5–15 ft</span>
                    <span>15 ft</span>
                  </div>
                </div>
              </div>

              {/* Read Error */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-300 mb-1.5">Read Error</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {READ_ERRORS.map((err) => (
                    <button
                      key={err.id}
                      type="button"
                      onClick={() => setReadError(err.id)}
                      className={`h-10 px-2 rounded-lg text-xs font-bold border transition active:scale-95 ${
                        readError === err.id
                          ? 'bg-amber-600 border-amber-400 text-white shadow-xs'
                          : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {err.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Execution Errors */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-300 mb-1.5">
                  Execution Errors (Multi-Select)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {EXECUTION_ERRORS.map((err) => {
                    const active = executionErrors.includes(err);
                    return (
                      <button
                        key={err}
                        type="button"
                        onClick={() => toggleExecutionError(err)}
                        className={`h-10 rounded-lg text-xs font-extrabold border transition active:scale-95 ${
                          active
                            ? 'bg-purple-600 border-purple-400 text-white shadow-xs'
                            : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        {err}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Footer Action Buttons */}
          <div className="grid grid-cols-[1fr_2fr] gap-2 border-t border-slate-800 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="h-11 rounded-xl text-xs font-bold bg-slate-800 text-slate-200 hover:bg-slate-700 active:scale-95"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="h-11 rounded-xl text-sm font-extrabold bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm active:scale-95"
            >
              Save Putt
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
