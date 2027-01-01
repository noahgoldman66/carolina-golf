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
  teamLogs?: DetailedPuttLog[];
}

type DistanceBand = 'all' | '<6' | '7-13' | '14-23' | '24-35' | '35+' | 'custom';

const BAND_OPTIONS: { id: DistanceBand; label: string }[] = [
  { id: 'all', label: 'All Distances' },
  { id: '<6', label: '<6 ft' },
  { id: '7-13', label: '7–13 ft' },
  { id: '14-23', label: '14–23 ft' },
  { id: '24-35', label: '24–35 ft' },
  { id: '35+', label: '35+ ft' },
  { id: 'custom', label: 'Custom Range' },
];

const HEATMAP_CELLS: ({ id: MissZone; label: string } | 'HOLE')[] = [
  { id: 'Long / Left', label: 'Long/L' },
  { id: 'Long', label: 'Long' },
  { id: 'Long / Right', label: 'Long/R' },
  { id: 'Left', label: 'Left' },
  'HOLE',
  { id: 'Right', label: 'Right' },
  { id: 'Short / Left', label: 'Short/L' },
  { id: 'Short', label: 'Short' },
  { id: 'Short / Right', label: 'Short/R' },
];

export const PuttingStatsTendencies: React.FC<PuttingStatsTendenciesProps> = ({
  logs,
  teamLogs,
}) => {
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

  const matchesConditionFilters = (log: DetailedPuttLog) => {
    if (distanceBand === '<6' && log.distanceFt >= 6) return false;
    if (distanceBand === '7-13' && (log.distanceFt < 7 || log.distanceFt > 13)) return false;
    if (distanceBand === '14-23' && (log.distanceFt < 14 || log.distanceFt > 23)) return false;
    if (distanceBand === '24-35' && (log.distanceFt < 24 || log.distanceFt > 35)) return false;
    if (distanceBand === '35+' && log.distanceFt <= 35) return false;
    if (
      distanceBand === 'custom' &&
      (log.distanceFt < customMin || log.distanceFt > customMax)
    ) {
      return false;
    }

    if (slopeFilter !== 'all' && log.slope.toLowerCase() !== slopeFilter.toLowerCase()) return false;
    if (breakAmountFilter !== 'all' && log.breakAmount !== breakAmountFilter) return false;

    return true;
  };

  const matchesBaseFilters = (log: DetailedPuttLog) => {
    if (!matchesConditionFilters(log)) return false;
    const logMiss = log.missLocation || log.missZone;
    if (missFilter !== 'all') {
      if (log.made || logMiss !== missFilter) return false;
    }
    return true;
  };

  const matchesFilters = (log: DetailedPuttLog) => {
    if (!matchesBaseFilters(log)) return false;
    if (breakFilter !== 'all' && log.breakDirection.toLowerCase() !== breakFilter.toLowerCase()) return false;
    return true;
  };

  const conditionLogs = useMemo(() => logs.filter(matchesConditionFilters), [
    logs,
    distanceBand,
    customMin,
    customMax,
    slopeFilter,
    breakAmountFilter,
  ]);

  const baseFilteredLogs = useMemo(() => logs.filter(matchesBaseFilters), [
    logs,
    distanceBand,
    customMin,
    customMax,
    missFilter,
    slopeFilter,
    breakAmountFilter,
  ]);

  const filteredLogs = useMemo(() => logs.filter(matchesFilters), [
    logs,
    distanceBand,
    customMin,
    customMax,
    missFilter,
    slopeFilter,
    breakFilter,
    breakAmountFilter,
  ]);

  const filteredTeamLogs = useMemo(
    () => (teamLogs && teamLogs.length > 0 ? teamLogs : logs).filter(matchesFilters),
    [teamLogs, logs, distanceBand, customMin, customMax, missFilter, slopeFilter, breakFilter, breakAmountFilter]
  );

  const breakComparison = useMemo(() => {
    const directions: { id: BreakDirection; label: string }[] = [
      { id: 'Left-to-Right', label: 'L → R' },
      { id: 'Straight', label: 'Straight' },
      { id: 'Right-to-Left', label: 'R → L' },
    ];

    return directions.map((dir) => {
      const subset = baseFilteredLogs.filter(
        (l) => l.breakDirection.toLowerCase() === dir.id.toLowerCase()
      );
      const count = subset.length;
      const made = subset.filter((l) => l.made).length;
      const totalSG = subset.reduce((acc, l) => acc + l.strokesGained, 0);
      return {
        ...dir,
        count,
        makePct: count > 0 ? Math.round((made / count) * 100) : 0,
        totalSG: Number(totalSG.toFixed(2)),
        sgPerPutt: count > 0 ? Number((totalSG / count).toFixed(3)) : 0,
      };
    });
  }, [baseFilteredLogs]);

  const heatmapStats = useMemo(() => {
    const scoped = conditionLogs.filter(
      (l) => breakFilter === 'all' || l.breakDirection.toLowerCase() === breakFilter.toLowerCase()
    );
    const total = scoped.length;
    const made = scoped.filter((l) => l.made).length;
    const misses = scoped.filter((l) => !l.made);
    const counts = new Map<MissZone, number>();

    for (const m of misses) {
      const z = m.missLocation || m.missZone;
      if (z) counts.set(z, (counts.get(z) || 0) + 1);
    }

    const maxCount = Math.max(1, ...Array.from(counts.values()));
    return {
      total,
      makePct: total > 0 ? Math.round((made / total) * 100) : 0,
      missTotal: misses.length,
      counts,
      maxCount,
    };
  }, [conditionLogs, breakFilter]);
  const stats = useMemo(() => {
    const total = filteredLogs.length;
    if (total === 0) {
      return {
        total: 0,
        missCount: 0,
        makePct: 0,
        totalSG: 0,
        sgPerPutt: 0,
        expSgPerRound: 0,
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
      if (l.readError && l.readError !== 'Good Read' && (l.readError as string) !== 'none') {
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

    const sgPerPutt = totalSG / total;
    const estPuttsPerRound =
      sgPerPutt < 0
        ? Math.min(35, 29 - sgPerPutt * 20)
        : Math.max(26, 29 - sgPerPutt * 12);

    return {
      total,
      missCount: missedLogs.length,
      makePct: Math.round((madeCount / total) * 100),
      totalSG: Number(totalSG.toFixed(2)),
      sgPerPutt: Number(sgPerPutt.toFixed(3)),
      expSgPerRound: Number((sgPerPutt * estPuttsPerRound).toFixed(2)),
      avgLeave: Number(avgLeave.toFixed(1)),
      topReadErrors,
      topExecErrors,
    };
  }, [filteredLogs]);

  return (
    <div className="space-y-4">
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
          {BAND_OPTIONS.map((band) => (
            <button
              key={band.id}
              type="button"
              onClick={() => setDistanceBand(band.id)}
              className={`px-2.5 py-1 rounded text-xs font-medium border ${
                distanceBand === band.id
                  ? 'bg-sky-600 border-sky-400 text-white'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              {band.label}
            </button>
          ))}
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
              <option value="Uphill">Uphill</option>
              <option value="Flat">Flat</option>
              <option value="Downhill">Downhill</option>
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
              <option value="Left-to-Right">Left-to-Right</option>
              <option value="Straight">Straight</option>
              <option value="Right-to-Left">Right-to-Left</option>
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
              <option value="Straight">Straight</option>
              <option value="1%">1%</option>
              <option value="2%">2%</option>
              <option value="3%">3%</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] uppercase font-semibold text-slate-400 mb-1">
              Filter by Miss Location
            </label>
            <select
              value={missFilter}
              onChange={(e) => setMissFilter(e.target.value as MissZone | 'all')}
              className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs text-white"
            >
              <option value="all">All Putts (Makes & Misses)</option>
              <option value="Long / Left">Long / Left</option>
              <option value="Long">Long</option>
              <option value="Long / Right">Long / Right</option>
              <option value="Left">Left</option>
              <option value="Right">Right</option>
              <option value="Short / Left">Short / Left</option>
              <option value="Short">Short</option>
              <option value="Short / Right">Short / Right</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="rounded-lg bg-slate-800/80 p-3 border border-slate-700/70">
            <div className="text-[11px] text-slate-400">Exp SG/Rd</div>
            <div className={`text-lg font-bold ${stats.expSgPerRound >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {stats.expSgPerRound >= 0 ? `+${stats.expSgPerRound.toFixed(2)}` : stats.expSgPerRound.toFixed(2)}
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
        {/* Side-by-Side Break Direction Comparison */}
        <div className="border-t border-slate-800 pt-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase font-semibold text-sky-400">
              Break Direction Comparison (Tap to Filter)
            </span>
            {breakFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setBreakFilter('all')}
                className="text-[11px] font-semibold text-slate-400 hover:text-white underline"
              >
                Show All
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {breakComparison.map((dir) => {
              const active = breakFilter.toLowerCase() === dir.id.toLowerCase();
              return (
                <button
                  key={dir.id}
                  type="button"
                  onClick={() => setBreakFilter(active ? 'all' : dir.id)}
                  className={`text-left rounded-lg p-2.5 border transition ${
                    active
                      ? 'bg-sky-950/70 border-sky-400 ring-1 ring-sky-400'
                      : 'bg-slate-800/60 border-slate-700/70 hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-xs font-extrabold text-white">{dir.label}</span>
                    <span className="text-[10px] text-slate-400 tabular-nums">{dir.count}p</span>
                  </div>
                  <div className="text-sm font-bold text-white tabular-nums">
                    {dir.count > 0 ? `${dir.makePct}%` : '—'}
                    <span className="ml-1 text-[10px] font-normal text-slate-400">make</span>
                  </div>
                  <div
                    className={`text-xs font-bold tabular-nums mt-0.5 ${
                      dir.count === 0
                        ? 'text-slate-500'
                        : dir.sgPerPutt >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                    }`}
                  >
                    {dir.count > 0
                      ? `${dir.sgPerPutt >= 0 ? '+' : ''}${dir.sgPerPutt.toFixed(3)}/p`
                      : '0.000/p'}
                  </div>
                  <div
                    className={`text-[10px] font-semibold tabular-nums ${
                      dir.count === 0
                        ? 'text-slate-500'
                        : dir.totalSG >= 0
                          ? 'text-emerald-300/80'
                          : 'text-rose-300/80'
                    }`}
                  >
                    {dir.count > 0
                      ? `Total: ${dir.totalSG >= 0 ? '+' : ''}${dir.totalSG.toFixed(2)}`
                      : 'Total: 0.00'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3x3 Miss-Zone Heatmap */}
        {heatmapStats.missTotal > 0 && (
          <div className="border-t border-slate-800 pt-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase font-semibold text-rose-400">
                Miss-Zone Heatmap ({heatmapStats.missTotal} Misses · Tap Zone)
              </span>
              {missFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setMissFilter('all')}
                  className="text-[11px] font-semibold text-slate-400 hover:text-white underline"
                >
                  Clear Zone
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5 max-w-sm mx-auto">
              {HEATMAP_CELLS.map((cell) => {
                if (cell === 'HOLE') {
                  return (
                    <div
                      key="HOLE"
                      className="flex flex-col items-center justify-center rounded-lg bg-slate-950 border border-slate-700 py-2.5 px-1 text-center"
                    >
                      <span className="text-[10px] font-extrabold tracking-wider text-emerald-400">
                        HOLE
                      </span>
                      <span className="text-xs font-bold text-white tabular-nums mt-0.5">
                        {heatmapStats.makePct}% make
                      </span>
                    </div>
                  );
                }

                const count = heatmapStats.counts.get(cell.id) || 0;
                const zonePct =
                  heatmapStats.missTotal > 0
                    ? Math.round((count / heatmapStats.missTotal) * 100)
                    : 0;
                const intensity = count / heatmapStats.maxCount;
                const isSelected = missFilter === cell.id;

                const heatStyle =
                  count === 0
                    ? 'bg-slate-800/40 border-slate-800 text-slate-500'
                    : intensity >= 0.75
                      ? 'bg-rose-600/45 border-rose-400 text-white'
                      : intensity >= 0.4
                        ? 'bg-rose-600/25 border-rose-500/60 text-rose-100'
                        : 'bg-amber-500/15 border-amber-500/40 text-amber-100';

                return (
                  <button
                    key={cell.id}
                    type="button"
                    onClick={() => setMissFilter(isSelected ? 'all' : cell.id)}
                    className={`flex flex-col items-center justify-center rounded-lg border py-2.5 px-1 text-center transition ${heatStyle} ${
                      isSelected ? 'ring-2 ring-sky-400' : 'hover:brightness-110'
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase opacity-85">
                      {cell.label}
                    </span>
                    <span className="text-xs font-extrabold tabular-nums mt-0.5">
                      {zonePct}% <span className="text-[10px] font-normal opacity-80">({count})</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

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

      <TeamPuttingSGLeaderboard logs={filteredTeamLogs} />
    </div>
  );
};
interface TeamLeaderboardRow {
  userId: string;
  userName: string;
  team?: string;
  totalPutts: number;
  madePutts: number;
  totalSG: number;
  sgPerPutt: number;
  expSgPerRound: number;
}

type SquadFilter = 'all' | "Men's Team" | "Women's Team";
type TimeFilter = 'all' | '7d' | '30d' | '6m';

export const TeamPuttingSGLeaderboard: React.FC<{ logs: DetailedPuttLog[] }> = ({ logs }) => {
  const [sortBy, setSortBy] = useState<'expSgPerRound' | 'sgPerPutt'>('expSgPerRound');
  const [squad, setSquad] = useState<SquadFilter>('all');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');

  const leaderboard = useMemo<TeamLeaderboardRow[]>(() => {
    const now = Date.now();
    const cutoffMs =
      timeFilter === '7d'
        ? now - 7 * 24 * 60 * 60 * 1000
        : timeFilter === '30d'
          ? now - 30 * 24 * 60 * 60 * 1000
          : timeFilter === '6m'
            ? now - 183 * 24 * 60 * 60 * 1000
            : 0;

    const byPlayer = new Map<string, TeamLeaderboardRow>();

    for (const log of logs) {
      if (cutoffMs > 0 && log.timestamp) {
        const ts = new Date(log.timestamp).getTime();
        if (!Number.isNaN(ts) && ts < cutoffMs) continue;
      }

      if (squad !== 'all') {
        const t = (log.team || '').toLowerCase();
        if (squad === "Men's Team" && !t.includes('men')) continue;
        if (squad === "Women's Team" && !t.includes('women')) continue;
      }

      const key = log.userId || log.userName || 'local-player';
      const existing = byPlayer.get(key) || {
        userId: key,
        userName: log.userName || 'Player',
        team: log.team,
        totalPutts: 0,
        madePutts: 0,
        totalSG: 0,
        sgPerPutt: 0,
        expSgPerRound: 0,
      };
      existing.totalPutts += 1;
      if (log.made) existing.madePutts += 1;
      existing.totalSG += log.strokesGained;
      existing.sgPerPutt = existing.totalSG / existing.totalPutts;
      const estPuttsPerRound =
        existing.sgPerPutt < 0
          ? Math.min(35, 29 - existing.sgPerPutt * 20)
          : Math.max(26, 29 - existing.sgPerPutt * 12);
      existing.expSgPerRound = existing.sgPerPutt * estPuttsPerRound;
      byPlayer.set(key, existing);
    }

    return Array.from(byPlayer.values()).sort((a, b) =>
      sortBy === 'expSgPerRound' ? b.expSgPerRound - a.expSgPerRound : b.sgPerPutt - a.sgPerPutt
    );
  }, [logs, sortBy, squad, timeFilter]);

  return (
    <div className="rounded-xl bg-slate-900 border border-slate-800 p-4 text-white space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold">Team Putting Strokes Gained Leaderboard</h3>
          <p className="text-xs text-slate-400">Matches active distance & condition filters above</p>
        </div>

        <div className="flex rounded-lg bg-slate-800 p-0.5 border border-slate-700 text-xs">
          <button
            type="button"
            onClick={() => setSortBy('expSgPerRound')}
            className={`px-2.5 py-1 rounded-md font-semibold ${
              sortBy === 'expSgPerRound' ? 'bg-sky-600 text-white' : 'text-slate-300'
            }`}
          >
            Exp SG/Rd
          </button>
          <button
            type="button"
            onClick={() => setSortBy('sgPerPutt')}
            className={`px-2.5 py-1 rounded-md font-semibold ${
              sortBy === 'sgPerPutt' ? 'bg-sky-600 text-white' : 'text-slate-300'
            }`}
          >
            SG / Putt
          </button>
        </div>
      </div>

      {/* Squad & Timeframe Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex rounded-lg bg-slate-800 p-0.5 border border-slate-700 text-xs">
          {(
            [
              { id: 'all', label: 'All Squads' },
              { id: "Men's Team", label: "Men's" },
              { id: "Women's Team", label: "Women's" },
            ] as { id: SquadFilter; label: string }[]
          ).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSquad(s.id)}
              className={`px-2.5 py-1 rounded-md font-semibold ${
                squad === s.id ? 'bg-sky-600 text-white' : 'text-slate-300'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex rounded-lg bg-slate-800 p-0.5 border border-slate-700 text-xs">
          {(
            [
              { id: 'all', label: 'All Time' },
              { id: '7d', label: '7D' },
              { id: '30d', label: '30D' },
              { id: '6m', label: '6M' },
            ] as { id: TimeFilter; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTimeFilter(t.id)}
              className={`px-2 py-1 rounded-md font-semibold ${
                timeFilter === t.id ? 'bg-sky-600 text-white' : 'text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {leaderboard.length === 0 ? (
        <p className="text-xs text-slate-400">No team putting logs match these filters yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                <th className="py-2 pr-2">Rank</th>
                <th className="py-2 pr-2">Player</th>
                <th className="py-2 pr-2 text-right">Putts</th>
                <th className="py-2 pr-2 text-right">Make %</th>
                <th className="py-2 pr-2 text-right">SG / Putt</th>
                <th className="py-2 text-right">Exp SG/Rd</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {leaderboard.map((row, idx) => {
                const makePct = Math.round((row.madePutts / row.totalPutts) * 100);
                return (
                  <tr key={row.userId} className="hover:bg-slate-800/40">
                    <td className="py-2.5 pr-2 font-bold text-slate-400">#{idx + 1}</td>
                    <td className="py-2.5 pr-2 font-semibold text-white">
                      {row.userName}
                      {row.team && (
                        <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                          ({row.team.replace(' Team', '')})
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-2 text-right tabular-nums text-slate-300">
                      {row.totalPutts}
                    </td>
                    <td className="py-2.5 pr-2 text-right tabular-nums text-slate-300">
                      {makePct}%
                    </td>
                    <td
                      className={`py-2.5 pr-2 text-right font-semibold tabular-nums ${
                        row.sgPerPutt >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {row.sgPerPutt >= 0
                        ? `+${row.sgPerPutt.toFixed(3)}`
                        : row.sgPerPutt.toFixed(3)}
                    </td>
                    <td
                      className={`py-2.5 text-right font-extrabold tabular-nums ${
                        row.expSgPerRound >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {row.expSgPerRound >= 0
                        ? `+${row.expSgPerRound.toFixed(2)}`
                        : row.expSgPerRound.toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
