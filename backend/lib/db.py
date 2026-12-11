"""Shared Mongo handle — import `client`/`db` from here (server.py, routers, seed.py)."""

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

load_dotenv(Path(__file__).parent.parent / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

logger = logging.getLogger(__name__)

# One entry per collection: every field a route filters, sorts, or dedupes on. Applied by ensure_indexes() at startup.
INDEXES: dict[str, list[IndexModel]] = {
    "status_checks": [IndexModel([("timestamp", DESCENDING)], name="timestamp_desc")],
    "players": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "drills": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "attempts": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("created_at", DESCENDING)], name="created_desc"),
        IndexModel([("player_id", ASCENDING), ("created_at", ASCENDING)], name="player_created"),
        IndexModel([("drill_id", ASCENDING)], name="drill"),
        IndexModel([("date", ASCENDING)], name="date"),
    ],
    "pin_failures": [IndexModel([("key", ASCENDING)], name="key", unique=True)],
    "settings": [IndexModel([("key", ASCENDING)], name="key", unique=True)],
    "favorites": [IndexModel([("player_id", ASCENDING)], name="player", unique=True)],
    "plans": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("player_id", ASCENDING), ("date", ASCENDING)], name="player_date"),
        IndexModel([("date", ASCENDING)], name="date"),
    ],
    "notifications": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("player_id", ASCENDING), ("dismissed", ASCENDING), ("created_at", DESCENDING)], name="player_open"),
    ],
    "feed_events": [IndexModel([("created_at", DESCENDING)], name="created_desc")],
    "player_badges": [IndexModel([("player_id", ASCENDING), ("badge", ASCENDING), ("tier", ASCENDING)], name="player_badge", unique=True)],
    "challenges": [IndexModel([("to_id", ASCENDING), ("drill_id", ASCENDING), ("status", ASCENDING)], name="to_drill_status")],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)
