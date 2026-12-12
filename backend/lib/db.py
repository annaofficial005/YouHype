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
    "users": [IndexModel([("user_id", ASCENDING)], name="user_id", unique=True)],
    "tracks": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("owner_id", ASCENDING), ("created_at", DESCENDING)], name="owner_created"),
               IndexModel([("published", ASCENDING), ("trend", DESCENDING)], name="pub_trend")],
    "videos": [IndexModel([("published", ASCENDING), ("created_at", DESCENDING)], name="pub_created"), IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("track_id", ASCENDING)], name="track"),
               IndexModel([("owner_id", ASCENDING), ("created_at", DESCENDING)], name="owner_created"), IndexModel([("batch_id", ASCENDING)], name="batch")],
    "reactions": [IndexModel([("user_id", ASCENDING), ("target_id", ASCENDING), ("kind", ASCENDING)], name="uniq", unique=True)],
    "follows": [IndexModel([("user_id", ASCENDING), ("artist_id", ASCENDING)], name="uniq", unique=True)],
    "events": [IndexModel([("owner_id", ASCENDING), ("day", ASCENDING)], name="owner_day")],
    "points_ledger": [IndexModel([("user_id", ASCENDING), ("action", ASCENDING), ("ref", ASCENDING)], name="uniq_action")],
    "contest_votes": [IndexModel([("contest_id", ASCENDING), ("device_id", ASCENDING)], name="contest_device", unique=True),
                      IndexModel([("contest_id", ASCENDING), ("ip", ASCENDING)], name="contest_ip")],
    "radio_votes": [IndexModel([("user_id", ASCENDING), ("week", ASCENDING), ("entry_id", ASCENDING)], name="uniq", unique=True)],
    "notifications": [IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created")],
    "applications": [IndexModel([("campaign_id", ASCENDING), ("creator_id", ASCENDING)], name="uniq", unique=True),
                     IndexModel([("creator_id", ASCENDING), ("status", ASCENDING)], name="creator_status")],
    "yt_picks": [IndexModel([("featured", ASCENDING), ("genre", ASCENDING), ("views", ASCENDING)], name="featured_genre_views")],
    "revive": [IndexModel([("id", ASCENDING)], name="id")],
    "campaigns": [IndexModel([("id", ASCENDING)], name="id"), IndexModel([("status", ASCENDING), ("created_at", DESCENDING)], name="status_created"),
                  IndexModel([("owner_id", ASCENDING)], name="owner")],
    "radio_entries": [IndexModel([("week", ASCENDING), ("votes", DESCENDING)], name="week_votes")],
    "redemptions": [IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created")],
    "listen_guard": [IndexModel([("key", ASCENDING)], name="key")],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)
