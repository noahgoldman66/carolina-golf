import { useSyncExternalStore } from "react";
import { formatDistanceToNowStrict, parseISO, format } from "date-fns";
import type { Direction, ScoringType, Team } from "./types";

// ---------- scoring-direction helpers ----------
export const directionLabel = (d: Direction) => (d === "lower" ? "Lower is Better" : "Higher is Better");

export function formatScore(score: number, type: ScoringType | string, unit: string): string {
  if (type === "timed") {
    const m = Math.floor(score / 60);
    const s = Math.round(score % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  }
  const n = Number.isInteger(score) ? String(score) : score.toFixed(1);
  return `${n} ${unit}`;
}

/** Signed delta vs. benchmark, oriented so the sign is literal (score - benchmark). */
export function deltaText(score: number, benchmark: number, type: ScoringType | string): string {
  const diff = score - benchmark;
  if (diff === 0) return "±0";
  const sign = diff > 0 ? "+" : "−";
  const abs = Math.abs(diff);
  const val = type === "timed" ? `${Math.round(abs)}s` : Number.isInteger(abs) ? String(abs) : abs.toFixed(1);
  return `${sign}${val}`;
}

export const timeAgo = (iso: string) => formatDistanceToNowStrict(new Date(iso), { addSuffix: true });
export const prettyDate = (ymd: string) => format(parseISO(ymd), "MMM d, yyyy");
export const shortDate = (ymd: string) => format(parseISO(ymd), "MMM d");

export function shortName(name: string): string {
  const parts = name.split(" ");
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : name;
}

export const initials = (name: string) =>
  name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");

export const teamShort = (t: Team | string) => (t === "Men's Team" ? "Men's" : "Women's");

// ---------- device-remembered player ----------
export interface DevicePlayer {
  id: string;
  name: string;
  team: Team;
  pin: string;
}

const KEY = "cg-device-player";
const listeners = new Set<() => void>();
let cache: DevicePlayer | null | undefined;

function read(): DevicePlayer | null {
  if (cache !== undefined) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as DevicePlayer) : null;
  } catch {
    cache = null;
  }
  return cache;
}

export function setDevicePlayer(p: DevicePlayer | null) {
  cache = p;
  if (p) localStorage.setItem(KEY, JSON.stringify(p));
  else localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

export function useDevicePlayer(): DevicePlayer | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => null,
  );
}

// ---------- coach session ----------
const COACH_KEY = "cg-coach-pin";
export const getCoachPin = () => sessionStorage.getItem(COACH_KEY) ?? "";
export const setCoachPin = (pin: string | null) =>
  pin ? sessionStorage.setItem(COACH_KEY, pin) : sessionStorage.removeItem(COACH_KEY);
