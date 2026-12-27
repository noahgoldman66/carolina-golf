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
// ---------- putting logger & strokes gained ----------
export type PuttSlope = "Uphill" | "Flat" | "Downhill";
export type PuttBreakDirection = "Left-to-Right" | "Straight" | "Right-to-Left";
export type PuttBreakAmount = "Straight" | "1%" | "2%" | "3%";

export type PuttMissLocation =
  | "Long / Left"
  | "Long"
  | "Long / Right"
  | "Left"
  | "Right"
  | "Short / Left"
  | "Short"
  | "Short / Right";

export type PuttReadError = "Under-read" | "Over-read" | "Misread Speed" | "Good Read";
export type PuttExecutionError = "Aim" | "Stroke" | "Speed";

export interface PuttLogEntry {
  id: string;
  userId?: string;
  userName?: string;
  team?: string;
  drillId: string;
  drillName: string;
  timestamp: string;
  distanceFt: number;
  made: boolean;
  slope: PuttSlope;
  breakDirection: PuttBreakDirection;
  breakAmount: PuttBreakAmount;
  missLocation?: PuttMissLocation;
  missZone?: PuttMissLocation;
  leaveDistanceFt?: number;
  readError?: PuttReadError;
  executionErrors?: PuttExecutionError[];
  strokesGained: number;
}

// Compatibility aliases for existing imports
export type BreakDirection = PuttBreakDirection;
export type BreakAmount = PuttBreakAmount;
export type MissZone = PuttMissLocation;
export type ReadError = PuttReadError;
export type ExecutionError = PuttExecutionError;
export type DetailedPuttLog = PuttLogEntry;

export const PUTT_DISTANCE_BANDS = [
  { id: "all", label: "All", min: 0, max: 999 },
  { id: "lt6", label: "<6 ft", min: 0, max: 6 },
  { id: "7-13", label: "7–13 ft", min: 7, max: 13 },
  { id: "14-23", label: "14–23 ft", min: 14, max: 23 },
  { id: "24-35", label: "24–35 ft", min: 24, max: 35 },
  { id: "35plus", label: "35+ ft", min: 35.01, max: 999 },
] as const;

const EXPECTED_PUTTS_ANCHORS: Array<{ d: number; v: number }> = [
  { d: 1, v: 1.001 },
  { d: 2, v: 1.009 },
  { d: 3, v: 1.046 },
  { d: 4, v: 1.147 },
  { d: 5, v: 1.245 },
  { d: 6, v: 1.357 },
  { d: 7, v: 1.44 },
  { d: 8, v: 1.5 },
  { d: 9, v: 1.58 },
  { d: 10, v: 1.625 },
  { d: 11, v: 1.64 },
  { d: 12, v: 1.701 },
  { d: 13, v: 1.71 },
  { d: 14, v: 1.75 },
  { d: 15, v: 1.784 },
  { d: 16, v: 1.79 },
  { d: 17, v: 1.815 },
  { d: 18, v: 1.84 },
  { d: 19, v: 1.854 },
  { d: 20, v: 1.874 },
  { d: 21, v: 1.88 },
  { d: 22, v: 1.89 },
  { d: 23, v: 1.9 },
  { d: 24, v: 1.915 },
  { d: 25, v: 1.931 },
  { d: 26, v: 1.933 },
  { d: 27, v: 1.944 },
  { d: 28, v: 1.949 },
  { d: 29, v: 1.96 },
  { d: 30, v: 1.977 },
  { d: 31, v: 1.98 },
  { d: 32, v: 1.99 },
  { d: 33, v: 2.0 },
  { d: 34, v: 2.004 },
  { d: 35, v: 2.01 },
  { d: 36, v: 2.02 },
  { d: 37, v: 2.025 },
  { d: 38, v: 2.03 },
  { d: 39, v: 2.037 },
  { d: 40, v: 2.058 },
  { d: 41, v: 2.059 },
  { d: 42, v: 2.06 },
  { d: 43, v: 2.064 },
  { d: 44, v: 2.07 },
  { d: 45, v: 2.076 },
  { d: 46, v: 2.082 },
  { d: 47, v: 2.087 },
  { d: 48, v: 2.094 },
  { d: 49, v: 2.1 },
  { d: 50, v: 2.115 },
  { d: 51, v: 2.12 },
  { d: 52, v: 2.13 },
  { d: 53, v: 2.138 },
  { d: 54, v: 2.142 },
  { d: 55, v: 2.147 },
  { d: 56, v: 2.151 },
  { d: 57, v: 2.16 },
  { d: 58, v: 2.166 },
  { d: 59, v: 2.172 },
  { d: 60, v: 2.195 },
  { d: 62, v: 2.21 },
  { d: 64, v: 2.22 },
  { d: 66, v: 2.259 },
  { d: 68, v: 2.273 },
  { d: 70, v: 2.284 },
  { d: 75, v: 2.3 },
  { d: 80, v: 2.34 },
  { d: 85, v: 2.37 },
  { d: 90, v: 2.41 },
  { d: 95, v: 2.45 },
  { d: 100, v: 2.49 },
];

