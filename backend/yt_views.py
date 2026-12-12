"""Fetch public YouTube view counts for yt_picks; the 2 least-viewed per genre are 'featured' (lesser-known artists)."""
import asyncio, re, httpx
from lib.db import db

async def main():
    async with httpx.AsyncClient(timeout=15, headers={"User-Agent": "Mozilla/5.0", "Accept-Language": "en"}, follow_redirects=True) as c:
        async for d in db.yt_picks.find({"youtube_id": {"$nin": ["", None]}}):
            try:
                html = (await c.get(f"https://www.youtube.com/watch?v={d['youtube_id']}")).text
                m = re.search(r'"viewCount":"(\d+)"', html)
                await db.yt_picks.update_one({"_id": d["_id"]}, {"$set": {"views": int(m.group(1)) if m else 0}})
            except Exception:
                pass
    for g in await db.yt_picks.distinct("genre"):
        docs = await db.yt_picks.find({"genre": g, "youtube_id": {"$nin": ["", None]}}).sort("views", 1).to_list(10)
        ids = [x["_id"] for x in docs[:2]]
        await db.yt_picks.update_many({"genre": g}, {"$set": {"featured": False}})
        await db.yt_picks.update_many({"_id": {"$in": ids}}, {"$set": {"featured": True}})
        print(g, [(x["artist"], x.get("views")) for x in docs[:2]])

if __name__ == "__main__":
    asyncio.run(main())
