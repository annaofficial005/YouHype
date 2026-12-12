import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiGet, apiPost, errMsg } from "@/lib/api";
import type { ArtistOut, MyState } from "@/lib/types";
import { compact, useMe } from "@/lib/hooks";
import { Cover, Empty, Overline, TrackCard } from "@/components/common";

export default function ArtistPage() {
  const { id = "" } = useParams();
  const { me, isSignedIn } = useMe();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["artist", id, isSignedIn], queryFn: () => apiGet<ArtistOut>(`/artists/${id}`) });
  const follow = useMutation({
    mutationFn: () => apiPost<MyState>(`/artists/${id}/follow`),
    onSuccess: (r) => { toast.success(r.following ? "Following" : "Unfollowed"); qc.invalidateQueries({ queryKey: ["artist", id] }); qc.invalidateQueries({ queryKey: ["library"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  if (q.isError) return <Empty testid="artist-not-found" title="Artist not found" body="This profile is private or doesn't exist." />;
  const a = q.data;
  if (!a) return <div className="h-64 animate-pulse rounded-3xl bg-white/5" />;
  return (
    <div className="space-y-10">
      <div className="relative overflow-hidden rounded-3xl border border-white/5 p-6 md:p-10">
        <Cover src={a.tracks[0]?.cover_url ?? a.profile.avatar_url} alt="" className="absolute inset-0 size-full scale-110 blur-3xl brightness-[0.35]" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-end">
          <Cover src={a.profile.avatar_url || a.tracks[0]?.cover_url || ""} alt={a.profile.display_name} className="size-32 rounded-full ring-4 ring-white/10 md:size-40" />
          <div className="flex-1">
            <Overline color="text-lime-300">{a.profile.role}</Overline>
            <h1 className="mt-1 font-heading text-4xl font-extrabold tracking-tight md:text-5xl" data-testid="artist-name">{a.profile.display_name}</h1>
            <p className="mt-2 max-w-xl text-slate-300">{a.profile.bio}</p>
            <p className="mt-2 font-mono text-sm text-slate-400" data-testid="artist-followers">{compact(a.profile.followers)} followers · {a.tracks.length} tracks</p>
          </div>
          {isSignedIn && me?.user_id !== id && (
            <button onClick={() => follow.mutate()} disabled={follow.isPending} data-testid="artist-follow-button"
              className={`rounded-full px-6 py-2.5 font-semibold transition-colors ${a.following ? "border border-white/30 text-white hover:bg-white/10" : "bg-white text-black hover:bg-slate-200"}`}>
              {a.following ? "Following" : "Follow"}
            </button>
          )}
        </div>
      </div>
      <section>
        <h2 className="mb-4 font-heading text-2xl font-bold">Tracks</h2>
        {a.tracks.length === 0 ? <Empty title="No tracks yet" body="This artist hasn't uploaded music yet." /> :
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">{a.tracks.map((t, i) => <TrackCard key={t.id} track={t} queue={a.tracks} i={i} />)}</div>}
      </section>
      {a.videos.length > 0 && (
        <section>
          <h2 className="mb-4 font-heading text-2xl font-bold">hypeJACK videos</h2>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-6">
            {a.videos.map((v) => <video key={v.id} src={v.video_url} poster={v.thumb_url} controls playsInline preload="none" className="aspect-[9/16] w-full rounded-2xl bg-black object-cover" data-testid={`artist-video-${v.id}`} onPlay={() => window.dispatchEvent(new Event("yh-video-play"))} />)}
          </div>
        </section>
      )}
    </div>
  );
}
