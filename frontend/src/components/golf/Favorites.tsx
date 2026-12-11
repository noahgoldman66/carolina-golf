import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { openLogin, useDevicePlayer } from "@/lib/golf";
import type { FavoritesOut } from "@/lib/types";

export function useFavorites() {
  const me = useDevicePlayer();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["favorites", me?.id],
    queryFn: () => apiGet<FavoritesOut>(`/favorites/${me!.id}`),
    enabled: !!me,
  });
  const toggle = useMutation({
    mutationFn: (drill_id: string) =>
      apiPost<FavoritesOut>("/favorites/toggle", { player_id: me!.id, pin: me!.pin, drill_id }),
    onSuccess: (res) => qc.setQueryData(["favorites", me?.id], res),
    onError: () => toast.error("Could not update favorites"),
  });
  const ids = new Set(q.isError ? [] : q.data?.drill_ids ?? []);
  return {
    ids,
    toggle: (drillId: string) => {
      if (!me) {
        toast("Select your player first to save favorites");
        openLogin();
        return;
      }
      toggle.mutate(drillId);
    },
  };
}

export function StarButton({ drillId, className, light }: { drillId: string; className?: string; light?: boolean }) {
  const { ids, toggle } = useFavorites();
  const on = ids.has(drillId);
  return (
    <button
      type="button"
      data-testid={`favorite-toggle-${drillId}`}
      aria-pressed={on}
      aria-label={on ? "Remove from favorites" : "Add to favorites"}
      onClick={(e) => {
        e.stopPropagation();
        toggle(drillId);
      }}
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-full transition-transform duration-150 active:scale-90",
        light ? "bg-white/10" : "bg-ice",
        className,
      )}
    >
      <Star
        className={cn("size-6 transition-colors duration-150", on ? "fill-[#F2B705] text-[#F2B705]" : light ? "text-white/70" : "text-slate-ink")}
        strokeWidth={2.2}
      />
    </button>
  );
}
