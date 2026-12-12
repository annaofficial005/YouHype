import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ExternalLink, Play, Youtube } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePlayer } from "@/lib/player";
import type { YtPick } from "@/lib/types";
import { Cover } from "@/components/common";

// Official YouTube IFrame embed (privacy-enhanced). Audio is never downloaded from YouTube.
export function YouTubeButton({ id, title, className }: { id: string; title: string; className?: string }) {
  const [open, setOpen] = useState(false);
  if (!id) return null;
  return (
    <>
      <button onClick={() => { setOpen(true); window.dispatchEvent(new Event("yh-video-play")); }} data-testid={`youtube-open-${id}`}
        className={className ?? "inline-flex items-center gap-1 rounded-full bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-transform hover:scale-105"}>
        <Youtube className="size-3.5" /> Watch
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl" data-testid="youtube-dialog">
          <DialogHeader><DialogTitle className="truncate">{title}</DialogTitle></DialogHeader>
          {open && <iframe className="aspect-video w-full rounded-xl" src={`https://www.youtube.com/embed/${id}?autoplay=1&rel=0&playsinline=1`} title={title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen data-testid="youtube-iframe" />}
          <p className="flex items-center justify-between text-[11px] text-slate-500">Played through the official YouTube player.
            <a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noreferrer" className="font-semibold text-red-400 hover:text-red-300" data-testid="youtube-open-external">Open on YouTube ↗</a></p>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function PickCard({ p, queue }: { p: YtPick; queue: YtPick[] }) {
  const player = usePlayer();
  const item = (x: YtPick) => ({ id: x.id, title: x.title, artist: x.artist, cover: x.artwork_url, src: x.preview_url, kind: "revive" as const, link: "/discover" });
  const active = player.current?.id === p.id && player.playing;
  return (
    <motion.div whileHover={{ y: -4, rotateX: 4 }} className="rounded-2xl border border-white/5 bg-[#12141D] p-3" style={{ transformPerspective: 800 }} data-testid={`yt-pick-${p.id}`}>
      <div className="relative aspect-square overflow-hidden rounded-xl">
        <Cover src={p.artwork_url || (p.youtube_id ? `https://i.ytimg.com/vi/${p.youtube_id}/hqdefault.jpg` : "")} alt={p.title} className="size-full" />
        {p.preview_url && <button onClick={() => (player.current?.id === p.id ? player.toggle() : player.play(item(p), queue.filter((x) => x.preview_url).map(item)))}
          aria-label="Play preview" data-testid={`yt-pick-play-${p.id}`} className="absolute bottom-2 left-2 grid size-10 place-items-center rounded-full bg-white text-black">
          <Play className={active ? "size-4" : "ml-0.5 size-4 fill-current"} /></button>}
      </div>
      <p className="mt-2 truncate font-semibold">{p.title}</p>
      <p className="truncate text-xs text-slate-400">{p.artist} · {p.genre}</p>
      <div className="mt-2"><YouTubeButton id={p.youtube_id} title={`${p.artist} — ${p.title}`} /></div>
    </motion.div>
  );
}

const PLANETS = [
  { to: "/discover", label: "Discover", c1: "#EC4899", c2: "#7C2D5A", size: 64, r: 120, d: 0 },
  { to: "/studio", label: "hypeJACK", c1: "#22D3EE", c2: "#0E4A5A", size: 74, r: 170, d: 60 },
  { to: "/revive", label: "REVIVE", c1: "#FB923C", c2: "#7A3A12", size: 58, r: 120, d: 180 },
  { to: "/live", label: "NIBIRU Live", c1: "#F97316", c2: "#5A1F0A", size: 82, r: 210, d: 250 },
  { to: "/on-air", label: "ON AIR", c1: "#38BDF8", c2: "#10365A", size: 54, r: 170, d: 140 },
  { to: "/rewards", label: "Rewards", c1: "#FBBF24", c2: "#6A4A06", size: 50, r: 210, d: 20 },
  { to: "/creators", label: "Creators", c1: "#A3E635", c2: "#365A0E", size: 56, r: 170, d: 300 },
];

// Orbiting planet navigation: tap a planet to dive into that world.
export function PlanetOrbit() {
  const nav = useNavigate();
  const [dive, setDive] = useState<(typeof PLANETS)[number] | null>(null);
  return (
    <section className="relative mt-12 h-[480px] overflow-hidden rounded-3xl border border-white/5 bg-[radial-gradient(circle_at_50%_50%,#1A1030_0%,#0B0C10_70%)]" data-testid="planet-orbit">
      <div className="absolute inset-0 opacity-60 [background-image:radial-gradient(1px_1px_at_20%_30%,#fff,transparent),radial-gradient(1px_1px_at_70%_80%,#fff,transparent),radial-gradient(1px_1px_at_40%_70%,#fff,transparent),radial-gradient(1px_1px_at_85%_25%,#fff,transparent)]" />
      <p className="absolute left-5 top-5 text-xs font-semibold uppercase tracking-[0.18em] text-pink-300">The YouHype universe · tap a planet</p>
      <div className="absolute left-1/2 top-1/2 grid size-24 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#fff,#EC4899_45%,#3B0A2A)] shadow-[0_0_80px_#EC4899aa]">
        <span className="font-heading text-sm font-extrabold">YouHype</span>
      </div>
      {[120, 170, 210].map((r) => <div key={r} className="absolute left-1/2 top-1/2 rounded-full border border-white/10" style={{ width: r * 2, height: r * 2, marginLeft: -r, marginTop: -r }} />)}
      {PLANETS.map((p, i) => (
        <div key={p.to} className="absolute left-1/2 top-1/2" style={{ animation: `spin-slow ${28 + i * 6}s linear infinite`, animationDelay: `-${p.d / 10}s`, width: 0, height: 0 }}>
          <div style={{ transform: `rotate(${p.d}deg) translateX(${p.r}px)` }}>
            <div style={{ animation: `spin-slow ${28 + i * 6}s linear infinite reverse`, animationDelay: `-${p.d / 10}s` }}>
              <motion.button whileHover={{ scale: 1.25 }} whileTap={{ scale: 0.9 }} onClick={() => { setDive(p); setTimeout(() => nav(p.to), 650); }} data-testid={`planet-${p.to.slice(1)}`}
                className="relative -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ width: p.size, height: p.size, background: `radial-gradient(circle at 30% 30%, #ffffffcc, ${p.c1} 40%, ${p.c2})`, boxShadow: `0 0 30px ${p.c1}88` }}>
                <span className="absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap text-[11px] font-semibold text-white/90">{p.label}</span>
              </motion.button>
            </div>
          </div>
        </div>
      ))}
      <AnimatePresence>
        {dive && <motion.div initial={{ scale: 0, opacity: 0.9 }} animate={{ scale: 30, opacity: 1 }} transition={{ duration: 0.65, ease: "easeIn" }}
          className="pointer-events-none fixed left-1/2 top-1/2 z-50 size-24 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: `radial-gradient(circle, ${dive.c1}, ${dive.c2})` }} />}
      </AnimatePresence>
    </section>
  );
}

const fmtViews = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : `${n}`);

/** TikTok-style vertical feed of real songs by lesser-known artists, played only through the official YouTube player. */
export function YtFeedSlide({ p, active }: { p: YtPick; active: boolean }) {
  return (
    <section className="relative flex h-[calc(100dvh-4rem-4.25rem)] snap-start items-center justify-center overflow-hidden bg-black lg:h-[calc(100dvh-4rem)]" data-testid={`yt-feed-slide-${p.id}`}>
      <img src={`https://i.ytimg.com/vi/${p.youtube_id}/hqdefault.jpg`} alt="" loading="lazy" className="absolute inset-0 size-full scale-125 object-cover opacity-40 blur-2xl" />
      <div className="relative aspect-[9/16] h-[86%] max-w-full overflow-hidden rounded-3xl border border-white/10 bg-black shadow-2xl shadow-pink-500/10">
        {active ? (
          <iframe className="absolute left-1/2 top-0 h-full w-[316%] -translate-x-1/2" src={`https://www.youtube.com/embed/${p.youtube_id}?autoplay=1&playsinline=1&rel=0&modestbranding=1&loop=1&playlist=${p.youtube_id}`}
            title={`${p.artist} — ${p.title}`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen data-testid="yt-feed-iframe" />
        ) : (
          <img src={`https://i.ytimg.com/vi/${p.youtube_id}/hqdefault.jpg`} alt={p.title} loading="lazy" className="size-full object-cover" />
        )}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-5 pb-8">
        <span className="rounded-full bg-red-600 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider">{p.genre} · {fmtViews(p.views)} views</span>
        <h3 className="mt-2 font-heading text-2xl font-bold" data-testid="yt-feed-title">{p.title}</h3>
        <p className="text-slate-300" data-testid="yt-feed-artist">{p.artist}</p>
        <a href={`https://www.youtube.com/watch?v=${p.youtube_id}`} target="_blank" rel="noreferrer" className="pointer-events-auto mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold backdrop-blur hover:bg-white/20" data-testid={`yt-feed-open-${p.id}`}>
          <Youtube className="size-4 text-red-500" /> Open on YouTube <ExternalLink className="size-3" /></a>
      </div>
    </section>
  );
}

/** Rotating, twinkling globe (user-supplied artwork) behind the whole interface. */
export function GlobeBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-0 overflow-hidden" data-testid="globe-backdrop">
      <img src={GLOBE_URL} alt="" decoding="async" className="animate-globe-spin absolute left-1/2 top-1/2 h-[120vmin] w-[120vmin] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-[0.22] mix-blend-screen" />
      <div className="animate-twinkle absolute left-1/2 top-1/2 h-[120vmin] w-[120vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.9)_1px,transparent_1.5px)] bg-[length:46px_46px] opacity-30 mix-blend-screen [mask-image:radial-gradient(circle,black_55%,transparent_70%)]" />
      <div className="animate-twinkle-2 absolute left-1/2 top-1/2 h-[120vmin] w-[120vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,170,255,0.9)_1px,transparent_1.6px)] bg-[length:73px_73px] bg-[position:20px_31px] opacity-30 mix-blend-screen [mask-image:radial-gradient(circle,black_55%,transparent_70%)]" />
    </div>
  );
}
const GLOBE_URL = "https://customer-assets-m6fa6gv7.emergentagent.net/job_hypejack--5bx8wvko/artifacts/82af10270bbd17c3_planet-logos-black.png";
