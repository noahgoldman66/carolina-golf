import csv
import io
import os
from datetime import datetime, timedelta, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response

from lib.db import db
from models.golf import (
    Attempt, AttemptCreate, AttemptView, CoachPin, Drill, DrillBase, DrillUpdate, FeedOut,
    LeaderRow, OkOut, PinCheck, Player, PlayerCoach, PlayerCreate, PlayerUpdate, StatsOut,
)

router = APIRouter()

TZ = "America/New_York"
PENALTY_SECONDS = 30


def coach_pin() -> str:
    return os.environ.get("COACH_PIN", "9999")


def require_coach(pin: str) -> None:
    if pin != coach_pin():
        raise HTTPException(status_code=403, detail="Invalid coach PIN")


def beats(direction: str, score: float, benchmark: float) -> bool:
    return score <= benchmark if direction == "lower" else score >= benchmark


def better(direction: str, a: float, b: float) -> bool:
    return a < b if direction == "lower" else a > b


def aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


async def lookups():
    players = {p["id"]: p for p in await db.players.find({}, {"_id": 0}).to_list(None)}
    drills = {d["id"]: d for d in await db.drills.find({}, {"_id": 0}).to_list(None)}
    return players, drills


def to_view(a: dict, players: dict, drills: dict) -> Optional[AttemptView]:
    p, d = players.get(a["player_id"]), drills.get(a["drill_id"])
    if not p or not d:
        return None
    a = {**a, "created_at": aware(a["created_at"])}
    return AttemptView(
        **a, player_name=p["name"], team=p["team"], drill_name=d["name"], category=d["category"],
        scoring_type=d["scoring_type"], direction=d["direction"], unit=d["unit"],
        benchmark=d["benchmark"], beat=beats(d["direction"], a["score"], d["benchmark"]),
    )


