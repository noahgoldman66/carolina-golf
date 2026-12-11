"""Coach-managed seasons (date ranges) for leaderboards and recaps."""
from datetime import date as Date

from fastapi import APIRouter, HTTPException

from lib.dates import today_iso
from lib.db import db
from lib.seasons import ACTIVE, list_seasons, pick_current
from models.golf import OkOut, Season, SeasonBase, SeasonsOut
from routers.golf import TZ, require_coach

router = APIRouter()


async def _validate(body: SeasonBase, exclude_id: str | None = None) -> None:
    try:
        s, e = Date.fromisoformat(body.start), Date.fromisoformat(body.end)
    except ValueError:
        raise HTTPException(status_code=422, detail="Dates must be valid YYYY-MM-DD")
    if s > e:
        raise HTTPException(status_code=422, detail="Season end must be on or after its start")
    for other in await list_seasons():
        if other["id"] != exclude_id and other["start"] <= body.end and body.start <= other["end"]:
            raise HTTPException(status_code=422, detail=f"Dates overlap with “{other['name']}”")


@router.get("/seasons", response_model=SeasonsOut)
async def get_seasons():
    seasons = await list_seasons()
    cur = pick_current(seasons, today_iso(TZ))
    return SeasonsOut(seasons=seasons, current_id=cur["id"] if cur else None)


@router.post("/coach/seasons", response_model=Season)
async def create_season(body: SeasonBase, coach_pin: str):
    await require_coach(coach_pin)
    await _validate(body)
    season = Season(**body.model_dump())
    await db.seasons.insert_one(season.model_dump())
    return season


@router.put("/coach/seasons/{id}", response_model=Season)
async def update_season(id: str, body: SeasonBase, coach_pin: str):
    await require_coach(coach_pin)
    if not await db.seasons.find_one({"id": id, **ACTIVE}):
        raise HTTPException(status_code=404, detail="Season not found")
    await _validate(body, exclude_id=id)
    await db.seasons.update_one({"id": id}, {"$set": body.model_dump()})
    return await db.seasons.find_one({"id": id}, {"_id": 0})


@router.delete("/coach/seasons/{id}", response_model=OkOut)
async def archive_season(id: str, coach_pin: str):
    """Soft-delete: the season disappears from pickers; scores are never touched."""
    await require_coach(coach_pin)
    res = await db.seasons.update_one({"id": id, **ACTIVE}, {"$set": {"archived": True}})
    if not res.matched_count:
        raise HTTPException(status_code=404, detail="Season not found")
    return OkOut(ok=True)
