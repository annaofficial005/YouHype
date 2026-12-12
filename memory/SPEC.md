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

## Iteration 2 (user feedback, Romanian)
- Topbar: Back (data-testid topbar-back-button) + Home (topbar-home-button) on every page except "/"; nav icons animate on hover/tap/active; page fade transitions.
- Audio: player.play() now calls audio.play() synchronously inside the click (iOS/Chrome gesture rules), seeks after metadata; errors toast. Discover videos start with sound if pref allows, fall back to muted + pulsing "Tap for sound".
- Settings (/settings) works signed-out: device preferences (feed sound, reduce motion, volume) in localStorage `yh-prefs`; profile section only when signed in.
- Discover: genre chip bar (/api/feed?genre=). Seed now has 22 demo tracks covering all 12 genres (Pop, Hip-Hop, Dance, Indie, Latin, R&B, Electronic, Rock, Manele-Pop, Folk, Jazz, Other), each with a published rendered video.
- Studio: "Signal analysis · choose your segment" (energy-per-second chart + waveform + slider + highlight shortcuts + preview); VideoParams.custom_start → 3 variants of that segment.
- "Post" button on finished videos opens a ready-to-post dialog: Web Share of the MP4 file to the TikTok app (phones), Download MP4, Copy caption & hashtags, open the real TikTok upload page (tiktok.com/tiktokstudio/upload) in a new window. No auto-posting (TikTok direct-post API not connected).
- Code review fixes: atomic reward stock decrement with refund; duplicate-key safe reactions & points.

## Iteration 3
- UGC: 10s "best moment" duration (default) + 15/30/60; AI visual mode = 2 long AI scenes per batch (no cover), longer beat-synced sequences when ≤2 scenes.
- YouTube (official embed only, never downloaded): collection yt_picks (36 lesser-known real songs, 3 per genre) at GET /api/yt-picks?genre=; Discover "YouTube picks" mode; REVIVE has 30 songs (10 bigger hits added) with youtube_id + Watch button. Previews: iTunes or Deezer via GET /api/preview/deezer/{id} (302 to fresh official preview). Scripts: seed_extra.py, backfill_previews.py.
- Rewards: Selly & NIBIRU are confirmed sponsors (user confirmed in writing) — sponsor field on rewards, banner on /rewards.
- Home: orbiting planet navigation (PlanetOrbit) with dive-in transition. Waveforms tilted 3D. ON AIR call-in = in-app vote earning HypePoints. Sign-in screens: YouHype logo + "Back to home" links.

## Iteration 4
- Discover default "For you" = TikTok-style vertical feed of 24 real songs by lesser-known artists (2 per genre, `featured`, least-viewed on YouTube; view counts via yt_views.py), played only via official YouTube embed (active slide only). Tabs: For you / Grid / hypeJACK feed. GET /api/yt-picks?genre=&all=false.
- Clips from TikTok/YouTube are NOT downloaded or re-assembled (copyright/ToS); UGC renders stay on artist-owned audio.
- GlobeBackdrop: user-uploaded globe artwork (public asset) rotating + twinkle layers behind Layout and sign-in screens.
- Perf: lazy-loaded routes with Suspense; extra Mongo indexes; auto_seed on empty DB at startup.

## Iteration 5
- Music source for For you + ON AIR: Audius independent artists (<10k followers, artist-tagged genre, no re-uploads/AI). Collection indie_tracks (featured=For you, radio=ON AIR chart). Manele-Pop intentionally empty (no genuine independent manele on Audius) with explanatory empty state. Scripts: audius_seed.py, render_foryou.py.
- For you slides = rendered UGC MP4: best 10s of the song + 6 beat-synced stock clips (local library stock_clips, Wikimedia Commons CC0/PD/CC BY/BY-SA, build_stock_library.py, picked by mood via lib/stock.py; ClipReel in lib/render.py). Credits shown on slide.
- Endpoints: GET /api/indie?slot=foryou|radio&genre=; POST /api/indie/{id}/like|save|follow (toggle) and /vote (1 per song per week, 409 repeat) — signed-in only; /api/me/library adds liked_indie, saved_indie, following_indie.
- Library: pill tabs Liked/Saved/Playlists/Following with counts. Player next/prev: prev restarts if >3s; single-song queue falls back to the underground radio list.
- Rewards sponsors: Dorna, Coca-Cola, LIDL, URSUS, eMAG, BUMBU (confirmed by user); Selly/NIBIRU rewards retired (active=false). Home planets removed. UI label "HypeJACK Studio".