async def check_player_pin(player_id: str, pin: str, allow_coach: bool = False) -> dict:
    p = await db.players.find_one({"id": player_id, "active": True}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Player not found")
    if p["pin"] != pin and not (allow_coach and pin == coach_pin()):
        raise HTTPException(status_code=401, detail="Incorrect PIN")
    return p


# ---------- public ----------
@router.get("/players", response_model=list[Player])
async def list_players():
    docs = await db.players.find({"active": True}, {"_id": 0, "pin": 0}).sort("name", 1).to_list(None)
    return docs


@router.post("/auth/verify", response_model=Player)
async def verify_pin(body: PinCheck):
    p = await check_player_pin(body.player_id, body.pin)
    return Player(**p)


@router.post("/auth/coach", response_model=OkOut)
async def verify_coach(body: CoachPin):
    require_coach(body.pin)
    return OkOut(ok=True)


@router.get("/drills", response_model=list[Drill])
async def list_drills(include_archived: bool = False):
    q = {} if include_archived else {"archived": False}
    return await db.drills.find(q, {"_id": 0}).to_list(None)


@router.post("/attempts", response_model=AttemptView)
async def log_attempt(body: AttemptCreate):
    p = await check_player_pin(body.player_id, body.pin)
    d = await db.drills.find_one({"id": body.drill_id, "archived": False}, {"_id": 0})
    if not d:
        raise HTTPException(status_code=404, detail="Drill not found")
    score, passed = body.score, None
    if d["scoring_type"] == "timed":
        if body.seconds is None:
            raise HTTPException(status_code=422, detail="seconds required for timed drills")
        score = round(body.seconds + PENALTY_SECONDS * (body.penalties or 0), 1)
    if d["scoring_type"] == "streak":
        passed = body.score >= d["benchmark"]
    prev = await db.attempts.find({"player_id": p["id"], "drill_id": d["id"]}, {"score": 1}).to_list(None)
    now = datetime.now(timezone.utc)
    att = Attempt(
        player_id=p["id"], drill_id=d["id"], score=score, seconds=body.seconds, penalties=body.penalties,
        attempts=body.attempts, passed=passed, notes=body.notes.strip(), created_at=now,
        date=now.astimezone(ZoneInfo(TZ)).strftime("%Y-%m-%d"),
    )
    await db.attempts.insert_one(att.model_dump())
    view = to_view(att.model_dump(), {p["id"]: p}, {d["id"]: d})
    assert view
    scores = [x["score"] for x in prev]
    if scores:
        best = min(scores) if d["direction"] == "lower" else max(scores)
        view.is_pb = better(d["direction"], score, best)
    else:
        view.is_pb = True
    return view


@router.post("/stats", response_model=StatsOut)
async def player_stats(body: PinCheck):
    p = await check_player_pin(body.player_id, body.pin, allow_coach=True)
    players, drills = await lookups()
    docs = await db.attempts.find({"player_id": p["id"]}, {"_id": 0}).sort("created_at", 1).to_list(None)
    views = [v for v in (to_view(a, players, drills) for a in docs) if v]
    best_by_drill: dict[str, AttemptView] = {}
    pbs = 0
    for v in views:
        cur = best_by_drill.get(v.drill_id)
        if cur is None:
            best_by_drill[v.drill_id] = v
        elif better(v.direction, v.score, cur.score):
            best_by_drill[v.drill_id] = v
            pbs += 1
    for v in best_by_drill.values():
        v.is_pb = True
    dates = {v.date for v in views}
    day = datetime.now(ZoneInfo(TZ)).date()
    if day.isoformat() not in dates:
        day -= timedelta(days=1)
    streak = 0
    while day.isoformat() in dates:
        streak += 1
        day -= timedelta(days=1)
    return StatsOut(player=Player(**p), total=len(views), pbs=pbs, streak=streak, attempts=views[::-1])


@router.get("/feed", response_model=FeedOut)
async def feed(offset: int = 0, limit: int = Query(15, le=50)):
    players, drills = await lookups()
    docs = await db.attempts.find({}, {"_id": 0}).sort("created_at", -1).skip(offset).limit(limit + 1).to_list(None)
    items = [v for v in (to_view(a, players, drills) for a in docs[:limit]) if v]
    return FeedOut(items=items, has_more=len(docs) > limit)


@router.get("/leaderboard", response_model=list[LeaderRow])
async def leaderboard(
    mode: str = "drill", team: str = "all", drill_id: Optional[str] = None, category: Optional[str] = None,
):
    players, drills = await lookups()
    active = {pid: p for pid, p in players.items() if p.get("active", True) and (team == "all" or p["team"] == team)}
    q: dict = {"player_id": {"$in": list(active)}}
    if mode == "drill":
        if not drill_id or drill_id not in drills:
            raise HTTPException(status_code=422, detail="drill_id required")
        q["drill_id"] = drill_id
    elif mode == "category":
        q["drill_id"] = {"$in": [d for d, v in drills.items() if v["category"] == category]}
    docs = await db.attempts.find(q, {"_id": 0, "player_id": 1, "drill_id": 1, "score": 1, "date": 1}).to_list(None)

    agg: dict[str, dict] = {}
    if mode == "drill":
        direction = drills[drill_id]["direction"]
        for a in docs:
            cur = agg.get(a["player_id"])
            if cur is None or better(direction, a["score"], cur["value"]):
                agg[a["player_id"]] = {"value": a["score"], "date": a["date"], "count": (cur or {}).get("count", 0)}
            agg[a["player_id"]]["count"] += 1
        reverse = direction == "higher"
    else:
        # Season points: 1 pt per logged drill + 2 bonus pts when the benchmark is beaten.
        for a in docs:
            d = drills.get(a["drill_id"])
            if not d:
                continue
            cur = agg.setdefault(a["player_id"], {"value": 0, "date": a["date"], "count": 0})
            cur["value"] += 1 + (2 if beats(d["direction"], a["score"], d["benchmark"]) else 0)
            cur["count"] += 1
            cur["date"] = max(cur["date"], a["date"])
        reverse = True
    ordered = sorted(agg.items(), key=lambda kv: kv[1]["value"], reverse=reverse)
    return [
        LeaderRow(rank=i + 1, player_id=pid, name=active[pid]["name"], team=active[pid]["team"],
                  value=v["value"], count=v["count"], date=v["date"])
        for i, (pid, v) in enumerate(ordered)
    ]


# ---------- coach ----------
@router.get("/coach/players", response_model=list[PlayerCoach])
async def coach_players(coach_pin: str):
    require_coach(coach_pin)
    return await db.players.find({"active": True}, {"_id": 0}).sort([("team", 1), ("name", 1)]).to_list(None)


@router.post("/coach/players", response_model=PlayerCoach)
async def coach_add_player(body: PlayerCreate, coach_pin: str):
    require_coach(coach_pin)
    p = PlayerCoach(name=body.name.strip(), team=body.team, pin=body.pin)
    await db.players.insert_one(p.model_dump())
    return p


@router.patch("/coach/players/{id}", response_model=PlayerCoach)
async def coach_update_player(id: str, body: PlayerUpdate, coach_pin: str):
    require_coach(coach_pin)
    upd = body.model_dump(exclude_none=True)
    doc = await db.players.find_one_and_update({"id": id}, {"$set": upd}, projection={"_id": 0}, return_document=True)
    if not doc:
        raise HTTPException(status_code=404, detail="Player not found")
    return doc


@router.delete("/coach/players/{id}", response_model=OkOut)
async def coach_remove_player(id: str, coach_pin: str):
    require_coach(coach_pin)
    res = await db.players.update_one({"id": id}, {"$set": {"active": False}})
    if not res.matched_count:
        raise HTTPException(status_code=404, detail="Player not found")
    return OkOut(ok=True)


@router.post("/coach/drills", response_model=Drill)
async def coach_add_drill(body: DrillBase, coach_pin: str):
    require_coach(coach_pin)
    d = Drill(**body.model_dump())
    await db.drills.insert_one(d.model_dump())
    return d


@router.patch("/coach/drills/{id}", response_model=Drill)
async def coach_update_drill(id: str, body: DrillUpdate, coach_pin: str):
    require_coach(coach_pin)
    upd = body.model_dump(exclude_none=True)
    doc = await db.drills.find_one_and_update({"id": id}, {"$set": upd}, projection={"_id": 0}, return_document=True)
    if not doc:
        raise HTTPException(status_code=404, detail="Drill not found")
    return doc


@router.get("/coach/export.csv")
async def coach_export(coach_pin: str):
    require_coach(coach_pin)
    players, drills = await lookups()
    docs = await db.attempts.find({}, {"_id": 0}).sort("created_at", 1).to_list(None)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["Date", "Player Name", "Team", "Drill Name", "Category", "Score", "Unit",
                "Scoring Direction", "Benchmark", "Beat Goal", "Notes"])
    for a in docs:
        v = to_view(a, players, drills)
        if not v:
            continue
        w.writerow([v.date, v.player_name, v.team, v.drill_name, v.category, v.score, v.unit,
                    "Lower is Better" if v.direction == "lower" else "Higher is Better",
                    v.benchmark, "Yes" if v.beat else "No", v.notes])
    return Response(
        content=buf.getvalue(), media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="carolina-golf-practice-data.csv"'},
    )
