import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@clerk/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "motion/react";
import { Bookmark, ExternalLink, Flame, Heart, Music2, Share2, UserCheck, UserPlus, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { apiPost } from "@/lib/api";
import { usePlayer } from "@/lib/player";
import type { IndieReact, IndieTrack } from "@/lib/types";
import { cn } from "@/lib/utils";

type Kind = "like" | "vote" | "save" | "follow";
const fmt = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : `${n}`);

/** Like / weekly vote on an independent song — signed-in members only. Updates every cached list in place. */
export function useIndieReact() {
  const qc = useQueryClient();
  const nav = useNavigate();
  const { isSignedIn } = useAuth();
  const m = useMutation({
    mutationFn: ({ id, kind }: { id: string; kind: Kind }) => apiPost<IndieReact>(`/indie/${id}/${kind}`),
    onSuccess: (r, v) => {
      qc.setQueriesData<IndieTrack[]>({ queryKey: ["indie"] }, (old) => old?.map((t) => (t.id === r.track.id ? r.track : t)));
      qc.invalidateQueries({ queryKey: ["indie", "radio"] });
      qc.invalidateQueries({ queryKey: ["library"] });
      if (v.kind === "save") toast.success(r.track.saved ? "Saved to your library" : "Removed from saved");
      if (v.kind === "follow") toast.success(r.track.following ? `Following ${r.track.artist}` : `Unfollowed ${r.track.artist}`);
      if (r.points > 0) { toast.success(`+${r.points} HypePoints`); qc.invalidateQueries({ queryKey: ["me"] }); }
      else if (v.kind === "vote") toast.success("Vote counted");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Something went wrong"),
  });
  return {
    pending: m.isPending,
    act: (id: string, kind: Kind) => {
      if (!isSignedIn) { toast("Sign in to like and vote"); nav("/sign-in"); return; }
      if (!m.isPending) m.mutate({ id, kind });
    },
  };
}

function Rail({ t }: { t: IndieTrack }) {
  const { act } = useIndieReact();
  const [burst, setBurst] = useState(0);
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: `${t.artist} — ${t.title}`, url: t.permalink });
      else { await navigator.clipboard.writeText(t.permalink); toast.success("Link copied"); }
    } catch { /* share sheet closed */ }
  };
  const btn = "grid size-12 place-items-center rounded-full bg-black/45 backdrop-blur transition-transform active:scale-90";
  return (
    <div className="absolute bottom-28 right-3 z-10 flex flex-col items-center gap-4 md:right-6" data-testid={`indie-rail-${t.id}`}>
      <div className="relative flex flex-col items-center">
        <motion.button whileTap={{ scale: 0.8 }} onClick={() => { if (!t.liked) setBurst((b) => b + 1); act(t.id, "like"); }} aria-label="Like"
          className={btn} data-testid={`indie-like-${t.id}`}>
          <Heart className={cn("size-6 transition-colors", t.liked ? "fill-pink-500 text-pink-500" : "text-white")} />
        </motion.button>
        <AnimatePresence>{burst > 0 && <motion.span key={burst} initial={{ scale: 0.4, opacity: 1, y: 0 }} animate={{ scale: 2.2, opacity: 0, y: -30 }} exit={{ opacity: 0 }}
          transition={{ duration: 0.6 }} className="pointer-events-none absolute top-0"><Heart className="size-6 fill-pink-500 text-pink-500" /></motion.span>}</AnimatePresence>
        <span className="mt-1 text-xs font-bold" data-testid={`indie-likes-${t.id}`}>{fmt(t.likes)}</span>
      </div>
      <div className="flex flex-col items-center">
        <motion.button whileTap={{ scale: 0.8 }} onClick={() => act(t.id, "vote")} disabled={t.voted} aria-label="Vote"
          className={cn(btn, t.voted && "bg-orange-500/80")} data-testid={`indie-vote-${t.id}`}>
          <Flame className={cn("size-6", t.voted ? "fill-white text-white" : "text-orange-300")} />
        </motion.button>
        <span className="mt-1 text-xs font-bold" data-testid={`indie-votes-${t.id}`}>{t.voted ? "Voted" : fmt(t.votes)}</span>
      </div>
      <motion.button whileTap={{ scale: 0.8 }} onClick={() => act(t.id, "follow")} aria-label={t.following ? "Unfollow artist" : "Follow artist"}
        className={cn(btn, t.following && "bg-sky-500/80")} data-testid={`indie-follow-${t.id}`}>
        {t.following ? <UserCheck className="size-5" /> : <UserPlus className="size-5" />}
      </motion.button>
      <motion.button whileTap={{ scale: 0.8 }} onClick={() => act(t.id, "save")} aria-label={t.saved ? "Remove from saved" : "Save"}
        className={btn} data-testid={`indie-save-${t.id}`}>
        <Bookmark className={cn("size-5", t.saved && "fill-yellow-300 text-yellow-300")} />
      </motion.button>
      <button onClick={share} aria-label="Share" className={btn} data-testid={`indie-share-${t.id}`}><Share2 className="size-5" /></button>
      <a href={t.permalink} target="_blank" rel="noreferrer" aria-label="Open on Audius" className={btn} data-testid={`indie-open-${t.id}`}><ExternalLink className="size-5" /></a>
    </div>
  );
}

