import type { PowerRound } from './powerRankings';

export type StatKey =
  | 'scramblePct'
  | 'sgSand'
  | 'putt3to6Pct'
  | 'threePuttPct'
  | 'girPct'
  | 'qualifyingAvg'
  | 'tournamentAvg'
  | 'gasPedal'
  | 'bounceBackPct';

export interface ToughBoardPlayer {
  playerId: string;
  playerName: string;
  team: 'Men' | 'Women';
  stats: Record<StatKey, number | null>;
  ranks: Record<StatKey, number | null>;
  totalPoints: number;
}

export interface AllTimeRecord {
  stat_key: StatKey;
  holder_name: string;
  record_value: number;
}

export interface ScorecardRecord {
  player_id: string;
  pars: number[];
  scores: number[];
}

export const LOWER_IS_BETTER: Record<StatKey, boolean> = {
  scramblePct: false,
  sgSand: false,
  putt3to6Pct: false,
  threePuttPct: true,
  girPct: false,
  qualifyingAvg: true,
  tournamentAvg: true,
  gasPedal: true,
  bounceBackPct: false,
};

export const STAT_WEIGHTS: Record<StatKey, number> = {
  scramblePct: 1,
  sgSand: 1,
  putt3to6Pct: 1,
  threePuttPct: 1,
  girPct: 1,
  qualifyingAvg: 1,
  tournamentAvg: 1.5,
  gasPedal: 1,
  bounceBackPct: 1,
};

export function calculateMomentumStats(
  scorecards: ScorecardRecord[],
  baseline?: {
    gasPedalBase?: number | null;
    bounceBackMadeBase?: number | null;
    bounceBackOppsBase?: number | null;
  }
) {
  let birdieOpportunities = 0;
  let nextHoleToParTotal = baseline?.gasPedalBase ?? 0;
  const hasGasBase = baseline?.gasPedalBase !== null && baseline?.gasPedalBase !== undefined;

  let bogeyOpportunities = baseline?.bounceBackOppsBase ?? 0;
  let bounceBacks = baseline?.bounceBackMadeBase ?? 0;

  for (const card of scorecards) {
    if (!card.pars || !card.scores || card.pars.length < 18 || card.scores.length < 18) continue;

    for (let i = 0; i < 17; i++) {
      const diff = card.scores[i] - card.pars[i];
      const nextDiff = card.scores[i + 1] - card.pars[i + 1];

      if (diff <= -1) {
        birdieOpportunities++;
        nextHoleToParTotal += nextDiff;
      }

      if (diff >= 1) {
        bogeyOpportunities++;
        if (nextDiff <= -1) {
          bounceBacks++;
        }
      }
    }
  }

  return {
    gasPedal: hasGasBase || birdieOpportunities > 0 ? nextHoleToParTotal : null,
    bounceBackPct:
      bogeyOpportunities > 0
        ? Number(((bounceBacks / bogeyOpportunities) * 100).toFixed(1))
        : null,
  };
}
export function calculateScoringAveragesFromPowerRounds(
  rounds: PowerRound[],
  playerName: string
) {
  const qualScores: number[] = [];
  const tournScores: number[] = [];

  for (const r of rounds) {
    const score = r.scores?.[playerName];
    if (typeof score !== 'number' || Number.isNaN(score)) continue;
    if (r.type === 'Qualifying') qualScores.push(score);
    if (r.type === 'Tournament') tournScores.push(score);
  }

  const avg = (arr: number[]) =>
    arr.length > 0 ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2)) : null;

  return {
    qualifyingAvg: avg(qualScores),
    tournamentAvg: avg(tournScores),
  };
}

export function rankToughBoardPlayers(
  players: Omit<ToughBoardPlayer, 'ranks' | 'totalPoints'>[]
): ToughBoardPlayer[] {
  const statKeys = Object.keys(LOWER_IS_BETTER) as StatKey[];

  const result: ToughBoardPlayer[] = players.map((p) => ({
    ...p,
    ranks: {
      scramblePct: null,
      sgSand: null,
      putt3to6Pct: null,
      threePuttPct: null,
      girPct: null,
      qualifyingAvg: null,
      tournamentAvg: null,
      gasPedal: null,
      bounceBackPct: null,
    },
    totalPoints: 0,
  }));

  for (const key of statKeys) {
    const lowerBetter = LOWER_IS_BETTER[key];
    const weight = STAT_WEIGHTS[key];

    const valid = result
      .filter((p) => p.stats[key] !== null && p.stats[key] !== undefined)
      .sort((a, b) => {
        const diff = (a.stats[key] as number) - (b.stats[key] as number);
        return lowerBetter ? diff : -diff;
      });

    let i = 0;
    while (i < valid.length) {
      let j = i;
      while (j + 1 < valid.length && valid[j + 1].stats[key] === valid[i].stats[key]) {
        j++;
      }
      const baseRank = (i + 1 + (j + 1)) / 2;
      const weightedRank = Number((baseRank * weight).toFixed(2));

      for (let k = i; k <= j; k++) {
        valid[k].ranks[key] = weightedRank;
      }
      i = j + 1;
    }

    const missingPenalty = Number(((valid.length + 1) * weight).toFixed(2));
    for (const p of result) {
      if (p.ranks[key] === null) {
        p.ranks[key] = missingPenalty;
      }
    }
  }

  for (const p of result) {
    const sum = statKeys.reduce((acc, key) => acc + (p.ranks[key] ?? 0), 0);
    p.totalPoints = Number(sum.toFixed(2));
  }

  return result.sort((a, b) => a.totalPoints - b.totalPoints);
}

export function parseUpgameCsv(csvText: string) {
  const lines = csvText.trim().split(/\r?\n/);
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const findCol = (keywords: string[]) =>
    headers.findIndex((h) => keywords.some((k) => h.includes(k)));

  const nameIdx = findCol(['player', 'name']);
  const scrambleIdx = findCol(['scramble']);
  const sandIdx = findCol(['sand']);
  const putt36Idx = findCol(['3-6', '3 to 6', '3_6']);
  const threePuttIdx = findCol(['3-putt', '3 putt', 'three putt']);
  const girIdx = findCol(['gir']);

  const cleanNum = (val?: string) => {
    if (!val) return null;
    const n = parseFloat(val.replace(/[%+]/g, '').trim());
    return Number.isNaN(n) ? null : n;
  };

  return lines
    .slice(1)
    .map((line) => {
      const cols = line.split(',');
      return {
        playerName: cols[nameIdx]?.trim() || '',
        scramble_pct: scrambleIdx >= 0 ? cleanNum(cols[scrambleIdx]) : null,
        sg_sand: sandIdx >= 0 ? cleanNum(cols[sandIdx]) : null,
        putt_3_6_pct: putt36Idx >= 0 ? cleanNum(cols[putt36Idx]) : null,
        three_putt_pct: threePuttIdx >= 0 ? cleanNum(cols[threePuttIdx]) : null,
        gir_pct: girIdx >= 0 ? cleanNum(cols[girIdx]) : null,
      };
    })
    .filter((row) => row.playerName.length > 0);
}
