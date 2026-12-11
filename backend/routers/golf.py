import csv
import io
import os
from datetime import datetime, timedelta, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response

from lib.dates import today_iso
from lib.db import db
from models.golf import (
    Attempt, AttemptCreate, AttemptView, CoachPin, Drill, DrillBase, DrillContext, DrillUpdate, FeedOut,
    LeaderRow, Notification, OkOut, PinCheck, Player, PlayerCoach, PlayerCreate, PlayerUpdate, StatsOut, TodayOut,
)

router = APIRouter()

TZ = "America/New_York"


def coach_pin() -> str:
    return os.environ.get("COACH_PIN", "9999")


def require_coach(pin: str) -> None:
    if pin != coach_pin():
        raise HTTPException(status_code=403, detail="Invalid coach PIN")


def better(direction: str, a: float, b: float) -> bool:
    return a < b if direction == "lower" else a > b


def aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def fmt_score(score: float, d: dict) -> str:
    t = d["scoring_type"]
    if t == "pass_fail":
        return "a PASS" if score >= 1 else "a FAIL"
    if t == "time":
        return f"{int(score // 60)}:{int(round(score % 60)):02d}"
    if t == "par":
        return "Even" if score == 0 else (f"+{score:g}" if score > 0 else f"{score:g}")
    return f"{score:g} {d['unit']}".strip()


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
        scoring_type=d["scoring_type"], direction=d["direction"], goal_type=d.get("goal_type", "value"),
        unit=d["unit"], benchmark=d["benchmark"],
    )


def aggregate(docs: list[dict], d: dict) -> dict[str, dict]:
    """Per-player leaderboard value for one drill. docs must be chronological.
    Pass/Fail drills rank by number of passes; others by best score in the drill's direction."""
    agg: dict[str, dict] = {}
    pass_mode = d["scoring_type"] == "pass_fail"
    for a in docs:
        pid = a["player_id"]
        cur = agg.get(pid)
        if pass_mode:
            cur = agg.setdefault(pid, {"value": 0, "date": a["date"], "count": 0})
            cur["count"] += 1
            if a.get("passed"):
                cur["value"] += 1
                cur["date"] = a["date"]
        elif cur is None:
            agg[pid] = {"value": a["score"], "date": a["date"], "count": 1}
        else:
            cur["count"] += 1
            if better(d["direction"], a["score"], cur["value"]):
                cur["value"], cur["date"] = a["score"], a["date"]
    return agg


def ranked(agg: dict[str, dict], direction: str, pass_mode: bool, allowed: set[str]):
    items = [(pid, v) for pid, v in agg.items() if pid in allowed and (not pass_mode or v["value"] > 0)]
    sign = 1 if direction == "lower" and not pass_mode else -1
    return sorted(items, key=lambda kv: (sign * kv[1]["value"], kv[1]["date"]))


