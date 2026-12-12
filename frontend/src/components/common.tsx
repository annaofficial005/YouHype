import { Link, Navigate } from "react-router-dom";
import { Show } from "@clerk/react";
import { motion } from "motion/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Heart, ListPlus, Pause, Play, Share2, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { apiGet, apiPost, errMsg } from "@/lib/api";
import { usePlayer } from "@/lib/player";
import { compact, shareLink, toPlay, useMe, useReact, useTrackState } from "@/lib/hooks";
import type { Library, Track } from "@/lib/types";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export function Logo({ size = 36, withText = true }: { size?: number; withText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5" data-testid="youhype-logo">
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
        <defs>
          <linearGradient id="yhg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#EC4899" /><stop offset="0.55" stopColor="#FB923C" /><stop offset="1" stopColor="#22D3EE" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="44" rx="13" fill="#0B0C10" stroke="url(#yhg)" strokeWidth="2.5" />
        <path d="M13 13 L24 26 L35 13" fill="none" stroke="url(#yhg)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x={16 + i * 3.6} y={36 - [6, 10, 13, 9, 5][i]} width="2.2" height={[6, 10, 13, 9, 5][i]} rx="1.1" fill="url(#yhg)" />
        ))}
      </svg>
      {withText && <span className="font-heading text-xl font-extrabold tracking-tight">You<span className="text-gradient">Hype</span></span>}
    </span>
  );
}

export function NibiruBadge({ label = "Concept visual inspired by NIBIRU" }: { label?: string }) {
  return (
    <span data-testid="nibiru-concept-badge" className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/30 bg-orange-950/50 px-3 py-1 font-mono text-[11px] text-orange-200 backdrop-blur-md">
      <span className="size-1.5 rounded-full bg-orange-400" /> {label}
    </span>
  );
}

export function Overline({ children, color = "text-pink-400" }: { children: React.ReactNode; color?: string }) {
  return <p className={cn("text-xs font-semibold uppercase tracking-[0.18em]", color)}>{children}</p>;
}

