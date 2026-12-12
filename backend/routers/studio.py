"""hypeJACK Studio: uploads + real analysis, UGC video generation (real MP4 rendering), edit/regenerate, packages."""
import asyncio
import logging
import os
import uuid
import zipfile

import httpx
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from lib import ai
from lib.audio import analyze, hypescore, rank_windows
from lib.core import (award, current_member, file_path, file_url, local_from_url, notify, now, require_roles,
                      save_upload)
from lib.db import db
from lib.render import cut_audio, render_video
from lib.stock import pick_clips
from models.schemas import CreativeKit, MediaOut, RenderIn, Track, Video, VideoEdit, VideoParams
from routers.tracks import GENRES, to_track, to_video

router = APIRouter()
log = logging.getLogger(__name__)
RENDER_LOCK = asyncio.Lock()
AUDIO_EXT = {".mp3", ".wav"}
IMG_EXT = {".jpg", ".jpeg", ".png", ".webp"}


@router.post("/studio/tracks", response_model=Track)
async def upload_track(
    title: str = Form(..., min_length=1, max_length=100), genre: str = Form(...), lyrics: str = Form(""),
    rights_confirmed: bool = Form(...), is_catalog: bool = Form(False), release_year: int | None = Form(None),
    audio: UploadFile = File(...), cover: UploadFile | None = File(None),
    m: dict = Depends(require_roles("artist", "partner")),
):
    if not rights_confirmed:
        raise HTTPException(400, "You must confirm you own or control the rights to this recording")
    if genre not in GENRES:
        raise HTTPException(400, "Unknown genre")
    aname = await save_upload(audio, "audio", AUDIO_EXT, 40)
    cover_url = ""
    if cover is not None and cover.filename:
        cover_url = file_url("covers", await save_upload(cover, "covers", IMG_EXT, 8))
    try:
        analysis = await asyncio.to_thread(analyze, str(file_path("audio", aname)))
    except Exception as exc:
        file_path("audio", aname).unlink(missing_ok=True)
        raise HTTPException(422, f"Could not analyze this audio file: {str(exc)[:160]}")
    stats = {"plays": 0, "likes": 0, "saves": 0, "shares": 0, "votes": 0}
    doc = {"id": str(uuid.uuid4()), "owner_id": m["user_id"], "artist_name": m["display_name"], "title": title.strip(),
           "genre": genre, "cover_url": cover_url, "audio_url": file_url("audio", aname), "lyrics": lyrics[:5000],
           "release_year": release_year if is_catalog else None, "is_catalog": is_catalog, "is_demo": False,
           "created_at": now(), "stats": stats, "analysis": analysis, "hypescore": hypescore(analysis, stats),
           "published": True, "trend": 0, "rights_confirmed": True}
    await db.tracks.insert_one(dict(doc))
    await award(m["user_id"], "upload", 20, doc["id"], f"Uploaded {doc['title']}")
    await notify(m["user_id"], "Analysis complete", f"{doc['title']} scored HypeScore {doc['hypescore']['score']}", f"/studio/{doc['id']}")
    return to_track(doc, full=True)


@router.get("/studio/tracks", response_model=list[Track])
async def my_tracks(m: dict = Depends(current_member)):
    docs = await db.tracks.find({"owner_id": m["user_id"], "published": True}, {"_id": 0, "analysis": 0}).sort("created_at", -1).to_list(200)
    return [to_track(d) for d in docs]


@router.delete("/studio/tracks/{track_id}", response_model=dict)
async def remove_track(track_id: str, m: dict = Depends(current_member)):
    r = await db.tracks.update_one({"id": track_id, "owner_id": m["user_id"]}, {"$set": {"published": False, "removed_at": now()}})
    if not r.matched_count:
        raise HTTPException(404, "Track not found")
    await db.videos.update_many({"track_id": track_id}, {"$set": {"published": False}})
    return {"ok": True}


@router.post("/studio/media", response_model=MediaOut)
async def upload_media(file: UploadFile = File(...), m: dict = Depends(current_member)):
    name = await save_upload(file, "images", IMG_EXT, 10)
    mid = str(uuid.uuid4())
    await db.media.insert_one({"id": mid, "owner_id": m["user_id"], "name": name, "created_at": now()})
    return MediaOut(id=mid, url=file_url("images", name))


