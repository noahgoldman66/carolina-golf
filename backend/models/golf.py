import uuid
from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

Team = Literal["Men's Team", "Women's Team"]
Category = Literal["Putting", "Short Game/Wedges", "Full Swing/Range", "Pressure/Timed"]
ScoringType = Literal["proximity", "timed", "points", "streak"]
Direction = Literal["lower", "higher"]
PinStr = Field(pattern=r"^\d{4}$")


class Player(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    team: Team
    active: bool = True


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
    unit: str
    instructions: str
    benchmark: float
    max_points: Optional[int] = None


class Drill(DrillBase):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    archived: bool = False


class DrillUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[Category] = None
    scoring_type: Optional[ScoringType] = None
    direction: Optional[Direction] = None
    unit: Optional[str] = None
    instructions: Optional[str] = None
    benchmark: Optional[float] = None
    max_points: Optional[int] = None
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
    score: float  # proximity/points/streak value; for timed it is ignored and computed
    seconds: Optional[float] = None
    penalties: Optional[int] = None
    attempts: Optional[int] = None
    notes: str = ""


class Attempt(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    player_id: str
    drill_id: str
    score: float
    seconds: Optional[float] = None
    penalties: Optional[int] = None
    attempts: Optional[int] = None
    passed: Optional[bool] = None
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
    unit: str
    benchmark: float
    beat: bool
    is_pb: bool = False


class StatsOut(BaseModel):
    player: Player
    total: int
    pbs: int
    streak: int
    attempts: list[AttemptView]


class FeedOut(BaseModel):
    items: list[AttemptView]
    has_more: bool


class LeaderRow(BaseModel):
    rank: int
    player_id: str
    name: str
    team: str
    value: float
    count: int
    date: str


class OkOut(BaseModel):
    ok: bool
