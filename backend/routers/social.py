"""Player headshots (Emergent Object Storage) and teammate challenges."""
import time
import uuid
from datetime import datetime, timezone
from typing import Optional

import requests
from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from starlette.concurrency import run_in_threadpool

from lib.db import db
from models.golf import ChallengeCreate, ChallengeOut, Notification, Player
from routers.golf import LIVE, check_player_pin, fmt_score, require_coach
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
    targets = await db.players.find({"id": {"$in": body.target_ids}, "active": True, "team": me["team"]},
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
            message=f"{me['name']} challenged you to beat {score} on {d['name']}. Think you can?",
        ).model_dump())
        sent += 1
    return ChallengeOut(sent=sent)
