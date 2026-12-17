import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost } from "./api";

export type RoundType = "Qualifying" | "Tournament";

export interface PowerRound {
  id: string;
  name: string;
  date: string;
  type: RoundType;
  scores: Record<string, number>;
}

export interface PowerRankRow {
  rank: number;
  prevRank: number | null;
  rankChange: number;
  player: string;
  rating: number;
  prevRating: number | null;
}

export interface H2HRoundDetail {
  roundId: string;
  roundName: string;
  date: string;
  type: RoundType;
  p1Score: number;
  p2Score: number;
  margin: number;
  result: "Won" | "Loss" | "Tie";
}

export interface H2HSummary {
  wins: number;
  losses: number;
  ties: number;
  plusMinus: number;
  details: H2HRoundDetail[];
}

export interface PowerRoundsOut {
  rounds: PowerRound[];
}

export const INITIAL_POWER_ROUNDS: PowerRound[] = [
  { id: "r1", name: "Q 8.19.26", date: "2026-08-19", type: "Qualifying", scores: { "Niall Sheils Donegan": 71, "Carson Bertagnole": 71, "Sihan Sandhu": 67, "Grant Roscich": 68, "Coltrane Mittag": 74, "Preston Hage": 75, "Asher Vargas": 69, "Misha Golod": 70, "Ethan Paschal": 67, "Mack Edwards": 79 } },
  { id: "r2", name: "Q 8.24.26", date: "2026-08-24", type: "Qualifying", scores: { "Niall Sheils Donegan": 65, "Carson Bertagnole": 70, "Sihan Sandhu": 69, "Grant Roscich": 72, "Coltrane Mittag": 75, "Preston Hage": 75, "Asher Vargas": 68, "Misha Golod": 76, "Ethan Paschal": 76, "Mack Edwards": 69 } },
  { id: "r3", name: "Q 8.26.26", date: "2026-08-26", type: "Qualifying", scores: { "Niall Sheils Donegan": 75, "Carson Bertagnole": 66, "Sihan Sandhu": 77, "Grant Roscich": 75, "Coltrane Mittag": 77, "Preston Hage": 73, "Asher Vargas": 75, "Misha Golod": 69, "Ethan Paschal": 68, "Mack Edwards": 71 } },
  { id: "r4", name: "Q 8.28.26", date: "2026-08-28", type: "Qualifying", scores: { "Sihan Sandhu": 72, "Grant Roscich": 68, "Misha Golod": 66 } },
  { id: "r5", name: "Q 8.31.26", date: "2026-08-31", type: "Qualifying", scores: { "Coltrane Mittag": 70, "Preston Hage": 71, "Mack Edwards": 72 } },
  { id: "r6", name: "Knoxville Rd 1", date: "2026-09-01", type: "Tournament", scores: { "Carson Bertagnole": 66, "Sihan Sandhu": 72, "Grant Roscich": 70, "Asher Vargas": 73, "Misha Golod": 69, "Ethan Paschal": 73 } },
  { id: "r7", name: "Knoxville Rd 2", date: "2026-09-01", type: "Tournament", scores: { "Carson Bertagnole": 69, "Sihan Sandhu": 66, "Grant Roscich": 69, "Asher Vargas": 70, "Misha Golod": 71, "Ethan Paschal": 72 } },
  { id: "r8", name: "Knoxville Rd 3", date: "2026-09-01", type: "Tournament", scores: { "Carson Bertagnole": 67, "Sihan Sandhu": 76, "Grant Roscich": 67, "Asher Vargas": 70, "Misha Golod": 70, "Ethan Paschal": 74 } },
  { id: "r9", name: "Q 9.2.26", date: "2026-09-02", type: "Qualifying", scores: { "Coltrane Mittag": 71, "Preston Hage": 68, "Mack Edwards": 72 } },
  { id: "r10", name: "Q 9.5.26", date: "2026-09-05", type: "Qualifying", scores: { "Sihan Sandhu": 73, "Coltrane Mittag": 74, "Preston Hage": 72, "Asher Vargas": 77, "Misha Golod": 79, "Ethan Paschal": 76, "Mack Edwards": 77 } },
  { id: "r11", name: "Q 9.7.26", date: "2026-09-07", type: "Qualifying", scores: { "Carson Bertagnole": 67, "Sihan Sandhu": 79, "Coltrane Mittag": 82, "Asher Vargas": 78, "Misha Golod": 81, "Ethan Paschal": 75, "Mack Edwards": 80 } },
  { id: "r12", name: "Sahalee Rd 1", date: "2026-09-12", type: "Tournament", scores: { "Carson Bertagnole": 79, "Grant Roscich": 74, "Coltrane Mittag": 76, "Asher Vargas": 76, "Ethan Paschal": 73 } },
  { id: "r13", name: "Sahalee Rd 2", date: "2026-09-12", type: "Tournament", scores: { "Carson Bertagnole": 69, "Grant Roscich": 77, "Coltrane Mittag": 78, "Asher Vargas": 73, "Ethan Paschal": 79 } },
  { id: "r14", name: "Sahalee Rd 3", date: "2026-09-12", type: "Tournament", scores: { "Carson Bertagnole": 74, "Grant Roscich": 76, "Coltrane Mittag": 77, "Asher Vargas": 73, "Ethan Paschal": 79 } },
  { id: "r15", name: "RMI Rd 1", date: "2026-09-18", type: "Tournament", scores: { "Coltrane Mittag": 69, "Preston Hage": 72, "Misha Golod": 75, "Mack Edwards": 71 } },
  { id: "r16", name: "RMI Rd 2", date: "2026-09-18", type: "Tournament", scores: { "Coltrane Mittag": 70, "Preston Hage": 70, "Misha Golod": 74, "Mack Edwards": 79 } },
  { id: "r17", name: "Q 9.23.26", date: "2026-09-23", type: "Qualifying", scores: { "Coltrane Mittag": 78, "Preston Hage": 75, "Asher Vargas": 78 } },
  { id: "r18", name: "Ben Hogan Rd 1", date: "2026-09-28", type: "Tournament", scores: { "Niall Sheils Donegan": 61, "Carson Bertagnole": 69, "Grant Roscich": 72, "Preston Hage": 73, "Asher Vargas": 69 } },
  { id: "r19", name: "Ben Hogan Rd 2", date: "2026-09-28", type: "Tournament", scores: { "Niall Sheils Donegan": 75, "Carson Bertagnole": 74, "Grant Roscich": 71, "Preston Hage": 69, "Asher Vargas": 71 } },
  { id: "r20", name: "Ben Hogan Rd 3", date: "2026-09-28", type: "Tournament", scores: { "Niall Sheils Donegan": 75, "Carson Bertagnole": 72, "Grant Roscich": 77, "Preston Hage": 76, "Asher Vargas": 73 } },
  { id: "r21", name: "ECU Rd 1", date: "2026-10-03", type: "Tournament", scores: { "Coltrane Mittag": 72, "Misha Golod": 71, "Ethan Paschal": 69, "Mack Edwards": 69 } },
  { id: "r22", name: "ECU Rd 2", date: "2026-10-03", type: "Tournament", scores: { "Coltrane Mittag": 71, "Misha Golod": 77, "Ethan Paschal": 75, "Mack Edwards": 74 } },
  { id: "r23", name: "ECU Rd 3", date: "2026-10-03", type: "Tournament", scores: { "Coltrane Mittag": 68, "Misha Golod": 70, "Ethan Paschal": 76, "Mack Edwards": 72 } },
  { id: "r24", name: "ND Rd 1", date: "2026-10-06", type: "Tournament", scores: { "Niall Sheils Donegan": 68, "Carson Bertagnole": 68, "Grant Roscich": 76, "Coltrane Mittag": 74, "Preston Hage": 72, "Asher Vargas": 77, "Misha Golod": 71 } },
  { id: "r25", name: "ND Rd 2", date: "2026-10-06", type: "Tournament", scores: { "Niall Sheils Donegan": 73, "Carson Bertagnole": 69, "Grant Roscich": 71, "Coltrane Mittag": 69, "Preston Hage": 66, "Asher Vargas": 73, "Misha Golod": 74 } },
  { id: "r26", name: "ND Rd 3", date: "2026-10-06", type: "Tournament", scores: { "Niall Sheils Donegan": 68, "Carson Bertagnole": 69, "Grant Roscich": 70, "Coltrane Mittag": 71, "Preston Hage": 74, "Asher Vargas": 80, "Misha Golod": 72 } },
  { id: "r27", name: "Q 10.9.26", date: "2026-10-09", type: "Qualifying", scores: { "Grant Roscich": 66, "Coltrane Mittag": 72, "Preston Hage": 68, "Asher Vargas": 78, "Misha Golod": 69, "Ethan Paschal": 76, "Mack Edwards": 73 } },
  { id: "r28", name: "Elon Rd 1", date: "2026-10-14", type: "Tournament", scores: { "Preston Hage": 67, "Ethan Paschal": 73 } },
  { id: "r29", name: "Elon Rd 2", date: "2026-10-14", type: "Tournament", scores: { "Preston Hage": 75, "Ethan Paschal": 63 } },
  { id: "r30", name: "Elon Rd 3", date: "2026-10-14", type: "Tournament", scores: { "Preston Hage": 71, "Ethan Paschal": 63 } },
  { id: "r31", name: "Will Cup Rd 1", date: "2026-10-20", type: "Tournament", scores: { "Niall Sheils Donegan": 71, "Carson Bertagnole": 73, "Grant Roscich": 78, "Coltrane Mittag": 78, "Preston Hage": 74, "Asher Vargas": 76, "Misha Golod": 76, "Ethan Paschal": 76, "Mack Edwards": 74 } },
  { id: "r32", name: "Will Cup Rd 2", date: "2026-10-20", type: "Tournament", scores: { "Niall Sheils Donegan": 74, "Carson Bertagnole": 74, "Grant Roscich": 74, "Coltrane Mittag": 70, "Preston Hage": 79, "Asher Vargas": 73, "Misha Golod": 77, "Ethan Paschal": 76, "Mack Edwards": 79 } },
  { id: "r33", name: "Will Cup Rd 3", date: "2026-10-20", type: "Tournament", scores: { "Niall Sheils Donegan": 71, "Carson Bertagnole": 66, "Grant Roscich": 76, "Coltrane Mittag": 74, "Preston Hage": 68, "Asher Vargas": 76, "Misha Golod": 70, "Ethan Paschal": 77, "Mack Edwards": 73 } },
];
export const POWER_ROUNDS_KEY = ["power-rounds"] as const;

