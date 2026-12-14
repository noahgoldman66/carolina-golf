import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, Share2, X } from "lucide-react";
import { apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { prettyDate } from "@/lib/golf";
import type { RecapIn, RecapOut } from "@/lib/types";
import { Avatar } from "./Badges";

interface Slide {
  bg: string;
  kicker: string;
  big: string;
  line: string;
  sub?: string;
}

const SLIDE_MS = 5500;

function buildSlides(r: RecapOut): Slide[] {
  const first = r.player.name.split(" ")[0];
  if (r.total === 0) {
    return [{ bg: "argyle-bg", kicker: r.season ? `${r.season.name} Wrapped` : "Season Wrapped", big: "0", line: `${first}, your season starts now`, sub: "Log your first drill and your recap will fill in here." }];
  }
  const s: Slide[] = [
    { bg: "argyle-bg", kicker: r.season ? `Carolina Golf · ${r.season.name}` : "Carolina Golf", big: "Wrapped", line: `${first}'s season, in drills`,
      sub: r.season ? `${prettyDate(r.season.start)} – ${prettyDate(r.season.end)}` : r.first_date ? `Since ${prettyDate(r.first_date)}` : undefined },
    { bg: "bg-carolina", kicker: "You put in the work", big: String(r.total), line: `drills logged across ${r.days_practiced} practice day${r.days_practiced === 1 ? "" : "s"}` },
  ];
  if (r.favorite_drill)
    s.push({ bg: "bg-navy", kicker: "Your go-to drill", big: r.favorite_drill, line: `${r.favorite_drill_count} time${r.favorite_drill_count === 1 ? "" : "s"}`, sub: r.top_category ? `Home turf: ${r.top_category}` : undefined });
  s.push({
    bg: "bg-[#1e5f8e]",
    kicker: "Consistency check",
    big: `${r.longest_streak} day${r.longest_streak === 1 ? "" : "s"}`,
    line: "longest practice streak",
    sub: r.busiest_day ? `You show up most on ${r.busiest_day}s` : undefined,
  });
  s.push({ bg: "argyle-bg", kicker: "Getting better", big: String(r.pbs), line: `personal best${r.pbs === 1 ? "" : "s"} set`, sub: `${r.goals_beaten} goal${r.goals_beaten === 1 ? "" : "s"} beaten` });
  s.push(
    r.number_ones.length
      ? { bg: "bg-carolina", kicker: "Top of the board", big: `#1 × ${r.number_ones.length}`, line: r.number_ones.slice(0, 4).join(" · "), sub: r.number_ones.length > 4 ? `+${r.number_ones.length - 4} more` : "You own these leaderboards" }
      : { bg: "bg-carolina", kicker: "Top of the board", big: "Chasing #1", line: "No leaderboard crowns yet", sub: "Next season's record is waiting." },
  );
  if (r.season_rank)
    s.push({ bg: "bg-navy", kicker: "Season points", big: `#${r.season_rank}`, line: `of ${r.roster_size} on the roster`, sub: `${r.season_points} season points` });
  return s;
}

function shareText(r: RecapOut) {
  return [
    `⛳ My Carolina Golf ${r.season ? `${r.season.name} ` : "Season "}Wrapped`,
    `${r.total} drills · ${r.days_practiced} practice days`,
    `${r.pbs} personal bests · ${r.longest_streak}-day streak`,
    r.favorite_drill ? `Go-to drill: ${r.favorite_drill}` : "",
    r.number_ones.length ? `#1 on ${r.number_ones.length} leaderboard${r.number_ones.length === 1 ? "" : "s"}` : "",
    r.season_rank ? `Season rank #${r.season_rank} of ${r.roster_size}` : "",
    "Go Heels! 🐏",
  ].filter(Boolean).join("\n");
}

export default function SeasonRecap({ playerId, pin, seasonId, onClose }: { playerId: string; pin: string; seasonId: string; onClose: () => void }) {
  const q = useQuery({
    queryKey: ["recap", playerId, pin, seasonId],
    queryFn: () => apiPost<RecapOut>("/recap", { player_id: playerId, pin, season_id: seasonId } satisfies RecapIn),
  });
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const slides = q.data ? buildSlides(q.data) : [];
  const count = slides.length + (q.data ? 1 : 0); // + summary card
  const onSummary = q.data && i === slides.length;

  useEffect(() => {
    if (!q.data || paused || onSummary) return;
    const t = window.setTimeout(() => setI((n) => Math.min(n + 1, count - 1)), SLIDE_MS);
    return () => clearTimeout(t);
  }, [i, paused, q.data, onSummary, count]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setI((n) => Math.min(n + 1, count - 1));
      if (e.key === "ArrowLeft") setI((n) => Math.max(n - 1, 0));
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [count, onClose]);

  const share = async () => {
    if (!q.data) return;
    const text = shareText(q.data);
    try {
      if (navigator.share) await navigator.share({ title: "My Carolina Golf Season Wrapped", text });
      else {
        await navigator.clipboard.writeText(text);
        toast.success("Recap copied — paste it anywhere to share");
      }
    } catch {
      /* user cancelled share sheet */
    }
  };

  const slide = slides[i];
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]" data-testid="season-recap">
      <div className={cn("relative flex h-dvh w-full max-w-md flex-col overflow-hidden text-white sm:h-[90dvh] sm:rounded-3xl", onSummary ? "bg-ice text-navy" : slide?.bg ?? "argyle-bg")}>
        <div className="absolute inset-x-0 top-0 z-10 flex gap-1 px-3 pt-3">
          {Array.from({ length: count }, (_, n) => (
            <div key={n} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
              <div
                key={`${n}-${i}`}
                className={cn("h-full rounded-full", onSummary ? "bg-navy" : "bg-white")}
                style={{
                  width: n < i ? "100%" : n === i && !paused && !onSummary ? undefined : n === i ? "100%" : "0%",
                  animation: n === i && !paused && !onSummary ? `recap-progress ${SLIDE_MS}ms linear forwards` : undefined,
                }}
              />
            </div>
          ))}
        </div>
        <button type="button" data-testid="recap-close-button" onClick={onClose} aria-label="Close recap"
          className={cn("absolute top-6 right-3 z-20 rounded-full p-2", onSummary ? "bg-navy/10" : "bg-white/15")}>
          <X className="size-5" />
        </button>

        {q.isLoading && <p className="m-auto font-bold">Building your recap…</p>}
        {q.isError && <p className="m-auto px-8 text-center font-bold">Recap unavailable right now.</p>}

        {slide && !onSummary && (
          <button
            type="button"
            data-testid="recap-slide"
            className="flex flex-1 flex-col justify-center px-8 text-left"
            onPointerDown={() => setPaused(true)}
            onPointerUp={(e) => {
              setPaused(false);
              const el = e.currentTarget;
              const back = e.clientX - el.getBoundingClientRect().left < el.clientWidth / 3;
              setI((n) => (back ? Math.max(0, n - 1) : Math.min(count - 1, n + 1)));
            }}
          >
            {i === 0 && q.data?.player.photo_url && (
              <Avatar name={q.data.player.name} photo={q.data.player.photo_url} className="animate-pop-in mb-6 size-28 text-3xl ring-4 ring-white/70" />
            )}
            <p key={`k${i}`} className="animate-rise-in text-sm font-bold tracking-widest uppercase opacity-80">{slide.kicker}</p>
            <p key={`b${i}`} data-testid="recap-big" className="animate-pop-in mt-3 text-6xl leading-none font-extrabold tracking-tight break-words">{slide.big}</p>
            <p key={`l${i}`} className="animate-rise-in mt-4 text-2xl leading-snug font-bold" style={{ animationDelay: "150ms" }}>{slide.line}</p>
            {slide.sub && <p key={`s${i}`} className="animate-rise-in mt-3 text-base font-semibold opacity-80" style={{ animationDelay: "300ms" }}>{slide.sub}</p>}
            <p className="mt-10 text-xs font-semibold opacity-60">Tap to continue · tap left side to go back</p>
          </button>
        )}

        {onSummary && q.data && (
          <div className="flex flex-1 flex-col justify-center gap-4 px-5" data-testid="recap-summary">
            <div className="overflow-hidden rounded-3xl border-4 border-navy bg-white shadow-xl">
              <div className="argyle-bg px-5 py-5 text-white">
                <p className="text-xs font-bold tracking-widest text-carolina uppercase" data-testid="recap-summary-season">Carolina Golf · {q.data.season ? `${q.data.season.name} Wrapped` : "Season Wrapped"}</p>
                <div className="mt-2 flex items-center gap-3">
                  <Avatar name={q.data.player.name} photo={q.data.player.photo_url} className="size-14 text-lg ring-2 ring-carolina" />
                  <div className="min-w-0">
                    <p className="truncate text-2xl font-extrabold">{q.data.player.name}</p>
                    <p className="text-sm text-white/75">{q.data.player.team}</p>
                  </div>
                </div>
              </div>
              <div className="argyle-strip" />
              <div className="grid grid-cols-2 gap-px bg-hair">
                {[
                  ["Drills Logged", q.data.total],
                  ["Practice Days", q.data.days_practiced],
                  ["Personal Bests", q.data.pbs],
                  ["Longest Streak", `${q.data.longest_streak}d`],
                  ["#1 Spots", q.data.number_ones.length],
                  ["Season Rank", q.data.season_rank ? `#${q.data.season_rank}` : "—"],
                ].map(([label, v]) => (
                  <div key={String(label)} className="bg-white p-4">
                    <p className="tnum text-3xl font-extrabold text-navy">{v}</p>
                    <p className="text-xs font-semibold text-slate-ink">{label}</p>
                  </div>
                ))}
              </div>
              {q.data.favorite_drill && (
                <p className="border-t px-4 py-3 text-sm text-navy">Go-to drill: <b>{q.data.favorite_drill}</b></p>
              )}
            </div>
            <button type="button" data-testid="recap-share-button" onClick={share}
              className="flex h-14 items-center justify-center gap-2 rounded-xl bg-carolina text-lg font-extrabold text-white transition-transform duration-100 active:scale-95">
              <Share2 className="size-5" /> Share My Recap
            </button>
            <button type="button" data-testid="recap-replay-button" onClick={() => setI(0)} className="flex h-11 items-center justify-center gap-1 text-sm font-bold text-navy">
              <ChevronLeft className="size-4" /> Replay
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
