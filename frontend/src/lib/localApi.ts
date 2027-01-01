/* Browser-side "server": the same /api routes the app already calls, implemented directly on Supabase.
   Ported 1:1 from backend/routers/*.py so every tab keeps its rules (PIN checks, lockouts, badges, crowns,
   challenges, nudges, seasons). Supabase tables are public read/write (anon key) by the owner's choice. */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from "./supabase";
import { ApiError } from "./api";
import { INITIAL_POWER_ROUNDS } from "./powerRankings";
import { INITIAL_DRILL_345_STATE } from "./drill345";

type R = Record<string, any>;
type Q = any;
const TZ = "America/New_York";
const MAX_FAILS = 5;
const LOCK_MINUTES = 5;
const CHALLENGE_DAYS = 7;
const NUDGE_COOLDOWN_MS = 60 * 60 * 1000;
const SLACKER_DAYS = 10;
const SLACKER_RESET_DATE = "2027-01-05";
const DEFAULT_PINS = new Set(Array.from({ length: 40 }, (_, i) => String(1001 + i)));
const TEAMS = ["Men's Team", "Women's Team", "Alumni"];
const CROWNS: Record<string, string> = {
  flatstick_royalty: "Flatstick Royalty", bmw_badge: "BMW Badge", wedge_sniper: "Wedge Sniper", program_one: "Program #1",
  twenty_one_champ: "21 Champion",
};
const BADGES: Record<string, string> = { iron_tar_heel: "Iron Tar Heel", coachs_pet: "Coach's Pet", cold_blooded: "Cold Blooded", giant_slayer: "Giant Slayer" };
const WEDGE_DRILLS = new Set(["Wedge Windows on Quad", "30 for 90 on Quad"]);
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// ---------------- helpers ----------------
function fail(status: number, detail: string): never {
  throw new ApiError(status, { detail });
}
function db() {
  if (!supabase) fail(503, "Supabase is not configured");
  return supabase;
}
function dbErr(e: { message: string }): never {
  fail(502, `Database error: ${e.message}`);
}
async function rows(table: string, build?: (q: Q) => Q, cols = "*"): Promise<R[]> {
  const out: R[] = [];
  for (let from = 0; ; from += 1000) {
    let q: Q = db().from(table).select(cols);
    if (build) q = build(q);
    const { data, error } = await q.range(from, from + 999);
    if (error) dbErr(error);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}
async function one(table: string, build: (q: Q) => Q): Promise<R | null> {
  const { data, error } = await build(db().from(table).select("*")).limit(1);
  if (error) dbErr(error);
  return data?.[0] ?? null;
}
async function insert(table: string, row: R | R[]) {
  const { error } = await db().from(table).insert(row);
  if (error) dbErr(error);
}
/** Queue a phone push (OneSignal via the Supabase "send-push" Edge Function, fired by a DB webhook on insert).
 *  target = a players.id (= the player's OneSignal External ID) or "ALL". Never blocks or fails the action itself. */
async function queuePush(target: string, title: string, message: string) {
  try {
    const { error } = await db().from("push_queue").insert({ id: uuid(), target_player_id: target, title, message, created_at: nowIso() });
    if (error) console.warn("push_queue:", error.message);
  } catch (e) {
    console.warn("push_queue:", e);
  }
}
async function update(table: string, patch: R, build: (q: Q) => Q): Promise<R[]> {
  const { data, error } = await build(db().from(table).update(patch)).select();
  if (error) dbErr(error);
  return data ?? [];
}
async function upsert(table: string, row: R, onConflict: string) {
  const { error } = await db().from(table).upsert(row, { onConflict });
  if (error) dbErr(error);
}
const uuid = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const weekdayIdx = (iso: string) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;
const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const validDate = (s: unknown) => (isDate(s) ? s : fail(422, "date must be YYYY-MM-DD"));
const ts = (s: string) => Date.parse(s);
const better = (dir: string, a: number, b: number) => (dir === "lower" ? a < b : a > b);
const publicPlayer = (p: R) => {
  const { pin: _pin, created_at: _c, ...rest } = p;
  return rest;
};
const coachView = (p: R) => ({ ...publicPlayer(p), pin: p.pin_set ? "" : p.pin });
const cleanDrill = (d: R) => {
  const { sort_order: _o, ...rest } = d;
  return rest;
};

function fmtScore(score: number, d: R) {
  const g = (n: number) => String(Number(n.toFixed(4)));
  if (d.scoring_type === "pass_fail") return score >= 1 ? "a PASS" : "a FAIL";
  if (d.scoring_type === "time") return `${Math.floor(score / 60)}:${String(Math.round(score % 60)).padStart(2, "0")}`;
  if (d.scoring_type === "par") return score === 0 ? "Even" : score > 0 ? `+${g(score)}` : g(score);
  return `${g(score)} ${d.unit ?? ""}`.trim();
}

async function lookups() {
  const [ps, ds] = await Promise.all([rows("players"), rows("drills")]);
  return { players: new Map(ps.map((p) => [p.id, p])), drills: new Map(ds.map((d) => [d.id, d])) };
}
type Lookups = Awaited<ReturnType<typeof lookups>>;
const activeIds = (players: Lookups["players"], team = "all") =>
  new Set([...players.values()].filter((p) => p.active && (team === "all" || p.team === team)).map((p) => p.id));

const liveScores = (build?: (q: Q) => Q, cols = "*") =>
  rows("scores", (q) => { const b = q.eq("deleted", false).order("created_at", { ascending: true }); return build ? build(b) : b; }, cols);

function toView(a: R, { players, drills }: Lookups): R | null {
  const p = players.get(a.player_id), d = drills.get(a.drill_id);
  if (!p || !d) return null;
  return {
    ...a, player_name: p.name, team: p.team, drill_name: d.name, category: d.category, scoring_type: d.scoring_type,
    direction: d.direction, goal_type: d.goal_type ?? "value", unit: d.unit, benchmark: d.benchmark, photo_url: p.photo_url ?? null,
    is_pb: false, is_record: false, new_badges: [] as string[],
  };
}

function aggregate(docs: R[], d: R) {
  const agg = new Map<string, { value: number; date: string; count: number }>();
  const pass = d.scoring_type === "pass_fail";
  for (const a of docs) {
    const cur = agg.get(a.player_id);
    if (pass) {
      const c = cur ?? { value: 0, date: a.date, count: 0 };
      c.count += 1;
      if (a.passed) { c.value += 1; c.date = a.date; }
      agg.set(a.player_id, c);
    } else if (!cur) agg.set(a.player_id, { value: a.score, date: a.date, count: 1 });
    else {
      cur.count += 1;
      if (better(d.direction, a.score, cur.value)) { cur.value = a.score; cur.date = a.date; }
    }
  }
  return agg;
}
function ranked(agg: ReturnType<typeof aggregate>, dir: string, pass: boolean, allowed: Set<string>) {
  const sign = dir === "lower" && !pass ? 1 : -1;
  return [...agg.entries()]
    .filter(([pid, v]) => allowed.has(pid) && (!pass || v.value > 0))
    .sort((a, b) => sign * (a[1].value - b[1].value) || a[1].date.localeCompare(b[1].date));
}

// ---------------- PINs ----------------
async function coachPin() {
  return (await one("settings", (q) => q.eq("key", "coach_pin")))?.value ?? "9999";
}
async function guard(key: string) {
  const d = await one("pin_failures", (q) => q.eq("key", key));
  if (d?.locked_until && ts(d.locked_until) > Date.now()) {
    const mins = Math.max(1, Math.ceil((ts(d.locked_until) - Date.now()) / 60000));
    fail(429, `Too many wrong PINs. Locked — try again in ${mins} min.`);
  }
}
async function failPin(key: string, status: number): Promise<never> {
  const d = await one("pin_failures", (q) => q.eq("key", key));
  const count = (d?.count ?? 0) + 1;
  if (count >= MAX_FAILS) {
    await upsert("pin_failures", { key, count: 0, locked_until: new Date(Date.now() + LOCK_MINUTES * 60000).toISOString() }, "key");
    fail(429, `Too many wrong PINs. Locked for ${LOCK_MINUTES} min.`);
  }
  await upsert("pin_failures", { key, count, locked_until: d?.locked_until ?? null }, "key");
  const left = MAX_FAILS - count;
  fail(status, `Incorrect PIN — ${left} ${left === 1 ? "try" : "tries"} left`);
}
const okPin = (key: string) => update("pin_failures", { count: 0 }, (q) => q.eq("key", key).gt("count", 0));

async function requireCoach(pin: unknown) {
  await guard("coach");
  if (pin !== (await coachPin())) await failPin("coach", 403);
  await okPin("coach");
}
async function checkPlayer(playerId: unknown, pin: unknown, opts: { allowCoach?: boolean; setupOk?: boolean } = {}) {
  const p = await one("players", (q) => q.eq("id", String(playerId)).eq("active", true));
  if (!p) fail(404, "Player not found");
  const key = `player:${p.id}`;
  await guard(key);
  const own = p.pin === pin;
  if (!own && !(opts.allowCoach && pin === (await coachPin()))) await failPin(key, 401);
  await okPin(key);
  if (own && !p.pin_set && !opts.setupOk) fail(428, "Choose your private PIN first");
  return p;
}
const isPin = (s: unknown) => typeof s === "string" && /^\d{4}$/.test(s);

// ---------------- seasons ----------------
const dayBefore = (d: string) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10); };
/** Seasons newest-first. Each gets `count_end`: off-season practice (after a season ends, before the next starts)
 *  still counts toward the season that just ended, so no logged drill falls into a gap and vanishes from the boards. */
