"""Independent-artist songs (Audius) for the For you feed and the ON AIR underground chart: like + weekly vote."""
from fastapi import APIRouter, Depends, HTTPException, Request
from pymongo.errors import DuplicateKeyError

from lib.core import award, current_member, now, optional_member
from lib.db import db
from models.schemas import IndieArtist, IndieReact, IndieTrack
from routers.community import week_key

router = APIRouter()
AUDIUS_STREAM = "https://api.audius.co/v1/tracks/{}/stream?app_name=YouHype"


FLAGS = ("liked", "voted", "saved", "following")


def to_indie(d: dict, f: dict | None = None) -> IndieTrack:
    f = f or {}
    return IndieTrack(**{k: v for k, v in d.items() if k in IndieTrack.model_fields and k not in FLAGS + ("stream_url",)},
                      stream_url=AUDIUS_STREAM.format(d["audius_id"]), liked=d["id"] in f.get("liked", ()), voted=d["id"] in f.get("voted", ()),
                      saved=d["id"] in f.get("saved", ()), following=f"audius:{d.get('artist_handle', '')}" in f.get("following", ()))


async def _flags(user_id: str | None, docs: list[dict]) -> dict:
    if not user_id:
        return {}
    ids = [d["id"] for d in docs] + [f"audius:{d.get('artist_handle', '')}" for d in docs]
    rs = await db.reactions.find({"user_id": user_id, "target_id": {"$in": ids},
                                  "kind": {"$in": ["indie_like", "indie_save", "indie_follow", f"indie_vote_{week_key()}"]}}).to_list(1000)
    name = {"indie_like": "liked", "indie_save": "saved", "indie_follow": "following"}
    out: dict = {k: set() for k in FLAGS}
    for r in rs:
        out[name.get(r["kind"], "voted")].add(r["target_id"])
    return out


@router.get("/indie", response_model=list[IndieTrack])
async def indie(request: Request, genre: str = "", slot: str = "foryou"):
    q: dict = {"active": {"$ne": False}, "radio" if slot == "radio" else "featured": True}
    if genre:
        q["genre"] = genre
    sort = [("votes", -1), ("likes", -1)] if slot == "radio" else [("genre", 1), ("favorites", 1)]
    docs = await db.indie_tracks.find(q, {"_id": 0}).sort(sort).to_list(200)
    me = await optional_member(request)
    f = await _flags(me["user_id"] if me else None, docs)
    return [to_indie(d, f) for d in docs]


async def _get(tid: str) -> dict:
    d = await db.indie_tracks.find_one({"id": tid, "active": {"$ne": False}}, {"_id": 0})
    if not d:
        raise HTTPException(404, "Song not found")
    return d


@router.post("/indie/{tid}/like", response_model=IndieReact)
async def like(tid: str, m: dict = Depends(current_member)):
    await _get(tid)
    key = {"user_id": m["user_id"], "target_id": tid, "kind": "indie_like"}
    pts = 0
    if await db.reactions.find_one_and_delete(key):
        await db.indie_tracks.update_one({"id": tid, "likes": {"$gt": 0}}, {"$inc": {"likes": -1}})
    else:
        try:
            await db.reactions.insert_one({**key, "created_at": now()})
            await db.indie_tracks.update_one({"id": tid}, {"$inc": {"likes": 1}})
            pts = await award(m["user_id"], "like", 1, tid, "Liked an independent song")
        except DuplicateKeyError:
            pass  # double tap: already liked
    d = await _get(tid)
    return IndieReact(track=to_indie(d, await _flags(m["user_id"], [d])), points=pts)


async def _toggle(user_id: str, target: str, kind: str) -> bool:
    """Flip a per-user marker; returns True if it is now on."""
    key = {"user_id": user_id, "target_id": target, "kind": kind}
    if await db.reactions.find_one_and_delete(key):
        return False
    try:
        await db.reactions.insert_one({**key, "created_at": now()})
    except DuplicateKeyError:
        pass
    return True


@router.post("/indie/{tid}/save", response_model=IndieReact)
async def save(tid: str, m: dict = Depends(current_member)):
    await _get(tid)
    await _toggle(m["user_id"], tid, "indie_save")
    d = await _get(tid)
    return IndieReact(track=to_indie(d, await _flags(m["user_id"], [d])))


@router.post("/indie/{tid}/follow", response_model=IndieReact)
async def follow(tid: str, m: dict = Depends(current_member)):
    """Follow the independent artist behind this song (shows up in Library > Following)."""
    d = await _get(tid)
    await _toggle(m["user_id"], f"audius:{d['artist_handle']}", "indie_follow")
    return IndieReact(track=to_indie(d, await _flags(m["user_id"], [d])))


async def library_extras(user_id: str) -> dict:
    """Independent songs the member liked/saved and independent artists they follow — for /me/library."""
    rs = await db.reactions.find({"user_id": user_id, "kind": {"$in": ["indie_like", "indie_save", "indie_follow"]}}).sort("created_at", -1).to_list(1000)
    ids = [r["target_id"] for r in rs if r["kind"] != "indie_follow"]
    docs = {d["id"]: d for d in await db.indie_tracks.find({"id": {"$in": ids}, "active": {"$ne": False}}, {"_id": 0}).to_list(1000)}
    f = await _flags(user_id, list(docs.values()))
    pick = lambda kind: [to_indie(docs[r["target_id"]], f) for r in rs if r["kind"] == kind and r["target_id"] in docs]  # noqa: E731
    handles = [r["target_id"].removeprefix("audius:") for r in rs if r["kind"] == "indie_follow"]
    arts = {d["artist_handle"]: d for d in await db.indie_tracks.find({"artist_handle": {"$in": handles}}, {"_id": 0}).to_list(500)}
    following = [IndieArtist(handle=h, name=arts[h]["artist"], genre=arts[h]["genre"], artwork_url=arts[h]["artwork_url"],
                             permalink=f"https://audius.co/{h}") for h in handles if h in arts]
    return {"liked_indie": pick("indie_like"), "saved_indie": pick("indie_save"), "following_indie": following}


@router.post("/indie/{tid}/vote", response_model=IndieReact)
async def vote(tid: str, m: dict = Depends(current_member)):
    """One vote per song per week (ON AIR underground chart). Votes earn the same points whoever you vote for."""
    await _get(tid)
    pts = 0
    try:
        await db.reactions.insert_one({"user_id": m["user_id"], "target_id": tid, "kind": f"indie_vote_{week_key()}", "created_at": now()})
        await db.indie_tracks.update_one({"id": tid}, {"$inc": {"votes": 1}})
        pts = await award(m["user_id"], "vote", 2, f"{tid}:{week_key()}", "Voted for an independent song")
    except DuplicateKeyError:
        raise HTTPException(409, "You already voted for this song this week")
    d = await _get(tid)
    return IndieReact(track=to_indie(d, await _flags(m["user_id"], [d])), points=pts)
