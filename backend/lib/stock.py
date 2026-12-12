"""Pick local stock footage (Wikimedia Commons, permissive licences) that matches a song's atmosphere."""
import random

from lib.core import file_path
from lib.db import db


def moods_for(energy: float, bpm: float, style: str = "") -> list[str]:
    if style in ("cinematic", "storytelling", "nostalgic") or energy < 0.38:
        return ["calm", "city", "lights"]
    if energy > 0.62 or bpm >= 118 or style in ("festival", "dance challenge", "urban", "trending"):
        return ["party", "crowd", "dance", "lights"]
    return ["city", "dance", "lights", "crowd"]


async def pick_clips(energy: float, bpm: float, style: str = "", n: int = 6, seed: int = 0) -> tuple[list[str], list[dict]]:
    """Returns (local paths, attribution docs) — clips interleaved across the matching moods."""
    moods = moods_for(energy, bpm, style)
    docs = await db.stock_clips.find({"mood": {"$in": moods}, "disabled": {"$ne": True}}, {"_id": 0}).to_list(200)
    rnd = random.Random(seed)
    rnd.shuffle(docs)
    by = {m: [d for d in docs if d["mood"] == m] for m in moods}
    out: list[dict] = []
    while len(out) < n and any(by.values()):
        for m in moods:
            if by[m] and len(out) < n:
                out.append(by[m].pop())
    out = [d for d in out if file_path("stock", d["name"]).exists()]
    return [str(file_path("stock", d["name"])) for d in out], [{k: d[k] for k in ("title", "author", "license", "source_url")} for d in out]
