"""Tracks, discovery feed, reactions, artists, search, profile, library, playlists, notifications, files."""
import re
import uuid

from pymongo.errors import DuplicateKeyError

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse

from lib.core import KINDS, award, current_member, file_path, log_event, notify, now, optional_member, client_ip
from lib.db import db
from lib.audio import hypescore
from models.schemas import (ArtistOut, FeedItem, Library, MyState, Notification, Playlist, PlaylistIn, PlaylistTrackIn,
                            Profile, ProfileUpdate, ReactIn, ReactOut, SearchOut, Stats, Track, Video, ReviveSong, Campaign)

router = APIRouter()

GENRES = ["Pop", "Dance", "Electronic", "Hip-Hop", "R&B", "Rock", "Indie", "Latin", "Manele-Pop", "Folk", "Jazz", "Other"]


def to_track(d: dict, full: bool = False) -> Track:
    a = d.get("analysis") or {}
    return Track(**{k: v for k, v in d.items() if k not in ("analysis", "_id", "beats")},
                 bpm=a.get("bpm", 0), key=a.get("key", ""), duration=a.get("duration", 0),
                 analysis=a if (full and a) else None)


def to_video(d: dict) -> Video:
    return Video(**{k: v for k, v in d.items() if k != "_id"})


PUBLIC = {"published": True}


@router.get("/genres", response_model=list[str])
async def genres():
    return GENRES


@router.get("/tracks", response_model=list[Track])
async def list_tracks(q: str = "", genre: str = "", sort: str = "trending", catalog: str = "", limit: int = 30):
    f: dict = dict(PUBLIC)
    if q:
        rx = re.compile(re.escape(q), re.I)
        f["$or"] = [{"title": rx}, {"artist_name": rx}, {"genre": rx}]
    if genre:
        f["genre"] = genre
    if catalog in ("0", "1"):
        f["is_catalog"] = catalog == "1"
    order = {"new": [("created_at", -1)], "hype": [("hypescore.score", -1)]}.get(sort, [("trend", -1), ("created_at", -1)])
    docs = await db.tracks.find(f, {"_id": 0, "analysis": 0}).sort(order).limit(min(limit, 100)).to_list(100)
    return [to_track(d) for d in docs]


@router.get("/tracks/{track_id}", response_model=Track)
async def get_track(track_id: str):
    d = await db.tracks.find_one({"id": track_id}, {"_id": 0})
    if not d:
        raise HTTPException(404, "Track not found")
    return to_track(d, full=True)


async def _state(uid: str | None, track_id: str, owner_id: str) -> MyState:
    if not uid:
        return MyState()
    kinds = {r["kind"] async for r in db.reactions.find({"user_id": uid, "target_id": track_id})}
    fol = await db.follows.find_one({"user_id": uid, "artist_id": owner_id})
    return MyState(liked="like" in kinds, saved="save" in kinds, voted="vote" in kinds, following=bool(fol))


@router.get("/tracks/{track_id}/state", response_model=MyState)
async def track_state(track_id: str, m: dict = Depends(current_member)):
    t = await db.tracks.find_one({"id": track_id}, {"owner_id": 1})
    if not t:
        raise HTTPException(404, "Track not found")
    return await _state(m["user_id"], track_id, t["owner_id"])


async def refresh_trend_and_score(track_id: str):
    t = await db.tracks.find_one({"id": track_id}, {"_id": 0})
    if not t:
        return
    s = t["stats"]
    trend = s["plays"] + 3 * s["likes"] + 4 * s["saves"] + 5 * s["shares"] + 4 * s["votes"]
    upd = {"trend": trend}
    if t.get("analysis"):
        upd["hypescore"] = hypescore(t["analysis"], s)
    await db.tracks.update_one({"id": track_id}, {"$set": upd})


