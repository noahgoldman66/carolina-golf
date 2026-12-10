import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Target } from "lucide-react";
import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatScore, useDevicePlayer } from "@/lib/golf";
import { CATEGORIES, SCORING_TYPES, type Category, type Drill } from "@/lib/types";
import { PageHeading } from "@/components/golf/AppShell";
import { DirectionBadge } from "@/components/golf/Badges";
import ScoreEntryDialog from "@/components/golf/ScoreEntryDialog";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, "-");

const FILTERS: [Category | "all", string][] = [
  ["all", "All Drills"],
  ["Putting", "Putting"],
  ["Short Game/Wedges", "Short Game"],
  ["Full Swing/Range", "Full Swing"],
];

export function useDrills() {
  return useQuery({ queryKey: ["drills"], queryFn: () => apiGet<Drill[]>("/drills") });
}

export default function Drills() {
  const { data: drills = [], isLoading, isError } = useDrills();
  const [cat, setCat] = useState<Category | "all">("all");
  const [active, setActive] = useState<Drill | null>(null);
  const me = useDevicePlayer();

  const grouped = useMemo(
    () =>
      CATEGORIES.filter((c) => cat === "all" || c === cat).map((c) => ({
        cat: c,
        items: drills.filter((d) => d.category === c),
      })),
    [drills, cat],
  );

  return (
    <div>
      <PageHeading
        title="Drill Library"
        sub={me ? `Logging as ${me.name} — tap a drill to enter a score` : "Tap any drill to log a score"}
      />

      <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1" data-testid="category-filter">
        {FILTERS.map(([c, label]) => (
          <button
            key={c}
            type="button"
            data-testid={`category-filter-${slug(c)}`}
            onClick={() => setCat(c)}
            className={cn(
              "h-11 shrink-0 rounded-full px-4 text-sm font-bold transition-colors duration-150",
              cat === c ? "bg-carolina text-white" : "border bg-white text-navy hover:bg-ice-2",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {isLoading && <p className="text-slate-ink">Loading drills…</p>}
      {isError && (
        <p className="rounded-xl border bg-white p-4 text-sm text-slate-ink">
          Drill library is offline right now — please check back shortly.
        </p>
      )}

      <div className="space-y-7">
        {grouped.map(
          ({ cat: c, items }) =>
            items.length > 0 && (
              <section key={c} data-testid={`drill-section-${slug(c)}`}>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold tracking-wider text-navy uppercase">
                  <span className="size-2.5 rotate-45 bg-carolina" />
                  {c}
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {items.map((d, i) => (
                    <button
                      key={d.id}
                      type="button"
                      data-testid={`drill-card-${d.id}`}
                      onClick={() => setActive(d)}
                      style={{ animationDelay: `${i * 50}ms` }}
                      className="argyle-corner animate-rise-in group flex flex-col gap-3 rounded-xl border bg-white p-4 text-left transition-[border-color,transform] duration-150 hover:border-carolina active:scale-[0.99]"
                    >
                      <div className="flex items-start justify-between gap-3 pr-4">
                        <div>
                          <p className="text-lg leading-snug font-extrabold text-navy">{d.name}</p>
                          <p className="text-xs font-medium text-slate-ink">{SCORING_TYPES[d.scoring_type]}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <DirectionBadge direction={d.direction} />
                        <span className="tnum inline-flex items-center gap-1 rounded-full bg-ice-2 px-2.5 py-1 text-xs font-bold text-navy">
                          <Target className="size-3.5" />
                          Goal {formatScore(d.benchmark, d.scoring_type, d.unit)}
                        </span>
                      </div>
                      <span className="flex h-11 items-center justify-between rounded-lg bg-carolina px-4 text-sm font-extrabold text-white transition-colors duration-150 group-hover:bg-[#3a8bc2]">
                        Log Score
                        <ChevronRight className="size-5 transition-transform duration-150 group-hover:translate-x-0.5" />
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ),
        )}
      </div>

      <ScoreEntryDialog drill={active} onClose={() => setActive(null)} />
    </div>
  );
}