/** Shared rounds (MongoDB via FastAPI, or Supabase settings in Supabase mode) — every phone sees the same data. */
export function usePowerRounds() {
  const q = useQuery({
    queryKey: POWER_ROUNDS_KEY,
    queryFn: async () => (await apiGet<PowerRoundsOut>("/power-rounds")).rounds,
    refetchInterval: 30_000,
  });
  // Offline / no backend: fall back to the default spreadsheet rounds so the page still renders.
  return { ...q, rounds: q.isError || !q.data ? INITIAL_POWER_ROUNDS : q.data };
}

/** Coach-only: replace the whole rounds array. */
export function useSavePowerRounds(coachPin: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { rounds: PowerRound[]; notifyTitle?: string; notifyMessage?: string }) =>
      (await apiPost<PowerRoundsOut>(`/coach/power-rounds?coach_pin=${encodeURIComponent(coachPin)}`, payload)).rounds,
    onSuccess: (rounds) => qc.setQueryData(POWER_ROUNDS_KEY, rounds),
    onSettled: () => qc.invalidateQueries({ queryKey: POWER_ROUNDS_KEY }),
  });
}

export function getTimeDecayWeight(roundDateStr: string, asOfDateStr: string): number {
  const rDate = new Date(roundDateStr + "T00:00:00").getTime();
  const asOf = new Date(asOfDateStr + "T00:00:00").getTime();
  if (Number.isNaN(rDate) || Number.isNaN(asOf)) return 1.0;
  const diffDays = Math.max(0, (asOf - rDate) / (1000 * 60 * 60 * 24));
  const fourWeekBlocks = Math.floor(diffDays / 28);
  return Math.max(0.1, Number((1.0 - fourWeekBlocks * 0.1).toFixed(2)));
}

