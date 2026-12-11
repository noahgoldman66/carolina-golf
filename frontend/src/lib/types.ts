// Hand-written mirrors of backend/models/golf.py — keep in sync.
export type Team = "Men's Team" | "Women's Team";
export type Category = "Putting" | "Full Swing" | "Short Game";
export type ScoringType = "numeric" | "pass_fail" | "time" | "par";
export type Direction = "lower" | "higher";
export type GoalType = "value" | "pb" | "pass";

export const TEAMS: Team[] = ["Men's Team", "Women's Team"];
export const CATEGORIES: Category[] = ["Putting", "Full Swing", "Short Game"];
export const SCORING_TYPES: Record<ScoringType, string> = {
  numeric: "Numeric",
  pass_fail: "Pass / Fail",
  time: "Time (MM:SS)",
  par: "Score vs. Par",
};
export const GOAL_TYPES: Record<GoalType, string> = {
  value: "Target value",
  pb: "Personal Best",
  pass: "Pass",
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
  goal_type: GoalType;
  benchmark: number;
  unit: string;
  instructions: string;
  timer_minutes: number | null;
  tool: string | null;
  decimal: boolean;
  step: number;
  max_value: number | null;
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
  notes: string;
}

export interface Attempt {
  id: string;
  player_id: string;
  drill_id: string;
  score: number;
  passed: boolean | null;
  beat: boolean;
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
  goal_type: GoalType;
  unit: string;
  benchmark: number;
  is_pb: boolean;
  is_record: boolean;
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

export interface DrillContext {
  pb: number | null;
  record: number | null;
}

export interface OkOut {
  ok: boolean;
}

export interface TodayOut {
  date: string;
}

export interface FavoritesOut {
  drill_ids: string[];
}

export interface PlanItem {
  id: string;
  player_id: string;
  drill_id: string;
  date: string;
  completed: boolean;
  coach_assigned: boolean;
}

export interface PlanItemView extends PlanItem {
  drill_name: string;
  category: Category;
}

export interface CreatedOut {
  created: number;
}

export interface Notification {
  id: string;
  player_id: string;
  message: string;
  drill_id: string;
  created_at: string;
  dismissed: boolean;
}
