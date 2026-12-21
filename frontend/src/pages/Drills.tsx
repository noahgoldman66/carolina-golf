import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Search, Star, Target, Timer } from "lucide-react";
import { Input } from "@/components/ui/input";
import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import { goalText, useDevicePlayer } from "@/lib/golf";
import { SCORING_TYPES, type Category, type Drill } from "@/lib/types";
import { PageHeading } from "@/components/golf/AppShell";
import { DirectionBadge } from "@/components/golf/Badges";
import { StarButton, useFavorites } from "@/components/golf/Favorites";
import ScoreEntryDialog from "@/components/golf/ScoreEntryDialog";
import { DrillKingBadge, useDrillKings } from "@/components/golf/DrillKingBadge";

type Filter = "all" | "favorites" | Category;
const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["favorites", "★ Favorites"],
  ["Putting", "Putting"],
  ["Full Swing", "Full Swing"],
  ["Short Game", "Short Game"],
];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, "-");

export function useDrills() {
  return useQuery({ queryKey: ["drills"], queryFn: () => apiGet<Drill[]>("/drills") });
}

export default function Drills() {
  const { data, isLoading, isError } = useDrills();
  const drills = useMemo(() => (isError ? [] : data ?? []), [data, isError]);
  const { ids: favIds } = useFavorites();
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [active, setActive] = useState<Drill | null>(null);
  const [shuffle, setShuffle] = useState<string | null>(null);
  const me = useDevicePlayer();
  const kings = useDrillKings(drills);

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    return drills.filter(
      (d) =>
        (filter === "all" || (filter === "favorites" ? favIds.has(d.id) : d.category === filter)) &&
        (!term || d.name.toLowerCase().includes(term) || d.instructions.toLowerCase().includes(term)),
    );
  }, [drills, filter, favIds, q]);
  const starred = drills.filter((d) => favIds.has(d.id));

  const surprise = () => {
    const pool = visible.length ? visible : drills;
    if (!pool.length) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    let n = 0;
    const iv = window.setInterval(() => {
      setShuffle(pool[Math.floor(Math.random() * pool.length)].name);
      if (++n >= 10) {
        clearInterval(iv);
        setShuffle(pick.name);
        window.setTimeout(() => {
          setShuffle(null);
          setActive(pick);
        }, 350);
      }
    }, 80);
  };

  return (
    <div>
      <PageHeading title="Drill Library" sub={me ? `Logging as ${me.name} — tap a drill to enter a score` : "Tap any drill to log a score"} />

      {starred.length > 0 && (
        <section className="mb-3" data-testid="starred-strip">
          <p className="mb-1.5 flex items-center gap-1 text-[11px] font-extrabold tracking-wider text-navy uppercase">
            <Star className="size-3.5 fill-[#F2B705] text-[#F2B705]" /> Starred
          </p>
          <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
            {starred.map((d) => (
              <button
                key={d.id}
                type="button"
                data-testid={`starred-drill-${d.id}`}
                onClick={() => setActive(d)}
                className="h-9 shrink-0 rounded-lg border-2 border-[#F2B705] bg-white px-2.5 text-xs font-bold text-navy transition-transform duration-100 active:scale-95"
              >
                {d.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Compact Search + Surprise Row */}
      <div className="mb-2.5 flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-ink" />
          <Input
            data-testid="drill-search-input"
            placeholder="Search drills…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-10 bg-white pl-9 text-sm"
          />
        </div>
        <button
          type="button"
          data-testid="surprise-me-button"
          onClick={surprise}
          className="h-10 shrink-0 rounded-xl bg-navy px-3.5 text-xs font-extrabold text-white transition-transform duration-100 active:scale-95"
        >
          Surprise Me 🎲
        </button>
      </div>

      {/* Compact Category Filter Pills */}
      <div className="-mx-4 mb-3.5 flex gap-1.5 overflow-x-auto px-4 pb-1" data-testid="category-filter">
        {FILTERS.map(([f, label]) => (
          <button
            key={f}
            type="button"
            data-testid={`category-filter-${slug(f)}`}
            onClick={() => setFilter(f)}
            className={cn(
              "h-9 shrink-0 rounded-full px-3.5 text-xs font-bold transition-colors duration-150",
              filter === f ? "bg-carolina text-white" : "border bg-white text-navy hover:bg-ice-2",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {isLoading && <p className="text-slate-ink">Loading drills…</p>}
      {isError && <p className="rounded-xl border bg-white p-4 text-sm text-slate-ink">Drill library is offline right now — please check back shortly.</p>}
      {!isLoading && !isError && visible.length === 0 && (
        <p className="rounded-xl border bg-white p-4 text-sm text-slate-ink" data-testid="drills-empty">
          {filter === "favorites" ? "No starred drills yet — tap the ☆ on any drill to save it here." : "No drills match your search."}
        </p>
      )}

      {/* High-Density Sleek Drill Grid */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3" data-testid="drill-grid">
        {visible.map((d, i) => (
          <div
            key={d.id}
            role="button"
            tabIndex={0}
            data-testid={`drill-card-${d.id}`}
            onClick={() => setActive(d)}
            onKeyDown={(e) => e.key === "Enter" && setActive(d)}
            style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}
            className="animate-rise-in group flex cursor-pointer flex-col justify-between gap-2 rounded-xl border border-slate-200/90 bg-white p-3 text-left shadow-xs transition-[border-color,box-shadow,transform] duration-150 hover:border-carolina hover:shadow-sm active:scale-[0.99]"
          >
            {/* Top Row: Category + Title + Star */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-extrabold tracking-wider text-carolina uppercase">
                    {d.category}
                  </span>
                  <span className="text-[10px] text-slate-300">•</span>
                  <span className="truncate text-[11px] font-medium text-slate-ink">
                    {SCORING_TYPES[d.scoring_type]}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[15px] leading-snug font-extrabold text-navy group-hover:text-carolina transition-colors">
                  {d.name}
                </p>
              </div>
              <div className="-mt-1 -mr-1 shrink-0">
                <StarButton drillId={d.id} />
              </div>
            </div>

            {/* Middle Row: Direction, Goal & Timer Badges */}
            <div className="flex flex-wrap items-center gap-1.5">
              <DirectionBadge direction={d.direction} />
              <span className="tnum inline-flex items-center gap-1 rounded-full bg-ice-2 px-2 py-0.5 text-[11px] font-bold text-navy">
                <Target className="size-3" /> {goalText(d)}
              </span>
              {d.timer_minutes ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF8E1] px-2 py-0.5 text-[11px] font-bold text-navy">
                  <Timer className="size-3" /> {d.timer_minutes}:00
                </span>
              ) : null}
            </div>

            {/* Bottom Row: King of the Hill + Sleek Inline Log Action */}
            <div className="mt-0.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
              <div className="min-w-0 flex-1">
               <DrillKingBadge drill={d} king={kings[d.id]} compact />
              </div>
              <span className="inline-flex h-7 shrink-0 items-center gap-0.5 rounded-lg bg-carolina px-2.5 text-xs font-extrabold text-white transition-colors duration-150 group-hover:bg-[#3a8bc2]">
                Log <ChevronRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
              </span>
            </div>
          </div>
        ))}
      </div>

      {shuffle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/70 p-6" data-testid="surprise-shuffle-overlay">
          <div className="animate-pop-in w-full max-w-sm rounded-2xl border-4 border-carolina bg-white p-6 text-center">
            <p className="text-3xl">🎲</p>
            <p className="mt-2 text-xl font-extrabold text-navy" data-testid="surprise-shuffle-name">{shuffle}</p>
          </div>
        </div>
      )}

      <ScoreEntryDialog drill={active} onClose={() => setActive(null)} />
    </div>
  );
}