export function getExpectedPutts(distanceFt: number): number {
  if (distanceFt <= 0) return 0;
  if (distanceFt <= 1) return 1.001;
  if (distanceFt >= 100) return 2.49;

  for (let i = 0; i < EXPECTED_PUTTS_ANCHORS.length - 1; i++) {
    const p1 = EXPECTED_PUTTS_ANCHORS[i];
    const p2 = EXPECTED_PUTTS_ANCHORS[i + 1];
    if (distanceFt === p1.d) return p1.v;
    if (distanceFt === p2.d) return p2.v;
    if (distanceFt > p1.d && distanceFt < p2.d) {
      const ratio = (distanceFt - p1.d) / (p2.d - p1.d);
      return Number((p1.v + ratio * (p2.v - p1.v)).toFixed(3));
    }
  }
  return 2.0;
}

export function calculatePuttStrokesGained(
  startDistanceFt: number,
  made: boolean,
  leaveDistanceFt = 0
): number {
  const startExpected = getExpectedPutts(startDistanceFt);
  if (made) {
    return Number((startExpected - 1).toFixed(3));
  }
  const leaveExpected = getExpectedPutts(Math.max(0.5, leaveDistanceFt));
  return Number((startExpected - (1 + leaveExpected)).toFixed(3));
}
export type ScrambleLie = "fairway" | "rough" | "sand";

const ARG_EXPECTED_STROKES_TABLE: Record<
  number,
  Record<ScrambleLie, number>
> = {
  7: { fairway: 2.11, rough: 2.26, sand: 2.4 },
  8: { fairway: 2.14, rough: 2.29, sand: 2.41 },
  9: { fairway: 2.16, rough: 2.31, sand: 2.42 },
  10: { fairway: 2.18, rough: 2.34, sand: 2.43 },
  11: { fairway: 2.2, rough: 2.36, sand: 2.44 },
  12: { fairway: 2.22, rough: 2.39, sand: 2.45 },
  13: { fairway: 2.25, rough: 2.42, sand: 2.46 },
  14: { fairway: 2.27, rough: 2.44, sand: 2.47 },
  15: { fairway: 2.29, rough: 2.46, sand: 2.48 },
  16: { fairway: 2.31, rough: 2.49, sand: 2.49 },
  17: { fairway: 2.33, rough: 2.51, sand: 2.5 },
  18: { fairway: 2.36, rough: 2.54, sand: 2.51 },
  19: { fairway: 2.38, rough: 2.56, sand: 2.52 },
  20: { fairway: 2.4, rough: 2.59, sand: 2.53 },
  21: { fairway: 2.41, rough: 2.6, sand: 2.54 },
  22: { fairway: 2.42, rough: 2.61, sand: 2.56 },
  23: { fairway: 2.44, rough: 2.62, sand: 2.57 },
  24: { fairway: 2.45, rough: 2.63, sand: 2.58 },
  25: { fairway: 2.46, rough: 2.65, sand: 2.59 },
  26: { fairway: 2.47, rough: 2.66, sand: 2.61 },
  27: { fairway: 2.48, rough: 2.67, sand: 2.62 },
  28: { fairway: 2.5, rough: 2.68, sand: 2.63 },
  29: { fairway: 2.51, rough: 2.69, sand: 2.65 },
  30: { fairway: 2.52, rough: 2.7, sand: 2.66 },
  31: { fairway: 2.53, rough: 2.71, sand: 2.68 },
  32: { fairway: 2.54, rough: 2.72, sand: 2.69 },
  33: { fairway: 2.54, rough: 2.72, sand: 2.71 },
  34: { fairway: 2.55, rough: 2.73, sand: 2.72 },
  35: { fairway: 2.56, rough: 2.74, sand: 2.74 },
  36: { fairway: 2.57, rough: 2.75, sand: 2.76 },
  37: { fairway: 2.58, rough: 2.76, sand: 2.77 },
  38: { fairway: 2.58, rough: 2.76, sand: 2.79 },
  39: { fairway: 2.59, rough: 2.77, sand: 2.8 },
  40: { fairway: 2.6, rough: 2.78, sand: 2.82 },
};

export function getExpectedStrokesARG(
  yards: number,
  lie: ScrambleLie
): number {
  const rounded = Math.round(yards);
  const clamped = Math.max(7, Math.min(40, rounded));
  return ARG_EXPECTED_STROKES_TABLE[clamped][lie];
}

export function calculateArgStrokesGained(
  yards: number,
  lie: ScrambleLie,
  leaveFeet: number,
  nextLie: "green" | ScrambleLie = "green",
  nextYards: number = 0
): number {
  const startExpected = getExpectedStrokesARG(yards, lie);
  if (nextLie === "green") {
    if (leaveFeet <= 0) {
      return Number((startExpected - 1).toFixed(3));
    }
    const endExpected = 1 + getExpectedPutts(leaveFeet);
    return Number((startExpected - endExpected).toFixed(3));
  }
  const endExpected = 1 + getExpectedStrokesARG(nextYards, nextLie);
  return Number((startExpected - endExpected).toFixed(3));
}