@router.post("/tracks/{track_id}/play", response_model=Stats)
async def play(track_id: str, request: Request):
    t = await db.tracks.find_one({"id": track_id}, {"owner_id": 1})
    if not t:
        raise HTTPException(404, "Track not found")
    key = f"{client_ip(request)}:{track_id}"
    # count at most one play per IP per track per 30 minutes
    recent = await db.play_guard.find_one({"key": key})
    if not recent or (now() - recent["at"].replace(tzinfo=now().tzinfo)).total_seconds() > 1800:
        await db.play_guard.update_one({"key": key}, {"$set": {"key": key, "at": now()}}, upsert=True)
        await db.tracks.update_one({"id": track_id}, {"$inc": {"stats.plays": 1}})
        await log_event(track_id, t["owner_id"], "plays")
        await refresh_trend_and_score(track_id)
    d = await db.tracks.find_one({"id": track_id}, {"stats": 1})
    return Stats(**d["stats"])


@router.post("/tracks/{track_id}/react", response_model=ReactOut)
async def react(track_id: str, body: ReactIn, m: dict = Depends(current_member)):
    t = await db.tracks.find_one({"id": track_id}, {"_id": 0, "owner_id": 1, "title": 1})
    if not t:
        raise HTTPException(404, "Track not found")
    uid, kind = m["user_id"], body.kind
    field = {"like": "likes", "save": "saves", "vote": "votes", "share": "shares"}[kind]
    pts = 0
    if kind == "share":
        await db.tracks.update_one({"id": track_id}, {"$inc": {"stats.shares": 1}})
        await log_event(track_id, t["owner_id"], "shares")
        pts = await award(uid, "share", 2, track_id, f"Shared {t['title']}")
    else:
        existing = await db.reactions.find_one({"user_id": uid, "target_id": track_id, "kind": kind})
        if existing:
            await db.reactions.delete_one({"_id": existing["_id"]})
            await db.tracks.update_one({"id": track_id}, {"$inc": {f"stats.{field}": -1}})
        else:
            if kind == "vote" and uid == t["owner_id"]:
                raise HTTPException(400, "You can't vote for your own track")
            try:
                await db.reactions.insert_one({"user_id": uid, "target_id": track_id, "kind": kind, "created_at": now()})
            except DuplicateKeyError:  # double-tap: first request already counted it
                d = await db.tracks.find_one({"id": track_id}, {"stats": 1})
                return ReactOut(stats=Stats(**d["stats"]), state=await _state(uid, track_id, t["owner_id"]), points=0)
            await db.tracks.update_one({"id": track_id}, {"$inc": {f"stats.{field}": 1}})
            await log_event(track_id, t["owner_id"], field)
            pts = await award(uid, f"discover_{kind}", 1 if kind != "vote" else 2, track_id, f"{kind.title()} on {t['title']}")
            if kind == "vote":
                await notify(t["owner_id"], "New vote", f"{m['display_name']} voted for {t['title']}", f"/track/{track_id}")
    await refresh_trend_and_score(track_id)
    d = await db.tracks.find_one({"id": track_id}, {"stats": 1})
    return ReactOut(stats=Stats(**d["stats"]), state=await _state(uid, track_id, t["owner_id"]), points=pts)


@router.get("/feed", response_model=list[FeedItem])
async def feed(limit: int = 30, genre: str = ""):
    gf = {"genre": genre} if genre else {}
    vf: dict = {"published": True, "status": "done"}
    if genre:
        vf["track_id"] = {"$in": [t["id"] async for t in db.tracks.find({**PUBLIC, **gf}, {"id": 1})]}
    vids = await db.videos.find(vf, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit)
    ids = {v["track_id"] for v in vids}
    tracks = {t["id"]: t async for t in db.tracks.find({"id": {"$in": list(ids)}}, {"_id": 0, "analysis": 0})}
    items = [FeedItem(kind="video", track=to_track(tracks[v["track_id"]]), video=to_video(v)) for v in vids if v["track_id"] in tracks]
    covered = {i.track.id for i in items}
    rest = await db.tracks.find({**PUBLIC, **gf, "id": {"$nin": list(covered)}}, {"_id": 0, "analysis": 0}).sort("trend", -1).limit(limit).to_list(limit)
    items += [FeedItem(kind="track", track=to_track(t)) for t in rest]
    # interleave videos and tracks for a varied feed
    v_items = [i for i in items if i.kind == "video"]
    t_items = [i for i in items if i.kind == "track"]
    out = []
    while v_items or t_items:
        if v_items: out.append(v_items.pop(0))
        if t_items: out.append(t_items.pop(0))
    return out[:limit]


