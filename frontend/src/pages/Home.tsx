import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useScroll, useTransform } from "motion/react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Disc3, Flame, Radio, Sparkles, Ticket } from "lucide-react";
import { apiGet } from "@/lib/api";
import type { ReviveSong, Track } from "@/lib/types";
import { NIBIRU, STUDIO_IMG, COVERS } from "@/lib/assets";
import { Cover, NibiruBadge, Overline, TrackCard } from "@/components/common";
import { useMe } from "@/lib/hooks";
import { PlanetOrbit } from "@/components/Immersive";
import { usePlayer } from "@/lib/player";

const SLIDES = [
  { img: NIBIRU.hero, over: "Live & Festivals", title: "Your stage at NIBIRU.", sub: "A proposed emerging-artist stage where the crowd votes live by QR.", to: "/live", cta: "Explore the live concept", color: "text-orange-300", icon: Ticket, nibiru: true },
  { img: STUDIO_IMG, over: "hypeJACK Studio", title: "Find your hook. Render the video.", sub: "Real audio analysis, three ranked highlights and downloadable 9:16 UGC videos.", to: "/studio", cta: "Analyze your track", color: "text-cyan-300", icon: Sparkles },
  { img: NIBIRU.crowd, over: "REVIVE", title: "Bring back the hits we forgot.", sub: "Vote for the 2000s anthems that deserve a second life.", to: "/revive", cta: "Open REVIVE", color: "text-amber-300", icon: Disc3, nibiru: true },
  { img: COVERS.rnb, over: "ON AIR", title: "This week's radio chart is yours.", sub: "Vote three times a week. Partners shortlist tracks for potential airplay.", to: "/on-air", cta: "Vote now", color: "text-sky-300", icon: Radio },
];

function Hero() {
  const [i, setI] = useState(0);
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 500], [0, 120]);
  useEffect(() => { const t = setInterval(() => setI((x) => (x + 1) % SLIDES.length), 6500); return () => clearInterval(t); }, []);
  const s = SLIDES[i];
  const Icon = s.icon;
  return (
    <section className="relative -mx-4 -mt-6 h-[68vh] min-h-[460px] overflow-hidden md:-mx-8 md:-mt-10 md:h-[72vh]" data-testid="home-hero-carousel">
      <AnimatePresence mode="sync">
        <motion.div key={s.img} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.1 }} style={{ y }}>
          <img src={s.img} alt={s.title} className="animate-kenburns size-full object-cover" />
        </motion.div>
      </AnimatePresence>
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,12,16,0.25)_0%,rgba(11,12,16,0.55)_55%,#0B0C10_100%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_80%,rgba(236,72,153,0.25),transparent_55%)]" />
      <div className="relative flex h-full flex-col justify-end gap-4 px-4 pb-10 md:px-12 md:pb-14">
        <AnimatePresence mode="wait">
          <motion.div key={i} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.5 }} className="max-w-2xl space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] ${s.color}`}><Icon className="size-4" /> {s.over}</span>
              {s.nibiru && <NibiruBadge />}
            </div>
            <h1 className="font-heading text-4xl font-extrabold leading-[1.05] tracking-tight md:text-6xl">{s.title}</h1>
            <p className="max-w-lg text-base text-slate-300 md:text-lg">{s.sub}</p>
            <Link to={s.to} data-testid={`hero-cta-${i}`} className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 font-semibold text-black transition-transform hover:scale-[1.03]">
              {s.cta} <ArrowRight className="size-4" />
            </Link>
          </motion.div>
        </AnimatePresence>
        <div className="flex gap-2">
          {SLIDES.map((_, k) => (
            <button key={k} aria-label={`Show banner ${k + 1}`} data-testid={`hero-dot-${k}`} onClick={() => setI(k)} className={`h-1.5 rounded-full transition-[width,background-color] ${k === i ? "w-10 bg-white" : "w-4 bg-white/30"}`} />
          ))}
        </div>
      </div>
    </section>
  );
}

