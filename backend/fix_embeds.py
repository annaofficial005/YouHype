"""Replace YouTube IDs whose owner disabled embedding (oEmbed 401/404) with the next embeddable search result."""
import asyncio, re, httpx
from lib.db import db

UA = {"User-Agent": "Mozilla/5.0", "Accept-Language": "en"}

async def embeddable(c, vid):
    r = await c.get("https://www.youtube.com/oembed", params={"url": f"https://www.youtube.com/watch?v={vid}", "format": "json"})
    return r.status_code == 200

async def main():
    async with httpx.AsyncClient(timeout=15, headers=UA, follow_redirects=True) as c:
        for coll in (db.yt_picks, db.revive):
            async for d in coll.find({"youtube_id": {"$nin": ["", None]}}):
                if await embeddable(c, d["youtube_id"]):
                    continue
                html = (await c.get("https://www.youtube.com/results", params={"search_query": f"{d['artist']} {d['title']}"})).text
                ids = list(dict.fromkeys(re.findall(r'"videoId":"([\w-]{11})"', html)))[:8]
                new = next((i for i in ids if i != d["youtube_id"] and await embeddable(c, i)), "")
                await coll.update_one({"_id": d["_id"]}, {"$set": {"youtube_id": new}})
                print("fixed" if new else "none", d["title"])

asyncio.run(main())