async function listSeasons() {
  const list = (await rows("seasons", (q) => q.eq("archived", false))).sort((a, b) => b.start.localeCompare(a.start));
  list.forEach((s, i) => {
    const next = list[i - 1]; // newer season (list is newest-first)
    s.count_end = next ? (dayBefore(next.start) < s.end ? s.end : dayBefore(next.start)) : "9999-12-31";
  });
  return list;
}
function pickCurrent(seasons: R[], t: string) {
  const live = seasons.filter((s) => s.start <= t && t <= s.end);
  if (live.length) return live[0];
  return seasons.filter((s) => s.start <= t).sort((a, b) => b.start.localeCompare(a.start))[0] ?? null;
}
async function resolveSeason(id: unknown): Promise<R | null> {
  if (id === "all") return null;
  if (id && id !== "current") {
    const s = (await listSeasons()).find((x) => x.id === String(id));
    return s ?? fail(404, "Season not found");
  }
  return pickCurrent(await listSeasons(), today());
}
const inSeason = (s: R | null) => (a: R) => !s || (a.date >= s.start && a.date <= (s.count_end ?? s.end));
const seasonOut = (s: R | null) => (s ? { id: s.id, name: s.name, start: s.start, end: s.end, archived: !!s.archived } : null);
async function validateSeason(b: R, excludeId?: string) {
  if (!b?.name?.trim() || b.name.length > 40) fail(422, "Season name is required (max 40 characters)");
  if (!isDate(b.start) || !isDate(b.end)) fail(422, "Dates must be valid YYYY-MM-DD");
  if (b.start > b.end) fail(422, "Season end must be on or after its start");
  for (const o of await listSeasons()) if (o.id !== excludeId && o.start <= b.end && b.start <= o.end) fail(422, `Dates overlap with “${o.name}”`);
}

// ---------------- badges & crowns ----------------
function computeCrowns(docs: R[], L: Lookups) {
  const active = activeIds(L.players);
  const byDrill = new Map<string, R[]>();
  for (const a of docs) byDrill.set(a.drill_id, [...(byDrill.get(a.drill_id) ?? []), a]);
  const putting = new Map<string, number>(), full = new Map<string, number>(), wedge = new Map<string, number>(), total = new Map<string, number>();
  const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const [did, list] of byDrill) {
    const d = L.drills.get(did);
    if (!d) continue;
    const top = ranked(aggregate(list, d), d.direction, d.scoring_type === "pass_fail", active);
    if (!top.length) continue;
    const pid = top[0][0];
    bump(total, pid);
    if (d.category === "Putting") bump(putting, pid);
    if (d.category === "Full Swing" && !WEDGE_DRILLS.has(d.name)) bump(full, pid);
    if (d.category === "Short Game" || WEDGE_DRILLS.has(d.name)) bump(wedge, pid);
  }
  const leader = (m: Map<string, number>): [string | null, number] => {
    const best = [...m.keys()].sort((a, b) => (m.get(b)! - m.get(a)!) || ((total.get(b) ?? 0) - (total.get(a) ?? 0)) || L.players.get(a)!.name.localeCompare(L.players.get(b)!.name))[0];
    return best ? [best, m.get(best)!] : [null, 0];
  };
  const points = new Map<string, number>(), last = new Map<string, string>();
  for (const a of docs) {
    if (!active.has(a.player_id) || !L.drills.has(a.drill_id)) continue;
    bump(points, a.player_id);
    if (!last.has(a.player_id) || a.date > last.get(a.player_id)!) last.set(a.player_id, a.date);
  }
  const prog = [...points.keys()].sort((a, b) => (points.get(b)! - points.get(a)!) || last.get(a)!.localeCompare(last.get(b)!))[0] ?? null;
  // 21 Champion: most 21 wins (passed h2h-drill scores) this season; tie → earliest to reach it.
  const wins21 = new Map<string, number>(), reached = new Map<string, string>();
  for (const a of docs) {
    if (!a.passed || !active.has(a.player_id) || L.drills.get(a.drill_id)?.tool !== "h2h") continue;
    bump(wins21, a.player_id);
    reached.set(a.player_id, a.created_at);
  }
  const champ = [...wins21.keys()].sort((a, b) => (wins21.get(b)! - wins21.get(a)!) || ts(reached.get(a)!) - ts(reached.get(b)!))[0] ?? null;
  return {
    flatstick_royalty: leader(putting), bmw_badge: leader(full), wedge_sniper: leader(wedge),
    program_one: [prog, prog ? points.get(prog)! : 0] as [string | null, number],
    twenty_one_champ: [champ, champ ? wins21.get(champ)! : 0] as [string | null, number],
  } as Record<string, [string | null, number]>;
}
async function award(pid: string, badge: string, tier: string | null = null) {
  const { data, error } = await db().from("player_badges")
    .upsert({ player_id: pid, badge, tier: tier ?? "", earned_at: nowIso() }, { onConflict: "player_id,badge,tier", ignoreDuplicates: true })
    .select();
  if (error) dbErr(error);
  return (data ?? []).length > 0;
}
const label = (badge: string, tier: string | null) => (tier ? `${BADGES[badge]} · ${tier[0].toUpperCase()}${tier.slice(1)}` : BADGES[badge]);
const postEvent = (pid: string, kind: string, key: string, lbl: string, detail: string | null) =>
  insert("feed_events", { id: uuid(), player_id: pid, kind, key, label: lbl, detail, created_at: nowIso() });

async function checkCoachsPet(pid: string, day: string) {
  const start = addDays(day, -weekdayIdx(day));
  const plans = await rows("practice_plans", (q) => q.eq("player_id", pid).eq("coach_assigned", true).gte("date", start).lte("date", addDays(start, 6)));
  if (plans.length && plans.every((p) => p.completed) && (await award(pid, "coachs_pet"))) {
    await postEvent(pid, "badge", "coachs_pet", label("coachs_pet", null), `Finished all ${plans.length} coach-assigned drills for the week`);
    return [label("coachs_pet", null)];
  }
  return [];
}

