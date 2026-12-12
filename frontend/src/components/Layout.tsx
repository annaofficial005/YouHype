import { GlobeBackdrop } from "@/components/Immersive";
import { Suspense, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { Show, SignInButton, UserButton, useAuth } from "@clerk/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, BarChart3, Bell, Disc3, Flame, Gift, Home, Library, Menu, Pause, Play, Radio, Search, Settings, SkipBack, SkipForward,
  Sparkles, Ticket, Users, Volume2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { apiGet, apiPost } from "@/lib/api";
import { usePlayer } from "@/lib/player";
import { fmt, useMe } from "@/lib/hooks";
import type { Notification } from "@/lib/types";
import { Logo } from "@/components/common";
import { MiniEq } from "@/components/Waveform";
import { getPrefs } from "@/lib/prefs";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export const NAV = [
  { to: "/", label: "Home", icon: Home, color: "#EC4899" },
  { to: "/discover", label: "Discover", icon: Flame, color: "#FB7185" },
  { to: "/studio", label: "HypeJACK Studio", short: "Studio", icon: Sparkles, color: "#22D3EE" },
  { to: "/revive", label: "REVIVE", icon: Disc3, color: "#FB923C" },
  { to: "/creators", label: "Creators Hub", icon: Users, color: "#A3E635" },
  { to: "/on-air", label: "ON AIR", icon: Radio, color: "#38BDF8" },
  { to: "/live", label: "Live & Festivals", icon: Ticket, color: "#F97316" },
  { to: "/rewards", label: "Rewards", icon: Gift, color: "#FBBF24" },
  { to: "/dashboard", label: "Artist Dashboard", icon: BarChart3, color: "#A855F7" },
  { to: "/library", label: "Library", icon: Library, color: "#94A3B8" },
  { to: "/settings", label: "Settings", icon: Settings, color: "#94A3B8" },
];
const BOTTOM = ["/", "/discover", "/studio", "/revive"];

function NavItem({ item, onClick }: { item: (typeof NAV)[number]; onClick?: () => void }) {
  const Icon = item.icon;
  return (
    <NavLink to={item.to} end={item.to === "/"} onClick={onClick} data-testid={`nav-${item.to.replace("/", "") || "home"}`}
      className={({ isActive }) => cn("group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
        isActive ? "bg-white/[0.07] text-white" : "text-slate-400 hover:bg-white/[0.04] hover:text-white")}>
      {({ isActive }) => (
        <>
          <motion.span className="grid place-items-center" whileHover={{ scale: 1.2, rotate: -8 }} whileTap={{ scale: 0.8 }}
            animate={isActive ? { scale: [1, 1.35, 1], rotate: [0, -12, 0] } : { scale: 1, rotate: 0 }} transition={{ duration: 0.45 }}>
            <Icon className="size-[18px]" style={{ color: isActive ? item.color : undefined, filter: isActive ? `drop-shadow(0 0 6px ${item.color})` : undefined }} />
          </motion.span>
          {item.label}
          {isActive && <span className="ml-auto size-1.5 rounded-full" style={{ background: item.color }} />}
        </>
      )}
    </NavLink>
  );
}

function Notifications() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["notifications"], queryFn: () => apiGet<Notification[]>("/me/notifications"), refetchInterval: 30000 });
  const read = useMutation({ mutationFn: () => apiPost("/me/notifications/read"), onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }) });
  const unread = (q.data ?? []).filter((n) => !n.read).length;
  return (
    <Popover onOpenChange={(o) => { if (!o && unread) read.mutate(); }}>
      <PopoverTrigger data-testid="notifications-button" aria-label="Notifications" className="relative grid size-10 place-items-center rounded-full bg-white/5 transition-colors hover:bg-white/10">
        <Bell className="size-[18px]" />
        {unread > 0 && <span data-testid="notifications-unread-count" className="absolute -right-0.5 -top-0.5 grid size-5 place-items-center rounded-full bg-pink-500 font-mono text-[10px] font-bold">{unread}</span>}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="border-b border-white/5 px-4 py-3 font-heading text-sm font-semibold">Notifications</div>
        <div className="max-h-80 overflow-y-auto">
          {(q.data ?? []).length === 0 && <p className="p-4 text-sm text-slate-400">Nothing yet — upload a track or vote to get started.</p>}
          {(q.data ?? []).map((n) => (
            <Link key={n.id} to={n.link || "/"} data-testid={`notification-${n.id}`} className={cn("block border-b border-white/5 px-4 py-3 text-sm transition-colors hover:bg-white/5", !n.read && "bg-pink-500/5")}>
              <p className="font-semibold">{n.title}</p><p className="text-slate-400">{n.body}</p>
            </Link>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function Topbar() {
  const nav = useNavigate();
  const loc = useLocation();
  const [q, setQ] = useState("");
  const { me } = useMe();
  useEffect(() => { if (!loc.pathname.startsWith("/search")) setQ(""); }, [loc.pathname]);
  return (
    <header className="pt-safe sticky top-0 z-30 border-b border-white/5 bg-[#0B0C10]/80 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-3 px-4 md:px-8">
        {loc.pathname !== "/" ? (
          <div className="flex items-center gap-1.5">
            <motion.button whileTap={{ scale: 0.85 }} aria-label="Back" data-testid="topbar-back-button"
              onClick={() => ((window.history.state as { idx?: number } | null)?.idx ? nav(-1) : nav("/"))}
              className="grid size-10 place-items-center rounded-full bg-white/5 transition-colors hover:bg-white/15"><ArrowLeft className="size-[18px]" /></motion.button>
            <motion.div whileTap={{ scale: 0.85 }}>
              <Link to="/" aria-label="Back to home" data-testid="topbar-home-button"
                className="flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-pink-500/25 to-orange-400/20 px-3 text-sm font-semibold transition-colors hover:from-pink-500/40">
                <Home className="size-[18px] text-pink-300" /><span className="hidden sm:inline">Home</span>
              </Link>
            </motion.div>
          </div>
        ) : <Link to="/" className="lg:hidden" data-testid="mobile-logo-link"><Logo size={32} withText={false} /></Link>}
        <form className="relative flex-1 md:max-w-md" onSubmit={(e) => { e.preventDefault(); if (q.trim()) nav(`/search?q=${encodeURIComponent(q.trim())}`); }}>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search songs, artists, hits, campaigns"
            data-testid="global-search-input" className="h-10 w-full rounded-full border border-white/10 bg-white/5 pl-10 pr-4 text-sm outline-none transition-colors placeholder:text-slate-500 focus:border-pink-500/60" />
        </form>
        <div className="ml-auto flex items-center gap-2">
          <Show when="signed-in">
            {me && <Link to="/rewards" data-testid="hypepoints-pill" className="hidden items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 font-mono text-xs text-amber-200 sm:flex">
              <Gift className="size-3.5" /> {me.hype_points} HP</Link>}
            <Notifications />
            <UserButton />
          </Show>
          <Show when="signed-out">
            <SignInButton><button data-testid="sign-in-button" className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-black transition-transform hover:scale-[1.03]">Sign in</button></SignInButton>
          </Show>
        </div>
      </div>
    </header>
  );
}

function PlayerBar() {
  const p = usePlayer();
  const c = p.current;
  return (
    <div data-testid="persistent-player" className="glass fixed inset-x-2 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-40 rounded-2xl lg:inset-x-4 lg:bottom-4 lg:left-[17rem]">
      {c && <div role="slider" aria-label="Seek" aria-valuenow={p.time} data-testid="player-mobile-seek" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); p.seek(((e.clientX - r.left) / r.width) * (p.duration || 0)); }}
        className="absolute inset-x-3 -top-1 h-3 cursor-pointer overflow-hidden rounded-full bg-transparent before:absolute before:inset-x-0 before:top-1 before:h-[3px] before:rounded-full before:bg-white/10 md:pointer-events-none">
        <div className="relative top-1 h-[3px] rounded-full bg-gradient-to-r from-pink-500 to-cyan-400" style={{ width: `${p.duration ? (p.time / p.duration) * 100 : 0}%` }} />
      </div>}
      <div className="flex h-16 items-center gap-3 px-3">
        {c ? (
          <Link to={c.link ?? "/"} className="flex min-w-0 flex-1 items-center gap-3" data-testid="player-track-link">
            {c.cover ? <img src={c.cover} alt="" className="size-11 rounded-lg object-cover" /> : <div className="size-11 rounded-lg bg-gradient-to-br from-pink-500 to-cyan-400" />}
            <div className="min-w-0">
              <p className="flex items-center gap-2 truncate text-sm font-semibold" data-testid="player-title"><MiniEq active={p.playing} /> {c.title}</p>
              <p className="truncate text-xs text-slate-400">{c.artist}{c.kind === "revive" ? " · official 30s preview" : c.kind === "indie" ? " · full song via Audius" : ""}{p.segmentEnd ? " · highlight" : ""}</p>
            </div>
          </Link>
        ) : <p className="flex-1 truncate text-sm text-slate-400" data-testid="player-empty">Pick any track to start listening</p>}
        <div className="flex items-center gap-1">
          <button aria-label="Previous" data-testid="player-prev-button" onClick={p.prev} disabled={!c} className="grid size-9 place-items-center rounded-full text-slate-300 transition-colors hover:text-white disabled:opacity-40"><SkipBack className="size-4" /></button>
          <button aria-label={p.playing ? "Pause" : "Play"} data-testid="player-toggle-button" onClick={p.toggle} disabled={!c} className="grid size-10 place-items-center rounded-full bg-white text-black transition-transform hover:scale-105 disabled:opacity-40">
            {p.playing ? <Pause className="size-4 fill-current" /> : <Play className="ml-0.5 size-4 fill-current" />}
          </button>
          <button aria-label="Next" data-testid="player-next-button" onClick={p.next} disabled={!c} className="grid size-9 place-items-center rounded-full text-slate-300 transition-colors hover:text-white disabled:opacity-40"><SkipForward className="size-4" /></button>
        </div>
        <div className="hidden w-64 items-center gap-2 md:flex">
          <span className="font-mono text-[11px] text-slate-400">{fmt(p.time)}</span>
          <input type="range" min={0} max={p.duration || 0} step={0.1} value={p.time} onChange={(e) => p.seek(Number(e.target.value))} aria-label="Seek" data-testid="player-seek-slider" className="flex-1 accent-pink-500" />
          <span className="font-mono text-[11px] text-slate-400">{fmt(p.duration)}</span>
        </div>
        <div className="hidden items-center gap-2 xl:flex">
          <Volume2 className="size-4 text-slate-400" />
          <input type="range" min={0} max={1} step={0.05} value={p.volume} onChange={(e) => p.setVolume(Number(e.target.value))} aria-label="Volume" data-testid="player-volume-slider" className="w-24 accent-cyan-400" />
        </div>
      </div>
    </div>
  );
}

function BottomNav() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  return (
    <nav className="glass pb-safe fixed inset-x-0 bottom-0 z-40 rounded-none border-x-0 border-b-0 lg:hidden" data-testid="mobile-bottom-nav">
      <div className="grid h-[4.25rem] grid-cols-5">
        {NAV.filter((n) => BOTTOM.includes(n.to)).map((n) => {
          const active = n.to === "/" ? loc.pathname === "/" : loc.pathname.startsWith(n.to);
          const Icon = n.icon;
          return (
            <NavLink key={n.to} to={n.to} data-testid={`bottom-nav-${n.to.replace("/", "") || "home"}`} className="flex flex-col items-center justify-center gap-1 text-[11px]">
              <motion.span whileTap={{ scale: 0.75 }} animate={active ? { y: [0, -6, 0], scale: [1, 1.25, 1.1] } : { y: 0, scale: 1 }} transition={{ duration: 0.4 }}
                className="grid place-items-center rounded-full px-3 py-0.5" style={{ background: active ? `${n.color}22` : "transparent" }}>
                <Icon className="size-5" style={{ color: active ? n.color : "#94A3B8" }} />
              </motion.span>
              <span className={active ? "text-white" : "text-slate-400"}>{n.short ?? n.label}</span>
            </NavLink>
          );
        })}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger data-testid="bottom-nav-more" className="flex flex-col items-center justify-center gap-1 text-[11px] text-slate-400">
            <Menu className="size-5" /> More
          </SheetTrigger>
          <SheetContent side="bottom" className="max-h-[80vh] overflow-y-auto rounded-t-3xl border-white/10 bg-[#0E1016] pb-8">
            <SheetHeader><SheetTitle className="font-heading">Explore YouHype</SheetTitle></SheetHeader>
            <div className="grid grid-cols-1 gap-1 px-4">
              {NAV.filter((n) => !BOTTOM.includes(n.to)).map((n) => <NavItem key={n.to} item={n} onClick={() => setOpen(false)} />)}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  );
}

