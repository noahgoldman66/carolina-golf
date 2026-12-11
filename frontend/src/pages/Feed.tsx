import { useInfiniteQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { apiGet } from "@/lib/api";
import { formatScore, shortName, teamLabel, timeAgo, vsText } from "@/lib/golf";
import type { FeedOut } from "@/lib/types";
import { PageHeading } from "@/components/golf/AppShell";
import { AchievementPills, Avatar, BeatPill, DirectionBadge } from "@/components/golf/Badges";

const PAGE = 15;

export default function Feed() {
  const q = useInfiniteQuery({
    queryKey: ["feed"],
    queryFn: ({ pageParam }) => apiGet<FeedOut>(`/feed?offset=${pageParam}&limit=${PAGE}`),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.has_more ? pages.length * PAGE : undefined),
    refetchInterval: 30000,
  });
  const items = q.isError ? [] : q.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div>
      <PageHeading title="Team Feed" sub="Live practice activity from the facility">
        <span className="flex items-center gap-2 text-xs font-bold text-navy">
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-carolina opacity-75" />
            <span className="relative inline-flex size-2.5 rounded-full bg-carolina" />
          </span>
          LIVE
        </span>
      </PageHeading>

      {q.isLoading && <p className="text-slate-ink">Loading activity…</p>}
      {q.isError && <p className="rounded-xl border bg-white p-4 text-sm text-slate-ink">Feed is unavailable right now.</p>}
      {!q.isLoading && !q.isError && items.length === 0 && (
        <p className="rounded-xl border bg-white p-4 text-sm text-slate-ink" data-testid="feed-empty">
          No practice logged yet — scores will appear here the moment teammates submit them.
        </p>
      )}

      <ol className="space-y-2" data-testid="feed-list">
        {items.map((a) => (
          <li
            key={a.id}
            data-testid="feed-item"
            className="flex items-start gap-3 rounded-xl border bg-white p-3"
          >
            <Avatar name={a.player_name} photo={a.photo_url} />
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-snug text-navy">
                <b>{shortName(a.player_name)}</b>{" "}
                <span className="text-slate-ink">({teamLabel(a.team)})</span> <AchievementPills playerId={a.player_id} /> logged{" "}
                <b className="tnum">{formatScore(a.score, a)}</b> on <b>{a.drill_name}</b>
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <BeatPill beat={a.beat} text={a.goal_type === "value" ? `${vsText(a)} vs goal` : vsText(a)} />
                <DirectionBadge direction={a.direction} className="px-2 py-0.5 text-[10px]" />
                <span className="text-xs text-slate-ink" data-testid="feed-item-time">• {timeAgo(a.created_at)}</span>
              </div>
            </div>
          </li>
        ))}
      </ol>

      {q.hasNextPage && (
        <Button
          data-testid="feed-load-more-button"
          onClick={() => q.fetchNextPage()}
          disabled={q.isFetchingNextPage}
          className="mt-4 h-12 w-full rounded-xl bg-navy text-base font-bold text-white hover:bg-[#1c3a69]"
        >
          {q.isFetchingNextPage ? "Loading…" : "Load More"}
        </Button>
      )}
    </div>
  );
}
