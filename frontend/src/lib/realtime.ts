import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "./supabase";
import { createStore } from "./golf";

/** Which cached screens to refresh when a table changes. */
const TABLE_KEYS: Record<string, string[]> = {
  scores: ["feed", "leaderboard", "stats", "badges", "challenge-board", "drill-context", "coach-pulse", "recap", "coach-deleted"],
  dethrone_alerts: ["notifications", "coach-pulse"],
  feed_events: ["feed", "badges"],
  player_badges: ["badges"],
  challenges: ["challenge-board", "challenges-incoming"],
  practice_plans: ["plans", "coach-pulse"],
  players: ["players", "coach-players", "leaderboard", "feed"],
  h2h_matches: ["h2h"],
};

type Status = "off" | "connecting" | "live";
const statusStore = createStore<Status>(() => "off");
/** "live" once the Supabase Realtime channel is subscribed. */
export const useRealtimeStatus = () => statusStore.use();

/** Mount once (AppShell): Supabase pushes every change and the matching screens refetch instantly. */
export function useRealtimeSync() {
  const qc = useQueryClient();
  useEffect(() => {
    if (!supabase) return;
    const sb = supabase;
    const pending = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Batch bursts (one score write touches several tables) into a single refresh.
    const flush = () => {
      pending.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      pending.clear();
    };
    statusStore.set("connecting");
    let channel = sb.channel("carolina-golf-live");
    for (const table of Object.keys(TABLE_KEYS)) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        TABLE_KEYS[table].forEach((k) => pending.add(k));
        clearTimeout(timer);
        timer = setTimeout(flush, 250);
      });
    }
    channel.subscribe((s) => statusStore.set(s === "SUBSCRIBED" ? "live" : s === "CLOSED" ? "off" : "connecting"));
    return () => {
      clearTimeout(timer);
      statusStore.set("off");
      void sb.removeChannel(channel);
    };
  }, [qc]);
}
