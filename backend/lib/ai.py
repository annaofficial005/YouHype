"""AI copywriting (Claude via Emergent Universal Key) and AI visual assets (Gemini Nano Banana)."""
import base64
import json
import logging
import os
import re
import uuid

from emergentintegrations.llm.chat import LlmChat, UserMessage

log = logging.getLogger(__name__)

COPY_SYSTEM = (
    "You are hypeJACK, a music marketing strategist for short-form UGC (TikTok, Reels, Shorts). "
    "You write punchy, authentic creator-style copy. Never promise virality. Reply with JSON only."
)


async def generate_copy(track: dict, params: dict, highlights: list) -> tuple[dict, str]:
    """Returns (copy, source) where source is 'ai' or 'template'."""
    lyrics = (track.get("lyrics") or "")[:1500]
    prompt = f"""Song: "{track['title']}" by {track['artist_name']} (genre: {track.get('genre','')}, {track.get('analysis',{}).get('bpm','?')} BPM, key {track.get('analysis',{}).get('key','?')}).
Lyrics excerpt: {lyrics or 'n/a'}
Campaign: style={params['style']}, duration={params['duration']}s, platform={params['platform']}, audience={params['audience']}, objective={params['objective']}.
Three highlights (seconds): {json.dumps([{k: h[k] for k in ('rank','start','end','label')} for h in highlights])}
Return JSON: {{"videos":[3 objects, one per highlight, each {{"hook": "max 7 words opening hook", "captions": ["4-6 short on-screen subtitle lines (use lyric fragments if available)"], "cta": "max 6 words call to action", "description": "post description max 180 chars", "hashtags": ["8 hashtags without #"], "concept": "one sentence describing the creator shot"}}],
"script": "UGC shot-by-shot script for creators (6-8 numbered lines)", "creator_instructions": "bullet list of how to film/post", "challenge_ideas": ["3 challenge ideas"], "posting_strategy": "bullet list: best times, cadence, cross-posting, engagement tips"}}"""
    try:
        chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=str(uuid.uuid4()), system_message=COPY_SYSTEM) \
            .with_model("anthropic", "claude-sonnet-5-5")
        raw = await chat.send_message(UserMessage(text=prompt))
        m = re.search(r"\{.*\}", raw, re.S)
        data = json.loads(m.group(0))
        assert len(data["videos"]) >= 3
        return data, "ai"
    except Exception as exc:  # honest fallback, labelled as template in the UI
        log.warning("AI copy failed, using template copy: %s", exc)
        t, a = track["title"], track["artist_name"]
        lines = [ln.strip() for ln in lyrics.splitlines() if ln.strip()][:6] or [f"{t}", f"by {a}", "turn the sound up", "wait for it..."]
        tag = re.sub(r"\W", "", t.lower())
        vids = [{"hook": h, "captions": lines[:5], "cta": "Use this sound now", "description": f"{t} by {a} — {params['style']} edit. Every song deserves a chance.",
                 "hashtags": [tag, re.sub(r'\W', '', a.lower()), "newmusic", "youhype", "hypejack", params["style"].replace(" ", ""), "fyp", "musicdiscovery"],
                 "concept": f"{params['style']} creator clip"} for h in ["Wait for the drop", "POV: you found your new song", "This hook lives rent free"]]
        return {"videos": vids, "script": "1. Hook shot (0-2s)\n2. Reaction to the beat\n3. Show the vibe\n4. Lip-sync the hook\n5. Transition on the beat\n6. Call to action",
                "creator_instructions": "- Film vertical 9:16\n- Cut on the beat\n- Keep the hook in the first 2 seconds\n- Use the original sound",
                "challenge_ideas": [f"#{tag}challenge transition", "Before/after outfit switch on the drop", "Duet with your best friend"],
                "posting_strategy": "- Post 18:00–21:00 local time\n- 3 posts over 7 days\n- Reply to comments with video"}, "template"


async def generate_background(prompt: str, out_path: str) -> bool:
    try:
        chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=str(uuid.uuid4()),
                       system_message="You are an image generation assistant.") \
            .with_model("gemini", "gemini-3.1-flash-image-preview").with_params(modalities=["image", "text"])
        _, images = await chat.send_message_multimodal_response(UserMessage(text=prompt))
        if not images:
            return False
        with open(out_path, "wb") as fh:
            fh.write(base64.b64decode(images[0]["data"]))
        return True
    except Exception as exc:
        log.warning("AI image failed: %s", str(exc)[:200])
        return False
