"""Backfill missing previews from Deezer's public API (official 30s previews). Run: python backfill_previews.py"""
import asyncio
import httpx
from lib.db import db


async def main():
    async with httpx.AsyncClient(timeout=15) as c:
        for coll in (db.yt_picks, db.revive):
            async for d in coll.find({"preview_url": ""}):
                res = (await c.get("https://api.deezer.com/search", params={"q": f"{d['artist']} {d['title'].split(' (')[0]}", "limit": 5})).json().get("data", [])
                hit = next((r for r in res if d["artist"].lower().split()[0].strip("'") in r["artist"]["name"].lower() and r.get("preview")), None)
                if not hit:
                    print("miss", d["title"]); continue
                upd = {"preview_url": f"/api/preview/deezer/{hit['id']}", "store_url": hit["link"], "artwork_url": d.get("artwork_url") or hit["album"]["cover_xl"]}
                if coll is db.revive:
                    upd.update({"album": hit["album"]["title"], "note": f"Original release: {d['year']}. Preview and artwork provided by Deezer."})
                await coll.update_one({"_id": d["_id"]}, {"$set": upd})
                print("ok", d["title"])
                await asyncio.sleep(0.3)

if __name__ == "__main__":
    asyncio.run(main())
