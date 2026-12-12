"""Render the For you feed: for each featured independent song, take its best 10 seconds and cut it with
beat-synced stock footage that matches the song's atmosphere. Run: python render_foryou.py"""
import asyncio
import logging

import httpx

from lib.audio import analyze
from lib.core import file_path, file_url
from lib.db import db
from lib.render import render_video
from lib.stock import pick_clips
from routers.indie import AUDIUS_STREAM

STYLE = {"Hip-Hop": "urban", "Dance": "festival", "Electronic": "festival", "Latin": "dance challenge", "Pop": "trending",
         "R&B": "lifestyle", "Rock": "festival", "Indie": "pov", "Folk": "cinematic", "Jazz": "cinematic", "Other": "trending"}
log = logging.getLogger("foryou")


async def render_one(c: httpx.AsyncClient, d: dict) -> None:
    audio = file_path("audio", f"{d['id']}.mp3")
    if not audio.exists():
        r = await c.get(AUDIUS_STREAM.format(d["audius_id"]))
        r.raise_for_status()
        audio.write_bytes(r.content)
    a = await asyncio.to_thread(analyze, str(audio), 10.0)
    h = a["highlights"][0] if a["highlights"] else {"start": 0}
    style = STYLE.get(d["genre"], "trending")
    clips, credits = await pick_clips(a["energy"], a["bpm"], style, 6, hash(d["id"]) % 10_000)
    name = f"foryou-{d['id']}"
    await asyncio.to_thread(
        render_video, audio_path=str(audio), start=h["start"], duration=10, beats=a["beats"], images=[],
        hook=f"New {d['genre']} find", captions=[f"{d['artist']} · independent artist"], cta="Full song on YouHype",
        artist=d["artist"], title=d["title"], style=style, platform="tiktok",
        out_path=str(file_path("videos", name + ".mp4")), thumb_path=str(file_path("images", name + ".jpg")), clips=clips)
    await db.indie_tracks.update_one({"id": d["id"]}, {"$set": {
        "video_status": "done", "video_url": file_url("videos", name + ".mp4"), "thumb_url": file_url("images", name + ".jpg"),
        "highlight_start": h["start"], "footage_credits": credits, "bpm": a["bpm"], "energy": a["energy"]}})


async def main():
    async with httpx.AsyncClient(timeout=120, follow_redirects=True) as c:
        async for d in db.indie_tracks.find({"featured": True, "active": {"$ne": False}, "video_status": {"$ne": "done"}}):
            try:
                await render_one(c, d)
                print("ok", d["genre"], d["title"], flush=True)
            except Exception as exc:  # keep going; the song still plays from Audius without a video
                log.exception("render %s", d["id"])
                await db.indie_tracks.update_one({"id": d["id"]}, {"$set": {"video_status": "failed"}})
                print("fail", d["title"], exc, flush=True)


if __name__ == "__main__":
    asyncio.run(main())