async def _local_image(url: str) -> str | None:
    p = local_from_url(url)
    if p or not url or not url.startswith("http"):
        return p
    name = f"cache_{uuid.uuid5(uuid.NAMESPACE_URL, url).hex}.jpg"
    dest = file_path("images", name)
    if not dest.exists():
        try:
            async with httpx.AsyncClient(timeout=20, follow_redirects=True) as c:
                r = await c.get(url)
                r.raise_for_status()
                dest.write_bytes(r.content)
        except Exception:
            return None
    return str(dest)


STYLE_PROMPTS = {
    "lifestyle": "candid lifestyle photo of a young creator in a sunlit apartment with headphones, warm tones",
    "dance challenge": "energetic young dancers mid-move on a city rooftop at golden hour, motion, vibrant",
    "pov": "first-person view through a car windshield at night with neon city lights, cinematic",
    "storytelling": "moody cinematic portrait of a person looking out a rainy window, emotional, film grain",
    "festival": "festival crowd at night with colorful stage lights and confetti, euphoric",
    "cinematic": "wide cinematic landscape at blue hour with dramatic clouds, anamorphic look",
    "urban": "street style youth in a graffiti alley at night with neon signs, bold",
    "nostalgic": "early 2000s nostalgic bedroom with CDs, posters and a flip phone, warm vintage film photo",
    "trending": "bold colorful studio portrait of a young creator with ring light, trendy",
}


async def _run_batch(batch_id: str, track: dict, params: dict, regenerate_ids: list[str] | None = None):
    vids = await db.videos.find({"batch_id": batch_id, **({"id": {"$in": regenerate_ids}} if regenerate_ids else {})}, {"_id": 0}).to_list(10)
    try:
        if not regenerate_ids:
            copy, source = await ai.generate_copy(track, params, [v["highlight"] for v in vids])
            await db.kits.update_one({"batch_id": batch_id}, {"$set": {
                "script": copy.get("script", ""), "creator_instructions": copy.get("creator_instructions", ""),
                "challenge_ideas": copy.get("challenge_ideas", [])[:5], "posting_strategy": copy.get("posting_strategy", ""), "copy_source": source}})
            for v, c in zip(sorted(vids, key=lambda x: x["highlight"]["rank"]), copy["videos"]):
                upd = {"hook": str(c.get("hook", ""))[:60] or "Wait for it", "captions": [str(x)[:80] for x in c.get("captions", [])][:6],
                       "cta": str(c.get("cta", "Use this sound"))[:50], "description": str(c.get("description", ""))[:300],
                       "hashtags": [str(h).lstrip("#")[:30] for h in c.get("hashtags", [])][:10], "concept": str(c.get("concept", ""))[:200], "copy_source": source}
                await db.videos.update_one({"id": v["id"]}, {"$set": upd})
        # visuals
        images: list[str] = []
        if params["visual_source"] == "uploaded":
            async for md in db.media.find({"id": {"$in": params.get("media_ids", [])}, "owner_id": track["owner_id"]}):
                images.append(str(file_path("images", md["name"])))
        if params["visual_source"] == "ai":
            for i in range(2):
                name = f"ai_{batch_id}_{i}.png"
                if file_path("images", name).exists():
                    images.append(str(file_path("images", name)))
                    continue
                ok = await ai.generate_background(
                    f"Vertical 9:16 photo, {STYLE_PROMPTS.get(params['style'])}, for a {track['genre']} song called '{track['title']}', "
                    f"audience: {params['audience']}. Realistic creator-style UGC look, no text, no logos.", str(file_path("images", name)))
                if ok:
                    images.append(str(file_path("images", name)))
        cover = await _local_image(track.get("cover_url", ""))
        if cover and (params["visual_source"] != "ai" or not images):  # AI mode: two long AI scenes per video
            images.append(cover)
        audio_path = local_from_url(track["audio_url"])
        if not audio_path:
            raise RuntimeError("Audio file missing")
        clips: list[str] = []
        if params["visual_source"] == "cover":  # default mode: real beat-synced stock footage matching the song's mood
            an = track.get("analysis") or {}
            clips, _ = await pick_clips(an.get("energy", 0.5), an.get("bpm", 110), params["style"], 6, hash(batch_id) % 10_000)
        for v in sorted(vids, key=lambda x: x["highlight"]["rank"]):
            v = await db.videos.find_one({"id": v["id"]}, {"_id": 0})
            await db.videos.update_one({"id": v["id"]}, {"$set": {"status": "rendering", "progress": 1, "error": ""}})
            name = f"{v['id']}_{uuid.uuid4().hex[:6]}"
            rot = images[v["highlight"]["rank"] - 1:] + images[:v["highlight"]["rank"] - 1] if images else []
            loop = asyncio.get_running_loop()

            async def _set_progress(vid: str, p: int):
                await db.videos.update_one({"id": vid}, {"$set": {"progress": max(1, p)}})

            def prog(p, vid=v["id"]):
                asyncio.run_coroutine_threadsafe(_set_progress(vid, p), loop)
            try:
                async with RENDER_LOCK:
                    await asyncio.to_thread(
                        render_video, audio_path=audio_path, start=v["highlight"]["start"], duration=params["duration"],
                        beats=track["analysis"]["beats"], images=rot, hook=v["hook"], captions=v["captions"], cta=v["cta"],
                        artist=track["artist_name"], title=track["title"], style=params["style"], platform=params["platform"],
                        out_path=str(file_path("videos", name + ".mp4")), thumb_path=str(file_path("images", name + ".jpg")), progress=prog,
                        clips=clips[v["highlight"]["rank"] - 1:] + clips[:v["highlight"]["rank"] - 1] if clips else None)
                await db.videos.update_one({"id": v["id"]}, {"$set": {"status": "done", "progress": 100,
                    "video_url": file_url("videos", name + ".mp4"), "thumb_url": file_url("images", name + ".jpg")}})
            except Exception as exc:
                log.exception("render failed")
                await db.videos.update_one({"id": v["id"]}, {"$set": {"status": "failed", "error": str(exc)[:200]}})
        await award(track["owner_id"], "generate", 10, batch_id, f"Generated UGC videos for {track['title']}")
        await notify(track["owner_id"], "Videos ready", f"Your hypeJACK videos for {track['title']} finished rendering", f"/studio/{track['id']}")
    except Exception as exc:
        log.exception("batch failed")
        await db.videos.update_many({"batch_id": batch_id, "status": {"$ne": "done"}}, {"$set": {"status": "failed", "error": str(exc)[:200]}})


