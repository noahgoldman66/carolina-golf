// Hand-written mirrors of backend/models/golf.py — keep in sync.
export type Team = "Men's Team" | "Women's Team";
export type Category = "Putting" | "Short Game/Wedges" | "Full Swing/Range" | "Pressure/Timed";
export type ScoringType = "proximity" | "timed" | "points" | "streak";
export type Direction = "lower" | "higher";

export const TEAMS: Team[] = ["Men's Team", "Women's Team"];
export const CATEGORIES: Category[] = ["Putting", "Short Game/Wedges", "Full Swing/Range", "Pressure/Timed"];
export const SCORING_TYPES: Record<ScoringType, string> = {
  proximity: "Proximity / Strokes",
  timed: "Timed Challenge",
  points: "Point Total",
  streak: "Pass/Fail Streak",
};

export interface Player {
  id: string;
  name: string;
  team: Team;
  active: boolean;
}

export interface PlayerCoach extends Player {
  pin: string;
}

export interface PlayerCreate {
  name: string;
  team: Team;
  pin: string;
}

export interface PlayerUpdate {
  name?: string;
  team?: Team;
  pin?: string;
}

export interface DrillBase {
  name: string;
  category: Category;
  scoring_type: ScoringType;
  direction: Direction;
  unit: string;
  instructions: string;
  benchmark: number;
  max_points: number | null;
}

export interface Drill extends DrillBase {
  id: string;
  archived: boolean;
}

export type DrillUpdate = Partial<DrillBase> & { archived?: boolean };

export interface AttemptCreate {
  player_id: string;
  pin: string;
  drill_id: string;
  score: number;
  seconds?: number | null;
  penalties?: number | null;
  attempts?: number | null;
  notes: string;
}

export interface Attempt {
  id: string;
  player_id: string;
  drill_id: string;
  score: number;
  seconds: number | null;
  penalties: number | null;
  attempts: number | null;
  passed: boolean | null;
  notes: string;
  created_at: string;
  date: string;
}

export interface AttemptView extends Attempt {
  player_name: string;
  team: Team;
  drill_name: string;
  category: Category;
  scoring_type: ScoringType;
  direction: Direction;
  unit: string;
  benchmark: number;
  beat: boolean;
  is_pb: boolean;
}

export interface StatsOut {
  player: Player;
  total: number;
  pbs: number;
  streak: number;
  attempts: AttemptView[];
}

export interface FeedOut {
  items: AttemptView[];
  has_more: boolean;
}

export interface LeaderRow {
  rank: number;
  player_id: string;
  name: string;
  team: Team;
  value: number;
  count: number;
  date: string;
}

export interface OkOut {
  ok: boolean;
}