async def check_player_pin(player_id: str, pin: str, allow_coach: bool = False) -> dict:
    p = await db.players.find_one({"id": player_id, "active": True}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Player not found")
    if p["pin"] != pin and not (allow_coach and pin == coach_pin()):
        raise HTTPException(status_code=401, detail="Incorrect PIN")
    return p


# ---------- public ----------
@router.get("/today", response_model=TodayOut)
async def today():
    return TodayOut(date=today_iso(TZ))


@router.get("/players", response_model=list[Player])
async def list_players():
    return await db.players.find({"active": True}, {"_id": 0, "pin": 0}).sort("name", 1).to_list(None)


@router.post("/auth/verify", response_model=Player)
async def verify_pin(body: PinCheck):
    return Player(**await check_player_pin(body.player_id, body.pin))


@router.post("/auth/coach", response_model=OkOut)
async def verify_coach(body: CoachPin):
    require_coach(body.pin)
    return OkOut(ok=True)


@router.get("/drills", response_model=list[Drill])
async def list_drills(include_archived: bool = False):
    q = {} if include_archived else {"archived": False}
    return await db.drills.find(q, {"_id": 0}).sort("order", 1).to_list(None)


@router.get("/drills/{id}/context", response_model=DrillContext)
async def drill_context(id: str, player_id: str):
    d = await db.drills.find_one({"id": id}, {"_id": 0})
    if not d:
        raise HTTPException(status_code=404, detail="Drill not found")
    players, _ = await lookups()
    docs = await db.attempts.find({"drill_id": id}, {"_id": 0}).sort("created_at", 1).to_list(None)
    agg = aggregate(docs, d)
    active = {pid for pid, p in players.items() if p.get("active", True)}
    top = ranked(agg, d["direction"], d["scoring_type"] == "pass_fail", active)
    return DrillContext(pb=agg.get(player_id, {}).get("value"), record=top[0][1]["value"] if top else None)


@router.post("/attempts", response_model=AttemptView)
async def log_attempt(body: AttemptCreate):
    p = await check_player_pin(body.player_id, body.pin)
    d = await db.drills.find_one({"id": body.drill_id, "archived": False}, {"_id": 0})
    if not d:
        raise HTTPException(status_code=404, detail="Drill not found")
    players, _ = await lookups()
    history = await db.attempts.find({"drill_id": d["id"]}, {"_id": 0}).sort("created_at", 1).to_list(None)

    pass_mode = d["scoring_type"] == "pass_fail"
    score = (1.0 if body.score >= 1 else 0.0) if pass_mode else body.score
    passed = score >= 1 if pass_mode else None
    mine = [a for a in history if a["player_id"] == p["id"]]
    if pass_mode:
        is_pb = bool(passed) and not any(a.get("passed") for a in mine)
    else:
        prev = [a["score"] for a in mine]
        best = (min(prev) if d["direction"] == "lower" else max(prev)) if prev else None
        is_pb = best is not None and better(d["direction"], score, best)
    goal = d.get("goal_type", "value")
    if goal == "pass" or pass_mode:
        beat = bool(passed) if pass_mode else score >= d["benchmark"]
    elif goal == "pb":
        beat = is_pb
    else:
        beat = score <= d["benchmark"] if d["direction"] == "lower" else score >= d["benchmark"]

    now = datetime.now(timezone.utc)
    att = Attempt(player_id=p["id"], drill_id=d["id"], score=score, passed=passed, beat=beat,
                  notes=body.notes.strip(), created_at=now, date=now.astimezone(ZoneInfo(TZ)).strftime("%Y-%m-%d"))
    await db.attempts.insert_one(att.model_dump())

    # Leaderboard records + dethrone alerts (overall and the submitter's team).
    before, after = aggregate(history, d), aggregate(history + [att.model_dump()], d)
    active = {pid for pid, pl in players.items() if pl.get("active", True)}
    team = {pid for pid in active if players[pid]["team"] == p["team"]}
    is_record, dethroned = False, {}
    for label, allowed in (("Overall", active), (p["team"], team)):
        b, a = ranked(before, d["direction"], pass_mode, allowed), ranked(after, d["direction"], pass_mode, allowed)
        if a and a[0][0] == p["id"]:
            if not b or b[0][0] != p["id"] or better("higher" if pass_mode else d["direction"], a[0][1]["value"], b[0][1]["value"]):
                is_record = True
            if b and b[0][0] != p["id"]:
                dethroned.setdefault(b[0][0], []).append(label)
    for victim, scopes in dethroned.items():
        await db.notifications.insert_one(Notification(
            player_id=victim, drill_id=d["id"], created_at=now,
            message=f"Alert: {p['name']} just took your #1 spot on {d['name']} ({' & '.join(scopes)}) with {fmt_score(score, d)}!",
        ).model_dump())

    # Auto-complete today's plan items for this drill.
    await db.plans.update_many({"player_id": p["id"], "drill_id": d["id"], "date": att.date, "completed": False},
                               {"$set": {"completed": True}})

    view = to_view(att.model_dump(), {p["id"]: p}, {d["id"]: d})
    assert view
    view.is_pb, view.is_record = is_pb, is_record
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
        if v.scoring_type == "pass_fail":
            if v.passed and v.drill_id not in best_by_drill:
                best_by_drill[v.drill_id] = v
                pbs += 1
            continue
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
async def leaderboard(mode: str = "drill", team: str = "all", drill_id: Optional[str] = None,
                      category: Optional[str] = None):
    players, drills = await lookups()
    active = {pid: p for pid, p in players.items() if p.get("active", True) and (team == "all" or p["team"] == team)}
    q: dict = {"player_id": {"$in": list(active)}}
    if mode == "drill":
        if not drill_id or drill_id not in drills:
            raise HTTPException(status_code=422, detail="drill_id required")
        q["drill_id"] = drill_id
    elif mode == "category" and category and category != "All":
        q["drill_id"] = {"$in": [k for k, v in drills.items() if v["category"] == category]}
    docs = await db.attempts.find(q, {"_id": 0}).sort("created_at", 1).to_list(None)

    if mode == "drill":
        d = drills[drill_id]
        agg = aggregate(docs, d)
        order = ranked(agg, d["direction"], d["scoring_type"] == "pass_fail", set(active))
    else:
        # Season points: 1 pt per logged drill + 2 bonus pts when the goal is beaten.
        agg = {}
        for a in docs:
            if a["drill_id"] not in drills:
                continue
            cur = agg.setdefault(a["player_id"], {"value": 0, "date": a["date"], "count": 0})
            cur["value"] += 1 + (2 if a.get("beat") else 0)
            cur["count"] += 1
            cur["date"] = max(cur["date"], a["date"])
        order = sorted(agg.items(), key=lambda kv: (-kv[1]["value"], kv[1]["date"]))
    return [LeaderRow(rank=i + 1, player_id=pid, name=active[pid]["name"], team=active[pid]["team"],
                      value=v["value"], count=v["count"], date=v["date"]) for i, (pid, v) in enumerate(order)]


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
    doc = await db.players.find_one_and_update({"id": id}, {"$set": body.model_dump(exclude_none=True)},
                                               projection={"_id": 0}, return_document=True)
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
    await db.drills.insert_one({**d.model_dump(), "order": await db.drills.count_documents({}) + 1})
    return d


@router.patch("/coach/drills/{id}", response_model=Drill)
async def coach_update_drill(id: str, body: DrillUpdate, coach_pin: str):
    require_coach(coach_pin)
    upd = body.model_dump(exclude_unset=True)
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
    w.writerow(["Date", "Player Name", "Team", "Drill Name", "Category", "Score", "Unit", "Scoring Direction",
                "Benchmark", "Beat Goal", "Notes"])
    for a in docs:
        v = to_view(a, players, drills)
        if not v:
            continue
        d = drills[v.drill_id]
        bench = {"pb": "Personal Best", "pass": "Pass"}.get(v.goal_type) or fmt_score(v.benchmark, d)
        w.writerow([v.date, v.player_name, v.team, v.drill_name, v.category, fmt_score(v.score, d).removeprefix("a "),
                    v.unit, "Lower is Better" if v.direction == "lower" else "Higher is Better", bench,
                    "Yes" if v.beat else "No", v.notes])
    return Response(content=buf.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": 'attachment; filename="carolina-golf-practice-data.csv"'})