function Row({ title, over, color, tracks, testid, link }: { title: string; over: string; color: string; tracks?: Track[]; testid: string; link?: string }) {
  return (
    <section className="mt-12" data-testid={testid}>
      <div className="mb-4 flex items-end justify-between">
        <div><Overline color={color}>{over}</Overline><h2 className="mt-1 font-heading text-2xl font-bold tracking-tight">{title}</h2></div>
        {link && <Link to={link} className="text-sm text-slate-400 transition-colors hover:text-white" data-testid={`${testid}-see-all`}>See all</Link>}
      </div>
      <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-3 md:px-0 lg:grid-cols-4 xl:grid-cols-6">
        {(tracks ?? Array.from({ length: 6 })).map((t, i) => t
          ? <div key={(t as Track).id} className="w-44 shrink-0 snap-start md:w-auto"><TrackCard track={t as Track} queue={tracks} i={i} /></div>
          : <div key={i} className="aspect-[3/4] w-44 shrink-0 animate-pulse rounded-2xl bg-white/5 md:w-auto" />)}
      </div>
    </section>
  );
}

export default function Home() {
  const { me } = useMe();
  const trending = useQuery({ queryKey: ["tracks", "trending"], queryFn: () => apiGet<Track[]>("/tracks?sort=trending&limit=12") });
  const fresh = useQuery({ queryKey: ["tracks", "new"], queryFn: () => apiGet<Track[]>("/tracks?sort=new&limit=12") });
  const hype = useQuery({ queryKey: ["tracks", "hype"], queryFn: () => apiGet<Track[]>("/tracks?sort=hype&limit=12") });
  const genres = useQuery({ queryKey: ["genres"], queryFn: () => apiGet<string[]>("/genres") });
  const revive = useQuery({ queryKey: ["revive", "", "", ""], queryFn: () => apiGet<ReviveSong[]>("/revive") });
  const p = usePlayer();
  const recommended = (hype.data ?? []).filter((t) => !me?.genres.length || me.genres.includes(t.genre));
  const artists = Array.from(new Map((trending.data ?? []).map((t) => [t.owner_id, t])).values()).slice(0, 8);
  return (
    <div>
      <Hero />
      <section className="mt-10 grid gap-4 md:grid-cols-12">
        <Link to="/discover" data-testid="home-discover-tile" className="group relative overflow-hidden rounded-3xl border border-white/5 bg-gradient-to-br from-pink-600/30 via-rose-500/10 to-transparent p-6 md:col-span-7 md:p-8">
          <Flame className="size-8 text-pink-400" />
          <h3 className="mt-6 font-heading text-2xl font-bold md:text-3xl">Swipe the Discover feed</h3>
          <p className="mt-2 max-w-md text-slate-300">Full-screen vertical highlights and hypeJACK videos. Like, vote, save, share, follow.</p>
          <ArrowRight className="absolute bottom-6 right-6 size-6 transition-transform group-hover:translate-x-1" />
        </Link>
        <Link to="/studio" data-testid="home-studio-tile" className="group relative overflow-hidden rounded-3xl border border-cyan-400/20 bg-[#0E1A1F] p-6 md:col-span-5 md:p-8">
          <div className="absolute -right-10 -top-10 size-48 rounded-full bg-cyan-400/20 blur-3xl" />
          <Sparkles className="size-8 text-cyan-300" />
          <h3 className="mt-6 font-heading text-2xl font-bold">Artist? Upload. Analyze. Generate.</h3>
          <p className="mt-2 text-slate-300">HypeScore, 3 highlights, 3 real MP4s in minutes.</p>
          <ArrowRight className="absolute bottom-6 right-6 size-6 transition-transform group-hover:translate-x-1" />
        </Link>
      </section>
      <PlanetOrbit />
      <Row testid="home-trending" over="Trending now" color="text-pink-400" title="Hot on YouHype" tracks={trending.data} link="/search?q=" />
      {me && recommended.length > 0 && <Row testid="home-recommended" over="For you" color="text-cyan-300" title={`Picked for ${me.display_name}`} tracks={recommended} />}
      <section className="mt-12" data-testid="home-emerging-artists">
        <Overline color="text-lime-300">Emerging artists</Overline>
        <h2 className="mt-1 font-heading text-2xl font-bold tracking-tight">Meet the next wave</h2>
        <div className="no-scrollbar -mx-4 mt-4 flex gap-5 overflow-x-auto px-4 md:mx-0 md:px-0">
          {artists.map((t) => (
            <Link key={t.owner_id} to={`/artist/${t.owner_id}`} data-testid={`home-artist-${t.owner_id}`} className="group w-28 shrink-0 text-center">
              <Cover src={t.cover_url} alt={t.artist_name} className="mx-auto size-24 rounded-full ring-2 ring-white/10 transition-[box-shadow] group-hover:ring-lime-300" />
              <p className="mt-2 truncate text-sm font-semibold">{t.artist_name}</p>
              <p className="text-xs text-slate-500">{t.genre}</p>
            </Link>
          ))}
        </div>
      </section>
      <Row testid="home-top-hypescore" over="Highest HypeScore" color="text-cyan-300" title="Strongest promo potential" tracks={hype.data} />
      <Row testid="home-new-releases" over="New releases" color="text-orange-300" title="Fresh uploads" tracks={fresh.data} />
      <section className="mt-12" data-testid="home-genres">
        <Overline color="text-sky-300">Genres</Overline>
        <div className="mt-4 flex flex-wrap gap-2">
          {(genres.data ?? []).map((g, i) => (
            <Link key={g} to={`/search?genre=${encodeURIComponent(g)}`} data-testid={`genre-chip-${g}`}
              className="rounded-full border border-white/10 px-4 py-2 text-sm transition-colors hover:border-white/40"
              style={{ background: `linear-gradient(135deg, ${["#EC489933", "#22D3EE33", "#A3E63533", "#FB923C33", "#38BDF833", "#FBBF2433"][i % 6]}, transparent)` }}>{g}</Link>
          ))}
        </div>
      </section>
      <section className="mt-12 overflow-hidden rounded-3xl border border-amber-500/20 bg-[radial-gradient(circle_at_80%_20%,rgba(251,146,60,0.25),transparent_50%),#140F0A] p-6 md:p-8" data-testid="home-revive-strip">
        <div className="flex items-end justify-between">
          <div><Overline color="text-amber-300">REVIVE</Overline><h2 className="mt-1 font-heading text-2xl font-bold">Forgotten hits, official previews</h2></div>
          <Link to="/revive" className="text-sm text-amber-200" data-testid="home-revive-see-all">Open REVIVE</Link>
        </div>
        <div className="no-scrollbar mt-5 flex gap-4 overflow-x-auto">
          {(revive.data ?? []).slice(0, 10).map((r) => (
            <button key={r.id} data-testid={`home-revive-play-${r.id}`} disabled={!r.preview_url}
              onClick={() => p.play({ id: r.id, title: r.title, artist: `${r.artist} (${r.year})`, cover: r.artwork_url, src: r.preview_url, kind: "revive", link: "/revive" })}
              className="group w-36 shrink-0 text-left">
              <div className="relative aspect-square">
                <div className="animate-spin-slow absolute inset-2 rounded-full bg-[radial-gradient(circle,#1A1410_20%,#0D0B09_70%)] shadow-2xl" />
                <Cover src={r.artwork_url} alt={r.title} className="relative size-full rounded-xl transition-transform group-hover:-translate-x-3" />
              </div>
              <p className="mt-2 truncate text-sm font-semibold">{r.title}</p>
              <p className="truncate text-xs text-amber-200/70">{r.artist} · {r.year}</p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
