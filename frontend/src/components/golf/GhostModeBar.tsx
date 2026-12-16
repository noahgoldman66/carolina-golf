import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import { formatScore } from "@/lib/golf";
import type { Drill } from "@/lib/types";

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

  // Pull player's drill context (which includes PB if available)
  const ctx = useQuery({
    queryKey: ["drill-context", drill.id, playerId],
    queryFn: () => apiGet<any>(`/drills/${drill.id}/context?player_id=${playerId}`),
    enabled: !!playerId && drill.scoring_type !== "pass_fail",
  });

  // Fallback: also check recent feed items for this player & drill in case PB isn't on ctx
  const feed = useQuery({
    queryKey: ["streak-logs"],
    queryFn: () => apiGet<{ items: any[] }>("/feed?offset=0&limit=500"),
    staleTime: 60_000,
    enabled: !!playerId && drill.scoring_type !== "pass_fail",
  });

  if (!playerId || drill.scoring_type === "pass_fail") return null;

  // Determine the player's Personal Best score from context or past attempts
  const playerAttempts = (feed.data?.items ?? []).filter(
    (a) => a.player_id === playerId && a.drill_id === drill.id && typeof a.score === "number"
  );

  const lowerIsBetter = drill.direction === "lower";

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

  // Only show Ghost Mode if the player has completed this drill previously
  if (pbScore === null) return null;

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

  // Calculate expected PB pace if mid-way through a multi-shot tracker
  const inProgressTracker = trackerTarget > 0 && trackerShots > 0 && trackerShots < trackerTarget;
  const targetAtThisPoint = inProgressTracker
    ? Math.round(((pbScore / trackerTarget) * trackerShots) * 10) / 10
    : pbScore;

  // Calculate delta vs Ghost PB (positive = beating Ghost PB)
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
  } else if (liveVal !== null && pbScore !== 0 && !lowerIsBetter) {
    progressPct = Math.min(100, Math.max(0, Math.round((liveVal / pbScore) * 100)));
  } else if (liveVal !== null && lowerIsBetter && liveVal > 0) {
    progressPct = Math.min(100, Math.max(0, Math.round((pbScore / liveVal) * 100)));
  }

  return (
    <div
      data-testid="ghost-mode-bar"
      className="rounded-xl border-2 border-navy/15 bg-gradient-to-r from-[#0F243E] to-[#13294B] p-3.5 text-white shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-base">👻</span>
          <div>
            <p className="text-xs font-extrabold tracking-wide text-carolina uppercase">
              Ghost Mode · Racing Your PB
            </p>
            <p className="tnum text-sm font-bold text-white">
              PB to Beat: <span className="text-[#F2B705]">{formatScore(pbScore, drill)}</span>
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
          className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white/80 hover:bg-white/20"
        >
          {enabled ? "Hide" : "Show"}
        </button>
      </div>

      {enabled && (
        <div className="mt-2.5 space-y-1.5">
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
                  ? `+${Math.abs(delta)} ahead of PB`
                  : tiedGhost
                  ? "Tied with PB pace"
                  : `${Math.abs(delta)} behind PB`}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
