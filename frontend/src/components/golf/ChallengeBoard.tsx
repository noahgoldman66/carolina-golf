import { useQuery } from "@tanstack/react-query";
import { Swords } from "lucide-react";
import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { ChallengeRow, Team } from "@/lib/types";
import { Avatar, TeamBadge } from "./Badges";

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
        <b className="text-navy">Win</b> = you beat a teammate's challenge, or nobody beat yours within 7 days.{" "}
        <b className="text-navy">Loss</b> = the reverse. Open challenges count as pending.
      </p>
      {q.isLoading && <p className="text-slate-ink">Loading challenges…</p>}
      {!q.isLoading && rows.length === 0 && (
        <p className="rounded-xl border bg-white p-4 text-sm text-slate-ink" data-testid="challenge-board-empty">
          No challenges yet — log a drill and tap "Challenge a teammate" to start the trash talk.
        </p>
      )}
      {rows.length > 0 && (
        <div className="overflow-hidden rounded-2xl border bg-white" data-testid="challenge-board-list">
          <div className="grid grid-cols-[2rem_1fr_3rem_3rem_3.5rem] items-center gap-2 border-b bg-ice-2 px-3 py-2 text-[11px] font-extrabold tracking-wide text-slate-ink uppercase">
            <span>#</span><span>Player</span><span className="text-center">W</span><span className="text-center">L</span><span className="text-center">Open</span>
          </div>
          {rows.map((r, i) => {
            const decided = r.wins + r.losses;
            const pct = decided ? Math.round((r.wins / decided) * 100) : null;
            return (
              <div key={r.player_id} data-testid={`challenge-row-${r.player_id}`}
                className={cn("animate-rise-in grid grid-cols-[2rem_1fr_3rem_3rem_3.5rem] items-center gap-2 border-b px-3 py-3 last:border-b-0", i === 0 && r.wins > 0 && "bg-[#FFF8E1]")}
                style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                <span className={cn("tnum flex size-7 items-center justify-center rounded-full text-xs font-extrabold", i === 0 && r.wins > 0 ? "bg-[#F2B705] text-navy" : "bg-ice-2 text-navy")}>
                  {i === 0 && r.wins > 0 ? <Swords className="size-3.5" /> : i + 1}
                </span>
                <div className="flex min-w-0 items-center gap-2">
                  <Avatar name={r.name} photo={r.photo_url} className="size-9 text-xs" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-navy">{r.name}</p>
                    <div className="flex items-center gap-1.5">
                      <TeamBadge team={r.team} />
                      {pct !== null && <span className="tnum text-[11px] font-semibold text-slate-ink" data-testid={`challenge-pct-${r.player_id}`}>{pct}%</span>}
                    </div>
                  </div>
                </div>
                <span className="tnum text-center text-lg font-extrabold text-win" data-testid={`challenge-wins-${r.player_id}`}>{r.wins}</span>
                <span className="tnum text-center text-lg font-extrabold text-lose" data-testid={`challenge-losses-${r.player_id}`}>{r.losses}</span>
                <span className="tnum text-center text-sm font-bold text-slate-ink" data-testid={`challenge-pending-${r.player_id}`}>{r.pending}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