def _owned_track(track: dict | None, m: dict) -> dict:
    if not track or track["owner_id"] != m["user_id"] or not track.get("published", True):
        raise HTTPException(404, "Track not found")
    return track


@router.post("/studio/tracks/{track_id}/generate", response_model=list[Video])
async def generate(track_id: str, params: VideoParams, m: dict = Depends(current_member)):
    track = _owned_track(await db.tracks.find_one({"id": track_id}, {"_id": 0}), m)
    if await db.videos.count_documents({"owner_id": m["user_id"], "status": {"$in": ["queued", "rendering"]}}):
        raise HTTPException(409, "You already have videos rendering — wait for them to finish")
    if params.visual_source == "uploaded" and not params.media_ids:
        raise HTTPException(400, "Upload at least one image or choose another visual source")
    batch_id = str(uuid.uuid4())
    t = track["title"]
    docs = []
    a = track["analysis"]
    # re-rank windows for the exact requested length (e.g. the best 10 seconds), not a truncated 15s window
    ec = a.get("energy_curve") or []
    hls = rank_windows(ec, a.get("onset_curve") or ec, a.get("rep_curve") or [0.0] * len(ec), a.get("beats") or [],
                       a.get("sections") or [], a["duration"], params.duration) if ec else a["highlights"][:3]
    hls = [{**h, "start": round(max(0.0, min(h["start"], a["duration"] - min(params.duration, a["duration"]))), 2)} for h in hls]
    hls = [{**h, "end": round(min(a["duration"], h["start"] + params.duration), 2)} for h in hls]
    if params.custom_start is not None:
        # artist picked the segment on the signal analysis: 3 creative variants of that exact segment
        start = round(max(0.0, min(params.custom_start, a["duration"] - min(params.duration, a["duration"]))), 2)
        curve = a["energy_curve"][int(start):int(start) + params.duration] or [0]
        energy = round(sum(curve) / len(curve), 2)
        label = next((s["label"] for s in a["sections"] if s["start"] <= start < s["end"]), "Section")
        hls = [{"rank": r, "start": start, "end": round(start + params.duration, 2), "score": round(energy * 100), "label": f"Your pick · {label}",
                "energy": energy, "rhythm": 0, "repetition": 0, "lift": 0, "reasons": ["selected manually from the signal analysis"]} for r in (1, 2, 3)]
    for h in hls:
        docs.append({"id": str(uuid.uuid4()), "track_id": track_id, "owner_id": m["user_id"], "batch_id": batch_id, "status": "queued",
                     "progress": 0, "error": "", "params": params.model_dump(), "highlight": h, "hook": "", "captions": [], "cta": "",
                     "description": "", "hashtags": [], "concept": "", "copy_source": "", "video_url": "", "thumb_url": "",
                     "published": False, "track_title": t, "artist_name": track["artist_name"], "cover_url": track["cover_url"],
                     "likes": 0, "created_at": now()})
    await db.videos.insert_many([dict(d) for d in docs])
    await db.kits.insert_one({"batch_id": batch_id, "track_id": track_id, "owner_id": m["user_id"], "script": "", "creator_instructions": "",
                              "challenge_ideas": [], "posting_strategy": "", "copy_source": "", "created_at": now()})
    asyncio.create_task(_run_batch(batch_id, track, params.model_dump()))
    return [to_video(d) for d in docs]


