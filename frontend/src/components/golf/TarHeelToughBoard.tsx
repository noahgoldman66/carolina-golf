import React, { useEffect, useState, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { usePowerRounds } from '@/lib/powerRankings';
import { DEFAULT_MENS_ROSTER } from '@/lib/qualifying';
import {
  type StatKey,
  type ToughBoardPlayer,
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

export const TarHeelToughBoard: React.FC<{ season?: string }> = ({ season = '2026-27' }) => {
  const { rounds: powerRounds } = usePowerRounds();
  const [statsRows, setStatsRows] = useState<any[]>([]);
  const [scorecardsRows, setScorecardsRows] = useState<any[]>([]);
  const [records, setRecords] = useState<Record<string, AllTimeRecord>>({});
  const [teamFilter, setTeamFilter] = useState<'Men' | 'Women'>('Men');
  const [sortBy, setSortBy] = useState<'totalPoints' | StatKey>('totalPoints');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadBoard() {
      if (!supabase) {
        setLoading(false);
        return;
      }
      setLoading(true);

      const [{ data: statsData }, { data: scorecardsData }, { data: recData }] =
        await Promise.all([
          supabase.from('tough_board_stats').select('*').eq('season', season),
          supabase.from('tough_board_scorecards').select('player_id, pars, scores').eq('season', season),
          supabase.from('tough_board_records').select('*'),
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

  const rawPlayers = useMemo(() => {
    // Ensure all Men's roster players appear automatically even before Upgame CSV upload
    const byName = new Map<string, any>();
    for (const name of DEFAULT_MENS_ROSTER) {
      byName.set(name.toLowerCase(), {
        player_id: name,
        player_name: name,
        team: 'Men',
      });
    }
    for (const s of statsRows) {
      byName.set(s.player_name.toLowerCase(), s);
    }

    return Array.from(byName.values()).map((s: any) => {
      const playerCards = scorecardsRows.filter((c: any) => c.player_id === s.player_id);
      const momentum = calculateMomentumStats(playerCards);
      const avgs = calculateScoringAveragesFromPowerRounds(powerRounds, s.player_name);

      return {
        playerId: s.player_id || s.player_name,
        playerName: s.player_name,
        team: (s.team === 'Women' ? 'Women' : 'Men') as 'Men' | 'Women',
        stats: {
          scramblePct: s.scramble_pct ?? null,
          sgSand: s.sg_sand ?? null,
          putt3to6Pct: s.putt_3_6_pct ?? null,
          threePuttPct: s.three_putt_pct ?? null,
          girPct: s.gir_pct ?? null,
          qualifyingAvg: avgs.qualifyingAvg,
          tournamentAvg: avgs.tournamentAvg,
          gasPedal: momentum.gasPedal ?? s.gas_pedal_manual ?? null,
          bounceBackPct: momentum.bounceBackPct ?? s.bounce_back_manual ?? null,
        },
      };
    });
  }, [statsRows, scorecardsRows, powerRounds]);

  const rankedPlayers = useMemo(() => {
    const teamPlayers = rawPlayers.filter((p) => p.team === teamFilter);
    const ranked = rankToughBoardPlayers(teamPlayers);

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
  }, [rawPlayers, teamFilter, sortBy]);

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
      <div className="bg-[#13294B] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-white flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#7BAFD4]" />
            TAR HEEL TOUGH BOARD
          </h2>
          <p className="text-xs text-[#7BAFD4]">
            Season {season} • Lowest Total Rank Wins • Tourn Avg Weighted 1.5x
          </p>
        </div>

        <div className="flex rounded-lg bg-[#0B192E] p-1 text-xs font-semibold">
          {(['Men', 'Women'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTeamFilter(t)}
              className={`px-3 py-1 rounded-md transition ${
                teamFilter === t
                  ? 'bg-[#7BAFD4] text-[#13294B]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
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
                  No {teamFilter}&apos;s stats synced yet for {season}.
                </td>
              </tr>
            ) : (
              rankedPlayers.map((player, idx) => (
                <tr key={player.playerId} className="hover:bg-slate-50">
                  <td className="py-2 px-3 font-semibold text-[#13294B] sticky left-0 bg-white z-10 border-r border-slate-200 whitespace-nowrap">
                    <span className="inline-block w-5 text-slate-400 font-mono">
                      {idx + 1}.
                    </span>
                    {player.playerName}
                  </td>

                  {COLUMNS.map((col) => (
                    <React.Fragment key={`${player.playerId}-${col.key}`}>
                      <td className="py-2 px-2 text-right font-mono text-slate-800 whitespace-nowrap">
                        {formatStat(player.stats[col.key], col)}
                      </td>
                      <td className="py-2 px-1.5 text-center border-r border-slate-200 whitespace-nowrap">
                        <span
                          className={`inline-block min-w-[26px] rounded px-1 py-0.5 font-mono text-[11px] ${getRankBadgeStyle(
                            player.ranks[col.key]
                          )}`}
                        >
                          {player.ranks[col.key] ?? '—'}
                        </span>
                      </td>
                    </React.Fragment>
                  ))}

                  <td className="py-2 px-3 text-center font-mono font-extrabold text-sm text-[#13294B] bg-[#7BAFD4]/15 whitespace-nowrap">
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
                        <div className="font-mono font-bold text-xs text-[#7BAFD4]">
                          {formatStat(rec.record_value, col)}
                        </div>
                        <div className="text-[10px] text-slate-300 truncate max-w-[110px] mx-auto">
                          {rec.holder_name}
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
