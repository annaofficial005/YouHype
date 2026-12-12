import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPost, errMsg } from "@/lib/api";
import type { Library, Playlist, Track } from "@/lib/types";
import { Cover, Empty, PageHeader, PlayButton, RequireAuth, TrackCard } from "@/components/common";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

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

function Inner() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["library"], queryFn: () => apiGet<Library>("/me/library") });
  const [name, setName] = useState("");
  const create = useMutation({ mutationFn: () => apiPost("/playlists", { name }), onSuccess: () => { setName(""); toast.success("Playlist created"); qc.invalidateQueries({ queryKey: ["library"] }); }, onError: (e) => toast.error(errMsg(e)) });
  const d = q.data;
  const grid = (ts: Track[], what: string) => ts.length === 0 ? <Empty title={`No ${what} yet`} body="Explore the Discover feed and tap the icons on any track." /> :
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-5">{ts.map((t, i) => <TrackCard key={t.id} track={t} queue={ts} i={i} />)}</div>;
  return (
    <div>
      <PageHeader over="Your library" color="text-slate-300" title="Saved, liked & playlists" />
      <Tabs defaultValue="liked">
        <TabsList className="mb-6">
          <TabsTrigger value="liked" data-testid="library-tab-liked">Liked</TabsTrigger>
          <TabsTrigger value="saved" data-testid="library-tab-saved">Saved</TabsTrigger>
          <TabsTrigger value="playlists" data-testid="library-tab-playlists">Playlists</TabsTrigger>
          <TabsTrigger value="following" data-testid="library-tab-following">Following</TabsTrigger>
        </TabsList>
        <TabsContent value="liked">{d && grid(d.liked, "liked tracks")}</TabsContent>
        <TabsContent value="saved">{d && grid(d.saved, "saved tracks")}</TabsContent>
        <TabsContent value="playlists">
          <form className="mb-5 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) create.mutate(); }}>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New playlist name" data-testid="playlist-name-input" className="h-10 flex-1 rounded-full border border-white/10 bg-white/5 px-4 text-sm outline-none focus:border-pink-500/60 md:max-w-xs" />
            <button disabled={!name.trim() || create.isPending} data-testid="playlist-create-button" className="rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">Create</button>
          </form>
          <div className="grid gap-4 md:grid-cols-2">{(d?.playlists ?? []).map((p) => <PlaylistView key={p.id} p={p} />)}</div>
        </TabsContent>
        <TabsContent value="following">
          {d && d.following.length === 0 && <Empty title="Not following anyone" body="Follow artists from their profile or the feed." />}
          <div className="flex flex-wrap gap-3">{(d?.following ?? []).map((a) => <Link key={a.user_id} to={`/artist/${a.user_id}`} data-testid={`following-${a.user_id}`} className="rounded-full border border-white/10 px-4 py-2 text-sm hover:bg-white/5">{a.display_name}</Link>)}</div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function LibraryPage() { return <RequireAuth><Inner /></RequireAuth>; }
