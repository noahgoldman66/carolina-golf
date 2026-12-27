"""Seed Carolina Golf: 23 players (men PINs 1001-1012, women 1016-1026) and the 37-drill library. No sample attempts.
Run: cd /app/backend && python seed.py   (idempotent: only inserts players/drills that are missing)"""
import asyncio
import re

from lib.db import db, ensure_indexes
from models.golf import Drill, PlayerCoach, Season

MEN = ["Andrew DiBitetto", "Noah Goldman", "Niall Sheils Donegan", "Sihan Sandhu", "Ethan Paschal", "Grant Roscich", "Misha Golod", "Carson Bertagnole", "Mack Edwards", "Preston Hage", "Asher Vargas", "Coltrane Mittag"]
SEASONS = [{"name": "Fall 2026", "start": "2026-08-15", "end": "2026-12-12"},
           {"name": "Spring 2027", "start": "2027-01-01", "end": "2027-06-01"}]
ALUMNI = ["Keaton Vo", "Maxwell Ford", "Austin Greaser"]
WOMEN = ["Aimee Neff", "Katherine Hamski", "Justine Fournand", "Ing Iadpluem", "Romane Poissonnier", "Marie Prats-Rigual", "Grace Ridenour", "Reagan Southerland", "Mila Tamisier", "Katie Vu", "Helen Yeung"]


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def N(name, cat, direction, goal, unit, rules, **kw):  # numeric
    return dict(name=name, category=cat, scoring_type="numeric", direction=direction,
                goal_type="pb" if goal is None else "value", benchmark=goal or 0, unit=unit, instructions=rules, **kw)


def P(name, cat, rules, **kw):  # pass / fail
    return dict(name=name, category=cat, scoring_type="pass_fail", direction="higher", goal_type="pass",
                benchmark=1, unit="", instructions=rules, **kw)


