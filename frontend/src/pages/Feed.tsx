import { useInfiniteQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { apiGet } from "@/lib/api";
import { formatScore, shortName, teamLabel, timeAgo, vsText } from "@/lib/golf";
import type { AttemptView, FeedEvent, FeedOut } from "@/lib/types";
import { PageHeading } from "@/components/golf/AppShell";
import { useRealtimeStatus } from "@/lib/realtime";
import { AchievementPills, Avatar, BeatPill, DirectionBadge, achievementIcon } from "@/components/golf/Badges";
import { StreakBadge } from "@/components/StreakBadge";

const PAGE = 15;

export default function Feed() {
  const live = useRealtimeStatus();
  const q = useInfiniteQuery({
    queryKey: ["feed"],
    queryFn: ({ pageParam }) => apiGet<FeedOut>(`/feed?offset=${pageParam}&limit=${PAGE}`),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.has_more ? pages.length * PAGE : undefined),
    refetchInterval: 30000,
  });
   const pages = Array.isArray(q.data?.pages) ? q.data.pages : [];
  const items = q.isError ? [] : pages.flatMap((p) => p.items ?? []);
  // Merge celebration posts (badge unlocks / crown captures) into the score stream by time.
  const seen = new Set<string>();
  const events = (q.isError ? [] : pages.flatMap((p) => p.events ?? [])).filter((e) => !seen.has(e.id) && seen.add(e.id));
  const stream: ({ t: "score"; a: AttemptView } | { t: "event"; e: FeedEvent })[] = [
    ...items.map((a) => ({ t: "score" as const, a })),
    ...events.map((e) => ({ t: "event" as const, e })),
  ].sort((x, y) => (y.t === "score" ? y.a.created_at : y.e.created_at).localeCompare(x.t === "score" ? x.a.created_at : x.e.created_at));

  return (
    <div>
      <PageHeading title="Team Feed" sub="Live practice activity from the facility">
        <span className="flex items-center gap-2 text-xs font-bold text-navy" data-testid="feed-live-status" title={live === "live" ? "Instant updates on" : "Refreshing every 30 seconds"}>
          <span className="relative flex size-2.5">
            {live === "live" && <span className="absolute inline-flex size-full animate-ping rounded-full bg-carolina opacity-75" />}
            <span className={`relative inline-flex size-2.5 rounded-full ${live === "live" ? "bg-carolina" : "bg-slate-ink/40"}`} />
          </span>
          {live === "live" ? "LIVE" : "AUTO-REFRESH"}
        </span>
      </PageHeading>

      {q.isLoading && <p className="text-slate-ink">Loading activity…</p>}
      {q.isError && <p className="rounded-xl border bg-white p-4 text-sm text-slate-ink">Feed is unavailable right now.</p>}
      {!q.isLoading && !q.isError && stream.length === 0 && (
        <p className="rounded-xl border bg-white p-4 text-sm text-slate-ink" data-testid="feed-empty">
          No practice logged yet — scores will appear here the moment teammates submit them.
        </p>
      )}

      <ol className="space-y-2" data-testid="feed-list">
        {stream.map((s) => s.t === "event" ? <CelebrationPost key={s.e.id} e={s.e} /> : (() => { const a = s.a; return (
          <li
            key={a.id}
            data-testid="feed-item"
            className="flex items-start gap-3 rounded-xl border bg-white p-3"
          >
            <Avatar name={a.player_name} photo={a.photo_url} />
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-snug text-navy">
                <b>{shortName(a.player_name)}</b>{" "}
                <span className="text-slate-ink">({teamLabel(a.team)})</span> <AchievementPills playerId={a.player_id} /> <StreakBadge playerId={a.player_id} /> logged{" "}
                <b className="tnum">{formatScore(a.score, a)}</b> on <b>{a.drill_name}</b>
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <BeatPill beat={a.beat} text={a.goal_type === "value" ? `${vsText(a)} vs goal` : vsText(a)} />
                <DirectionBadge direction={a.direction} className="px-2 py-0.5 text-[10px]" />
                <span className="text-xs text-slate-ink" data-testid="feed-item-time">• {timeAgo(a.created_at)}</span>
              </div>
            </div>
          </li>
        ); })())}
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

function CelebrationPost({ e }: { e: FeedEvent }) {
  const Icon = achievementIcon(e.key);
  const crown = e.kind === "crown";
  if (e.kind === "match") {
    return (
      <li data-testid="feed-match-card" className="animate-rise-in flex items-start gap-3 rounded-xl border-2 border-carolina bg-[#EBF4FA] p-3 text-navy">
        <div className="relative shrink-0">
          <Avatar name={e.player_name} photo={e.photo_url} />
          <span className="absolute -right-1.5 -bottom-1.5 flex size-6 items-center justify-center rounded-full bg-navy text-[#F2B705] ring-2 ring-white">
            <Icon className="size-3.5" strokeWidth={2.5} />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-extrabold tracking-widest text-[#1e5f8e] uppercase">21 Result</p>
          <p className="text-sm leading-snug font-bold" data-testid="feed-match-text">{e.label}</p>
          <p className="mt-0.5 text-xs text-slate-ink">{e.detail && <span>{e.detail} </span>}• recorded by {shortName(e.player_name)} • {timeAgo(e.created_at)}</p>
        </div>
      </li>
    );
  }
  return (
    <li
      data-testid={`feed-celebration-${e.kind}`}
      className={`animate-rise-in relative flex items-start gap-3 overflow-hidden rounded-xl border-2 p-3 ${crown ? "argyle-bg border-[#F2B705] text-white" : "border-[#F2B705]/70 bg-[#FFF8E1] text-navy"}`}
    >
      <div className="relative shrink-0">
        <Avatar name={e.player_name} photo={e.photo_url} className={crown ? "ring-2 ring-[#F2B705]" : ""} />
        <span className="absolute -right-1.5 -bottom-1.5 flex size-6 items-center justify-center rounded-full bg-[#F2B705] text-navy ring-2 ring-white">
          <Icon className="size-3.5" strokeWidth={2.5} />
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className={`text-[10px] font-extrabold tracking-widest uppercase ${crown ? "text-[#F2B705]" : "text-[#9A6B00]"}`}>
          {crown ? "Crown Captured" : "Badge Unlocked"}
        </p>
        <p className="text-sm leading-snug" data-testid="feed-celebration-text">
          <b>{shortName(e.player_name)}</b>{" "}
          <span className={crown ? "text-white/70" : "text-slate-ink"}>({teamLabel(e.team)})</span>{" "}
          {crown ? "now wears the" : "earned"} <b className={crown ? "text-[#F2B705]" : ""}>{e.label}</b>
        </p>
        <p className={`mt-0.5 text-xs ${crown ? "text-white/75" : "text-slate-ink"}`}>
          {e.detail && <span data-testid="feed-celebration-detail">{e.detail} </span>}• {timeAgo(e.created_at)}
        </p>
      </div>
    </li>
  );
}
