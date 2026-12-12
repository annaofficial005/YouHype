import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mic, Radio as RadioIcon, Star, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPost, errMsg } from "@/lib/api";
import type { RadioOut, Track } from "@/lib/types";
import { useMe } from "@/lib/hooks";
import { Cover, Empty, Overline, PageHeader, PlayButton } from "@/components/common";
import { RADIO_IMG } from "@/lib/assets";
import UndergroundChart from "@/components/UndergroundChart";

const CHALLENGES = [
  { t: "Head-to-head Friday", d: "Two emerging tracks, one hour, listeners vote on YouHype. Winner gets a second spin." },
  { t: "Revive Request Hour", d: "Top-voted REVIVE classic of the week, introduced live alongside a new artist with a similar sound." },
  { t: "Studio Drop-in", d: "Weekly #1 artist joins a proposed live interview segment." },
];

export default function OnAir() {
  const { me, isSignedIn } = useMe();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["radio", isSignedIn], queryFn: () => apiGet<RadioOut>("/radio"), refetchInterval: 15000 });
  const mine = useQuery({ queryKey: ["studio-tracks"], queryFn: () => apiGet<Track[]>("/studio/tracks"), enabled: !!me && ["artist", "partner"].includes(me.role) });
  const [pick, setPick] = useState("");
  const inv = () => qc.invalidateQueries({ queryKey: ["radio"] });
  const vote = useMutation({ mutationFn: (eid: string) => apiPost<RadioOut>(`/radio/${eid}/vote`), onSuccess: () => { toast.success("Vote counted for this week's chart"); inv(); qc.invalidateQueries({ queryKey: ["me"] }); }, onError: (e) => toast.error(errMsg(e)) });
  const enter = useMutation({ mutationFn: () => apiPost(`/radio/enter`, { track_id: pick }), onSuccess: () => { toast.success("Track entered into this week's competition"); setPick(""); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const shortlist = useMutation({ mutationFn: (eid: string) => apiPost(`/radio/${eid}/shortlist`), onSuccess: () => { toast.success("Shortlisted for potential airplay"); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const d = q.data;
  return (
    <div>
      <div className="relative -mx-4 -mt-6 mb-8 overflow-hidden px-4 pb-8 pt-12 md:-mx-8 md:-mt-10 md:px-8">
        <img src={RADIO_IMG} alt="" className="absolute inset-0 size-full object-cover opacity-25" />
        <div className="absolute inset-0 bg-gradient-to-b from-sky-900/30 to-[#0B0C10]" />
        <div className="relative"><PageHeader over={`ON AIR · week ${d?.week ?? ""}`} color="text-sky-300" title={<>The weekly <span className="text-sky-300">radio chart</span> you control</>}
          sub="Artists enter one track a week. Listeners get 3 votes per week. Radio partners can shortlist tracks for potential airplay." /></div>
      </div>
      <UndergroundChart />
      <div className="grid gap-8 lg:grid-cols-3">
        <section className="lg:col-span-2" data-testid="radio-chart">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-heading text-xl font-semibold">This week's competition</h2>
            {isSignedIn && <span className="font-mono text-xs text-sky-200" data-testid="radio-votes-left">{d?.my_votes_left ?? 0} votes left this week</span>}</div>
          {d && d.entries.length === 0 && <Empty title="No entries yet" body="Artists can enter a track below." />}
          <ol className="space-y-2">
            {(d?.entries ?? []).map((e, i) => (
              <li key={e.id} className="flex items-center gap-3 rounded-2xl border border-sky-400/10 bg-[#0D131B] p-3" data-testid={`radio-entry-${e.id}`}>
                <span className="w-7 text-center font-heading text-xl font-bold text-sky-300">{i + 1}</span>
                <Cover src={e.track.cover_url} alt="" className="size-12 rounded-lg" />
                <div className="min-w-0 flex-1"><p className="truncate font-semibold">{e.track.title}</p><p className="truncate text-xs text-slate-400">{e.track.artist_name}{e.shortlisted_by.length ? ` · shortlisted by ${e.shortlisted_by.join(", ")}` : ""}</p></div>
                <PlayButton track={e.track} queue={d?.entries.map((x) => x.track)} className="size-9" />
                <span className="w-10 text-right font-mono text-sm">{e.votes}</span>
                <button onClick={() => (isSignedIn ? vote.mutate(e.id) : toast("Sign in to vote"))} disabled={e.voted || vote.isPending} data-testid={`radio-vote-${e.id}`}
                  className="inline-flex items-center gap-1 rounded-full bg-sky-400 px-3 py-1.5 text-xs font-semibold text-black disabled:bg-sky-400/20 disabled:text-sky-200"><ThumbsUp className="size-3.5" /> {e.voted ? "Voted" : "Vote"}</button>
                {me?.role === "partner" && <button onClick={() => shortlist.mutate(e.id)} data-testid={`radio-shortlist-${e.id}`} aria-label="Shortlist for airplay" className="grid size-8 place-items-center rounded-full border border-amber-300/40 text-amber-200"><Star className="size-4" /></button>}
              </li>
            ))}
          </ol>
          {me && ["artist", "partner"].includes(me.role) && (
            <div className="mt-6 flex flex-wrap gap-2 rounded-2xl border border-white/5 bg-[#12141D] p-4" data-testid="radio-enter-form">
              <select value={pick} onChange={(e) => setPick(e.target.value)} className="h-10 flex-1 rounded-full border border-white/10 bg-[#181B28] px-4 text-sm" data-testid="radio-enter-select">
                <option value="">Enter one of your tracks…</option>{(mine.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
              <button disabled={!pick || enter.isPending} onClick={() => enter.mutate()} data-testid="radio-enter-button" className="rounded-full bg-white px-5 text-sm font-semibold text-black disabled:opacity-40">Enter competition</button>
            </div>
          )}
        </section>
        <aside className="space-y-6">
          <div className="rounded-3xl border border-sky-400/15 bg-[#0D131B] p-5" data-testid="radio-partners">
            <Overline color="text-sky-300">Radio partners</Overline>
            <div className="mt-3 space-y-3">{(d?.partners ?? []).map((p) => (
              <div key={p.name} className="rounded-xl border border-white/5 p-3"><div className="flex items-center gap-2"><RadioIcon className="size-4 text-sky-300" /><b className="text-sm">{p.name}</b>
                <span className="ml-auto rounded-full border border-amber-300/40 px-2 py-0.5 font-mono text-[10px] uppercase text-amber-200">{p.status}</span></div>
                <p className="mt-1 text-xs text-slate-400">{p.description}</p></div>
            ))}</div>
            <p className="mt-3 text-[11px] text-slate-500">“Proposed” means no agreement is signed. No radio station is currently integrated.</p>
          </div>
          <div className="rounded-3xl border border-sky-400/30 bg-gradient-to-br from-sky-500/15 to-pink-500/10 p-5" data-testid="radio-callin">
            <Overline color="text-sky-300">Call-in contest · in-app</Overline>
            <p className="mt-2 text-sm text-slate-200">“Call in” = vote in the app. Every weekly vote earns <b>+2 HypePoints</b> (once per entry) that you spend in Rewards on prizes from Dorna, Coca-Cola, LIDL, URSUS, eMAG and BUMBU. 3 calls per week.</p>
            <p className="mt-2 font-mono text-xs text-sky-200">{isSignedIn ? `${d?.my_votes_left ?? 0} calls left this week` : "Sign in to call in"}</p>
          </div>
          <div className="rounded-3xl border border-white/5 bg-[#12141D] p-5"><Overline color="text-pink-300">Proposed live radio challenges</Overline>
            {CHALLENGES.map((c) => <div key={c.t} className="mt-3 flex gap-3"><Mic className="mt-0.5 size-4 shrink-0 text-pink-300" /><div><p className="text-sm font-semibold">{c.t}</p><p className="text-xs text-slate-400">{c.d}</p></div></div>)}
          </div>
        </aside>
      </div>
    </div>
  );
}
