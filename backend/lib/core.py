"""Shared app helpers: file storage, current member, HypePoints, notifications, analytics events."""
import uuid
from datetime import datetime, timezone
from pathlib import Path

from pymongo.errors import DuplicateKeyError
from fastapi import Depends, HTTPException, Request, UploadFile

from clerk_auth import require_user, verify_session_token
from lib.db import db
from lib.dates import today_iso

STORAGE = Path(__file__).parent.parent / "storage"
KINDS = {"audio", "covers", "videos", "images", "packages", "clips"}
for k in KINDS:
    (STORAGE / k).mkdir(parents=True, exist_ok=True)

ROLES = ["listener", "artist", "creator", "partner"]
DAILY_POINT_CAP = 150


def now() -> datetime:
    return datetime.now(timezone.utc)


def file_path(kind: str, name: str) -> Path:
    return STORAGE / kind / name


def file_url(kind: str, name: str) -> str:
    return f"/api/files/{kind}/{name}"


def local_from_url(url: str | None) -> str | None:
    if url and url.startswith("/api/files/"):
        _, _, _, kind, name = url.split("/", 4)
        p = file_path(kind, name)
        return str(p) if p.exists() else None
    return None


async def save_upload(up: UploadFile, kind: str, allowed: set[str], max_mb: int) -> str:
    ext = (Path(up.filename or "").suffix or "").lower()
    if ext not in allowed:
        raise HTTPException(400, f"Unsupported file type {ext or '?'} — allowed: {', '.join(sorted(allowed))}")
    name = f"{uuid.uuid4().hex}{ext}"
    dest = file_path(kind, name)
    size = 0
    with open(dest, "wb") as fh:
        while chunk := await up.read(1024 * 1024):
            size += len(chunk)
            if size > max_mb * 1024 * 1024:
                fh.close()
                dest.unlink(missing_ok=True)
                raise HTTPException(413, f"File too large (max {max_mb} MB)")
            fh.write(chunk)
    return name


async def current_member(user: dict = Depends(require_user)) -> dict:
    uid = user["user_id"]
    m = await db.users.find_one({"user_id": uid}, {"_id": 0})
    if not m:
        claims = user["claims"]
        m = {"user_id": uid, "display_name": claims.get("name") or "New member", "role": "listener", "onboarded": False,
             "bio": "", "avatar_url": "", "genres": [], "is_public": True, "hype_points": 0, "created_at": now(),
             "handle": "", "followers": 0}
        await db.users.update_one({"user_id": uid}, {"$setOnInsert": m}, upsert=True)
        m = await db.users.find_one({"user_id": uid}, {"_id": 0})
    return m


def require_roles(*roles: str):
    async def check(m: dict = Depends(current_member)) -> dict:
        if m["role"] not in roles:
            raise HTTPException(403, f"This action requires one of these roles: {', '.join(roles)}")
        return m
    return check


async def optional_member(request: Request) -> dict | None:
    auth = request.headers.get("authorization", "")
    if not auth.lower().startswith("bearer "):
        return None
    try:
        claims = verify_session_token(auth[7:])
    except HTTPException:
        return None
    return await db.users.find_one({"user_id": claims["sub"]}, {"_id": 0})


async def award(user_id: str, action: str, points: int, ref: str, label: str) -> int:
    """Grant HypePoints once per (action, ref), capped per day. Returns points granted."""
    day = today_iso()
    if await db.points_ledger.find_one({"user_id": user_id, "action": action, "ref": ref}):
        return 0
    agg = await db.points_ledger.aggregate([{"$match": {"user_id": user_id, "day": day, "points": {"$gt": 0}}},
                                            {"$group": {"_id": None, "s": {"$sum": "$points"}}}]).to_list(1)
    used = agg[0]["s"] if agg else 0
    grant = max(0, min(points, DAILY_POINT_CAP - used))
    if grant <= 0:
        return 0
    try:
        await db.points_ledger.insert_one({"id": str(uuid.uuid4()), "user_id": user_id, "action": action, "ref": ref, "label": label,
                                           "points": grant, "day": day, "created_at": now()})
    except DuplicateKeyError:  # concurrent duplicate action — already granted
        return 0
    await db.users.update_one({"user_id": user_id}, {"$inc": {"hype_points": grant}})
    return grant


async def notify(user_id: str, title: str, body: str, link: str = "") -> None:
    if not user_id or user_id.startswith("demo_"):
        return
    await db.notifications.insert_one({"id": str(uuid.uuid4()), "user_id": user_id, "title": title, "body": body,
                                       "link": link, "read": False, "created_at": now()})


async def log_event(track_id: str, owner_id: str, kind: str) -> None:
    await db.events.insert_one({"track_id": track_id, "owner_id": owner_id, "kind": kind, "day": today_iso(), "created_at": now()})


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    return fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "")

