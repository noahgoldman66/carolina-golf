"""Season Recap ("Wrapped"-style) for one player."""
from collections import Counter
from datetime import date as Date, timedelta

from fastapi import APIRouter

from lib.dates import today_iso
from lib.db import db
from lib.seasons import date_filter, resolve_season
from models.golf import Player, RecapIn, RecapOut, Season
from routers.golf import LIVE, TZ, aggregate, better, check_player_pin, lookups, ranked, to_view

router = APIRouter()
WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


@router.post("/recap", response_model=RecapOut)
async def season_recap(body: RecapIn):
    p = await check_player_pin(body.player_id, body.pin, allow_coach=True)
    players, drills = await lookups()
    active = {pid for pid, pl in players.items() if pl.get("active", True)}
    sea = await resolve_season(body.season_id, today_iso(TZ))
    all_docs = await db.attempts.find({**LIVE, **date_filter(sea)}, {"_id": 0}).sort("created_at", 1).to_list(None)
    mine = [v for v in (to_view(a, players, drills) for a in all_docs if a["player_id"] == p["id"]) if v]

    # personal bests set (improvements after the first attempt; first pass for pass/fail drills)
    best: dict[str, float] = {}
    pbs = 0
    for v in mine:
        if v.scoring_type == "pass_fail":
            if v.passed and v.drill_id not in best:
                best[v.drill_id] = 1
                pbs += 1
        elif v.drill_id not in best:
            best[v.drill_id] = v.score
        elif better(v.direction, v.score, best[v.drill_id]):
            best[v.drill_id] = v.score
            pbs += 1

    dates = sorted({Date.fromisoformat(v.date) for v in mine})
    longest = run = 0
    for i, d in enumerate(dates):
        run = run + 1 if i and d - dates[i - 1] == timedelta(days=1) else 1
        longest = max(longest, run)

    fav = Counter(v.drill_name for v in mine).most_common(1)
    cat = Counter(v.category for v in mine).most_common(1)
    day = Counter(WEEKDAYS[Date.fromisoformat(v.date).weekday()] for v in mine).most_common(1)

    number_ones = []
    for did in {v.drill_id for v in mine}:
        d = drills[did]
        top = ranked(aggregate([a for a in all_docs if a["drill_id"] == did], d), d["direction"],
                     d["scoring_type"] == "pass_fail", active)
        if top and top[0][0] == p["id"]:
            number_ones.append(d["name"])

    points: Counter = Counter()
    for a in all_docs:
        if a["player_id"] in active and a["drill_id"] in drills:
            points[a["player_id"]] += 1 + (2 if a.get("beat") else 0)
    order = [pid for pid, _ in sorted(points.items(), key=lambda kv: -kv[1])]

    return RecapOut(
        player=Player(**p), total=len(mine), days_practiced=len(dates), longest_streak=longest, pbs=pbs,
        goals_beaten=sum(1 for v in mine if v.beat), favorite_drill=fav[0][0] if fav else None,
        favorite_drill_count=fav[0][1] if fav else 0, top_category=cat[0][0] if cat else None,
        busiest_day=day[0][0] if day else None, first_date=dates[0].isoformat() if dates else None,
        number_ones=sorted(number_ones), season_rank=order.index(p["id"]) + 1 if p["id"] in points else None,
        season_points=points.get(p["id"], 0), roster_size=len(active), season=Season(**sea) if sea else None,
    )