@router.get("/studio/tracks/{track_id}/videos", response_model=list[Video])
async def track_videos(track_id: str, m: dict = Depends(current_member)):
    docs = await db.videos.find({"track_id": track_id, "owner_id": m["user_id"], "deleted": {"$ne": True}}, {"_id": 0}).sort([("created_at", -1), ("highlight.rank", 1)]).to_list(200)
    return [to_video(d) for d in docs]


@router.get("/studio/tracks/{track_id}/kits", response_model=list[CreativeKit])
async def track_kits(track_id: str, m: dict = Depends(current_member)):
    docs = await db.kits.find({"track_id": track_id, "owner_id": m["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(50)
    return [CreativeKit(**d) for d in docs]


@router.get("/studio/videos", response_model=list[Video])
async def my_videos(m: dict = Depends(current_member)):
    docs = await db.videos.find({"owner_id": m["user_id"], "deleted": {"$ne": True}}, {"_id": 0}).sort("created_at", -1).to_list(300)
    return [to_video(d) for d in docs]


@router.get("/videos/{video_id}", response_model=Video)
async def get_video(video_id: str):
    d = await db.videos.find_one({"id": video_id, "deleted": {"$ne": True}}, {"_id": 0})
    if not d:
        raise HTTPException(404, "Video not found")
    return to_video(d)


async def _owned_video(video_id: str, m: dict) -> dict:
    d = await db.videos.find_one({"id": video_id, "owner_id": m["user_id"], "deleted": {"$ne": True}}, {"_id": 0})
    if not d:
        raise HTTPException(404, "Video not found")
    return d


@router.put("/videos/{video_id}", response_model=Video)
async def edit_video(video_id: str, body: VideoEdit, m: dict = Depends(current_member)):
    await _owned_video(video_id, m)
    await db.videos.update_one({"id": video_id}, {"$set": {**body.model_dump(), "captions": [c for c in body.captions if c.strip()][:6],
                                                            "hashtags": [h.lstrip("#") for h in body.hashtags if h.strip()][:12]}})
    return to_video(await db.videos.find_one({"id": video_id}, {"_id": 0}))


@router.post("/videos/{video_id}/render", response_model=Video)
async def rerender(video_id: str, body: RenderIn, m: dict = Depends(current_member)):
    v = await _owned_video(video_id, m)
    if v["status"] in ("queued", "rendering"):
        raise HTTPException(409, "This video is already rendering")
    track = await db.tracks.find_one({"id": v["track_id"]}, {"_id": 0})
    if body.regenerate_copy:
        copy, source = await ai.generate_copy(track, v["params"], [v["highlight"]] * 3)
        c = copy["videos"][0]
        await db.videos.update_one({"id": video_id}, {"$set": {"hook": str(c.get("hook", ""))[:60], "captions": [str(x)[:80] for x in c.get("captions", [])][:6],
            "cta": str(c.get("cta", ""))[:50] or "Use this sound", "description": str(c.get("description", ""))[:300],
            "hashtags": [str(h).lstrip("#") for h in c.get("hashtags", [])][:10], "copy_source": source}})
    await db.videos.update_one({"id": video_id}, {"$set": {"status": "queued", "progress": 0}})
    asyncio.create_task(_run_batch(v["batch_id"], track, v["params"], regenerate_ids=[video_id]))
    return to_video(await db.videos.find_one({"id": video_id}, {"_id": 0}))


@router.post("/videos/{video_id}/publish", response_model=Video)
async def publish(video_id: str, m: dict = Depends(current_member)):
    v = await _owned_video(video_id, m)
    if v["status"] != "done":
        raise HTTPException(400, "Only finished videos can be published")
    await db.videos.update_one({"id": video_id}, {"$set": {"published": not v["published"]}})
    if not v["published"]:
        await award(m["user_id"], "publish", 5, video_id, "Published a UGC video")
    return to_video(await db.videos.find_one({"id": video_id}, {"_id": 0}))


@router.delete("/videos/{video_id}", response_model=dict)
async def delete_video(video_id: str, m: dict = Depends(current_member)):
    await _owned_video(video_id, m)
    await db.videos.update_one({"id": video_id}, {"$set": {"deleted": True, "published": False}})
    return {"ok": True}


@router.post("/videos/{video_id}/package", response_model=dict)
async def package(video_id: str, m: dict = Depends(current_member)):
    """Builds a shareable influencer ZIP: MP4, audio segment, caption + hashtags, campaign instructions."""
    v = await db.videos.find_one({"id": video_id, "status": "done", "deleted": {"$ne": True}}, {"_id": 0})
    if not v:
        raise HTTPException(404, "Finished video not found")
    if v["owner_id"] != m["user_id"] and not v["published"]:
        in_campaign = await db.campaigns.find_one({"video_ids": video_id})
        if not in_campaign:
            raise HTTPException(404, "Finished video not found")
    track = await db.tracks.find_one({"id": v["track_id"]}, {"_id": 0})
    kit = await db.kits.find_one({"batch_id": v["batch_id"]}, {"_id": 0}) or {}
    name = f"youhype_{v['id'][:8]}.zip"
    zpath = file_path("packages", name)
    if not zpath.exists() or os.path.getmtime(zpath) < v["created_at"].timestamp():
        seg = file_path("clips", f"{v['id']}.mp3")
        h = v["highlight"]
        await asyncio.to_thread(cut_audio, local_from_url(track["audio_url"]), h["start"], v["params"]["duration"], str(seg))
        text = (f"{track['title']} — {track['artist_name']}\nPlatform: {v['params']['platform']}  Style: {v['params']['style']}\n\n"
                f"HOOK: {v['hook']}\nCTA: {v['cta']}\n\nCAPTION:\n{v['description']}\n\n{' '.join('#' + x for x in v['hashtags'])}\n\n"
                f"HIGHLIGHT: {h['start']:.1f}s – {h['start'] + v['params']['duration']:.1f}s\n")
        instr = (f"UGC SCRIPT\n{kit.get('script', '')}\n\nCREATOR INSTRUCTIONS\n{kit.get('creator_instructions', '')}\n\n"
                 f"CHALLENGE IDEAS\n" + "\n".join(f"- {c}" for c in kit.get("challenge_ideas", [])) +
                 f"\n\nPOSTING STRATEGY\n{kit.get('posting_strategy', '')}\n\nRights: audio provided by the rights holder for promotional use on YouHype campaigns.\n")
        with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
            z.write(local_from_url(v["video_url"]), "video.mp4")
            z.write(seg, "audio_segment.mp3")
            z.writestr("caption_and_hashtags.txt", text)
            z.writestr("campaign_instructions.txt", instr)
    return {"url": file_url("packages", name)}
