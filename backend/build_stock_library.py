"""Build the local stock-footage library used by hypeJACK UGC renders.

Real videos from Wikimedia Commons with permissive licences (CC0 / Public domain / CC BY / CC BY-SA),
fetched once through the public Commons API (no key), trimmed and re-encoded to 9:16 540x960 24fps clips
and stored locally. Each clip keeps title, author, licence and source URL for attribution.
Run: python build_stock_library.py   (idempotent; skips clips already present)
"""
import asyncio
import re
import subprocess
import tempfile

import httpx

from lib.audio import FFMPEG
from lib.core import file_path, now
from lib.db import db

MOODS = {
    "party": ["dance party", "nightclub dancing", "party people dancing", "dj set", "disco dancing", "rave"],
    "crowd": ["concert crowd", "music festival crowd", "concert audience", "festival stage", "rock concert", "open air concert"],
    "dance": ["street dance", "breakdance", "dancers performance", "hip hop dance", "salsa dancing", "skateboarding"],
    "lights": ["stage lights concert", "fireworks", "laser show", "light show", "neon lights", "light painting"],
    "city": ["city night traffic", "city timelapse", "neon street night", "aerial city drone", "train window city", "night drive"],
    "calm": ["ocean waves", "sunset timelapse", "forest walk", "rain window", "beach sunset", "clouds timelapse"],
}
PER_MOOD = 10
BLOCK = ("trump", "obama", "biden", "putin", "president", "election", "campaign", "attack", "destruction", "war ", "protest",
         "police", "clash", "hurricane", "storm", "flood", "rendering", "memorial", "military", "army", "funeral", "church",
         "mosque", "temple", "religious", "jewish", "accident", "crash", "fire in", "simulation",
         "wiki", "screencast", "tutorial", "screen", "software", "interface")
OK_LICENSES = ("cc0", "public domain", "cc by")
UA = {"User-Agent": "YouHype/1.0 (contact@nexthit.example) httpx"}
API = "https://commons.wikimedia.org/w/api.php"


def strip_html(s: str) -> str:
    return re.sub(r"<[^>]+>", "", s or "").strip()[:120]


def transcode(src: str, dst: str, dur: float) -> bool:
    start = 1.0 if dur > 8 else 0.0
    cmd = [FFMPEG, "-y", "-v", "error", "-ss", f"{start}", "-t", "12", "-i", src, "-an",
           "-vf", "scale=540:960:force_original_aspect_ratio=increase,crop=540:960,fps=24",
           "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p", "-movflags", "+faststart", dst]
    return subprocess.run(cmd, timeout=240).returncode == 0


async def main():
    file_path("stock", "x").parent.mkdir(parents=True, exist_ok=True)
    async with httpx.AsyncClient(timeout=60, headers=UA, follow_redirects=True) as c:
        for mood, queries in MOODS.items():
            have = await db.stock_clips.count_documents({"mood": mood, "disabled": {"$ne": True}})
            for q in queries:
                if have >= PER_MOOD:
                    break
                r = await c.get(API, params={"action": "query", "format": "json", "generator": "search", "gsrnamespace": 6,
                                             "gsrsearch": f"filetype:video {q}", "gsrlimit": 20, "prop": "imageinfo",
                                             "iiprop": "url|size|mime|extmetadata", "iiextmetadatafilter": "LicenseShortName|Artist"})
                try:
                    pages = (r.json().get("query") or {}).get("pages", {})
                except ValueError:
                    print("commons", r.status_code, q); await asyncio.sleep(5); continue
                for p in pages.values():
                    if have >= PER_MOOD:
                        break
                    ii = (p.get("imageinfo") or [{}])[0]
                    lic = strip_html(ii.get("extmetadata", {}).get("LicenseShortName", {}).get("value", ""))
                    dur = float(ii.get("duration") or 0)
                    if not lic.lower().startswith(OK_LICENSES) or not (4 <= dur <= 900) or ii.get("size", 0) > 60e6:
                        continue
                    if any(b in p["title"].lower() for b in BLOCK) or sum(1 for d in await db.stock_clips.find({"title": {"$regex": "^" + re.escape(p["title"][5:20])}}).to_list(20)) >= 2:
                        continue  # keep footage neutral and varied (no politics/news/disasters, max 2 from one series)
                    cid = re.sub(r"[^a-z0-9]+", "-", p["title"].lower())[:70].strip("-")
                    if await db.stock_clips.find_one({"id": cid}):
                        continue
                    with tempfile.NamedTemporaryFile(suffix=".src") as tmp:
                        try:
                            async with c.stream("GET", ii["url"]) as resp:
                                async for chunk in resp.aiter_bytes():
                                    tmp.write(chunk)
                            tmp.flush()
                        except Exception:
                            continue
                        name = f"{cid}.mp4"
                        if not await asyncio.to_thread(transcode, tmp.name, str(file_path("stock", name)), dur):
                            continue
                    await db.stock_clips.insert_one({
                        "id": cid, "mood": mood, "name": name, "title": p["title"].removeprefix("File:"),
                        "author": strip_html(ii.get("extmetadata", {}).get("Artist", {}).get("value", "")) or "Wikimedia Commons contributor",
                        "license": lic, "source_url": ii.get("descriptionurl") or f"https://commons.wikimedia.org/wiki/{p['title']}",
                        "created_at": now()})
                    have += 1
                    print("ok", mood, cid, lic, flush=True)
                    await asyncio.sleep(1)
            print(mood, have)


if __name__ == "__main__":
    asyncio.run(main())
