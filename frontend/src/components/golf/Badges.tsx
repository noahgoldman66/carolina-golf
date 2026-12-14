import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDown, ArrowUp, Award, ClipboardCheck, Crosshair, Crown, Flame, Lock, Medal, Rocket, Snail, Snowflake, Swords, Trophy, type LucideIcon,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import { directionLabel, teamLabel } from "@/lib/golf";
import type { BadgeKey, BadgeSummary, BadgeTier, CrownKey, Direction, Team } from "@/lib/types";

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

// =====================================================================
// Badges & Transferable Crowns
// =====================================================================
type AchievementKey = CrownKey | BadgeKey | "slacker";
type AchievementKind = "crown" | "badge" | "negative";
interface AchievementDef { key: AchievementKey; label: string; kind: AchievementKind; icon: LucideIcon; how: string }

export const ACHIEVEMENTS: AchievementDef[] = [
  { key: "flatstick_royalty", label: "Flatstick Royalty", kind: "crown", icon: Crown, how: "Hold the most #1 leaderboard spots across all Putting drills this season." },
  { key: "bmw_badge", label: "BMW Badge", kind: "crown", icon: Rocket, how: "Hold the most #1 leaderboard spots across all Full Swing drills this season." },
  { key: "wedge_sniper", label: "Wedge Sniper", kind: "crown", icon: Crosshair, how: "Hold the most #1 spots across Short Game and wedge drills (Wedge Windows, 30 for 90)." },
  { key: "program_one", label: "Program #1", kind: "crown", icon: Trophy, how: "Sit #1 overall in Season Points across the whole program." },
  { key: "twenty_one_champ", label: "21 Champion", kind: "crown", icon: Medal, how: "Have the most 21 wins this season (ties go to whoever got there first)." },
  { key: "iron_tar_heel", label: "Iron Tar Heel", kind: "badge", icon: Flame, how: "Log at least one drill every day for 7 (Bronze), 14 (Silver) or 30 (Gold) straight days." },
  { key: "coachs_pet", label: "Coach's Pet", kind: "badge", icon: ClipboardCheck, how: "Complete 100% of your coach-assigned drills for a full week." },
  { key: "cold_blooded", label: "Cold Blooded", kind: "badge", icon: Snowflake, how: "Beat a drill's goal on your very first logged attempt of the day." },
  { key: "giant_slayer", label: "Giant Slayer", kind: "badge", icon: Swords, how: "Dethrone the current #1 on any drill leaderboard." },
];
/** Temporary negative badge — not part of the 8 collectible achievements. */
export const SLACKER: AchievementDef = {
  key: "slacker", label: "Slacker", kind: "negative", icon: Snail, how: "No drill logged in more than 14 days. Log any drill to shake it off.",
};
const NEGATIVE_STYLE = "bg-[#C2410C] text-white";
/** Icon for an achievement key (falls back to Award). */
export const achievementIcon = (key: string): LucideIcon => (key === "21" ? Swords : ACHIEVEMENTS.find((a) => a.key === key)?.icon ?? Award);

const DEF = Object.fromEntries([...ACHIEVEMENTS, SLACKER].map((a) => [a.key, a])) as Record<AchievementKey, AchievementDef>;
const TIER_RANK: Record<BadgeTier, number> = { bronze: 1, silver: 2, gold: 3 };
const TIER_STYLE: Record<BadgeTier, string> = {
  bronze: "bg-[#B8743A] text-white",
  silver: "bg-[#A9B4C2] text-navy",
  gold: "bg-[#F2B705] text-navy",
};

export interface HeldAchievement { key: AchievementKey; label: string; kind: AchievementKind; tier: BadgeTier | null; detail?: string }

export function useBadgeSummary() {
  return useQuery({ queryKey: ["badges"], queryFn: () => apiGet<BadgeSummary>("/badges"), staleTime: 30_000 });
}

