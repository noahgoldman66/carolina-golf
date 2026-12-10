"""Seed Carolina Golf: 30 players (PINs 1001-1030), 8 drills, ~12 weeks of practice history.
Run: cd /app/backend && python seed.py   (idempotent: only seeds an empty database)"""
import asyncio
import random
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from lib.db import db, ensure_indexes
from models.golf import Attempt, Drill, PlayerCoach

TZ = ZoneInfo("America/New_York")
SEASON_DAYS = 84

MEN = ["Alex Morgan", "Jackson Vance", "Tyler Brooks", "Ethan Caldwell", "Ryan Whitfield", "Connor Hayes",
       "Mason Pruitt", "Luke Harrington", "Carter Lindley", "Owen Strickland", "Grayson Pope", "Will Ashby",
       "Bennett Cole", "Hunter Daniels", "Drew McAllister"]
WOMEN = ["Chloe Zhang", "Ava Thompson", "Madison Reyes", "Sophie Bennett", "Lily Carter", "Emma Gallagher",
         "Grace Holloway", "Hannah Pierce", "Olivia Sutton", "Mia Kensington", "Claire Donovan", "Ella Whitaker",
         "Natalie Ruiz", "Caroline Fisher", "Abby Lawson"]

DRILLS = [
    dict(id="lag-putting", name="Lag Putting 30-50 ft", category="Putting", scoring_type="proximity", direction="lower",
         unit="ft", benchmark=25,
         instructions="Hit 10 lag putts from 30, 40 and 50 ft (rotate). Measure the distance remaining after each putt and record the TOTAL feet left across all 10."),
    dict(id="gate-drill", name="10-Foot Gate Drill", category="Putting", scoring_type="points", direction="higher",
         unit="pts", benchmark=14, max_points=20,
         instructions="Set a tee gate one ball-width wider than the ball, 1 ft in front of the ball. 10 putts from 10 ft: 2 pts for through the gate AND holed, 1 pt for holed only, 0 otherwise. Max 20."),
    dict(id="wedge-combine", name="Wedge Combine 40-100 yds", category="Short Game/Wedges", scoring_type="proximity",
         direction="lower", unit="ft avg", benchmark=12,
         instructions="Hit one shot each to 40, 50, 60, 70, 80, 90 and 100 yds (laser the flag). Measure every ball's distance from the hole and record the AVERAGE in feet."),
    dict(id="up-down-nine", name="Up & Down 9-Hole Challenge", category="Short Game/Wedges", scoring_type="proximity",
         direction="lower", unit="strokes", benchmark=22,
         instructions="Play 9 short-game 'holes' around the green (mix of chips, pitches, bunker shots). Hole out each one. Record total strokes; par is 18."),
    dict(id="iron-proximity", name="Iron Proximity 150 yds", category="Full Swing/Range", scoring_type="proximity",
         direction="lower", unit="ft avg", benchmark=28,
         instructions="10 balls to a 150-yard target green. Measure (or use launch monitor) distance from the pin on each ball and record the AVERAGE in feet."),
    dict(id="fairway-finder", name="Fairway Finder", category="Full Swing/Range", scoring_type="points", direction="higher",
         unit="pts", benchmark=10, max_points=14,
         instructions="Define a 30-yard-wide fairway on the range. Hit 14 drivers with full pre-shot routine. 1 pt for every ball that finishes in the fairway. Max 14."),
    dict(id="scramble-gauntlet", name="Up & Down Scramble Gauntlet", category="Pressure/Timed", scoring_type="timed",
         direction="lower", unit="sec", benchmark=420,
         instructions="Get up-and-down from 6 stations around the green as fast as possible (walk, don't run). Stop the clock on the last holed putt. Each failed up-and-down adds a penalty stroke (+30 sec)."),
    dict(id="circle-15", name="3-Foot Circle Make 15 in a Row", category="Pressure/Timed", scoring_type="streak",
         direction="higher", unit="makes", benchmark=15,
         instructions="Place balls in a circle 3 ft around the hole. Must make 15 in a row; a miss resets to zero. Record your BEST streak and the total putts it took. 15 = PASS."),
]


