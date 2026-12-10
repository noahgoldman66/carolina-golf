# Carolina Golf — SPEC

Mobile-first practice tracker for a 30-player golf program (15 Men's Team, 15 Women's Team). FastAPI + Mongo backend (shared DB, so every phone sees the same data), React frontend with 5 bottom tabs.

## Data model (backend/models/golf.py ↔ frontend/src/lib/types.ts)
- players: id, name, team ("Men's Team"|"Women's Team"), pin (4 digits, never returned by public endpoints), active (soft delete)
- drills: id, name, category (Putting | Short Game/Wedges | Full Swing/Range | Pressure/Timed), scoring_type (proximity|timed|points|streak), direction (lower|higher), unit, instructions, benchmark, max_points, archived
- attempts: id, player_id, drill_id, score, seconds, penalties, attempts, passed, notes, created_at (UTC), date (YYYY-MM-DD America/New_York)
  - timed score = seconds + 30 × penalties; streak score = best streak, passed = score >= benchmark
  - beat = score <= benchmark (lower) or >= benchmark (higher)

## Endpoints (/api)
GET /players · POST /auth/verify · POST /auth/coach · GET /drills[?include_archived] · POST /attempts (needs player pin) · POST /stats {player_id, pin (player PIN or coach PIN)} · GET /feed?offset&limit · GET /leaderboard?mode=drill|category|season&team=all|Men's Team|Women's Team&drill_id&category
Coach (?coach_pin=9999): GET/POST /coach/players, PATCH/DELETE /coach/players/{id}, POST /coach/drills, PATCH /coach/drills/{id} (archived flag), GET /coach/export.csv

## Key flows
- Drills tab → tap drill → modal (rules, goal, direction badge, player search, PIN, typed score input, Remember Me toggle) → Submit. Remember Me stores {id,name,team,pin} in localStorage (`cg-device-player`); header + modal show "Switch Player".
- My Stats: auto-uses remembered player; else pick player + PIN (coach PIN 9999 works for anyone). Cards, drill select, chart w/ dashed benchmark, sortable history.
- Leaderboards: team filter + mode (Individual Drill best score respecting direction / Category points / Season points = 1 per attempt + 2 when benchmark beaten). Top 3 podium.
- Team Feed: 15 per page, Load More.
- Coach Admin: PIN 9999 (sessionStorage), tabs Drills / Roster / Export.

## Seed (backend/seed.py, idempotent — only seeds empty DB)
30 players, PINs 1001–1030 in order: Men's 1001 Alex Morgan … 1015 Drew McAllister; Women's 1016 Chloe Zhang … 1030 Abby Lawson.
8 drills (ids): lag-putting, gate-drill, wedge-combine, up-down-nine, iron-proximity, fairway-finder, scramble-gauntlet, circle-15. ~3500 attempts across the last 84 days incl. today.
