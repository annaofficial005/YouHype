"""Extra seed (idempotent): YouTube picks (lesser-known real songs per genre), more famous REVIVE hits,
YouTube IDs for REVIVE, sponsor rewards (Selly & NIBIRU confirmed by the team). Run: python seed_extra.py"""
import asyncio
import re

import httpx

from lib.db import db
from seed import itunes, NIB

PICKS = {
    "Pop": [("FLETCHER", "Undrunk"), ("Maisie Peters", "John Hughes Movie"), ("Gracie Abrams", "I miss you, I'm sorry")],
    "Hip-Hop": [("Smino", "Anita"), ("Saba", "Photosynthesis"), ("Little Simz", "Selfish")],
    "Dance": [("Purple Disco Machine", "Hypnotized"), ("Jungle", "Busy Earnin'"), ("Parcels", "Tieduprightnow")],
    "Indie": [("Men I Trust", "Show Me How"), ("Still Woozy", "Goodie Bag"), ("Phoebe Bridgers", "Motion Sickness")],
    "Latin": [("Bomba Estéreo", "Soy Yo"), ("Nathy Peluso", "Corashe"), ("Ela Minus", "they told us")],
    "R&B": [("Snoh Aalegra", "I Want You Around"), ("Raveena", "Honey"), ("Mereba", "Sandstorm")],
    "Electronic": [("Bonobo", "Kerala"), ("Tycho", "Awake"), ("Ross From Friends", "Talk to Me You'll Understand")],
    "Rock": [("Royal Blood", "Figure It Out"), ("The Struts", "Could Have Been Me"), ("Fontaines D.C.", "Boys in the Better Land")],
    "Manele-Pop": [("Irina Rimes", "Visele"), ("Carla's Dreams", "Sub Pielea Mea"), ("The Motans", "Weekend")],
    "Folk": [("Fleet Foxes", "Mykonos"), ("Bon Iver", "Holocene"), ("The Paper Kites", "Bloom")],
    "Jazz": [("BADBADNOTGOOD", "Time Moves Slow"), ("Nubya Garcia", "Pace"), ("Snarky Puppy", "Lingus")],
    "Other": [("Khruangbin", "Maria También"), ("Glass Animals", "Gooey"), ("Tom Misch", "Movie")],
}
MORE_REVIVE = [
    ("Shakira", "Hips Don't Lie", 2006, "Colombia", "Latin", "US"), ("Avril Lavigne", "Complicated", 2002, "Canada", "Pop", "US"),
    ("Gnarls Barkley", "Crazy", 2006, "USA", "Pop", "US"), ("Las Ketchup", "The Ketchup Song (Aserejé)", 2002, "Spain", "Dance", "US"),
    ("Shaggy", "It Wasn't Me", 2000, "Jamaica", "Pop", "US"), ("Akon", "Lonely", 2005, "USA", "R&B", "US"),
    ("OutKast", "Hey Ya!", 2003, "USA", "Hip-Hop", "US"), ("Coldplay", "Viva la Vida", 2008, "UK", "Rock", "US"),
    ("Robin S", "Show Me Love", 1993, "USA", "Dance", "US"), ("Nelly Furtado", "Maneater", 2006, "Canada", "Pop", "US"),
]


async def yt_id(q: str) -> str:
    try:
        async with httpx.AsyncClient(timeout=15, headers={"User-Agent": "Mozilla/5.0", "Accept-Language": "en"}) as c:
            html = (await c.get("https://www.youtube.com/results", params={"search_query": q})).text
        m = re.search(r'"videoId":"([\w-]{11})"', html)
        return m.group(1) if m else ""
    except Exception:
        return ""


async def main():
    for genre, items in PICKS.items():
        for artist, title in items:
            pid = re.sub(r"\W+", "-", f"yt-{artist}-{title}".lower())[:60]
            if await db.yt_picks.find_one({"id": pid, "youtube_id": {"$ne": ""}}):
                continue
            r = await itunes(artist, title, "US")
            await db.yt_picks.update_one({"id": pid}, {"$set": {"id": pid, "artist": artist, "title": title, "genre": genre,
                "youtube_id": await yt_id(f"{artist} {title} official"), "preview_url": r.get("previewUrl", ""),
                "artwork_url": (r.get("artworkUrl100", "") or "").replace("100x100", "600x600"), "store_url": r.get("trackViewUrl", "")}}, upsert=True)
            print("pick", genre, artist, title)
    for artist, title, year, country, genre, store in MORE_REVIVE:
        sid = f"rev-{artist}-{title}".lower().replace(" ", "-")[:60]
        if await db.revive.find_one({"id": sid}):
            continue
        r = await itunes(artist, title, store)
        await db.revive.update_one({"id": sid}, {"$set": {"id": sid, "artist": artist, "title": title, "year": year, "decade": f"{str(year)[:3]}0s",
            "country": country, "genre": genre, "album": r.get("collectionName", ""), "preview_url": r.get("previewUrl", ""),
            "artwork_url": (r.get("artworkUrl100", "") or "").replace("100x100", "600x600"), "store_url": r.get("trackViewUrl", ""),
            "note": f"Original release: {year}. Preview and artwork provided by Apple iTunes."}, "$setOnInsert": {"votes": 0, "plays": 0}}, upsert=True)
        print("revive", artist, title)
    async for d in db.revive.find({"$or": [{"youtube_id": {"$exists": False}}, {"youtube_id": ""}]}):
        await db.revive.update_one({"_id": d["_id"]}, {"$set": {"youtube_id": await yt_id(f"{d['artist']} {d['title']} official video")}})
    # Sponsors confirmed in writing by the team (Selly, NIBIRU)
    await db.rewards.update_many({"id": {"$in": ["rw-ticket", "rw-vip", "rw-backstage"]}}, {"$set": {"sponsor": "NIBIRU", "status_label": "Sponsor · NIBIRU",
        "description": "Offered by NIBIRU, official YouHype rewards sponsor."}})
    for rid, n, cost, stock, desc in [("rw-selly-voucher", "Selly gift voucher 100 lei", 800, 50, "Shop voucher offered by Selly, official YouHype rewards sponsor."),
                                       ("rw-selly-earbuds", "Wireless earbuds from Selly", 2500, 10, "Audio gear offered by Selly, official YouHype rewards sponsor."),
                                       ("rw-selly-speaker", "Portable Bluetooth speaker from Selly", 3500, 5, "Offered by Selly, official YouHype rewards sponsor.")]:
        await db.rewards.update_one({"id": rid}, {"$set": {"id": rid, "name": n, "category": "Sponsor · Selly", "cost": cost, "description": desc,
            "status_label": "Sponsor · Selly", "sponsor": "Selly", "image_url": NIB["crowd"] if "voucher" in rid else NIB["stage"]}, "$setOnInsert": {"stock": stock}}, upsert=True)
    await db.rewards.update_many({"sponsor": {"$exists": False}}, {"$set": {"sponsor": "YouHype"}})
    print("extra seed complete", await db.yt_picks.count_documents({"youtube_id": {"$ne": ""}}), "picks with video")


if __name__ == "__main__":
    asyncio.run(main())
