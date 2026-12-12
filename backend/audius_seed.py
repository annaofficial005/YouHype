"""Real songs by independent artists from Audius (open music platform, public API, no key).
Rules: artist < 10k followers, genre tagged by the artist, original upload (no re-uploads/mixes), not AI-attributed,
fully streamable. 2 per genre -> For you (rendered as hypeJACK UGC with stock footage), 2 per genre -> ON AIR radio.
Run: python audius_seed.py"""
import asyncio
import re

import httpx

from lib.core import now
from lib.db import db

API = "https://api.audius.co/v1"
APP = {"app_name": "YouHype"}
GENRES = {
    "Pop": ["Pop", "Hyperpop"], "Hip-Hop": ["Hip-Hop/Rap", "Trap"], "Dance": ["House", "Disco", "Deep House", "Dance"],
    "Indie": ["Alternative"], "Latin": ["Latin", "Moombahton", "Reggae"], "R&B": ["R&B/Soul"], "Electronic": ["Electronic", "Techno"],
    "Rock": ["Rock", "Punk", "Metal"], "Folk": ["Folk", "Acoustic"], "Jazz": ["Jazz"], "Other": ["Funk", "Experimental"],
}
# Manele-Pop is intentionally absent: Audius has no genuine independent manele, and relabelling World/Latin songs would be wrong.
SEARCH: dict[str, list[str]] = {}
BAD = ("mix", "remix", "type beat", "sample", "clip", "podcast", "episode", "intro", "snippet", "cover", "bootleg", "flip", "edit", "loop")


def ok(t: dict, used: set) -> bool:
    u = t["user"]
    title = t["title"].lower()
    if u["follower_count"] >= 10000 or t.get("ai_attribution_user_id") or not t.get("is_streamable", True) or t.get("is_stream_gated"):
        return False
    if not (90 <= (t.get("duration") or 0) <= 480) or any(b in title for b in BAD) or u["id"] in used:
        return False
    if " - " in t["title"]:  # "Artist - Song" must name the uploader, otherwise it's a re-upload
        left = re.sub(r"[^a-z0-9]", "", t["title"].split(" - ")[0].lower())
        name = re.sub(r"[^a-z0-9]", "", (u["name"] + u["handle"]).lower())
        if left[:5] not in name:
            return False
    return True


async def fetch(c: httpx.AsyncClient, genre: str) -> list[dict]:
    out: list[dict] = []
    for g in GENRES[genre]:
        for path in ("/tracks/trending/underground", "/tracks/trending"):
            r = await c.get(API + path, params={**APP, "genre": g, "limit": 100})
            out += [t for t in r.json().get("data", []) if t.get("genre") == g]
    for q in SEARCH.get(genre, []):
        r = await c.get(API + "/tracks/search", params={**APP, "query": q, "limit": 50})
        out += [t for t in r.json().get("data", []) if t.get("genre") in GENRES[genre] + ["Latin", "Pop"]]
    return out


async def main():
    async with httpx.AsyncClient(timeout=30, follow_redirects=True) as c:
        for genre in GENRES:
            cands, used, picked = await fetch(c, genre), set(), []
            # quality: underground trending order; "few likes": prefer < 150 favourites
            cands.sort(key=lambda t: (t["favorite_count"] >= 150, -t.get("play_count", 0) // 200))
            for t in cands:
                if len(picked) == 4:
                    break
                if ok(t, used):
                    used.add(t["user"]["id"])
                    picked.append(t)
            for i, t in enumerate(picked):
                art = t.get("artwork") or {}
                await db.indie_tracks.update_one({"id": f"au-{t['id']}"}, {"$set": {
                    "audius_id": t["id"], "title": t["title"][:90], "artist": t["user"]["name"][:60], "artist_handle": t["user"]["handle"],
                    "genre": genre, "audius_genre": t["genre"], "mood": t.get("mood") or "", "followers": t["user"]["follower_count"],
                    "favorites": t["favorite_count"], "plays": t.get("play_count", 0), "duration": t["duration"],
                    "artwork_url": art.get("480x480") or art.get("150x150") or "", "permalink": f"https://audius.co{t['permalink']}",
                    "license": t.get("license") or "All rights reserved", "featured": i < 2, "radio": i >= 2, "active": True},
                    "$setOnInsert": {"id": f"au-{t['id']}", "likes": 0, "votes": 0, "video_status": "none", "video_url": "",
                                     "thumb_url": "", "created_at": now()}}, upsert=True)
            print(genre, [(t["user"]["name"], t["title"][:30], t["user"]["follower_count"], t["favorite_count"]) for t in picked], flush=True)


if __name__ == "__main__":
    asyncio.run(main())
