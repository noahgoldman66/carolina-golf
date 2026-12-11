import re
import csv
import io
import math
import os
from datetime import datetime, timedelta, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response

from lib.dates import today_iso
from lib.db import db
from lib.seasons import date_filter, resolve_season
from models.golf import (
    Attempt, AttemptCreate, AttemptView, CoachPin, Drill, DrillBase, DrillContext, DrillUpdate, FeedOut,
    CoachPinChange, DeletedAttemptView, FeedEvent, LeaderRow, Notification, NudgeIn, PinSetup, NudgeOut, OkOut, PinCheck, PulseOut, PulseRow, Player, PlayerCoach, PlayerCreate, PlayerUpdate, StatsOut, TodayOut,
)

router = APIRouter()

TZ = "America/New_York"


LIVE = {"deleted": {"$ne": True}}  # soft-deleted attempts are hidden everywhere
MAX_FAILS, LOCK_MINUTES = 5, 5


async def current_coach_pin() -> str:
    doc = await db.settings.find_one({"key": "coach_pin"})
    return doc["value"] if doc else os.environ.get("COACH_PIN", "9999")


async def _guard(key: str) -> None:
    doc = await db.pin_failures.find_one({"key": key})
    until = doc.get("locked_until") if doc else None
    if until and aware(until) > datetime.now(timezone.utc):
        mins = max(1, math.ceil((aware(until) - datetime.now(timezone.utc)).total_seconds() / 60))
        raise HTTPException(status_code=429, detail=f"Too many wrong PINs. Locked — try again in {mins} min.")


async def _fail(key: str, status: int) -> None:
    doc = await db.pin_failures.find_one_and_update(
        {"key": key}, {"$inc": {"count": 1}}, upsert=True, return_document=True)
    if doc["count"] >= MAX_FAILS:
        until = datetime.now(timezone.utc) + timedelta(minutes=LOCK_MINUTES)
        await db.pin_failures.update_one({"key": key}, {"$set": {"count": 0, "locked_until": until}})
        raise HTTPException(status_code=429, detail=f"Too many wrong PINs. Locked for {LOCK_MINUTES} min.")
    left = MAX_FAILS - doc["count"]
    raise HTTPException(status_code=status, detail=f"Incorrect PIN — {left} {'try' if left == 1 else 'tries'} left")


async def _ok(key: str) -> None:
    await db.pin_failures.update_one({"key": key, "count": {"$gt": 0}}, {"$set": {"count": 0}})


async def require_coach(pin: str) -> None:
    await _guard("coach")
    if pin != await current_coach_pin():
        await _fail("coach", 403)
    await _ok("coach")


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
        unit=d["unit"], benchmark=d["benchmark"], photo_url=p.get("photo_url"),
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


PIN_SETUP_REQUIRED = "Choose your private PIN first"
CHALLENGE_WINDOW = timedelta(days=7)  # unbeaten after 7 days = challenger wins