// ---------------- endpoints ----------------
async function logAttempt(b: R) {
  const p = await checkPlayer(b.player_id, b.pin);
  const L = await lookups();
  const d = L.drills.get(b.drill_id);
  if (!d || d.archived) fail(404, "Drill not found");
  if (typeof b.score !== "number" || !Number.isFinite(b.score)) fail(422, "score must be a number");
  const all = await liveScores();
  const history = all.filter((a) => a.drill_id === d.id);
  const pass = d.scoring_type === "pass_fail";
  const score = pass ? (b.score >= 1 ? 1 : 0) : b.score;
  const passed = pass ? score >= 1 : null;
  const mine = history.filter((a) => a.player_id === p.id);
  let isPb: boolean;
  if (pass) isPb = !!passed && !mine.some((a) => a.passed);
  else {
    const prev = mine.map((a) => a.score);
    const best = prev.length ? (d.direction === "lower" ? Math.min(...prev) : Math.max(...prev)) : null;
    isPb = best !== null && better(d.direction, score, best);
  }
  const goal = d.goal_type ?? "value";
  const beat = goal === "pass" || pass ? (pass ? !!passed : score >= d.benchmark) : goal === "pb" ? isPb
    : d.direction === "lower" ? score <= d.benchmark : score >= d.benchmark;

  const season = pickCurrent(await listSeasons(), today());
  const crownsBefore = computeCrowns(all.filter(inSeason(season)), L);
  const now = nowIso();
  const att = { id: uuid(), player_id: p.id, drill_id: d.id, score, passed, beat, notes: String(b.notes ?? "").trim(), created_at: now, date: today(), deleted: false };
  await insert("scores", att);

  // leaderboard records + dethrone alerts (overall and team)
  const before = aggregate(history, d), after = aggregate([...history, att], d);
  const active = activeIds(L.players), team = activeIds(L.players, p.team);
  let isRecord = false;
  const dethroned = new Map<string, string[]>();
  for (const [lbl, allowed] of [["Overall", active], [p.team, team]] as const) {
    const bR = ranked(before, d.direction, pass, allowed), aR = ranked(after, d.direction, pass, allowed);
    if (aR.length && aR[0][0] === p.id) {
      if (!bR.length || bR[0][0] !== p.id || better(pass ? "higher" : d.direction, aR[0][1].value, bR[0][1].value)) isRecord = true;
      if (bR.length && bR[0][0] !== p.id) dethroned.set(bR[0][0], [...(dethroned.get(bR[0][0]) ?? []), lbl]);
    }
  }
  for (const [victim, scopes] of dethroned) {
    await insert("dethrone_alerts", { id: uuid(), player_id: victim, kind: "dethrone", drill_id: d.id, created_at: now, dismissed: false,
      message: `Alert: ${p.name} just took your #1 spot on ${d.name} (${scopes.join(" & ")}) with ${fmtScore(score, d)}!` });
    await queuePush(victim, "Leaderboard Alert!", `${p.name} just took your #1 spot on ${d.name}!`);
  }
  await update("practice_plans", { completed: true }, (q) => q.eq("player_id", p.id).eq("drill_id", d.id).eq("date", att.date).eq("completed", false));

  // Open challenges on this drill are settled by the challenged player's next attempt:
  // strictly better → "beaten" (their win); tie or worse → "defended" (challenger's win). Pass only beats fail.
  const cutoff = new Date(Date.now() - CHALLENGE_DAYS * 86400000).toISOString();
  for (const ch of await rows("challenges", (q) => q.eq("to_id", p.id).eq("drill_id", d.id).eq("status", "open").gte("created_at", cutoff))) {
    const won = better(pass ? "higher" : d.direction, score, ch.score);
    // only settle it if still open (guards against two devices settling the same challenge)
    const { data: claimed, error } = await db().from("challenges")
      .update({ status: won ? "beaten" : "defended", beaten_at: now, beaten_score: score, beaten_attempt_id: att.id })
      .eq("id", ch.id).eq("status", "open").select("id");
    if (error) dbErr(error);
    if (!claimed?.length) continue;
    // the challenged player's "you've been challenged" alert is done with
    await update("dethrone_alerts", { dismissed: true }, (q) => q.eq("challenge_id", ch.id).eq("player_id", p.id).eq("dismissed", false));
    await insert("dethrone_alerts", won
      ? { id: uuid(), player_id: ch.from_id, kind: "challenge", drill_id: d.id, challenge_id: ch.id, action: "rematch", created_at: now, dismissed: false,
          message: `${p.name} beat your challenge on ${d.name} with ${fmtScore(score, d)} (you set ${fmtScore(ch.score, d)}). Run it back?` }
      : { id: uuid(), player_id: ch.from_id, kind: "challenge", drill_id: d.id, challenge_id: ch.id, action: null, created_at: now, dismissed: false,
          message: `You defended your challenge! ${p.name} posted ${fmtScore(score, d)} on ${d.name} and couldn't beat your ${fmtScore(ch.score, d)}. That's a W.` });
    const sc = (v: number) => fmtScore(v, d).replace(/^a /, "");
    await queuePush(ch.from_id, "Challenge Complete!", `${p.name} finished your ${d.name} challenge (${won
      ? `they beat it: ${sc(score)} vs your ${sc(ch.score)}`
      : `you defended it: they posted ${sc(score)} vs your ${sc(ch.score)}`}).`);
  }

  // badges & crowns
  const fresh: string[] = [];
  const dates = new Set([...all.filter((a) => a.player_id === p.id).map((a) => a.date), att.date]);
  let streak = 0;
  for (let day = att.date; dates.has(day); day = addDays(day, -1)) streak += 1;
  for (const [need, tier] of [[7, "bronze"], [14, "silver"], [30, "gold"]] as const) {
    if (streak >= need && (await award(p.id, "iron_tar_heel", tier))) {
      fresh.push(label("iron_tar_heel", tier));
      await postEvent(p.id, "badge", "iron_tar_heel", fresh[fresh.length - 1], `${need}-day practice streak`);
    }
  }
  if (beat && !all.some((a) => a.player_id === p.id && a.date === att.date) && (await award(p.id, "cold_blooded"))) {
    fresh.push(label("cold_blooded", null));
    await postEvent(p.id, "badge", "cold_blooded", fresh[fresh.length - 1], "Beat the goal on the first drill of the day");
  }
  if (dethroned.size && (await award(p.id, "giant_slayer"))) {
    fresh.push(label("giant_slayer", null));
    await postEvent(p.id, "badge", "giant_slayer", fresh[fresh.length - 1], "Took down a #1 on the leaderboard");
  }
  fresh.push(...(await checkCoachsPet(p.id, att.date)));
  const crownsAfter = computeCrowns([...all, att].filter(inSeason(season)), L);
  for (const [key, lbl] of Object.entries(CROWNS)) {
    const prev = crownsBefore[key][0];
    if (crownsAfter[key][0] === p.id && prev !== p.id) {
      fresh.push(`${lbl} Crown`);
      const prevName = prev ? L.players.get(prev)?.name : null;
      await postEvent(p.id, "crown", key, `${lbl} Crown`, prevName ? `Took it from ${prevName}` : "First to claim it this season");
    }
  }
  const view = toView(att, L)!;
  return { ...view, is_pb: isPb, is_record: isRecord, new_badges: fresh };
}

async function stats(b: R) {
  const p = await checkPlayer(b.player_id, b.pin, { allowCoach: true });
  const L = await lookups();
  const views = (await liveScores((q) => q.eq("player_id", p.id))).map((a) => toView(a, L)).filter((v): v is NonNullable<typeof v> => !!v);
  const best = new Map<string, R>();
  let pbs = 0;
  for (const v of views) {
    if (v.scoring_type === "pass_fail") {
      if (v.passed && !best.has(v.drill_id)) { best.set(v.drill_id, v); pbs += 1; }
      continue;
    }
    const cur = best.get(v.drill_id);
    if (!cur) best.set(v.drill_id, v);
    else if (better(v.direction, v.score, cur.score)) { best.set(v.drill_id, v); pbs += 1; }
  }
  for (const v of best.values()) v.is_pb = true;
  const dates = new Set(views.map((v) => v.date));
  let day = today();
  if (!dates.has(day)) day = addDays(day, -1);
  let streak = 0;
  for (; dates.has(day); day = addDays(day, -1)) streak += 1;
  return { player: publicPlayer(p), total: views.length, pbs, streak, attempts: views.reverse() };
}

async function feed(qs: URLSearchParams) {
  const offset = Number(qs.get("offset") ?? 0), limit = Math.min(Number(qs.get("limit") ?? 15), 50);
  const L = await lookups();
  const start = Math.max(offset - 1, 0);
  const h2hIds = [...L.drills.values()].filter((d) => d.tool === "h2h").map((d) => d.id);
  let fq: Q = db().from("scores").select("*").eq("deleted", false);
  if (h2hIds.length) fq = fq.not("drill_id", "in", `(${h2hIds.map((i) => `"${i}"`).join(",")})`);
  const { data, error } = await fq.order("created_at", { ascending: false }).range(start, start + limit + (offset > 0 ? 1 : 0));
  if (error) dbErr(error);
  const docs = data ?? [];
  const prev = offset > 0 ? docs[0] : null;
  let page = offset > 0 ? docs.slice(1) : docs;
  const hasMore = page.length > limit;
  page = page.slice(0, limit);
  const items = page.map((a: R) => toView(a, L)).filter(Boolean);
  let events: R[] = [];
  if (page.length || !offset) {
    let q: Q = db().from("feed_events").select("*").order("created_at", { ascending: false }).limit(50);
    if (prev) q = q.lt("created_at", prev.created_at);
    if (hasMore && page.length) q = q.gte("created_at", page[page.length - 1].created_at);
    const { data: ev, error: e2 } = await q;
    if (e2) dbErr(e2);
    events = (ev ?? []).flatMap((e: R) => {
      const pl = L.players.get(e.player_id);
      return pl?.active ? [{ ...e, player_name: pl.name, team: pl.team, photo_url: pl.photo_url ?? null }] : [];
    });
  }
  return { items, events, has_more: hasMore };
}