def gen_score(d: dict, skill: float, prog: float, rng: random.Random) -> dict:
    b = d["benchmark"]
    t = d["scoring_type"]
    if t == "proximity":
        val = b * (1.45 - 0.6 * skill - 0.2 * prog) * rng.gauss(1, 0.12)
        if d["unit"] == "strokes":
            return {"score": float(max(16, round(val)))}
        return {"score": round(max(1.5, val), 1)}
    if t == "timed":
        secs = round(b * (1.3 - 0.4 * skill - 0.12 * prog) * rng.gauss(1, 0.08))
        pen = max(0, int(rng.gauss(2.2 - 2 * skill - prog * 0.6, 0.9)))
        return {"score": float(secs + 30 * pen), "seconds": float(secs), "penalties": pen}
    if t == "points":
        mx = d["max_points"]
        val = round(rng.gauss(b * (0.72 + 0.38 * skill + 0.12 * prog), mx * 0.09))
        return {"score": float(min(mx, max(0, val)))}
    # streak
    streak = int(min(15, max(2, round(rng.gauss(15 * (0.45 + 0.5 * skill + 0.12 * prog), 3)))))
    tries = streak + rng.randint(4, 30) if streak < 15 else 15 + rng.randint(0, 20)
    return {"score": float(streak), "attempts": tries, "passed": streak >= 15,
            "notes": f"Best streak {streak} in {tries} putts"}


NOTES = ["", "", "", "Windy afternoon", "Felt good with tempo", "Greens running fast", "Worked on start line",
         "Tired legs after lift", "Rain earlier, soft turf", "New grip pressure"]


async def main():
    rng = random.Random(42)
    await ensure_indexes()
    if await db.players.count_documents({}) > 0:
        print("Already seeded - skipping (seed is non-destructive)")
        return

    players = []
    for i, name in enumerate(MEN + WOMEN):
        players.append(PlayerCoach(name=name, team="Men's Team" if i < 15 else "Women's Team", pin=str(1001 + i)))
    await db.players.insert_many([p.model_dump() for p in players])
    drills = [Drill(**d) for d in DRILLS]
    await db.drills.insert_many([d.model_dump() for d in drills])

    now = datetime.now(TZ)
    today = now.date()
    attempts = []
    for idx, p in enumerate(players):
        skill = rng.uniform(0.15, 0.95)
        dedicated = idx % 4 == 0  # these players practice daily recently -> visible streaks
        for back in range(SEASON_DAYS, -1, -1):
            day = today - timedelta(days=back)
            weekday = day.weekday() < 5
            prob = 0.95 if dedicated and back < 10 else (0.55 if weekday else 0.15)
            if rng.random() > prob:
                continue
            prog = 1 - back / SEASON_DAYS
            for d in rng.sample(DRILLS, rng.randint(2, 4)):
                if back == 0:
                    ts = now - timedelta(minutes=rng.randint(3, 300))
                else:
                    ts = datetime(day.year, day.month, day.day, rng.randint(13, 17), rng.randint(0, 59), tzinfo=TZ)
                g = gen_score(d, skill, prog, rng)
                notes = g.pop("notes", rng.choice(NOTES))
                if d["scoring_type"] == "streak":
                    g.setdefault("passed", False)
                attempts.append(Attempt(
                    player_id=p.id, drill_id=d["id"], notes=notes,
                    created_at=ts.astimezone(timezone.utc), date=ts.astimezone(TZ).strftime("%Y-%m-%d"), **g,
                ).model_dump())
    await db.attempts.insert_many(attempts)
    print(f"Seeded {len(players)} players, {len(drills)} drills, {len(attempts)} attempts")


if __name__ == "__main__":
    asyncio.run(main())
