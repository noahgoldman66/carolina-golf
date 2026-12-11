"""Season date ranges: resolve which season a leaderboard / recap covers."""
from typing import Optional

from fastapi import HTTPException

from lib.db import db

ACTIVE = {"archived": {"$ne": True}}


async def list_seasons() -> list[dict]:
    return await db.seasons.find(ACTIVE, {"_id": 0}).sort("start", -1).to_list(None)


def pick_current(seasons: list[dict], today: str) -> Optional[dict]:
    """Season containing today; otherwise the most recently started one; otherwise none (all time)."""
    live = [s for s in seasons if s["start"] <= today <= s["end"]]
    if live:
        return live[0]
    past = sorted((s for s in seasons if s["start"] <= today), key=lambda s: s["start"], reverse=True)
    return past[0] if past else None


async def resolve_season(season_id: Optional[str], today: str) -> Optional[dict]:
    if season_id == "all":
        return None
    if season_id and season_id != "current":
        doc = await db.seasons.find_one({"id": season_id, **ACTIVE}, {"_id": 0})
        if not doc:
            raise HTTPException(status_code=404, detail="Season not found")
        return doc
    return pick_current(await list_seasons(), today)


def date_filter(season: Optional[dict]) -> dict:
    return {"date": {"$gte": season["start"], "$lte": season["end"]}} if season else {}
