import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Swords, Trophy, Users } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatScore, shortName, teamShort } from "@/lib/golf";
import { usePlayers } from "./PlayerPicker";
import { Avatar } from "./Badges";
import type { AttemptView, Drill, FeedOut } from "@/lib/types";

interface TeammateCompareProps {
  myId: string;
  myName: string;
  myAttempts: AttemptView[];
  drills: Drill[];
}

export function TeammateCompare({ myId, myName, myAttempts, drills }: TeammateCompareProps) {
  const [opponentId, setOpponentId] = useState<string>("");
  const { data: roster = [] } = usePlayers();

  // Reuse the cached feed items so we have other players' PBs without extra backend routes
  const feed = useQuery({
    queryKey: ["streak-logs"],
    queryFn: () => apiGet<FeedOut>("/feed?offset=0&limit=500"),
    staleTime: 60_000,
  });

   const mePlayer = useMemo(() => roster.find((p) => p.id === myId), [roster, myId]);

  const teammates = useMemo(
    () =>
      roster
        .filter((p) => {
          if (!p.active || p.id === myId) return false;
          if (mePlayer?.team === "Men's Team") return p.team === "Men's Team";
          return true;
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    [roster, myId, mePlayer?.team]
  );

  const opponent = teammates.find((p) => p.id === opponentId) ?? null;

  const comparison = useMemo(() => {
    if (!opponent) return null;

    const drillMap = new Map(drills.map((d) => [d.id, d]));

    // Build my PB per drill from my full attempts list
    const myPBs = new Map<string, number>();
    for (const a of myAttempts) {
      const drill = drillMap.get(a.drill_id);
      if (!drill || typeof a.score !== "number") continue;
      if (drill.scoring_type === "pass_fail" && a.score < 1) continue;

      const cur = myPBs.get(a.drill_id);
      const lower = drill.direction === "lower";
      if (cur === undefined || (lower ? a.score < cur : a.score > cur)) {
        myPBs.set(a.drill_id, a.score);
      }
    }

    // Build opponent's PB per drill from feed items
    const oppPBs = new Map<string, number>();
    for (const a of feed.data?.items ?? []) {
      if (a.player_id !== opponent.id) continue;
      const drill = drillMap.get(a.drill_id);
      if (!drill || typeof a.score !== "number") continue;
      if (drill.scoring_type === "pass_fail" && a.score < 1) continue;

      const cur = oppPBs.get(a.drill_id);
      const lower = drill.direction === "lower";
      if (cur === undefined || (lower ? a.score < cur : a.score > cur)) {
        oppPBs.set(a.drill_id, a.score);
      }
    }

    // Find all shared drills both players have logged
    const sharedRows: {
      drill: Drill;
      myBest: number;
      oppBest: number;
      winner: "me" | "opp" | "tie";
    }[] = [];

    let myWins = 0;
    let oppWins = 0;
    let ties = 0;

    for (const [drillId, myBest] of myPBs.entries()) {
      const oppBest = oppPBs.get(drillId);
      if (oppBest === undefined) continue;
      const drill = drillMap.get(drillId);
      if (!drill) continue;

      const lower = drill.direction === "lower";
      let winner: "me" | "opp" | "tie" = "tie";
      if (myBest !== oppBest) {
        const iWin = lower ? myBest < oppBest : myBest > oppBest;
        winner = iWin ? "me" : "opp";
      }

      if (winner === "me") myWins++;
      else if (winner === "opp") oppWins++;
      else ties++;

      sharedRows.push({ drill, myBest, oppBest, winner });
    }

    sharedRows.sort((a, b) => a.drill.name.localeCompare(b.drill.name));

    return { sharedRows, myWins, oppWins, ties };
  }, [opponent, myAttempts, feed.data?.items, drills]);

  return (
    <div
      data-testid="teammate-compare-card"
      className="rounded-2xl border bg-white p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex size-9 items-center justify-center rounded-xl bg-navy text-carolina">
            <Swords className="size-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-navy">Tale of the Tape</h3>
            <p className="text-xs text-slate-ink">Compare your PBs head-to-head vs. any teammate</p>
          </div>
        </div>

        <Select value={opponentId} onValueChange={(v: string) => setOpponentId(v)}>
          <SelectTrigger
            data-testid="compare-teammate-select"
            className="h-11 w-full bg-ice font-bold text-navy sm:w-64"
          >
            <SelectValue placeholder="Select a teammate…">
              {(v) => {
                const found = teammates.find((t) => t.id === v);
                return found ? `${found.name} (${teamShort(found.team)})` : "Select a teammate…";
              }}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {teammates.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name} ({teamShort(t.team)})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {opponent && comparison && (
        <div className="mt-4 space-y-3">
          {/* Scoreboard Banner */}
          <div className="argyle-bg flex items-center justify-between rounded-xl px-4 py-3 text-white">
            <div className="min-w-0 flex-1 text-left">
              <p className="truncate text-xs font-semibold text-carolina">{shortName(myName)}</p>
              <p className="tnum text-2xl font-extrabold">{comparison.myWins}</p>
            </div>

            <div className="px-3 text-center">
              <span className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-extrabold tracking-wider uppercase">
                {comparison.sharedRows.length} Shared Drill{comparison.sharedRows.length === 1 ? "" : "s"}
              </span>
              {comparison.ties > 0 && (
                <p className="mt-1 text-[11px] text-white/75">{comparison.ties} tied</p>
              )}
            </div>

            <div className="flex min-w-0 flex-1 items-center justify-end gap-2 text-right">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-carolina">{shortName(opponent.name)}</p>
                <p className="tnum text-2xl font-extrabold">{comparison.oppWins}</p>
              </div>
              <Avatar name={opponent.name} photo={opponent.photo_url} className="size-9 shrink-0" />
            </div>
          </div>

          {/* Drill-by-Drill Breakdown */}
          {comparison.sharedRows.length === 0 ? (
            <p className="rounded-xl bg-ice p-3 text-center text-xs font-medium text-slate-ink">
              <Users className="mx-auto mb-1 size-4 text-carolina" />
              No shared drills logged yet — log a drill {shortName(opponent.name)} has done to start comparing!
            </p>
          ) : (
            <div className="max-h-72 divide-y overflow-y-auto rounded-xl border bg-ice/40">
              {comparison.sharedRows.map(({ drill, myBest, oppBest, winner }) => {
                const fmt = (val: number) =>
                  drill.scoring_type === "pass_fail" ? "Passed" : formatScore(val, drill);

                return (
                  <div
                    key={drill.id}
                    data-testid={`compare-row-${drill.id}`}
                    className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-2.5 text-xs"
                  >
                    <div
                      className={cn(
                        "tnum flex items-center gap-1 font-extrabold",
                        winner === "me" ? "text-emerald-700" : "text-slate-ink"
                      )}
                    >
                      {winner === "me" && <Trophy className="size-3.5 shrink-0 text-[#F2B705]" />}
                      <span>{fmt(myBest)}</span>
                    </div>

                    <div className="max-w-[145px] truncate text-center font-bold text-navy sm:max-w-[210px]">
                      {drill.name}
                    </div>

                    <div
                      className={cn(
                        "tnum flex items-center justify-end gap-1 font-extrabold",
                        winner === "opp" ? "text-carolina" : "text-slate-ink"
                      )}
                    >
                      <span>{fmt(oppBest)}</span>
                      {winner === "opp" && <Trophy className="size-3.5 shrink-0 text-[#F2B705]" />}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
