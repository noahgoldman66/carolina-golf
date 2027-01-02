import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost } from "./api";

export interface Drill345PlayerRecord {
  player: string;
  makes: number;
  opps: number;
  prevRank: number | null;
}

export interface Drill345Session {
  id: string;
  date: string;
  entries: Record<string, { makes: number; opps: number }>;
  prevSnapshot: Drill345PlayerRecord[];
}

export interface Drill345State {
  records: Drill345PlayerRecord[];
  sessions: Drill345Session[];
  updatedAt: string | null;
}

export interface Drill345RankedRow {
  rank: number;
  player: string;
  makes: number;
  opps: number;
  pct: number;
  isPerfect: boolean;
  prevRank: number | null;
  rankChange: number;
}

export const INITIAL_DRILL_345_RECORDS: Drill345PlayerRecord[] = [
  { player: "Niall Sheils Donegan", makes: 8, opps: 8, prevRank: 1 },
  { player: "Grant Roscich", makes: 8, opps: 8, prevRank: 1 },
  { player: "Preston Hage", makes: 7, opps: 8, prevRank: 3 },
  { player: "Misha Golod", makes: 6, opps: 7, prevRank: 4 },
  { player: "Ethan Paschal", makes: 4, opps: 5, prevRank: 5 },
  { player: "Sihan Sandhu", makes: 6, opps: 8, prevRank: 6 },
  { player: "Carson Bertagnole", makes: 6, opps: 8, prevRank: 6 },
  { player: "Coltrane Mittag", makes: 5, opps: 7, prevRank: 8 },
  { player: "Asher Vargas", makes: 5, opps: 8, prevRank: 9 },
  { player: "Mack Edwards", makes: 4, opps: 7, prevRank: 10 },
];

export const INITIAL_DRILL_345_STATE: Drill345State = {
  records: INITIAL_DRILL_345_RECORDS,
  sessions: [],
  updatedAt: null,
};

export function computeDrill345Standings(records: Drill345PlayerRecord[]): Drill345RankedRow[] {
  const valid = records.filter((r) => r.opps > 0);
  const sorted = [...valid].sort((a, b) => {
    const aPerf = a.makes === a.opps;
    const bPerf = b.makes === b.opps;
    if (aPerf && !bPerf) return -1;
    if (!aPerf && bPerf) return 1;
    if (aPerf && bPerf) {
      return b.makes - a.makes || a.player.localeCompare(b.player);
    }
    const aPct = a.makes / a.opps;
    const bPct = b.makes / b.opps;
    if (Math.abs(bPct - aPct) > 1e-9) return bPct - aPct;
    return b.makes - a.makes || a.player.localeCompare(b.player);
  });

  const out: Drill345RankedRow[] = [];
  for (let idx = 0; idx < sorted.length; idx++) {
    const r = sorted[idx];
    const pct = r.opps > 0 ? (r.makes / r.opps) * 100 : 0;
    const isPerfect = r.makes === r.opps && r.opps > 0;
    const prev = idx > 0 ? out[idx - 1] : null;
    const isTie =
      prev !== null &&
      prev.isPerfect === isPerfect &&
      (isPerfect
        ? prev.makes === r.makes
        : Math.abs(prev.pct - pct) <= 1e-9 && prev.makes === r.makes);

    const rank = isTie && prev ? prev.rank : idx + 1;
    const rankChange = r.prevRank !== null ? r.prevRank - rank : 0;
    out.push({
      rank,
      player: r.player,
      makes: r.makes,
      opps: r.opps,
      pct,
      isPerfect,
      prevRank: r.prevRank,
      rankChange,
    });
  }
  return out;
}

export const DRILL_345_KEY = ["drill-345"];

export function useDrill345State() {
  const query = useQuery({
    queryKey: DRILL_345_KEY,
    queryFn: () => apiGet<Drill345State>("/drill-345"),
    refetchInterval: 30_000,
  });
  return {
    state: query.data ?? INITIAL_DRILL_345_STATE,
    isLoading: query.isLoading,
    isError: query.isError,
  };
}

export function useSaveDrill345State(pin: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      state: Drill345State;
      notifyTitle?: string;
      notifyMessage?: string;
    }) => apiPost<Drill345State>(`/coach/drill-345?coach_pin=${encodeURIComponent(pin)}`, payload),
    onSuccess: (saved) => {
      qc.setQueryData(DRILL_345_KEY, saved);
    },
  });
}