export function PageHeader({ over, title, sub, color, right }: { over: string; title: React.ReactNode; sub?: string; color?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        <Overline color={color}>{over}</Overline>
        <h1 className="mt-2 font-heading text-3xl font-bold tracking-tight md:text-5xl">{title}</h1>
        {sub && <p className="mt-3 text-base leading-relaxed text-slate-400">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Empty({ title, body, action, testid }: { title: string; body: string; action?: React.ReactNode; testid?: string }) {
  return (
    <div data-testid={testid ?? "empty-state"} className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-8 text-center">
      <p className="font-heading text-lg font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">{body}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function RequireAuth({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Show when="signed-in">{children}</Show>
      <Show when="signed-out"><Navigate to="/sign-in" replace /></Show>
    </>
  );
}

export function RoleGate({ roles, children, what }: { roles: string[]; children: React.ReactNode; what: string }) {
  const { me } = useMe();
  if (!me) return null;
  if (!roles.includes(me.role))
    return (
      <Empty testid="role-gate" title={`${what} is for ${roles.join(" / ")} accounts`}
        body={`You're signed in as a ${me.role}. Switch your account type in Settings if you represent an artist or catalog.`}
        action={<Link to="/settings" className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-black" data-testid="role-gate-settings-link">Open settings</Link>} />
    );
  return <>{children}</>;
}

export function HypeRing({ score, size = 64, testid }: { score: number; size?: number; testid?: string }) {
  const r = size / 2 - 5, c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} data-testid={testid ?? "hypescore-ring"}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#1E2235" strokeWidth="5" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke="url(#hr)" strokeWidth="5" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} />
        <defs><linearGradient id="hr"><stop offset="0" stopColor="#22D3EE" /><stop offset="1" stopColor="#EC4899" /></linearGradient></defs>
      </svg>
      <span className="absolute inset-0 grid place-items-center font-mono text-sm font-bold">{score}</span>
    </div>
  );
}

export function Cover({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return src ? <img src={src} alt={alt} loading="lazy" className={cn("object-cover", className)} />
    : <div className={cn("bg-gradient-to-br from-pink-500/60 via-orange-400/40 to-cyan-400/50", className)} aria-label={alt} />;
}

export function PlaylistMenu({ trackId }: { trackId: string }) {
  const { isSignedIn } = useMe();
  const qc = useQueryClient();
  const lib = useQuery({ queryKey: ["library"], queryFn: () => apiGet<Library>("/me/library"), enabled: isSignedIn });
  const add = useMutation({
    mutationFn: async (pid: string | null) => {
      let id = pid;
      if (!id) {
        const name = window.prompt("New playlist name");
        if (!name) return null;
        id = (await apiPost<{ id: string }>("/playlists", { name })).id;
      }
      return apiPost(`/playlists/${id}/tracks`, { track_id: trackId });
    },
    onSuccess: (r) => { if (r) { toast.success("Added to playlist"); qc.invalidateQueries({ queryKey: ["library"] }); } },
    onError: (e) => toast.error(errMsg(e)),
  });
  if (!isSignedIn) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger data-testid={`playlist-menu-${trackId}`} aria-label="Add to playlist" className="grid size-9 place-items-center rounded-full bg-white/5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white">
        <ListPlus className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>Add to playlist</DropdownMenuLabel>
        {(lib.data?.playlists ?? []).map((p) => (
          <DropdownMenuItem key={p.id} onClick={() => add.mutate(p.id)} data-testid={`playlist-add-${p.id}`}>{p.name}</DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => add.mutate(null)} data-testid="playlist-create-new">+ New playlist</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function TrackActions({ track, vertical = false, size = "md" }: { track: Track; vertical?: boolean; size?: "md" | "lg" }) {
  const state = useTrackState(track.id);
  const r = useReact(track.id);
  const s = state.data;
  const btn = size === "lg" ? "size-12" : "size-9";
  const items = [
    { k: "like" as const, icon: Heart, on: s?.liked, n: track.stats.likes, label: "Like", color: "text-pink-400" },
    { k: "vote" as const, icon: ThumbsUp, on: s?.voted, n: track.stats.votes, label: "Vote", color: "text-lime-300" },
    { k: "save" as const, icon: Bookmark, on: s?.saved, n: track.stats.saves, label: "Save", color: "text-cyan-300" },
  ];
  return (
    <div className={cn("flex items-center gap-2", vertical && "flex-col gap-4")}>
      {items.map(({ k, icon: Icon, on, n, label, color }) => (
        <div key={k} className={cn("flex items-center gap-1", vertical && "flex-col")}>
          <motion.button whileTap={{ scale: 0.9 }} aria-label={label} data-testid={`track-${k}-button-${track.id}`} onClick={() => r.act(k)} disabled={r.isPending}
            className={cn("grid place-items-center rounded-full bg-white/5 transition-colors hover:bg-white/10", btn, on ? color : "text-slate-300")}>
            <Icon className={cn(size === "lg" ? "size-6" : "size-4", on && "fill-current")} />
          </motion.button>
          <span className="font-mono text-xs text-slate-400">{compact(n)}</span>
        </div>
      ))}
      <div className={cn("flex items-center gap-1", vertical && "flex-col")}>
        <motion.button whileTap={{ scale: 0.9 }} aria-label="Share" data-testid={`track-share-button-${track.id}`}
          onClick={async () => { if (await shareLink(`/track/${track.id}`, track.title)) r.act("share"); }}
          className={cn("grid place-items-center rounded-full bg-white/5 text-slate-300 transition-colors hover:bg-white/10", btn)}>
          <Share2 className={size === "lg" ? "size-6" : "size-4"} />
        </motion.button>
        <span className="font-mono text-xs text-slate-400">{compact(track.stats.shares)}</span>
      </div>
      {!vertical && <PlaylistMenu trackId={track.id} />}
    </div>
  );
}

export function PlayButton({ track, queue, className }: { track: Track; queue?: Track[]; className?: string }) {
  const p = usePlayer();
  const active = p.current?.id === track.id && p.playing;
  return (
    <motion.button whileTap={{ scale: 0.92 }} aria-label={active ? "Pause" : "Play"} data-testid={`play-track-${track.id}`}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (p.current?.id === track.id) p.toggle(); else p.play(toPlay(track), (queue ?? [track]).map(toPlay)); }}
      className={cn("grid size-11 place-items-center rounded-full bg-white text-black shadow-lg transition-transform hover:scale-105", className)}>
      {active ? <Pause className="size-5 fill-current" /> : <Play className="ml-0.5 size-5 fill-current" />}
    </motion.button>
  );
}

export function TrackCard({ track, queue, i = 0 }: { track: Track; queue?: Track[]; i?: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
      className="group relative rounded-2xl border border-white/5 bg-[#12141D] p-3 transition-colors hover:border-white/15" data-testid={`track-card-${track.id}`}>
      <Link to={`/track/${track.id}`} className="block" data-testid={`track-card-link-${track.id}`}>
        <div className="relative aspect-square overflow-hidden rounded-xl">
          <Cover src={track.cover_url} alt={track.title} className="size-full transition-transform duration-500 group-hover:scale-105" />
          {track.hypescore && (
            <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 font-mono text-[11px] text-cyan-200 backdrop-blur">HS {track.hypescore.score}</span>
          )}
        </div>
        <p className="mt-3 truncate font-heading font-semibold">{track.title}</p>
        <p className="truncate text-sm text-slate-400">{track.artist_name} · {track.genre}</p>
      </Link>
      <PlayButton track={track} queue={queue} className="absolute bottom-[4.6rem] right-5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity" />
    </motion.div>
  );
}