function solveRatingsForSnapshot(
  rounds: PowerRound[],
  asOfDate: string,
  tournamentsOnly: boolean,
): Map<string, number> {
  const validRounds = rounds.filter((r) => {
    if (r.date > asOfDate) return false;
    if (tournamentsOnly && r.type !== "Tournament") return false;
    return Object.keys(r.scores).length >= 2;
  });

  const playerSet = new Set<string>();
  validRounds.forEach((r) => Object.keys(r.scores).forEach((p) => playerSet.add(p)));
  const players = Array.from(playerSet);
  const n = players.length;
  const result = new Map<string, number>();
  if (n === 0) return result;

  // Anchor team mean to 72.00 (matching your sheet's exact baseline)
  const baseline = 72.0;

  if (n === 1) {
    result.set(players[0], baseline);
    return result;
  }

  const idxMap = new Map<string, number>();
  players.forEach((p, i) => idxMap.set(p, i));

  const A: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  const b: number[] = Array(n).fill(0);

  validRounds.forEach((r) => {
    // 1.5x weight for tournaments, 1.0x for qualifying (applied once)
    const typeW = r.type === "Tournament" ? 1.5 : 1.0;
    const timeW = getTimeDecayWeight(r.date, asOfDate);
    const w = typeW * timeW;
    const entries = Object.entries(r.scores);

    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const [p1, s1] = entries[i];
        const [p2, s2] = entries[j];
        const u = idxMap.get(p1)!;
        const v = idxMap.get(p2)!;
        const diff = (s1 - s2) * typeW;
        A[u][u] += w;
        A[v][v] += w;
        A[u][v] -= w;
        A[v][u] -= w;
        b[u] += w * diff;
        b[v] -= w * diff;
      }
    }
  });

  for (let i = 0; i < n; i++) {
    A[i][i] += 1e-6;
  }

  const x = Array(n).fill(0);
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[pivot][col])) pivot = row;
    }
    [M[col], M[pivot]] = [M[pivot], M[col]];
    if (Math.abs(M[col][col]) < 1e-12) continue;
    for (let row = col + 1; row < n; row++) {
      const factor = M[row][col] / M[col][col];
      for (let k = col; k <= n; k++) M[row][k] -= factor * M[col][k];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) sum -= M[i][j] * x[j];
    x[i] = Math.abs(M[i][i]) > 1e-12 ? sum / M[i][i] : 0;
  }

  const meanOffset = x.reduce((acc, val) => acc + val, 0) / n;
  players.forEach((p, i) => {
    result.set(p, Number((baseline + (x[i] - meanOffset)).toFixed(2)));
  });

  return result;
}

