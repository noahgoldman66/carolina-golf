import React, { useMemo, useState } from 'react';
import {
  type BreakAmount,
  type BreakDirection,
  type DetailedPuttLog,
  type MissZone,
  type PuttSlope,
} from '../../lib/golf';

interface PuttingStatsTendenciesProps {
  logs: DetailedPuttLog[];
}

type DistanceBand = 'all' | '3-5' | '6-9' | '10-15' | '16-25' | '25+' | 'custom';

export const PuttingStatsTendencies: React.FC<PuttingStatsTendenciesProps> = ({ logs }) => {
  const [distanceBand, setDistanceBand] = useState<DistanceBand>('all');
  const [customMin, setCustomMin] = useState<number>(4);
  const [customMax, setCustomMax] = useState<number>(12);
  const [missFilter, setMissFilter] = useState<MissZone | 'all'>('all');
  const [slopeFilter, setSlopeFilter] = useState<PuttSlope | 'all'>('all');
  const [breakFilter, setBreakFilter] = useState<BreakDirection | 'all'>('all');
  const [breakAmountFilter, setBreakAmountFilter] = useState<BreakAmount | 'all'>('all');

  const hasActiveFilters =
    distanceBand !== 'all' ||
    missFilter !== 'all' ||
    slopeFilter !== 'all' ||
    breakFilter !== 'all' ||
    breakAmountFilter !== 'all';

  const resetFilters = () => {
    setDistanceBand('all');
    setCustomMin(4);
    setCustomMax(12);
    setMissFilter('all');
    setSlopeFilter('all');
    setBreakFilter('all');
    setBreakAmountFilter('all');
  };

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

      if (slopeFilter !== 'all' && log.slope !== slopeFilter) return false;
      if (breakFilter !== 'all' && log.breakDirection !== breakFilter) return false;
      if (breakAmountFilter !== 'all' && log.breakAmount !== breakAmountFilter) return false;

      return true;
    });
  }, [
    logs,
    distanceBand,
    customMin,
    customMax,
    missFilter,
    slopeFilter,
    breakFilter,
    breakAmountFilter,
  ]);

  const stats = useMemo(() => {
    const total = filteredLogs.length;
    if (total === 0) {
      return {
        total: 0,
        missCount: 0,
        makePct: 0,
        totalSG: 0,
        sgPerPutt: 0,
        avgLeave: 0,
        topReadErrors: [] as { label: string; count: number; pct: number }[],
        topExecErrors: [] as { label: string; count: number; pct: number }[],
      };
    }
    const madeCount = filteredLogs.filter((l) => l.made).length;
    const totalSG = filteredLogs.reduce((acc, l) => acc + l.strokesGained, 0);
    const missedLogs = filteredLogs.filter((l) => !l.made);
    const avgLeave =
      missedLogs.length > 0
        ? missedLogs.reduce((acc, l) => acc + (l.leaveDistanceFt || 0), 0) / missedLogs.length
        : 0;

    const readCounts: Record<string, number> = {};
    const execCounts: Record<string, number> = {};
    for (const l of missedLogs) {
      if (l.readError && l.readError !== 'none') {
        readCounts[l.readError] = (readCounts[l.readError] || 0) + 1;
      }
      if (l.executionErrors) {
        for (const err of l.executionErrors) {
          execCounts[err] = (execCounts[err] || 0) + 1;
        }
      }
    }

    const topReadErrors = Object.entries(readCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([key, count]) => ({
        label: key.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        count,
        pct: Math.round((count / missedLogs.length) * 100),
      }));

    const topExecErrors = Object.entries(execCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([key, count]) => ({
        label: key.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        count,
        pct: Math.round((count / missedLogs.length) * 100),
      }));

    return {
      total,
      missCount: missedLogs.length,
      makePct: Math.round((madeCount / total) * 100),
      totalSG: Number(totalSG.toFixed(2)),
      sgPerPutt: Number((totalSG / total).toFixed(3)),
      avgLeave: Number(avgLeave.toFixed(1)),
      topReadErrors,
      topExecErrors,
    };
  }, [filteredLogs]);
  return (
    <div className="rounded-xl bg-slate-900 border border-slate-800 p-4 text-white space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-bold">Putting Tendencies & Strokes Gained</h3>
        <div className="flex items-center gap-2">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-2.5 py-1 rounded text-xs font-semibold bg-slate-800 border border-slate-600 text-sky-300 hover:bg-slate-700"
            >
              Reset Filters
            </button>
          )}
          <span className="text-xs text-slate-400">{stats.total} Putts</span>
        </div>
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div>
          <label className="block text-[11px] uppercase font-semibold text-slate-400 mb-1">
            Filter by Slope
          </label>
          <select
            value={slopeFilter}
            onChange={(e) => setSlopeFilter(e.target.value as PuttSlope | 'all')}
            className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs text-white"
          >
            <option value="all">All Slopes</option>
            <option value="uphill">Uphill</option>
            <option value="flat">Flat</option>
            <option value="downhill">Downhill</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] uppercase font-semibold text-slate-400 mb-1">
            Filter by Break
          </label>
          <select
            value={breakFilter}
            onChange={(e) => setBreakFilter(e.target.value as BreakDirection | 'all')}
            className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs text-white"
          >
            <option value="all">All Breaks</option>
            <option value="left-to-right">Left-to-Right</option>
            <option value="straight">Straight</option>
            <option value="right-to-left">Right-to-Left</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] uppercase font-semibold text-slate-400 mb-1">
            Break Amount
          </label>
          <select
            value={breakAmountFilter}
            onChange={(e) => setBreakAmountFilter(e.target.value as BreakAmount | 'all')}
            className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs text-white"
          >
            <option value="all">All Amounts</option>
            <option value="none">None (Straight)</option>
            <option value="1-ball">1-Ball</option>
            <option value="2-balls">2-Balls</option>
            <option value="3+ balls">3+ Balls</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] uppercase font-semibold text-slate-400 mb-1">
            Filter by Miss Zone
          </label>
          <select
            value={missFilter}
            onChange={(e) => setMissFilter(e.target.value as MissZone | 'all')}
            className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs text-white"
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

      {stats.missCount > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-800 pt-3">
          <div className="rounded-lg bg-slate-800/60 p-3 border border-slate-700/70">
            <div className="text-[11px] uppercase font-semibold text-amber-400 mb-2">
              Read Error Breakdown ({stats.missCount} Misses)
            </div>
            {stats.topReadErrors.length === 0 ? (
              <p className="text-xs text-slate-400">No read errors logged on filtered misses.</p>
            ) : (
              <div className="space-y-1.5">
                {stats.topReadErrors.map((item) => (
                  <div key={item.label} className="flex items-center justify-between text-xs">
                    <span className="text-slate-200">{item.label}</span>
                    <span className="font-bold text-amber-300">{item.count} ({item.pct}%)</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-lg bg-slate-800/60 p-3 border border-slate-700/70">
            <div className="text-[11px] uppercase font-semibold text-purple-400 mb-2">
              Execution Error Breakdown
            </div>
            {stats.topExecErrors.length === 0 ? (
              <p className="text-xs text-slate-400">No execution errors logged on filtered misses.</p>
            ) : (
              <div className="space-y-1.5">
                {stats.topExecErrors.map((item) => (
                  <div key={item.label} className="flex items-center justify-between text-xs">
                    <span className="text-slate-200">{item.label}</span>
                    <span className="font-bold text-purple-300">{item.count} ({item.pct}%)</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
