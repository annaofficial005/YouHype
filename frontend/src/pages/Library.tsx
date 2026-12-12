import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Heart, ListMusic, Pause, Play, Trash2, UserRound, X } from "lucide-react";
import { usePlayer } from "@/lib/player";
import { cn } from "@/lib/utils";
import { useIndieReact } from "@/components/IndieFeed";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPost, errMsg } from "@/lib/api";
import type { IndieTrack, Library, Playlist, Track } from "@/lib/types";
import { Cover, Empty, PageHeader, PlayButton, RequireAuth, TrackCard } from "@/components/common";

function PlaylistView({ p }: { p: Playlist }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["playlist", p.id, p.track_ids.length], queryFn: () => apiGet<Track[]>(`/playlists/${p.id}`) });
  const rm = useMutation({ mutationFn: (tid: string) => apiDelete(`/playlists/${p.id}/tracks/${tid}`), onSuccess: () => qc.invalidateQueries({ queryKey: ["library"] }), onError: (e) => toast.error(errMsg(e)) });
  const del = useMutation({ mutationFn: () => apiDelete(`/playlists/${p.id}`), onSuccess: () => { toast.success("Playlist deleted"); qc.invalidateQueries({ queryKey: ["library"] }); } });
  return (
    <div className="rounded-2xl border border-white/5 bg-[#12141D] p-5" data-testid={`playlist-${p.id}`}>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-heading text-lg font-semibold">{p.name} <span className="text-sm text-slate-500">· {p.track_ids.length} tracks</span></h3>
        <button onClick={() => { if (confirm("Delete this playlist?")) del.mutate(); }} aria-label="Delete playlist" data-testid={`playlist-delete-${p.id}`} className="text-slate-400 transition-colors hover:text-rose-400"><Trash2 className="size-4" /></button>
      </div>
      {(q.data ?? []).length === 0 && <p className="text-sm text-slate-500">Empty — use the + button on any track.</p>}
      {(q.data ?? []).map((t) => (
        <div key={t.id} className="flex items-center gap-3 border-t border-white/5 py-2">
          <Cover src={t.cover_url} alt="" className="size-10 rounded" />
          <Link to={`/track/${t.id}`} className="min-w-0 flex-1 truncate text-sm hover:underline">{t.title} <span className="text-slate-500">· {t.artist_name}</span></Link>
          <PlayButton track={t} queue={q.data} className="size-8" />
          <button onClick={() => rm.mutate(t.id)} aria-label="Remove from playlist" data-testid={`playlist-remove-${p.id}-${t.id}`} className="text-slate-500 hover:text-white"><X className="size-4" /></button>
        </div>
      ))}
    </div>
  );
}

