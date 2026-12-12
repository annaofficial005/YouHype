# YouHype (team NextHit) — living spec
Slogan: "Every song deserves a chance to become a hit." Core tech: hypeJACK Studio. Dark premium UI, English.

## Stack
FastAPI (backend/server.py → routers/tracks.py, studio.py, community.py; models/schemas.py) + Mongo; React/Vite (frontend/src/pages/*).
Files stored on local disk backend/storage/{audio,covers,videos,images,packages,clips}, served at /api/files/{kind}/{name} (Range supported).
FFmpeg = imageio-ffmpeg static binary (pip). Audio analysis = numpy DSP (lib/audio.py). Video render = Pillow frames piped to FFmpeg (lib/render.py), 540x960 24fps H.264 + AAC.
AI copy = Claude (claude-sonnet-5-5) via EMERGENT_LLM_KEY (lib/ai.py); falls back to labelled "template" copy if AI fails. AI scene images = Gemini Nano Banana (visual_source="ai").

## Auth & roles
Clerk (email+password, Google). First /api/me creates users doc (role listener, onboarded false) → frontend redirects to /settings?welcome=1 to pick role.
artist/partner: upload tracks, generate videos, launch campaigns, enter ON AIR. artist: festival registration. creator: apply to campaigns. partner: radio shortlist.
Public (no auth): tracks, feed, revive list, radio list, festival, contest page + QR + contest voting (device-limited).

## Key flows
Upload MP3/WAV + cover + lyrics + rights checkbox → analysis (bpm, key, energy, danceability, sections, 3 highlights, waveform, HypeScore 0-100 with breakdown)
→ /studio/:id generate (15/30/60s, 9 styles, platform, audience, objective, visuals cover|ai|uploaded) → 3 videos render in background (poll) → edit text/re-render, regenerate copy, download MP4, ZIP package (mp4+mp3 segment+captions+instructions), publish to Discover feed → campaign → creator apply/accept/deliver.
REVIVE: 20 real songs, iTunes 30s previews, filters decade/country/genre, votes, nostalgia playlists, ranking. Catalog owners upload older songs via Studio (is_catalog + release_year).
Festival: event nibiru-live (proposed concept), contests contest-night-1 (voting open), contest-night-2, contest-final (registration). /vote/:contestId public; 1 vote per device_id & per account, max 5 per IP; rankings refetch 4–5s.
ON AIR: weekly entries (ISO week), 3 votes/user/week, partner shortlist; radio partners are labelled "proposed".
HypePoints: ledger, once per (action,ref), 150/day cap; rewards redeem deducts points, returns code.
Dashboard: totals from tracks.stats, 14-day series from events collection.

## Seed (python backend/seed.py, idempotent)
6 demo artists (user_id demo_luna, demo_kairo, demo_neon, demo_mira, demo_sole, demo_adrian) with ORIGINAL synthesized demo tracks (demo-track-1..6), each with one published rendered video. All stats start at 0 (no fake engagement).
Demo campaigns demo-camp-1..3, 8 demo creator profiles (labelled demo), 6 rewards, radio entries for current week. NIBIRU images are AI concept visuals, labelled.