@router.get("/artists/{user_id}", response_model=ArtistOut)
async def artist(user_id: str, request: Request):
    p = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not p or (not p.get("is_public", True)):
        raise HTTPException(404, "Artist not found")
    tracks = await db.tracks.find({"owner_id": user_id, **PUBLIC}, {"_id": 0, "analysis": 0}).sort("created_at", -1).to_list(100)
    vids = await db.videos.find({"owner_id": user_id, "published": True, "status": "done"}, {"_id": 0}).to_list(100)
    me = await optional_member(request)
    following = bool(me and await db.follows.find_one({"user_id": me["user_id"], "artist_id": user_id}))
    return ArtistOut(profile=Profile(**p), tracks=[to_track(t) for t in tracks], videos=[to_video(v) for v in vids], following=following)


@router.post("/artists/{user_id}/follow", response_model=MyState)
async def follow(user_id: str, m: dict = Depends(current_member)):
    if user_id == m["user_id"]:
        raise HTTPException(400, "You can't follow yourself")
    if not await db.users.find_one({"user_id": user_id}):
        raise HTTPException(404, "Artist not found")
    ex = await db.follows.find_one({"user_id": m["user_id"], "artist_id": user_id})
    if ex:
        await db.follows.delete_one({"_id": ex["_id"]})
        await db.users.update_one({"user_id": user_id}, {"$inc": {"followers": -1}})
    else:
        await db.follows.insert_one({"user_id": m["user_id"], "artist_id": user_id, "created_at": now()})
        await db.users.update_one({"user_id": user_id}, {"$inc": {"followers": 1}})
        await award(m["user_id"], "follow", 1, user_id, "Followed an artist")
        await notify(user_id, "New follower", f"{m['display_name']} started following you", f"/artist/{user_id}")
    return MyState(following=not ex)


@router.get("/search", response_model=SearchOut)
async def search(q: str):
    if len(q.strip()) < 1:
        return SearchOut(tracks=[], artists=[], revive=[], campaigns=[])
    rx = re.compile(re.escape(q.strip()), re.I)
    tracks = await db.tracks.find({**PUBLIC, "$or": [{"title": rx}, {"artist_name": rx}, {"genre": rx}]}, {"_id": 0, "analysis": 0}).limit(20).to_list(20)
    artists = await db.users.find({"is_public": True, "role": "artist", "display_name": rx}, {"_id": 0}).limit(10).to_list(10)
    rev = await db.revive.find({"$or": [{"title": rx}, {"artist": rx}, {"genre": rx}, {"country": rx}]}, {"_id": 0}).limit(10).to_list(10)
    camps = await db.campaigns.find({"$or": [{"title": rx}, {"track_title": rx}]}, {"_id": 0}).limit(10).to_list(10)
    return SearchOut(tracks=[to_track(t) for t in tracks], artists=[Profile(**a) for a in artists],
                     revive=[ReviveSong(**r) for r in rev], campaigns=[Campaign(**c) for c in camps])


# ---- profile ----
@router.get("/me", response_model=Profile)
async def me(m: dict = Depends(current_member)):
    return Profile(**m)


@router.put("/me", response_model=Profile)
async def update_me(body: ProfileUpdate, m: dict = Depends(current_member)):
    await db.users.update_one({"user_id": m["user_id"]}, {"$set": {**body.model_dump(), "onboarded": True}})
    await db.tracks.update_many({"owner_id": m["user_id"]}, {"$set": {"artist_name": body.display_name}})
    if not m.get("onboarded"):
        await award(m["user_id"], "welcome", 10, "welcome", "Joined YouHype")
    return Profile(**(await db.users.find_one({"user_id": m["user_id"]}, {"_id": 0})))


@router.get("/me/notifications", response_model=list[Notification])
async def notifications(m: dict = Depends(current_member)):
    docs = await db.notifications.find({"user_id": m["user_id"]}, {"_id": 0}).sort("created_at", -1).limit(50).to_list(50)
    return [Notification(**d) for d in docs]