export function computePowerRankings(
  rounds: PowerRound[],
  tournamentsOnly = false,
): PowerRankRow[] {
  if (rounds.length === 0) return [];

  // Anchor decay to the latest round played so off-weeks don't distort ratings
  const sortedDates = [...rounds].map((r) => r.date).sort();
  const currentAsOf = sortedDates[sortedDates.length - 1];

  const prevDateObj = new Date(currentAsOf + "T00:00:00");
  prevDateObj.setDate(prevDateObj.getDate() - 7);
  const prevAsOf = prevDateObj.toISOString().slice(0, 10);

  const currentMap = solveRatingsForSnapshot(rounds, currentAsOf, tournamentsOnly);
  const prevMap = solveRatingsForSnapshot(rounds, prevAsOf, tournamentsOnly);

  const prevSorted = Array.from(prevMap.entries())
    .sort((a, b) => a[1] - b[1])
    .map(([player], idx) => [player, idx + 1] as const);
  const prevRankMap = new Map<string, number>(prevSorted);

  const currentSorted = Array.from(currentMap.entries()).sort((a, b) => a[1] - b[1]);

  return currentSorted.map(([player, rating], idx) => {
    const rank = idx + 1;
    const prevRank = prevRankMap.get(player) ?? null;
    const prevRating = prevMap.get(player) ?? null;
    const rankChange = prevRank !== null ? prevRank - rank : 0;
    return {
      rank,
      prevRank,
      rankChange,
      player,
      rating,
      prevRating,
    };
  });
}
export function computeHeadToHead(
  rounds: PowerRound[],
  player1: string,
  player2: string,
): H2HSummary {
  let wins = 0;
  let losses = 0;
  let ties = 0;
  let plusMinus = 0;
  const details: H2HRoundDetail[] = [];

  const sorted = [...rounds].sort((a, b) => a.date.localeCompare(b.date));

  for (const r of sorted) {
    const s1 = r.scores[player1];
    const s2 = r.scores[player2];
    if (s1 === undefined || s2 === undefined) continue;

    const margin = s2 - s1;
    plusMinus += margin;
    let result: "Won" | "Loss" | "Tie" = "Tie";
    if (margin > 0) {
      wins += 1;
      result = "Won";
    } else if (margin < 0) {
      losses += 1;
      result = "Loss";
    } else {
      ties += 1;
    }

    details.push({
      roundId: r.id,
      roundName: r.name,
      date: r.date,
      type: r.type,
      p1Score: s1,
      p2Score: s2,
      margin,
      result,
    });
  }

  return { wins, losses, ties, plusMinus, details };
}

