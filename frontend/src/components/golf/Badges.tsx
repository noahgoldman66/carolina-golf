import { useState } from "react";
import { ArrowDown, ArrowUp, Award } from "lucide-react";
import { cn } from "@/lib/utils";
import { directionLabel, teamLabel } from "@/lib/golf";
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
        team === "Men's Team" ? "border-navy/30 bg-ice-2 text-navy"
          : team === "Women's Team" ? "border-carolina/40 bg-[#EBF4FA] text-[#1e5f8e]"
          : "border-[#F2B705]/50 bg-[#FFF8E1] text-[#7A5500]",
        className,
      )}
    >
      {teamLabel(team)}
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

export function Avatar({ name, photo, className }: { name: string; photo?: string | null; className?: string }) {
  const [broken, setBroken] = useState(false);
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
  const base = "inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-navy text-sm font-bold text-white";
  if (photo && !broken) {
    return (
      <span className={cn(base, className)} data-testid="player-avatar-photo">
        <img src={photo} alt={name} loading="lazy" onError={() => setBroken(true)} className="size-full object-cover" />
      </span>
    );
  }
  return <span className={cn(base, className)}>{initials}</span>;
}
