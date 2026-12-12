import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Pause, Play, UserPlus, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPost, errMsg } from "@/lib/api";
import type { FeedItem, MyState, YtPick } from "@/lib/types";
import { PickCard , YtFeedSlide } from "@/components/Immersive";
import { usePlayer } from "@/lib/player";
import { toPlay, useMe } from "@/lib/hooks";
import { Cover, Empty, TrackActions } from "@/components/common";
import { MiniEq } from "@/components/Waveform";
import { getPrefs } from "@/lib/prefs";
import { cn } from "@/lib/utils";

function FollowButton({ artistId }: { artistId: string }) {
  const { isSignedIn, me } = useMe();
  const [following, setFollowing] = useState<boolean | null>(null);
  if (!isSignedIn || me?.user_id === artistId) return null;
  return (
    <button data-testid={`feed-follow-${artistId}`} onClick={async () => {
      try { const r = await apiPost<MyState>(`/artists/${artistId}/follow`); setFollowing(r.following); toast.success(r.following ? "Following" : "Unfollowed"); }
      catch (e) { toast.error(errMsg(e)); }
    }} className="inline-flex items-center gap-1 rounded-full border border-white/30 px-3 py-1 text-xs font-semibold transition-colors hover:bg-white hover:text-black">
      <UserPlus className="size-3.5" /> {following ? "Following" : "Follow"}
    </button>
  );
}

