import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeEuro, Megaphone, Trophy, Users } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPost, errMsg } from "@/lib/api";
import type { Application, Campaign, CampaignIn, CreatorProfile, LeaderRow, Track } from "@/lib/types";
import { compact, useMe } from "@/lib/hooks";
import { Cover, Empty, Overline, PageHeader } from "@/components/common";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const inp = "h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm outline-none focus:border-lime-300/60";

function NewCampaign({ open, setOpen, preset }: { open: boolean; setOpen: (o: boolean) => void; preset: string }) {
  const qc = useQueryClient();
  const tracks = useQuery({ queryKey: ["studio-tracks"], queryFn: () => apiGet<Track[]>("/studio/tracks"), enabled: open });
  const [f, setF] = useState<CampaignIn>({ track_id: preset, title: "", brief: "", objective: "Song awareness", platforms: ["TikTok"], budget_eur: 300, compensation: "€30 per accepted post", deadline: new Date(Date.now() + 21 * 864e5).toISOString().slice(0, 10) });
  useEffect(() => { if (preset) setF((x) => ({ ...x, track_id: preset })); }, [preset]);
  const m = useMutation({
    mutationFn: () => apiPost<Campaign>("/campaigns", f),
    onSuccess: () => { toast.success("Campaign launched"); qc.invalidateQueries({ queryKey: ["campaigns"] }); setOpen(false); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>Launch a creator campaign</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
          <select required value={f.track_id} onChange={(e) => setF({ ...f, track_id: e.target.value })} className={inp + " bg-[#181B28]"} data-testid="campaign-track-select">
            <option value="">Select one of your tracks</option>{(tracks.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
          <input required minLength={4} placeholder="Campaign title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={inp} data-testid="campaign-title-input" />
          <textarea required minLength={10} rows={3} placeholder="Brief for creators" value={f.brief} onChange={(e) => setF({ ...f, brief: e.target.value })} className={inp + " h-auto py-2"} data-testid="campaign-brief-input" />
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="Objective" value={f.objective} onChange={(e) => setF({ ...f, objective: e.target.value })} className={inp} data-testid="campaign-objective-input" />
            <input type="number" min={0} placeholder="Budget €" value={f.budget_eur} onChange={(e) => setF({ ...f, budget_eur: Number(e.target.value) })} className={inp} data-testid="campaign-budget-input" />
          </div>
          <input required placeholder="Proposed compensation" value={f.compensation} onChange={(e) => setF({ ...f, compensation: e.target.value })} className={inp} data-testid="campaign-compensation-input" />
          <input type="date" required value={f.deadline} onChange={(e) => setF({ ...f, deadline: e.target.value })} className={inp} data-testid="campaign-deadline-input" />
          <div className="flex flex-wrap gap-2">{["TikTok", "Instagram Reels", "YouTube Shorts"].map((p) => {
            const on = f.platforms.includes(p);
            return <button type="button" key={p} onClick={() => setF({ ...f, platforms: on ? f.platforms.filter((x) => x !== p) : [...f.platforms, p] })} data-testid={`campaign-platform-${p.split(" ")[0].toLowerCase()}`} className={`rounded-full border px-3 py-1.5 text-xs ${on ? "border-lime-300 bg-lime-300/15" : "border-white/10"}`}>{p}</button>;
          })}</div>
          <p className="text-xs text-slate-500">Your latest finished hypeJACK videos for this track are attached automatically for creators to download.</p>
          <button disabled={m.isPending || !f.track_id || f.platforms.length === 0} data-testid="campaign-submit-button" className="w-full rounded-full bg-lime-300 py-2.5 font-semibold text-black disabled:opacity-40">{m.isPending ? "Launching…" : "Launch campaign"}</button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CampaignCard({ c }: { c: Campaign }) {
  return (
    <Link to={`/creators/campaign/${c.id}`} data-testid={`campaign-card-${c.id}`} className="group flex flex-col rounded-3xl border border-lime-300/10 bg-[#11150D] p-5 transition-colors hover:border-lime-300/40">
      <div className="flex items-center gap-3">
        <Cover src={c.cover_url} alt="" className="size-14 rounded-xl" />
        <div className="min-w-0"><p className="truncate font-heading font-semibold">{c.title}</p><p className="truncate text-sm text-slate-400">{c.track_title} · {c.owner_name}</p></div>
      </div>
      <p className="mt-3 line-clamp-2 text-sm text-slate-300">{c.brief}</p>
      <div className="mt-4 flex flex-wrap gap-2 text-xs">
        <span className="inline-flex items-center gap-1 rounded-full bg-lime-300/10 px-2.5 py-1 text-lime-200"><BadgeEuro className="size-3.5" /> €{c.budget_eur} budget</span>
        <span className="rounded-full bg-white/5 px-2.5 py-1">{c.compensation}</span>
        {c.platforms.map((p) => <span key={p} className="rounded-full bg-white/5 px-2.5 py-1">{p}</span>)}
      </div>
      <p className="mt-auto pt-4 font-mono text-[11px] text-slate-500">{c.applications} applied · {c.accepted} accepted · {c.submissions} delivered · due {c.deadline}{c.is_demo ? " · demo campaign" : ""}</p>
    </Link>
  );
}

export default function Creators() {
  const [sp] = useSearchParams();
  const { me } = useMe();
  const preset = sp.get("new") ?? "";
  const [open, setOpen] = useState(!!preset);
  const camps = useQuery({ queryKey: ["campaigns"], queryFn: () => apiGet<Campaign[]>("/campaigns") });
  const creators = useQuery({ queryKey: ["creators", !!me], queryFn: () => apiGet<CreatorProfile[]>("/creators") });
  const leaders = useQuery({ queryKey: ["leaderboard"], queryFn: () => apiGet<LeaderRow[]>("/creators/leaderboard") });
  const mine = useQuery({ queryKey: ["my-applications"], queryFn: () => apiGet<Application[]>("/me/applications"), enabled: me?.role === "creator" });
  const canLaunch = me && ["artist", "partner"].includes(me.role);
  return (
    <div>
      <PageHeader over="Creators Hub" color="text-lime-300" title={<>Where songs meet <span className="text-lime-300">creators</span></>}
        sub="Artists launch paid UGC campaigns with ready-made hypeJACK videos. Creators apply, download packs, post and deliver."
        right={canLaunch ? <button onClick={() => setOpen(true)} data-testid="creators-new-campaign" className="inline-flex items-center gap-2 rounded-full bg-lime-300 px-5 py-2.5 text-sm font-semibold text-black"><Megaphone className="size-4" /> New campaign</button>
          : !me ? <Link to="/sign-in" className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black" data-testid="creators-sign-in">Sign in to join</Link> : null} />
      <Tabs defaultValue="campaigns">
        <TabsList className="mb-6">
          <TabsTrigger value="campaigns" data-testid="creators-tab-campaigns">Open campaigns</TabsTrigger>
          <TabsTrigger value="creators" data-testid="creators-tab-profiles">Creators</TabsTrigger>
          <TabsTrigger value="leaderboard" data-testid="creators-tab-leaderboard">Leaderboard</TabsTrigger>
          {me?.role === "creator" && <TabsTrigger value="mine" data-testid="creators-tab-mine">My applications</TabsTrigger>}
        </TabsList>
        <TabsContent value="campaigns">
          {camps.data?.length === 0 && <Empty title="No open campaigns" body="Artists can launch one from the Studio." />}
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{(camps.data ?? []).map((c) => <CampaignCard key={c.id} c={c} />)}</div>
        </TabsContent>
        <TabsContent value="creators">
          <p className="mb-4 text-xs text-slate-500">Demo creator profiles illustrate the marketplace — audience figures are sample data, not real accounts. Compatibility uses your favourite genres and engagement rate.</p>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {(creators.data ?? []).map((c) => (
              <div key={c.id} className="rounded-3xl border border-white/5 bg-[#12141D] p-5" data-testid={`creator-card-${c.handle}`}>
                <div className="flex items-center gap-3"><img src={c.avatar_url} alt="" className="size-12 rounded-full object-cover" /><div><p className="font-semibold">{c.name}</p><p className="text-xs text-slate-400">@{c.handle}</p></div>
                  <span className="ml-auto rounded-full bg-lime-300/15 px-2 py-1 font-mono text-xs text-lime-200" title="Compatibility">{c.compatibility}%</span></div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div><p className="font-mono text-sm font-semibold">{compact(c.followers)}</p><p className="text-[10px] text-slate-500">followers</p></div>
                  <div><p className="font-mono text-sm font-semibold">{compact(c.avg_views)}</p><p className="text-[10px] text-slate-500">avg views</p></div>
                  <div><p className="font-mono text-sm font-semibold">{c.engagement_rate}%</p><p className="text-[10px] text-slate-500">engagement</p></div>
                </div>
                <p className="mt-3 text-xs text-slate-400">Audience {c.audience_age} · top {c.audience_top_country}</p>
                <p className="text-xs text-slate-400">{c.genres.join(", ")} · {c.platforms.join(", ")}</p>
                <p className="mt-2 text-sm text-lime-200">{c.rate_eur}</p>
                {c.is_demo && <p className="mt-2 font-mono text-[10px] text-slate-600">Demo profile</p>}
              </div>
            ))}
          </div>
        </TabsContent>
        <TabsContent value="leaderboard">
          <div className="rounded-3xl border border-white/5 bg-[#12141D] p-5" data-testid="creator-leaderboard">
            <div className="mb-3 flex items-center gap-2"><Trophy className="size-5 text-amber-300" /><Overline color="text-amber-300">Top creators by delivered campaigns</Overline></div>
            {leaders.data?.length === 0 && <p className="text-sm text-slate-500">No campaign deliveries yet — the board fills with real accepted and delivered work.</p>}
            {(leaders.data ?? []).map((l, i) => <div key={l.creator_id} className="flex items-center gap-3 border-t border-white/5 py-3"><span className="w-6 font-mono text-amber-300">{i + 1}</span><Users className="size-4 text-slate-500" /><span className="flex-1">{l.name} <span className="text-slate-500">@{l.handle}</span></span><span className="font-mono text-sm">{l.delivered} delivered · {l.accepted} accepted</span></div>)}
          </div>
        </TabsContent>
        <TabsContent value="mine">
          {mine.data?.length === 0 && <Empty title="No applications yet" body="Open a campaign and apply." />}
          <div className="space-y-2">{(mine.data ?? []).map((a) => <Link key={a.id} to={`/creators/campaign/${a.campaign_id}`} data-testid={`my-application-${a.id}`} className="flex justify-between rounded-xl border border-white/5 bg-[#12141D] p-4 hover:border-white/20"><span>@{a.handle} · {a.pitch.slice(0, 60)}</span><span className="capitalize text-lime-200">{a.status}</span></Link>)}</div>
        </TabsContent>
      </Tabs>
      {canLaunch && <NewCampaign open={open} setOpen={setOpen} preset={preset} />}
    </div>
  );
}
