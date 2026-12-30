import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Clock, Search, Swords, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiGet, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { celebrate, errMsg, isPinSetupError, openLogin, openPinSetup, shortName, useDevicePlayer } from "@/lib/golf";
import type { Drill, H2HCreate, H2HOut, H2HPlayerOut, H2HRow } from "@/lib/types";
import { Avatar, recordLocalH2HForBadges, TeamBadge } from "./Badges";
import { usePlayers } from "./PlayerPicker";

type Side = "win" | "loss";

/** 21: either the winner or loser records who won and who lost; everyone's win/loss record updates at once. */
export function H2HForm({ drill, onClose }: { drill: Drill; onClose: () => void }) {
  const me = useDevicePlayer();
  const qc = useQueryClient();
  const { data: players = [] } = usePlayers();
  const [mySide, setMySide] = useState<Side>("win");
  const [sides, setSides] = useState<Record<string, Side>>({});
  const [search, setSearch] = useState("");
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);

  // Fetch recent feed items so the 2nd player immediately sees if the match was already logged
  const feedQuery = useQuery({
    queryKey: ["feed", "h2h-recent", drill.id],
    queryFn: () => apiGet<any[]>("/feed"),
    enabled: !!me,
    staleTime: 10_000,
  });

  const recentMatches = useMemo(() => {
    const items = Array.isArray(feedQuery.data) ? feedQuery.data : [];
    return items
      .filter((item) => {
        const dId = String(item.drill_id ?? item.drill?.id ?? "").toLowerCase();
        const dName = String(item.drill_name ?? item.drill?.name ?? item.title ?? "").toLowerCase();
        const type = String(item.type ?? item.kind ?? "").toLowerCase();
        return dId === String(drill.id).toLowerCase() || dName === "21" || type.includes("h2h");
      })
      .slice(0, 6);
  }, [feedQuery.data, drill.id]);

  const others = useMemo(
    () => players.filter((p) => p.id !== me?.id && p.name.toLowerCase().includes(search.trim().toLowerCase())),
    [players, me?.id, search],
  );

  const winners = me
    ? [...(mySide === "win" ? [me.id] : []), ...Object.keys(sides).filter((id) => sides[id] === "win")]
    : [];
  const losers = me
    ? [...(mySide === "loss" ? [me.id] : []), ...Object.keys(sides).filter((id) => sides[id] === "loss")]
    : [];

  // Reset duplicate confirmation if the user changes who won/lost
  useEffect(() => {
    setDuplicateWarning(null);
  }, [mySide, sides]);

  const total = winners.length + losers.length;
  const valid = !!me && winners.length > 0 && losers.length > 0 && total >= 2 && total <= 4;

  const set = (id: string, side: Side) =>
    setSides((s) => {
      const n = { ...s };
      if (n[id] === side) delete n[id];
      else if (total < 4 || n[id]) n[id] = side;
      else toast.info("21 is for 2–4 players");
      return n;
    });

  // Check if this exact group of players logged a 21 game in the last 10 minutes
  const findRecentDuplicate = (): string | null => {
    const selectedIds = [...winners, ...losers].map(String).sort();
    const selectedNames = selectedIds
      .map((id) => players.find((p) => String(p.id) === id)?.name.toLowerCase())
      .filter(Boolean) as string[];
    const tenMinsAgo = Date.now() - 10 * 60 * 1000;

    for (const m of recentMatches) {
      const rawTime = m.created_at ?? m.timestamp ?? m.logged_at;
      if (rawTime) {
        const ts = new Date(rawTime).getTime();
        if (!Number.isNaN(ts) && ts < tenMinsAgo) continue;
      }

      // Check by player IDs if present in feed item
      const mWinIds = Array.isArray(m.winners) ? m.winners.map((w: any) => String(w.id ?? w.player_id ?? w)) : [];
      const mLoseIds = Array.isArray(m.losers) ? m.losers.map((l: any) => String(l.id ?? l.player_id ?? l)) : [];
      const mIds = [...mWinIds, ...mLoseIds].sort();

      if (mIds.length === selectedIds.length && mIds.every((id, i) => id === selectedIds[i])) {
        return m.summary || m.text || "a recent 21 match with these players";
      }

      // Fallback: check if every selected player's full name appears in the feed summary text
      const text = `${m.summary ?? ""} ${m.text ?? ""} ${m.description ?? ""}`.toLowerCase();
      if (text && selectedNames.length === selectedIds.length && selectedNames.every((name) => text.includes(name))) {
        return m.summary || m.text || "a recent 21 match with these players";
      }
    }
    return null;
  };

  const handleSaveClick = () => {
    if (!valid || save.isPending) return;
    if (!duplicateWarning) {
      const match = findRecentDuplicate();
      if (match) {
        setDuplicateWarning(`Looks like this game was already logged (${match}). Tap "Log Anyway" if this is a rematch.`);
        return;
      }
    }
    save.mutate();
  };

  const save = useMutation({
    mutationFn: () =>
      apiPost<H2HOut>("/h2h", {
        player_id: me!.id,
        pin: me!.pin,
        drill_id: drill.id,
        winners,
        losers,
      } satisfies H2HCreate),
    onSuccess: (r) => {
      ["feed", "leaderboard", "stats", "badges", "h2h", "plans", "coach-pulse"].forEach((k) =>
        qc.invalidateQueries({ queryKey: [k] }),
      );
           const bdlNew = recordLocalH2HForBadges(winners, losers);
      const allNew = [...r.new_badges, ...(me && bdlNew.includes(me.id) ? ["Ball Don't Lie 🏀"] : [])];
      if (allNew.length) celebrate("BADGE UNLOCKED!", allNew.join(" · "));
      else celebrate("21 RESULT RECORDED!", `${r.recorded} records updated`);
      toast.success(
        `Result saved — ${winners.length} win${winners.length > 1 ? "s" : ""}, ${losers.length} loss${losers.length > 1 ? "es" : ""}`,
      );
      onClose();
    },
    onError: (e) => {
      if (isPinSetupError(e) && me) {
        openPinSetup({ ...me, remember: true });
        toast.info("Choose your private PIN first, then save the result");
      } else {
        toast.error(errMsg(e, "Could not save result"));
      }
    },
  });

  return (
    <div className="min-w-0" data-testid="h2h-form">
      <div className="argyle-bg rounded-t-2xl px-5 pt-5 pb-4 text-white">
        <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-widest text-[#F2B705] uppercase">
          <Swords className="size-4" /> Head-to-Head · Short Game
        </p>
        <p className="mt-1 text-2xl font-extrabold">21</p>
        <p className="mt-1 text-xs leading-relaxed text-white/80">{drill.instructions}</p>
      </div>

      {!me ? (
        <div className="space-y-3 p-5" data-testid="h2h-signin-required">
          <p className="text-sm text-slate-ink">Either player can record the result. Sign in on this phone first.</p>
          <Button
            data-testid="h2h-signin-button"
            onClick={() => openLogin()}
            className="h-12 w-full rounded-xl bg-navy font-extrabold text-white"
          >
            Sign In
          </Button>
        </div>
      ) : (
        <div className="space-y-4 p-5">
          {/* Logged-in player W/L toggle */}
          <div
            className={cn(
              "space-y-2.5 rounded-xl border-2 p-3 transition-colors",
              mySide === "win" ? "border-[#F2B705] bg-[#FFF8E1]" : "border-lose/40 bg-lose-bg",
            )}
            data-testid="h2h-recorder"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className={cn("size-5 shrink-0", mySide === "win" ? "text-[#9A6B00]" : "text-lose")} />
                <span className="text-sm font-extrabold text-navy">{shortName(me.name)} (You)</span>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  data-testid="h2h-my-win"
                  onClick={() => setMySide("win")}
                  className={cn(
                    "h-8 rounded-lg border px-3 text-xs font-extrabold transition-colors",
                    mySide === "win" ? "border-win bg-win text-white" : "bg-white text-navy hover:bg-ice",
                  )}
                >
                  I Won (W)
                </button>
                <button
                  type="button"
                  data-testid="h2h-my-loss"
                  onClick={() => setMySide("loss")}
                  className={cn(
                    "h-8 rounded-lg border px-3 text-xs font-extrabold transition-colors",
                    mySide === "loss" ? "border-lose bg-lose text-white" : "bg-white text-navy hover:bg-ice",
                  )}
                >
                  I Lost (L)
                </button>
              </div>
            </div>
            <p className="text-xs text-slate-ink">
              Mark everyone else who played <b>W</b> or <b>L</b> (2–4 players total).
            </p>
          </div>
          {/* Recent 21 Matches Feed to prevent duplicate entries */}
          {recentMatches.length > 0 && (
            <div className="rounded-xl border bg-ice/70 p-3" data-testid="h2h-recent-matches">
              <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-slate-ink uppercase">
                <Clock className="size-3.5 text-carolina" /> Recent 21 Matches (Check before logging)
              </p>
              <div className="space-y-1">
                {recentMatches.slice(0, 4).map((m, idx) => {
                  const summary =
                    m.summary ||
                    m.text ||
                    m.description ||
                    (Array.isArray(m.winners) && Array.isArray(m.losers)
                      ? `${m.winners.map((w: any) => w.name ?? w).join(", ")} def. ${m.losers.map((l: any) => l.name ?? l).join(", ")}`
                      : `${m.player_name ?? "Player"} logged 21`);
                  const timeLabel = m.time_ago || m.created_at_label || "";
                  return (
                    <div
                      key={m.id ?? idx}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs shadow-2xs"
                    >
                      <span className="truncate font-semibold text-navy">{summary}</span>
                      {timeLabel && <span className="shrink-0 text-[11px] text-slate-ink">{timeLabel}</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Player search & selection */}
          <div className="relative">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-ink" />
            <Input
              data-testid="h2h-search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find players"
              className="h-11 pl-9"
            />
          </div>
          <div className="max-h-60 space-y-1.5 overflow-y-auto" data-testid="h2h-player-list">
            {others.map((p) => (
              <div
                key={p.id}
                className={cn(
                  "flex items-center gap-2 rounded-xl border p-2 transition-colors duration-150",
                  sides[p.id] === "win" ? "border-win bg-win-bg" : sides[p.id] === "loss" ? "border-lose bg-lose-bg" : "bg-white",
                )}
              >
                <Avatar name={p.name} photo={p.photo_url} className="size-8 text-xs" />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-navy">{p.name}</span>
                {(["win", "loss"] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    data-testid={`h2h-${side}-${p.id}`}
                    onClick={() => set(p.id, side)}
                    className={cn(
                      "h-9 w-10 rounded-lg border text-sm font-extrabold transition-[background-color,color,transform] duration-150 active:scale-95",
                      sides[p.id] === side
                        ? side === "win"
                          ? "border-win bg-win text-white"
                          : "border-lose bg-lose text-white"
                        : "bg-white text-navy hover:bg-ice",
                    )}
                  >
                    {side === "win" ? "W" : "L"}
                  </button>
                ))}
              </div>
            ))}
          </div>

          <p className="text-xs font-bold text-slate-ink" data-testid="h2h-summary">
            {winners.length} win{winners.length === 1 ? "" : "s"} · {losers.length} loss{losers.length === 1 ? "" : "es"} · {total}/4 players
          </p>

          {/* Duplicate Match Warning Banner */}
          {duplicateWarning && (
            <div
              className="flex items-start gap-2.5 rounded-xl border-2 border-[#F2B705] bg-[#FFF8E1] p-3 text-xs text-navy"
              data-testid="h2h-duplicate-warning"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#9A6B00]" />
              <p className="leading-relaxed font-semibold">{duplicateWarning}</p>
            </div>
          )}

          <div className="flex gap-2">
            <Button variant="outline" data-testid="h2h-cancel-button" onClick={onClose} className="h-12 rounded-xl">
              Cancel
            </Button>
            <Button
              data-testid="h2h-save-button"
              disabled={!valid || save.isPending}
              onClick={handleSaveClick}
              className={cn(
                "h-12 flex-1 rounded-xl font-extrabold text-white transition-transform duration-100 active:scale-[0.98]",
                duplicateWarning ? "bg-[#9A6B00] hover:bg-[#7d5700]" : "bg-navy hover:bg-[#1c3a69]",
              )}
            >
              <Trophy className="size-4 text-[#F2B705]" />
              {duplicateWarning ? "Log Anyway (Rematch)" : "Save Result"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

const pct = (w: number, l: number) => (w + l ? Math.round((w / (w + l)) * 100) : 0);

/** Leaderboard mode: 21 wins / losses for everyone (qs carries team + season or date range). */
export function H2HBoard({ qs }: { qs: string }) {
  const q = useQuery({ queryKey: ["h2h", "records", qs], queryFn: () => apiGet<H2HRow[]>(`/h2h/records?${qs}`) });
  const rows = q.isError ? [] : q.data ?? [];
  if (q.isLoading) return <p className="text-slate-ink">Loading head-to-head…</p>;
  if (!rows.length) {
    return (
      <p className="rounded-xl border bg-white p-4 text-sm text-slate-ink" data-testid="h2h-board-empty">
        No 21 results in this range yet — either player can log it from the 21 drill.
      </p>
    );
  }
  return (
    <div className="overflow-hidden rounded-2xl border bg-white" data-testid="h2h-board">
      <div className="grid grid-cols-[2rem_1fr_2.75rem_2.75rem_3rem] items-center gap-2 border-b bg-ice-2 px-3 py-2 text-[11px] font-extrabold tracking-wide text-slate-ink uppercase">
        <span>#</span>
        <span>Player</span>
        <span className="text-center">W</span>
        <span className="text-center">L</span>
        <span className="text-center">Win%</span>
      </div>
      {rows.map((r, i) => (
        <div
          key={r.player_id}
          data-testid={`h2h-row-${r.player_id}`}
          className={cn(
            "animate-rise-in grid grid-cols-[2rem_1fr_2.75rem_2.75rem_3rem] items-center gap-2 border-b px-3 py-3 last:border-b-0",
            i === 0 && "bg-[#FFF8E1]",
          )}
          style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
        >
          <span
            className={cn(
              "tnum flex size-7 items-center justify-center rounded-full text-xs font-extrabold",
              i === 0 ? "bg-[#F2B705] text-navy" : "bg-ice-2 text-navy",
            )}
          >
            {i + 1}
          </span>
          <div className="flex min-w-0 items-center gap-2">
            <Avatar name={r.name} photo={r.photo_url} className="size-9 text-xs" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-navy">{r.name}</p>
              <TeamBadge team={r.team} />
            </div>
          </div>
          <span className="tnum text-center text-lg font-extrabold text-win" data-testid={`h2h-wins-${r.player_id}`}>
            {r.wins}
          </span>
          <span className="tnum text-center text-lg font-extrabold text-lose" data-testid={`h2h-losses-${r.player_id}`}>
            {r.losses}
          </span>
          <span className="tnum text-center text-sm font-bold text-navy">{pct(r.wins, r.losses)}%</span>
        </div>
      ))}
    </div>
  );
}

/** My Stats: total 21 record + W–L against each opponent (all time). */
export function H2HCard({ playerId }: { playerId: string }) {
  const q = useQuery({ queryKey: ["h2h", "player", playerId], queryFn: () => apiGet<H2HPlayerOut>(`/h2h/player/${playerId}?season=all`) });
  const d = q.data;
  return (
    <section className="rounded-2xl border bg-white p-4" data-testid="h2h-card">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-extrabold text-navy">
          <Swords className="size-5 text-carolina" /> 21 Head-to-Head
        </p>
        {d && d.wins + d.losses > 0 && (
          <span className="tnum rounded-full bg-navy px-3 py-1 text-sm font-extrabold text-white" data-testid="h2h-card-record">
            {d.wins}–{d.losses} <span className="text-[#F2B705]">· {pct(d.wins, d.losses)}%</span>
          </span>
        )}
      </div>
      {q.isLoading && <p className="text-sm text-slate-ink">Loading…</p>}
      {d && d.opponents.length === 0 && (
        <p className="text-sm text-slate-ink" data-testid="h2h-card-empty">
          No 21 matches yet. Play one and log it from the 21 drill.
        </p>
      )}
      {d && d.opponents.length > 0 && (
        <div className="space-y-1.5" data-testid="h2h-opponents">
          {d.opponents.map((o) => (
            <div key={o.player_id} className="flex items-center gap-2 rounded-xl bg-ice p-2" data-testid={`h2h-opp-${o.player_id}`}>
              <Avatar name={o.name} photo={o.photo_url} className="size-8 text-xs" />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-navy">vs {o.name}</span>
              <span className="tnum text-sm font-extrabold">
                <span className="text-win">{o.wins}W</span> <span className="text-slate-ink">–</span>{" "}
                <span className="text-lose">{o.losses}L</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
