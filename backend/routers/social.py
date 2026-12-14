"""Player headshots (Emergent Object Storage) and teammate challenges."""
import time
import uuid
from datetime import datetime, timezone
from typing import Optional

import requests
from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from starlette.concurrency import run_in_threadpool

from lib.db import db
from models.golf import ChallengeCreate, ChallengeOut, ChallengeRow, Notification, PinCheck, Player
from routers.golf import CHALLENGE_WINDOW, LIVE, aware, check_player_pin, fmt_score, require_coach
from storage import APP_NAME, get_object, put_object

router = APIRouter()
MAX_BYTES = 5 * 1024 * 1024
IMAGE_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


def _storage_error(e: Exception) -> HTTPException:
    code = getattr(getattr(e, "response", None), "status_code", None)
    if code in (402, 439):
        return HTTPException(status_code=507, detail="Photo storage is full right now — try again later")
    return HTTPException(status_code=502, detail="Photo upload failed — please try again")


# ---------- headshots ----------
@router.post("/players/{id}/photo", response_model=Player)
async def upload_photo(id: str, file: UploadFile = File(...), pin: Optional[str] = Form(None),
                       coach_pin: Optional[str] = Form(None)):
    """The player (own PIN) or the coach (coach PIN) can set a headshot."""
    if coach_pin:
        await require_coach(coach_pin)
        if not await db.players.find_one({"id": id, "active": True}):
            raise HTTPException(status_code=404, detail="Player not found")
    elif pin:
        await check_player_pin(id, pin)
    else:
        raise HTTPException(status_code=401, detail="PIN required")
    ext = IMAGE_TYPES.get(file.content_type or "")
    if not ext:
        raise HTTPException(status_code=415, detail="Use a JPG, PNG or WebP photo")
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="Photo is too large (max 5 MB)")
    path = f"{APP_NAME}/headshots/{id}/{uuid.uuid4()}.{ext}"
    try:
        result = await run_in_threadpool(put_object, path, data, file.content_type)
    except (requests.RequestException, RuntimeError) as e:
        raise _storage_error(e)
    url = f"/api/players/{id}/photo?v={int(time.time())}"
    doc = await db.players.find_one_and_update(
        {"id": id}, {"$set": {"photo_path": result["path"], "photo_type": file.content_type, "photo_url": url}},
        projection={"_id": 0, "pin": 0}, return_document=True)
    await db.files.insert_one({"id": str(uuid.uuid4()), "owner_id": id, "storage_path": result["path"], "kind": "headshot",
                               "content_type": file.content_type, "size": result.get("size", len(data)),
                               "is_deleted": False, "created_at": datetime.now(timezone.utc).isoformat()})
    return Player(**doc)


@router.get("/players/{id}/photo")
async def get_photo(id: str):
    p = await db.players.find_one({"id": id}, {"_id": 0, "photo_path": 1, "photo_type": 1})
    if not p or not p.get("photo_path"):
        raise HTTPException(status_code=404, detail="No photo")
    try:
        data, ctype = await run_in_threadpool(get_object, p["photo_path"])
    except (requests.RequestException, RuntimeError):
        raise HTTPException(status_code=502, detail="Photo unavailable")
    # URL carries a version (?v=) so browsers can cache it for good and skip repeat (metered) downloads.
    return Response(content=data, media_type=p.get("photo_type") or ctype,
                    headers={"Cache-Control": "public, max-age=31536000, immutable"})


