"""Idempotent seed: demo artists with ORIGINAL synthesized demo tracks (real audio, really analyzed and rendered),
REVIVE catalog with official iTunes 30s previews, festival concept, campaigns, demo creator profiles, rewards.
Run: cd /app/backend && python seed.py"""
import asyncio
import subprocess
import uuid

import httpx
import numpy as np

from lib.audio import FFMPEG, analyze, hypescore
from lib.core import file_path, file_url, now
from lib.db import db, ensure_indexes
from lib import ai
from lib.render import render_video

SR = 44100
IMG = "https://static.prod-images.emergentagent.com/jobs/83d0dcf5-27d7-45e5-b4a2-16bf4323d37a/images/"
NIB = {"hero": IMG + "b386ac7eeeb402872ec6f46d543f2d3d35240c72757023493988296304edf64f.jpeg",
       "crowd": IMG + "689e46d49cd2437ee1bfc708ae7a6cae8980587fcad87e679141b60ae91113df.jpeg",
       "stage": IMG + "28b53d14e340a96b5cfe3a571c4d6513f3813ceaeb1a23f160dad2f3cc16445a.jpeg",
       "arch": IMG + "aba66b43cab080e7bef825f6a71fc0430355d034e42bf110cd59081608c608d6.jpeg"}

DEMO = [
    ("demo_luna", "Luna Vale", "Midnight Signals", "Pop", 118, 57, True, IMG + "b2b969c96abaf3b2a767856920eb7cf4c03ee695f0c83641f736a80aa60fb062.jpeg", "trending",
     "City lights are calling my name\nMidnight signals, I feel the flame\nTurn it up, don't let it fade\nWe were made for this escape"),
    ("demo_kairo", "Kairo Blocks", "Rooftop Theory", "Hip-Hop", 92, 50, True, IMG + "46f6551aca9b47e685bf4bc847256ea378a15b0147cda57e667a3cb93d1a0588.jpeg", "urban",
     "Up on the roof where the theory starts\nConcrete dreams and a restless heart\nCount it up, one two three\nThe whole city's listening to me"),
    ("demo_neon", "Neon Tide", "Voltage Bloom", "Dance", 126, 53, False, IMG + "b749b83aadb30714e219d85a03d6d8aadcd51639af33d1382eaac38acbcb6888.jpeg", "dance challenge",
     "Feel the voltage\nWatch it bloom\nHands up higher\nIn this room"),
    ("demo_mira", "Mira Sand", "Golden Field Letters", "Indie", 104, 55, False, IMG + "eb3c7ab6792e68c7af75a8bcfa7e2e35119ea80e02541e06f95aa38c70d25328.jpeg", "storytelling",
     "I wrote you letters in the golden field\nEvery word a promise that the summer sealed\nIf you find them, read them slow\nThere's a part of me you'll never know"),
    ("demo_sole", "Solé Rivera", "Calor de Verano", "Latin", 100, 52, False, IMG + "5f7cd93335d27393f7afd3acf28f67f574faab32ad814634367d9668bb8f58eb.jpeg", "lifestyle",
     "Calor de verano\nDame tu mano\nBaila conmigo\nHasta el final"),
    ("demo_adrian", "Adrian Noir", "Blue Hour Confessions", "R&B", 84, 49, True, IMG + "d39a6943c1ba4d6424005947753d4259206b4832ec0eb879d6c53d5726db5473.jpeg", "cinematic",
     "In the blue hour I confess\nEvery silence, every yes\nStay a little, don't you go\nThere's a feeling you should know"),
    ("demo_volt", "Voltaire Grid", "Neon Circuit", "Electronic", 128, 50, True, IMG + "1fe40ca441ff49b50d6e2a807a77a10935a466ad8a6325e1396683cb42491887.jpeg", "festival",
     "Plug me into the night\nNeon circuit, burning bright\nOne more loop and we ignite\nNever coming down tonight"),
    ("demo_ashes", "The Hollow Ashes", "Static Hearts", "Rock", 140, 52, True, IMG + "6fc63216c990c38b1a0529a254577ab7d4e384a50c5651e3c3ef799d8e923e46.jpeg", "urban",
     "Static hearts on the radio\nTurn it up and let it go\nWe were loud when the world was slow\nStatic hearts, here we go"),
    ("demo_bianca", "Bianca Doruu", "Noapte de Aur", "Manele-Pop", 106, 57, True, IMG + "8321b2077ce34cd09c8796e0c857b7202af3fb98f5111e14adee33ed1e41c764.jpeg", "lifestyle",
     "Noapte de aur, dansam pana-n zori\nInima-mi bate, ma faci sa zbor\nToata lumea canta in cor\nNoapte de aur, noapte de dor"),
    ("demo_carpati", "Ilie & Munții", "Ceață pe Deal", "Folk", 96, 55, False, IMG + "f7be8389062085a0d1ded119c796029402fdb3e7bdd1774e7812c322ac7ffa1e.jpeg", "storytelling",
     "Ceata pe deal si dor pe vale\nDrumul meu e lung si moale\nCant-o doina pentru tine\nVino, vino, langa mine"),
    ("demo_blue", "Theo Blue Quartet", "Late Train to Lisbon", "Jazz", 112, 50, False, IMG + "975fa7cb30abc87b3f3140a10b7672a0b2b299f9dd50527858b9493b61bd9398.jpeg", "cinematic",
     "Late train to Lisbon\nCity lights in blue\nEvery station whispers\nSomething about you"),
    ("demo_tape", "Pastel Tape", "Cassette Daydream", "Other", 88, 53, False, IMG + "2a23d81c45310c7b43563311ec79761654cfcbc675bd9186e62bc24e76e47efa.jpeg", "nostalgic",
     "Rewind the afternoon\nPastel skies in June\nPress play, a daydream tune\nI'll see you soon"),
    ("demo_cora", "Cora Lune", "Sugar Satellite", "Pop", 122, 60, False, IMG + "243e079cb0adc9957198018828eeb36ec707843c4ee689f3b66f652a365db24b.jpeg", "trending",
     "Sugar satellite\nSpin me round tonight\nYou're my favourite light\nSugar satellite"),
    ("demo_dex", "Dex Varo", "Night Shift Gold", "Hip-Hop", 88, 48, True, IMG + "4cf242a5fddef4073e536d35cec738ff3268e0fd2199a60d660cc53b9633c34f.jpeg", "urban",
     "Night shift, gold chain\nWorking through the rain\nEvery block knows my name\nNight shift, no shame"),
    ("demo_pier", "Harbor Kids", "Polaroid Pier", "Indie", 110, 52, False, IMG + "bc8ffe97d1b86b77ebbced0607fbd1cdc4314a535109a6646d47ecb23968c72e.jpeg", "nostalgic",
     "Meet me at the pier\nWhere the polaroids appear\nSummer was so clear\nMeet me at the pier"),
    ("demo_rosa", "Rosa Fuego", "Fuego Lento", "Latin", 96, 55, True, IMG + "26859680e55a46e7a01a990f12a08843a1665183e30db9cb1ff6b13a24951077.jpeg", "dance challenge",
     "Fuego lento\nMuevete conmigo\nSiente el momento\nFuego lento"),
    ("demo_plum", "Maya Plum", "Candle Talk", "R&B", 78, 51, True, IMG + "2e023b10f6ddcd3fa5d6ef67f1fda740103a68b5c07fc7ecef8129a2e951e74d.jpeg", "cinematic",
     "Candle talk at midnight\nWhisper slow, hold me tight\nEverything feels right\nCandle talk tonight"),
    ("demo_mod", "Modular Ghost", "Patch Cable Love", "Electronic", 124, 57, True, IMG + "706f2cb1d80915dd8cc99e088c7db12d30dcc961b1ab6e0e546816b4ddc6a0a2.jpeg", "festival",
     "Patch me in\nLet the signal begin\nFeel it under your skin\nPatch me in"),
    ("demo_route", "Route 9 Riot", "Desert Strings", "Rock", 132, 52, True, IMG + "7b1778a0264fba637a645919b786297c98ed5afebeed222badac7c2a9a51c9cf.jpeg", "urban",
     "Desert strings are breaking\nEvery mile we're taking\nHeads up, ground is shaking\nDesert strings"),
    ("demo_acordeon", "Nelu Acordeon", "Hora de Sambata", "Manele-Pop", 112, 55, False, IMG + "7f78e9497c242aa2abaae836c993656cb04ec82bb112a0037d3d9a1f1ce25923.jpeg", "festival",
     "Hai la hora, sambata seara\nToata lumea joaca iara\nCanta inima mea\nHora pana dimineata"),
    ("demo_ia", "Satul Ia", "Casa cu Flori", "Folk", 90, 57, False, IMG + "afb2e5f21755ceccaac94c10def808ca9ffa2c6091720d7ab15f4c5919a9958d.jpeg", "storytelling",
     "Casa cu flori la margine de sat\nAcolo dorul m-a asteptat\nCant-o poveste de demult\nPe care-n suflet o ascult"),
    ("demo_keys", "Amber Keys Trio", "Amber Room", "Jazz", 98, 53, False, IMG + "9b9ee29a437fa0b934b2d3a46aa9bfc21657959b4c6173a1eb237b9cce915504.jpeg", "cinematic",
     "In the amber room\nPiano plays for you\nLate night afternoon\nIn the amber room"),
]


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def tone(freq, dur, kind="saw", amp=0.2):
    t = np.arange(int(dur * SR)) / SR
    if kind == "sine":
        w = np.sin(2 * np.pi * freq * t)
    else:
        w = sum(np.sin(2 * np.pi * freq * k * t) / k for k in range(1, 7))
    env = np.minimum(1, t / 0.01) * np.exp(-t * (1.5 if kind == "saw" else 3))
    return (w * env * amp).astype(np.float32)