export default function Layout() {
  const { me } = useMe();
  const { isSignedIn } = useAuth();
  const qcl = useQueryClient();
  const wasSignedIn = useRef<boolean | undefined>(undefined);
  useEffect(() => { // signing out (or switching account) must not leak the previous user's cached data
    if (wasSignedIn.current && !isSignedIn) qcl.clear();
    wasSignedIn.current = isSignedIn;
  }, [isSignedIn, qcl]);
  const loc = useLocation();
  const nav = useNavigate();
  useEffect(() => {
    if (me && !me.onboarded && loc.pathname !== "/settings") nav("/settings?welcome=1", { replace: true });
  }, [me, loc.pathname, nav]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [loc.pathname]);
  useEffect(() => {
    const onErr = (e: Event) => toast.error(`Couldn't play ${(e as CustomEvent<string>).detail} — check your connection and try again`);
    window.addEventListener("yh-audio-error", onErr);
    return () => window.removeEventListener("yh-audio-error", onErr);
  }, []);
  const immersive = loc.pathname === "/discover";
  return (
    <div className="relative min-h-dvh bg-[#0B0C10] text-slate-50">
      <GlobeBackdrop />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-white/5 bg-[#0E1016]/75 p-4 backdrop-blur-md lg:flex" data-testid="desktop-sidebar">
        <Link to="/" className="mb-6 px-2 pt-2" data-testid="sidebar-logo-link"><Logo /></Link>
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto no-scrollbar">{NAV.map((n) => <NavItem key={n.to} item={n} />)}</nav>
        <p className="mt-4 px-2 text-[11px] leading-relaxed text-slate-500">Every song deserves a chance to become a hit.<br />Built by team NextHit · HACKSTAGE</p>
      </aside>
      <div className="relative z-10 lg:pl-64">
        <Topbar />
        <main className={cn(immersive ? "" : "px-4 py-6 md:px-8 md:py-10", "pb-40 lg:pb-28")}>
          <AnimatePresence mode="wait">
            <motion.div key={loc.pathname} initial={{ opacity: 0, y: getPrefs().reduceMotion ? 0 : 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
              <Suspense fallback={<div className="py-20 text-center text-slate-400" data-testid="page-loading">Loading…</div>}><Outlet /></Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <PlayerBar />
      <BottomNav />
    </div>
  );
}