function Slide({ item, active, muted, setMuted }: { item: FeedItem; active: boolean; muted: boolean; setMuted: (m: boolean) => void }) {
  const vid = useRef<HTMLVideoElement | null>(null);
  const p = usePlayer();
  const t = item.track;
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const v = vid.current;
    if (!v) return;
    if (active) {
      v.currentTime = 0; v.muted = muted; setPaused(false);
      v.play().then(() => { if (!v.muted) window.dispatchEvent(new Event("yh-video-play")); })
        .catch(() => { v.muted = true; setMuted(true); v.play().catch(() => setPaused(true)); }); // browser blocked sound: fall back to muted autoplay
    } else v.pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  useEffect(() => { const pause = () => vid.current?.pause(); window.addEventListener("yh-audio-play", pause); return () => window.removeEventListener("yh-audio-play", pause); }, []);
  const playingThis = p.current?.id === t.id && p.playing;
  return (
    <section className="relative h-[calc(100dvh-4rem-4.25rem)] w-full snap-start snap-always overflow-hidden lg:h-[calc(100dvh-4rem)]" data-testid={`feed-item-${item.video?.id ?? t.id}`}>
      {item.kind === "video" && item.video ? (
        <div className="absolute inset-0 flex items-center justify-center bg-black">
          <video ref={vid} src={item.video.video_url} poster={item.video.thumb_url} loop playsInline muted={muted} className="h-full max-w-full object-contain"
            onClick={() => { const v = vid.current; if (!v) return; if (v.paused) { v.play().catch(() => undefined); setPaused(false); if (!v.muted) window.dispatchEvent(new Event("yh-video-play")); } else { v.pause(); setPaused(true); } }} data-testid="feed-video" />
          {paused && <Play className="pointer-events-none absolute size-16 fill-white/80 text-white/80" />}
          <button onClick={() => { const v = vid.current; setMuted(!muted); if (v) { v.muted = !muted; if (muted) { v.play().catch(() => undefined); window.dispatchEvent(new Event("yh-video-play")); } } }} aria-label={muted ? "Unmute" : "Mute"} data-testid="feed-mute-toggle"
            className={cn("absolute left-4 top-16 flex h-10 items-center gap-2 rounded-full bg-black/60 px-3 text-sm font-semibold backdrop-blur transition-colors", muted && "animate-pulse bg-pink-500/80")}>
            {muted ? <><VolumeX className="size-5" /> Tap for sound</> : <Volume2 className="size-5" />}</button>
        </div>
      ) : (
        <div className="absolute inset-0">
          <Cover src={t.cover_url} alt={t.title} className="size-full scale-110 blur-2xl brightness-50" />
          <div className="absolute inset-0 grid place-items-center p-8">
            <motion.div animate={{ scale: playingThis ? 1.03 : 1 }} transition={{ duration: 0.6 }} className="relative w-full max-w-sm">
              <Cover src={t.cover_url} alt={t.title} className="aspect-square w-full rounded-3xl shadow-2xl" />
              <button data-testid={`feed-play-${t.id}`} aria-label={playingThis ? "Pause" : "Play highlight"}
                onClick={() => { if (p.current?.id === t.id) p.toggle(); else p.play(toPlay(t), undefined, 0); }}
                className="absolute inset-0 m-auto grid size-20 place-items-center rounded-full bg-white/90 text-black shadow-xl transition-transform hover:scale-105">
                {playingThis ? <Pause className="size-8 fill-current" /> : <Play className="ml-1 size-8 fill-current" />}
              </button>
            </motion.div>
          </div>
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/90 to-transparent" />
      <div className="absolute bottom-6 left-4 right-20 space-y-2 md:left-8">
        <div className="flex items-center gap-2">
          <Link to={`/artist/${t.owner_id}`} className="font-heading text-lg font-bold hover:underline" data-testid={`feed-artist-link-${t.id}`}>{t.artist_name}</Link>
          <FollowButton artistId={t.owner_id} />
        </div>
        <Link to={`/track/${t.id}`} className="flex items-center gap-2 text-sm text-slate-200 hover:underline" data-testid={`feed-track-link-${t.id}`}><MiniEq active={playingThis || (item.kind === "video" && active && !muted)} /> {t.title} · {t.genre}</Link>
        {item.video && <p className="line-clamp-2 text-sm text-slate-300">{item.video.description} <span className="text-cyan-300">{item.video.hashtags.slice(0, 4).map((h) => `#${h}`).join(" ")}</span></p>}
        {t.is_demo && <p className="font-mono text-[10px] text-slate-500">Demo artist · original synthesized demo track</p>}
      </div>
      <div className="absolute bottom-8 right-3 md:right-8"><TrackActions track={t} vertical size="lg" /></div>
    </section>
  );
}

export default function Discover() {
  const [genre, setGenre] = useState("");
  const [mode, setMode] = useState<"foryou" | "feed" | "youtube">("foryou");
  const picks = useQuery({ queryKey: ["yt-picks", genre], queryFn: () => apiGet<YtPick[]>(`/yt-picks?genre=${encodeURIComponent(genre)}`), enabled: mode !== "feed" });
  const [ytActive, setYtActive] = useState(0);
  const ytBox = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = ytBox.current;
    if (!el || mode !== "foryou") return;
    const obs = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) setYtActive(Number((e.target as HTMLElement).dataset.yidx)); }), { root: el, threshold: 0.6 });
    el.querySelectorAll("[data-yidx]").forEach((n) => obs.observe(n));
    return () => obs.disconnect();
  }, [picks.data, mode]);
  useEffect(() => { setYtActive(0); ytBox.current?.scrollTo({ top: 0 }); }, [genre]);
  const genres = useQuery({ queryKey: ["genres"], queryFn: () => apiGet<string[]>("/genres") });
  const feed = useQuery({ queryKey: ["feed", genre], queryFn: () => apiGet<FeedItem[]>(`/feed?genre=${encodeURIComponent(genre)}`), enabled: mode === "feed" });
  const [active, setActive] = useState(0);
  const [muted, setMuted] = useState(() => !getPrefs().feedSound);
  useEffect(() => { setActive(0); box.current?.scrollTo({ top: 0 }); }, [genre]);
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const obs = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.idx)); }), { root: el, threshold: 0.6 });
    el.querySelectorAll("[data-idx]").forEach((n) => obs.observe(n));
    return () => obs.disconnect();
  }, [feed.data]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = ytBox.current && !ytBox.current.hidden ? ytBox.current : box.current;
      if (!target || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
      e.preventDefault();
      target.scrollBy({ top: (e.key === "ArrowDown" ? 1 : -1) * target.clientHeight, behavior: "smooth" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  if (mode === "feed" && feed.isError) return <div className="p-6"><Empty title="Feed unavailable" body="We couldn't load the feed. Check your connection and refresh." /></div>;
  return (
    <div className="relative">
    <div className="no-scrollbar absolute inset-x-0 top-0 z-20 flex gap-2 overflow-x-auto bg-gradient-to-b from-black/70 to-transparent px-4 py-3" data-testid="discover-genre-bar">
      {(["foryou", "youtube", "feed"] as const).map((m) => (
        <motion.button key={m} whileTap={{ scale: 0.9 }} onClick={() => { if (m !== "feed") box.current?.querySelectorAll("video").forEach((v) => v.pause()); setMode(m); }} data-testid={`discover-mode-${m}`}
          className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-sm font-bold transition-colors", mode === m ? (m === "feed" ? "bg-cyan-400 text-black" : "bg-red-600 text-white") : "bg-white/10 text-slate-300")}>
          {m === "feed" ? "hypeJACK feed" : m === "foryou" ? "For you" : "Grid"}
        </motion.button>
      ))}
      <span className="w-px shrink-0 bg-white/20" />
      {["", ...(genres.data ?? [])].map((g) => (
        <motion.button key={g || "all"} whileTap={{ scale: 0.9 }} onClick={() => setGenre(g)} data-testid={`discover-genre-${g || "all"}`}
          className={cn("shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold backdrop-blur transition-colors", genre === g ? "border-pink-400 bg-pink-500 text-white" : "border-white/20 bg-black/40 text-slate-200 hover:bg-white/10")}>
          {g || "All genres"}
        </motion.button>
      ))}
    </div>
    {mode === "youtube" && (
      <div className="px-4 pb-10 pt-20 md:px-8" data-testid="discover-youtube-picks">
        <p className="mb-4 text-sm text-slate-400">Lesser-known real songs: official YouTube video + official 30s preview. Tap Watch to open the YouTube player.</p>
        {picks.data?.length === 0 && <Empty title="No picks for this genre" body="Try another genre." />}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-6">{(picks.data ?? []).map((p) => <PickCard key={p.id} p={p} queue={picks.data ?? []} />)}</div>
      </div>
    )}
    <div ref={ytBox} data-testid="discover-foryou-feed" hidden={mode !== "foryou"} className="no-scrollbar h-[calc(100dvh-4rem-4.25rem)] snap-y snap-mandatory overflow-y-scroll overscroll-contain lg:h-[calc(100dvh-4rem)]">
      {picks.isLoading && <div className="grid h-full place-items-center text-slate-400">Loading…</div>}
      {mode === "foryou" && (picks.data ?? []).map((p, i) => (
        <div key={p.id} data-yidx={i}><YtFeedSlide p={p} active={i === ytActive} /></div>
      ))}
    </div>
    <div ref={box} data-testid="discover-feed" hidden={mode !== "feed"} className="no-scrollbar h-[calc(100dvh-4rem-4.25rem)] snap-y snap-mandatory overflow-y-scroll overscroll-contain lg:h-[calc(100dvh-4rem)]">
      {feed.isLoading && <div className="grid h-full place-items-center text-slate-400">Loading feed…</div>}
      {(feed.data ?? []).length === 0 && !feed.isLoading && <div className="p-6 pt-20"><Empty title={genre ? `No ${genre} tracks yet` : "Nothing in the feed yet"} body="Publish a hypeJACK video from the Studio to appear here." /></div>}
      {(feed.data ?? []).map((it, i) => (
        <div key={`${it.kind}-${it.video?.id ?? it.track.id}`} data-idx={i}>
          <Slide item={it} active={i === active} muted={muted} setMuted={setMuted} />
        </div>
      ))}
    </div>
    </div>
  );
}
