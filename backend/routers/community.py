"""REVIVE, Creators Hub, ON AIR, Live & Festivals (QR voting), Rewards/Partnerships, Artist Dashboard."""
import io
import os
import random
import string
import uuid
from datetime import date, timedelta

import qrcode
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse, StreamingResponse
import httpx

from lib.core import award, client_ip, current_member, log_event, notify, now, optional_member, require_roles
from lib.dates import today_iso
from lib.db import db
from models.schemas import (YtPick, Application, ApplicationIn, ApplicationStatusIn, Campaign, CampaignDetail, CampaignIn, Contest,
                            CreatorProfile, DashboardOut, DayPoint, EntryIn, FestivalEvent, InquiryIn, Ledger, Notification,
                            Performer, RadioEntry, RadioOut, RadioPartner, Redemption, RegisterIn, Reward, RewardsOut,
                            ReviveSong, Stats, SubmitIn, VoteIn, VoteOut)
from routers.tracks import refresh_trend_and_score, to_track, to_video

router = APIRouter()


# ---------------- REVIVE ----------------
def _rev(d: dict, voted: set) -> ReviveSong:
    score = min(100, 40 + d.get("votes", 0) * 3 + d.get("plays", 0) // 2 + (10 if d["year"] < 2005 else 5))
    return ReviveSong(**{k: v for k, v in d.items() if k != "_id"}, rediscovery=score, voted=d["id"] in voted)


@router.get("/revive", response_model=list[ReviveSong])
async def revive(request: Request, decade: str = "", country: str = "", genre: str = "", sort: str = "votes"):
    f = {k: v for k, v in (("decade", decade), ("country", country), ("genre", genre)) if v}
    docs = await db.revive.find(f, {"_id": 0}).sort([(sort if sort in ("votes", "year", "plays") else "votes", -1), ("year", 1)]).to_list(200)
    me = await optional_member(request)
    voted = {r["target_id"] async for r in db.reactions.find({"user_id": me["user_id"], "kind": "revive_vote"})} if me else set()
    return [_rev(d, voted) for d in docs]


@router.post("/revive/{sid}/vote", response_model=ReviveSong)
async def revive_vote(sid: str, m: dict = Depends(current_member)):
    d = await db.revive.find_one({"id": sid})
    if not d:
        raise HTTPException(404, "Song not found")
    ex = await db.reactions.find_one({"user_id": m["user_id"], "target_id": sid, "kind": "revive_vote"})
    if ex:
        await db.reactions.delete_one({"_id": ex["_id"]})
        await db.revive.update_one({"id": sid}, {"$inc": {"votes": -1}})
    else:
        await db.reactions.insert_one({"user_id": m["user_id"], "target_id": sid, "kind": "revive_vote", "created_at": now()})
        await db.revive.update_one({"id": sid}, {"$inc": {"votes": 1}})
        await award(m["user_id"], "revive_vote", 2, sid, f"Voted to revive {d['title']}")
    d = await db.revive.find_one({"id": sid}, {"_id": 0})
    return _rev(d, set() if ex else {sid})


@router.post("/revive/{sid}/play", response_model=dict)
async def revive_play(sid: str):
    r = await db.revive.update_one({"id": sid}, {"$inc": {"plays": 1}})
    if not r.matched_count:
        raise HTTPException(404, "Song not found")
    return {"ok": True}


@router.get("/preview/deezer/{deezer_id}")
async def deezer_preview(deezer_id: int):
    """Official Deezer 30s preview. Deezer preview links expire, so resolve a fresh one and redirect."""
    async with httpx.AsyncClient(timeout=10) as c:
        d = (await c.get(f"https://api.deezer.com/track/{deezer_id}")).json()
    if not d.get("preview"):
        raise HTTPException(404, "Preview not available")
    return RedirectResponse(d["preview"], status_code=302)


@router.get("/yt-picks", response_model=list[YtPick])
async def yt_picks(genre: str = "", all: bool = False):
    """Real songs by lesser-known artists (2 featured per genre, least-viewed): official YouTube embed only — no audio is downloaded."""
    q: dict = {} if all else {"featured": True}
    if genre:
        q["genre"] = genre
    return [YtPick(**d) for d in await db.yt_picks.find(q, {"_id": 0}).sort([("genre", 1), ("views", 1)]).to_list(300)]


# ---------------- CREATORS HUB ----------------
async def _campaign(d: dict) -> Campaign:
    return Campaign(**{k: v for k, v in d.items() if k != "_id"})


@router.get("/campaigns", response_model=list[Campaign])
async def campaigns(status: str = "open"):
    docs = await db.campaigns.find({"status": status} if status else {}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return [await _campaign(d) for d in docs]


@router.post("/campaigns", response_model=Campaign)
async def create_campaign(body: CampaignIn, m: dict = Depends(require_roles("artist", "partner"))):
    t = await db.tracks.find_one({"id": body.track_id, "owner_id": m["user_id"], "published": True}, {"_id": 0})
    if not t:
        raise HTTPException(404, "Track not found in your catalog")
    vids = [v["id"] async for v in db.videos.find({"track_id": t["id"], "status": "done", "deleted": {"$ne": True}}).sort("created_at", -1).limit(3)]
    c = Campaign(id=str(uuid.uuid4()), owner_id=m["user_id"], owner_name=m["display_name"], track_id=t["id"], track_title=t["title"],
                 cover_url=t["cover_url"], **body.model_dump(exclude={"track_id"}), video_ids=vids, created_at=now())
    await db.campaigns.insert_one(c.model_dump())
    await award(m["user_id"], "campaign", 10, c.id, "Launched a creator campaign")
    return c


@router.get("/campaigns/{cid}", response_model=CampaignDetail)
async def campaign_detail(cid: str, request: Request):
    d = await db.campaigns.find_one({"id": cid}, {"_id": 0})
    if not d:
        raise HTTPException(404, "Campaign not found")
    me = await optional_member(request)
    vids = await db.videos.find({"id": {"$in": d.get("video_ids", [])}, "status": "done"}, {"_id": 0}).to_list(10)
    apps = []
    mine = None
    if me:
        if me["user_id"] == d["owner_id"]:
            apps = [Application(**a) for a in await db.applications.find({"campaign_id": cid}, {"_id": 0}).sort("created_at", -1).to_list(200)]
        a = await db.applications.find_one({"campaign_id": cid, "creator_id": me["user_id"]}, {"_id": 0})
        mine = Application(**a) if a else None
    return CampaignDetail(campaign=await _campaign(d), videos=[to_video(v) for v in vids], applications=apps, my_application=mine)


@router.post("/campaigns/{cid}/apply", response_model=Application)
async def apply(cid: str, body: ApplicationIn, m: dict = Depends(require_roles("creator"))):
    c = await db.campaigns.find_one({"id": cid, "status": "open"})
    if not c:
        raise HTTPException(404, "Open campaign not found")
    if await db.applications.find_one({"campaign_id": cid, "creator_id": m["user_id"]}):
        raise HTTPException(409, "You already applied to this campaign")
    a = Application(id=str(uuid.uuid4()), campaign_id=cid, creator_id=m["user_id"], creator_name=m["display_name"],
                    status="pending", created_at=now(), **body.model_dump())
    await db.applications.insert_one(a.model_dump())
    await db.campaigns.update_one({"id": cid}, {"$inc": {"applications": 1}})
    await award(m["user_id"], "apply", 15, cid, f"Applied to {c['title']}")
    await notify(c["owner_id"], "New campaign application", f"{m['display_name']} (@{body.handle}) applied to {c['title']}", f"/creators/campaign/{cid}")
    return a


@router.post("/campaigns/{cid}/applications/{aid}", response_model=Application)
async def decide(cid: str, aid: str, body: ApplicationStatusIn, m: dict = Depends(current_member)):
    c = await db.campaigns.find_one({"id": cid, "owner_id": m["user_id"]})
    if not c:
        raise HTTPException(404, "Campaign not found")
    a = await db.applications.find_one({"id": aid, "campaign_id": cid}, {"_id": 0})
    if not a or a["status"] != "pending":
        raise HTTPException(400, "Application is not pending")
    await db.applications.update_one({"id": aid}, {"$set": {"status": body.status}})
    if body.status == "accepted":
        await db.campaigns.update_one({"id": cid}, {"$inc": {"accepted": 1}})
    await notify(a["creator_id"], f"Application {body.status}", f"Your application to {c['title']} was {body.status}", f"/creators/campaign/{cid}")
    return Application(**{**a, "status": body.status})


@router.post("/campaigns/{cid}/submit", response_model=Application)
async def submit(cid: str, body: SubmitIn, m: dict = Depends(current_member)):
    a = await db.applications.find_one({"campaign_id": cid, "creator_id": m["user_id"], "status": "accepted"}, {"_id": 0})
    if not a:
        raise HTTPException(400, "Only accepted creators can submit content")
    if not body.post_url.startswith(("http://", "https://")):
        raise HTTPException(400, "Enter a valid post URL")
    await db.applications.update_one({"id": a["id"]}, {"$set": {"status": "submitted", "post_url": body.post_url}})
    c = await db.campaigns.find_one_and_update({"id": cid}, {"$inc": {"submissions": 1}})
    await award(m["user_id"], "submit", 20, cid, "Delivered campaign content")
    await notify(c["owner_id"], "Content delivered", f"{m['display_name']} delivered content for {c['title']}", f"/creators/campaign/{cid}")
    return Application(**{**a, "status": "submitted", "post_url": body.post_url})


@router.post("/campaigns/{cid}/close", response_model=Campaign)
async def close_campaign(cid: str, m: dict = Depends(current_member)):
    r = await db.campaigns.find_one_and_update({"id": cid, "owner_id": m["user_id"]}, {"$set": {"status": "closed"}}, projection={"_id": 0}, return_document=True)
    if not r:
        raise HTTPException(404, "Campaign not found")
    return Campaign(**r)


@router.get("/me/applications", response_model=list[Application])
async def my_applications(m: dict = Depends(current_member)):
    return [Application(**a) for a in await db.applications.find({"creator_id": m["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)]


@router.get("/creators", response_model=list[CreatorProfile])
async def creators(request: Request, genre: str = ""):
    docs = await db.creators.find({"genres": genre} if genre else {}, {"_id": 0}).to_list(200)
    me = await optional_member(request)
    my_genres = set(me.get("genres", [])) if me else set()
    out = []
    for d in docs:
        overlap = len(my_genres & set(d["genres"]))
        d["compatibility"] = min(98, int(55 + overlap * 15 + d["engagement_rate"] * 3))
        out.append(CreatorProfile(**d))
    return sorted(out, key=lambda c: -c.compatibility)


@router.get("/creators/leaderboard", response_model=list[dict])
async def creator_leaderboard():
    pipeline = [{"$match": {"status": {"$in": ["accepted", "submitted"]}}},
                {"$group": {"_id": "$creator_id", "name": {"$first": "$creator_name"}, "handle": {"$first": "$handle"},
                            "delivered": {"$sum": {"$cond": [{"$eq": ["$status", "submitted"]}, 1, 0]}}, "accepted": {"$sum": 1}}},
                {"$sort": {"delivered": -1, "accepted": -1}}, {"$limit": 20}]
    return [{"creator_id": r["_id"], "name": r["name"], "handle": r["handle"], "delivered": r["delivered"], "accepted": r["accepted"]}
            async for r in db.applications.aggregate(pipeline)]


# ---------------- ON AIR ----------------
def week_key() -> str:
    y, w, _ = date.fromisoformat(today_iso()).isocalendar()
    return f"{y}-W{w:02d}"


RADIO_PARTNERS = [
    RadioPartner(name="National pop radio network", kind="Radio station", status="proposed", description="Proposed weekly 'YouHype Discovery' slot for the top-voted emerging track."),
    RadioPartner(name="Regional dance & club radio", kind="Radio station", status="proposed", description="Proposed live challenge: listeners vote between two tracks on air."),
    RadioPartner(name="Student & campus radio", kind="Community radio", status="proposed", description="Proposed rotation for rediscovered REVIVE classics and new artists."),
]


@router.get("/radio", response_model=RadioOut)
async def radio(request: Request):
    wk = week_key()
    me = await optional_member(request)
    entries = await db.radio_entries.find({"week": wk}, {"_id": 0}).sort("votes", -1).to_list(100)
    tracks = {t["id"]: t async for t in db.tracks.find({"id": {"$in": [e["track_id"] for e in entries]}}, {"_id": 0, "analysis": 0})}
    my_votes = set()
    if me:
        my_votes = {v["entry_id"] async for v in db.radio_votes.find({"user_id": me["user_id"], "week": wk})}
    out = [RadioEntry(id=e["id"], week=wk, track=to_track(tracks[e["track_id"]]), votes=e["votes"], shortlisted_by=e.get("shortlisted_by", []),
                      voted=e["id"] in my_votes) for e in entries if e["track_id"] in tracks]
    return RadioOut(week=wk, entries=out, partners=RADIO_PARTNERS, my_votes_left=3 - len(my_votes))


@router.post("/radio/enter", response_model=RadioEntry)
async def radio_enter(body: EntryIn, m: dict = Depends(require_roles("artist", "partner"))):
    t = await db.tracks.find_one({"id": body.track_id, "owner_id": m["user_id"], "published": True}, {"_id": 0, "analysis": 0})
    if not t:
        raise HTTPException(404, "Track not found in your catalog")
    wk = week_key()
    if await db.radio_entries.find_one({"week": wk, "track_id": t["id"]}):
        raise HTTPException(409, "This track is already entered this week")
    e = {"id": str(uuid.uuid4()), "week": wk, "track_id": t["id"], "owner_id": m["user_id"], "votes": 0, "shortlisted_by": [], "created_at": now()}
    await db.radio_entries.insert_one(dict(e))
    return RadioEntry(id=e["id"], week=wk, track=to_track(t), votes=0)


@router.post("/radio/{eid}/vote", response_model=RadioOut)
async def radio_vote(eid: str, request: Request, m: dict = Depends(current_member)):
    wk = week_key()
    e = await db.radio_entries.find_one({"id": eid, "week": wk})
    if not e:
        raise HTTPException(404, "Entry not found for this week")
    if e["owner_id"] == m["user_id"]:
        raise HTTPException(400, "You can't vote for your own entry")
    if await db.radio_votes.find_one({"user_id": m["user_id"], "week": wk, "entry_id": eid}):
        raise HTTPException(409, "You already voted for this track this week")
    if await db.radio_votes.count_documents({"user_id": m["user_id"], "week": wk}) >= 3:
        raise HTTPException(429, "Weekly limit reached: 3 votes per week")
    await db.radio_votes.insert_one({"user_id": m["user_id"], "week": wk, "entry_id": eid, "ip": client_ip(request), "created_at": now()})
    await db.radio_entries.update_one({"id": eid}, {"$inc": {"votes": 1}})
    await db.tracks.update_one({"id": e["track_id"]}, {"$inc": {"stats.votes": 1}})
    await log_event(e["track_id"], e["owner_id"], "votes")
    await refresh_trend_and_score(e["track_id"])
    await award(m["user_id"], "radio_vote", 2, f"{wk}:{eid}", "Voted in ON AIR weekly chart")
    return await radio(request)


@router.post("/radio/{eid}/shortlist", response_model=RadioEntry)
async def radio_shortlist(eid: str, m: dict = Depends(require_roles("partner"))):
    e = await db.radio_entries.find_one_and_update({"id": eid}, {"$addToSet": {"shortlisted_by": m["display_name"]}}, projection={"_id": 0}, return_document=True)
    if not e:
        raise HTTPException(404, "Entry not found")
    t = await db.tracks.find_one({"id": e["track_id"]}, {"_id": 0, "analysis": 0})
    await notify(e["owner_id"], "Shortlisted for potential airplay", f"{m['display_name']} shortlisted {t['title']}", "/on-air")
    return RadioEntry(id=e["id"], week=e["week"], track=to_track(t), votes=e["votes"], shortlisted_by=e["shortlisted_by"])


# ---------------- LIVE & FESTIVALS ----------------
async def _performers(cid: str) -> list[Performer]:
    return [Performer(**p) for p in await db.performers.find({"contest_id": cid}, {"_id": 0}).sort("votes", -1).to_list(100)]


async def _contest(c: dict) -> Contest:
    return Contest(**{k: v for k, v in c.items() if k != "_id"}, performers=await _performers(c["id"]))


@router.get("/festival", response_model=list[FestivalEvent])
async def festival():
    out = []
    for e in await db.events.find({"type": "festival"}, {"_id": 0}).to_list(20):
        cs = await db.contests.find({"event_id": e["id"]}, {"_id": 0}).sort("date", 1).to_list(20)
        out.append(FestivalEvent(**{k: v for k, v in e.items() if k != "type"}, contests=[await _contest(c) for c in cs]))
    return out


@router.get("/contests/{cid}", response_model=Contest)
async def contest(cid: str):
    c = await db.contests.find_one({"id": cid}, {"_id": 0})
    if not c:
        raise HTTPException(404, "Contest not found")
    return await _contest(c)


@router.get("/contests/{cid}/qr.png")
async def contest_qr(cid: str, request: Request):
    if not await db.contests.find_one({"id": cid}):
        raise HTTPException(404, "Contest not found")
    base = os.environ.get("PUBLIC_URL") or f"{request.headers.get('x-forwarded-proto', 'https')}://{request.headers.get('x-forwarded-host') or request.headers.get('host')}"
    img = qrcode.make(f"{base}/vote/{cid}", box_size=12, border=2)
    buf = io.BytesIO()
    img.save(buf, "PNG")
    buf.seek(0)
    return StreamingResponse(buf, media_type="image/png", headers={"Content-Disposition": f'attachment; filename="youhype-vote-{cid[:8]}.png"'})


@router.post("/contests/{cid}/register", response_model=Performer)
async def register(cid: str, body: RegisterIn, m: dict = Depends(require_roles("artist"))):
    c = await db.contests.find_one({"id": cid})
    if not c or c["status"] == "closed":
        raise HTTPException(404, "Contest is not accepting registrations")
    if not body.rights_confirmed:
        raise HTTPException(400, "Confirm you own the rights to perform this song")
    if await db.performers.find_one({"contest_id": cid, "user_id": m["user_id"]}):
        raise HTTPException(409, "You are already registered for this contest")
    t = await db.tracks.find_one({"id": body.track_id, "owner_id": m["user_id"], "published": True})
    if not t:
        raise HTTPException(404, "Track not found in your catalog")
    p = Performer(id=str(uuid.uuid4()), contest_id=cid, user_id=m["user_id"], stage_name=body.stage_name, track_id=t["id"],
                  track_title=t["title"], cover_url=t["cover_url"], bio=body.bio, slot=body.slot, votes=0)
    await db.performers.insert_one(p.model_dump())
    await award(m["user_id"], "festival_register", 15, cid, f"Registered for {c['name']}")
    await notify(m["user_id"], "Registration received", f"You're registered for {c['name']} ({body.slot})", "/live")
    return p


@router.post("/contests/{cid}/vote", response_model=VoteOut)
async def contest_vote(cid: str, body: VoteIn, request: Request):
    """Public QR voting. Fraud prevention: 1 vote per device per contest, 1 per signed-in account,
    max 5 votes per IP per contest (shared venue Wi-Fi), voting only while the contest is live."""
    c = await db.contests.find_one({"id": cid})
    if not c:
        raise HTTPException(404, "Contest not found")
    if c["status"] != "voting":
        raise HTTPException(400, "Voting is not open for this contest")
    p = await db.performers.find_one({"id": body.performer_id, "contest_id": cid})
    if not p:
        raise HTTPException(404, "Performer not found")
    me = await optional_member(request)
    ip = client_ip(request)
    dup = {"contest_id": cid, "$or": [{"device_id": body.device_id}] + ([{"user_id": me["user_id"]}] if me else [])}
    if await db.contest_votes.find_one(dup):
        return VoteOut(ok=False, message="You've already voted in this contest from this device or account.", performers=await _performers(cid))
    if await db.contest_votes.count_documents({"contest_id": cid, "ip": ip}) >= 5:
        return VoteOut(ok=False, message="Vote limit reached for this network. Try from mobile data.", performers=await _performers(cid))
    await db.contest_votes.insert_one({"contest_id": cid, "performer_id": p["id"], "device_id": body.device_id, "ip": ip,
                                       "user_id": me["user_id"] if me else None, "created_at": now()})
    await db.performers.update_one({"id": p["id"]}, {"$inc": {"votes": 1}})
    if p.get("track_id"):
        await db.tracks.update_one({"id": p["track_id"]}, {"$inc": {"stats.votes": 1}})
        await log_event(p["track_id"], p["user_id"], "votes")
        await refresh_trend_and_score(p["track_id"])
    if me:
        await award(me["user_id"], "festival_vote", 5, cid, f"Voted live at {c['name']}")
    return VoteOut(ok=True, message=f"Vote counted for {p['stage_name']}!", performers=await _performers(cid))


# ---------------- REWARDS & PARTNERS ----------------
EARN_RULES = [
    {"action": "Join YouHype", "points": 10}, {"action": "Like / save a track (first time)", "points": 1},
    {"action": "Vote on a track (first time)", "points": 2}, {"action": "Share a track", "points": 2},
    {"action": "Live festival vote (signed in)", "points": 5}, {"action": "Upload & analyze a song", "points": 20},
    {"action": "Generate UGC videos", "points": 10}, {"action": "Apply to a creator campaign", "points": 15},
    {"action": "Deliver campaign content", "points": 20}, {"action": "Daily cap", "points": 150},
]


@router.get("/rewards", response_model=RewardsOut)
async def rewards(request: Request):
    me = await optional_member(request)
    items = [Reward(**r) for r in await db.rewards.find({"active": {"$ne": False}}, {"_id": 0}).sort("cost", 1).to_list(100)]
    if not me:
        return RewardsOut(rewards=items, points=0, ledger=[], redemptions=[], earn_rules=EARN_RULES)
    led = await db.points_ledger.find({"user_id": me["user_id"]}, {"_id": 0}).sort("created_at", -1).limit(50).to_list(50)
    red = await db.redemptions.find({"user_id": me["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(50)
    return RewardsOut(rewards=items, points=me.get("hype_points", 0), ledger=[Ledger(**x) for x in led],
                      redemptions=[Redemption(**x) for x in red], earn_rules=EARN_RULES)


@router.post("/rewards/{rid}/redeem", response_model=Redemption)
async def redeem(rid: str, m: dict = Depends(current_member)):
    r = await db.rewards.find_one({"id": rid, "active": {"$ne": False}}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Reward not found")
    if r["stock"] <= 0:
        raise HTTPException(409, "Out of stock")
    u = await db.users.find_one_and_update({"user_id": m["user_id"], "hype_points": {"$gte": r["cost"]}}, {"$inc": {"hype_points": -r["cost"]}})
    if not u:
        raise HTTPException(400, f"Not enough HypePoints — you need {r['cost']}")
    if not await db.rewards.find_one_and_update({"id": rid, "stock": {"$gt": 0}}, {"$inc": {"stock": -1}}):
        await db.users.update_one({"user_id": m["user_id"]}, {"$inc": {"hype_points": r["cost"]}})  # refund
        raise HTTPException(409, "Out of stock")
    code = "YH-" + "".join(random.choices(string.ascii_uppercase + string.digits, k=8))
    red = Redemption(id=str(uuid.uuid4()), reward_id=rid, reward_name=r["name"], code=code, created_at=now())
    await db.redemptions.insert_one({**red.model_dump(), "user_id": m["user_id"]})
    await db.points_ledger.insert_one({"id": str(uuid.uuid4()), "user_id": m["user_id"], "action": "redeem", "ref": red.id,
                                       "label": f"Redeemed {r['name']}", "points": -r["cost"], "day": today_iso(), "created_at": now()})
    await notify(m["user_id"], "Reward redeemed", f"{r['name']} — code {code}", "/rewards")
    return red


@router.post("/partners/inquiry", response_model=dict)
async def inquiry(body: InquiryIn):
    await db.inquiries.insert_one({"id": str(uuid.uuid4()), **body.model_dump(), "created_at": now()})
    return {"ok": True, "message": "Thanks — the NextHit team will reply by email. No partnership is implied until confirmed in writing."}


# ---------------- DASHBOARD ----------------
@router.get("/dashboard", response_model=DashboardOut)
async def dashboard(m: dict = Depends(current_member)):
    uid = m["user_id"]
    tracks = await db.tracks.find({"owner_id": uid, "published": True}, {"_id": 0, "analysis": 0}).sort("created_at", -1).to_list(200)
    totals = Stats()
    for t in tracks:
        for k in ("plays", "likes", "saves", "shares", "votes"):
            setattr(totals, k, getattr(totals, k) + t["stats"].get(k, 0))
    vids = await db.videos.find({"owner_id": uid, "deleted": {"$ne": True}}, {"_id": 0}).sort("created_at", -1).limit(30).to_list(30)
    start = (date.fromisoformat(today_iso()) - timedelta(days=13)).isoformat()
    series = {(date.fromisoformat(start) + timedelta(days=i)).isoformat(): DayPoint(day=(date.fromisoformat(start) + timedelta(days=i)).isoformat()) for i in range(14)}
    async for r in db.events.aggregate([{"$match": {"owner_id": uid, "day": {"$gte": start}}}, {"$group": {"_id": {"d": "$day", "k": "$kind"}, "n": {"$sum": 1}}}]):
        dp = series.get(r["_id"]["d"])
        if dp and hasattr(dp, r["_id"]["k"]):
            setattr(dp, r["_id"]["k"], r["n"])
    camps = await db.campaigns.find({"owner_id": uid}, {"_id": 0}).sort("created_at", -1).to_list(50)
    wk = week_key()
    entries = await db.radio_entries.find({"owner_id": uid}, {"_id": 0}).sort("created_at", -1).to_list(20)
    tmap = {t["id"]: t for t in tracks}
    radio_entries = [RadioEntry(id=e["id"], week=e["week"], track=to_track(tmap[e["track_id"]]), votes=e["votes"], shortlisted_by=e.get("shortlisted_by", []))
                     for e in entries if e["track_id"] in tmap]
    perf = [Performer(**p) for p in await db.performers.find({"user_id": uid}, {"_id": 0}).to_list(20)]
    notes = [Notification(**n) for n in await db.notifications.find({"user_id": uid}, {"_id": 0}).sort("created_at", -1).limit(10).to_list(10)]
    scores = [t["hypescore"]["score"] for t in tracks if t.get("hypescore")]
    _ = wk
    return DashboardOut(totals=totals, tracks=[to_track(t) for t in tracks], videos=[to_video(v) for v in vids], series=list(series.values()),
                        campaigns=[Campaign(**c) for c in camps], applications_received=sum(c.get("applications", 0) for c in camps),
                        radio_entries=radio_entries, festival_entries=perf, notifications=notes,
                        avg_hypescore=int(sum(scores) / len(scores)) if scores else 0)