/** Everything a player currently holds: live crowns first, then permanent badges (best Iron Tar Heel tier only). */
export function heldBy(summary: BadgeSummary | undefined, playerId: string): HeldAchievement[] {
  if (!summary) return [];
  const crowns: HeldAchievement[] = summary.crowns
    .filter((c) => c.player_id === playerId)
    .map((c) => ({ key: c.key, label: c.label, kind: "crown", tier: null, detail: c.key === "program_one" ? `${c.count} season pts` : c.key === "twenty_one_champ" ? `${c.count} 21 win${c.count === 1 ? "" : "s"}` : `${c.count} #1 spot${c.count === 1 ? "" : "s"}` }));
  const mine = summary.earned.filter((e) => e.player_id === playerId);
  const iron = mine.filter((e) => e.badge === "iron_tar_heel").sort((a, b) => TIER_RANK[b.tier ?? "bronze"] - TIER_RANK[a.tier ?? "bronze"])[0];
  const order: BadgeKey[] = ["giant_slayer", "cold_blooded", "coachs_pet"];
  const badges: HeldAchievement[] = [
    ...(iron ? [{ key: "iron_tar_heel" as const, label: DEF.iron_tar_heel.label, kind: "badge" as const, tier: iron.tier }] : []),
    ...order.filter((k) => mine.some((e) => e.badge === k)).map((k) => ({ key: k, label: DEF[k].label, kind: "badge" as const, tier: null })),
  ];
  const slack = summary.slackers.find((s) => s.player_id === playerId);
  const negative: HeldAchievement[] = slack ? [{ key: "slacker", label: SLACKER.label, kind: "negative", tier: null, detail: `${slack.days} days since last drill` }] : [];
  return [...crowns, ...negative, ...badges];
}

const chipStyle = (h: HeldAchievement) =>
  h.kind === "crown" ? "bg-[#F2B705] text-navy" : h.kind === "negative" ? NEGATIVE_STYLE : h.tier ? TIER_STYLE[h.tier] : "bg-navy text-white";

/** Every badge a player holds as small round icons — quick-glance row for leaderboards. */
export function AchievementIcons({ playerId }: { playerId: string }) {
  const { data } = useBadgeSummary();
  const held = heldBy(data, playerId);
  if (!held.length) return null;
  return (
    <span className="inline-flex items-center gap-0.5" data-testid={`achievement-icons-${playerId}`}>
      {held.map((h) => {
        const Icon = DEF[h.key].icon;
        const name = h.tier ? `${h.label} (${h.tier})` : h.label;
        return (
          <span key={h.key} role="img" aria-label={name} title={`${name} — ${h.detail ?? DEF[h.key].how}`} data-testid={`achievement-icon-${h.key}`}
            className={cn("animate-pop-in inline-flex size-5 items-center justify-center rounded-full ring-1 ring-white", chipStyle(h))}>
            <Icon className="size-3" strokeWidth={2.5} />
          </span>
        );
      })}
    </span>
  );
}

/** Up to `max` compact pills for leaderboard rows and feed cards. */
export function AchievementPills({ playerId, max = 2 }: { playerId: string; max?: number }) {
  const { data } = useBadgeSummary();
  const held = heldBy(data, playerId).slice(0, max);
  if (!held.length) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1" data-testid={`achievement-pills-${playerId}`}>
      {held.map((h) => {
        const Icon = DEF[h.key].icon;
        return (
          <span key={h.key} title={DEF[h.key].how} data-testid={`achievement-pill-${h.key}`}
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold whitespace-nowrap",
              chipStyle(h),
            )}>
            <Icon className="size-3" strokeWidth={2.5} />
            {h.label}
          </span>
        );
      })}
    </span>
  );
}

