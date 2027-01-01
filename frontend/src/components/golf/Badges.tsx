import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDown, ArrowUp, Award, ClipboardCheck, Crosshair, Crown, Flame, Lock, Medal, Rocket, Snail, Snowflake, Swords, Trophy, type LucideIcon,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import { directionLabel, teamLabel } from "@/lib/golf";
import type { BadgeKey, BadgeSummary, BadgeTier, CrownKey, Direction, Player, Team } from "@/lib/types";

/** Custom Basketball Icon for the Rasheed Wallace "Ball Don't Lie" badge */
const BasketballIcon = (({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number | string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <circle cx="12" cy="12" r="10" />
    <path d="M4.93 4.93c4.08 2.64 4.08 11.5 0 14.14" />
    <path d="M19.07 4.93c-4.08 2.64-4.08 11.5 0 14.14" />
    <line x1="2" y1="12" x2="22" y2="12" />
    <line x1="12" y1="2" x2="12" y2="22" />
  </svg>
)) as unknown as LucideIcon;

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
  const base =
    "inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-navy text-sm font-extrabold tracking-tight text-white ring-1 ring-navy/20 dark:bg-[#1E4477] dark:text-[#F4F7FA] dark:ring-carolina/60";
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
type AchievementKey = CrownKey | BadgeKey | "ball_dont_lie" | "slacker";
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
  { key: "ball_dont_lie", label: "Ball Don't Lie", kind: "badge", icon: BasketballIcon, how: "Lose a game of 21 to a teammate, then beat that same opponent later on the same day." },
];
/** Temporary negative badge — not part of the collectible achievements. */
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

const BDL_STORAGE_KEY = "carolina-golf:ball-dont-lie-winners";

export interface LocalH2HMatch {
  day: string;
  ts: number;
  winners: string[];
  losers: string[];
}

/** Records a 21 match locally and returns any player IDs who just unlocked "Ball Don't Lie" today. */
export function recordLocalH2HForBadges(winners: string[], losers: string[], now = new Date()): string[] {
  const day = now.toISOString().slice(0, 10);
  const ts = now.getTime();
  let matches: LocalH2HMatch[] = [];
  let unlocked = new Set<string>();
  try {
    matches = JSON.parse(localStorage.getItem("carolina-golf:h2h-history") || "[]");
    unlocked = new Set<string>(JSON.parse(localStorage.getItem(BDL_STORAGE_KEY) || "[]"));
  } catch {}

  const newlyUnlocked: string[] = [];
  for (const w of winners) {
    if (unlocked.has(w)) continue;
    const lostEarlierToday = matches.some(
      (m) => m.day === day && m.ts <= ts && m.losers.includes(w) && m.winners.some((opp) => losers.includes(opp)),
    );
    if (lostEarlierToday) {
      unlocked.add(w);
      newlyUnlocked.push(w);
    }
  }

  matches.push({ day, ts, winners, losers });
  try {
    localStorage.setItem("carolina-golf:h2h-history", JSON.stringify(matches.slice(-500)));
    localStorage.setItem(BDL_STORAGE_KEY, JSON.stringify([...unlocked]));
  } catch {}
  return newlyUnlocked;
}

