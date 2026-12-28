import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { INITIAL_POWER_ROUNDS } from "./powerRankings";

export interface QualifyingRound {
  id: string;
  label: string; // e.g. "Round 1", "Round 2"
  date: string;
  scores: Record<string, number>;
}

export interface QualifyingState {
  title: string;
  rounds: QualifyingRound[];
}

export interface QualifyingStandingRow {
  rank: number;
  prevRank: number | null;
  rankChange: number;
  player: string;
  roundScores: number[];
  total: number;
  roundsPlayed: number;
}

export const QUALIFYING_QUERY_KEY = ["qualifying-state"] as const;
const LOCAL_STORAGE_KEY = "carolina_golf_qualifying_v1";

export const DEFAULT_QUALIFYING_STATE: QualifyingState = {
  title: "Amer Ari Invitational Qualifying",
  rounds: [],
};

export const DEFAULT_MENS_ROSTER: string[] = Array.from(
  new Set(INITIAL_POWER_ROUNDS.flatMap((r) => Object.keys(r.scores))),
);

function getSupabaseRestConfig() {
  const rawUrl = (import.meta.env.VITE_SUPABASE_URL || "").trim();
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();
  if (!rawUrl || !anonKey) return null;
  const baseUrl = rawUrl.replace(/\/+$/, "").replace(/\/rest\/v1$/i, "");
  return { baseUrl, anonKey };
}

async function fetchQualifyingState(): Promise<QualifyingState> {
  const cfg = getSupabaseRestConfig();
  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.baseUrl}/rest/v1/settings?key=eq.qualifying_leaderboard&select=value`,
        {
          headers: {
            apikey: cfg.anonKey,
            Authorization: `Bearer ${cfg.anonKey}`,
          },
        },
      );
      if (res.ok) {
        const rows = (await res.json()) as { value?: QualifyingState }[];
        if (rows?.[0]?.value && typeof rows[0].value.title === "string") {
          try {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(rows[0].value));
          } catch {}
          return rows[0].value;
        }
      }
    } catch {}
  }

  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as QualifyingState;
      if (parsed && typeof parsed.title === "string" && Array.isArray(parsed.rounds)) {
        return parsed;
      }
    }
  } catch {}

  return DEFAULT_QUALIFYING_STATE;
}

async function persistQualifyingState(next: QualifyingState): Promise<QualifyingState> {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
  } catch {}

  const cfg = getSupabaseRestConfig();
  if (cfg) {
    try {
      await fetch(`${cfg.baseUrl}/rest/v1/settings?on_conflict=key`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: cfg.anonKey,
          Authorization: `Bearer ${cfg.anonKey}`,
          Prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify({
          key: "qualifying_leaderboard",
          value: next,
        }),
      });
    } catch {}
  }

  return next;
}

export function useQualifyingState() {
  const q = useQuery({
    queryKey: QUALIFYING_QUERY_KEY,
    queryFn: fetchQualifyingState,
    refetchInterval: 30_000,
  });
  return {
    ...q,
    qualifying: q.data ?? DEFAULT_QUALIFYING_STATE,
  };
}

export function useSaveQualifyingState() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: persistQualifyingState,
    onSuccess: (next) => {
      qc.setQueryData(QUALIFYING_QUERY_KEY, next);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: QUALIFYING_QUERY_KEY });
    },
  });
}

export function formatQualifyingLastName(fullName: string): string {
  const trimmed = fullName.trim();
  if (trimmed === "Niall Sheils Donegan") return "Sheils Donegan";
  const parts = trimmed.split(/\s+/);
  return parts.length > 1 ? parts.slice(1).join(" ") : trimmed;
}

export function computeQualifyingStandings(
  rounds: QualifyingRound[],
): QualifyingStandingRow[] {
  if (rounds.length === 0) return [];

  const playerSet = new Set<string>();
  rounds.forEach((r) => Object.keys(r.scores).forEach((p) => playerSet.add(p)));
  const players = Array.from(playerSet);

  // Previous round cumulative ranks (comparing R1..Rn-1 vs R1..Rn)
  const prevRankMap = new Map<string, number>();
  if (rounds.length >= 2) {
    const prevRounds = rounds.slice(0, -1);
    const prevEntries = players
      .map((player) => {
        const scores = prevRounds
          .map((r) => r.scores[player])
          .filter((v): v is number => typeof v === "number");
        return {
          player,
          roundsPlayed: scores.length,
          total: scores.reduce((a, b) => a + b, 0),
        };
      })
      .filter((e) => e.roundsPlayed > 0)
      .sort((a, b) => b.roundsPlayed - a.roundsPlayed || a.total - b.total);

    prevEntries.forEach((entry, idx) => {
      if (idx > 0 && prevEntries[idx - 1].total === entry.total && prevEntries[idx - 1].roundsPlayed === entry.roundsPlayed) {
        prevRankMap.set(entry.player, prevRankMap.get(prevEntries[idx - 1].player)!);
      } else {
        prevRankMap.set(entry.player, idx + 1);
      }
    });
  }

  const currentEntries = players
    .map((player) => {
      const roundScores = rounds
        .map((r) => r.scores[player])
        .filter((v): v is number => typeof v === "number");
      return {
        player,
        roundScores,
        roundsPlayed: roundScores.length,
        total: roundScores.reduce((a, b) => a + b, 0),
      };
    })
    .filter((e) => e.roundsPlayed > 0)
    .sort((a, b) => b.roundsPlayed - a.roundsPlayed || a.total - b.total);

  const rows: QualifyingStandingRow[] = [];
  currentEntries.forEach((entry, idx) => {
    const isTie =
      idx > 0 &&
      currentEntries[idx - 1].total === entry.total &&
      currentEntries[idx - 1].roundsPlayed === entry.roundsPlayed;
    const rank = isTie ? rows[idx - 1].rank : idx + 1;
    const prevRank = prevRankMap.get(entry.player) ?? null;
    const rankChange = prevRank !== null ? prevRank - rank : 0;

    rows.push({
      rank,
      prevRank,
      rankChange,
      player: entry.player,
      roundScores: entry.roundScores,
      total: entry.total,
      roundsPlayed: entry.roundsPlayed,
    });
  });

  return rows;
}
