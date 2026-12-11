import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { addDays, format, parseISO, startOfWeek } from "date-fns";
import { Check, ChevronLeft, ChevronRight, GripVertical, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useDevicePlayer } from "@/lib/golf";
import type { OkOut, PlanItem, PlanItemView, TodayOut } from "@/lib/types";
import { PageHeading, PlayerLoginForm } from "@/components/golf/AppShell";
import { useDrills } from "./Drills";

const ymd = (d: Date) => format(d, "yyyy-MM-dd");

export default function Plan() {
  const me = useDevicePlayer();
  const qc = useQueryClient();
  const today = useQuery({ queryKey: ["today"], queryFn: () => apiGet<TodayOut>("/today") });
  const todayStr = today.data?.date ?? ymd(new Date());
  const [offset, setOffset] = useState(0);
  const weekStart = useMemo(() => addDays(startOfWeek(parseISO(todayStr), { weekStartsOn: 1 }), offset * 7), [todayStr, offset]);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const startStr = ymd(weekStart);
  const { data: drills = [] } = useDrills();
  const [addDay, setAddDay] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);

  const plans = useQuery({
    queryKey: ["plans", me?.id, startStr],
    queryFn: () => apiGet<PlanItemView[]>(`/plans?player_id=${me!.id}&start=${startStr}`),
    enabled: !!me,
  });
  const items = plans.isError ? [] : plans.data ?? [];
  const refresh = () => qc.invalidateQueries({ queryKey: ["plans"] });

  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: { completed?: boolean; date?: string } }) =>
      apiPatch<PlanItem>(`/plans/${id}`, { player_id: me!.id, pin: me!.pin, ...body }),
    onSuccess: refresh,
    onError: () => toast.error("Could not update plan"),
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiDelete<OkOut>(`/plans/${id}?player_id=${me!.id}&pin=${me!.pin}`),
    onSuccess: refresh,
    onError: () => toast.error("Coach-assigned drills can't be removed"),
  });

  if (!me) {
    return (
      <div>
        <PageHeading title="Practice Plan" sub="Select your player to plan your week" />
        <div className="mx-auto max-w-md rounded-2xl border bg-white p-5"><PlayerLoginForm /></div>
      </div>
    );
  }

  const done = items.filter((i) => i.completed).length;

  return (
    <div>
      <PageHeading title="Practice Plan" sub={`${me.name} · ${done}/${items.length} completed this week`} />
      <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border bg-white p-2">
        <Button variant="ghost" data-testid="plan-prev-week" onClick={() => setOffset((o) => o - 1)} className="h-11 px-2 font-bold text-navy">
          <ChevronLeft className="size-5" /> <span className="hidden sm:inline">Previous Week</span><span className="sm:hidden">Prev</span>
        </Button>
        <button type="button" data-testid="plan-week-label" onClick={() => setOffset(0)} className="text-center text-sm font-extrabold text-navy">
          {format(weekStart, "MMM d")} – {format(addDays(weekStart, 6), "MMM d, yyyy")}
          {offset !== 0 && <span className="block text-[11px] font-semibold text-[#1e5f8e]">Back to this week</span>}
        </button>
        <Button variant="ghost" data-testid="plan-next-week" onClick={() => setOffset((o) => o + 1)} className="h-11 px-2 font-bold text-navy">
          <span className="hidden sm:inline">Next Week</span><span className="sm:hidden">Next</span> <ChevronRight className="size-5" />
        </Button>
      </div>

      <div className="grid gap-3 lg:grid-cols-7" data-testid="plan-week-grid">
        {days.map((day) => {
          const ds = ymd(day);
          const dayItems = items.filter((i) => i.date === ds);
          const isToday = ds === todayStr;
          return (
            <div
              key={ds}
              data-testid={`plan-day-${ds}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(ds);
              }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(null);
                const id = e.dataTransfer.getData("text/plain");
                const item = items.find((i) => i.id === id);
                if (item && item.date !== ds) update.mutate({ id, body: { date: ds } });
              }}
              className={cn(
                "flex min-h-28 flex-col rounded-xl border bg-white p-2.5 transition-colors duration-150",
                isToday && "border-2 border-carolina",
                dragOver === ds && "bg-[#EBF4FA]",
              )}
            >
              <div className="mb-2 flex items-baseline justify-between">
                <p className={cn("text-sm font-extrabold", isToday ? "text-[#1e5f8e]" : "text-navy")}>
                  {format(day, "EEE")} <span className="font-semibold text-slate-ink">{format(day, "MMM d")}</span>
                </p>
                {isToday && <span className="text-[10px] font-bold text-carolina uppercase">Today</span>}
              </div>
              <div className="flex-1 space-y-1.5">
                {dayItems.map((it) => (
                  <div
                    key={it.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData("text/plain", it.id)}
                    data-testid={`plan-item-${it.id}`}
                    className={cn("flex items-center gap-1.5 rounded-lg border p-1.5", it.completed ? "border-win/30 bg-win-bg" : "bg-ice")}
                  >
                    <GripVertical className="hidden size-4 shrink-0 cursor-grab text-slate-ink lg:block" />
                    <button
                      type="button"
                      data-testid={`plan-item-complete-${it.id}`}
                      aria-label={it.completed ? "Mark not completed" : "Mark completed"}
                      onClick={() => update.mutate({ id: it.id, body: { completed: !it.completed } })}
                      className={cn("flex size-8 shrink-0 items-center justify-center rounded-md border-2", it.completed ? "border-win bg-win text-white" : "border-navy/40 bg-white")}
                    >
                      {it.completed && <Check className="size-4" strokeWidth={3} />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-xs leading-tight font-bold text-navy", it.completed && "line-through opacity-70")}>{it.drill_name}</p>
                      {it.coach_assigned && (
                        <span data-testid="coach-assigned-badge" className="mt-0.5 inline-flex items-center gap-0.5 rounded-full bg-navy px-1.5 py-0.5 text-[9px] font-bold text-white">
                          <ShieldCheck className="size-2.5" /> Coach Assigned
                        </span>
                      )}
                    </div>
                    {!it.coach_assigned && (
                      <button type="button" data-testid={`plan-item-delete-${it.id}`} aria-label="Remove" onClick={() => remove.mutate(it.id)} className="p-1 text-slate-ink hover:text-lose">
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button
                type="button"
                data-testid={`plan-add-drill-${ds}`}
                onClick={() => setAddDay(ds)}
                className="mt-2 flex h-10 items-center justify-center gap-1 rounded-lg border-2 border-dashed border-carolina/60 text-xs font-bold text-[#1e5f8e] hover:bg-[#EBF4FA]"
              >
                <Plus className="size-4" /> Add Drill
              </button>
            </div>
          );
        })}
      </div>
      <p className="mt-3 hidden text-xs text-slate-ink lg:block">Tip: drag drills between days to reschedule.</p>

      <AddDrillDialog
        day={addDay}
        drills={drills.map((d) => ({ id: d.id, name: d.name, category: d.category }))}
        onClose={() => setAddDay(null)}
        onAdd={async (drillId) => {
          try {
            await apiPost<PlanItem>("/plans", { player_id: me.id, pin: me.pin, drill_id: drillId, date: addDay });
            toast.success("Drill added to your plan");
            refresh();
            setAddDay(null);
          } catch {
            toast.error("Could not add drill");
          }
        }}
      />
    </div>
  );
}

function AddDrillDialog({ day, drills, onClose, onAdd }: {
  day: string | null;
  drills: { id: string; name: string; category: string }[];
  onClose: () => void;
  onAdd: (drillId: string) => void;
}) {
  const [drillId, setDrillId] = useState("");
  return (
    <Dialog open={!!day} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md" data-testid="plan-add-dialog">
        <DialogHeader>
          <DialogTitle className="text-navy">Add Drill</DialogTitle>
          <DialogDescription>{day ? format(parseISO(day), "EEEE, MMM d") : ""}</DialogDescription>
        </DialogHeader>
        <Label className="font-bold text-navy">Drill</Label>
        <Select value={drillId} onValueChange={(v: string) => setDrillId(v)}>
          <SelectTrigger data-testid="plan-drill-select" className="h-12 w-full bg-white">
            <SelectValue placeholder="Choose a drill">{(v) => drills.find((d) => d.id === v)?.name ?? "Choose a drill"}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {drills.map((d) => (
              <SelectItem key={d.id} value={d.id}>{d.name} · {d.category}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button data-testid="plan-add-confirm" disabled={!drillId} onClick={() => onAdd(drillId)} className="h-12 w-full rounded-xl bg-carolina font-extrabold text-white hover:bg-[#3a8bc2]">
          Add to Plan
        </Button>
      </DialogContent>
    </Dialog>
  );
}
