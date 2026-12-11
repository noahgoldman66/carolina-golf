"""Badges & Transferable Crowns.

Crowns are live: recomputed from the current season's #1 leaderboard spots / season points.
Permanent badges are stored in `player_badges` the moment a player earns them.
"""
from collections import Counter, defaultdict
from datetime import date as Date, datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter

from lib.dates import today_iso
from lib.db import db
from lib.seasons import date_filter, resolve_season
from models.golf import BadgeSummary, CrownHolder, PlayerBadge
from routers.golf import LIVE, TZ, aggregate, lookups, ranked

router = APIRouter()

CROWNS = {
    "flatstick_royalty": "Flatstick Royalty",
    "bmw_badge": "BMW Badge",
    "wedge_sniper": "Wedge Sniper",
    "program_one": "Program #1",
}
BADGES = {"iron_tar_heel": "Iron Tar Heel", "coachs_pet": "Coach's Pet", "cold_blooded": "Cold Blooded", "giant_slayer": "Giant Slayer"}
IRON_TIERS = ((7, "bronze"), (14, "silver"), (30, "gold"))
WEDGE_DRILLS = {"Wedge Windows on Quad", "30 for 90 on Quad"}  # wedge drills that live under Full Swing


async def compute_crowns() -> dict[str, tuple[Optional[str], int]]:
    """crown key -> (holder player id or None, count). Ties go to whoever holds more #1 spots overall, then name."""
    players, drills = await lookups()
    active = {pid for pid, p in players.items() if p.get("active", True)}
    season = await resolve_season(None, today_iso(TZ))
    docs = await db.attempts.find({**LIVE, **date_filter(season)}, {"_id": 0}).sort("created_at", 1).to_list(None)
    by_drill: dict[str, list[dict]] = defaultdict(list)
    for a in docs:
        by_drill[a["drill_id"]].append(a)

    putting, full, wedge, total = Counter(), Counter(), Counter(), Counter()
    for did, rows in by_drill.items():
        d = drills.get(did)
        if not d:
            continue
        top = ranked(aggregate(rows, d), d["direction"], d["scoring_type"] == "pass_fail", active)
        if not top:
            continue
        pid = top[0][0]
        total[pid] += 1
        if d["category"] == "Putting":
            putting[pid] += 1
        if d["category"] == "Full Swing" and d["name"] not in WEDGE_DRILLS:
            full[pid] += 1
        if d["category"] == "Short Game" or d["name"] in WEDGE_DRILLS:
            wedge[pid] += 1

    def leader(c: Counter) -> tuple[Optional[str], int]:
        if not c:
            return None, 0
        pid = min(c, key=lambda k: (-c[k], -total[k], players[k]["name"]))
        return pid, c[pid]

    # Program #1 mirrors the Season Points leaderboard (1 pt per drill; tie → earlier last practice).
    points, last = Counter(), {}
    for a in docs:
        if a["player_id"] in active and a["drill_id"] in drills:
            points[a["player_id"]] += 1
            last[a["player_id"]] = max(last.get(a["player_id"], a["date"]), a["date"])
    prog = min(points, key=lambda k: (-points[k], last[k])) if points else None
    return {
        "flatstick_royalty": leader(putting),
        "bmw_badge": leader(full),
        "wedge_sniper": leader(wedge),
        "program_one": (prog, points[prog] if prog else 0),
    }


async def _award(pid: str, badge: str, tier: Optional[str] = None) -> bool:
    """Store a permanent badge once. True if it is new."""
    res = await db.player_badges.update_one(
        {"player_id": pid, "badge": badge, "tier": tier},
        {"$setOnInsert": {"earned_at": datetime.now(timezone.utc)}}, upsert=True)
    return res.upserted_id is not None


def _label(badge: str, tier: Optional[str]) -> str:
    return f"{BADGES[badge]} · {tier.title()}" if tier else BADGES[badge]


async def check_coachs_pet(pid: str, day: str) -> list[str]:
    """All coach-assigned drills for that Mon–Sun week completed (at least one assigned)."""
    d0 = Date.fromisoformat(day)
    start = d0 - timedelta(days=d0.weekday())
    q = {"player_id": pid, "coach_assigned": True, "date": {"$gte": start.isoformat(), "$lte": (start + timedelta(days=6)).isoformat()}}
    total = await db.plans.count_documents(q)
    if total and await db.plans.count_documents({**q, "completed": True}) == total and await _award(pid, "coachs_pet"):
        return [_label("coachs_pet", None)]
    return []


async def evaluate_after_attempt(pid: str, att_date: str, beat: bool, dethroned: bool,
                                 crowns_before: dict[str, tuple[Optional[str], int]]) -> list[str]:
    """Called right after a score is saved. Returns labels of everything newly unlocked or captured."""
    new: list[str] = []
    dates = set(await db.attempts.distinct("date", {**LIVE, "player_id": pid}))
    streak, day = 0, Date.fromisoformat(att_date)
    while day.isoformat() in dates:
        streak += 1
        day -= timedelta(days=1)
    for need, tier in IRON_TIERS:
        if streak >= need and await _award(pid, "iron_tar_heel", tier):
            new.append(_label("iron_tar_heel", tier))
    if beat and await db.attempts.count_documents({**LIVE, "player_id": pid, "date": att_date}) == 1 \
            and await _award(pid, "cold_blooded"):
        new.append(_label("cold_blooded", None))
    if dethroned and await _award(pid, "giant_slayer"):
        new.append(_label("giant_slayer", None))
    new += await check_coachs_pet(pid, att_date)
    after = await compute_crowns()
    for key, label in CROWNS.items():
        if after[key][0] == pid and crowns_before[key][0] != pid:
            new.append(f"{label} Crown")
    return new


@router.get("/badges", response_model=BadgeSummary)
async def badge_summary():
    crowns = await compute_crowns()
    earned = await db.player_badges.find({}, {"_id": 0}).sort("earned_at", 1).to_list(None)
    return BadgeSummary(
        crowns=[CrownHolder(key=k, label=CROWNS[k], player_id=pid, count=n) for k, (pid, n) in crowns.items()],
        earned=[PlayerBadge(**e) for e in earned],
    )
