import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, GripVertical, RotateCcw, Search, Star, Target, Timer } from "lucide-react";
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
  const rawDrills = useMemo(() => (isError ? [] : data ?? []), [data, isError]);
  const { ids: favIds } = useFavorites();
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [active, setActive] = useState<Drill | null>(null);
  const [shuffle, setShuffle] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() =>
    typeof window !== "undefined" && window.innerWidth < 640
      ? { Putting: true, "Full Swing": true, "Short Game": true }
      : ({} as Record<string, boolean>),
  );

  const me = useDevicePlayer();
  const orderKey = `carolina-golf:drill-order:${me?.id ?? "guest"}`;
  const [customOrder, setCustomOrder] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = localStorage.getItem(orderKey);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(orderKey);
      setCustomOrder(saved ? (JSON.parse(saved) as string[]) : []);
    } catch {
      setCustomOrder([]);
    }
  }, [orderKey]);

  const resetOrder = () => {
    setCustomOrder([]);
    try {
      localStorage.removeItem(orderKey);
    } catch {
      // ignore
    }
  };

  const drills = useMemo(() => {
    if (!customOrder.length) return rawDrills;
    const rank = new Map(customOrder.map((id, idx) => [id, idx]));
    return [...rawDrills].sort((a, b) => {
      const ra = rank.get(a.id);
      const rb = rank.get(b.id);
      if (ra !== undefined && rb !== undefined) return ra - rb;
      if (ra !== undefined) return -1;
      if (rb !== undefined) return 1;
      return 0;
    });
  }, [rawDrills, customOrder]);

  const kings = useDrillKings(drills);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const didDragRef = useRef(false);
  const draggingIdRef = useRef<string | null>(null);
  const overIdRef = useRef<string | null>(null);

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const startDrag = (drillId: string) => {
    didDragRef.current = true;
    draggingIdRef.current = drillId;
    overIdRef.current = drillId;
    setDraggingId(drillId);
    setOverId(drillId);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(25);
    }
  };

  const reorderDrills = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    setCustomOrder((prev) => {
      const currentIds = drills.map((d) => d.id);
      const fromIdx = currentIds.indexOf(fromId);
      const toIdx = currentIds.indexOf(toId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...currentIds];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      try {
        localStorage.setItem(orderKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };
  useEffect(() => {
    if (!draggingId) return;

    const onWindowPointerMove = (e: PointerEvent) => {
      e.preventDefault();
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const card = el?.closest("[data-drill-id]") as HTMLElement | null;
      const targetId = card?.getAttribute("data-drill-id");
      if (targetId && targetId !== overIdRef.current && draggingIdRef.current) {
        overIdRef.current = targetId;
        setOverId(targetId);
        reorderDrills(draggingIdRef.current, targetId);
      }
    };

    const onWindowTouchMove = (e: TouchEvent) => {
      e.preventDefault();
    };

    const onWindowPointerUp = () => {
      clearHoldTimer();
      startPosRef.current = null;
      draggingIdRef.current = null;
      overIdRef.current = null;
      setDraggingId(null);
      setOverId(null);
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 80);
    };

    window.addEventListener("pointermove", onWindowPointerMove, { passive: false });
    window.addEventListener("touchmove", onWindowTouchMove, { passive: false });
    window.addEventListener("pointerup", onWindowPointerUp);
    window.addEventListener("pointercancel", onWindowPointerUp);

    return () => {
      window.removeEventListener("pointermove", onWindowPointerMove);
      window.removeEventListener("touchmove", onWindowTouchMove);
      window.removeEventListener("pointerup", onWindowPointerUp);
      window.removeEventListener("pointercancel", onWindowPointerUp);
    };
  }, [draggingId, drills]);

  const handleCardPointerDown = (e: React.PointerEvent, drillId: string) => {
    if ((e.target as HTMLElement).closest("button")) return;
    startPosRef.current = { x: e.clientX, y: e.clientY };
    didDragRef.current = false;
    clearHoldTimer();
    holdTimerRef.current = window.setTimeout(() => {
      startDrag(drillId);
    }, 250);
  };

  const handleCardPointerMove = (e: React.PointerEvent) => {
    if (draggingIdRef.current || !startPosRef.current) return;
    const dx = Math.abs(e.clientX - startPosRef.current.x);
    const dy = Math.abs(e.clientY - startPosRef.current.y);
    if (dx > 8 || dy > 8) {
      clearHoldTimer();
      startPosRef.current = null;
    }
  };

  const handleCardPointerUp = () => {
    if (!draggingIdRef.current) {
      clearHoldTimer();
      startPosRef.current = null;
    }
  };

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    return drills.filter(
      (d) =>
        (filter === "all" || (filter === "favorites" ? favIds.has(d.id) : d.category === filter)) &&
        (!term || d.name.toLowerCase().includes(term) || d.instructions.toLowerCase().includes(term)),
    );
  }, [drills, filter, favIds, q]);

  const starredOrderKey = `carolina-golf:starred-order:${me?.id ?? "guest"}`;
  const [starredOrder, setStarredOrder] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = localStorage.getItem(starredOrderKey);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(starredOrderKey);
      setStarredOrder(saved ? (JSON.parse(saved) as string[]) : []);
    } catch {
      setStarredOrder([]);
    }
  }, [starredOrderKey]);

  const starred = useMemo(() => {
    const list = drills.filter((d) => favIds.has(d.id));
    if (!starredOrder.length) return list;
    const rank = new Map(starredOrder.map((id, idx) => [id, idx]));
    return [...list].sort((a, b) => {
      const ra = rank.get(a.id);
      const rb = rank.get(b.id);
      if (ra !== undefined && rb !== undefined) return ra - rb;
      if (ra !== undefined) return -1;
      if (rb !== undefined) return 1;
      return 0;
    });
  }, [drills, favIds, starredOrder]);

  const [draggingStarId, setDraggingStarId] = useState<string | null>(null);
  const draggingStarRef = useRef<string | null>(null);
  const didStarDragRef = useRef(false);

  const reorderStarred = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    setStarredOrder((prev) => {
      const currentIds = starred.map((d) => d.id);
      const fromIdx = currentIds.indexOf(fromId);
      const toIdx = currentIds.indexOf(toId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...currentIds];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      try {
        localStorage.setItem(starredOrderKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  useEffect(() => {
    if (!draggingStarId) return;
    const onMove = (e: PointerEvent) => {
      e.preventDefault();
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const item = el?.closest("[data-starred-id]") as HTMLElement | null;
      const targetId = item?.getAttribute("data-starred-id");
      if (targetId && draggingStarRef.current && targetId !== draggingStarRef.current) {
        reorderStarred(draggingStarRef.current, targetId);
      }
    };
    const onTouch = (e: TouchEvent) => e.preventDefault();
    const onUp = () => {
      draggingStarRef.current = null;
      setDraggingStarId(null);
      window.setTimeout(() => {
        didStarDragRef.current = false;
      }, 80);
    };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("touchmove", onTouch, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("touchmove", onTouch);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [draggingStarId, starred]);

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

  const renderDrillCard = (d: Drill, i: number) => {
    const isDragging = draggingId === d.id;
    const isOver = overId === d.id && draggingId !== d.id;

    return (
      <div
        key={d.id}
        role="button"
        tabIndex={0}
        data-drill-id={d.id}
        data-testid={`drill-card-${d.id}`}
        onPointerDown={(e) => handleCardPointerDown(e, d.id)}
        onPointerMove={handleCardPointerMove}
        onPointerUp={handleCardPointerUp}
        onContextMenu={(e) => {
          if (draggingId || didDragRef.current) e.preventDefault();
        }}
        onClick={() => {
          if (didDragRef.current) return;
          setActive(d);
        }}
        onKeyDown={(e) => e.key === "Enter" && setActive(d)}
        style={{ animationDelay: `${Math.min(i, 10) * 20}ms` }}
        className={cn(
          "animate-rise-in group flex cursor-pointer flex-col justify-between gap-1.5 rounded-xl border bg-white px-2.5 py-2 text-left select-none transition-[border-color,transform,box-shadow] duration-150",
          isDragging
            ? "z-20 scale-[1.03] border-carolina bg-ice-2/30 shadow-lg ring-2 ring-carolina/40 touch-none"
            : isOver
              ? "border-dashed border-carolina bg-ice-2/40"
              : "border-slate-200/90 hover:border-carolina active:scale-[0.99]",
        )}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <span
              onPointerDown={(e) => {
                e.stopPropagation();
                startDrag(d.id);
              }}
              className="-ml-1 flex shrink-0 cursor-grab items-center justify-center p-1 touch-none active:cursor-grabbing"
              aria-label="Drag to reorder"
            >
              <GripVertical className="size-4 text-slate-400 group-hover:text-carolina" />
            </span>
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

        <div className="flex items-center justify-between gap-2 pl-5">
          <div className="min-w-0 flex-1">
            <DrillKingBadge drill={d} king={kings[d.id]} compact />
          </div>
          <span className="inline-flex h-6 shrink-0 items-center gap-0.5 rounded-md bg-carolina px-2 text-[11px] font-extrabold text-white transition-colors duration-150 group-hover:bg-[#3a8bc2]">
            Log <ChevronRight className="size-3" />
          </span>
        </div>
      </div>
    );
  };
  return (
    <div>
      <PageHeading
        title="Drill Library"
        sub={me ? `Logging as ${me.name}` : "Tap a drill to log • Drag dots to reorder"}
      />

      {starred.length > 0 && filter !== "favorites" && (
        <section className="mb-3" data-testid="starred-strip">
          <div className="mb-1.5 flex items-center justify-between gap-2 px-0.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold tracking-wider text-navy uppercase">
              <Star className="size-3.5 fill-[#F2B705] text-[#F2B705]" />
              Starred Queue ({starred.length})
            </span>
            {starred.length > 1 && (
              <span className="text-[10px] font-semibold text-slate-ink">
                Drag ⋮⋮ to reorder
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {starred.map((d) => {
              const isDragging = draggingStarId === d.id;
              return (
                <div
                  key={d.id}
                  role="button"
                  tabIndex={0}
                  data-starred-id={d.id}
                  data-testid={`starred-drill-${d.id}`}
                  onClick={() => {
                    if (didStarDragRef.current) return;
                    setActive(d);
                  }}
                  onKeyDown={(e) => e.key === "Enter" && setActive(d)}
                  className={cn(
                    "flex h-9 cursor-pointer items-center gap-1 rounded-xl border px-2 text-xs font-bold text-navy shadow-2xs select-none transition-all",
                    isDragging
                      ? "z-20 scale-[1.03] border-carolina bg-ice-2 ring-2 ring-carolina/40 touch-none"
                      : "border-[#F2B705]/70 bg-white hover:border-carolina active:scale-[0.98]",
                  )}
                >
                  <span
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      didStarDragRef.current = true;
                      draggingStarRef.current = d.id;
                      setDraggingStarId(d.id);
                      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
                        navigator.vibrate(25);
                      }
                    }}
                    className="-ml-0.5 flex shrink-0 cursor-grab items-center justify-center p-0.5 text-slate-400 hover:text-carolina touch-none active:cursor-grabbing"
                    aria-label={`Reorder ${d.name}`}
                  >
                    <GripVertical className="size-3.5" />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{d.name}</span>
                  <ChevronRight className="size-3.5 shrink-0 text-carolina" />
                </div>
              );
            })}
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

      {/* Slim Category Filter Pills + Optional Reset Order */}
      <div className="-mx-4 mb-2.5 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5" data-testid="category-filter">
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
        {customOrder.length > 0 && (
          <button
            type="button"
            onClick={resetOrder}
            title="Reset custom drill order"
            className="ml-auto inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-ink hover:bg-slate-50"
          >
            <RotateCcw className="size-3" /> Reset Order
          </button>
        )}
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
