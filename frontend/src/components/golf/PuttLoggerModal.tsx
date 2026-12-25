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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2">
      <div className="w-full max-w-md rounded-xl bg-slate-900 border border-slate-700 p-3 text-white shadow-2xl text-xs">
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-800">
          <div className="grid grid-cols-2 gap-1 bg-slate-800 p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => setMade(true)}
              className={`px-3 py-1 rounded-md font-bold transition ${
                made ? 'bg-emerald-600 text-white' : 'text-slate-400'
              }`}
            >
              Made
            </button>
            <button
              type="button"
              onClick={() => setMade(false)}
              className={`px-3 py-1 rounded-md font-bold transition ${
                !made ? 'bg-rose-600 text-white' : 'text-slate-400'
              }`}
            >
              Missed
            </button>
          </div>

          <div className="flex items-center gap-1">
            <input
              type="text"
              inputMode="decimal"
              value={distanceInput}
              onChange={(e) => setDistanceInput(e.target.value.replace(/[^0-9.]/g, ''))}
              placeholder="ft"
              className="w-14 rounded-md bg-slate-800 border border-slate-600 px-2 py-1 text-center text-sm font-bold text-white focus:border-sky-400 focus:outline-none"
            />
            <span className="text-slate-400 font-semibold">ft</span>
          </div>

          <span
            className={`px-2 py-1 rounded font-bold tabular-nums ${
              sgPreview >= 0
                ? 'bg-emerald-950 text-emerald-400 border border-emerald-700'
                : 'bg-rose-950 text-rose-400 border border-rose-700'
            }`}
          >
            SG {sgPreview >= 0 ? `+${sgPreview.toFixed(2)}` : sgPreview.toFixed(2)}
          </span>
        </div>
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">Slope</label>
              <div className="grid grid-cols-3 gap-1">
                {(['Uphill', 'Flat', 'Downhill'] as PuttSlope[]).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setSlope(item)}
                    className={`py-1 rounded text-[11px] font-medium border ${
                      slope === item ? 'bg-sky-600 border-sky-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">Break Dir</label>
              <div className="grid grid-cols-3 gap-1">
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
                    className={`py-1 rounded text-[11px] font-medium border ${
                      breakDirection === dir.id ? 'bg-sky-600 border-sky-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    {dir.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">Break Amount</label>
            <div className="grid grid-cols-4 gap-1">
              {BREAK_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    setBreakAmount(amt);
                    if (amt === 'Straight') setBreakDirection('Straight');
                    else if (breakDirection === 'Straight') setBreakDirection('Left-to-Right');
                  }}
                  className={`py-1 rounded font-semibold border ${
                    breakAmount === amt ? 'bg-sky-600 border-sky-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  {amt}
                </button>
              ))}
            </div>
          </div>

          {!made && (
            <div className="space-y-2 border-t border-slate-800 pt-2">
              <div className="grid grid-cols-12 gap-2 items-center">
                <div className="col-span-7">
                  <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">Miss Location</label>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'Long / Left', label: 'Long/L' },
                        { id: 'Long', label: 'Long' },
                        { id: 'Long / Right', label: 'Long/R' },
                        { id: 'Left', label: 'Left' },
                        'HOLE',
                        { id: 'Right', label: 'Right' },
                        { id: 'Short / Left', label: 'Short/L' },
                        { id: 'Short', label: 'Short' },
                        { id: 'Short / Right', label: 'Short/R' },
                      ] as const
                    ).map((cell) =>
                      cell === 'HOLE' ? (
                        <div
                          key="HOLE"
                          className="flex items-center justify-center rounded bg-slate-950 border border-slate-800 text-[10px] text-slate-500 font-bold py-1"
                        >
                          HOLE
                        </div>
                      ) : (
                        <button
                          key={cell.id}
                          type="button"
                          onClick={() => setMissZone(cell.id)}
                          className={`py-1 px-0.5 rounded text-[10px] font-medium border ${
                            missZone === cell.id ? 'bg-rose-600 border-rose-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'
                          }`}
                        >
                          {cell.label}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="col-span-5">
                  <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                    Leave: <span className="text-white font-bold">{leaveDistanceFt.toFixed(1)} ft</span>
                  </label>
                  <input
                    type="range"
                    min={0.5}
                    max={15}
                    step={0.5}
                    value={leaveDistanceFt}
                    onChange={(e) => setLeaveDistanceFt(Number(e.target.value))}
                    className="w-full accent-sky-500 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 mt-0.5">
                    <span>0.5 ft</span>
                    <span>15 ft</span>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">Read Error</label>
                <div className="grid grid-cols-4 gap-1">
                  {READ_ERRORS.map((err) => (
                    <button
                      key={err.id}
                      type="button"
                      onClick={() => setReadError(err.id)}
                      className={`py-1 px-1 rounded text-[10px] font-medium border truncate ${
                        readError === err.id ? 'bg-amber-600 border-amber-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {err.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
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
                        className={`py-1 rounded font-semibold border ${
                          active ? 'bg-purple-600 border-purple-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'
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

          <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg font-medium bg-slate-800 text-slate-300 hover:bg-slate-700"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-3 py-1.5 rounded-lg font-bold bg-emerald-600 text-white hover:bg-emerald-500"
            >
              Save Putt
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