export function parsePowerRankingsCsv(csvText: string): PowerRound[] {
  const lines = csvText.split(/\r?\n/).map((l) => l.split(","));
  const headerIdx = lines.findIndex(
    (cols) => cols[0]?.trim().toLowerCase() === "tournament" && cols[1]?.trim() === "#",
  );
  if (headerIdx === -1) return [];

  const headerRow = lines[headerIdx];
  const roundCols: { colIndex: number; name: string; type: RoundType; date: string }[] = [];

  let lastKnownDate = new Date().toISOString().slice(0, 10);

  for (let c = 2; c < headerRow.length; c++) {
    const rawName = (headerRow[c] || "").trim();
    if (!rawName) continue;

    const isQualifying = /^Q\s+/i.test(rawName);
    const type: RoundType = isQualifying ? "Qualifying" : "Tournament";

    const m = rawName.match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
    if (m) {
      const month = m[1].padStart(2, "0");
      const day = m[2].padStart(2, "0");
      const year = m[3].length === 2 ? `20${m[3]}` : m[3];
      lastKnownDate = `${year}-${month}-${day}`;
    }

    roundCols.push({
      colIndex: c,
      name: rawName,
      type,
      date: lastKnownDate,
    });
  }

  const rounds: PowerRound[] = roundCols.map((rc, idx) => ({
    id: `csv_${Date.now()}_${idx}`,
    name: rc.name,
    date: rc.date,
    type: rc.type,
    scores: {},
  }));

  for (let r = headerIdx + 1; r < lines.length; r++) {
    const row = lines[r];
    const playerName = (row[0] || "").trim();
    if (!playerName) break;

    roundCols.forEach((rc, idx) => {
      const val = parseFloat((row[rc.colIndex] || "").trim());
      if (!Number.isNaN(val) && val > 40 && val < 120) {
        rounds[idx].scores[playerName] = val;
      }
    });
  }

  return rounds.filter((r) => Object.keys(r.scores).length >= 2);
}
