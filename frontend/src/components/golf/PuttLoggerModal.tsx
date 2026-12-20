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
  onSave: (log: DetailedPuttLog) => void;
  onClose: () => void;
}

const MISS_ZONES: { id: MissZone; label: string }[] = [
  { id: 'high-long', label: 'High / Long' },
  { id: 'long', label: 'Dead Long' },
  { id: 'low-long', label: 'Low / Long' },
  { id: 'high', label: 'High (Pro Side)' },
  { id: 'low', label: 'Low (Am Side)' },
  { id: 'high-short', label: 'High / Short' },
  { id: 'short', label: 'Dead Short' },
  { id: 'low-short', label: 'Low / Short' },
];

const READ_ERRORS: { id: ReadError; label: string }[] = [
  { id: 'none', label: 'Good Read' },
  { id: 'under-read', label: 'Under-Read' },
  { id: 'over-read', label: 'Over-Read' },
  { id: 'misread-speed-uphill', label: 'Misread Uphill Speed' },
  { id: 'misread-speed-downhill', label: 'Misread Downhill Speed' },
];

const EXECUTION_ERRORS: { id: ExecutionError; label: string }[] = [
  { id: 'pushed', label: 'Pushed (Right)' },
  { id: 'pulled', label: 'Pulled (Left)' },
  { id: 'decelerated', label: 'Decelerated' },
  { id: 'hit-too-firm', label: 'Hit Too Firm' },
  { id: 'off-center-hit', label: 'Off-Center Strike' },
];