function useBallDontLieHolders(): Set<string> {
  const feedQ = useQuery({ queryKey: ["feed-bdl"], queryFn: () => apiGet<any>("/feed"), staleTime: 30_000 });
  const playersQ = useQuery({ queryKey: ["players"], queryFn: () => apiGet<Player[]>("/players"), staleTime: 60_000 });

  return useMemo(() => {
    const holders = new Set<string>();
    try {
      const stored: string[] = JSON.parse(localStorage.getItem(BDL_STORAGE_KEY) || "[]");
      stored.forEach((id) => holders.add(id));
    } catch {}

    const players = playersQ.data ?? [];
    const nameToId = new Map<string, string>();
    for (const p of players) {
      nameToId.set(p.name.trim().toLowerCase(), p.id);
    }

    // Also scan chronological 21 matches in the global feed so all players see the badge
    const rawFeed = Array.isArray(feedQ.data) ? feedQ.data : Array.isArray(feedQ.data?.items) ? feedQ.data.items : [];
    const items = [...rawFeed];
    const h2hEvents: LocalH2HMatch[] = [];
    for (const item of items) {
      const dName = String(item.drill_name ?? item.drill?.name ?? item.title ?? "").toLowerCase();
      const type = String(item.type ?? item.kind ?? "").toLowerCase();
      if (dName !== "21" && !type.includes("h2h")) continue;

      const rawTime = String(item.created_at ?? item.timestamp ?? item.logged_at ?? "");
      const ts = rawTime ? new Date(rawTime).getTime() : 0;
      const day = rawTime ? rawTime.slice(0, 10) : "";
      if (!day) continue;

      let wIds: string[] = Array.isArray(item.winners)
        ? item.winners.map((w: any) => String(w.id ?? w.player_id ?? nameToId.get(String(w.name ?? w).trim().toLowerCase()) ?? ""))
        : [];
      let lIds: string[] = Array.isArray(item.losers)
        ? item.losers.map((l: any) => String(l.id ?? l.player_id ?? nameToId.get(String(l.name ?? l).trim().toLowerCase()) ?? ""))
        : [];

      if (!wIds.length || !lIds.length) {
        const summary = String(item.summary ?? item.text ?? item.description ?? "");
        const defMatch = summary.match(/(.+?)\s+(?:def\.|defeated|beat)\s+(.+?)(?:\s+in\s+21|\s*\(|$)/i);
        if (defMatch) {
          wIds = defMatch[1].split(/,|&|and/).map((n) => nameToId.get(n.trim().toLowerCase()) ?? "").filter(Boolean);
          lIds = defMatch[2].split(/,|&|and/).map((n) => nameToId.get(n.trim().toLowerCase()) ?? "").filter(Boolean);
        }
      }

      wIds = wIds.filter(Boolean);
      lIds = lIds.filter(Boolean);
      if (wIds.length && lIds.length) {
        h2hEvents.push({ day, ts, winners: wIds, losers: lIds });
      }
    }

    h2hEvents.sort((a, b) => a.ts - b.ts);
    for (let i = 0; i < h2hEvents.length; i++) {
      const winMatch = h2hEvents[i];
      for (const w of winMatch.winners) {
        for (let j = 0; j < i; j++) {
          const prev = h2hEvents[j];
          if (
            prev.day === winMatch.day &&
            prev.losers.includes(w) &&
            prev.winners.some((opp) => winMatch.losers.includes(opp))
          ) {
            holders.add(w);
          }
        }
      }
    }

    return holders;
  }, [feedQ.data, playersQ.data]);
}

export function useBadgeSummary() {
  return useQuery({ queryKey: ["badges"], queryFn: () => apiGet<BadgeSummary>("/badges"), staleTime: 30_000 });
}

/** Everything a player currently holds: live crowns first, then permanent badges (best Iron Tar Heel tier only). */
export function heldBy(summary: BadgeSummary | undefined, playerId: string, bdlHolders?: Set<string>): HeldAchievement[] {
  if (!summary && !bdlHolders?.has(playerId)) return [];
  const crowns: HeldAchievement[] = (summary?.crowns ?? [])
    .filter((c) => c.player_id === playerId)
    .map((c) => ({ key: c.key, label: c.label, kind: "crown", tier: null, detail: c.key === "program_one" ? `${c.count} season pts` : c.key === "twenty_one_champ" ? `${c.count} 21 win${c.count === 1 ? "" : "s"}` : `${c.count} #1 spot${c.count === 1 ? "" : "s"}` }));
  const mine = (summary?.earned ?? []).filter((e) => e.player_id === playerId);
  const iron = mine.filter((e) => e.badge === "iron_tar_heel").sort((a, b) => TIER_RANK[b.tier ?? "bronze"] - TIER_RANK[a.tier ?? "bronze"])[0];
  const order: BadgeKey[] = ["giant_slayer", "cold_blooded", "coachs_pet"];
  const hasBdl = bdlHolders?.has(playerId) || mine.some((e) => (e.badge as string) === "ball_dont_lie");
  const badges: HeldAchievement[] = [
    ...(iron ? [{ key: "iron_tar_heel" as const, label: DEF.iron_tar_heel.label, kind: "badge" as const, tier: iron.tier }] : []),
    ...order.filter((k) => mine.some((e) => e.badge === k)).map((k) => ({ key: k, label: DEF[k].label, kind: "badge" as const, tier: null })),
    ...(hasBdl ? [{ key: "ball_dont_lie" as const, label: DEF.ball_dont_lie.label, kind: "badge" as const, tier: null }] : []),
  ];
  const slack = (summary?.slackers ?? []).find((s) => s.player_id === playerId);
  const negative: HeldAchievement[] = slack ? [{ key: "slacker", label: SLACKER.label, kind: "negative", tier: null, detail: `${slack.days} days since last drill` }] : [];
  return [...crowns, ...negative, ...badges];
}

const chipStyle = (h: HeldAchievement) =>
  h.kind === "crown" ? "bg-[#F2B705] text-navy" : h.kind === "negative" ? NEGATIVE_STYLE : h.key === "ball_dont_lie" ? "bg-[#EA580C] text-white" : h.tier ? TIER_STYLE[h.tier] : "bg-navy text-white";

/** Every badge a player holds as small round icons — quick-glance row for leaderboards. */
export function AchievementIcons({ playerId }: { playerId: string }) {
  const { data } = useBadgeSummary();
  const bdlHolders = useBallDontLieHolders();
  const held = heldBy(data, playerId, bdlHolders);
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
  const bdlHolders = useBallDontLieHolders();
  const held = heldBy(data, playerId, bdlHolders).slice(0, max);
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
/** "Badges & Crowns" shelf for My Stats: compact 1-row icon strip by default, expandable to view all 10. */
export function TrophyCase({ playerId }: { playerId: string }) {
  const { data, isLoading } = useBadgeSummary();
  const bdlHolders = useBallDontLieHolders();
  const [expanded, setExpanded] = useState(false);
  const allHeld = heldBy(data, playerId, bdlHolders);
  const held = new Map(allHeld.map((h) => [h.key, h]));
  const holder = (k: CrownKey) => data?.crowns.find((c) => c.key === k);
  const slacker = held.get("slacker");
  const count = ACHIEVEMENTS.filter((a) => held.has(a.key)).length;
  const unlockedList = ACHIEVEMENTS.filter((a) => held.has(a.key));

  return (
    <section className="rounded-2xl border bg-white p-3" data-testid="trophy-case">
            <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="flex shrink-0 items-center gap-1.5 text-left"
        >
          <Award className="size-4 shrink-0 text-[#F2B705]" />
          <span className="whitespace-nowrap text-sm font-extrabold text-navy">Badges &amp; Crowns</span>
          <span className="tnum rounded-full bg-ice-2 px-2 py-0.5 text-[11px] font-extrabold text-navy" data-testid="trophy-case-count">
            {isLoading ? "…" : `${count}/${ACHIEVEMENTS.length}`}
          </span>
        </button>

        {!expanded && unlockedList.length > 0 ? (
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {unlockedList.map((a) => {
              const h = held.get(a.key)!;
              const Icon = a.icon;
              return (
                <span
                  key={a.key}
                  title={a.label}
                  className={cn(
                    "inline-flex size-6 shrink-0 items-center justify-center rounded-full",
                    h.kind === "crown" ? "bg-[#F2B705] text-navy" : a.key === "ball_dont_lie" ? "bg-[#EA580C] text-white" : h.tier ? TIER_STYLE[h.tier] : "bg-navy text-white",
                  )}
                >
                  <Icon className="size-3.5" strokeWidth={2.4} />
                </span>
              );
            })}
          </div>
        ) : (
          <div className="flex-1" />
        )}

        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="shrink-0 rounded-lg bg-carolina px-2.5 py-1 text-[11px] font-extrabold text-white shadow-2xs transition-transform hover:bg-[#3a8bc2] active:scale-95"
        >
          {expanded ? "Hide ▴" : `All ${ACHIEVEMENTS.length} ▾`}
        </button>
      </div>
      {slacker && (
        <div className="animate-rise-in mt-2.5 flex items-center gap-2.5 rounded-xl border border-[#C2410C] bg-[#FFF1EA] p-2.5" data-testid="trophy-slacker">
          <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", NEGATIVE_STYLE)}><Snail className="size-4" /></span>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-[#9A3412]">Slacker <span className="font-semibold">· {slacker.detail}</span></p>
            <p className="text-[11px] text-[#9A3412]/90">Temporary — log any drill to shake it off.</p>
          </div>
        </div>
      )}

      {expanded && (
        <div className="animate-rise-in mt-3 space-y-3 border-t pt-3">
          {(["crown", "badge"] as const).map((kind) => (
            <div key={kind}>
              <p className="mb-1.5 text-[10px] font-bold tracking-widest text-slate-ink uppercase">
                {kind === "crown" ? "Live Crowns · transfer when someone passes you" : "Permanent Badges"}
              </p>
              <div className="grid grid-cols-5 gap-1.5">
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
                          "animate-pop-in flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border-2 p-1.5 text-center transition-transform duration-150 hover:-translate-y-0.5 active:scale-95",
                          h
                            ? a.kind === "crown"
                              ? "argyle-bg border-[#F2B705] text-white shadow-[0_6px_18px_-8px_rgba(242,183,5,0.8)]"
                              : a.key === "ball_dont_lie"
                                ? "border-[#EA580C] bg-[#FFF7ED] text-navy"
                                : "border-carolina bg-[#EBF4FA] text-navy"
                            : "border-dashed border-hair bg-ice text-slate-ink/60",
                        )}
                        style={{ animationDelay: `${i * 40}ms` }}
                      >
                        <span className={cn(
                          "flex size-8 items-center justify-center rounded-full",
                          h ? (a.kind === "crown" ? "bg-[#F2B705] text-navy" : a.key === "ball_dont_lie" ? "bg-[#EA580C] text-white" : h.tier ? TIER_STYLE[h.tier] : "bg-navy text-white") : "bg-hair/60",
                        )}>
                          <Icon className="size-4" strokeWidth={2.25} />
                        </span>
                        <span className="text-[10px] leading-tight font-extrabold">{a.label}</span>
                        {h?.tier && <span className="text-[9px] font-bold uppercase" data-testid={`trophy-tier-${a.key}`}>{h.tier}</span>}
                      </PopoverTrigger>
                      <PopoverContent className="w-64 p-3" data-testid={`trophy-tip-${a.key}`}>
                        <p className="flex items-center gap-1.5 text-sm font-extrabold text-navy">
                          <a.icon className="size-4 text-carolina" /> {a.label}
                          <span className={cn("ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold", h ? "bg-win-bg text-win" : "bg-ice-2 text-slate-ink")}>
                            {h ? (a.kind === "crown" ? "Holding" : "Unlocked") : "Locked"}
                          </span>
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-ink">{a.how}</p>
                        {h?.detail && <p className="mt-1 text-xs font-bold text-navy">You hold it with {h.detail}.</p>}
                        {a.kind === "crown" && !h && (
                          <p className="mt-1 text-xs font-semibold text-navy">
                            {crownInfo?.player_id
                              ? `Current holder has ${crownInfo.count}${a.key === "program_one" ? " season pts" : a.key === "twenty_one_champ" ? " 21 wins" : " #1 spots"} — go take it.`
                              : "Nobody holds it yet — first to claim it wins."}
                          </p>
                        )}
                      </PopoverContent>
                    </Popover>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
