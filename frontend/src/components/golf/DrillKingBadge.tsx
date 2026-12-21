import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Crown } from "lucide-react";
import { apiGet } from "@/lib/api";
import { formatScore, shortName } from "@/lib/golf";
import type { Drill, FeedOut } from "@/lib/types";

export function useDrillKings(drills: Drill[]) {
  const { data } = useQuery({
    queryKey: ["streak-logs"],
    queryFn: () => apiGet<FeedOut>("/feed?offset=0&limit=500"),
    staleTime: 60_000,
  });

  return useMemo(() => {
    const map: Record<string, { name: string; score: number }> = {};
    const items = data?.items ?? [];
    if (!items.length || !drills.length) return map;

    const drillById = new Map(drills.map((d) => [d.id, d]));

    for (const a of items) {
      const drill = drillById.get(a.drill_id);
      if (!drill || typeof a.score !== "number") continue;
      // For pass/fail drills, only count passes (1)
      if (drill.scoring_type === "pass_fail" && a.score < 1) continue;

      const existing = map[a.drill_id];
      const lowerIsBetter = drill.direction === "lower";
      const isBetter =
        !existing ||
        (lowerIsBetter ? a.score < existing.score : a.score > existing.score);

      if (isBetter) {
        map[a.drill_id] = {
          name: shortName(a.player_name),
          score: a.score,
        };
      }
    }

    return map;
  }, [data?.items, drills]);
}

export function DrillKingBadge({
  drill,
  king,
  compact = false,
}: {
  drill: Drill;
  king?: { name: string; score: number };
  compact?: boolean;
}) {
  if (!king) {
    if (!compact) return null;
    return (
      <div
        data-testid={`drill-king-${drill.id}`}
        className="inline-flex h-7 max-w-full items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-50 px-2 text-[11px] font-semibold text-slate-400"
      >
        <Crown className="size-3 shrink-0 text-slate-300" />
        <span className="truncate">Open Throne</span>
      </div>
    );
  }

  const formatted =
    drill.scoring_type === "pass_fail" ? "Passed" : formatScore(king.score, drill);

  if (compact) {
    return (
      <div
        title={`King of the Hill: ${king.name} (${formatted})`}
        data-testid={`drill-king-${drill.id}`}
        className="inline-flex h-7 max-w-full items-center gap-1 rounded-lg border border-[#F2B705]/60 bg-[#FFF8E1] px-2 text-[11px] font-bold text-navy"
      >
        <Crown className="size-3 shrink-0 fill-[#F2B705] text-[#9A6B00]" />
        <span className="truncate font-extrabold">{king.name}</span>
        <span className="tnum shrink-0 font-bold text-[#9A6B00]">• {formatted}</span>
      </div>
    );
  }

  return (
    <div
      data-testid={`drill-king-${drill.id}`}
      className="flex items-center gap-1.5 rounded-lg border border-[#F2B705]/60 bg-[#FFF8E1] px-2.5 py-1.5 text-xs font-bold text-navy"
    >
      <Crown className="size-3.5 shrink-0 fill-[#F2B705] text-[#9A6B00]" />
      <span className="truncate">
        King of the Hill: <span className="font-extrabold">{king.name}</span>{" "}
        <span className="tnum text-[#9A6B00]">({formatted})</span>
      </span>
    </div>
  );
}