PU, FS, SG = "Putting", "Full Swing", "Short Game"
DRILLS = [
    N("6-10 Feet Green Reading Drill", PU, "higher", 9, "makes", "9 random putts: 3 x 6 ft, 3 x 8 ft, 3 x 10 ft. Read it, align Pelz Tutor, and you have 1 attempt to hole it. 1 point per holed putt.", max_value=9),
    N("2 Putt Ladder Drill", PU, "higher", 70, "ft", "Start at 30 ft and hit a putt. If you 2-putt or better, move back to 35 ft. Every time you are successful, move back 5 ft. Different hole, different putt every time. How far can you make it back?", step=5),
    N("Clock Face + Lag Drill", PU, "lower", 1, "attempts", "12 putts on a clock face from 4 ft around a hole. However many putts you make is how many attempts you have on lag putts to holes (25-40 ft). Lag putts must end up in a 2 ft circle or in the hole to count. Have to get all 7 lag putts to complete. If you don't make it, start over."),
    P("The Impossible Drill", PU, "Find a breaking putt (3 degrees or more). Use 6 golf balls. Put a tee down at 10 ft from your golf ball. Create six 1 ft zones with tees (10-16 ft away). Roll one putt through each of the six zones in a row. If you miss one, start over. You only get 30 minutes to complete it. Good luck!", timer_minutes=30),
    N("4 Credit Putting Drill", PU, "higher", 13, "ft", "Random putts (different hole each time) in order 4-5-6-7-8-9 ft, etc. When you miss your 4th putt, game over. Score = distance of your 4th miss. Whether you make or miss, move to the next foot back (unless it's your 4th miss). DP World Tour avg score is 12 ft."),
    P("Roll It Like RaRa", PU, "Set 8 tees up in a circle around a hole, all at 4 ft. Make all eight 4-footers in a row to advance to the outer circle (miss = start over). Outer circle tees are at 7, 12, 8, 14, 6, 9, 10, 8 ft. Make = move up, miss = move back. If you miss the 7-footer, go back to the inside circle and make eight 4-footers in a row again. Complete the outer circle to finish.", timer_minutes=45),
    dict(name="20-33 Ft Drill", category=PU, scoring_type="par", direction="lower", goal_type="value", benchmark=0, unit="vs par",
         instructions="Place tees at 20, 27, 33 ft on both sides of the hole. Hit 3 putts in a row from 20 ft, then 3 from opposite 20 ft; repeat at 27 ft and 33 ft (18 total putts). Make = birdie (-1), miss past hole within 3 ft = par (0), short or >3 ft long = bogey (+1). Tour avg is +0.64; all-time record is -9."),
    N("4-7 Ft Completion Drill", PU, "lower", 16, "putts", "Random putts for every putt. Complete 4 challenges: (1) 3 x 4-footers in a row, (2) 3 x 5-footers in a row, (3) 2 x 6-footers in a row, (4) 2 x 7-footers in a row. Score = total putts needed to complete all 4. DP World Tour players usually take 16-20 putts."),
    P("10-20 Ft Drill", PU, "Start at 10 ft with 3 balls; complete when you hole 1 putt from 20 ft. Always 3 balls per location: hole 1 of 3 = move 2 ft back; miss all 3 = move 2 ft forward. Any putt left short = auto 2 ft shorter. Any putt +3 ft long = must hole return putt or move 2 ft shorter. Change hole and line at every new distance."),
    N("2 Ft Circle Speed Drill", PU, "higher", 20, "tee", "Putting with a 2 ft circle around 2 holes (1 uphill and 1 downhill). Tees start at 24 ft and each tee is 3 ft back (ends around 55 ft). 10 tees in a line to both holes. Start with 3 golf balls; however many balls you get in the circle you keep and go to the next tee (putting the opposite way). If you have 2 balls or less, make both in the circle to get a golf ball back. The station you fail the drill is your score (Goal: Tee 20)."),
    P("LIV Golf Hurricane Drill", PU, "Set up 5 tees from 4 different angles (N, S, E, W) to one hole (20 tees total) at 4, 5, 6, 7, and 8 ft. Go in a circle hitting all 4-footers, then all 5-footers, etc., until you've hit all 20 putts. Must make 16/20 to complete (2.75 SG+)."),
    P("7 Up", PU, "Each player gets 7 lives (played with 3+ people). 1st person picks any putt; if made, next person putts the same putt with 1 life on the line (miss = lose 1 life). If 1st, 2nd, and 3rd all make it, it returns to the 1st person with 3 lives on the line. Play until 1 person remains with lives."),
    N("50 Feet Putting Drill", PU, "lower", 12, "putts", "Random putts (different hole every time) from 6-9-12-6-9-12 ft, etc. Count how many putts it takes to hole at least 50 total feet. DP World Tour avg is 12.71 putts."),
    N("Darts", PU, "lower", 1, "attempts", "Put 4 tees down at 4 ft (N, S, E, W). Hit all four 4-footers and move each tee back 1 ft after each putt. From 4, 5, 6 footers you need to make 10/12 to advance to the 7, 8, 9 footers, where you must make 8/12 to complete (SGP +3.1)."),
    P("Hell Drill", PU, "5 tees around a hole at 4 ft with at least 1 teammate. Both players hit each putt; both must make for tee to move back 1 ft (if either misses, move up 1 ft). Once both make a 7-footer, tee flip for one player to hit a confirmation putt (make = tee gone; miss = back to 6 ft). 1 hour limit. Missing a 3-footer ends the drill immediately.", timer_minutes=60),
    N("Mid Range Putting Drill", PU, "lower", 12, "putts", "Random putts to a different hole each time in order of 13-16-20-13-16-20 ft, etc. Scoring: holed = +3 pts; missed past hole within 3 ft = +1 pt; short = -3 pts; 3+ ft long and holed return = 0 pts; 3+ ft long and missed return = -3 pts. Finish at 15 points; score = total putts taken. Tour avg is 12.28 putts."),
    N("Race to 50 Feet", PU, "lower", 12, "putts", "Hit random putts in order of 6-9-12-6-9-12 ft, etc. (different hole for each putt). Count how many putts it takes to hole at least 50 total ft. DP World Tour avg is 12.71 putts."),
    P("3-12 Ft Spiral Putting", PU, "Set tees in a spiral around a hole from 3-12 ft (1 ft between tees). Make = move up, miss = move back. Alternate left-to-right and right-to-left putts for each tee. Complete all putts through 12 ft."),
    N("Breaking Putt Drill", PU, "higher", 16, "makes", "24 putts total with 3 golf balls. Start at 4 ft: 3x R-to-L and 3x L-to-R. Change hole and repeat at 6 ft, 8 ft, and 10 ft (reasonable break 0.5%-2.5%). Count total makes. Tour avg score is 16.03.", max_value=24),
    P("D Ford Speed Drill", PU, "Lay a ruler/alignment stick on the green with 2 tees 1 ft from the ruler (2 ft apart) on both sides, and a coin/mark 1 ft in front of the tees (2 ft between coin and ruler). Start with 3 balls at 10 ft downhill; keep balls that stop past the tees, short of the ruler, and between the tees. Advance to 10 ft uphill with remaining balls (if you have <3 balls and succeed with all remaining balls, gain 1 ball back). Progress 1 ft back at a time up to 20 ft uphill with balls remaining (lose all balls = start over)."),
    N("Technical Circle Drill", PU, "higher", 24, "makes", "8 tees around a hole at 6 ft: 5 regular putts, 1 with Pelz Tutor, 1 with string/chalk line, and 1 putter aim check (chalk line on green). Repeat for 4 rounds (32 putts total). Count total makes.", max_value=32),
    N("7-16 Ft Green Reading Drill", PU, "lower", 11, "putts", "4 random putts from 7 ft, 10 ft, 13 ft, and 16 ft. Hit one putt at a time until holed. Score = total putts needed to hole all 4 situations. Tour avg is 11.6 putts."),
    P("Putting Drill + SG+", PU, "Hit 10 putts on your favorite fundamentals drill (mirror, Pelz tool, string, chalk line), then play a 9-hole simulated putting round. Repeat 4 times (50 drill putts total + four 9-hole rounds). Must hole 50 drill putts in a row AND beat SG+ in 2 of 4 simulated rounds: Round 1: 17,6,38,4,13,25,8,42,14 (15 for SG+); Round 2: 38,12,5,12,50,32,7,24,15 (15 for SG+); Round 3: 42,18,14,9,33,19,6,16,4 (15 for SG+); Round 4: 54,25,7,18,12,27,15,45,6 (16 for SG+)."),
    P("SG Simulated Putting (Long Putts)", PU, "18-hole simulated SG putting round; finish in 35 putts or less for SG+: 33, 42, 21, 38, 27, 40, 24, 34, 48, 22, 45, 30, 47, 39, 28, 43, 25, 36 ft."),
    P("4 Footer Marathon", PU, "Set up 8 tees in a circle around 1 hole location, all from 4 feet. Putt around until you make 30 in a row. Any miss restarts the count."),
           N("Random SG Putting (3-10 ft)", PU, "higher", 0, "SG", "Select 9 or 18 holes and use the random putt generator to get a distance (3-10 ft), slope (Up, Down, Flat), and break (Straight, 1%, 2%, 3%) for each putt. Log made or missed putts (with leave distance) to track your total Strokes Gained.", tool="random_sg_3_10", decimal=True, step=0.1),
    N("Random SG Putting (7-13 ft)", PU, "higher", 0, "SG", "Select 9 or 18 holes and use the random putt generator to get a distance (7-13 ft), slope (Up, Down, Flat), and break (Straight, 1%, 2%, 3%) for each putt. Log made or missed putts (with leave distance) to track your total Strokes Gained.", tool="random_sg_7_13", decimal=True, step=0.1),
    N("Random SG Putting (7-21 ft)", PU, "higher", 0, "SG", "Select 9 or 18 holes and use the random putt generator to get a distance (7-21 ft), slope (Up, Down, Flat), and break (Straight, 1%, 2%, 3%) for each putt. Log made or missed putts (with leave distance) to track your total Strokes Gained.", tool="random_sg_7_21", decimal=True, step=0.1),
    N("Random SG Putting (14-20 ft)", PU, "higher", 0, "SG", "Select 9 or 18 holes and use the random putt generator to get a distance (14-20 ft), slope (Up, Down, Flat), and break (Straight, 1%, 2%, 3%) for each putt. Log made or missed putts (with leave distance) to track your total Strokes Gained.", tool="random_sg_14_20", decimal=True, step=0.1),
    N("Random SG Putting (20-40 ft)", PU, "higher", 0, "SG", "Select 9 or 18 holes and use the random putt generator to get a distance (20-40 ft), slope (Up, Down, Flat), and break (Straight, 1%, 2%, 3%) for each putt. Log made or missed putts (with leave distance) to track your total Strokes Gained.", tool="random_sg_20_40", decimal=True, step=0.1),
    N("Random SG Putting (30-70 ft)", PU, "higher", 0, "SG", "Select 9 or 18 holes and use the random putt generator to get a distance (30-70 ft), slope (Up, Down, Flat), and break (Straight, 1%, 2%, 3%) for each putt. Log made or missed putts (with leave distance) to track your total Strokes Gained.", tool="random_sg_30_70", decimal=True, step=0.1),
    N("Random SG Putting (3-70 ft)", PU, "higher", 0, "SG", "Select 9 or 18 holes and use the random putt generator to get a distance (3-70 ft), slope (Up, Down, Flat), and break (Straight, 1%, 2%, 3%) for each putt. Log made or missed putts (with leave distance) to track your total Strokes Gained.", tool="random_sg_3_70", decimal=True, step=0.1),

    dict(name="5 Drives In a Row", category=FS, scoring_type="time", direction="lower", goal_type="value", benchmark=1200, unit="",
         timer_minutes=20, tool="record_time",
         instructions="Land 5 drivers in a row in the 23-yard-wide fairway from the tee pad in 20 minutes. Run your full routine before each drive. Sounds easy, right?"),
    N("Line Test on Trackman", FS, "lower", None, "ft", "Hit the 20 shots in order on TrackMan (Clubs: 7, 4, 8, 3, 9, 5, 8, 4, 7, 3, 6, 2, 7, 4, 8, 3, 9, 5, 8, 4). Track the feet from your target line on each shot; total feet across all 20 shots is your score.", tool="line_test", decimal=True),
    N("TrackMan Tweener Test", FS, "higher", 0, "SG", "Take your TrackMan Tweener test using the iPad. Enter your total Strokes Gained score.", decimal=True, step=0.1),
    N("Niall's Ladder Drill of Death", FS, "lower", None, "shots", "Start at 60 yards and hit a shot. If it lands within 2 yards, move up to 70 yards; within 2 yards of 70 move to 80, etc. Go all the way up to 150 yards and all the way back down to 60 yards. Missing the 2-yard window moves you back to the previous yardage (e.g., miss at 80 = go back to 70). Score = total shots taken."),
    P("3 Points Or Bust", FS, "Go to the SG corridor with the circle greens. Put 7 balls down in a straight line 3 yards apart. Pick a target green and hit the balls in this exact order: 2, 6, 1, 4, 7, 3, 5. Keep 4 out of 7 balls on the target green to earn 1 point. After those 7 shots, pick a different target green and repeat. Earn 3 points to complete the drill."),
    N("Strokes Gained + Tee Shot", FS, "lower", 1, "attempts", "Start in the strokes gained corridor and choose 5 targets; hit 3/5 targets to advance to the tee shot. Walk to the driver pad by the pond and hit 1 tee shot: land in the 25-yard fairway = 1 point (miss = start over at the SG corridor). Complete 2 points to finish; score = total attempts needed."),
    N("Wedge Windows on Quad", FS, "higher", 100, "yds", "Wedge windows on GC Quad with 20 balls total. 1st window is 60-64 yds, 2nd is 65-69 yds, 3rd is 70-74 yds, etc. Land a shot in the window to move up; miss and try again. Score = the highest window yardage you reach (Goal: 100 yards).", step=5),
    N("30 for 90 on Quad", FS, "lower", 90, "yds", "Hit 30 shots from 75-150 yards using the random target generator for each shot, trying to fly it the exact number. Record how many yards off each shot is; total yards off across 30 shots must be 90 yards or less.", tool="thirty_for_ninety", decimal=True),
    P("9 Flags", FS, "In the strokes gained corridor with circle greens, place 9 flagsticks in 9 different greens (4 on the left side and 5 on the right side). Hit 9 shots from one location; hit the green at least 5 times to earn 1 point. Whether you succeed or fail, move back 4 yards and repeat. Earn 2 points (succeed twice) to complete the drill."),
    N("6 for 5 Up & Down Challenge", SG, "lower", 5, "attempts", "Set up 5 different short game shots (relatively straightforward, all different types). Hit from one location trying to get up and down, then move to the next location for all 5 locations. To complete the drill, get 4 shots up and down AND hole at least 1 of the 5 shots during a single 5-station rotation. Score = total attempts needed to complete (Goal: 5 attempts or less)."),
    P("3 Foot Circle Chipping Drill", SG, "Set up 3 ft circles around holes (or measure as you chip) across 9 bump-and-run chipping locations. Land the ball inside the 3 ft circle to move up to the next location; miss and move back 1 location. Goal is to finish all 9 locations."),
    P("Chipping Spot Ladder Drill", SG, "Lay down 1 alignment stick/club 20 ft away, horizontal to your chipping line. Pace 3 ft forward and lay another stick/club, repeating 3 more times until you have 5 sticks/clubs creating 4 zones (each 3 ft deep). Starting with the closest zone, land a chip between clubs 1 & 2 to advance to zone 2. Make = move up 1 zone, miss = move back 1 zone. Move all the way up the ladder (zones 1-4) and all the way back down (zones 4-1); drill is completed when you hit all 8 zones."),
       N("Scramble Simulator (7-40 yds)", SG, "higher", 0, "SG", "Play a 9- or 18-hole scramble round from 7–40 yards across Fairway, Rough, and Sand lies. Enter your chip proximity to log Around-the-Green SG and finish out each putt.", decimal=True, step=0.1, tool="scramble_sim"),        
]