/** "Badges & Crowns" shelf for My Stats: unlocked = vibrant, locked = muted with a tap/hover hint. */
export function TrophyCase({ playerId }: { playerId: string }) {
  const { data, isLoading } = useBadgeSummary();
  const held = new Map(heldBy(data, playerId).map((h) => [h.key, h]));
  const holder = (k: CrownKey) => data?.crowns.find((c) => c.key === k);
  const slacker = held.get("slacker");
  const count = ACHIEVEMENTS.filter((a) => held.has(a.key)).length;

  return (
    <section className="rounded-2xl border bg-white p-4" data-testid="trophy-case">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-extrabold text-navy"><Award className="size-5 text-[#F2B705]" /> Badges &amp; Crowns</p>
        <span className="tnum rounded-full bg-ice-2 px-2.5 py-0.5 text-xs font-bold text-navy" data-testid="trophy-case-count">{isLoading ? "…" : `${count} / ${ACHIEVEMENTS.length}`}</span>
      </div>
      {slacker && (
        <div className="animate-rise-in mb-3 flex items-center gap-3 rounded-xl border-2 border-[#C2410C] bg-[#FFF1EA] p-3" data-testid="trophy-slacker">
          <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", NEGATIVE_STYLE)}><Snail className="size-5" /></span>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-[#9A3412]">Slacker <span className="font-semibold">· {slacker.detail}</span></p>
            <p className="text-xs text-[#9A3412]/90">Temporary — log any drill and it disappears.</p>
          </div>
        </div>
      )}
      {(["crown", "badge"] as const).map((kind) => (
        <div key={kind} className="mb-3 last:mb-0">
          <p className="mb-1.5 text-[11px] font-bold tracking-widest text-slate-ink uppercase">{kind === "crown" ? "Live Crowns · transfer when someone passes you" : "Permanent Badges"}</p>
          <div className="grid grid-cols-4 gap-2">
            {ACHIEVEMENTS.filter((a) => a.kind === kind).map((a, i) => {
              const h = held.get(a.key);
              const Icon = h ? a.icon : Lock;
              const crownInfo = a.kind === "crown" ? holder(a.key as CrownKey) : undefined;
              return (
                <Popover key={a.key}>
                  <PopoverTrigger
                    data-testid={`trophy-${a.key}`}
                    aria-label={`${a.label}${h ? " (unlocked)" : " (locked)"}`}
                    className={cn(
                      "animate-pop-in flex min-h-24 flex-col items-center justify-center gap-1 rounded-xl border-2 p-2 text-center transition-transform duration-150 hover:-translate-y-0.5 active:scale-95",
                      h
                        ? a.kind === "crown"
                          ? "argyle-bg border-[#F2B705] text-white shadow-[0_6px_18px_-8px_rgba(242,183,5,0.8)]"
                          : "border-carolina bg-[#EBF4FA] text-navy"
                        : "border-dashed border-hair bg-ice text-slate-ink/60",
                    )}
                    style={{ animationDelay: `${i * 50}ms` }}
                  >
                    <span className={cn(
                      "flex size-9 items-center justify-center rounded-full",
                      h ? (a.kind === "crown" ? "bg-[#F2B705] text-navy" : h.tier ? TIER_STYLE[h.tier] : "bg-navy text-white") : "bg-hair/60",
                    )}>
                      <Icon className="size-5" strokeWidth={2.25} />
                    </span>
                    <span className="text-[11px] leading-tight font-extrabold">{a.label}</span>
                    {h?.tier && <span className="text-[10px] font-bold uppercase" data-testid={`trophy-tier-${a.key}`}>{h.tier}</span>}
                  </PopoverTrigger>
                  <PopoverContent className="w-64 p-3" data-testid={`trophy-tip-${a.key}`}>
                    <p className="flex items-center gap-1.5 text-sm font-extrabold text-navy">
                      <a.icon className="size-4 text-carolina" /> {a.label}
                      <span className={cn("ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold", h ? "bg-win-bg text-win" : "bg-ice-2 text-slate-ink")}>{h ? (a.kind === "crown" ? "Holding" : "Unlocked") : "Locked"}</span>
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-ink">{a.how}</p>
                    {h?.detail && <p className="mt-1 text-xs font-bold text-navy">You hold it with {h.detail}.</p>}
                    {a.kind === "crown" && !h && (
                      <p className="mt-1 text-xs font-semibold text-navy">{crownInfo?.player_id ? `Current holder has ${crownInfo.count}${a.key === "program_one" ? " season pts" : a.key === "twenty_one_champ" ? " 21 wins" : " #1 spots"} — go take it.` : "Nobody holds it yet — first to claim it wins."}</p>
                    )}
                  </PopoverContent>
                </Popover>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