@router.post("/me/notifications/read", response_model=dict)
async def read_notifications(m: dict = Depends(current_member)):
    await db.notifications.update_many({"user_id": m["user_id"]}, {"$set": {"read": True}})
    return {"ok": True}


@router.get("/me/library", response_model=Library)
async def library(m: dict = Depends(current_member)):
    uid = m["user_id"]
    async def by_kind(kind):
        ids = [r["target_id"] async for r in db.reactions.find({"user_id": uid, "kind": kind}).sort("created_at", -1)]
        docs = {t["id"]: t async for t in db.tracks.find({"id": {"$in": ids}}, {"_id": 0, "analysis": 0})}
        return [to_track(docs[i]) for i in ids if i in docs]
    fol_ids = [f["artist_id"] async for f in db.follows.find({"user_id": uid})]
    fol = await db.users.find({"user_id": {"$in": fol_ids}}, {"_id": 0}).to_list(200)
    pls = await db.playlists.find({"owner_id": uid}, {"_id": 0}).sort("created_at", -1).to_list(100)
    from routers.indie import library_extras  # local import: indie imports community which imports tracks
    return Library(liked=await by_kind("like"), saved=await by_kind("save"), following=[Profile(**p) for p in fol],
                   playlists=[Playlist(**p) for p in pls], **await library_extras(uid))


@router.post("/playlists", response_model=Playlist)
async def create_playlist(body: PlaylistIn, m: dict = Depends(current_member)):
    p = Playlist(id=str(uuid.uuid4()), owner_id=m["user_id"], name=body.name.strip(), track_ids=[], created_at=now())
    await db.playlists.insert_one(p.model_dump())
    return p


@router.get("/playlists/{pid}", response_model=list[Track])
async def playlist_tracks(pid: str, m: dict = Depends(current_member)):
    p = await db.playlists.find_one({"id": pid, "owner_id": m["user_id"]})
    if not p:
        raise HTTPException(404, "Playlist not found")
    docs = {t["id"]: t async for t in db.tracks.find({"id": {"$in": p["track_ids"]}}, {"_id": 0, "analysis": 0})}
    return [to_track(docs[i]) for i in p["track_ids"] if i in docs]


@router.post("/playlists/{pid}/tracks", response_model=Playlist)
async def add_to_playlist(pid: str, body: PlaylistTrackIn, m: dict = Depends(current_member)):
    if not await db.tracks.find_one({"id": body.track_id}):
        raise HTTPException(404, "Track not found")
    r = await db.playlists.find_one_and_update({"id": pid, "owner_id": m["user_id"]}, {"$addToSet": {"track_ids": body.track_id}},
                                               projection={"_id": 0}, return_document=True)
    if not r:
        raise HTTPException(404, "Playlist not found")
    return Playlist(**r)


@router.delete("/playlists/{pid}/tracks/{track_id}", response_model=Playlist)
async def remove_from_playlist(pid: str, track_id: str, m: dict = Depends(current_member)):
    r = await db.playlists.find_one_and_update({"id": pid, "owner_id": m["user_id"]}, {"$pull": {"track_ids": track_id}},
                                               projection={"_id": 0}, return_document=True)
    if not r:
        raise HTTPException(404, "Playlist not found")
    return Playlist(**r)


@router.delete("/playlists/{pid}", response_model=dict)
async def delete_playlist(pid: str, m: dict = Depends(current_member)):
    r = await db.playlists.delete_one({"id": pid, "owner_id": m["user_id"]})
    if not r.deleted_count:
        raise HTTPException(404, "Playlist not found")
    return {"ok": True}


@router.get("/files/{kind}/{name}")
async def serve_file(kind: str, name: str):
    if kind not in KINDS or "/" in name or ".." in name:
        raise HTTPException(404, "Not found")
    p = file_path(kind, name)
    if not p.exists():
        raise HTTPException(404, "Not found")
    headers = {"Cache-Control": "public, max-age=86400"}
    if kind in ("packages",):
        return FileResponse(p, filename=name, headers=headers)
    return FileResponse(p, headers=headers)
