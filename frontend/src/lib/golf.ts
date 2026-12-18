import { useSyncExternalStore } from "react";
import { formatDistanceToNowStrict, parseISO, format } from "date-fns";
import type { Direction, GoalType, ScoringType, Team } from "./types";
import { ApiError } from "./api";

// ---------- tiny external stores ----------
export function createStore<T>(initial: () => T) {
  let value: T | undefined;
  const listeners = new Set<() => void>();
  const get = () => (value === undefined ? (value = initial()) : value);
  return {
    get,
    set(v: T) {
      value = v;
      listeners.forEach((l) => l());
    },
    use(): T {
      return useSyncExternalStore(
        (cb) => {
          listeners.add(cb);
          return () => listeners.delete(cb);
        },
        get,
        get,
      );
    },
  };
}

// ---------- scoring helpers ----------
type Scored = { scoring_type: ScoringType | string; unit: string; name?: string; drill_name?: string; tool?: string | null };

export const directionLabel = (d: Direction) => (d === "lower" ? "Lower is Better" : "Higher is Better");

export const mmss = (secs: number) => {
  const s = Math.max(0, Math.round(secs));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function formatScore(score: number, d: Scored): string {
  if (d.scoring_type === "pass_fail") return score >= 1 ? "PASS" : "FAIL";
  if (d.scoring_type === "time") return mmss(score);
  if (d.scoring_type === "par") return score === 0 ? "E" : score > 0 ? `+${score}` : `${score}`;
  const label = (d.name ?? d.drill_name ?? "").toLowerCase();
  if (d.tool === "wedge_windows" || label.includes("wedge windows")) {
    const high = Math.round(score);
    const range = `${high - 4}–${high}`;
    return d.unit ? `${range} ${d.unit}` : range;
  }
  const n = Number.isInteger(score) ? String(score) : score.toFixed(1);
  return d.unit ? `${n} ${d.unit}` : n;
}

export function goalText(d: Scored & { goal_type: GoalType | string; benchmark: number }): string {
  if (d.goal_type === "pb") return "Personal Best";
  if (d.goal_type === "pass" || d.scoring_type === "pass_fail") return "Pass";
  return formatScore(d.benchmark, d);
}

/** Text for the "vs. Goal" pill. */
export function vsText(a: Scored & { goal_type: GoalType | string; benchmark: number; score: number; beat: boolean }): string {
  if (a.goal_type === "pass" || a.scoring_type === "pass_fail") return a.beat ? "PASS" : "FAIL";
  if (a.goal_type === "pb") return a.beat ? "Beat PB" : "No PB";
  const diff = a.score - a.benchmark;
  if (diff === 0) return "±0";
  const sign = diff > 0 ? "+" : "−";
  const abs = Math.abs(diff);
  const val = a.scoring_type === "time" ? mmss(abs) : Number.isInteger(abs) ? String(abs) : abs.toFixed(1);
  return `${sign}${val}`;
}

export const timeAgo = (iso: string) => formatDistanceToNowStrict(new Date(iso), { addSuffix: true });
export const prettyDate = (ymd: string) => format(parseISO(ymd), "MMM d, yyyy");
export const shortDate = (ymd: string) => format(parseISO(ymd), "MMM d");

export function shortName(name: string): string {
  const parts = name.split(" ");
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : name;
}

export const teamShort = (t: Team | string) => (t === "Men's Team" ? "Men's" : t === "Women's Team" ? "Women's" : "Alumni");
export const teamSlug = (t: Team | string) => (t === "Men's Team" ? "men" : t === "Women's Team" ? "women" : "alumni");
/** Badge / chip label: "Men's Team", "Women's Team", "Alumni". */
export const teamLabel = (t: Team | string) => (t === "Alumni" ? "Alumni" : `${teamShort(t)} Team`);

// ---------- device-remembered player ----------
export interface DevicePlayer {
  id: string;
  name: string;
  team: Team;
  pin: string;
}

const PLAYER_KEY = "cg-device-player";
const playerStore = createStore<DevicePlayer | null>(() => {
  try {
    const raw = localStorage.getItem(PLAYER_KEY);
    return raw ? (JSON.parse(raw) as DevicePlayer) : null;
  } catch {
    return null;
  }
});
export function setDevicePlayer(p: DevicePlayer | null) {
  if (p) localStorage.setItem(PLAYER_KEY, JSON.stringify(p));
  else localStorage.removeItem(PLAYER_KEY);
  playerStore.set(p);
}
export const useDevicePlayer = () => playerStore.use();

// ---------- sound / voice mute ----------
const MUTE_KEY = "cg-muted";
const muteStore = createStore<boolean>(() => localStorage.getItem(MUTE_KEY) === "1");
export const isMuted = () => muteStore.get();
export const useMuted = () => muteStore.use();
export function setMuted(m: boolean) {
  localStorage.setItem(MUTE_KEY, m ? "1" : "0");
  muteStore.set(m);
}

// ---------- celebrations ----------
export interface Celebration {
  id: number;
  banner: string;
  sub?: string;
}
const celebrateStore = createStore<Celebration | null>(() => null);
export const useCelebration = () => celebrateStore.use();
export const celebrate = (banner: string, sub?: string) => celebrateStore.set({ id: Date.now(), banner, sub });
export const clearCelebration = () => celebrateStore.set(null);

// ---------- login dialog request ----------
const loginStore = createStore<boolean>(() => false);
export const useLoginOpen = () => loginStore.use();
export const openLogin = (open = true) => loginStore.set(open);

// ---------- "Play Drill Now": open the score dialog for a drill from anywhere ----------
const playStore = createStore<string | null>(() => null);
export const usePlayDrill = () => playStore.use();
export const playDrill = (drillId: string | null) => playStore.set(drillId);

// ---------- coach session ----------
const COACH_KEY = "cg-coach-pin";
export const getCoachPin = () => sessionStorage.getItem(COACH_KEY) ?? "";
export const setCoachPin = (pin: string | null) =>
  pin ? sessionStorage.setItem(COACH_KEY, pin) : sessionStorage.removeItem(COACH_KEY);

/** Server-provided message (e.g. "Incorrect PIN — 3 tries left", lockout notice) or a fallback. */
export function errMsg(e: unknown, fallback: string): string {
  if (e instanceof ApiError) {
    const d = (e.body as { detail?: unknown } | null)?.detail;
    if (typeof d === "string") return d;
  }
  return fallback;
}
export const isPinError = (e: unknown) => e instanceof ApiError && (e.status === 401 || e.status === 429 || e.status === 403);

// ---------- private PIN setup + profile dialogs ----------
export interface PinSetupTarget extends DevicePlayer {
  remember: boolean;
}
const pinSetupStore = createStore<PinSetupTarget | null>(() => null);
export const usePinSetup = () => pinSetupStore.use();
export const openPinSetup = (t: PinSetupTarget | null) => pinSetupStore.set(t);

const profileStore = createStore<boolean>(() => false);
export const useProfileOpen = () => profileStore.use();
export const openProfile = (open = true) => profileStore.set(open);

export const isPinSetupError = (e: unknown) => e instanceof ApiError && e.status === 428;

/** Shrink a photo on the device before upload (square-ish 512px JPEG keeps uploads fast). */
export async function compressImage(file: File, max = 512): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read photo"))), "image/jpeg", 0.85));
}
