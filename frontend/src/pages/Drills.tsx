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
        <section className="mb-5" data-testid="starred-strip">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-extrabold tracking-wider text-navy uppercase">
            <Star className="size-4 fill-[#F2B705] text-[#F2B705]" /> My Starred Drills
          </p>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {starred.map((d) => (
              <button key={d.id} type="button" data-testid={`starred-drill-${d.id}`} onClick={() => setActive(d)}
                className="h-11 shrink-0 rounded-xl border-2 border-[#F2B705] bg-white px-3 text-sm font-bold text-navy transition-transform duration-100 active:scale-95">
                {d.name}
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="mb-3 flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-ink" />
          <Input data-testid="drill-search-input" placeholder="Search drills…" value={q} onChange={(e) => setQ(e.target.value)} className="h-12 bg-white pl-9 text-base" />
        </div>
        <button type="button" data-testid="surprise-me-button" onClick={surprise}
          className="h-12 shrink-0 rounded-xl bg-navy px-4 text-sm font-extrabold text-white transition-transform duration-100 active:scale-95">
          Surprise Me 🎲
        </button>
      </div>

      <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1" data-testid="category-filter">
        {FILTERS.map(([f, label]) => (
          <button key={f} type="button" data-testid={`category-filter-${slug(f)}`} onClick={() => setFilter(f)}
            className={cn("h-11 shrink-0 rounded-full px-4 text-sm font-bold transition-colors duration-150",
              filter === f ? "bg-carolina text-white" : "border bg-white text-navy hover:bg-ice-2")}>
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

      <div className="grid gap-3 sm:grid-cols-2" data-testid="drill-grid">
        {visible.map((d, i) => (
          <div key={d.id} role="button" tabIndex={0} data-testid={`drill-card-${d.id}`} onClick={() => setActive(d)}
            onKeyDown={(e) => e.key === "Enter" && setActive(d)}
            style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}
            className="animate-rise-in group flex cursor-pointer flex-col gap-3 rounded-xl border bg-white p-4 text-left transition-[border-color,transform] duration-150 hover:border-carolina active:scale-[0.99]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-bold tracking-wider text-carolina uppercase">{d.category}</p>
                <p className="text-lg leading-snug font-extrabold text-navy">{d.name}</p>
                <p className="text-xs font-medium text-slate-ink">{SCORING_TYPES[d.scoring_type]}</p>
              </div>
              <StarButton drillId={d.id} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <DirectionBadge direction={d.direction} />
              <span className="tnum inline-flex items-center gap-1 rounded-full bg-ice-2 px-2.5 py-1 text-xs font-bold text-navy">
                <Target className="size-3.5" /> Goal {goalText(d)}
              </span>
              {d.timer_minutes ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF8E1] px-2.5 py-1 text-xs font-bold text-navy">
                  <Timer className="size-3.5" /> {d.timer_minutes}:00
                </span>
              ) : null}
            </div>
                       <DrillKingBadge drill={d} king={kings[d.id]} />
            <span className="flex h-11 items-center justify-between rounded-lg bg-carolina px-4 text-sm font-extrabold text-white transition-colors duration-150 group-hover:bg-[#3a8bc2]">
              Log Score <ChevronRight className="size-5 transition-transform duration-150 group-hover:translate-x-0.5" />
            </span>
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
