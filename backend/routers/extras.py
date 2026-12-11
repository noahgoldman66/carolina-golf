"""Favorites, weekly practice plans and dethrone notifications."""
from datetime import date as Date, timedelta

from fastapi import APIRouter, HTTPException

from lib.db import db
from models.golf import (
    CoachPlanCreate, CreatedOut, FavoritesOut, FavoriteToggle, Notification, OkOut, PlanCreate, PlanItem,
    PlanItemView, PlanUpdate,
)
from routers.golf import aware, check_player_pin, require_coach

router = APIRouter()


# ---------- favorites ----------
@router.get("/favorites/{player_id}", response_model=FavoritesOut)
async def get_favorites(player_id: str):
    doc = await db.favorites.find_one({"player_id": player_id}, {"_id": 0})
    return FavoritesOut(drill_ids=(doc or {}).get("drill_ids", []))


@router.post("/favorites/toggle", response_model=FavoritesOut)
async def toggle_favorite(body: FavoriteToggle):
    await check_player_pin(body.player_id, body.pin)
    doc = await db.favorites.find_one({"player_id": body.player_id}, {"_id": 0}) or {"drill_ids": []}
    ids = doc["drill_ids"]
    ids = [i for i in ids if i != body.drill_id] if body.drill_id in ids else ids + [body.drill_id]
    await db.favorites.update_one({"player_id": body.player_id}, {"$set": {"drill_ids": ids}}, upsert=True)
    return FavoritesOut(drill_ids=ids)


# ---------- plans ----------
def _valid_date(s: str) -> str:
    try:
        return Date.fromisoformat(s).isoformat()
    except ValueError:
        raise HTTPException(status_code=422, detail="date must be YYYY-MM-DD")


@router.get("/plans", response_model=list[PlanItemView])
async def list_plans(player_id: str, start: str):
    s = Date.fromisoformat(_valid_date(start))
    end = (s + timedelta(days=6)).isoformat()
    drills = {d["id"]: d for d in await db.drills.find({}, {"_id": 0}).to_list(None)}
    docs = await db.plans.find({"player_id": player_id, "date": {"$gte": s.isoformat(), "$lte": end}},
                               {"_id": 0}).sort("date", 1).to_list(None)
    return [PlanItemView(**p, drill_name=drills[p["drill_id"]]["name"], category=drills[p["drill_id"]]["category"])
            for p in docs if p["drill_id"] in drills]


@router.post("/plans", response_model=PlanItem)
async def add_plan(body: PlanCreate):
    await check_player_pin(body.player_id, body.pin)
    if not await db.drills.find_one({"id": body.drill_id}):
        raise HTTPException(status_code=404, detail="Drill not found")
    item = PlanItem(player_id=body.player_id, drill_id=body.drill_id, date=_valid_date(body.date))
    await db.plans.insert_one(item.model_dump())
    return item


@router.patch("/plans/{id}", response_model=PlanItem)
async def update_plan(id: str, body: PlanUpdate):
    await check_player_pin(body.player_id, body.pin)
    upd = {}
    if body.completed is not None:
        upd["completed"] = body.completed
    if body.date is not None:
        upd["date"] = _valid_date(body.date)
    doc = await db.plans.find_one_and_update({"id": id, "player_id": body.player_id}, {"$set": upd},
                                             projection={"_id": 0}, return_document=True)
    if not doc:
        raise HTTPException(status_code=404, detail="Plan item not found")
    if doc.get("completed") and doc.get("coach_assigned"):
        from routers.badges import check_coachs_pet  # local import avoids a cycle
        await check_coachs_pet(doc["player_id"], doc["date"])
    return doc


@router.delete("/plans/{id}", response_model=OkOut)
async def delete_plan(id: str, player_id: str, pin: str):
    await check_player_pin(player_id, pin)
    item = await db.plans.find_one({"id": id, "player_id": player_id})
    if not item:
        raise HTTPException(status_code=404, detail="Plan item not found")
    if item.get("coach_assigned"):
        raise HTTPException(status_code=403, detail="Coach-assigned drills can only be removed by a coach")
    await db.plans.delete_one({"id": id})
    return OkOut(ok=True)


@router.post("/coach/plans", response_model=CreatedOut)
async def coach_assign_plan(body: CoachPlanCreate, coach_pin: str):
    await require_coach(coach_pin)
    if not await db.drills.find_one({"id": body.drill_id}):
        raise HTTPException(status_code=404, detail="Drill not found")
    q = {"team": body.target} if body.target in ("Men's Team", "Women's Team", "Alumni") else {"id": body.target}
    players = await db.players.find({**q, "active": True}, {"id": 1}).to_list(None)
    if not players:
        raise HTTPException(status_code=404, detail="No matching players")
    day = _valid_date(body.date)
    items = [PlanItem(player_id=p["id"], drill_id=body.drill_id, date=day, coach_assigned=True).model_dump()
             for p in players]
    await db.plans.insert_many(items)
    return CreatedOut(created=len(items))


# ---------- notifications ----------
@router.get("/notifications/{player_id}", response_model=list[Notification])
async def list_notifications(player_id: str):
    docs = await db.notifications.find({"player_id": player_id, "dismissed": False}, {"_id": 0}) \
        .sort("created_at", -1).limit(20).to_list(None)
    return [{**d, "created_at": aware(d["created_at"])} for d in docs]


@router.post("/notifications/{id}/dismiss", response_model=OkOut)
async def dismiss_notification(id: str):
    await db.notifications.update_one({"id": id}, {"$set": {"dismissed": True}})
    return OkOut(ok=True)
