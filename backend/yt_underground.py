"""Find real songs by unknown artists on YouTube: channel < 10k subscribers, genre keyword in title/description,
uploaded by the artist's own channel, no AI/compilation uploads. 2 per genre go to the For you feed,
2 per genre to the ON AIR underground chart. Played only via the official YouTube embed.
Run: python yt_underground.py"""
import asyncio
import json
import re

import httpx

from lib.db import db

GENRES = {
    "Pop": (["pop"], ["new pop song official video", "indie pop single official music video", "pop artist debut single"]),
    "Hip-Hop": (["rap", "hip hop", "hip-hop", "trap", "drill"], ["underground rap official video", "new rapper official music video", "hip hop single official video"]),
    "Dance": (["dance", "house", "club", "disco"], ["house music official video new artist", "dance pop single official video", "club track official video"]),
    "Indie": (["indie"], ["indie rock band official video", "bedroom indie official music video", "indie band new single"]),
    "Latin": (["reggaeton", "latin", "bachata", "cumbia", "salsa"], ["reggaeton nuevo video oficial artista", "bachata video oficial nuevo", "cumbia video oficial nuevo artista"]),
    "R&B": (["r&b", "rnb", "r'n'b"], ["r&b singer official music video", "rnb new single official video", "alt r&b official video"]),
    "Electronic": (["electronic", "techno", "synthwave", "synth", "edm"], ["techno official video producer", "synthwave official music video", "electronic music official video"]),
    "Rock": (["rock", "punk", "grunge", "metal"], ["rock band official music video new", "punk rock official video", "alternative rock band official video"]),
    "Manele-Pop": (["manele", "manea", "manelele", "lautar"], ["manele noi videoclip oficial", "manele noi official video 2026", "manea noua videoclip oficial", "manele noi 2025", "manele noi videoclip oficial", "manele de dragoste noi 2025"]),
    "Folk": (["folk", "acoustic"], ["indie folk official video", "folk singer songwriter official video", "acoustic folk new song"]),
    "Jazz": (["jazz"], ["jazz quartet official video", "jazz trio live session original", "nu jazz official video"]),
    "Other": (["funk", "soul", "alternative", "experimental"], ["funk band official video", "neo soul official video", "experimental music official video"]),
}
BAD = ("ai music", " ai ", "suno", "udio", "lofi", "lo-fi", "playlist", "compilation", "mix 20", "megamix", "karaoke", "lyrics",
       "cover", "remix", "slowed", "reverb", "nightcore", "1 hour", "type beat", "instrumental", "reaction", "tutorial", "#shorts")
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124 Safari/537.36", "Accept-Language": "en-US,en"}
SP_THIS_YEAR_VIDEOS = "CAISAhAB"  # newest uploads first, videos only


def walk(o):
    if isinstance(o, dict):
        if "videoRenderer" in o:
            yield o["videoRenderer"]
        for v in o.values():
            yield from walk(v)
    elif isinstance(o, list):
        for v in o:
            yield from walk(v)


def num(txt: str) -> int:
    m = re.search(r"([\d.,]+)\s*([KkMm]?)", txt or "")
    if not m:
        return 0
    n = float(m.group(1).replace(",", "")) if m.group(2) else float(re.sub(r"[.,]", "", m.group(1)))
    return int(n * {"k": 1e3, "m": 1e6}.get(m.group(2).lower(), 1))


def runs(o) -> str:
    return "".join(r.get("text", "") for r in (o or {}).get("runs", [])) or (o or {}).get("simpleText", "")


async def subscribers(c: httpx.AsyncClient, channel_id: str) -> int | None:
    html = (await c.get(f"https://www.youtube.com/channel/{channel_id}")).text
    m = re.search(r'"content":"([\d.,]+[KkMm]?) subscribers"', html) or re.search(r'([\d.,]+[KkMm]?) subscribers', html)
    if m:
        return num(m.group(1))
    return 0 if "subscribers" not in html else None


async def main():
    async with httpx.AsyncClient(timeout=20, headers=UA, cookies={"CONSENT": "YES+1"}) as c:
        for genre, (kws, queries) in GENRES.items():
            found, seen, chans = [], set(), set()
            for q in [f"{k} official video" for k in kws] + [f"{k} official music video" for k in kws] + queries:
                if len(found) >= 4:
                    break
                html = (await c.get("https://www.youtube.com/results", params={"search_query": q, "sp": SP_THIS_YEAR_VIDEOS})).text
                m = re.search(r"var ytInitialData = (\{.*?\});</script>", html, re.S)
                if not m:
                    continue
                for v in walk(json.loads(m.group(1))):
                    if len(found) >= 4 or v["videoId"] in seen:
                        continue
                    seen.add(v["videoId"])
                    title, owner = runs(v.get("title")), runs(v.get("ownerText"))
                    snippet = " ".join(runs(s.get("snippetText")) for s in v.get("detailedMetadataSnippets", []))
                    text = f" {title} {snippet} {owner} ".lower()
                    views = num(runs(v.get("viewCountText")))
                    try:
                        cid = v["ownerText"]["runs"][0]["navigationEndpoint"]["browseEndpoint"]["browseId"]
                    except (KeyError, IndexError):
                        continue
                    if cid in chans or not (50 <= views <= 60000) or any(b in text for b in BAD) or " ai " in f" {owner.lower()} ":
                        continue
                    if not any(k in text for k in kws):
                        continue  # genre must be stated by the artist in title/description
                    tl = title.lower()
                    t0 = title.replace("–", "-").replace("—", "-")
                    if not any(o in tl for o in ("official", "oficial", "videoclip")):
                        continue  # artist's own release
                    if " - " not in t0 or any(b in tl for b in ("vol.", "hits", "explained", "guess", "full album", "fan-made", "fan made", "best of", "top ")):
                        continue
                    pass
                    subs = await subscribers(c, cid)
                    if subs is None or subs >= 10000:
                        continue
                    chans.add(cid)
                    t = title.replace("–", "-").replace("—", "-")
                    artist, song = ([x.strip() for x in t.split(" - ", 1)] if " - " in t else [owner, t])
                    song = re.sub(r"\s*[\(\[][^\)\]]*[\)\]]", "", song).split("|")[0].strip() or song
                    found.append({"id": f"ug-{v['videoId']}", "artist": artist[:60], "title": song[:90], "genre": genre,
                                  "youtube_id": v["videoId"], "views": views, "subscribers": subs, "channel": owner, "channel_id": cid,
                                  "preview_url": "", "artwork_url": f"https://i.ytimg.com/vi/{v['videoId']}/hqdefault.jpg",
                                  "store_url": f"https://www.youtube.com/watch?v={v['videoId']}", "underground": True,
                                  "featured": len(found) < 2, "radio": len(found) >= 2})
                    await asyncio.sleep(0.3)
            if len(found) >= 2:
                await db.yt_picks.update_many({"genre": genre, "underground": {"$ne": True}}, {"$set": {"featured": False}})
                await db.yt_picks.update_many({"genre": genre, "underground": True}, {"$set": {"featured": False, "radio": False}})
                for f in found:
                    await db.yt_picks.update_one({"id": f["id"]}, {"$set": f}, upsert=True)
            print(genre, [(f["artist"], f["title"], f["views"], f["subscribers"]) for f in found], flush=True)


if __name__ == "__main__":
    asyncio.run(main())
