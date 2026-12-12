import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, useScroll, useTransform } from "motion/react";
import { QRCodeSVG } from "qrcode.react";
import { CalendarDays, Crown, Download, ExternalLink, Megaphone, Mic2, QrCode, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPost, errMsg } from "@/lib/api";
import type { Contest, FestivalEvent, Track } from "@/lib/types";
import { useMe } from "@/lib/hooks";
import { Cover, NibiruBadge, Overline } from "@/components/common";
import { NIBIRU } from "@/lib/assets";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";

function Register({ c }: { c: Contest }) {
  const qc = useQueryClient();
  const { me } = useMe();
  const tracks = useQuery({ queryKey: ["studio-tracks"], queryFn: () => apiGet<Track[]>("/studio/tracks") });
  const [f, setF] = useState({ track_id: "", stage_name: me?.display_name ?? "", bio: "", slot: "21:00", rights_confirmed: false });
  const m = useMutation({ mutationFn: () => apiPost(`/contests/${c.id}/register`, f), onSuccess: () => { toast.success("You're registered!"); qc.invalidateQueries({ queryKey: ["festival"] }); }, onError: (e) => toast.error(errMsg(e)) });
  const inp = "h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm outline-none";
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); m.mutate(); }} data-testid={`register-form-${c.id}`}>
      <select required value={f.track_id} onChange={(e) => setF({ ...f, track_id: e.target.value })} className={inp + " bg-[#181B28]"} data-testid="register-track-select">
        <option value="">Song you'll perform</option>{(tracks.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select>
      <input required minLength={2} value={f.stage_name} onChange={(e) => setF({ ...f, stage_name: e.target.value })} placeholder="Stage name" className={inp} data-testid="register-stage-name" />
      <textarea required minLength={10} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} placeholder="Short bio for the audience" rows={3} className={inp + " h-auto py-2"} data-testid="register-bio" />
      <select value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value })} className={inp + " bg-[#181B28]"} data-testid="register-slot">{["20:00", "20:30", "21:00", "21:30", "22:00"].map((s) => <option key={s}>{s}</option>)}</select>
      <label className="flex items-start gap-2 text-xs text-slate-300"><Checkbox checked={f.rights_confirmed} onCheckedChange={(v) => setF({ ...f, rights_confirmed: !!v })} data-testid="register-rights" /> I own the rights to perform this song publicly.</label>
      <button disabled={m.isPending || !f.rights_confirmed} data-testid="register-submit" className="w-full rounded-full bg-orange-400 py-2.5 font-semibold text-black disabled:opacity-40">Register as performer</button>
    </form>
  );
}

