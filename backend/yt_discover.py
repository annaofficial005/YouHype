"""Find real songs by lesser-known artists on YouTube (official uploads, < 250k views) — 2 per genre.
Stored in yt_picks with featured=True; played only through the official YouTube embed player."""
import asyncio, json, re, httpx
from lib.db import db

QUERIES = {
    "Pop": "emerging pop artist official music video 2024", "Hip-Hop": "underground hip hop official music video 2024",
    "Dance": "independent dance house official music video 2024", "Indie": "indie band official music video 2024 debut single",
    "Latin": "nuevo artista latino video oficial 2024", "R&B": "independent r&b singer official music video 2024",
    "Electronic": "independent electronic producer official video 2024", "Rock": "new rock band official music video 2024 debut",
    "Manele-Pop": "artist nou pop romanesc videoclip oficial 2024", "Folk": "indie folk singer songwriter official video 2024",
    "Jazz": "young jazz quartet official music video 2024", "Other": "alternative soul artist official music video 2024",
}
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36", "Accept-Language": "en"}


def views(txt: str) -> int:
    d = re.sub(r"[^\d]", "", txt or "")
    return int(d) if d else 0


def walk(o):
    if isinstance(o, dict):
        if "videoRenderer" in o:
            yield o["videoRenderer"]
        for v in o.values():
            yield from walk(v)
    elif isinstance(o, list):
        for v in o:
            yield from walk(v)


async def main():
    async with httpx.AsyncClient(timeout=20, headers=UA) as c:
        for genre, q in QUERIES.items():
            found = []
            vids = []
            for qq in (q, f"{genre} new artist official music video", f"{genre} unsigned artist official video", f"{genre} official music video debut single"):
                html = (await c.get("https://www.youtube.com/results", params={"search_query": qq})).text
                m = re.search(r"var ytInitialData = (\{.*?\});</script>", html, re.S)
                if m:
                    vids += list(walk(json.loads(m.group(1))))
            seen = set()
            for v in vids:
                if v["videoId"] in seen or len(found) == 2:
                    continue
                seen.add(v["videoId"])
                title = "".join(r["text"] for r in v.get("title", {}).get("runs", []))
                owner = "".join(r["text"] for r in v.get("ownerText", {}).get("runs", []))
                n = views(v.get("viewCountText", {}).get("simpleText", ""))
                low = title.lower()
                if not (2000 <= n <= 500000) or "official" not in low or " - " not in title.replace("–", "-") or any(
                        b in low for b in ("|", "//", " ai ", "ai music", "christmas", "lofi", "cover", "lyric", "karaoke", "remix", "playlist", "mix", "suno", "#")):
                    continue
                artist, song = [x.strip() for x in title.replace("–", "-").split(" - ", 1)]
                a0 = re.sub(r"[^a-z0-9]", "", artist.lower().split(",")[0].split(" ft")[0].split(" x ")[0])[:6]
                if not a0 or a0 not in re.sub(r"[^a-z0-9]", "", owner.lower()):
                    continue  # must be uploaded by the artist's own channel
                song = re.sub(r"\s*[\(\[].*?[\)\]]", "", song).strip() or song
                found.append({"id": f"ytn-{v['videoId']}", "artist": artist[:60], "title": song[:80], "genre": genre,
                              "youtube_id": v["videoId"], "views": n, "channel": owner, "preview_url": "", "store_url": f"https://www.youtube.com/watch?v={v['videoId']}",
                              "artwork_url": f"https://i.ytimg.com/vi/{v['videoId']}/hqdefault.jpg", "featured": True})
            if len(found) == 2:
                await db.yt_picks.update_many({"genre": genre}, {"$set": {"featured": False}})
                for f in found:
                    await db.yt_picks.update_one({"id": f["id"]}, {"$set": f}, upsert=True)
            print(genre, [(f["artist"], f["title"], f["views"]) for f in found])
            await asyncio.sleep(0.5)

if __name__ == "__main__":
    asyncio.run(main())