async def check_player_pin(player_id: str, pin: str, allow_coach: bool = False, setup_ok: bool = False) -> dict:
    p = await db.players.find_one({"id": player_id, "active": True}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Player not found")
    key = f"player:{player_id}"
    await _guard(key)
    own = p["pin"] == pin
    if not own and not (allow_coach and pin == await current_coach_pin()):
        await _fail(key, 401)
    await _ok(key)
    # A starting / coach-reset PIN only unlocks the "choose your private PIN" step.
    if own and not p.get("pin_set") and not setup_ok:
        raise HTTPException(status_code=428, detail=PIN_SETUP_REQUIRED)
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
    return Player(**await check_player_pin(body.player_id, body.pin, setup_ok=True))


DEFAULT_PINS = {str(n) for n in range(1001, 1041)}


@router.post("/auth/set-pin", response_model=Player)
async def set_private_pin(body: PinSetup):
    p = await check_player_pin(body.player_id, body.pin, setup_ok=True)
    if body.new_pin == p["pin"]:
        raise HTTPException(status_code=422, detail="Pick a new PIN — not the one you have now")
    if body.new_pin in DEFAULT_PINS:
        raise HTTPException(status_code=422, detail="That's one of the starting team PINs — pick something only you know")
    if body.new_pin == await current_coach_pin():
        raise HTTPException(status_code=422, detail="That PIN is reserved — pick a different one")
    if await db.players.find_one({"pin": body.new_pin, "active": True, "id": {"$ne": p["id"]}}):
        raise HTTPException(status_code=422, detail="That PIN is taken — pick a different one")
    doc = await db.players.find_one_and_update({"id": p["id"]}, {"$set": {"pin": body.new_pin, "pin_set": True}},
                                               projection={"_id": 0, "pin": 0}, return_document=True)
    return Player(**doc)


@router.post("/auth/coach", response_model=OkOut)
async def verify_coach(body: CoachPin):
    await require_coach(body.pin)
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
    docs = await db.attempts.find({**LIVE, "drill_id": id}, {"_id": 0}).sort("created_at", 1).to_list(None)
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
    history = await db.attempts.find({**LIVE, "drill_id": d["id"]}, {"_id": 0}).sort("created_at", 1).to_list(None)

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

    from routers.badges import compute_crowns, evaluate_after_attempt  # local import: badges imports this module
    crowns_before = await compute_crowns()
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

    # Challenges this player just beat → tell whoever sent them.
    async for ch in db.challenges.find({"to_id": p["id"], "drill_id": d["id"], "status": "open",
                                        "created_at": {"$gte": now - CHALLENGE_WINDOW}}, {"_id": 0}):
        # Must strictly beat the challenge score; on pass/fail a pass only beats a fail (a tie is not a win).
        won = better("higher" if pass_mode else d["direction"], score, ch["score"])
        if not won:
            continue
        await db.challenges.update_one({"id": ch["id"]}, {"$set": {"status": "beaten", "beaten_at": now,
                                                                   "beaten_score": score, "beaten_attempt_id": att.id}})
        await db.notifications.insert_one(Notification(
            player_id=ch["from_id"], kind="challenge", drill_id=d["id"], created_at=now,
            challenge_id=ch["id"], action="rematch",
            message=f"{p['name']} beat your challenge on {d['name']} with {fmt_score(score, d)} (you set {fmt_score(ch['score'], d)}). Run it back?",
        ).model_dump())

    view = to_view(att.model_dump(), {p["id"]: p}, {d["id"]: d})
    assert view
    view.is_pb, view.is_record = is_pb, is_record
    view.new_badges = await evaluate_after_attempt(p["id"], att.date, beat, bool(dethroned), crowns_before)
    return view


@router.post("/stats", response_model=StatsOut)
async def player_stats(body: PinCheck):
    p = await check_player_pin(body.player_id, body.pin, allow_coach=True)
    players, drills = await lookups()
    docs = await db.attempts.find({**LIVE, "player_id": p["id"]}, {"_id": 0}).sort("created_at", 1).to_list(None)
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
    # Fetch the attempt just before this page too, so celebration posts can be bucketed into the same time window.
    start = max(offset - 1, 0)
    docs = await db.attempts.find(LIVE, {"_id": 0}).sort("created_at", -1).skip(start).limit(limit + 1 + (offset > 0)).to_list(None)
    prev, page = (docs[0], docs[1:]) if offset > 0 and docs else (None, docs)
    has_more = len(page) > limit
    page = page[:limit]
    items = [v for v in (to_view(a, players, drills) for a in page) if v]
    window: dict = {}
    if prev:
        window["$lt"] = prev["created_at"]
    if has_more and page:
        window["$gte"] = page[-1]["created_at"]
    events = []
    if page or not offset:
        q = {"created_at": window} if window else {}
        for e in await db.feed_events.find(q, {"_id": 0}).sort("created_at", -1).limit(50).to_list(None):
            pl = players.get(e["player_id"])
            if pl and pl.get("active", True):
                events.append(FeedEvent(**e, player_name=pl["name"], team=pl["team"], photo_url=pl.get("photo_url")))
    return FeedOut(items=items, events=events, has_more=has_more)


@router.get("/leaderboard", response_model=list[LeaderRow])
async def leaderboard(mode: str = "drill", team: str = "all", drill_id: Optional[str] = None,
                      category: Optional[str] = None, season: Optional[str] = None,
                      start: Optional[str] = None, end: Optional[str] = None):
    players, drills = await lookups()
    active = {pid: p for pid, p in players.items() if p.get("active", True) and (team == "all" or p["team"] == team)}
    if start or end:  # custom date range (inclusive) overrides the season
        for v in (start, end):
            if v and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
                raise HTTPException(status_code=422, detail="Dates must be YYYY-MM-DD")
        rng = {k: v for k, v in (("$gte", start), ("$lte", end)) if v}
        dates = {"date": rng}
    else:
        dates = date_filter(await resolve_season(season, today_iso(TZ)))
    q: dict = {**LIVE, **dates, "player_id": {"$in": list(active)}}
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
        # Season points: 1 pt per logged drill.
        agg = {}
        for a in docs:
            if a["drill_id"] not in drills:
                continue
            cur = agg.setdefault(a["player_id"], {"value": 0, "date": a["date"], "count": 0})
            cur["value"] += 1
            cur["count"] += 1
            cur["date"] = max(cur["date"], a["date"])
        order = sorted(agg.items(), key=lambda kv: (-kv[1]["value"], kv[1]["date"]))
    return [LeaderRow(rank=i + 1, player_id=pid, name=active[pid]["name"], team=active[pid]["team"],
                      value=v["value"], count=v["count"], date=v["date"], photo_url=active[pid].get("photo_url")) for i, (pid, v) in enumerate(order)]


# ---------- coach ----------
@router.get("/coach/players", response_model=list[PlayerCoach])
async def coach_players(coach_pin: str):
    await require_coach(coach_pin)
    docs = await db.players.find({"active": True}, {"_id": 0}).sort([("team", 1), ("name", 1)]).to_list(None)
    return [{**d, "pin": "" if d.get("pin_set") else d["pin"]} for d in docs]  # private PINs stay private


@router.post("/coach/players", response_model=PlayerCoach)
async def coach_add_player(body: PlayerCreate, coach_pin: str):
    await require_coach(coach_pin)
    if body.pin == await current_coach_pin():
        raise HTTPException(status_code=422, detail="That PIN is reserved — choose a different player PIN")
    p = PlayerCoach(name=body.name.strip(), team=body.team, pin=body.pin)
    await db.players.insert_one(p.model_dump())
    return p


@router.patch("/coach/players/{id}", response_model=PlayerCoach)
async def coach_update_player(id: str, body: PlayerUpdate, coach_pin: str):
    await require_coach(coach_pin)
    if body.pin and body.pin == await current_coach_pin():
        raise HTTPException(status_code=422, detail="That PIN is reserved — choose a different player PIN")
    upd = body.model_dump(exclude_none=True)
    if "pin" in upd:
        upd["pin_set"] = False  # coach reset = temporary PIN; the player picks a new private one at next sign-in
    doc = await db.players.find_one_and_update({"id": id}, {"$set": upd}, projection={"_id": 0}, return_document=True)
    if not doc:
        raise HTTPException(status_code=404, detail="Player not found")
    return {**doc, "pin": "" if doc.get("pin_set") else doc["pin"]}


@router.delete("/coach/players/{id}", response_model=OkOut)
async def coach_remove_player(id: str, coach_pin: str):
    await require_coach(coach_pin)
    res = await db.players.update_one({"id": id}, {"$set": {"active": False}})
    if not res.matched_count:
        raise HTTPException(status_code=404, detail="Player not found")
    return OkOut(ok=True)


@router.post("/coach/drills", response_model=Drill)
async def coach_add_drill(body: DrillBase, coach_pin: str):
    await require_coach(coach_pin)
    d = Drill(**body.model_dump())
    await db.drills.insert_one({**d.model_dump(), "order": await db.drills.count_documents({}) + 1})
    return d


@router.patch("/coach/drills/{id}", response_model=Drill)
async def coach_update_drill(id: str, body: DrillUpdate, coach_pin: str):
    await require_coach(coach_pin)
    upd = body.model_dump(exclude_unset=True)
    doc = await db.drills.find_one_and_update({"id": id}, {"$set": upd}, projection={"_id": 0}, return_document=True)
    if not doc:
        raise HTTPException(status_code=404, detail="Drill not found")
    return doc


@router.get("/coach/export.csv")
async def coach_export(coach_pin: str):
    await require_coach(coach_pin)
    players, drills = await lookups()
    docs = await db.attempts.find(LIVE, {"_id": 0}).sort("created_at", 1).to_list(None)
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


@router.post("/attempts/{id}/delete", response_model=OkOut)
async def delete_attempt(id: str, body: PinCheck):
    """Remove a mistyped score. Allowed with the score owner's PIN or the Coach PIN (soft delete)."""
    a = await db.attempts.find_one({**LIVE, "id": id, "player_id": body.player_id})
    if not a:
        raise HTTPException(status_code=404, detail="Score not found")
    p = await check_player_pin(body.player_id, body.pin, allow_coach=True)
    by = "player" if body.pin == p["pin"] else "coach"
    await db.attempts.update_one({"id": id}, {"$set": {"deleted": True, "deleted_at": datetime.now(timezone.utc),
                                                       "deleted_by": by}})
    return OkOut(ok=True)


@router.get("/coach/deleted-scores", response_model=list[DeletedAttemptView])
async def coach_deleted_scores(coach_pin: str):
    await require_coach(coach_pin)
    players, drills = await lookups()
    docs = await db.attempts.find({"deleted": True}, {"_id": 0}).sort("deleted_at", -1).limit(200).to_list(None)
    out = []
    for a in docs:
        v = to_view(a, players, drills)
        if v:
            out.append(DeletedAttemptView(**v.model_dump(), deleted_at=aware(a["deleted_at"]) if a.get("deleted_at") else None,
                                          deleted_by=a.get("deleted_by", "player")))
    return out


@router.post("/coach/attempts/{id}/restore", response_model=OkOut)
async def coach_restore_attempt(id: str, coach_pin: str):
    await require_coach(coach_pin)
    res = await db.attempts.update_one({"id": id, "deleted": True}, {"$set": {"deleted": False}})
    if not res.matched_count:
        raise HTTPException(status_code=404, detail="Removed score not found")
    return OkOut(ok=True)


@router.post("/coach/pin", response_model=OkOut)
async def change_coach_pin(body: CoachPinChange, coach_pin: str):
    await require_coach(coach_pin)
    if await db.players.find_one({"pin": body.new_pin, "active": True}):
        raise HTTPException(status_code=422, detail="That PIN belongs to a player — choose a different Coach PIN")
    await db.settings.update_one({"key": "coach_pin"}, {"$set": {"value": body.new_pin}}, upsert=True)
    return OkOut(ok=True)


@router.get("/coach/pulse", response_model=PulseOut)
async def coach_pulse(coach_pin: str, start: str):
    await require_coach(coach_pin)
    try:
        s0 = datetime.fromisoformat(start).date()
    except ValueError:
        raise HTTPException(status_code=422, detail="start must be YYYY-MM-DD")
    end = (s0 + timedelta(days=6)).isoformat()
    today_s = today_iso(TZ)
    players = await db.players.find({"active": True}, {"_id": 0, "pin": 0}).to_list(None)
    plans = await db.plans.find({"date": {"$gte": s0.isoformat(), "$lte": end}}, {"_id": 0}).to_list(None)
    atts = await db.attempts.find({**LIVE, "date": {"$gte": s0.isoformat(), "$lte": end}},
                                  {"_id": 0, "player_id": 1, "date": 1}).to_list(None)
    last = {d["_id"]: d["last"] async for d in db.attempts.aggregate(
        [{"$match": LIVE}, {"$group": {"_id": "$player_id", "last": {"$max": "$date"}}}])}
    nudged = {d["_id"]: aware(d["at"]) async for d in db.notifications.aggregate([
        {"$match": {"kind": "nudge", "week": s0.isoformat()}},
        {"$group": {"_id": "$player_id", "at": {"$max": "$created_at"}}}])}
    rows = []
    for p in players:
        mine = [x for x in plans if x["player_id"] == p["id"]]
        coach = [x for x in mine if x.get("coach_assigned")]
        overdue = sum(1 for x in coach if not x["completed"] and x["date"] < today_s)
        my_atts = [a for a in atts if a["player_id"] == p["id"]]
        status = "no_assignments" if not coach else ("behind" if overdue else "on_track")
        rows.append(PulseRow(
            player_id=p["id"], name=p["name"], team=p["team"], assigned=len(coach),
            assigned_done=sum(1 for x in coach if x["completed"]), overdue=overdue, planned=len(mine),
            planned_done=sum(1 for x in mine if x["completed"]), logged=len(my_atts),
            days_practiced=len({a["date"] for a in my_atts}), last_practice=last.get(p["id"]), status=status,
            nudged_at=nudged.get(p["id"]),
        ))
    order = {"behind": 0, "on_track": 1, "no_assignments": 2}
    rows.sort(key=lambda r: (order[r.status], r.logged, r.name))
    return PulseOut(start=s0.isoformat(), end=end, rows=rows)


NUDGE_COOLDOWN = timedelta(hours=1)


@router.post("/coach/nudge", response_model=NudgeOut)
async def coach_nudge(body: NudgeIn, coach_pin: str):
    """Send an in-app reminder to players with overdue coach-assigned drills in the given week."""
    await require_coach(coach_pin)
    try:
        s0 = datetime.fromisoformat(body.start).date()
    except ValueError:
        raise HTTPException(status_code=422, detail="start must be YYYY-MM-DD")
    week, end, today_s = s0.isoformat(), (s0 + timedelta(days=6)).isoformat(), today_iso(TZ)
    players, drills = await lookups()
    q: dict = {"coach_assigned": True, "completed": False, "date": {"$gte": week, "$lte": end, "$lt": today_s}}
    if body.player_ids:
        q["player_id"] = {"$in": body.player_ids}
    overdue: dict[str, list[str]] = {}
    for x in await db.plans.find(q, {"_id": 0}).to_list(None):
        pl = players.get(x["player_id"])
        if pl and pl.get("active", True) and x["drill_id"] in drills:
            overdue.setdefault(x["player_id"], []).append(drills[x["drill_id"]]["name"])
    now = datetime.now(timezone.utc)
    sent = skipped = 0
    for pid, names in overdue.items():
        if await db.notifications.find_one({"player_id": pid, "kind": "nudge", "week": week,
                                            "created_at": {"$gte": now - NUDGE_COOLDOWN}}):
            skipped += 1
            continue
        uniq = list(dict.fromkeys(names))
        listed = ", ".join(uniq[:3]) + (f" +{len(uniq) - 3} more" if len(uniq) > 3 else "")
        n = len(names)
        msg = f"Coach reminder: you have {n} assigned drill{'s' if n != 1 else ''} overdue this week ({listed}). Get after it!"
        await db.notifications.insert_one({**Notification(player_id=pid, kind="nudge", message=msg, created_at=now).model_dump(),
                                           "week": week})
        sent += 1
    return NudgeOut(sent=sent, skipped=skipped)
