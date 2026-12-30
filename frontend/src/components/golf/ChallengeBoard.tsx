import { useQuery } from "@tanstack/react-query";
import { Play, Swords } from "lucide-react";
import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import { playDrill, timeAgo, useDevicePlayer } from "@/lib/golf";
import type { ChallengeRow, IncomingChallenge, Team } from "@/lib/types";
import { Avatar, TeamBadge } from "./Badges";

function formatChallengePlayerName(fullName: string): string {
  const trimmed = fullName.trim();
  if (trimmed === "Niall Sheils Donegan") return "N. Sheils Donegan";
  const parts = trimmed.split(/\s+/);
  if (parts.length <= 1) return trimmed;
  return `${parts[0][0]}. ${parts.slice(1).join(" ")}`;
}

/** Carolina Blue one-tap launcher: opens the score dialog for that drill from anywhere. */
export function PlayDrillButton({ drillId, testId, className }: { drillId: string; testId: string; className?: string }) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={() => playDrill(drillId)}
      className={cn(
        "flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-carolina px-3 text-xs font-extrabold text-white shadow-[0_4px_12px_-6px_rgba(75,156,211,0.9)] transition-[transform,background-color] duration-100 hover:bg-[#3d8bc0] active:scale-95",
        className,
      )}
    >
      <Play className="size-3.5 fill-white" /> Play Drill Now
    </button>
  );
}

/** The signed-in player's open challenges received — score to beat + one-tap play. */
function IncomingChallenges() {
  const me = useDevicePlayer();
  const q = useQuery({
    queryKey: ["challenges-incoming", me?.id],
    queryFn: () => apiGet<IncomingChallenge[]>(`/challenges/incoming/${me!.id}`),
    enabled: !!me,
  });
  const list = q.isError ? [] : q.data ?? [];
  if (!me || list.length === 0) return null;
  return (
    <div className="space-y-2" data-testid="incoming-challenges">
      <p className="text-xs font-extrabold tracking-wide text-navy uppercase">Your open challenges ({list.length})</p>
      {list.map((c, i) => (
        <div
          key={c.id}
          data-testid={`incoming-challenge-${c.id}`}
          style={{ animationDelay: `${Math.min(i, 6) * 40}ms` }}
          className="animate-rise-in flex items-center gap-3 rounded-2xl border-2 border-[#F2B705] bg-[#FFF8E1] p-3"
        >
          <Avatar name={c.from_name} photo={c.from_photo} className="size-10 shrink-0 text-xs" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-extrabold text-navy" data-testid={`incoming-challenge-from-${c.id}`}>
              {c.from_name}
            </p>
            <p className="truncate text-xs text-slate-ink" data-testid={`incoming-challenge-drill-${c.id}`}>
              {c.drill_name}
            </p>
            <p className="text-xs text-navy">
              Beat <b className="tnum" data-testid={`incoming-challenge-score-${c.id}`}>{c.score_label}</b>
              <span className="text-slate-ink"> · ends {timeAgo(c.expires_at)}</span>
            </p>
          </div>
          <PlayDrillButton drillId={c.drill_id} testId={`incoming-challenge-play-${c.id}`} />
        </div>
      ))}
    </div>
  );
}

/** Who backs up their trash talk: challenge wins / losses / still open. */
export function ChallengeBoard({ team }: { team: Team | "all" }) {
  const q = useQuery({
    queryKey: ["challenge-board", team],
    queryFn: () => apiGet<ChallengeRow[]>(`/challenges/scoreboard?team=${encodeURIComponent(team)}`),
  });
  const rows = q.isError ? [] : q.data ?? [];

  return (
    <div className="space-y-3" data-testid="challenge-board">
      <p className="rounded-xl border bg-white p-3 text-xs text-slate-ink">
        Your next score on the drill settles it. <b className="text-navy">Win</b> = you beat a challenge you received, or the
        player you challenged tied or fell short (or didn't play within 7 days). <b className="text-navy">Loss</b> = the reverse.
        Open challenges count as pending.
      </p>
      <IncomingChallenges />
      {q.isLoading && <p className="text-slate-ink">Loading challenges…</p>}
      {!q.isLoading && rows.length === 0 && (
        <p className="rounded-xl border bg-white p-4 text-sm text-slate-ink" data-testid="challenge-board-empty">
          No challenges yet — log a drill and tap "Challenge a teammate" to start the trash talk.
        </p>
      )}
      {rows.length > 0 && (
        <div className="overflow-hidden rounded-2xl border bg-white" data-testid="challenge-board-list">
          <div className="grid grid-cols-[1.75rem_minmax(0,1fr)_2.15rem_2.15rem_2.5rem] items-center gap-1.5 border-b bg-ice-2 px-3 py-2 text-[11px] font-extrabold tracking-wide text-slate-ink uppercase">
            <span>#</span>
            <span>Player</span>
            <span className="text-center">W</span>
            <span className="text-center">L</span>
            <span className="text-center">Open</span>
          </div>
          {rows.map((r, i) => {
            const decided = r.wins + r.losses;
            const pct = decided ? Math.round((r.wins / decided) * 100) : null;
            return (
              <div
                key={r.player_id}
                data-testid={`challenge-row-${r.player_id}`}
                className={cn(
                  "animate-rise-in grid grid-cols-[1.75rem_minmax(0,1fr)_2.15rem_2.15rem_2.5rem] items-center gap-1.5 border-b px-3 py-2.5 last:border-b-0",
                  i === 0 && r.wins > 0 && "bg-[#FFF8E1]",
                )}
                style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
              >
                <span
                  className={cn(
                    "tnum flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold",
                    i === 0 && r.wins > 0 ? "bg-[#F2B705] text-navy" : "bg-ice-2 text-navy",
                  )}
                >
                  {i === 0 && r.wins > 0 ? <Swords className="size-3.5" /> : i + 1}
                </span>
                <div className="flex min-w-0 items-center gap-2 pr-1">
                  <Avatar name={r.name} photo={r.photo_url} className="size-8 shrink-0 text-xs" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-tight font-bold text-navy">
                      <span className="sm:hidden">{formatChallengePlayerName(r.name)}</span>
                      <span className="hidden sm:inline">{r.name}</span>
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      <TeamBadge team={r.team} />
                      {pct !== null && (
                        <span
                          className="tnum rounded bg-ice-2 px-1.5 py-0.2 text-[10px] font-extrabold text-navy"
                          data-testid={`challenge-pct-${r.player_id}`}
                        >
                          {pct}% Win
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <span className="tnum text-center text-base font-extrabold text-win" data-testid={`challenge-wins-${r.player_id}`}>
                  {r.wins}
                </span>
                <span className="tnum text-center text-base font-extrabold text-lose" data-testid={`challenge-losses-${r.player_id}`}>
                  {r.losses}
                </span>
                <span className="tnum text-center text-sm font-bold text-slate-ink" data-testid={`challenge-pending-${r.player_id}`}>
                  {r.pending}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
