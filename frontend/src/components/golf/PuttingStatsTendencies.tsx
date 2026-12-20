import React, { useMemo, useState } from 'react';
import { type DetailedPuttLog, type MissZone } from '../../lib/golf';

interface PuttingStatsTendenciesProps {
  logs: DetailedPuttLog[];
}

type DistanceBand = 'all' | '3-5' | '6-9' | '10-15' | '16-25' | '25+' | 'custom';

export const PuttingStatsTendencies: React.FC<PuttingStatsTendenciesProps> = ({ logs }) => {
  const [distanceBand, setDistanceBand] = useState<DistanceBand>('all');
  const [customMin, setCustomMin] = useState<number>(4);
  const [customMax, setCustomMax] = useState<number>(12);
  const [missFilter, setMissFilter] = useState<MissZone | 'all'>('all');

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (distanceBand === '3-5' && (log.distanceFt < 3 || log.distanceFt > 5)) return false;
      if (distanceBand === '6-9' && (log.distanceFt < 6 || log.distanceFt > 9)) return false;
      if (distanceBand === '10-15' && (log.distanceFt < 10 || log.distanceFt > 15)) return false;
      if (distanceBand === '16-25' && (log.distanceFt < 16 || log.distanceFt > 25)) return false;
      if (distanceBand === '25+' && log.distanceFt < 25) return false;
      if (
        distanceBand === 'custom' &&
        (log.distanceFt < customMin || log.distanceFt > customMax)
      ) {
        return false;
      }

      if (missFilter !== 'all') {
        if (log.made || log.missZone !== missFilter) return false;
      }

      return true;
    });
  }, [logs, distanceBand, customMin, customMax, missFilter]);

  const stats = useMemo(() => {
    const total = filteredLogs.length;
    if (total === 0) {
      return { total: 0, makePct: 0, totalSG: 0, sgPerPutt: 0, avgLeave: 0 };
    }
    const madeCount = filteredLogs.filter((l) => l.made).length;
    const totalSG = filteredLogs.reduce((acc, l) => acc + l.strokesGained, 0);
    const missedLogs = filteredLogs.filter((l) => !l.made && l.leaveDistanceFt !== undefined);
    const avgLeave =
      missedLogs.length > 0
        ? missedLogs.reduce((acc, l) => acc + (l.leaveDistanceFt || 0), 0) / missedLogs.length
        : 0;

    return {
      total,
      makePct: Math.round((madeCount / total) * 100),
      totalSG: Number(totalSG.toFixed(2)),
      sgPerPutt: Number((totalSG / total).toFixed(3)),
      avgLeave: Number(avgLeave.toFixed(1)),
    };
  }, [filteredLogs]);

    return (
    <div className="rounded-xl bg-slate-900 border border-slate-800 p-4 text-white space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold">Putting Tendencies & Strokes Gained</h3>
        <span className="text-xs text-slate-400">{stats.total} Putts</span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(['all', '3-5', '6-9', '10-15', '16-25', '25+', 'custom'] as DistanceBand[]).map(
          (band) => (
            <button
              key={band}
              type="button"
              onClick={() => setDistanceBand(band)}
              className={`px-2.5 py-1 rounded text-xs font-medium border ${
                distanceBand === band
                  ? 'bg-sky-600 border-sky-400 text-white'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              {band === 'all' ? 'All Distances' : band === 'custom' ? 'Custom Range' : `${band} ft`}
            </button>
          )
        )}
      </div>

      {distanceBand === 'custom' && (
        <div className="flex items-center gap-3 bg-slate-800/60 p-2.5 rounded-lg border border-slate-700">
          <label className="text-xs text-slate-300 flex items-center gap-1.5">
            Min (ft):
            <input
              type="number"
              min={1}
              max={100}
              value={customMin}
              onChange={(e) => setCustomMin(Number(e.target.value))}
              className="w-16 rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-white"
            />
          </label>
          <label className="text-xs text-slate-300 flex items-center gap-1.5">
            Max (ft):
            <input
              type="number"
              min={1}
              max={100}
              value={customMax}
              onChange={(e) => setCustomMax(Number(e.target.value))}
              className="w-16 rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-white"
            />
          </label>
        </div>
      )}

      <div>
        <label className="block text-[11px] uppercase font-semibold text-slate-400 mb-1">
          Filter by Miss Zone
        </label>
        <select
          value={missFilter}
          onChange={(e) => setMissFilter(e.target.value as MissZone | 'all')}
          className="w-full sm:w-64 rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs text-white"
        >
          <option value="all">All Putts (Makes & Misses)</option>
          <option value="high-long">High / Long</option>
          <option value="high">High (Pro Side)</option>
          <option value="high-short">High / Short</option>
          <option value="long">Dead Long</option>
          <option value="short">Dead Short</option>
          <option value="low-long">Low / Long</option>
          <option value="low">Low (Am Side)</option>
          <option value="low-short">Low / Short</option>
        </select>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
        <div className="rounded-lg bg-slate-800/80 p-3 border border-slate-700/70">
          <div className="text-[11px] text-slate-400">Total SG</div>
          <div className={`text-lg font-bold ${stats.totalSG >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {stats.totalSG >= 0 ? `+${stats.totalSG}` : stats.totalSG}
          </div>
        </div>

        <div className="rounded-lg bg-slate-800/80 p-3 border border-slate-700/70">
          <div className="text-[11px] text-slate-400">SG / Putt</div>
          <div className={`text-lg font-bold ${stats.sgPerPutt >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {stats.sgPerPutt >= 0 ? `+${stats.sgPerPutt}` : stats.sgPerPutt}
          </div>
        </div>

        <div className="rounded-lg bg-slate-800/80 p-3 border border-slate-700/70">
          <div className="text-[11px] text-slate-400">Make %</div>
          <div className="text-lg font-bold text-white">{stats.makePct}%</div>
        </div>

        <div className="rounded-lg bg-slate-800/80 p-3 border border-slate-700/70">
          <div className="text-[11px] text-slate-400">Avg Miss Leave</div>
          <div className="text-lg font-bold text-sky-400">{stats.avgLeave} ft</div>
        </div>
      </div>
    </div>
  );
};