async def seed_defaults():
    """Idempotent: inserts the roster (only into an empty DB) and any missing library drills. Runs at app startup."""
    if await db.players.count_documents({}) == 0:
        players = [PlayerCoach(name=n, team="Men's Team", pin=str(1001 + i)) for i, n in enumerate(MEN)] + \
                  [PlayerCoach(name=n, team="Women's Team", pin=str(1016 + i)) for i, n in enumerate(WOMEN)] + \
                  [PlayerCoach(name=n, team="Alumni", pin=str(1031 + i)) for i, n in enumerate(ALUMNI)]
        await db.players.insert_many([p.model_dump() for p in players])
        print(f"Seeded {len(players)} players")
    for i, n in enumerate(ALUMNI):  # alumni were added after launch: make sure existing databases have them too
        if not await db.players.find_one({"name": n, "team": "Alumni"}):
            await db.players.insert_one(PlayerCoach(name=n, team="Alumni", pin=str(1031 + i)).model_dump())
    if await db.seasons.count_documents({}) == 0:
        await db.seasons.insert_many([Season(**s).model_dump() for s in SEASONS])
        print(f"Seeded {len(SEASONS)} seasons")
    added = 0
    for order, d in enumerate(DRILLS, start=1):
        did = slug(d["name"])
        if not await db.drills.find_one({"id": did}):
            await db.drills.insert_one({**Drill(id=did, **d).model_dump(), "order": order})
            added += 1
    print(f"Drill library: {len(DRILLS)} drills ({added} added)")
    await run_migrations()


# One-time library updates, applied once per database (tracked in `settings`), so live copies get them too.
MIGRATIONS = {
    "rara_timer_45": ({"id": "roll-it-like-rara"}, {"timer_minutes": 45}),
}


async def run_migrations():
    for key, (flt, upd) in MIGRATIONS.items():
        if await db.settings.find_one({"key": f"migration:{key}"}):
            continue
        await db.drills.update_one(flt, {"$set": upd})
        await db.settings.update_one({"key": f"migration:{key}"}, {"$set": {"value": True}}, upsert=True)
        print(f"Applied migration {key}")


async def main():
    await ensure_indexes()
    await seed_defaults()


if __name__ == "__main__":
    asyncio.run(main())