function ContestCard({ c }: { c: Contest }) {
  const { me } = useMe();
  const [qr, setQr] = useState(false);
  const [reg, setReg] = useState(false);
  const url = `${window.location.origin}/vote/${c.id}`;
  const total = c.performers.reduce((s, p) => s + p.votes, 0);
  return (
    <div className="rounded-3xl border border-orange-500/15 bg-[#140E0A]/80 p-5 backdrop-blur" data-testid={`contest-${c.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2.5 py-1 font-mono text-[10px] uppercase ${c.status === "voting" ? "bg-lime-300 text-black" : c.status === "registration" ? "bg-orange-400/20 text-orange-200" : "bg-white/10"}`}>{c.status === "voting" ? "Voting live" : c.status}</span>
        <span className="flex items-center gap-1 text-xs text-slate-400"><CalendarDays className="size-3.5" /> {c.date} · {c.stage}</span>
      </div>
      <h3 className="mt-3 font-heading text-xl font-bold">{c.name}</h3>
      <p className="mt-1 text-sm text-slate-400">{c.prize}</p>
      <div className="mt-4 space-y-2" data-testid={`contest-ranking-${c.id}`}>
        {c.performers.length === 0 && <p className="text-sm text-slate-500">No performers registered yet.</p>}
        {c.performers.map((p, i) => (
          <div key={p.id} className="flex items-center gap-3">
            <span className="w-5 font-mono text-sm text-orange-300">{i === 0 && p.votes > 0 ? <Crown className="size-4" /> : i + 1}</span>
            <Cover src={p.cover_url} alt="" className="size-9 rounded-lg" />
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{p.stage_name}</p><p className="truncate text-[11px] text-slate-500">{p.slot} · {p.track_title}</p>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/5"><motion.div className="h-full bg-gradient-to-r from-orange-400 to-pink-500" animate={{ width: `${total ? (p.votes / total) * 100 : 0}%` }} /></div></div>
            <span className="font-mono text-sm">{p.votes}</span>
          </div>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <button onClick={() => setQr(true)} data-testid={`contest-qr-button-${c.id}`} className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-black"><QrCode className="size-4" /> QR voting</button>
        <Link to={`/vote/${c.id}`} data-testid={`contest-vote-link-${c.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2 text-sm">Voting page <ExternalLink className="size-3.5" /></Link>
        {c.status !== "closed" && me?.role === "artist" && <button onClick={() => setReg(true)} data-testid={`contest-register-button-${c.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-orange-400/50 px-4 py-2 text-sm text-orange-200"><Mic2 className="size-4" /> Apply to perform</button>}
        {c.status !== "closed" && !me && <Link to="/sign-in" data-testid={`contest-register-signin-${c.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-orange-400/50 px-4 py-2 text-sm text-orange-200">Artists: sign in to apply</Link>}
      </div>
      <Dialog open={qr} onOpenChange={setQr}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Scan to vote · {c.name}</DialogTitle></DialogHeader>
          <div className="mx-auto rounded-2xl bg-white p-4" data-testid="contest-qr-code"><QRCodeSVG value={url} size={220} /></div>
          <p className="break-all text-center font-mono text-xs text-slate-400">{url}</p>
          <a href={`/api/contests/${c.id}/qr.png`} download data-testid="contest-qr-download" className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-black"><Download className="size-4" /> Download QR (PNG)</a>
        </DialogContent>
      </Dialog>
      <Dialog open={reg} onOpenChange={setReg}>
        <DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Register for {c.name}</DialogTitle></DialogHeader><Register c={c} /></DialogContent>
      </Dialog>
    </div>
  );
}

export default function Live() {
  const q = useQuery({ queryKey: ["festival"], queryFn: () => apiGet<FestivalEvent[]>("/festival"), refetchInterval: 5000 });
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 600], [0, 180]);
  const scale = useTransform(scrollY, [0, 600], [1.05, 1.2]);
  const ev = q.data?.[0];
  return (
    <div>
      <section className="relative -mx-4 -mt-6 h-[78vh] min-h-[520px] overflow-hidden md:-mx-8 md:-mt-10" data-testid="live-hero">
        <motion.img style={{ y, scale }} src={NIBIRU.hero} alt="Concept main stage inspired by NIBIRU" className="absolute inset-0 size-full object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,12,16,0.2),rgba(11,12,16,0.6)_60%,#0B0C10)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_30%,rgba(249,115,22,0.3),transparent_50%)]" />
        <div className="relative flex h-full flex-col justify-end gap-4 px-4 pb-12 md:px-12">
          <NibiruBadge />
          <Overline color="text-orange-300">Live & Festivals · NIBIRU experience</Overline>
          <h1 className="max-w-3xl font-heading text-4xl font-extrabold leading-[1.02] tracking-tight md:text-7xl">From the feed <span className="bg-gradient-to-r from-orange-300 to-pink-500 bg-clip-text text-transparent">to the stage.</span></h1>
          <p className="max-w-xl text-slate-300">{ev?.description ?? "A proposed secondary-stage format at NIBIRU, the Romanian entertainment destination."}</p>
          <p className="font-mono text-xs text-orange-200/80" data-testid="live-status-label">{ev?.venue} · {ev?.dates} · {ev?.status_label}</p>
        </div>
      </section>
      <section className="mt-10 grid gap-4 md:grid-cols-12">
        {[{ img: NIBIRU.stage, t: "Secondary stages", d: "Emerging artists perform one song each." }, { img: NIBIRU.arch, t: "The destination", d: "Immersive architecture and entertainment areas." }, { img: NIBIRU.crowd, t: "The crowd decides", d: "Scan the QR, vote once per device." }].map((g, i) => (
          <div key={g.t} className={`group relative h-64 overflow-hidden rounded-3xl md:h-80 ${i === 0 ? "md:col-span-6" : "md:col-span-3"}`}>
            <img src={g.img} alt={g.t} loading="lazy" className="size-full object-cover transition-transform duration-700 group-hover:scale-110" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
            <div className="absolute bottom-4 left-4 right-4"><p className="font-heading text-lg font-bold">{g.t}</p><p className="text-sm text-slate-300">{g.d}</p></div>
            <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2 py-0.5 font-mono text-[10px] text-orange-200">concept visual</span>
          </div>
        ))}
      </section>
      <section className="mt-12" data-testid="live-contests">
        <Overline color="text-orange-300">Competition schedule & live rankings</Overline>
        <p className="mt-1 text-sm text-slate-500">Rankings refresh automatically every 5 seconds. Fraud prevention: one vote per device and per account per contest, max 5 per network.</p>
        <div className="mt-5 grid gap-5 lg:grid-cols-3">{(ev?.contests ?? []).map((c) => <ContestCard key={c.id} c={c} />)}</div>
      </section>
      <section className="mt-12 grid gap-4 md:grid-cols-3" data-testid="live-opportunities">
        {[{ i: Crown, t: "Festival performance", d: "Winners are proposed for an opening slot on a larger stage." }, { i: Megaphone, t: "Promo campaign", d: "A hypeJACK creator campaign for the winning song." }, { i: Sparkles, t: "Industry visibility", d: "Shortlisted for proposed label, producer and radio partners." }].map(({ i: Icon, t, d }) => (
          <div key={t} className="rounded-3xl border border-orange-500/15 bg-[#140E0A] p-6"><Icon className="size-6 text-orange-300" /><p className="mt-3 font-heading font-semibold">{t}</p><p className="text-sm text-slate-400">{d}</p></div>
        ))}
      </section>
      <p className="mt-8 text-xs text-slate-500">NIBIRU is an official YouHype rewards sponsor (festival passes, VIP and backstage rewards). The live-stage contest format is proposed and dates are not final. Images are AI-generated concept visuals inspired by NIBIRU, not official photographs.</p>
    </div>
  );
}
