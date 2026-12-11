import { useQuery } from "@tanstack/react-query";
import { CalendarRange } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiGet } from "@/lib/api";
import { shortDate } from "@/lib/golf";
import type { Season, SeasonsOut } from "@/lib/types";

/** "current" = the season containing today (server-resolved), "all" = all time, otherwise a season id. */
export type SeasonChoice = string;

export function useSeasons() {
  return useQuery({ queryKey: ["seasons"], queryFn: () => apiGet<SeasonsOut>("/seasons") });
}

export function seasonRange(s: Season) {
  return `${shortDate(s.start)} – ${shortDate(s.end)}`;
}

export function SeasonPicker({ value, onChange, testId, className = "" }: {
  value: SeasonChoice;
  onChange: (v: SeasonChoice) => void;
  testId: string;
  className?: string;
}) {
  const { data } = useSeasons();
  const seasons = data?.seasons ?? [];
  if (!seasons.length) return null; // no seasons yet → everything is all-time
  const current = seasons.find((s) => s.id === data?.current_id);
  const label = (v: string) =>
    v === "all" ? "All Time" : v === "current" ? (current?.name ?? "All Time") : seasons.find((s) => s.id === v)?.name ?? "Season";

  return (
    <Select value={value} onValueChange={(v: string) => onChange(v)}>
      <SelectTrigger data-testid={testId} className={`h-12 bg-white font-semibold ${className}`}>
        <CalendarRange className="size-4 text-carolina" />
        <SelectValue>{(v) => label(String(v))}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {current && (
          <SelectItem value="current" data-testid={`${testId}-option-current`}>
            {current.name} (current) · {seasonRange(current)}
          </SelectItem>
        )}
        {seasons.filter((s) => s.id !== current?.id).map((s) => (
          <SelectItem key={s.id} value={s.id} data-testid={`${testId}-option-${s.id}`}>
            {s.name} · {seasonRange(s)}
          </SelectItem>
        ))}
        <SelectItem value="all" data-testid={`${testId}-option-all`}>All Time</SelectItem>
      </SelectContent>
    </Select>
  );
}
