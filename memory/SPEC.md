# Carolina Golf — SPEC

Mobile-first PWA practice tracker for a 30-player golf program (15 Men's Team, 15 Women's Team). FastAPI + Mongo backend (built-in shared DB, user chose this over Supabase), React frontend with 6 bottom tabs: Drills, Plan, My Stats, Leaders, Feed, Coach. Installable (public/manifest.webmanifest + public/sw.js).

## Data model (backend/models/golf.py ↔ frontend/src/lib/types.ts)
- players: id, name, team, pin (never in public responses), active (soft delete)
- drills: id (slug), name, category (Putting | Full Swing | Short Game), scoring_type (numeric | pass_fail | time [seconds] | par [signed]), direction (lower|higher), goal_type (value | pb | pass), benchmark, unit, instructions, timer_minutes, tool (line_test | thirty_for_ninety | record_time), decimal, step, max_value, archived, order
- attempts: id, player_id, drill_id, score, passed, beat (stored at insert), notes, created_at (UTC), date (America/New_York)
  - beat: goal value → score vs benchmark by direction; goal pass → passed; goal pb → strictly beats the player's previous best (False on first attempt)
- favorites {player_id, drill_ids[]}, plans {id, player_id, drill_id, date, completed, coach_assigned}, notifications {id, player_id, message, drill_id, created_at, dismissed}

