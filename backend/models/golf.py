import uuid
from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

Team = Literal["Men's Team", "Women's Team", "Alumni"]
Category = Literal["Putting", "Full Swing", "Short Game"]
ScoringType = Literal["numeric", "pass_fail", "time", "par"]
Direction = Literal["lower", "higher"]
GoalType = Literal["value", "pb", "pass"]
PinStr = Field(pattern=r"^\d{4}$")


class Player(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    team: Team
    active: bool = True
    pin_set: bool = False  # False until the player picks their own private PIN
    photo_url: Optional[str] = None


class PlayerCoach(Player):
    pin: str


class PlayerCreate(BaseModel):
    name: str = Field(min_length=2)
    team: Team
    pin: str = PinStr


class PlayerUpdate(BaseModel):
    name: Optional[str] = None
    team: Optional[Team] = None
    pin: Optional[str] = Field(default=None, pattern=r"^\d{4}$")


class DrillBase(BaseModel):
    name: str = Field(min_length=2)
    category: Category
    scoring_type: ScoringType
    direction: Direction
    goal_type: GoalType = "value"
    benchmark: float = 0
    unit: str = ""
    instructions: str = ""
    timer_minutes: Optional[int] = None
    tool: Optional[str] = None  # "line_test" | "thirty_for_ninety" | "record_time"
    decimal: bool = False  # numeric drills: allow decimals + negatives (e.g. Strokes Gained)
    step: float = 1
    max_value: Optional[float] = None


class Drill(DrillBase):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    archived: bool = False


class DrillUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[Category] = None
    scoring_type: Optional[ScoringType] = None
    direction: Optional[Direction] = None
    goal_type: Optional[GoalType] = None
    benchmark: Optional[float] = None
    unit: Optional[str] = None
    instructions: Optional[str] = None
    timer_minutes: Optional[int] = None
    decimal: Optional[bool] = None
    step: Optional[float] = None
    max_value: Optional[float] = None
    archived: Optional[bool] = None


class PinCheck(BaseModel):
    player_id: str
    pin: str


class CoachPin(BaseModel):
    pin: str


class AttemptCreate(BaseModel):
    player_id: str
    pin: str
    drill_id: str
    score: float  # pass_fail: 1 = pass, 0 = fail; time: seconds; par: signed strokes
    notes: str = ""


class Attempt(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    player_id: str
    drill_id: str
    score: float
    passed: Optional[bool] = None
    beat: bool = False
    notes: str = ""
    created_at: datetime
    date: str


class AttemptView(Attempt):
    player_name: str
    team: str
    drill_name: str
    category: str
    scoring_type: str
    direction: str
    goal_type: str
    unit: str
    benchmark: float
    photo_url: Optional[str] = None
    is_pb: bool = False
    is_record: bool = False
    new_badges: list[str] = []  # badges unlocked / crowns captured by this score (only on POST /attempts)


class StatsOut(BaseModel):
    player: Player
    total: int
    pbs: int
    streak: int
    attempts: list[AttemptView]


class FeedEvent(BaseModel):
    """Badge unlock / crown capture celebration post."""
    id: str
    player_id: str
    player_name: str
    team: Team
    photo_url: Optional[str] = None
    kind: Literal["badge", "crown"]
    key: str  # achievement key, e.g. "flatstick_royalty" / "giant_slayer"
    label: str
    detail: Optional[str] = None
    created_at: datetime


class FeedOut(BaseModel):
    items: list[AttemptView]
    events: list[FeedEvent] = []  # celebration posts falling within this page's time window
    has_more: bool


class LeaderRow(BaseModel):
    rank: int
    player_id: str
    name: str
    team: str
    value: float
    count: int
    date: str
    photo_url: Optional[str] = None


class DrillContext(BaseModel):
    pb: Optional[float] = None
    record: Optional[float] = None


class OkOut(BaseModel):
    ok: bool


class TodayOut(BaseModel):
    date: str


class FavoritesOut(BaseModel):
    drill_ids: list[str]


class FavoriteToggle(PinCheck):
    drill_id: str


class PlanCreate(PinCheck):
    drill_id: str
    date: str


class PlanUpdate(PinCheck):
    completed: Optional[bool] = None
    date: Optional[str] = None


class CoachPlanCreate(BaseModel):
    target: str  # player id or a team name
    drill_id: str
    date: str


class PlanItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    player_id: str
    drill_id: str
    date: str
    completed: bool = False
    coach_assigned: bool = False


class PlanItemView(PlanItem):
    drill_name: str
    category: str


class CreatedOut(BaseModel):
    created: int


class Notification(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    player_id: str
    message: str
    kind: Literal["dethrone", "nudge", "challenge"] = "dethrone"
    drill_id: Optional[str] = None
    challenge_id: Optional[str] = None
    action: Optional[Literal["rematch"]] = None  # "beat your challenge" alerts offer a one-tap rematch
    created_at: datetime
    dismissed: bool = False


class CoachPinChange(BaseModel):
    new_pin: str = PinStr


class PulseRow(BaseModel):
    player_id: str
    name: str
    team: str
    assigned: int
    assigned_done: int
    overdue: int
    planned: int
    planned_done: int
    logged: int
    days_practiced: int
    last_practice: Optional[str] = None
    status: Literal["on_track", "behind", "no_assignments"]
    nudged_at: Optional[datetime] = None


class PulseOut(BaseModel):
    start: str
    end: str
    rows: list[PulseRow]


class DeletedAttemptView(AttemptView):
    deleted_at: Optional[datetime] = None
    deleted_by: str = "player"  # "player" | "coach"


class RecapOut(BaseModel):
    player: Player
    total: int
    days_practiced: int
    longest_streak: int
    pbs: int
    goals_beaten: int
    favorite_drill: Optional[str] = None
    favorite_drill_count: int = 0
    top_category: Optional[str] = None
    busiest_day: Optional[str] = None
    first_date: Optional[str] = None
    number_ones: list[str]
    season_rank: Optional[int] = None
    season_points: int = 0
    roster_size: int
    season: Optional["Season"] = None


class NudgeIn(BaseModel):
    start: str
    player_ids: list[str] = []  # empty = every player falling behind this week


class NudgeOut(BaseModel):
    sent: int
    skipped: int


DateStr = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")


class SeasonBase(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    start: str = DateStr
    end: str = DateStr


class Season(SeasonBase):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    archived: bool = False


class SeasonsOut(BaseModel):
    seasons: list[Season]
    current_id: Optional[str] = None


class RecapIn(PinCheck):
    season_id: Optional[str] = None  # None/"current" = current season, "all" = all time


RecapOut.model_rebuild()


class PinSetup(PinCheck):
    new_pin: str = PinStr


class ChallengeCreate(PinCheck):
    attempt_id: str
    target_ids: list[str] = Field(min_length=1, max_length=15)


class ChallengeOut(BaseModel):
    sent: int


class ChallengeRow(BaseModel):
    player_id: str
    name: str
    team: Team
    photo_url: Optional[str] = None
    wins: int
    losses: int
    pending: int


class CrownHolder(BaseModel):
    key: Literal["flatstick_royalty", "bmw_badge", "wedge_sniper", "program_one"]
    label: str
    player_id: Optional[str] = None
    count: int = 0  # #1 spots held (season points for Program #1)


class PlayerBadge(BaseModel):
    player_id: str
    badge: Literal["iron_tar_heel", "coachs_pet", "cold_blooded", "giant_slayer"]
    tier: Optional[Literal["bronze", "silver", "gold"]] = None
    earned_at: datetime


class SlackerRow(BaseModel):
    player_id: str
    days: int  # days since their last logged drill


class BadgeSummary(BaseModel):
    crowns: list[CrownHolder]
    earned: list[PlayerBadge]
    slackers: list[SlackerRow] = []  # temporary negative badge: no drill in more than 14 days


# ---------- Men's Power Rankings rounds ----------
class PowerRound(BaseModel):
    id: str
    name: str
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    type: Literal["Qualifying", "Tournament"]
    scores: dict[str, float]


class PowerRoundsIn(BaseModel):
    rounds: list[PowerRound]


class PowerRoundsOut(BaseModel):
    rounds: list[PowerRound]
