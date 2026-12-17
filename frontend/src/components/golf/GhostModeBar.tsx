import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Crown } from "lucide-react";
import { apiGet } from "@/lib/api";
import { formatScore, shortName } from "@/lib/golf";
import type { Drill, FeedOut } from "@/lib/types";

interface GhostModeBarProps {
  drill: Drill;
  playerId: string;
  currentScore: string;
  mm?: string;
  ss?: string;
  trackerShots?: number;
  trackerTarget?: number;
}

export function GhostModeBar({
  drill,
  playerId,
  currentScore,
  mm = "",
  ss = "",
  trackerShots = 0,
  trackerTarget = 0,
}: GhostModeBarProps) {
  const [enabled, setEnabled] = useState(true);
  const [targetMode, setTargetMode] = useState<"pb" | "king">("pb");

  // Pull player's drill context (includes pb and overall drill record)
  const ctx = useQuery({
    queryKey: ["drill-context", drill.id, playerId],
    queryFn: () => apiGet<any>(`/drills/${drill.id}/context?player_id=${playerId}`),
    enabled: !!playerId && drill.scoring_type !== "pass_fail",
  });

  // Pull recent feed attempts to find PB fallback and the King of the Hill holder's name
  const feed = useQuery({
    queryKey: ["streak-logs"],
    queryFn: () => apiGet<FeedOut>("/feed?offset=0&limit=500"),
    staleTime: 60_000,
    enabled: !!playerId && drill.scoring_type !== "pass_fail",
  });

  if (!playerId || drill.scoring_type === "pass_fail") return null;

  const allDrillAttempts = (feed.data?.items ?? []).filter(
    (a) => a.drill_id === drill.id && typeof a.score === "number"
  );
  const playerAttempts = allDrillAttempts.filter((a) => a.player_id === playerId);

  const lowerIsBetter = drill.direction === "lower";

  // 1. Determine Player's Personal Best (PB)
  let pbScore: number | null =
    typeof ctx.data?.pb === "number"
      ? ctx.data.pb
      : typeof ctx.data?.personal_best === "number"
      ? ctx.data.personal_best
      : typeof ctx.data?.best_score === "number"
      ? ctx.data.best_score
      : null;

  if (pbScore === null && playerAttempts.length > 0) {
    pbScore = playerAttempts.reduce(
      (best, cur) => (lowerIsBetter ? Math.min(best, cur.score) : Math.max(best, cur.score)),
      playerAttempts[0].score
    );
  }

  // 2. Determine King of the Hill (#1 Drill Record + Holder Name)
  let kingHolder: { name: string; score: number } | null = null;
  if (allDrillAttempts.length > 0) {
    const bestAttempt = allDrillAttempts.reduce((best, cur) => {
      const isBetter = lowerIsBetter ? cur.score < best.score : cur.score > best.score;
      return isBetter ? cur : best;
    }, allDrillAttempts[0]);
    kingHolder = {
      name: shortName(bestAttempt.player_name),
      score: bestAttempt.score,
    };
  }

  const recordFromCtx = typeof ctx.data?.record === "number" ? ctx.data.record : null;
  const kingScore: number | null =
    recordFromCtx !== null && kingHolder !== null
      ? lowerIsBetter
        ? Math.min(recordFromCtx, kingHolder.score)
        : Math.max(recordFromCtx, kingHolder.score)
      : recordFromCtx ?? kingHolder?.score ?? null;

  const kingName =
    kingHolder && kingScore === kingHolder.score ? kingHolder.name : "Record";

  // Hide Ghost Mode only if neither a PB nor a King record exists yet
  if (pbScore === null && kingScore === null) return null;

  // Pick active target score (auto-switches to King if player has no PB yet)
  const activeMode: "pb" | "king" =
    targetMode === "pb" && pbScore !== null
      ? "pb"
      : kingScore !== null
      ? "king"
      : "pb";

  const targetScore = activeMode === "pb" ? pbScore! : kingScore!;

  // Parse live score entered so far
  let liveVal: number | null = null;
  if (drill.scoring_type === "time") {
    const m = parseInt(mm || "0", 10);
    const s = parseInt(ss || "0", 10);
    if (m > 0 || s > 0) liveVal = m * 60 + s;
  } else {
    const parsed = parseFloat(currentScore);
    if (!Number.isNaN(parsed) && currentScore.trim() !== "") {
      liveVal = parsed;
    }
  }

  // Calculate expected pace if mid-way through a multi-shot tracker
  const inProgressTracker = trackerTarget > 0 && trackerShots > 0 && trackerShots < trackerTarget;
  const targetAtThisPoint = inProgressTracker
    ? Math.round(((targetScore / trackerTarget) * trackerShots) * 10) / 10
    : targetScore;

  // Calculate delta vs active target (positive = ahead of pace)
  let delta: number | null = null;
  if (liveVal !== null) {
    delta = lowerIsBetter ? targetAtThisPoint - liveVal : liveVal - targetAtThisPoint;
    delta = Math.round(delta * 10) / 10;
  }

  const beatingGhost = delta !== null && delta > 0;
  const tiedGhost = delta !== null && delta === 0;

  // Progress bar fill percentage
  let progressPct = 0;
  if (inProgressTracker) {
    progressPct = Math.min(100, Math.round((trackerShots / trackerTarget) * 100));
  } else if (liveVal !== null && targetScore !== 0 && !lowerIsBetter) {
    progressPct = Math.min(100, Math.max(0, Math.round((liveVal / targetScore) * 100)));
  } else if (liveVal !== null && lowerIsBetter && liveVal > 0) {
    progressPct = Math.min(100, Math.max(0, Math.round((targetScore / liveVal) * 100)));
  }

  return (
    <div
      data-testid="ghost-mode-bar"
      className="rounded-xl border-2 border-navy/15 bg-gradient-to-r from-[#0F243E] to-[#13294B] p-3.5 text-white shadow-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <span className="mt-0.5 text-base">{activeMode === "king" ? "👑" : "👻"}</span>
          <div className="min-w-0">
            <p className="text-xs font-extrabold tracking-wide text-carolina uppercase">
              {activeMode === "king"
                ? `Ghost Mode · Racing ${kingName}`
                : "Ghost Mode · Racing Your PB"}
            </p>
            <p className="tnum text-sm font-bold text-white">
              {activeMode === "king" ? "King to Beat:" : "PB to Beat:"}{" "}
              <span className="text-[#F2B705]">{formatScore(targetScore, drill)}</span>
              {inProgressTracker && (
                <span className="ml-1.5 text-xs font-normal text-white/75">
                  (Pace at shot {trackerShots}/{trackerTarget}: {targetAtThisPoint})
                </span>
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setEnabled(!enabled)}
          className="shrink-0 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white/80 hover:bg-white/20"
        >
          {enabled ? "Hide" : "Show"}
        </button>
      </div>

      {enabled && (
        <div className="mt-2.5 space-y-2.5">
          {/* Toggle between My PB and King of the Hill when both exist */}
          {pbScore !== null && kingScore !== null && (
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-white/10 p-1">
              <button
                type="button"
                data-testid="ghost-toggle-pb"
                onClick={() => setTargetMode("pb")}
                className={`rounded-md py-1 text-xs font-extrabold transition-colors ${
                  activeMode === "pb"
                    ? "bg-carolina text-white"
                    : "text-white/70 hover:text-white"
                }`}
              >
                👻 My PB ({formatScore(pbScore, drill)})
              </button>
              <button
                type="button"
                data-testid="ghost-toggle-king"
                onClick={() => setTargetMode("king")}
                className={`flex items-center justify-center gap-1 rounded-md py-1 text-xs font-extrabold transition-colors ${
                  activeMode === "king"
                    ? "bg-[#F2B705] text-navy"
                    : "text-white/70 hover:text-white"
                }`}
              >
                <Crown className="size-3.5" /> King ({formatScore(kingScore, drill)})
              </button>
            </div>
          )}

          <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className={`h-full transition-all duration-200 ${
                beatingGhost ? "bg-emerald-400" : tiedGhost ? "bg-carolina" : "bg-amber-400"
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-white/75">
              {liveVal !== null ? `Current: ${formatScore(liveVal, drill)}` : "Enter shots or score to race"}
            </span>
            {delta !== null && (
              <span
                className={
                  beatingGhost
                    ? "text-emerald-300"
                    : tiedGhost
                    ? "text-carolina"
                    : "text-amber-300"
                }
              >
                {beatingGhost
                  ? `+${Math.abs(delta)} ahead of ${activeMode === "king" ? kingName : "PB"}`
                  : tiedGhost
                  ? `Tied with ${activeMode === "king" ? kingName : "PB"} pace`
                  : `${Math.abs(delta)} behind ${activeMode === "king" ? kingName : "PB"}`}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