## Leaderboards
- Individual drill: best score by direction (ties: earliest date first); Pass/Fail drills rank by number of passes.
- Category / Season points: 1 pt per attempt + 2 when beat.
- POST /attempts returns is_pb (beats previous PB; pass_fail: first pass) and is_record (new #1 overall or within submitter's team). Taking #1 from another player creates a dethrone notification for them ("Alert: X just took your #1 spot on DRILL (Overall & Men's Team) with SCORE!"). Frontend polls /notifications every 6s → banner + bell badge + toast + Web Notification.
- Logging a score auto-completes that player's plan items for that drill on that date.

## Endpoints (/api)
GET /today · GET /players · POST /auth/verify · POST /auth/coach · GET /drills · GET /drills/{id}/context?player_id (pb, record) · POST /attempts · POST /stats · GET /feed · GET /leaderboard?mode=drill|category|season&team&drill_id&category(All|...)
GET /favorites/{player_id} · POST /favorites/toggle · GET /plans?player_id&start · POST /plans · PATCH /plans/{id} · DELETE /plans/{id}?player_id&pin (not coach-assigned)
GET /notifications/{player_id} · POST /notifications/{id}/dismiss
Coach (?coach_pin=9999): GET/POST /coach/players, PATCH/DELETE /coach/players/{id}, POST /coach/drills, PATCH /coach/drills/{id}, POST /coach/plans {target: player id | team, drill_id, date}, GET /coach/export.csv

## Frontend features
- Drills: pills All / ★ Favorites / Putting / Full Swing / Short Game, search, Surprise Me 🎲 (shuffle overlay → opens modal), My Starred Drills strip, gold star on cards + modal.
- Modal: auto-start countdown for drills with timer_minutes (Impossible 30, RaRa 45, Hell 60, 5 Drives 20 + Record Completion Time), Pause/Reset, beep + vibrate at 0:00. Line Test 20-club stepper with running total; 30 for 90 target generator + Total/Projected Pace (green ≤90, red >90). Speech pace update at shot 16/20 and 24/30.
- Celebrations: PB → fireworks + "NEW PERSONAL BEST!"; record → fireworks + air horn + cheering (Web Audio). Header mute toggle (localStorage cg-muted) silences audio + speech.
- Remember Me: localStorage cg-device-player {id,name,team,pin}; header Select Player / Switch Player.

## Seed (backend/seed.py, idempotent)
Real roster: 23 players — Men's 12 (PINs 1001–1012, Andrew DiBitetto … Coltrane Mittag), Women's 11 (PINs 1016–1026, Aimee Neff … Helen Yeung). Placeholder players 1013–1015, 1027–1030 are inactive (soft-hidden). 37 drills (25 Putting, 9 Full Swing, 3 Short Game) exactly as user specified. NO sample attempts (user request).

## Security & corrections (added)
- PIN lockout: 5 wrong PINs per key (player:{id} or coach) → 429 locked 5 min (collection pin_failures). Wrong PIN detail: "Incorrect PIN — N tries left".
- Coach PIN stored in settings {key: coach_pin}; default env COACH_PIN or 9999. Change via Coach Admin > More > Change Coach PIN (POST /coach/pin?coach_pin=current {new_pin}).
- Delete mistyped score: My Stats history trash icon → POST /attempts/{id}/delete {player_id, pin (owner or coach)}; soft delete (deleted: true), hidden from stats/leaderboards/feed/export.
- Practice Pulse: Coach Admin > Pulse — GET /coach/pulse?coach_pin&start (Monday) → per-player coach-assigned done/overdue, own plan, drills logged, days practiced, last practice, status behind/on_track/no_assignments.
- Startup runs seed_defaults() + one-time migrations (settings migration:*), e.g. RaRa timer 45.
- Score Edit History: deletions store deleted_by (player|coach) + deleted_at. Coach Admin > More > Score Edit History: GET /coach/deleted-scores?coach_pin, POST /coach/attempts/{id}/restore?coach_pin.
- Season Recap ("Wrapped"): My Stats > Season Recap button → full-screen story slides (auto-advance 5.5s, tap right/left) + summary share card (Web Share or clipboard). POST /recap {player_id, pin (player or coach)} → totals, days, longest streak, PBs, goals beaten, go-to drill, top category, busiest weekday, #1 leaderboards held, season rank/points.
- Coach PIN can't equal an active player's PIN and vice versa (422). Startup awaits seed_defaults()+migrations before serving. My Stats resets unlocked override on Switch Player.

## Seasons (coach-managed date ranges)
- `seasons` collection {id, name, start, end, archived}. Coach Admin → More → Seasons: add/edit/remove (remove = soft archive; scores never touched). Overlapping seasons rejected (422).
- GET /api/seasons → {seasons, current_id}. Current = season containing today (server date), else most recently started, else none (= all time).
- Leaderboards (`season=current|all|<id>`) and Season Recap (`season_id`) default to the current season; pickers on Leaderboards and My Stats (hidden when no seasons exist).

## Coach nudges
- Practice Pulse: "Nudge All N Falling Behind" + per-player "Nudge". POST /api/coach/nudge?coach_pin {start, player_ids[] (empty = all behind)} → {sent, skipped}.
- Sends an in-app notification (kind "nudge") listing overdue coach-assigned drills; 1-hour cooldown per player per week. Pulse rows show "Reminder sent X ago" (nudged_at). Player sees a blue "Coach Reminder" banner + toast (+ browser notification if allowed).

## My Stats views
- Tabs: Overview (tiles + practice volume by category, goal hit-rate line, category donut, busiest weekdays), By Drill (progression chart + sortable history table), Summary (per-drill table: tries, best, average, latest, goal-hit %; tap drill → By Drill), All Scores (every score, category chips, paginated).
- Each tab has its own date filter: Last Week / Last Month / Last 6 Months / Last Year / All Time / Custom (from–to). Filtering is client-side from /api/stats; "today" comes from /api/today.

## Private PINs, headshots, challenges (latest)
- Player.pin_set (False = starting/coach-reset PIN). A starting PIN only unlocks POST /api/auth/verify and /api/auth/set-pin; every other player action returns 428 "Choose your private PIN first". Frontend forces the "Choose Your Private PIN" dialog on sign-in, on remembered devices, and on a 428 from score entry. New PIN can't be the current one, any starting PIN 1001–1030, or the coach PIN. Coach roster hides private PINs ("Private PIN ✓"); "Reset PIN" sets a temporary PIN (pin_set False).
- Headshots: Emergent Object Storage (backend/storage.py). POST /api/players/{id}/photo (multipart file + pin or coach_pin; jpg/png/webp ≤5MB, client compresses to 512px JPEG). GET /api/players/{id}/photo (versioned URL, long cache). photo_url on Player, AttemptView, LeaderRow → leaderboards, feed, recap, pickers. Players upload via header name → My Profile (also Change PIN); coach via roster camera button.
- Challenges: after logging a score the modal shows "Challenge a teammate" (same team only). POST /api/challenges {player_id, pin, attempt_id, target_ids} → notification kind "challenge". When the target later logs a better score on that drill, the challenger gets "X beat your challenge…". Gold "Challenge!" banner.
- Leaderboards default to the signed-in player's own team; "All Players" shows everyone.
- Seasons set: Fall 2026 (Aug 15–Dec 12, 2026), Spring 2027 (Jan 1–Jun 1, 2027).

## Alumni team, challenge scoreboard, rematch
- Teams: "Men's Team", "Women's Team", "Alumni" (Keaton Vo 1031, Maxwell Ford 1032, Austin Greaser 1033 — starting PINs). All team filters (leaderboard, pulse, roster, player picker) show All / Men's / Women's / Alumni. Coach can assign plans to "Entire Alumni". Alumni challenge only Alumni.
- Challenges have a 7-day window. Scoreboard GET /api/challenges/scoreboard?team= → rows {wins, losses, pending}: target beats it = target win / challenger loss; unbeaten after 7 days = challenger win / target loss; otherwise pending. Shown as Leaderboards → "Challenges" mode (season picker hidden there).
- "Beat your challenge" notifications carry challenge_id + action "rematch". POST /api/challenges/{id}/rematch {player_id, pin} (only the beaten challenger, once → 409 after) creates a new challenge from the winner to the beaten player at the winner's score and alerts the winner. Rematch button in the alert banner and the bell list.

## Badges & Transferable Crowns (routers/badges.py, components/golf/Badges.tsx)
- Live crowns (current season, recomputed on read): Flatstick Royalty = most #1 spots on Putting drills; BMW Badge = most #1 on Full Swing (excl. wedge drills); Wedge Sniper = most #1 on Short Game + "Wedge Windows on Quad" + "30 for 90 on Quad"; Program #1 = #1 in Season Points. Ties → more #1 spots overall, then name.
- Permanent badges (player_badges, unique player+badge+tier): Iron Tar Heel bronze/silver/gold at 7/14/30-day streaks; Coach's Pet = all coach-assigned drills in a Mon–Sun week completed (checked on score log + plan check-off); Cold Blooded = goal beaten on the first logged attempt of the day; Giant Slayer = dethroned a #1 (overall or team).
- GET /api/badges → {crowns[], earned[]}. POST /api/attempts returns new_badges[] → "BADGE UNLOCKED!" celebration + gold banner in the post-score panel.
- UI: My Stats "Badges & Crowns" trophy case (locked = muted, tap for how-to-unlock); up to 2 pills next to names on leaderboard rows and feed cards.
- Challenges: Alumni may challenge anyone; Men's / Women's players only their own team. Must strictly beat the score; pass/fail — a pass only beats a fail (pass vs pass is not a win; unbeaten after 7 days = challenger win).
- Season points: 1 per drill (no goal bonus).
- Feed celebration posts: `feed_events` {player_id, kind badge|crown, key, label, detail, created_at} written when a badge unlocks / crown changes hands ("Took it from X"). GET /api/feed returns `events` bucketed into the page's time window; Team Feed merges them by time as gold "Badge Unlocked" / "Crown Captured" cards.
- Slacker (temporary negative badge, orange #C2410C, Snail icon): live from last logged drill date — more than 14 days ago (server date) → shown; logging any drill clears it. Players who have never logged are not flagged. GET /api/badges `slackers[]` {player_id, days}. Not counted in the 8 collectibles; shown as a warning strip in the trophy case.
- Leaderboard rows + podium show every held achievement as small round icons (AchievementIcons, hover/long-press title); feed cards keep up to 2 labelled pills.
- Header logo: user-supplied NC logo (public asset URL in AppShell LOGO_URL) on a white tile; CSS brightness + multiply hides the checkerboard baked into the JPG. PWA icons unchanged.
- Leaderboards: 'By Season | By Dates' toggle. By Dates = Last Week/Month/6 Months/Year/All Time/Custom from–to (DateRangeFilter); GET /api/leaderboard accepts start/end (YYYY-MM-DD, inclusive) which override season.

## Supabase mode (browser talks to Supabase directly) — user's explicit choice
- frontend/.env: VITE_SUPABASE_URL (project URL) + VITE_SUPABASE_ANON_KEY (collected via secrets card). When both are set, src/lib/api.ts routes every /api call to src/lib/localApi.ts (TypeScript port of all backend routes on Supabase tables); when missing, the app falls back to the FastAPI backend.
- Schema + seed SQL: /app/supabase/schema.sql (players, drills, scores, favorites, practice_plans, dethrone_alerts [all alerts], settings, pin_failures, seasons, challenges, player_badges, feed_events). RLS on with a public read/write policy for anon — user accepted that PINs are readable and data writable by anyone with the anon key.
- Headshots in Supabase mode are stored as compressed JPEG data URLs in players.photo_url (no storage bucket). CSV export generated in the browser.
- Existing MongoDB data is NOT migrated (no real scores existed at switch time); roster, drills, seasons, coach PIN are seeded by the SQL.
- Live updates: src/lib/realtime.ts (useRealtimeSync in AppShell) subscribes to Supabase Realtime postgres_changes on scores, dethrone_alerts, feed_events, player_badges, challenges, practice_plans, players and invalidates the matching TanStack Query keys (batched 250 ms). Requires /app/supabase/realtime.sql (adds tables to the supabase_realtime publication). Polling (alerts 6 s, feed 30 s) stays as a fallback. Feed header shows LIVE when the channel is subscribed, AUTO-REFRESH otherwise.

## 21 (Short Game head-to-head)
- Drill id "21", Short Game, pass_fail (win = pass), tool "h2h" (seeded by /app/supabase/h2h.sql, which also creates h2h_matches {id, drill_id, date, created_at, recorded_by, winners[], losers[]} + RLS + realtime).
- Opening 21 shows H2HForm (components/golf/HeadToHead.tsx): signed-in recorder is a winner; mark teammates W (team comp) and losers L; 2–4 players. POST /api/h2h (localApi) runs the recorder's score through the normal logAttempt flow (PIN, records, badges, crowns, challenges) and inserts win/loss score rows for everyone else + an h2h_matches row.
- Records: GET /api/h2h/records?team&season|start&end → Leaderboards "21 Head-to-Head" mode (W, L, Win%); GET /api/h2h/player/{id} → My Stats "21 Head-to-Head" card (total W–L + per-opponent). The 21 drill leaderboard ranks by total wins (pass count).
- 21 Champion crown (twenty_one_champ, Medal icon): most 21 wins (passed scores on tool "h2h" drills) in the current season; tie → earliest to reach the count. 9 achievements total in the trophy case.
- Each saved 21 result posts ONE feed_events row (kind "match", label "A and B beat C and D") shown as a blue "21 Result" card; the per-player 21 score rows are excluded from the feed list. logH2H probes h2h_matches first and fails cleanly (503) if h2h.sql hasn't been run.
- Drill "21" was inserted directly into Supabase drills (id "21", Short Game, tool h2h) — h2h.sql still needed for the h2h_matches table.
- iOS Home-Screen PWA: index.html has viewport-fit=cover + black-translucent; header navy layer pads by env(safe-area-inset-top) (+left/right), bottom nav by safe-area bottom/left/right, main content bottom padding adds the bottom inset, Season Recap overlay pads top/bottom.
- supabase/schema.sql now seeds every player with their starting PIN + pin_set false (Noah Goldman fixed to 1002) and includes the 21 drill + h2h_matches table (same as h2h.sql) so a fresh setup needs one script. 21 results also tick off other participants' same-day planned/assigned 21 and check their Coach's Pet.
- Leaderboards opens on Season Points (listed first). Above the Season Points podium, a "This Week's Points Leader" banner (components/golf/WeeklyLeader.tsx) shows the top scorer(s) Monday→today for the selected team filter (1 pt per drill, ties shown together, empty state when nobody has completed a drill this week). Uses the same /leaderboard?mode=season&start&end query.
- Season windows for counting (leaderboards, crowns, recap, 21 records): a season's scores run from its start until the day before the next season starts (latest season: open-ended), so off-season practice counts toward the season that just ended. Displayed season dates are unchanged. (localApi.ts listSeasons → count_end, used by inSeason.)
- Challenges settle on the challenged player's NEXT score for that drill (Supabase localApi.logAttempt): strictly better → status "beaten" (challenged wins, challenger gets a Rematch alert); tie/worse → status "defended" (challenger wins immediately, gets a "You defended your challenge!" alert). Uses existing beaten_at / beaten_score / beaten_attempt_id columns (no new SQL); settle is conditional on status still "open". Unplayed after 7 days → challenger win (unchanged). The challenged player's incoming alert is auto-dismissed once settled.
- GET /challenges/incoming/{player_id} (localApi) → IncomingChallenge[] (open, < 7 days). Shown on Leaders → Challenges between the rules box and the W/L/Open table, each with a Carolina Blue "Play Drill Now" button. The same button appears on incoming-challenge alerts in the top banner and the bell drawer (alerts with action "play", or legacy challenge alerts with no challenge link). All open one app-wide ScoreEntryDialog via lib/golf playDrill(drillId) / AppShell PlayDrillDialog. Score submit invalidates challenge-board, challenges-incoming and notifications.
- Note: the FastAPI/Mongo fallback (backend/routers) was not updated for "defended"/incoming; the live app runs on Supabase.
- Men's Power Rankings rounds are shared (no localStorage): GET /api/power-rounds (public → {rounds}; seeds INITIAL_POWER_ROUNDS on first read) and POST /api/coach/power-rounds?coach_pin {rounds} (replaces the whole array). FastAPI stores them in Mongo settings {key: "power_rounds", value: [...]} (seed: backend/data/initial_power_rounds.json, 33 rounds); Supabase mode (localApi) stores JSON text in settings key "power_rounds" (no new SQL). Frontend: usePowerRounds / useSavePowerRounds in lib/powerRankings.ts (query key ["power-rounds"], 30 s refetch; falls back to INITIAL_POWER_ROUNDS when offline). Coach Admin → More: add/edit/delete/CSV upload/Reset all save through the mutation.
- Phone push (OneSignal Web Push v16, user's own OneSignal app 9b0d6f39-…, public App ID in src/lib/onesignal.ts). One root service worker public/OneSignalSDKWorker.js = OneSignal SW + importScripts('/sw.js') (offline shell); main.tsx registers it. usePushIdentity (AppShell) → OneSignal.login(players.id) / logout on switch. PushBanner (top of every page for a signed-in player) → iOS Home Screen steps, or "Enable Phone Notifications" (Notifications.requestPermission); hides when granted/unsupported/dismissed. OneSignal only initialises on the Site URL configured in OneSignal (preview hides the banner).
- localApi queuePush(target, title, message) inserts into push_queue (insert-only RLS, supabase/push.sql) for: new drill ("ALL"), #1 dethrone (victim), new challenge (to_id), challenge beaten/defended (from_id). Failures are logged and never block the action. DB Webhook on INSERT → Edge Function supabase/functions/send-push (secrets ONESIGNAL_APP_ID, ONESIGNAL_REST_API_KEY, PUSH_WEBHOOK_SECRET; header x-push-webhook-secret; deployed --no-verify-jwt) → POST api.onesignal.com/notifications (include_aliases.external_id or included_segments ["Total Subscriptions"], idempotency_key = row id). frontend/vercel.json serves the workers as JS, SPA rewrite excludes them.
