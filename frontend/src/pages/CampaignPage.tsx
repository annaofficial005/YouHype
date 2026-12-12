import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Package } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPost, errMsg } from "@/lib/api";
import type { ApplicationIn } from "@/lib/types";
import type { Application, CampaignDetail, Campaign } from "@/lib/types";
import { useMe } from "@/lib/hooks";
import { Cover, Empty, Overline } from "@/components/common";
import { downloadPackage } from "@/pages/StudioTrack";
import { PostButton } from "@/components/PostDialog";

const inp = "h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm outline-none focus:border-lime-300/60";

export default function CampaignPage() {
  const { id = "" } = useParams();
  const { me, isSignedIn } = useMe();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["campaign", id, isSignedIn], queryFn: () => apiGet<CampaignDetail>(`/campaigns/${id}`) });
  const [f, setF] = useState<ApplicationIn>({ handle: me?.handle ?? "", followers: 0, pitch: "" });
  const [url, setUrl] = useState("");
  const inv = () => { qc.invalidateQueries({ queryKey: ["campaign", id] }); qc.invalidateQueries({ queryKey: ["campaigns"] }); };
  const apply = useMutation({ mutationFn: () => apiPost<Application>(`/campaigns/${id}/apply`, f), onSuccess: () => { toast.success("Application sent (+15 HypePoints)"); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const decide = useMutation({ mutationFn: (x: { aid: string; status: "accepted" | "rejected" }) => apiPost(`/campaigns/${id}/applications/${x.aid}`, { status: x.status }), onSuccess: () => { toast.success("Updated"); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const submit = useMutation({ mutationFn: () => apiPost(`/campaigns/${id}/submit`, { post_url: url }), onSuccess: () => { toast.success("Delivery submitted"); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const close = useMutation({ mutationFn: () => apiPost<Campaign>(`/campaigns/${id}/close`), onSuccess: () => { toast.success("Campaign closed"); inv(); } });
  if (q.isError) return <Empty title="Campaign not found" body="It may have been removed." />;
  const d = q.data;
  if (!d) return <div className="h-64 animate-pulse rounded-3xl bg-white/5" />;
  const c = d.campaign;
  const owner = me?.user_id === c.owner_id;
  const mine = d.my_application;
  return (
    <div className="space-y-8">
      <Link to="/creators" className="text-sm text-slate-400 hover:text-white" data-testid="campaign-back-link">← Creators Hub</Link>
      <div className="flex flex-col gap-6 md:flex-row">
        <Cover src={c.cover_url} alt="" className="size-40 rounded-3xl" />
        <div className="flex-1 space-y-2">
          <Overline color="text-lime-300">{c.status === "open" ? "Open campaign" : "Closed"} · {c.objective}</Overline>
          <h1 className="font-heading text-3xl font-bold md:text-4xl" data-testid="campaign-title">{c.title}</h1>
          <p className="text-slate-400"><Link to={`/track/${c.track_id}`} className="hover:underline">{c.track_title}</Link> by {c.owner_name}</p>
          <p className="max-w-2xl text-slate-300">{c.brief}</p>
          <p className="font-mono text-sm text-lime-200">€{c.budget_eur} budget · {c.compensation} · {c.platforms.join(", ")} · due {c.deadline}</p>
          <p className="text-xs text-slate-500">Compensation is proposed by the campaign owner and settled directly between artist and creator.{c.is_demo ? " Demo campaign." : ""}</p>
          {owner && c.status === "open" && <button onClick={() => close.mutate()} data-testid="campaign-close-button" className="rounded-full border border-white/20 px-4 py-2 text-sm">Close campaign</button>}
        </div>
      </div>
      <section>
        <h2 className="mb-3 font-heading text-xl font-semibold">Campaign videos & packages</h2>
        {d.videos.length === 0 && <p className="text-sm text-slate-500">No hypeJACK videos attached — film your own take on the track.</p>}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-6">
          {d.videos.map((v) => (
            <div key={v.id} className="space-y-2" data-testid={`campaign-video-${v.id}`}>
              <video src={v.video_url} poster={v.thumb_url} controls playsInline preload="none" className="aspect-[9/16] w-full rounded-2xl bg-black object-cover" onPlay={() => window.dispatchEvent(new Event("yh-video-play"))} />
              <div className="flex flex-wrap gap-1.5">
                <PostButton v={v} />
                <a href={v.video_url} download data-testid={`campaign-video-download-${v.id}`} className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-black"><Download className="size-3.5" /> MP4</a>
                {isSignedIn && <button onClick={() => downloadPackage(v.id)} data-testid={`campaign-video-package-${v.id}`} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-xs"><Package className="size-3.5" /> Pack</button>}
              </div>
            </div>
          ))}
        </div>
      </section>
      {!owner && (
        <section className="max-w-xl rounded-3xl border border-lime-300/15 bg-[#11150D] p-5" data-testid="campaign-apply-section">
          {!isSignedIn && <p className="text-sm">Sign in with a creator account to apply. <Link to="/sign-in" className="text-lime-300 underline">Sign in</Link></p>}
          {isSignedIn && me?.role !== "creator" && <p className="text-sm text-slate-300">Only creator accounts can apply. Switch your account type in <Link to="/settings" className="text-lime-300 underline">Settings</Link>.</p>}
          {me?.role === "creator" && !mine && c.status === "open" && (
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); apply.mutate(); }}>
              <h3 className="font-heading font-semibold">Apply to this campaign</h3>
              <div className="grid grid-cols-2 gap-3">
                <input required minLength={2} placeholder="Your handle" value={f.handle} onChange={(e) => setF({ ...f, handle: e.target.value })} className={inp} data-testid="apply-handle-input" />
                <input type="number" min={0} required placeholder="Followers" value={f.followers || ""} onChange={(e) => setF({ ...f, followers: Number(e.target.value) })} className={inp} data-testid="apply-followers-input" />
              </div>
              <textarea required minLength={10} rows={3} placeholder="Your pitch: concept, audience, timing" value={f.pitch} onChange={(e) => setF({ ...f, pitch: e.target.value })} className={inp + " h-auto py-2"} data-testid="apply-pitch-input" />
              <button disabled={apply.isPending} data-testid="apply-submit-button" className="rounded-full bg-lime-300 px-6 py-2.5 font-semibold text-black">Send application</button>
            </form>
          )}
          {mine && (
            <div className="space-y-3" data-testid="my-application-status">
              <p>Your application: <b className="capitalize text-lime-200">{mine.status}</b></p>
              {mine.status === "accepted" && (
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}>
                  <input required placeholder="Link to your published post" value={url} onChange={(e) => setUrl(e.target.value)} className={inp} data-testid="submit-post-url-input" />
                  <button data-testid="submit-post-button" className="rounded-full bg-lime-300 px-4 text-sm font-semibold text-black">Deliver</button>
                </form>
              )}
              {mine.post_url && <a href={mine.post_url} target="_blank" rel="noreferrer" className="text-sm text-lime-300 underline">{mine.post_url}</a>}
            </div>
          )}
        </section>
      )}
      {owner && (
        <section data-testid="campaign-applications">
          <h2 className="mb-3 font-heading text-xl font-semibold">Applications ({d.applications.length})</h2>
          {d.applications.length === 0 && <p className="text-sm text-slate-500">No applications yet.</p>}
          <div className="space-y-3">
            {d.applications.map((a) => (
              <div key={a.id} className="rounded-2xl border border-white/5 bg-[#12141D] p-4" data-testid={`application-${a.id}`}>
                <div className="flex flex-wrap items-center gap-2"><b>{a.creator_name}</b><span className="text-slate-400">@{a.handle} · {a.followers.toLocaleString()} followers</span><span className="ml-auto capitalize text-lime-200">{a.status}</span></div>
                <p className="mt-2 text-sm text-slate-300">{a.pitch}</p>
                {a.post_url && <a href={a.post_url} target="_blank" rel="noreferrer" className="text-sm text-lime-300 underline">Delivered post</a>}
                {a.status === "pending" && <div className="mt-3 flex gap-2">
                  <button onClick={() => decide.mutate({ aid: a.id, status: "accepted" })} data-testid={`application-accept-${a.id}`} className="rounded-full bg-lime-300 px-4 py-1.5 text-sm font-semibold text-black">Accept</button>
                  <button onClick={() => decide.mutate({ aid: a.id, status: "rejected" })} data-testid={`application-reject-${a.id}`} className="rounded-full border border-white/20 px-4 py-1.5 text-sm">Decline</button>
                </div>}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