async function leaderboard(qs: URLSearchParams) {
  const mode = qs.get("mode") ?? "drill", team = qs.get("team") ?? "all";
  const L = await lookups();
  const active = activeIds(L.players, team);
  const start = qs.get("start"), end = qs.get("end");
  let within: (a: R) => boolean;
  if (start || end) {
    if ((start && !isDate(start)) || (end && !isDate(end))) fail(422, "Dates must be YYYY-MM-DD");
    within = (a) => (!start || a.date >= start) && (!end || a.date <= end);
  } else within = inSeason(await resolveSeason(qs.get("season")));
  let docs = (await liveScores()).filter((a) => active.has(a.player_id) && within(a));
  let order: [string, { value: number; date: string; count: number }][];
  if (mode === "drill") {
    const d = L.drills.get(qs.get("drill_id") ?? "");
    if (!d) fail(422, "drill_id required");
    docs = docs.filter((a) => a.drill_id === d.id);
    order = ranked(aggregate(docs, d), d.direction, d.scoring_type === "pass_fail", active);
  } else {
    const cat = qs.get("category");
    if (mode === "category" && cat && cat !== "All") docs = docs.filter((a) => L.drills.get(a.drill_id)?.category === cat);
    const agg = new Map<string, { value: number; date: string; count: number }>();
    for (const a of docs) {
      if (!L.drills.has(a.drill_id)) continue;
      const c = agg.get(a.player_id) ?? { value: 0, date: a.date, count: 0 };
      c.value += 1; c.count += 1; c.date = a.date > c.date ? a.date : c.date;
      agg.set(a.player_id, c);
    }
    order = [...agg.entries()].sort((a, b) => b[1].value - a[1].value || a[1].date.localeCompare(b[1].date));
  }
  return order.map(([pid, v], i) => {
    const p = L.players.get(pid)!;
    return { rank: i + 1, player_id: pid, name: p.name, team: p.team, value: v.value, count: v.count, date: v.date, photo_url: p.photo_url ?? null };
  });
}

