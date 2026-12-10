import { ArrowDown, ArrowUp, Award } from "lucide-react";
import { cn } from "@/lib/utils";
import { directionLabel, teamShort } from "@/lib/golf";
import type { Direction, Team } from "@/lib/types";

export function DirectionBadge({ direction, className }: { direction: Direction; className?: string }) {
  const Icon = direction === "lower" ? ArrowDown : ArrowUp;
  return (
    <span
      data-testid="direction-badge"
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
        direction === "lower" ? "bg-navy text-white" : "bg-carolina text-white",
        className,
      )}
    >
      <Icon className="size-3.5" strokeWidth={3} />
      {directionLabel(direction)}
    </span>
  );
}

export function TeamBadge({ team, className }: { team: Team | string; className?: string }) {
  return (
    <span
      data-testid="team-badge"
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
        team === "Men's Team" ? "border-navy/30 bg-ice-2 text-navy" : "border-carolina/40 bg-[#EBF4FA] text-[#1e5f8e]",
        className,
      )}
    >
      {teamShort(team)} Team
    </span>
  );
}

export function BeatPill({ beat, text }: { beat: boolean; text: string }) {
  return (
    <span
      data-testid="vs-benchmark-pill"
      className={cn(
        "tnum inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold",
        beat ? "bg-win-bg text-win" : "bg-lose-bg text-lose",
      )}
    >
      {text}
    </span>
  );
}

export function PbBadge() {
  return (
    <span
      data-testid="pb-badge"
      className="inline-flex items-center gap-0.5 rounded-full bg-[#EBF4FA] px-2 py-0.5 text-[11px] font-bold text-[#1e5f8e]"
    >
      <Award className="size-3" /> PB
    </span>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
  return (
    <span
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-bold text-white",
        className,
      )}
    >
      {initials}
    </span>
  );
}
