"""Men's Power Rankings rounds: one shared array in settings {key: "power_rounds"} so every phone syncs."""
import json
from pathlib import Path

from fastapi import APIRouter

from lib.db import db
from models.golf import PowerRoundsIn, PowerRoundsOut
from routers.golf import require_coach

router = APIRouter()
KEY = "power_rounds"
SEED_FILE = Path(__file__).resolve().parent.parent / "data" / "initial_power_rounds.json"


@router.get("/power-rounds", response_model=PowerRoundsOut)
async def get_power_rounds():
    doc = await db.settings.find_one({"key": KEY}, {"_id": 0})
    if doc is None:  # first read: seed with the default spreadsheet rounds
        rounds = json.loads(SEED_FILE.read_text())
        await db.settings.update_one({"key": KEY}, {"$setOnInsert": {"value": rounds}}, upsert=True)
        doc = await db.settings.find_one({"key": KEY}, {"_id": 0})
    return PowerRoundsOut(rounds=doc["value"])


@router.post("/coach/power-rounds", response_model=PowerRoundsOut)
async def save_power_rounds(body: PowerRoundsIn, coach_pin: str):
    await require_coach(coach_pin)
    rounds = [r.model_dump() for r in body.rounds]
    await db.settings.update_one({"key": KEY}, {"$set": {"value": rounds}}, upsert=True)
    return PowerRoundsOut(rounds=rounds)