export const PuttLoggerModal: React.FC<PuttLoggerModalProps> = ({
  isOpen,
  drillId,
  drillName,
  distanceFt,
  initialMade = true,
  onSave,
  onClose,
}) => {
  const [made, setMade] = useState<boolean>(initialMade);
  const [editedDistanceFt, setEditedDistanceFt] = useState<number>(distanceFt || 10);
  const [slope, setSlope] = useState<PuttSlope>('flat');
  const [breakDirection, setBreakDirection] = useState<BreakDirection>('straight');
  const [breakAmount, setBreakAmount] = useState<BreakAmount>('none');
  const [missZone, setMissZone] = useState<MissZone>('high-long');
  const [leaveDistanceFt, setLeaveDistanceFt] = useState<number>(2);
  const [readError, setReadError] = useState<ReadError>('none');
  const [executionErrors, setExecutionErrors] = useState<ExecutionError[]>([]);

  useEffect(() => {
    setMade(initialMade);
    setEditedDistanceFt(distanceFt || 10);
  }, [initialMade, isOpen, distanceFt]);

  if (!isOpen) return null;

  const toggleExecutionError = (err: ExecutionError) => {
    setExecutionErrors((prev) =>
      prev.includes(err) ? prev.filter((item) => item !== err) : [...prev, err]
    );
  };

  const handleSave = () => {
    const strokesGained = calculatePuttStrokesGained(editedDistanceFt, made, made ? 0 : leaveDistanceFt);
    const log: DetailedPuttLog = {
      id: crypto.randomUUID(),
      drillId,
      drillName,
      timestamp: new Date().toISOString(),
      distanceFt: editedDistanceFt,
      made,
      slope,
      breakDirection,
      breakAmount,
      strokesGained,
      ...(made ? {} : { missZone, leaveDistanceFt, readError, executionErrors }),
    };
    onSave(log);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md rounded-xl bg-slate-900 border border-slate-700 p-5 text-white shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="border-b border-slate-800 pb-3 mb-4">
          <h3 className="text-lg font-bold">Log Putt Details</h3>
          <p className="text-xs text-slate-400">{editedDistanceFt} ft • {drillName}</p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
              Putt Distance (ft)
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={editedDistanceFt}
              onChange={(e) => setEditedDistanceFt(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
              className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm font-bold text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">Result</label>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setMade(true)} className={`py-2.5 rounded-lg text-sm font-bold border ${made ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-400'}`}>
                Made
              </button>
              <button type="button" onClick={() => setMade(false)} className={`py-2.5 rounded-lg text-sm font-bold border ${!made ? 'bg-rose-600 border-rose-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-400'}`}>
                Missed
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">Slope</label>
            <div className="grid grid-cols-3 gap-2">
              {(['uphill', 'flat', 'downhill'] as PuttSlope[]).map((item) => (
                <button key={item} type="button" onClick={() => setSlope(item)} className={`py-2 rounded text-xs font-medium capitalize border ${slope === item ? 'bg-sky-600 border-sky-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'}`}>
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">Break Direction</label>
            <div className="grid grid-cols-3 gap-2">
              {(['left-to-right', 'straight', 'right-to-left'] as BreakDirection[]).map((dir) => (
                <button key={dir} type="button" onClick={() => { setBreakDirection(dir); if (dir === 'straight') setBreakAmount('none'); }} className={`py-2 rounded text-xs font-medium capitalize border ${breakDirection === dir ? 'bg-sky-600 border-sky-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'}`}>
                  {dir.replace(/-/g, ' ')}
                </button>
              ))}
            </div>
          </div>

          {breakDirection !== 'straight' && (
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">Break Amount</label>
              <div className="grid grid-cols-3 gap-2">
                {(['1-ball', '2-balls', '3+ balls'] as BreakAmount[]).map((amt) => (
                  <button key={amt} type="button" onClick={() => setBreakAmount(amt)} className={`py-2 rounded text-xs font-medium border ${breakAmount === amt ? 'bg-sky-600 border-sky-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'}`}>
                    {amt}
                  </button>
                ))}
              </div>
            </div>
          )}
          {!made && (
            <div className="space-y-4 border-t border-slate-800 pt-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">Miss Location (8-Zone)</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {MISS_ZONES.slice(0, 3).map((z) => (
                    <button key={z.id} type="button" onClick={() => setMissZone(z.id)} className={`py-2 px-1 rounded text-[11px] font-medium border ${missZone === z.id ? 'bg-rose-600 border-rose-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'}`}>
                      {z.label}
                    </button>
                  ))}
                  <button type="button" onClick={() => setMissZone('high')} className={`py-2 px-1 rounded text-[11px] font-medium border ${missZone === 'high' ? 'bg-rose-600 border-rose-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'}`}>
                    High (Pro)
                  </button>
                  <div className="flex items-center justify-center rounded bg-slate-950 border border-slate-800 text-[10px] text-slate-500 font-bold">
                    HOLE
                  </div>
                  <button type="button" onClick={() => setMissZone('low')} className={`py-2 px-1 rounded text-[11px] font-medium border ${missZone === 'low' ? 'bg-rose-600 border-rose-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'}`}>
                    Low (Am)
                  </button>
                  {MISS_ZONES.slice(5).map((z) => (
                    <button key={z.id} type="button" onClick={() => setMissZone(z.id)} className={`py-2 px-1 rounded text-[11px] font-medium border ${missZone === z.id ? 'bg-rose-600 border-rose-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'}`}>
                      {z.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
                  Leave Distance (ft): <span className="text-white">{leaveDistanceFt} ft</span>
                </label>
                <input type="range" min={1} max={15} step={0.5} value={leaveDistanceFt} onChange={(e) => setLeaveDistanceFt(Number(e.target.value))} className="w-full accent-sky-500" />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">Read Error (Select One)</label>
                <div className="flex flex-wrap gap-1.5">
                  {READ_ERRORS.map((err) => (
                    <button key={err.id} type="button" onClick={() => setReadError(err.id)} className={`px-2.5 py-1.5 rounded text-xs font-medium border ${readError === err.id ? 'bg-amber-600 border-amber-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'}`}>
                      {err.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">Execution Errors (Select All That Apply)</label>
                <div className="flex flex-wrap gap-1.5">
                  {EXECUTION_ERRORS.map((err) => {
                    const active = executionErrors.includes(err.id);
                    return (
                      <button key={err.id} type="button" onClick={() => toggleExecutionError(err.id)} className={`px-2.5 py-1.5 rounded text-xs font-medium border ${active ? 'bg-purple-600 border-purple-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'}`}>
                        {err.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-4">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-xs font-medium bg-slate-800 text-slate-300 hover:bg-slate-700">
              Skip
            </button>
            <button type="button" onClick={handleSave} className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-500">
              Save Putt Log
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