function IndieList({ items, kind }: { items: IndieTrack[]; kind: "like" | "save" }) {
  const player = usePlayer();
  const { act } = useIndieReact();
  if (items.length === 0) return null;
  const item = (x: IndieTrack) => ({ id: x.id, title: x.title, artist: x.artist, cover: x.artwork_url, src: x.stream_url, kind: "indie" as const, link: "/library" });
  return (
    <div className="mb-6">
      <h3 className="mb-2 font-mono text-[11px] uppercase tracking-wider text-slate-400">Independent artists · For you</h3>
      <div className="grid gap-2 md:grid-cols-2">
        {items.map((t) => {
          const on = player.current?.id === t.id && player.playing;
          return (
            <div key={t.id} className="flex items-center gap-3 rounded-2xl border border-white/5 bg-[#12141D]/80 p-2.5 backdrop-blur" data-testid={`library-indie-${kind}-${t.id}`}>
              <button onClick={() => (player.current?.id === t.id ? player.toggle() : player.play(item(t), items.map(item)))} aria-label={on ? "Pause" : "Play"}
                className="relative size-12 shrink-0 overflow-hidden rounded-lg" data-testid={`library-indie-play-${kind}-${t.id}`}>
                <img src={t.artwork_url} alt="" loading="lazy" className="size-full bg-slate-800 object-cover" />
                <span className="absolute inset-0 grid place-items-center bg-black/40">{on ? <Pause className="size-4" /> : <Play className="ml-0.5 size-4 fill-current" />}</span>
              </button>
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{t.title}</p><p className="truncate text-xs text-slate-400">{t.artist} · {t.genre}</p></div>
              <button onClick={() => act(t.id, kind)} aria-label={kind === "like" ? "Unlike" : "Remove from saved"} data-testid={`library-indie-remove-${kind}-${t.id}`}
                className="grid size-9 place-items-center rounded-full text-slate-400 transition-colors hover:bg-white/5 hover:text-white">
                {kind === "like" ? <Heart className="size-4 fill-pink-500 text-pink-500" /> : <Bookmark className="size-4 fill-yellow-300 text-yellow-300" />}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const TABS = [
  { k: "liked", label: "Liked", icon: Heart },
  { k: "saved", label: "Saved", icon: Bookmark },
  { k: "playlists", label: "Playlists", icon: ListMusic },
  { k: "following", label: "Following", icon: UserRound },
] as const;

function Inner() {
  const [tab, setTab] = useState<(typeof TABS)[number]["k"]>("liked");
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["library"], queryFn: () => apiGet<Library>("/me/library") });
  const [name, setName] = useState("");
  const create = useMutation({ mutationFn: () => apiPost("/playlists", { name }), onSuccess: () => { setName(""); toast.success("Playlist created"); qc.invalidateQueries({ queryKey: ["library"] }); }, onError: (e) => toast.error(errMsg(e)) });
  const d = q.data;
  const grid = (ts: Track[], what: string, extra = 0) => ts.length === 0 ? (extra ? null : <Empty title={`No ${what} yet`} body="Open Discover › For you and tap the heart or bookmark on any song." />) :
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-5">{ts.map((t, i) => <TrackCard key={t.id} track={t} queue={ts} i={i} />)}</div>;
  return (
    <div>
      <PageHeader over="Your library" color="text-slate-300" title="Saved, liked & playlists" />
      {q.isError && <p className="mb-4 text-red-300" data-testid="library-error">Couldn't load your library. <button className="underline" onClick={() => q.refetch()}>Retry</button></p>}
      <div role="tablist" className="mb-6 flex flex-wrap gap-2">
        {TABS.map(({ k, label, icon: Icon }) => {
          const n = !d ? null : k === "liked" ? d.liked.length + d.liked_indie.length : k === "saved" ? d.saved.length + d.saved_indie.length
            : k === "playlists" ? d.playlists.length : d.following.length + d.following_indie.length;
          return (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} data-testid={`library-tab-${k}`}
              className={cn("inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-[background-color,color,transform] active:scale-95",
                tab === k ? "border-transparent bg-pink-500 text-white shadow-lg shadow-pink-500/20" : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10")}>
              <Icon className="size-4" /> {label}{n !== null && <span className={cn("rounded-full px-1.5 text-[11px]", tab === k ? "bg-white/25" : "bg-white/10")}>{n}</span>}
            </button>
          );
        })}
      </div>
      {q.isLoading && <p className="text-slate-400" data-testid="library-loading">Loading your library…</p>}
      {d && tab === "liked" && <div data-testid="library-panel-liked"><IndieList items={d.liked_indie} kind="like" />{grid(d.liked, "liked songs", d.liked_indie.length)}</div>}
      {d && tab === "saved" && <div data-testid="library-panel-saved"><IndieList items={d.saved_indie} kind="save" />{grid(d.saved, "saved songs", d.saved_indie.length)}</div>}
      {d && tab === "playlists" && (
        <div data-testid="library-panel-playlists">
          <form className="mb-5 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) create.mutate(); }}>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New playlist name" data-testid="playlist-name-input" className="h-10 flex-1 rounded-full border border-white/10 bg-white/5 px-4 text-sm outline-none focus:border-pink-500/60 md:max-w-xs" />
            <button disabled={!name.trim() || create.isPending} data-testid="playlist-create-button" className="rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">Create</button>
          </form>
          {d.playlists.length === 0 && <Empty title="No playlists yet" body="Create one above, then use the + button on any track to add songs." />}
          <div className="grid gap-4 md:grid-cols-2">{d.playlists.map((p) => <PlaylistView key={p.id} p={p} />)}</div>
        </div>
      )}
      {d && tab === "following" && (
        <div data-testid="library-panel-following">
          {d.following.length + d.following_indie.length === 0 && <Empty title="Not following anyone" body="Tap the follow button on any song in Discover › For you, or follow artists from their profile." />}
          <div className="flex flex-wrap gap-3">
            {d.following.map((a) => <Link key={a.user_id} to={`/artist/${a.user_id}`} data-testid={`following-${a.user_id}`} className="rounded-full border border-white/10 px-4 py-2 text-sm hover:bg-white/5">{a.display_name}</Link>)}
            {d.following_indie.map((a) => (
              <a key={a.handle} href={a.permalink} target="_blank" rel="noreferrer" data-testid={`following-indie-${a.handle}`}
                className="flex items-center gap-2 rounded-full border border-white/10 py-1 pl-1 pr-4 text-sm transition-colors hover:bg-white/5">
                <img src={a.artwork_url} alt="" className="size-8 rounded-full bg-slate-800 object-cover" /> {a.name} <span className="text-xs text-slate-500">· {a.genre}</span>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function LibraryPage() { return <RequireAuth><Inner /></RequireAuth>; }
