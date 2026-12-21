import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Search, Star, Target, Timer } from "lucide-react";
import { Input } from "@/components/ui/input";
import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import { goalText, useDevicePlayer } from "@/lib/golf";
import { type Category, type Drill } from "@/lib/types";
import { PageHeading } from "@/components/golf/AppShell";
import { StarButton, useFavorites } from "@/components/golf/Favorites";
import ScoreEntryDialog from "@/components/golf/ScoreEntryDialog";
import { DrillKingBadge, useDrillKings } from "@/components/golf/DrillKingBadge";

type Filter = "all" | "favorites" | Category;
const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["favorites", "★ Starred"],
  ["Putting", "Putting"],
  ["Full Swing", "Full Swing"],
  ["Short Game", "Short Game"],
];
const CATEGORIES: Category[] = ["Putting", "Full Swing", "Short Game"];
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
    const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => {
    const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
    return isMobile ? { Putting: true, "Full Swing": true, "Short Game": true } : {};
  });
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

  const starred = useMemo(() => drills.filter((d) => favIds.has(d.id)), [drills, favIds]);

  const toggleSection = (cat: string) =>
    setCollapsed((prev) => ({ ...prev, [cat]: !prev[cat] }));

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

  const renderDrillCard = (d: Drill, i: number) => (
    <div
      key={d.id}
      role="button"
      tabIndex={0}
      data-testid={`drill-card-${d.id}`}
      onClick={() => setActive(d)}
      onKeyDown={(e) => e.key === "Enter" && setActive(d)}
      style={{ animationDelay: `${Math.min(i, 10) * 20}ms` }}
      className="animate-rise-in group flex cursor-pointer flex-col justify-between gap-1.5 rounded-xl border border-slate-200/90 bg-white px-2.5 py-2 text-left transition-[border-color,transform] duration-150 hover:border-carolina active:scale-[0.99]"
    >
      {/* Row 1: Drill Title + Inline Goal/Timer + Star */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <p className="truncate text-[14px] leading-tight font-extrabold text-navy group-hover:text-carolina transition-colors">
            {d.name}
          </p>
          <span className="tnum inline-flex shrink-0 items-center gap-0.5 rounded bg-ice-2 px-1.5 py-0.5 text-[10px] font-bold text-navy">
            <Target className="size-2.5" />
            {goalText(d)}
          </span>
          {d.timer_minutes ? (
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#FFF8E1] px-1.5 py-0.5 text-[10px] font-bold text-navy">
              <Timer className="size-2.5" />
              {d.timer_minutes}m
            </span>
          ) : null}
        </div>
        <div className="-my-1 -mr-1 shrink-0 scale-90">
          <StarButton drillId={d.id} />
        </div>
      </div>

      {/* Row 2: King of the Hill Pill + Compact Log Button */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <DrillKingBadge drill={d} king={kings[d.id]} compact />
        </div>
        <span className="inline-flex h-6 shrink-0 items-center gap-0.5 rounded-md bg-carolina px-2 text-[11px] font-extrabold text-white transition-colors duration-150 group-hover:bg-[#3a8bc2]">
          Log <ChevronRight className="size-3" />
        </span>
      </div>
    </div>
  );
  return (
    <div>
      <PageHeading
        title="Drill Library"
        sub={me ? `Logging as ${me.name}` : "Tap any drill to log a score"}
      />

      {starred.length > 0 && filter !== "favorites" && (
        <section className="mb-2.5" data-testid="starred-strip">
          <div className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5">
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-extrabold text-navy uppercase">
              <Star className="size-3.5 fill-[#F2B705] text-[#F2B705]" />
            </span>
            {starred.map((d) => (
              <button
                key={d.id}
                type="button"
                data-testid={`starred-drill-${d.id}`}
                onClick={() => setActive(d)}
                className="h-7 shrink-0 rounded-lg border border-[#F2B705] bg-white px-2 text-xs font-bold text-navy active:scale-95"
              >
                {d.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Slim Search + Random Row */}
      <div className="mb-2 flex gap-1.5">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-slate-ink" />
          <Input
            data-testid="drill-search-input"
            placeholder="Search drills…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-9 bg-white pl-8 text-sm"
          />
        </div>
        <button
          type="button"
          data-testid="surprise-me-button"
          onClick={surprise}
          className="h-9 shrink-0 rounded-lg bg-navy px-3 text-xs font-extrabold text-white active:scale-95"
        >
          Random 🎲
        </button>
      </div>

      {/* Slim Category Filter Pills */}
      <div className="-mx-4 mb-2.5 flex gap-1.5 overflow-x-auto px-4 pb-0.5" data-testid="category-filter">
        {FILTERS.map(([f, label]) => (
          <button
            key={f}
            type="button"
            data-testid={`category-filter-${slug(f)}`}
            onClick={() => setFilter(f)}
            className={cn(
              "h-8 shrink-0 rounded-full px-3 text-xs font-bold transition-colors duration-150",
              filter === f ? "bg-carolina text-white" : "border bg-white text-navy hover:bg-ice-2",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {isLoading && <p className="text-sm text-slate-ink">Loading drills…</p>}
      {isError && (
        <p className="rounded-xl border bg-white p-3 text-xs text-slate-ink">
          Drill library is offline right now — please check back shortly.
        </p>
      )}
      {!isLoading && !isError && visible.length === 0 && (
        <p className="rounded-xl border bg-white p-3 text-xs text-slate-ink" data-testid="drills-empty">
          {filter === "favorites"
            ? "No starred drills yet — tap the ☆ on any drill to save it here."
            : "No drills match your search."}
        </p>
      )}

      {/* Grouped Collapsible Sections on "All" (when not searching), Flat Grid Otherwise */}
      {filter === "all" && !q.trim() ? (
        <div className="space-y-2.5" data-testid="drill-grid">
          {CATEGORIES.map((cat) => {
            const catDrills = visible.filter((d) => d.category === cat);
            if (!catDrills.length) return null;
            const isClosed = !!collapsed[cat];
            return (
              <section key={cat} className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => toggleSection(cat)}
                  className="flex w-full items-center justify-between rounded-lg bg-ice-2/80 px-2.5 py-1.5 text-left"
                >
                  <span className="flex items-center gap-1.5 text-xs font-extrabold tracking-wider text-navy uppercase">
                    {isClosed ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                    {cat}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold text-carolina">
                    {catDrills.length}
                  </span>
                </button>
                {!isClosed && (
                  <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                    {catDrills.map((d, i) => renderDrillCard(d, i))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3" data-testid="drill-grid">
          {visible.map((d, i) => renderDrillCard(d, i))}
        </div>
      )}

      {shuffle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/70 p-6"
          data-testid="surprise-shuffle-overlay"
        >
          <div className="animate-pop-in w-full max-w-sm rounded-2xl border-4 border-carolina bg-white p-6 text-center">
            <p className="text-3xl">🎲</p>
            <p className="mt-2 text-xl font-extrabold text-navy" data-testid="surprise-shuffle-name">
              {shuffle}
            </p>
          </div>
        </div>
      )}

      <ScoreEntryDialog drill={active} onClose={() => setActive(null)} />
    </div>
  );
}
