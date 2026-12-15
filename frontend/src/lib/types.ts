// Hand-written mirrors of backend/models/golf.py — keep in sync.
export type Team = "Men's Team" | "Women's Team" | "Alumni";
export type Category = "Putting" | "Full Swing" | "Short Game";
export type ScoringType = "numeric" | "pass_fail" | "time" | "par";
export type Direction = "lower" | "higher";
export type GoalType = "value" | "pb" | "pass";

export const TEAMS: Team[] = ["Men's Team", "Women's Team", "Alumni"];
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
  pin_set: boolean;
  photo_url: string | null;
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
  photo_url: string | null;
  is_pb: boolean;
  is_record: boolean;
  new_badges: string[];
}

export interface StatsOut {
  player: Player;
  total: number;
  pbs: number;
  streak: number;
  attempts: AttemptView[];
}

export interface FeedEvent {
  id: string;
  player_id: string;
  player_name: string;
  team: Team;
  photo_url: string | null;
  kind: "badge" | "crown" | "match";
  key: string;
  label: string;
  detail: string | null;
  created_at: string;
}

export interface FeedOut {
  items: AttemptView[];
  events: FeedEvent[];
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
  photo_url: string | null;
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
  kind: "dethrone" | "nudge" | "challenge";
  drill_id: string | null;
  challenge_id: string | null;
  action: "rematch" | "play" | null;
  created_at: string;
  dismissed: boolean;
}

export interface CoachPinChange {
  new_pin: string;
}

export interface PulseRow {
  player_id: string;
  name: string;
  team: Team;
  assigned: number;
  assigned_done: number;
  overdue: number;
  planned: number;
  planned_done: number;
  logged: number;
  days_practiced: number;
  last_practice: string | null;
  status: "on_track" | "behind" | "no_assignments";
  nudged_at: string | null;
}

export interface PulseOut {
  start: string;
  end: string;
  rows: PulseRow[];
}

export interface DeletedAttemptView extends AttemptView {
  deleted_at: string | null;
  deleted_by: "player" | "coach";
}

export interface RecapOut {
  player: Player;
  total: number;
  days_practiced: number;
  longest_streak: number;
  pbs: number;
  goals_beaten: number;
  favorite_drill: string | null;
  favorite_drill_count: number;
  top_category: string | null;
  busiest_day: string | null;
  first_date: string | null;
  number_ones: string[];
  season_rank: number | null;
  season_points: number;
  roster_size: number;
  season: Season | null;
}

export interface NudgeIn {
  start: string;
  player_ids: string[];
}

export interface NudgeOut {
  sent: number;
  skipped: number;
}

export interface SeasonBase {
  name: string;
  start: string;
  end: string;
}

export interface Season extends SeasonBase {
  id: string;
  archived: boolean;
}

export interface SeasonsOut {
  seasons: Season[];
  current_id: string | null;
}

export interface RecapIn {
  player_id: string;
  pin: string;
  season_id: string | null;
}

export interface PinSetup {
  player_id: string;
  pin: string;
  new_pin: string;
}

export interface ChallengeCreate {
  player_id: string;
  pin: string;
  attempt_id: string;
  target_ids: string[];
}

export interface ChallengeOut {
  sent: number;
}

/** An open challenge someone sent me (GET /challenges/incoming/{player_id}). */
export interface IncomingChallenge {
  id: string;
  from_id: string;
  from_name: string;
  from_photo: string | null;
  drill_id: string;
  drill_name: string;
  score: number;
  score_label: string;
  created_at: string;
  expires_at: string;
}

export interface ChallengeRow {
  player_id: string;
  name: string;
  team: Team;
  photo_url: string | null;
  wins: number;
  losses: number;
  pending: number;
}

export type CrownKey = "flatstick_royalty" | "bmw_badge" | "wedge_sniper" | "program_one" | "twenty_one_champ";
export type BadgeKey = "iron_tar_heel" | "coachs_pet" | "cold_blooded" | "giant_slayer";
export type BadgeTier = "bronze" | "silver" | "gold";

export interface CrownHolder {
  key: CrownKey;
  label: string;
  player_id: string | null;
  count: number;
}

export interface PlayerBadge {
  player_id: string;
  badge: BadgeKey;
  tier: BadgeTier | null;
  earned_at: string;
}

export interface SlackerRow {
  player_id: string;
  days: number;
}

export interface BadgeSummary {
  crowns: CrownHolder[];
  earned: PlayerBadge[];
  slackers: SlackerRow[];
}

export interface H2HCreate {
  player_id: string;
  pin: string;
  drill_id: string;
  winners: string[];
  losers: string[];
}

export interface H2HOut {
  match_id: string;
  recorded: number;
  new_badges: string[];
}

export interface H2HRow {
  player_id: string;
  name: string;
  team: Team;
  photo_url: string | null;
  wins: number;
  losses: number;
  matches: number;
}

export interface H2HOpponent {
  player_id: string;
  name: string;
  photo_url: string | null;
  wins: number;
  losses: number;
}

export interface H2HPlayerOut {
  wins: number;
  losses: number;
  opponents: H2HOpponent[];
}
