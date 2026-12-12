import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Coins, Gift } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPost, errMsg } from "@/lib/api";
import type { Redemption, RewardsOut } from "@/lib/types";
import { useMe } from "@/lib/hooks";
import { Overline, PageHeader } from "@/components/common";

const KINDS = ["record label", "producer", "radio station", "festival", "influencer", "brand"] as const;

export default function Rewards() {
  const { isSignedIn } = useMe();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["rewards", isSignedIn], queryFn: () => apiGet<RewardsOut>("/rewards") });
  const redeem = useMutation({
    mutationFn: (id: string) => apiPost<Redemption>(`/rewards/${id}/redeem`),
    onSuccess: (r) => { toast.success(`Redeemed ${r.reward_name} — code ${r.code}`); qc.invalidateQueries({ queryKey: ["rewards"] }); qc.invalidateQueries({ queryKey: ["me"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const [f, setF] = useState({ organization: "", kind: "record label" as (typeof KINDS)[number], email: "", message: "" });
  const inquiry = useMutation({ mutationFn: () => apiPost<{ message: string }>("/partners/inquiry", f), onSuccess: (r) => { toast.success(r.message); setF({ organization: "", kind: "record label", email: "", message: "" }); }, onError: (e) => toast.error(errMsg(e)) });
  const d = q.data;
  const inp = "h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm outline-none focus:border-amber-300/60";
  return (
    <div>
      <PageHeader over="Rewards & partnerships" color="text-amber-300" title={<>Earn <span className="text-amber-300">HypePoints</span> for real discovery</>}
        sub="Points come from genuine activity and are capped daily. Votes earn the same points whoever you vote for — we never reward manipulated voting or fake engagement."
        right={<div className="rounded-3xl border border-amber-300/30 bg-amber-300/10 px-6 py-4 text-center" data-testid="rewards-balance"><p className="font-mono text-4xl font-bold text-amber-200">{isSignedIn ? d?.points ?? 0 : "—"}</p><p className="text-xs text-amber-100/70">{isSignedIn ? "your HypePoints" : <Link to="/sign-in" className="underline">sign in to earn</Link>}</p></div>} />
      <div className="mb-8 flex flex-wrap items-center gap-3 rounded-3xl border border-amber-300/20 bg-gradient-to-r from-amber-400/10 via-orange-500/10 to-pink-500/10 p-5" data-testid="rewards-sponsors">
        <span className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-300">Official rewards sponsors</span>
        {["Dorna", "Coca-Cola", "LIDL", "URSUS", "eMAG", "BUMBU"].map((n) => <span key={n} className="rounded-full border border-white/20 bg-black/40 px-4 py-1.5 font-heading text-lg font-extrabold" data-testid={`sponsor-${n.toLowerCase().replace(/[^a-z]/g, "")}`}>{n}</span>)}
        <span className="text-sm text-slate-300">offer real products, vouchers and festival experiences you can unlock with HypePoints.</span>
      </div>
      <div className="grid gap-8 lg:grid-cols-3">
        <section className="lg:col-span-2" data-testid="rewards-marketplace">
          <h2 className="mb-4 font-heading text-xl font-semibold">Rewards marketplace</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {(d?.rewards ?? []).map((r) => (
              <div key={r.id} className="overflow-hidden rounded-3xl border border-amber-300/10 bg-[#15120A]" data-testid={`reward-${r.id}`}>
                <div className="relative h-32"><img src={r.image_url} alt="" loading="lazy" className="size-full object-cover" /><span className="absolute left-3 top-3 rounded-full bg-black/70 px-2 py-0.5 font-mono text-[10px] uppercase text-amber-200">{r.status_label}</span></div>
                <div className="space-y-1 p-4">
                  <p className="font-heading font-semibold">{r.name}</p><p className="text-xs text-slate-400">{r.description}</p>
                  <div className="flex items-center justify-between pt-2"><span className="flex items-center gap-1 font-mono text-sm text-amber-200"><Coins className="size-4" /> {r.cost}</span><span className="text-[11px] text-slate-500">{r.stock} left</span></div>
                  <button disabled={!isSignedIn || redeem.isPending || r.stock <= 0 || (d?.points ?? 0) < r.cost} onClick={() => { if (confirm(`Redeem ${r.name} for ${r.cost} HypePoints?`)) redeem.mutate(r.id); }}
                    data-testid={`reward-redeem-${r.id}`} className="mt-2 w-full rounded-full bg-amber-300 py-2 text-sm font-semibold text-black disabled:bg-white/10 disabled:text-slate-500">
                    {(d?.points ?? 0) < r.cost ? `Need ${r.cost - (d?.points ?? 0)} more` : "Redeem"}</button>
                </div>
              </div>
            ))}
          </div>
          {d && d.redemptions.length > 0 && <div className="mt-6 rounded-2xl border border-white/5 bg-[#12141D] p-4" data-testid="rewards-redemptions"><Overline color="text-amber-300">Your redemptions</Overline>
            {d.redemptions.map((r) => <p key={r.id} className="mt-2 text-sm">{r.reward_name} · <span className="font-mono text-amber-200">{r.code}</span></p>)}</div>}
        </section>
        <aside className="space-y-6">
          <div className="rounded-3xl border border-white/5 bg-[#12141D] p-5" data-testid="rewards-earn-rules"><Overline color="text-amber-300">How to earn</Overline>
            {(d?.earn_rules ?? []).map((r) => <div key={r.action} className="mt-2 flex justify-between text-sm"><span className="text-slate-300">{r.action}</span><span className="font-mono text-amber-200">{r.action === "Daily cap" ? r.points : `+${r.points}`}</span></div>)}</div>
          {isSignedIn && <div className="rounded-3xl border border-white/5 bg-[#12141D] p-5" data-testid="rewards-ledger"><Overline color="text-amber-300">Points history</Overline>
            {(d?.ledger ?? []).length === 0 && <p className="mt-2 text-sm text-slate-500">No points yet.</p>}
            {(d?.ledger ?? []).slice(0, 12).map((l) => <div key={l.id} className="mt-2 flex justify-between gap-2 text-sm"><span className="truncate text-slate-300">{l.label}</span><span className={`font-mono ${l.points < 0 ? "text-rose-300" : "text-lime-300"}`}>{l.points > 0 ? "+" : ""}{l.points}</span></div>)}</div>}
        </aside>
      </div>
      <section className="mt-12 grid gap-6 rounded-3xl border border-white/5 bg-[linear-gradient(135deg,rgba(251,191,36,0.08),rgba(236,72,153,0.06))] p-6 md:grid-cols-2 md:p-8" data-testid="partnerships">
        <div><Building2 className="size-7 text-amber-300" /><h2 className="mt-3 font-heading text-2xl font-bold">Partner with YouHype</h2>
          <p className="mt-2 text-slate-300">Record labels, producers, radio stations, festivals, influencers and brands: discover emerging artists, sponsor challenges, offer rewards or run REVIVE catalog campaigns.</p>
          <p className="mt-3 text-xs text-slate-500">Submitting the form starts a conversation — it doesn't create or imply a partnership.</p></div>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); inquiry.mutate(); }}>
          <input required minLength={2} placeholder="Organization" value={f.organization} onChange={(e) => setF({ ...f, organization: e.target.value })} className={inp} data-testid="partner-org-input" />
          <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as (typeof KINDS)[number] })} className={inp + " bg-[#181B28] capitalize"} data-testid="partner-kind-select">{KINDS.map((k) => <option key={k} value={k}>{k}</option>)}</select>
          <input required type="email" placeholder="Work email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={inp} data-testid="partner-email-input" />
          <textarea required minLength={10} rows={3} placeholder="What would you like to do together?" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} className={inp + " h-auto py-2"} data-testid="partner-message-input" />
          <button disabled={inquiry.isPending} data-testid="partner-submit-button" className="inline-flex items-center gap-2 rounded-full bg-amber-300 px-6 py-2.5 font-semibold text-black"><Gift className="size-4" /> Send inquiry</button>
        </form>
      </section>
    </div>
  );
}