export function IndieSlide({ t, active, muted, setMuted, queue }: { t: IndieTrack; active: boolean; muted: boolean; setMuted: (m: boolean) => void; queue: IndieTrack[] }) {
  const vid = useRef<HTMLVideoElement | null>(null);
  const player = usePlayer();
  useEffect(() => {
    const v = vid.current;
    if (!v) return;
    if (active) { v.currentTime = 0; v.play().then(() => { if (!v.muted) window.dispatchEvent(new Event("yh-video-play")); }).catch(() => { v.muted = true; setMuted(true); v.play().catch(() => undefined); }); }
    else v.pause();
  }, [active, setMuted]);
  useEffect(() => { const pause = () => vid.current?.pause(); window.addEventListener("yh-audio-play", pause); return () => window.removeEventListener("yh-audio-play", pause); }, []);
  const item = (x: IndieTrack) => ({ id: x.id, title: x.title, artist: x.artist, cover: x.artwork_url, src: x.stream_url, kind: "indie" as const, link: "/discover" });
  return (
    <section className="relative flex h-[calc(100dvh-4rem-4.25rem)] snap-start items-center justify-center overflow-hidden bg-black lg:h-[calc(100dvh-4rem)]" data-testid={`indie-slide-${t.id}`}>
      {t.artwork_url && <img src={t.artwork_url} alt="" loading="lazy" className="absolute inset-0 size-full scale-125 object-cover opacity-30 blur-2xl" />}
      <div className="relative aspect-[9/16] h-full max-w-full overflow-hidden bg-black md:h-[94%] md:rounded-3xl md:border md:border-white/10">
        {t.video_url ? (
          <video ref={vid} src={active ? t.video_url : undefined} poster={t.thumb_url || t.artwork_url} loop playsInline muted={muted} preload="none"
            className="size-full object-cover" onClick={() => { const v = vid.current; if (v) { if (v.paused) v.play().catch(() => undefined); else v.pause(); } }} data-testid="indie-video" />
        ) : (
          <img src={t.artwork_url} alt={t.title} className="size-full object-cover" />
        )}
        <button onClick={() => { const v = vid.current; setMuted(!muted); if (v) { v.muted = !muted; if (muted) { v.play().catch(() => undefined); window.dispatchEvent(new Event("yh-video-play")); } } }}
          aria-label={muted ? "Unmute" : "Mute"} className="absolute left-3 top-16 z-10 grid size-10 place-items-center rounded-full bg-black/50 backdrop-blur" data-testid={`indie-mute-${t.id}`}>
          {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
        </button>
        <Rail t={t} />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-4 pb-6 pr-20">
          <span className="rounded-full bg-pink-500 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider">{t.genre} · {fmt(t.followers)} followers</span>
          <h3 className="mt-2 font-heading text-xl font-bold" data-testid="indie-title">{t.title}</h3>
          <p className="text-sm text-slate-300" data-testid="indie-artist">{t.artist} · independent artist</p>
          <button onClick={() => player.play(item(t), queue.map(item))} className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-black transition-transform active:scale-95" data-testid={`indie-full-song-${t.id}`}>
            <Music2 className="size-3.5" /> Play full song</button>
          {t.footage_credits.length > 0 && <p className="mt-2 line-clamp-1 text-[10px] text-slate-400" title={t.footage_credits.map((c) => `${c.title} — ${c.author} (${c.license})`).join("; ")} data-testid={`indie-credits-${t.id}`}>
            Music via Audius © {t.artist}. Footage: Wikimedia Commons ({[...new Set(t.footage_credits.map((c) => c.license))].join(", ")})</p>}
        </div>
      </div>
    </section>
  );
}
