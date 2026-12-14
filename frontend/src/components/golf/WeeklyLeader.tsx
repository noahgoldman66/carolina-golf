import { useQuery } from "@tanstack/react-query";
import { Flame } from "lucide-react";
import { apiGet } from "@/lib/api";
import type { LeaderRow, Team } from "@/lib/types";
import { Avatar } from "@/components/golf/Badges";
import { useToday } from "@/components/golf/StatsViews";

/** Monday of the week containing `today` (YYYY-MM-DD), computed in UTC to avoid timezone drift. */
function weekStart(today: string) {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** "This week's points leader" banner shown above the Season Points board (Mon → today, same 1-pt-per-drill rule). */
export function WeeklyLeader({ team }: { team: Team | "all" }) {
  const today = useToday();
  const start = weekStart(today);
  const qs = new URLSearchParams({ mode: "season", team, season: "all", start, end: today }).toString();
  const q = useQuery({
    queryKey: ["leaderboard", qs],
    queryFn: () => apiGet<LeaderRow[]>(`/leaderboard?${qs}`),
  });
  if (q.isLoading || q.isError) return null;
  const rows = q.data ?? [];
  const top = rows.filter((r) => r.rank === 1 && r.value > 0);

  return (
    <div className="animate-pop-in mb-5 flex items-center gap-3 rounded-2xl border-2 border-carolina bg-navy p-3 text-white" data-testid="weekly-leader">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-carolina">
        <Flame className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold tracking-wider text-carolina uppercase">This Week's Points Leader</p>
        {top.length === 0 ? (
          <p className="text-sm text-white/80" data-testid="weekly-leader-empty">No drills completed yet this week. First one takes the lead.</p>
        ) : (
          <p className="truncate text-base font-extrabold" data-testid="weekly-leader-name">
            {top.map((r) => r.name).join(" & ")}
            {top.length > 1 && <span className="ml-1 text-xs font-bold text-white/70">(tied)</span>}
          </p>
        )}
      </div>
      {top.length > 0 && (
        <div className="flex shrink-0 items-center gap-2">
          <div className="flex -space-x-2">
            {top.slice(0, 3).map((r) => (
              <Avatar key={r.player_id} name={r.name} photo={r.photo_url} className="size-9 bg-carolina ring-2 ring-navy" />
            ))}
          </div>
          <span className="tnum text-lg font-extrabold text-carolina" data-testid="weekly-leader-points">{top[0].value} pts</span>
        </div>
      )}
    </div>
  );
}