# ---------- challenges ----------
@router.post("/challenges", response_model=ChallengeOut)
async def send_challenge(body: ChallengeCreate):
    me = await check_player_pin(body.player_id, body.pin)
    att = await db.attempts.find_one({**LIVE, "id": body.attempt_id, "player_id": me["id"]}, {"_id": 0})
    if not att:
        raise HTTPException(status_code=404, detail="Score not found")
    d = await db.drills.find_one({"id": att["drill_id"]}, {"_id": 0})
    team_q = {} if me["team"] == "Alumni" else {"team": me["team"]}  # Alumni can challenge anyone
    targets = await db.players.find({"id": {"$in": body.target_ids}, "active": True, **team_q},
                                    {"_id": 0, "id": 1}).to_list(None)
    ids = [t["id"] for t in targets if t["id"] != me["id"]]
    if not ids:
        raise HTTPException(status_code=422, detail="Pick at least one teammate")
    now = datetime.now(timezone.utc)
    score = fmt_score(att["score"], d)
    sent = 0
    for tid in ids:
        if await db.challenges.find_one({"from_id": me["id"], "to_id": tid, "attempt_id": att["id"]}):
            continue  # already challenged with this score
        await db.challenges.insert_one({"id": str(uuid.uuid4()), "from_id": me["id"], "to_id": tid, "attempt_id": att["id"],
                                        "drill_id": d["id"], "score": att["score"], "status": "open", "created_at": now})
        await db.notifications.insert_one(Notification(
            player_id=tid, kind="challenge", drill_id=d["id"], created_at=now,
            message=f"{me['name']} challenged you to beat {score} on {d['name']}. You have 7 days — think you can?",
        ).model_dump())
        sent += 1
    return ChallengeOut(sent=sent)


@router.post("/challenges/{id}/rematch", response_model=ChallengeOut)
async def rematch(id: str, body: PinCheck):
    """The beaten challenger takes on the winner's new score."""
    me = await check_player_pin(body.player_id, body.pin)
    ch = await db.challenges.find_one({"id": id, "from_id": me["id"], "status": "beaten"}, {"_id": 0})
    if not ch:
        raise HTTPException(status_code=404, detail="Challenge not found")
    if ch.get("rematched"):
        raise HTTPException(status_code=409, detail="Rematch already sent")
    winner = await db.players.find_one({"id": ch["to_id"], "active": True}, {"_id": 0})
    d = await db.drills.find_one({"id": ch["drill_id"]}, {"_id": 0})
    if not winner or not d:
        raise HTTPException(status_code=404, detail="That player or drill is no longer available")
    now = datetime.now(timezone.utc)
    await db.challenges.insert_one({"id": str(uuid.uuid4()), "from_id": winner["id"], "to_id": me["id"],
                                    "attempt_id": ch["beaten_attempt_id"], "drill_id": d["id"], "score": ch["beaten_score"],
                                    "status": "open", "created_at": now, "rematch_of": ch["id"]})
    await db.challenges.update_one({"id": id}, {"$set": {"rematched": True}})
    await db.notifications.insert_one(Notification(
        player_id=winner["id"], kind="challenge", drill_id=d["id"], created_at=now,
        message=f"{me['name']} wants a rematch on {d['name']} — they're coming for your {fmt_score(ch['beaten_score'], d)} in the next 7 days.",
    ).model_dump())
    return ChallengeOut(sent=1)


@router.get("/challenges/scoreboard", response_model=list[ChallengeRow])
async def challenge_scoreboard(team: str = "all"):
    """Win = you beat a challenge, or nobody beat yours within 7 days. Loss = the reverse. Open ones are pending."""
    q: dict = {"active": True} | ({} if team == "all" else {"team": team})
    players = {p["id"]: p for p in await db.players.find(q, {"_id": 0, "pin": 0}).to_list(None)}
    rec = {pid: {"wins": 0, "losses": 0, "pending": 0} for pid in players}
    cutoff = datetime.now(timezone.utc) - CHALLENGE_WINDOW

    def bump(pid: str, key: str):
        if pid in rec:
            rec[pid][key] += 1

    async for c in db.challenges.find({}, {"_id": 0}):
        if c["status"] == "beaten":
            bump(c["to_id"], "wins"), bump(c["from_id"], "losses")
        elif aware(c["created_at"]) < cutoff:
            bump(c["from_id"], "wins"), bump(c["to_id"], "losses")
        else:
            bump(c["from_id"], "pending"), bump(c["to_id"], "pending")
    rows = [ChallengeRow(player_id=pid, name=players[pid]["name"], team=players[pid]["team"],
                         photo_url=players[pid].get("photo_url"), **r)
            for pid, r in rec.items() if r["wins"] or r["losses"] or r["pending"]]
    rows.sort(key=lambda r: (-r.wins, r.losses, -r.pending, r.name))
    return rows
