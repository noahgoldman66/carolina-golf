import React, { useEffect, useState, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { usePowerRounds } from '@/lib/powerRankings';
import { DEFAULT_MENS_ROSTER } from '@/lib/qualifying';
import {
  type StatKey,
  type AllTimeRecord,
  calculateMomentumStats,
  calculateScoringAveragesFromPowerRounds,
  rankToughBoardPlayers,
  LOWER_IS_BETTER,
} from '@/lib/toughBoard';

const COLUMNS: {
  key: StatKey;
  label: string;
  suffix?: string;
  signed?: boolean;
  weightLabel?: string;
}[] = [
  { key: 'scramblePct', label: 'Scramble', suffix: '%' },
  { key: 'sgSand', label: 'SG Sand', signed: true },
  { key: 'putt3to6Pct', label: '3–6 ft Putt', suffix: '%' },
  { key: 'threePuttPct', label: '3-Putt', suffix: '%' },
  { key: 'girPct', label: 'GIR', suffix: '%' },
  { key: 'qualifyingAvg', label: 'Qual Avg' },
  { key: 'tournamentAvg', label: 'Tourn Avg', weightLabel: '1.5x' },
  { key: 'gasPedal', label: 'Gas Pedal', signed: true },
  { key: 'bounceBackPct', label: 'Bounce Back', suffix: '%' },
];

function formatToughLastName(fullName: string): string {
  const trimmed = fullName.trim();
  if (trimmed === 'Niall Sheils Donegan') return 'Sheils Donegan';
  const parts = trimmed.split(/\s+/);
  return parts.length > 1 ? parts.slice(1).join(' ') : trimmed;
}

function formatRecordHolderName(fullName: string): string {
  const trimmed = fullName.trim();
  const parts = trimmed.split(/\s+/);
  if (parts.length <= 1) return trimmed;
  const firstInitial = parts[0][0].toUpperCase();
  const lastName = parts.slice(1).join(' ');
  return `${firstInitial}. ${lastName}`;
}

export const TarHeelToughBoard: React.FC<{
  season?: string;
  slackerNames?: Set<string>;
}> = ({ season = '2026-27', slackerNames }) => {
  const { rounds: powerRounds } = usePowerRounds();
  const [statsRows, setStatsRows] = useState<any[]>([]);
  const [scorecardsRows, setScorecardsRows] = useState<any[]>([]);
  const [records, setRecords] = useState<Record<string, AllTimeRecord>>({});
  const [sortBy, setSortBy] = useState<'totalPoints' | StatKey>('totalPoints');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadBoard() {
      const sb = supabase;
      if (!sb) {
        setLoading(false);
        return;
      }
      setLoading(true);

      const [{ data: statsData }, { data: scorecardsData }, { data: recData }] =
        await Promise.all([
          sb.from('tough_board_stats').select('*').eq('season', season),
          sb.from('tough_board_scorecards').select('player_id, pars, scores').eq('season', season),
          sb.from('tough_board_records').select('*'),
        ]);

      const recMap: Record<string, AllTimeRecord> = {};
      (recData || []).forEach((r: AllTimeRecord) => {
        recMap[r.stat_key] = r;
      });
      setRecords(recMap);
      setStatsRows(statsData || []);
      setScorecardsRows(scorecardsData || []);
      setLoading(false);
    }

    loadBoard();
  }, [season]);

  const lastUpdatedLabel = useMemo(() => {
    const timestamps = statsRows
      .map((s: any) => s.updated_at)
      .filter(Boolean)
      .map((ts: string) => new Date(ts).getTime())
      .filter((t: number) => !Number.isNaN(t));

    if (timestamps.length === 0) return null;
    const latest = new Date(Math.max(...timestamps));
    return latest.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }, [statsRows]);

  const rawPlayers = useMemo(() => {
    const byName = new Map<string, any>();
    for (const name of DEFAULT_MENS_ROSTER) {
      byName.set(name.toLowerCase(), {
        player_id: name,
        player_name: name,
        team: 'Men',
      });
    }
    for (const s of statsRows) {
      if (s.team === 'Women') continue;
      byName.set(s.player_name.toLowerCase(), s);
    }

    return Array.from(byName.values()).map((s: any) => {
      const playerCards = scorecardsRows.filter((c: any) => c.player_id === s.player_id);
      const momentum = calculateMomentumStats(playerCards, {
        gasPedalBase: s.gas_pedal_manual ?? null,
        bounceBackMadeBase: s.bounce_back_made ?? 0,
        bounceBackOppsBase: s.bounce_back_opps ?? 0,
      });
      const avgs = calculateScoringAveragesFromPowerRounds(powerRounds, s.player_name);

      return {
        playerId: s.player_id || s.player_name,
        playerName: s.player_name,
        team: 'Men' as const,
        stats: {
          scramblePct: s.scramble_pct ?? null,
          sgSand: s.sg_sand ?? null,
          putt3to6Pct: s.putt_3_6_pct ?? null,
          threePuttPct: s.three_putt_pct ?? null,
          girPct: s.gir_pct ?? null,
          qualifyingAvg: avgs.qualifyingAvg,
          tournamentAvg: avgs.tournamentAvg,
          gasPedal: momentum.gasPedal,
          bounceBackPct: momentum.bounceBackPct,
        },
      };
    });
  }, [statsRows, scorecardsRows, powerRounds]);

  const rankedPlayers = useMemo(() => {
    const ranked = rankToughBoardPlayers(rawPlayers);

    if (sortBy === 'totalPoints') return ranked;

    const lowerBetter = LOWER_IS_BETTER[sortBy];
    return [...ranked].sort((a, b) => {
      const valA = a.stats[sortBy];
      const valB = b.stats[sortBy];
      if (valA === null && valB === null) return 0;
      if (valA === null) return 1;
      if (valB === null) return -1;
      return lowerBetter ? valA - valB : valB - valA;
    });
  }, [rawPlayers, sortBy]);

  const formatStat = (val: number | null, col: (typeof COLUMNS)[number]) => {
    if (val === null || val === undefined) return '—';
    const prefix = col.signed && val > 0 ? '+' : '';
    return `${prefix}${val}${col.suffix || ''}`;
  };

  const getRankBadgeStyle = (rank: number | null) => {
    if (rank === null) return 'text-slate-400';
    if (rank <= 1.5) return 'bg-emerald-100 text-emerald-800 font-bold';
    if (rank <= 3) return 'bg-[#7BAFD4]/25 text-[#13294B] font-semibold';
    return 'text-slate-600';
  };
  return (
    <div className="rounded-xl border border-[#13294B]/20 bg-white shadow-sm overflow-hidden">
                 {/* Header */}
      <div className="bg-[#13294B] px-3.5 py-3 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-white flex items-center gap-2">
              <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#7BAFD4]" />
              TAR HEEL TOUGH BOARD
            </h2>
            <p className="truncate pl-4 text-[9.5px] sm:text-[11px] font-bold tracking-wider text-[#7BAFD4] uppercase">
              Too Tough For Them, Just Right For Us
            </p>
          </div>

          <span className="shrink-0 rounded-full bg-[#7BAFD4]/20 border border-[#7BAFD4]/30 px-2.5 py-0.5 text-[11px] font-extrabold text-[#7BAFD4]">
            Men&apos;s Team
          </span>
        </div>

                <div className="flex items-center justify-between gap-2 pl-4 text-[10px] sm:text-[11px] text-[#7BAFD4]/85">
          <span className="truncate">{season} · Lowest Rank Wins</span>
          {lastUpdatedLabel && (
            <span className="shrink-0 font-medium text-white/70">
              Updated {lastUpdatedLabel}
            </span>
          )}
        </div>
      </div>

      {/* Scrollable Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#F4F8FB] border-b border-slate-200 text-[#13294B] uppercase">
              <th
                rowSpan={2}
                className="py-2 px-3 font-bold sticky left-0 bg-[#F4F8FB] z-20 border-r border-slate-200"
              >
                Pos / Player
              </th>
              {COLUMNS.map((col) => (
                <th
                  key={col.key}
                  colSpan={2}
                  onClick={() => setSortBy(col.key)}
                  className={`py-1.5 px-2 text-center font-bold border-r border-slate-200 cursor-pointer select-none whitespace-nowrap transition ${
                    sortBy === col.key ? 'bg-[#7BAFD4]/30' : 'hover:bg-[#7BAFD4]/15'
                  }`}
                >
                  {col.label}
                  {col.weightLabel && (
                    <span className="ml-1 rounded bg-[#13294B] px-1 py-0.5 text-[10px] text-[#7BAFD4]">
                      {col.weightLabel}
                    </span>
                  )}
                </th>
              ))}
              <th
                rowSpan={2}
                onClick={() => setSortBy('totalPoints')}
                className={`py-2 px-3 text-center font-extrabold cursor-pointer select-none whitespace-nowrap ${
                  sortBy === 'totalPoints'
                    ? 'bg-[#13294B] text-white'
                    : 'bg-[#13294B]/90 text-[#7BAFD4]'
                }`}
              >
                Total Rank
              </th>
            </tr>

            <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
              {COLUMNS.map((col) => (
                <React.Fragment key={`${col.key}-sub`}>
                  <th className="py-1 px-2 text-right font-semibold">Stat</th>
                  <th className="py-1 px-1.5 text-center font-semibold border-r border-slate-200">
                    Rk
                  </th>
                </React.Fragment>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={20} className="py-8 text-center text-slate-400">
                  Loading Tough Board...
                </td>
              </tr>
            ) : rankedPlayers.length === 0 ? (
              <tr>
                <td colSpan={20} className="py-8 text-center text-slate-400">
                  No Men&apos;s stats synced yet for {season}.
                </td>
              </tr>
            ) : (
              rankedPlayers.map((player, idx) => (
                <tr key={player.playerId} className="hover:bg-slate-50">
                                                                   <td className="py-2 px-3 font-semibold text-[#13294B] sticky left-0 bg-white z-10 border-r border-slate-200 whitespace-nowrap">
                    <span className="inline-block w-5 text-slate-400 tnum font-bold">
                      {idx + 1}.
                    </span>
                    {formatToughLastName(player.playerName)}
                    {slackerNames?.has(player.playerName.trim().toLowerCase()) && (
                      <span className="ml-1.5" title="Slacker (10+ days without logging a drill)">
                        🐌
                      </span>
                    )}
                  </td>

                  {COLUMNS.map((col) => (
                    <React.Fragment key={`${player.playerId}-${col.key}`}>
                      <td className="py-2 px-2 text-right tnum font-semibold text-slate-800 whitespace-nowrap">
                        {formatStat(player.stats[col.key], col)}
                      </td>
                      <td className="py-2 px-1.5 text-center border-r border-slate-200 whitespace-nowrap">
                        <span
                          className={`inline-block min-w-[26px] rounded px-1 py-0.5 tnum text-[11px] ${getRankBadgeStyle(
                            player.ranks[col.key]
                          )}`}
                        >
                          {player.ranks[col.key] ?? '—'}
                        </span>
                      </td>
                    </React.Fragment>
                  ))}

                  <td className="py-2 px-3 text-center tnum font-extrabold text-sm text-[#13294B] bg-[#7BAFD4]/15 whitespace-nowrap">
                    {player.totalPoints}
                  </td>
                </tr>
              ))
            )}
          </tbody>

          <tfoot>
            <tr className="bg-[#13294B] text-white border-t-2 border-[#7BAFD4]">
              <td className="py-2.5 px-3 font-bold uppercase tracking-wider text-[11px] sticky left-0 bg-[#13294B] z-10 border-r border-[#7BAFD4]/30 whitespace-nowrap text-[#7BAFD4]">
                All-Time Record
              </td>
              {COLUMNS.map((col) => {
                const rec = records[col.key];
                return (
                  <td
                    key={`rec-${col.key}`}
                    colSpan={2}
                    className="py-2 px-2 text-center border-r border-[#7BAFD4]/20 whitespace-nowrap"
                  >
                    {rec ? (
                      <div className="leading-tight">
                        <div className="tnum font-bold text-xs text-[#7BAFD4]">
                          {formatStat(rec.record_value, col)}
                        </div>
                        <div className="text-[10px] text-slate-300 truncate max-w-[110px] mx-auto">
                          {formatRecordHolderName(rec.holder_name)}
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                );
              })}
              <td className="py-2 px-3 text-center text-[10px] font-semibold uppercase tracking-wider text-[#7BAFD4]">
                UNC Best
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};