async function exportCsv(qs: URLSearchParams) {
  await requireCoach(qs.get("coach_pin"));
  const L = await lookups();
  const cell = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [["Date", "Player Name", "Team", "Drill Name", "Category", "Score", "Unit", "Scoring Direction", "Benchmark", "Beat Goal", "Notes"].join(",")];
  for (const a of await liveScores()) {
    const v = toView(a, L);
    if (!v) continue;
    const d = L.drills.get(v.drill_id)!;
    const bench = ({ pb: "Personal Best", pass: "Pass" } as R)[v.goal_type] ?? fmtScore(v.benchmark, d);
    lines.push([v.date, v.player_name, v.team, v.drill_name, v.category, fmtScore(v.score, d).replace(/^a /, ""), v.unit,
      v.direction === "lower" ? "Lower is Better" : "Higher is Better", bench, v.beat ? "Yes" : "No", v.notes].map(cell).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

async function pulse(qs: URLSearchParams) {
  await requireCoach(qs.get("coach_pin"));
  const s0 = validDate(qs.get("start")), end = addDays(s0, 6), t = today();
  const [players, plans, scores, nudges] = await Promise.all([
    rows("players", (q) => q.eq("active", true)),
    rows("practice_plans", (q) => q.gte("date", s0).lte("date", end)),
    liveScores(undefined, "player_id,date"),
    rows("dethrone_alerts", (q) => q.eq("kind", "nudge").eq("week", s0)),
  ]);
  const last = new Map<string, string>();
  for (const a of scores) if (!last.has(a.player_id) || a.date > last.get(a.player_id)!) last.set(a.player_id, a.date);
  const nudged = new Map<string, string>();
  for (const n of nudges) if (!nudged.has(n.player_id) || n.created_at > nudged.get(n.player_id)!) nudged.set(n.player_id, n.created_at);
  const week = scores.filter((a) => a.date >= s0 && a.date <= end);
  const rank: R = { behind: 0, on_track: 1, no_assignments: 2 };
  const out = players.map((p) => {
    const mine = plans.filter((x) => x.player_id === p.id), coach = mine.filter((x) => x.coach_assigned);
    const overdue = coach.filter((x) => !x.completed && x.date < t).length;
    const atts = week.filter((a) => a.player_id === p.id);
    return {
      player_id: p.id, name: p.name, team: p.team, assigned: coach.length, assigned_done: coach.filter((x) => x.completed).length,
      overdue, planned: mine.length, planned_done: mine.filter((x) => x.completed).length, logged: atts.length,
      days_practiced: new Set(atts.map((a) => a.date)).size, last_practice: last.get(p.id) ?? null,
      status: !coach.length ? "no_assignments" : overdue ? "behind" : "on_track", nudged_at: nudged.get(p.id) ?? null,
    };
  });
  out.sort((a, b) => rank[a.status] - rank[b.status] || a.logged - b.logged || a.name.localeCompare(b.name));
  return { start: s0, end, rows: out };
}

async function nudge(qs: URLSearchParams, b: R) {
  await requireCoach(qs.get("coach_pin"));
  const week = validDate(b.start), end = addDays(week, 6), t = today();
  const L = await lookups();
  const ids: string[] = Array.isArray(b.player_ids) ? b.player_ids : [];
  const plans = await rows("practice_plans", (q) => q.eq("coach_assigned", true).eq("completed", false).gte("date", week).lte("date", end).lt("date", t));
  const overdue = new Map<string, string[]>();
  for (const x of plans) {
    const pl = L.players.get(x.player_id), d = L.drills.get(x.drill_id);
    if (!pl?.active || !d || (ids.length && !ids.includes(x.player_id))) continue;
    overdue.set(x.player_id, [...(overdue.get(x.player_id) ?? []), d.name]);
  }
  const since = new Date(Date.now() - NUDGE_COOLDOWN_MS).toISOString();
  let sent = 0, skipped = 0;
  for (const [pid, names] of overdue) {
    if (await one("dethrone_alerts", (q) => q.eq("player_id", pid).eq("kind", "nudge").eq("week", week).gte("created_at", since))) { skipped += 1; continue; }
    const uniq = [...new Set(names)], n = names.length;
    const listed = uniq.slice(0, 3).join(", ") + (uniq.length > 3 ? ` +${uniq.length - 3} more` : "");
    await insert("dethrone_alerts", { id: uuid(), player_id: pid, kind: "nudge", week, created_at: nowIso(), dismissed: false,
      message: `Coach reminder: you have ${n} assigned drill${n !== 1 ? "s" : ""} overdue this week (${listed}). Get after it!` });
    sent += 1;
  }
  return { sent, skipped };
}

async function recap(b: R) {
  const p = await checkPlayer(b.player_id, b.pin, { allowCoach: true });
  const L = await lookups();
  const active = activeIds(L.players);
  const sea = await resolveSeason(b.season_id);
  const all = (await liveScores()).filter(inSeason(sea));
  const mine = all.filter((a) => a.player_id === p.id).map((a) => toView(a, L)).filter((v): v is NonNullable<typeof v> => !!v);
  const best = new Map<string, number>();
  let pbs = 0;
  for (const v of mine) {
    if (v.scoring_type === "pass_fail") { if (v.passed && !best.has(v.drill_id)) { best.set(v.drill_id, 1); pbs += 1; } }
    else if (!best.has(v.drill_id)) best.set(v.drill_id, v.score);
    else if (better(v.direction, v.score, best.get(v.drill_id)!)) { best.set(v.drill_id, v.score); pbs += 1; }
  }
  const dates = [...new Set(mine.map((v) => v.date))].sort();
  let longest = 0, run = 0;
  dates.forEach((d, i) => { run = i && addDays(dates[i - 1], 1) === d ? run + 1 : 1; longest = Math.max(longest, run); });
  const top = (vals: string[]) => {
    const c = new Map<string, number>();
    for (const v of vals) c.set(v, (c.get(v) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
  };
  const fav = top(mine.map((v) => v.drill_name)), cat = top(mine.map((v) => v.category)), day = top(mine.map((v) => WEEKDAYS[weekdayIdx(v.date)]));
  const numberOnes: string[] = [];
  for (const did of new Set(mine.map((v) => v.drill_id))) {
    const d = L.drills.get(did)!;
    const r = ranked(aggregate(all.filter((a) => a.drill_id === did), d), d.direction, d.scoring_type === "pass_fail", active);
    if (r.length && r[0][0] === p.id) numberOnes.push(d.name);
  }
  const points = new Map<string, number>();
  for (const a of all) if (active.has(a.player_id) && L.drills.has(a.drill_id)) points.set(a.player_id, (points.get(a.player_id) ?? 0) + 1);
  const order = [...points.entries()].sort((a, b) => b[1] - a[1]).map(([pid]) => pid);
  return {
    player: publicPlayer(p), total: mine.length, days_practiced: dates.length, longest_streak: longest, pbs,
    goals_beaten: mine.filter((v) => v.beat).length, favorite_drill: fav?.[0] ?? null, favorite_drill_count: fav?.[1] ?? 0,
    top_category: cat?.[0] ?? null, busiest_day: day?.[0] ?? null, first_date: dates[0] ?? null, number_ones: numberOnes.sort(),
    season_rank: points.has(p.id) ? order.indexOf(p.id) + 1 : null, season_points: points.get(p.id) ?? 0, roster_size: active.size,
    season: seasonOut(sea),
  };
}

async function badgeSummary() {
  const L = await lookups();
  const season = pickCurrent(await listSeasons(), today());
  const all = await liveScores(undefined, "player_id,drill_id,score,passed,date,created_at");
  const crowns = computeCrowns(all.filter(inSeason(season)), L);
  const earned = (await rows("player_badges")).sort((a, b) => a.earned_at.localeCompare(b.earned_at))
    .map((e) => ({ ...e, tier: e.tier || null }));
  const last = new Map<string, string>();
  for (const a of all) if (!last.has(a.player_id) || a.date > last.get(a.player_id)!) last.set(a.player_id, a.date);
  const t = Date.parse(`${today()}T00:00:00Z`);
  const slackers = [...L.players.values()]
    .filter((p) => p.active)
    .flatMap((p) => {
      const rawLast = last.get(p.id);
      const effectiveDate = rawLast && rawLast > SLACKER_RESET_DATE ? rawLast : SLACKER_RESET_DATE;
      const days = Math.round((t - Date.parse(`${effectiveDate}T00:00:00Z`)) / 86400000);
      return days >= SLACKER_DAYS ? [{ player_id: p.id, days }] : [];
    });
  return { crowns: Object.entries(crowns).map(([key, [pid, count]]) => ({ key, label: CROWNS[key], player_id: pid, count })), earned, slackers };
}

async function sendChallenge(b: R) {
  const me = await checkPlayer(b.player_id, b.pin);
  const att = await one("scores", (q) => q.eq("id", String(b.attempt_id)).eq("player_id", me.id).eq("deleted", false));
  if (!att) fail(404, "Score not found");
  const d = (await one("drills", (q) => q.eq("id", att.drill_id)))!;
  const targetIds: string[] = Array.isArray(b.target_ids) ? b.target_ids.slice(0, 15) : [];
  // Alumni can challenge anyone; Men's / Women's players challenge their own team.
  const ids = (await rows("players", (q) => { const b = q.in("id", targetIds.length ? targetIds : ["-"]).eq("active", true); return me.team === "Alumni" ? b : b.eq("team", me.team); }))
    .map((t) => t.id).filter((id) => id !== me.id);
  if (!ids.length) fail(422, "Pick at least one teammate");
  const now = nowIso();
  let sent = 0;
  for (const tid of ids) {
    if (await one("challenges", (q) => q.eq("from_id", me.id).eq("to_id", tid).eq("attempt_id", att.id))) continue;
    const cid = uuid();
    await insert("challenges", { id: cid, from_id: me.id, to_id: tid, attempt_id: att.id, drill_id: d.id, score: att.score, status: "open", created_at: now });
    await insert("dethrone_alerts", { id: uuid(), player_id: tid, kind: "challenge", drill_id: d.id, challenge_id: cid, action: "play", created_at: now, dismissed: false,
      message: `${me.name} challenged you to beat ${fmtScore(att.score, d)} on ${d.name}. You have 7 days — think you can?` });
    await queuePush(tid, "New 1v1 Challenge!", `${me.name} challenged you on ${d.name} — beat ${fmtScore(att.score, d).replace(/^a /, "")}!`);
    sent += 1;
  }
  return { sent };
}

async function rematch(id: string, b: R) {
  const me = await checkPlayer(b.player_id, b.pin);
  const ch = await one("challenges", (q) => q.eq("id", id).eq("from_id", me.id).eq("status", "beaten"));
  if (!ch) fail(404, "Challenge not found");
  if (ch.rematched) fail(409, "Rematch already sent");
  const winner = await one("players", (q) => q.eq("id", ch.to_id).eq("active", true));
  const d = await one("drills", (q) => q.eq("id", ch.drill_id));
  if (!winner || !d) fail(404, "That player or drill is no longer available");
  const now = nowIso();
  // the rematch challenges ME (the loser) to beat the winner's score; the winner is told it's coming
  await insert("challenges", { id: uuid(), from_id: winner.id, to_id: me.id, attempt_id: ch.beaten_attempt_id, drill_id: d.id,
    score: ch.beaten_score, status: "open", created_at: now, rematch_of: ch.id });
  await update("challenges", { rematched: true }, (q) => q.eq("id", id));
  await insert("dethrone_alerts", { id: uuid(), player_id: winner.id, kind: "challenge", drill_id: d.id, created_at: now, dismissed: false,
    message: `${me.name} wants a rematch on ${d.name} — they're coming for your ${fmtScore(ch.beaten_score, d)} in the next 7 days.` });
  return { sent: 1 };
}

async function scoreboard(qs: URLSearchParams) {
  const team = qs.get("team") ?? "all";
  const players = await rows("players", (q) => (team === "all" ? q.eq("active", true) : q.eq("active", true).eq("team", team)));
  const rec = new Map(players.map((p) => [p.id, { wins: 0, losses: 0, pending: 0 }]));
  const cutoff = Date.now() - CHALLENGE_DAYS * 86400000;
  const bump = (pid: string, k: "wins" | "losses" | "pending") => { const r = rec.get(pid); if (r) r[k] += 1; };
  for (const c of await rows("challenges")) {
    if (c.status === "beaten") { bump(c.to_id, "wins"); bump(c.from_id, "losses"); }
    else if (c.status === "defended" || ts(c.created_at) < cutoff) { bump(c.from_id, "wins"); bump(c.to_id, "losses"); }
    else { bump(c.from_id, "pending"); bump(c.to_id, "pending"); }
  }
  return players.flatMap((p) => {
    const r = rec.get(p.id)!;
    return r.wins || r.losses || r.pending ? [{ player_id: p.id, name: p.name, team: p.team, photo_url: p.photo_url ?? null, ...r }] : [];
  }).sort((a, b) => b.wins - a.wins || a.losses - b.losses || b.pending - a.pending || a.name.localeCompare(b.name));
}

/** Open (unsettled, < 7 days old) challenges a player has received, newest first. */
async function incomingChallenges(pid: string) {
  const cutoff = new Date(Date.now() - CHALLENGE_DAYS * 86400000).toISOString();
  const L = await lookups();
  return (await rows("challenges", (q) => q.eq("to_id", pid).eq("status", "open").gte("created_at", cutoff).order("created_at", { ascending: false })))
    .flatMap((c) => {
      const from = L.players.get(c.from_id), d = L.drills.get(c.drill_id);
      if (!from || !d) return [];
      return [{ id: c.id, from_id: from.id, from_name: from.name, from_photo: from.photo_url ?? null, drill_id: d.id, drill_name: d.name,
        score: c.score, score_label: fmtScore(c.score, d).replace(/^a /, ""), created_at: c.created_at,
        expires_at: new Date(ts(c.created_at) + CHALLENGE_DAYS * 86400000).toISOString() }];
    });
}

async function uploadPhoto(id: string, form: FormData) {
  const coach = form.get("coach_pin"), pin = form.get("pin");
  if (coach) {
    await requireCoach(coach);
    if (!(await one("players", (q) => q.eq("id", id).eq("active", true)))) fail(404, "Player not found");
  } else if (pin) await checkPlayer(id, pin);
  else fail(401, "PIN required");
  const file = form.get("file");
  if (!(file instanceof Blob)) fail(422, "Photo missing");
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) fail(415, "Use a JPG, PNG or WebP photo");
  if (file.size > 400 * 1024) fail(413, "Photo is too large");
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Could not read photo"));
    r.readAsDataURL(file);
  });
  const [p] = await update("players", { photo_url: dataUrl }, (q) => q.eq("id", id));
  return publicPlayer(p);
}

// ---------------- 21 head-to-head ----------------
async function logH2H(b: R) {
  const winners: string[] = [...new Set<string>(Array.isArray(b.winners) ? b.winners : [])];
  const losers: string[] = [...new Set<string>(Array.isArray(b.losers) ? b.losers : [])];
  if (!winners.includes(b.player_id) && !losers.includes(b.player_id)) {
    fail(422, "You must be one of the players in the match to record the result");
  }
  if (!winners.length) fail(422, "Pick at least one player who won");
  if (!losers.length) fail(422, "Pick at least one player who lost");
  if (winners.some((w) => losers.includes(w))) fail(422, "A player can't both win and lose");
  if (winners.length + losers.length < 2 || winners.length + losers.length > 4) fail(422, "21 is for 2–4 players");

  const L = await lookups();
  const d = L.drills.get(b.drill_id);
  if (!d || d.tool !== "h2h") fail(404, "Drill not found");
  for (const id of [...winners, ...losers]) {
    if (!L.players.get(id)?.active) fail(404, "One of those players isn't on the roster");
  }

  const name = (id: string) => L.players.get(id)!.name;
  const list = (ids: string[]) => ids.map(name).join(", ");
  const and = (ids: string[]) => {
    const n = ids.map(name);
    return n.length > 1 ? `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}` : n[0];
  };

  const probe = await db().from("h2h_matches").select("id").limit(1);
  if (probe.error) fail(503, "Head-to-head results aren't set up yet — run supabase/h2h.sql in the Supabase SQL Editor");

  // Block duplicate matches with the exact same group of players within the last 10 minutes
  const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const recentRes = await db()
    .from("h2h_matches")
    .select("winners, losers, recorded_by")
    .eq("drill_id", d.id)
    .gte("created_at", tenMinsAgo);

  if (!recentRes.error && Array.isArray(recentRes.data)) {
    const currentRoster = [...winners, ...losers].sort();
    const dup = recentRes.data.find((m: R) => {
      const mRoster = [...(m.winners ?? []), ...(m.losers ?? [])].sort();
      return mRoster.length === currentRoster.length && mRoster.every((id, i) => id === currentRoster[i]);
    });
    if (dup) {
      const byName = dup.recorded_by && L.players.get(dup.recorded_by)?.name;
      fail(409, `This 21 match was already logged${byName ? ` by ${byName}` : ""} in the last 10 minutes.`);
    }
  }

  // The recorder goes through the normal score flow (PIN check, records, badges, crowns, challenges).
  const recorderWon = winners.includes(b.player_id);
  const mine = await logAttempt({
    player_id: b.player_id,
    pin: b.pin,
    drill_id: d.id,
    score: recorderWon ? 1 : 0,
    notes: recorderWon ? `21 — beat ${list(losers)}` : `21 — lost to ${list(winners)}`,
  });

  const now = nowIso(), date = today();
  const others = [
    ...winners.filter((id) => id !== b.player_id).map((id) => ({ id, win: true })),
    ...losers.filter((id) => id !== b.player_id).map((id) => ({ id, win: false })),
  ];

  await insert("scores", others.map(({ id, win }) => ({
    id: uuid(),
    player_id: id,
    drill_id: d.id,
    score: win ? 1 : 0,
    passed: win,
    beat: win,
    created_at: now,
    date,
    deleted: false,
    notes: win
      ? `21 — beat ${list(losers)} (recorded by ${name(b.player_id)})`
      : `21 — lost to ${list(winners)} (recorded by ${name(b.player_id)})`,
  })));

  // Everyone who played gets their planned / coach-assigned 21 for today ticked off (the recorder's is done by logAttempt).
  const otherIds = others.map((o) => o.id);
  if (otherIds.length) {
    await update("practice_plans", { completed: true }, (q) => q.in("player_id", otherIds).eq("drill_id", d.id).eq("date", date).eq("completed", false));
    for (const id of otherIds) await checkCoachsPet(id, date);
  }

  const match = { id: uuid(), drill_id: d.id, date, created_at: now, recorded_by: b.player_id, winners, losers };
  await insert("h2h_matches", match);
  await postEvent(
    b.player_id,
    "match",
    "21",
    `${and(winners)} beat ${and(losers)}`,
    winners.length > 1 ? "21 · team competition" : `21 · ${winners.length + losers.length}-player competition`,
  );
  return { match_id: match.id, recorded: winners.length + losers.length, new_badges: mine.new_badges };
}
async function h2hMatches(qs: URLSearchParams) {
  const start = qs.get("start"), end = qs.get("end");
  if ((start && !isDate(start)) || (end && !isDate(end))) fail(422, "Dates must be YYYY-MM-DD");
  const within = start || end ? (m: R) => (!start || m.date >= start) && (!end || m.date <= end) : inSeason(await resolveSeason(qs.get("season")));
  return (await rows("h2h_matches")).filter(within);
}

async function h2hRecords(qs: URLSearchParams) {
  const team = qs.get("team") ?? "all";
  const { players } = await lookups();
  const allowed = activeIds(players, team);
  const rec = new Map<string, { wins: number; losses: number }>();
  const bump = (id: string, k: "wins" | "losses") => { if (!allowed.has(id)) return; const r = rec.get(id) ?? { wins: 0, losses: 0 }; r[k] += 1; rec.set(id, r); };
  for (const m of await h2hMatches(qs)) { m.winners.forEach((id: string) => bump(id, "wins")); m.losers.forEach((id: string) => bump(id, "losses")); }
  return [...rec.entries()].map(([id, r]) => {
    const p = players.get(id)!;
    return { player_id: id, name: p.name, team: p.team, photo_url: p.photo_url ?? null, ...r, matches: r.wins + r.losses };
  }).sort((a, b) => b.wins - a.wins || a.losses - b.losses || a.name.localeCompare(b.name));
}

async function h2hPlayer(id: string, qs: URLSearchParams) {
  const { players } = await lookups();
  const opp = new Map<string, { wins: number; losses: number }>();
  let wins = 0, losses = 0;
  const bump = (o: string, k: "wins" | "losses") => { const r = opp.get(o) ?? { wins: 0, losses: 0 }; r[k] += 1; opp.set(o, r); };
  for (const m of await h2hMatches(qs)) {
    if (m.winners.includes(id)) { wins += 1; m.losers.forEach((o: string) => bump(o, "wins")); }
    else if (m.losers.includes(id)) { losses += 1; m.winners.forEach((o: string) => bump(o, "losses")); }
  }
  const opponents = [...opp.entries()].filter(([o]) => players.has(o))
    .map(([o, r]) => ({ player_id: o, name: players.get(o)!.name, photo_url: players.get(o)!.photo_url ?? null, ...r }))
    .sort((a, b) => b.wins + b.losses - (a.wins + a.losses) || a.name.localeCompare(b.name));
  return { wins, losses, opponents };
}

// ---------------- router ----------------
type Handler = (m: string[], qs: URLSearchParams, body: R) => Promise<unknown>;
const routes: [string, RegExp, Handler][] = [
  ["GET", /^\/today$/, async () => ({ date: today() })],
  ["GET", /^\/players$/, async () => (await rows("players", (q) => q.eq("active", true).order("name"))).map(publicPlayer)],
  ["POST", /^\/auth\/verify$/, async (_m, _q, b) => publicPlayer(await checkPlayer(b.player_id, b.pin, { setupOk: true }))],
  ["POST", /^\/auth\/set-pin$/, async (_m, _q, b) => {
    const p = await checkPlayer(b.player_id, b.pin, { setupOk: true });
    if (!isPin(b.new_pin)) fail(422, "PIN must be 4 digits");
    if (b.new_pin === p.pin) fail(422, "Pick a new PIN — not the one you have now");
    if (DEFAULT_PINS.has(b.new_pin)) fail(422, "That's one of the starting team PINs — pick something only you know");
    if (b.new_pin === (await coachPin())) fail(422, "That PIN is reserved — pick a different one");
    if (await one("players", (q) => q.eq("pin", b.new_pin).eq("active", true).neq("id", p.id))) fail(422, "That PIN is taken — pick a different one");
    const [u] = await update("players", { pin: b.new_pin, pin_set: true }, (q) => q.eq("id", p.id));
    return publicPlayer(u);
  }],
  ["POST", /^\/auth\/coach$/, async (_m, _q, b) => { await requireCoach(b.pin); return { ok: true }; }],
     ["GET", /^\/drill-345$/, async () => {
    const row = await one("settings", (q) => q.eq("key", "drill_345"));
    if (row?.value) {
      try {
        const parsed = typeof row.value === "string" ? JSON.parse(row.value) : row.value;
        if (parsed && Array.isArray(parsed.records)) return parsed;
      } catch {}
    }
    await upsert("settings", { key: "drill_345", value: JSON.stringify(INITIAL_DRILL_345_STATE) }, "key");
    return INITIAL_DRILL_345_STATE;
  }],
  ["POST", /^\/coach\/drill-345$/, async (_m, qs, b) => {
    await requireCoach(qs.get("coach_pin"));
    if (!b?.state || !Array.isArray(b.state.records)) fail(422, "Invalid 3,4,5 state");
    await upsert("settings", { key: "drill_345", value: JSON.stringify(b.state) }, "key");
    if (b.notifyTitle && b.notifyMessage) {
      const mensPlayers = await rows("players", (q) => q.eq("team", "Men's Team").eq("active", true), "id");
      for (const p of mensPlayers) {
        await queuePush(p.id, String(b.notifyTitle), String(b.notifyMessage));
      }
    }
    return b.state;
  }],
  ["GET", /^\/drills$/, async (_m, qs) => (await rows("drills", (q) => (qs.get("include_archived") === "true" ? q : q.eq("archived", false)).order("sort_order"))).map(cleanDrill)],
  ["GET", /^\/drills\/([^/]+)\/context$/, async ([, id], qs) => {
    const L = await lookups();
    const d = L.drills.get(id) ?? fail(404, "Drill not found");
    const agg = aggregate(await liveScores((q) => q.eq("drill_id", id)), d);
    const top = ranked(agg, d.direction, d.scoring_type === "pass_fail", activeIds(L.players));
    return { pb: agg.get(qs.get("player_id") ?? "")?.value ?? null, record: top[0]?.[1].value ?? null };
  }],
  ["POST", /^\/attempts$/, async (_m, _q, b) => logAttempt(b)],
  ["POST", /^\/stats$/, async (_m, _q, b) => stats(b)],
  ["GET", /^\/feed$/, async (_m, qs) => feed(qs)],
  ["GET", /^\/leaderboard$/, async (_m, qs) => leaderboard(qs)],
  ["POST", /^\/attempts\/([^/]+)\/delete$/, async ([, id], _q, b) => {
    const a = await one("scores", (q) => q.eq("id", id).eq("player_id", String(b.player_id)).eq("deleted", false));
    if (!a) fail(404, "Score not found");
    const p = await checkPlayer(b.player_id, b.pin, { allowCoach: true });
    await update("scores", { deleted: true, deleted_at: nowIso(), deleted_by: b.pin === p.pin ? "player" : "coach" }, (q) => q.eq("id", id));
    return { ok: true };
  }],
  // coach
  ["GET", /^\/coach\/players$/, async (_m, qs) => {
    await requireCoach(qs.get("coach_pin"));
    return (await rows("players", (q) => q.eq("active", true))).sort((a, b) => a.team.localeCompare(b.team) || a.name.localeCompare(b.name)).map(coachView);
  }],
  ["POST", /^\/coach\/players$/, async (_m, qs, b) => {
    await requireCoach(qs.get("coach_pin"));
    if (!b.name || String(b.name).trim().length < 2 || !TEAMS.includes(b.team) || !isPin(b.pin)) fail(422, "Name, team and a 4-digit PIN are required");
    if (b.pin === (await coachPin())) fail(422, "That PIN is reserved — choose a different player PIN");
    const p = { id: uuid(), name: String(b.name).trim(), team: b.team, pin: b.pin, pin_set: false, active: true, photo_url: null };
    await insert("players", p);
    return coachView(p);
  }],
  ["PATCH", /^\/coach\/players\/([^/]+)$/, async ([, id], qs, b) => {
    await requireCoach(qs.get("coach_pin"));
    const upd: R = {};
    if (b.name) upd.name = String(b.name).trim();
    if (b.team) { if (!TEAMS.includes(b.team)) fail(422, "Unknown team"); upd.team = b.team; }
    if (b.pin != null) {
      if (!isPin(b.pin)) fail(422, "PIN must be 4 digits");
      if (b.pin === (await coachPin())) fail(422, "That PIN is reserved — choose a different player PIN");
      upd.pin = b.pin; upd.pin_set = false;
    }
    const [p] = await update("players", upd, (q) => q.eq("id", id));
    return p ? coachView(p) : fail(404, "Player not found");
  }],
  ["DELETE", /^\/coach\/players\/([^/]+)$/, async ([, id], qs) => {
    await requireCoach(qs.get("coach_pin"));
    return (await update("players", { active: false }, (q) => q.eq("id", id))).length ? { ok: true } : fail(404, "Player not found");
  }],
  ["POST", /^\/coach\/drills$/, async (_m, qs, b) => {
    await requireCoach(qs.get("coach_pin"));
    if (!b.name || String(b.name).length < 2) fail(422, "Drill name is required");
    const count = (await rows("drills", undefined, "id")).length;
    const d = { goal_type: "value", benchmark: 0, unit: "", instructions: "", timer_minutes: null, tool: null, decimal: false, step: 1, max_value: null,
      ...b, id: uuid(), archived: false, sort_order: count + 1 };
    await insert("drills", d);
    await queuePush("ALL", "New Drill Added", `Coach added ${b.name} (${b.category})`);
    return cleanDrill(d);
  }],
  ["PATCH", /^\/coach\/drills\/([^/]+)$/, async ([, id], qs, b) => {
    await requireCoach(qs.get("coach_pin"));
    const [d] = await update("drills", b, (q) => q.eq("id", id));
    return d ? cleanDrill(d) : fail(404, "Drill not found");
  }],
  ["GET", /^\/coach\/export\.csv$/, async (_m, qs) => exportCsv(qs)],
  ["GET", /^\/coach\/deleted-scores$/, async (_m, qs) => {
    await requireCoach(qs.get("coach_pin"));
    const L = await lookups();
    const { data, error } = await db().from("scores").select("*").eq("deleted", true).order("deleted_at", { ascending: false }).limit(200);
    if (error) dbErr(error);
    return (data ?? []).flatMap((a: R) => { const v = toView(a, L); return v ? [{ ...v, deleted_at: a.deleted_at ?? null, deleted_by: a.deleted_by ?? "player" }] : []; });
  }],
  ["POST", /^\/coach\/attempts\/([^/]+)\/restore$/, async ([, id], qs) => {
    await requireCoach(qs.get("coach_pin"));
    return (await update("scores", { deleted: false }, (q) => q.eq("id", id).eq("deleted", true))).length ? { ok: true } : fail(404, "Removed score not found");
  }],
  ["POST", /^\/coach\/pin$/, async (_m, qs, b) => {
    await requireCoach(qs.get("coach_pin"));
    if (!isPin(b.new_pin)) fail(422, "PIN must be 4 digits");
    if (await one("players", (q) => q.eq("pin", b.new_pin).eq("active", true))) fail(422, "That PIN belongs to a player — choose a different Coach PIN");
    await upsert("settings", { key: "coach_pin", value: b.new_pin }, "key");
    return { ok: true };
  }],
  // Men's Power Rankings: one shared JSON array in settings (key "power_rounds"); seeded on first read.
  ["GET", /^\/power-rounds$/, async () => {
    const d = await one("settings", (q) => q.eq("key", "power_rounds"));
    if (d) return { rounds: JSON.parse(d.value) };
    await upsert("settings", { key: "power_rounds", value: JSON.stringify(INITIAL_POWER_ROUNDS) }, "key");
    return { rounds: INITIAL_POWER_ROUNDS };
  }],
    ["POST", /^\/coach\/power-rounds$/, async (_m, qs, b) => {
    await requireCoach(qs.get("coach_pin"));
    if (!Array.isArray(b.rounds)) fail(422, "rounds must be a list");
    await upsert("settings", { key: "power_rounds", value: JSON.stringify(b.rounds) }, "key");
    if (b.notifyTitle && b.notifyMessage) {
      const mensPlayers = await rows("players", (q) => q.eq("team", "Men's Team").eq("active", true), "id");
      for (const p of mensPlayers) {
        await queuePush(p.id, String(b.notifyTitle), String(b.notifyMessage));
      }
    }
    return { rounds: b.rounds };
  }],
  ["GET", /^\/coach\/pulse$/, async (_m, qs) => pulse(qs)],
  ["POST", /^\/coach\/nudge$/, async (_m, qs, b) => nudge(qs, b)],
  ["POST", /^\/coach\/plans$/, async (_m, qs, b) => {
    await requireCoach(qs.get("coach_pin"));
    if (!(await one("drills", (q) => q.eq("id", String(b.drill_id))))) fail(404, "Drill not found");
    const ps = await rows("players", (q) => (TEAMS.includes(b.target) ? q.eq("team", b.target) : q.eq("id", String(b.target))).eq("active", true), "id");
    if (!ps.length) fail(404, "No matching players");
    const date = validDate(b.date);
    await insert("practice_plans", ps.map((p) => ({ id: uuid(), player_id: p.id, drill_id: b.drill_id, date, completed: false, coach_assigned: true })));
    return { created: ps.length };
  }],
  // favorites + plans + alerts
  ["GET", /^\/favorites\/([^/]+)$/, async ([, pid]) => ({ drill_ids: (await one("favorites", (q) => q.eq("player_id", pid)))?.drill_ids ?? [] })],
  ["POST", /^\/favorites\/toggle$/, async (_m, _q, b) => {
    await checkPlayer(b.player_id, b.pin);
    const ids: string[] = (await one("favorites", (q) => q.eq("player_id", b.player_id)))?.drill_ids ?? [];
    const next = ids.includes(b.drill_id) ? ids.filter((i) => i !== b.drill_id) : [...ids, b.drill_id];
    await upsert("favorites", { player_id: b.player_id, drill_ids: next }, "player_id");
    return { drill_ids: next };
  }],
  ["GET", /^\/plans$/, async (_m, qs) => {
    const s = validDate(qs.get("start"));
    const { drills } = await lookups();
    return (await rows("practice_plans", (q) => q.eq("player_id", qs.get("player_id") ?? "").gte("date", s).lte("date", addDays(s, 6)).order("date")))
      .flatMap((p) => { const d = drills.get(p.drill_id); return d ? [{ ...p, drill_name: d.name, category: d.category }] : []; });
  }],
  ["POST", /^\/plans$/, async (_m, _q, b) => {
    await checkPlayer(b.player_id, b.pin);
    if (!(await one("drills", (q) => q.eq("id", String(b.drill_id))))) fail(404, "Drill not found");
    const item = { id: uuid(), player_id: b.player_id, drill_id: b.drill_id, date: validDate(b.date), completed: false, coach_assigned: false };
    await insert("practice_plans", item);
    return item;
  }],
  ["PATCH", /^\/plans\/([^/]+)$/, async ([, id], _q, b) => {
    await checkPlayer(b.player_id, b.pin);
    const upd: R = {};
    if (b.completed != null) upd.completed = !!b.completed;
    if (b.date != null) upd.date = validDate(b.date);
    const [doc] = await update("practice_plans", upd, (q) => q.eq("id", id).eq("player_id", String(b.player_id)));
    if (!doc) fail(404, "Plan item not found");
    if (doc.completed && doc.coach_assigned) await checkCoachsPet(doc.player_id, doc.date);
    return doc;
  }],
  ["DELETE", /^\/plans\/([^/]+)$/, async ([, id], qs) => {
    await checkPlayer(qs.get("player_id"), qs.get("pin"));
    const item = await one("practice_plans", (q) => q.eq("id", id).eq("player_id", qs.get("player_id") ?? ""));
    if (!item) fail(404, "Plan item not found");
    if (item.coach_assigned) fail(403, "Coach-assigned drills can only be removed by a coach");
    const { error } = await db().from("practice_plans").delete().eq("id", id); // explicit user removal of one item
    if (error) dbErr(error);
    return { ok: true };
  }],
  ["GET", /^\/notifications\/([^/]+)$/, async ([, pid]) => {
    const { data, error } = await db().from("dethrone_alerts").select("*").eq("player_id", pid).eq("dismissed", false).order("created_at", { ascending: false }).limit(20);
    if (error) dbErr(error);
    return data ?? [];
  }],
  ["POST", /^\/notifications\/([^/]+)\/dismiss$/, async ([, id]) => { await update("dethrone_alerts", { dismissed: true }, (q) => q.eq("id", id)); return { ok: true }; }],
  // recap, seasons, badges, challenges
  ["POST", /^\/recap$/, async (_m, _q, b) => recap(b)],
  ["GET", /^\/seasons$/, async () => { const s = await listSeasons(); const c = pickCurrent(s, today()); return { seasons: s.map(seasonOut), current_id: c?.id ?? null }; }],
  ["POST", /^\/coach\/seasons$/, async (_m, qs, b) => {
    await requireCoach(qs.get("coach_pin"));
    await validateSeason(b);
    const s = { id: uuid(), name: b.name.trim(), start: b.start, end: b.end, archived: false };
    await insert("seasons", s);
    return s;
  }],
  ["PUT", /^\/coach\/seasons\/([^/]+)$/, async ([, id], qs, b) => {
    await requireCoach(qs.get("coach_pin"));
    if (!(await one("seasons", (q) => q.eq("id", id).eq("archived", false)))) fail(404, "Season not found");
    await validateSeason(b, id);
    const [s] = await update("seasons", { name: b.name.trim(), start: b.start, end: b.end }, (q) => q.eq("id", id));
    return seasonOut(s);
  }],
  ["DELETE", /^\/coach\/seasons\/([^/]+)$/, async ([, id], qs) => {
    await requireCoach(qs.get("coach_pin"));
    return (await update("seasons", { archived: true }, (q) => q.eq("id", id).eq("archived", false))).length ? { ok: true } : fail(404, "Season not found");
  }],
     ["GET", /^\/power-rounds$/, async () => {
    const row = await one("settings", (q) => q.eq("key", "power_rounds"));
    if (row?.value) {
      try {
        const parsed = typeof row.value === "string" ? JSON.parse(row.value) : row.value;
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return INITIAL_POWER_ROUNDS;
  }],
  ["POST", /^\/coach\/power-rounds$/, async (_m, qs, b) => {
    await requireCoach(qs.get("coach_pin"));
    const list = Array.isArray(b.rounds) ? b.rounds : [];
    await upsert("settings", { key: "power_rounds", value: JSON.stringify(list) }, "key");
    return { ok: true, count: list.length };
  }],
     ["GET", /^\/power-rounds$/, async () => {
    const row = await one("settings", (q) => q.eq("key", "power_rounds"));
    if (row?.value) {
      try {
        const parsed = typeof row.value === "string" ? JSON.parse(row.value) : row.value;
        if (Array.isArray(parsed)) return { rounds: parsed };
      } catch {}
    }
    return { rounds: INITIAL_POWER_ROUNDS };
  }],
  ["POST", /^\/coach\/power-rounds$/, async (_m, qs, b) => {
    await requireCoach(qs.get("coach_pin"));
    const list = Array.isArray(b.rounds) ? b.rounds : [];
    await upsert("settings", { key: "power_rounds", value: JSON.stringify(list) }, "key");
    return { rounds: list };
  }],
  ["GET", /^\/badges$/, async () => badgeSummary()],
  ["POST", /^\/challenges$/, async (_m, _q, b) => sendChallenge(b)],
  ["POST", /^\/challenges\/([^/]+)\/rematch$/, async ([, id], _q, b) => rematch(id, b)],
  ["GET", /^\/challenges\/scoreboard$/, async (_m, qs) => scoreboard(qs)],
  ["GET", /^\/challenges\/incoming\/([^/]+)$/, async ([, pid]) => incomingChallenges(pid)],
  ["POST", /^\/h2h$/, async (_m, _q, b) => logH2H(b)],
  ["GET", /^\/h2h\/records$/, async (_m, qs) => h2hRecords(qs)],
  ["GET", /^\/h2h\/player\/([^/]+)$/, async ([, id], qs) => h2hPlayer(id, qs)],
];

/** Same contract as the HTTP API: path like "/api/leaderboard?mode=drill". Throws ApiError on failure. */
export async function localRequest(method: string, path: string, body: unknown): Promise<unknown> {
  const u = new URL(path, "http://local");
  const p = u.pathname.replace(/^\/api/, "");
  const photo = p.match(/^\/players\/([^/]+)\/photo$/);
  if (photo && method === "POST" && body instanceof FormData) return uploadPhoto(photo[1], body);
  for (const [m, re, fn] of routes) {
    const match = p.match(re);
    if (m === method && match) return fn(match, u.searchParams, (body ?? {}) as R);
  }
  fail(404, "Not found");
}