TIMBRE = {"Rock": ("saw", 2.6), "Jazz": ("sine", 1.1), "Folk": ("sine", 1.2), "Other": ("sine", 1.3), "Electronic": ("saw", 1.8)}


def synth(bpm, root, minor, seed, genre="Pop"):
    wave, drive = TIMBRE.get(genre, ("saw", 1.4))
    rng = np.random.default_rng(seed)
    beat = 60 / bpm
    bar = beat * 4
    form = [("intro", 4), ("verse", 8), ("build", 4), ("chorus", 8), ("verse", 8), ("build", 2), ("chorus", 8), ("outro", 4)]
    total = sum(b for _, b in form) * bar + 2
    out = np.zeros(int(total * SR), dtype=np.float32)
    scale = [0, 2, 3, 5, 7, 8, 10] if minor else [0, 2, 4, 5, 7, 9, 11]
    prog = [0, 5, 2, 6] if minor else [0, 4, 5, 3]
    melody = [scale[i % 7] + 12 * (i // 7) for i in rng.integers(0, 9, 8)]
    t_k = np.arange(int(0.25 * SR)) / SR
    kick = (np.sin(2 * np.pi * (50 + 90 * np.exp(-t_k * 30)) * t_k) * np.exp(-t_k * 9) * 0.9).astype(np.float32)
    snare = (rng.normal(0, 1, int(0.18 * SR)) * np.exp(-np.arange(int(0.18 * SR)) / SR * 22) * 0.35).astype(np.float32)
    hat = (rng.normal(0, 1, int(0.05 * SR)) * np.exp(-np.arange(int(0.05 * SR)) / SR * 80) * 0.12).astype(np.float32)

    def add(sig, at):
        i = int(at * SR)
        j = min(len(out), i + len(sig))
        out[i:j] += sig[: j - i]

    pos = 0.0
    for sec, bars in form:
        for b in range(bars):
            chord = prog[b % 4]
            c_root = root + scale[chord % 7]
            for n in (0, 3 if minor else 4, 7):
                add(tone(midi(c_root + n), bar, wave, 0.035 if sec != "chorus" else 0.05), pos)
            if sec != "intro":
                add(tone(midi(c_root - 24), bar * 0.9, "sine", 0.28), pos)
            for k in range(4):
                bt = pos + k * beat
                if sec not in ("intro", "outro") or k == 0:
                    add(kick * (1.0 if sec == "chorus" else 0.75), bt)
                if k in (1, 3) and sec in ("verse", "chorus"):
                    add(snare, bt)
                if sec == "build":
                    for s in range(4 if b < bars - 1 else 8):
                        add(snare * (0.3 + 0.7 * (b * 4 + k) / (bars * 4)), bt + s * beat / (4 if b < bars - 1 else 8))
                for h in range(2):
                    add(hat * (1.4 if sec == "chorus" else 1.0), bt + h * beat / 2)
            if sec == "chorus":
                for i, nn in enumerate(melody):
                    if (b % 2 == 0) == (i < 4):
                        add(tone(midi(root + 12 + nn), beat * 0.9, wave, 0.07 if wave == "saw" else 0.12), pos + (i % 4) * beat)
            pos += bar
    peak = np.max(np.abs(out)) + 1e-9
    return np.tanh(out / peak * drive) * 0.9


def encode(y, path):
    subprocess.run([FFMPEG, "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", "192k", str(path)],
                   input=y.astype(np.float32).tobytes(), check=True)


REVIVE = [
    ("Dido", "White Flag", 2003, "UK", "Pop", "US"), ("Daniel Powter", "Bad Day", 2005, "Canada", "Pop", "US"),
    ("Natasha Bedingfield", "These Words", 2004, "UK", "Pop", "US"), ("Nelly Furtado", "All Good Things (Come to an End)", 2006, "Canada", "Pop", "US"),
    ("James Blunt", "1973", 2007, "UK", "Pop", "US"), ("September", "Cry for You", 2006, "Sweden", "Dance", "US"),
    ("The Rasmus", "In the Shadows", 2003, "Finland", "Rock", "US"), ("ATB", "9 PM (Till I Come)", 1998, "Germany", "Electronic", "US"),
    ("Lasgo", "Something", 2001, "Belgium", "Dance", "US"), ("Morandi", "Angels", 2007, "Romania", "Dance", "RO"),
    ("Akcent", "Kylie", 2005, "Romania", "Dance", "RO"), ("Activ", "Doar cu tine", 2004, "Romania", "Dance", "RO"),
    ("O-Zone", "Dragostea Din Tei", 2003, "Moldova", "Dance", "US"), ("Inna", "Hot", 2008, "Romania", "Dance", "US"),
    ("Alexandra Stan", "Mr. Saxobeat", 2010, "Romania", "Dance", "US"), ("Eiffel 65", "Blue (Da Ba Dee)", 1998, "Italy", "Electronic", "US"),
    ("Haddaway", "What Is Love", 1993, "Germany", "Dance", "US"), ("Vanessa Carlton", "A Thousand Miles", 2002, "USA", "Pop", "US"),
    ("Snow Patrol", "Chasing Cars", 2006, "UK", "Rock", "US"), ("Edward Maya", "Stereo Love", 2009, "Romania", "Dance", "US"),
]


async def itunes(artist, title, store):
    params = {"term": f"{artist} {title}", "entity": "song", "limit": 10, "country": store}
    try:
        async with httpx.AsyncClient(timeout=15) as c:
            res = (await c.get("https://itunes.apple.com/search", params=params)).json().get("results", [])
    except Exception:
        return {}
    key = title.split(" (")[0].lower()[:8]
    for r in res:
        if artist.lower().split()[0] in r.get("artistName", "").lower() and key in r.get("trackName", "").lower() and r.get("previewUrl"):
            return r
    return {}


async def main():
    await ensure_indexes()
    # ---- demo artists + tracks ----
    track_ids = {}
    for i, (uid, name, title, genre, bpm, root, minor, cover, style, lyrics) in enumerate(DEMO):
        await db.users.update_one({"user_id": uid}, {"$setOnInsert": {"user_id": uid, "display_name": name, "role": "artist", "onboarded": True,
            "bio": f"Demo artist profile created for the YouHype demo. Track is an original synthesized demo recording.", "avatar_url": cover,
            "genres": [genre], "is_public": True, "hype_points": 0, "handle": name.lower().replace(" ", ""), "followers": 0, "created_at": now(), "is_demo": True}}, upsert=True)
        tid = f"demo-track-{i + 1}"
        track_ids[uid] = tid
        if await db.tracks.find_one({"id": tid}):
            continue
        aname = f"{tid}.mp3"
        encode(synth(bpm, root, minor, i + 7, genre), file_path("audio", aname))
        a = analyze(str(file_path("audio", aname)))
        stats = {"plays": 0, "likes": 0, "saves": 0, "shares": 0, "votes": 0}
        doc = {"id": tid, "owner_id": uid, "artist_name": name, "title": title, "genre": genre, "cover_url": cover, "audio_url": file_url("audio", aname),
               "lyrics": lyrics, "release_year": None, "is_catalog": False, "is_demo": True, "created_at": now(), "stats": stats, "analysis": a,
               "hypescore": hypescore(a, stats), "published": True, "trend": 0, "rights_confirmed": True}
        await db.tracks.insert_one(doc)
        # one real rendered demo video per track, published to the feed
        params = {"duration": 15, "style": style, "audience": "Gen Z music fans", "objective": "Song awareness", "platform": "TikTok", "visual_source": "cover", "media_ids": []}
        copy, source = await ai.generate_copy(doc, params, a["highlights"])
        c = copy["videos"][0]
        vid = str(uuid.uuid4())
        bid = str(uuid.uuid4())
        name_ = f"{vid}_seed"
        local_cover = str(file_path("images", f"seed_{tid}.jpg"))
        async with httpx.AsyncClient(timeout=30) as cl:
            open(local_cover, "wb").write((await cl.get(cover)).content)
        await asyncio.to_thread(render_video, audio_path=str(file_path("audio", aname)), start=a["highlights"][0]["start"], duration=15, beats=a["beats"],
                                images=[local_cover, local_cover], hook=c["hook"][:60], captions=c["captions"][:5], cta=c["cta"][:50], artist=name, title=title,
                                style=style, platform="TikTok", out_path=str(file_path("videos", name_ + ".mp4")), thumb_path=str(file_path("images", name_ + ".jpg")))
        await db.videos.insert_one({"id": vid, "track_id": tid, "owner_id": uid, "batch_id": bid, "status": "done", "progress": 100, "error": "", "params": params,
            "highlight": a["highlights"][0], "hook": c["hook"][:60], "captions": c["captions"][:6], "cta": c["cta"][:50], "description": c.get("description", "")[:300],
            "hashtags": c.get("hashtags", [])[:10], "concept": c.get("concept", ""), "copy_source": source, "video_url": file_url("videos", name_ + ".mp4"),
            "thumb_url": file_url("images", name_ + ".jpg"), "published": True, "track_title": title, "artist_name": name, "cover_url": cover, "likes": 0, "created_at": now()})
        await db.kits.insert_one({"batch_id": bid, "track_id": tid, "owner_id": uid, "script": copy.get("script", ""), "creator_instructions": copy.get("creator_instructions", ""),
                                  "challenge_ideas": copy.get("challenge_ideas", []), "posting_strategy": copy.get("posting_strategy", ""), "copy_source": source, "created_at": now()})
        print("seeded", title, "HypeScore", doc["hypescore"]["score"], "bpm", a["bpm"])

    # ---- REVIVE ----
    for artist, title, year, country, genre, store in REVIVE:
        sid = f"rev-{artist}-{title}".lower().replace(" ", "-")[:60]
        if await db.revive.find_one({"id": sid, "preview_url": {"$ne": ""}}):
            continue
        r = await itunes(artist, title, store)
        await db.revive.update_one({"id": sid}, {"$set": {"id": sid, "artist": artist, "title": title, "year": year, "decade": f"{str(year)[:3]}0s",
            "country": country, "genre": genre, "album": r.get("collectionName", ""), "preview_url": r.get("previewUrl", ""),
            "artwork_url": (r.get("artworkUrl100", "") or "").replace("100x100", "600x600"), "store_url": r.get("trackViewUrl", ""),
            "note": f"Original release: {year}. Preview and artwork provided by Apple iTunes." if r else f"Original release: {year}. No authorized preview found."},
            "$setOnInsert": {"votes": 0, "plays": 0}}, upsert=True)
        print("revive", artist, title, "preview" if r else "NO PREVIEW")

    # ---- Festival concept ----
    await db.events.update_one({"id": "nibiru-live"}, {"$set": {"id": "nibiru-live", "type": "festival", "name": "YouHype Live — Emerging Stage",
        "venue": "NIBIRU (proposed venue concept)", "dates": "Summer season — proposed", "status_label": "Proposed concept · no partnership signed",
        "description": "A proposed secondary-stage format where emerging artists perform live and spectators vote by scanning a QR code with YouHype.",
        "image_url": NIB["hero"]}}, upsert=True)
    contests = [("contest-night-1", "Live Contest · Night 1", "Secondary Stage A", "2026-07-10", "voting", "Top 3 by audience votes earn a promo campaign and a proposed main-stage opening slot."),
                ("contest-night-2", "Live Contest · Night 2", "Secondary Stage B", "2026-07-17", "registration", "Registration open for emerging artists. Voting opens on the night."),
                ("contest-final", "Grand Final", "Dome Stage", "2026-08-01", "registration", "Winners of each night compete for the YouHype Breakthrough title.")]
    for cid, name, stage, d, status, prize in contests:
        await db.contests.update_one({"id": cid}, {"$set": {"id": cid, "event_id": "nibiru-live", "name": name, "stage": stage, "date": d, "description":
            "Emerging artists perform one song; the audience votes live.", "prize": prize}, "$setOnInsert": {"status": status}}, upsert=True)
    slots = ["20:00", "20:20", "20:40", "21:00", "21:20", "21:40"]
    for i, (uid, name, title, *_rest) in enumerate(DEMO[:6]):
        cover = _rest[4]
        await db.performers.update_one({"id": f"perf-{uid}"}, {"$setOnInsert": {"id": f"perf-{uid}", "contest_id": "contest-night-1", "user_id": uid, "stage_name": name,
            "track_id": track_ids[uid], "track_title": title, "cover_url": cover, "bio": "Demo performer profile.", "slot": slots[i], "votes": 0}}, upsert=True)

    # ---- campaigns ----
    for i, (uid, name, title, genre, *_r) in enumerate(DEMO[:3]):
        tid = track_ids[uid]
        vids = [v["id"] async for v in db.videos.find({"track_id": tid, "status": "done"})]
        t = await db.tracks.find_one({"id": tid})
        await db.campaigns.update_one({"id": f"demo-camp-{i + 1}"}, {"$setOnInsert": {"id": f"demo-camp-{i + 1}", "owner_id": uid, "owner_name": name, "track_id": tid,
            "track_title": title, "cover_url": t["cover_url"], "title": [f"{title} — 7-day sound challenge", f"{title} rooftop POV series", f"{title} dance transition challenge"][i],
            "brief": "Use the hypeJACK video or film your own take using the highlight. Keep the hook in the first 2 seconds and tag the artist.",
            "objective": ["Song awareness", "Saves & follows", "Challenge participation"][i], "platforms": ["TikTok", "Instagram Reels"], "budget_eur": [600, 400, 900][i],
            "compensation": ["€40 per accepted post + bonus", "€25 per post", "€60 per post + festival guest list (proposed)"][i], "deadline": "2026-09-30",
            "status": "open", "video_ids": vids, "applications": 0, "accepted": 0, "submissions": 0, "is_demo": True, "created_at": now()}}, upsert=True)

    # ---- demo creator profiles ----
    creators = [("Ana Dance", "anadance", ["TikTok"], 182000, 54000, 7.8, "18–24", "Romania", ["Dance", "Pop"], "€80–150/post"),
                ("Vlad POV", "vladpov", ["TikTok", "YouTube Shorts"], 96000, 31000, 6.1, "18–24", "Romania", ["Hip-Hop", "Pop"], "€50–100/post"),
                ("Maya Moods", "mayamoods", ["Instagram Reels"], 240000, 40000, 4.2, "25–34", "UK", ["Indie", "R&B"], "€150–300/post"),
                ("Retro Radu", "retroradu", ["TikTok"], 58000, 22000, 9.4, "25–34", "Romania", ["Dance", "Electronic"], "€30–60/post"),
                ("Luca Lifestyle", "lucalife", ["Instagram Reels", "TikTok"], 410000, 88000, 3.6, "18–24", "Italy", ["Pop", "Latin"], "€300–500/post"),
                ("Ioana Covers", "ioanacovers", ["YouTube Shorts", "TikTok"], 33000, 15000, 11.2, "13–17", "Romania", ["Pop", "Indie"], "€20–40/post"),
                ("Beat Bros", "beatbros", ["TikTok"], 129000, 61000, 8.3, "18–24", "Germany", ["Electronic", "Dance"], "€70–120/post"),
                ("Sofi Stories", "sofistories", ["Instagram Reels"], 74000, 19000, 5.5, "25–34", "Spain", ["Latin", "R&B"], "€40–80/post")]
    for i, (n, h, p, f, av, er, age, ctry, g, rate) in enumerate(creators):
        await db.creators.update_one({"id": f"creator-{h}"}, {"$set": {"id": f"creator-{h}", "name": n, "handle": h, "platforms": p, "followers": f, "avg_views": av,
            "engagement_rate": er, "audience_age": age, "audience_top_country": ctry, "genres": g, "rate_eur": rate,
            "avatar_url": f"https://i.pravatar.cc/300?img={i + 20}", "campaigns_done": 0, "is_demo": True}}, upsert=True)

    # ---- rewards ----
    rewards = [("rw-ticket", "Festival day pass", "Tickets", 1500, 20, "Proposed partner benefit — subject to partner confirmation.", NIB["crowd"]),
               ("rw-vip", "VIP experience upgrade", "VIP", 3000, 5, "Proposed partner benefit — subject to partner confirmation.", NIB["hero"]),
               ("rw-backstage", "Backstage meet & greet", "Backstage", 4000, 3, "Proposed partner benefit — subject to partner confirmation.", NIB["stage"]),
               ("rw-merch", "YouHype tee", "Merchandise", 400, 100, "Official YouHype merchandise (team NextHit).", IMG + "b2b969c96abaf3b2a767856920eb7cf4c03ee695f0c83641f736a80aa60fb062.jpeg"),
               ("rw-boost", "Feed spotlight for your track (24h)", "Platform", 250, 999, "Your track pinned in the Discover banner for 24h.", IMG + "b749b83aadb30714e219d85a03d6d8aadcd51639af33d1382eaac38acbcb6888.jpeg"),
               ("rw-studio", "Producer feedback session", "Industry", 2000, 10, "Proposed partner benefit — subject to partner confirmation.", NIB["arch"])]
    for rid, n, cat, cost, stock, desc, img in rewards:
        await db.rewards.update_one({"id": rid}, {"$set": {"id": rid, "name": n, "category": cat, "cost": cost, "description": desc,
            "status_label": "Proposed" if "Proposed" in desc else "Available", "image_url": img}, "$setOnInsert": {"stock": stock}}, upsert=True)

    # ---- radio: demo entries for the current week ----
    from routers.community import week_key
    wk = week_key()
    for uid, tid in track_ids.items():
        await db.radio_entries.update_one({"week": wk, "track_id": tid}, {"$setOnInsert": {"id": str(uuid.uuid4()), "week": wk, "track_id": tid, "owner_id": uid,
                                                                                         "votes": 0, "shortlisted_by": [], "created_at": now()}}, upsert=True)
    print("seed complete")


if __name__ == "__main__":
    asyncio.run(main())
