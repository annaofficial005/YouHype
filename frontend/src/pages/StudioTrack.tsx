import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Crosshair, Download, Eye, EyeOff, ImagePlus, Loader2, Megaphone, Package, Pencil, Play, RefreshCw, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPost, apiPut, apiUpload, errMsg } from "@/lib/api";
import type { CreativeKit, MediaOut, Track, Video, VideoEdit, VideoParams, VideoStyle, Platform } from "@/lib/types";
import { fmt, useMe } from "@/lib/hooks";
import { Empty, Overline, RequireAuth } from "@/components/common";
import { AnalysisPanel } from "@/pages/TrackPage";
import { HIGHLIGHT_COLORS, Waveform } from "@/components/Waveform";
import { PostButton } from "@/components/PostDialog";
import { usePlayer } from "@/lib/player";
import { toPlay } from "@/lib/hooks";
import { Area, AreaChart, CartesianGrid, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const STYLES: VideoStyle[] = ["trending", "dance challenge", "pov", "lifestyle", "storytelling", "festival", "cinematic", "urban", "nostalgic"];
const PLATFORMS: Platform[] = ["TikTok", "Instagram Reels", "YouTube Shorts"];

function Chip({ on, onClick, children, testid }: { on: boolean; onClick: () => void; children: React.ReactNode; testid: string }) {
  return <button type="button" onClick={onClick} data-testid={testid} className={cn("rounded-full border px-3 py-1.5 text-sm capitalize transition-colors", on ? "border-cyan-300 bg-cyan-400/15 text-white" : "border-white/10 text-slate-300 hover:border-white/30")}>{children}</button>;
}

function SignalPicker({ track, duration, pick, setPick }: { track: Track; duration: number; pick: number | null; setPick: (t: number | null) => void }) {
  const a = track.analysis;
  const player = usePlayer();
  if (!a) return null;
  const maxStart = Math.max(0, Math.floor(a.duration - Math.min(duration, a.duration)));
  const data = a.energy_curve.map((e, i) => ({ t: i, energy: Math.round(e * 100), section: a.sections.find((s) => s.start <= i && i < s.end)?.label ?? "" }));
  const chosen = pick !== null ? Math.min(pick, maxStart) : null;
  const curve = chosen !== null ? a.energy_curve.slice(chosen, chosen + duration) : [];
  const segEnergy = curve.length ? Math.round((curve.reduce((x, y) => x + y, 0) / curve.length) * 100) : 0;
  const choose = (t: number) => setPick(Math.max(0, Math.min(Math.round(t), maxStart)));
  const preview = () => { if (chosen !== null) player.play(toPlay(track), undefined, chosen, chosen + duration); };
  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-black/30 p-4" data-testid="signal-picker">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="flex items-center gap-2 font-heading font-semibold"><Crosshair className="size-4 text-pink-300" /> Signal analysis · choose your segment</p>
          <p className="text-xs text-slate-400">Energy (RMS loudness) per second with detected sections and the 3 AI highlights. Click the chart or waveform to place a {duration}s segment.</p></div>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => setPick(null)} data-testid="segment-auto" className={cn("rounded-full border px-3 py-1.5 text-xs", pick === null ? "border-cyan-300 bg-cyan-400/15" : "border-white/15")}>Auto · 3 highlights</button>
          {a.highlights.map((h) => (
            <button type="button" key={h.rank} onClick={() => choose(h.start)} data-testid={`segment-use-highlight-${h.rank}`}
              className={cn("rounded-full border px-3 py-1.5 text-xs", chosen === Math.min(Math.round(h.start), maxStart) ? "bg-white/10" : "")} style={{ borderColor: HIGHLIGHT_COLORS[h.rank - 1] }}>#{h.rank}</button>
          ))}
        </div>
      </div>
      <div className="h-44 cursor-crosshair" data-testid="signal-energy-chart">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} onClick={(e: unknown) => { const l = (e as { activeLabel?: string | number } | null)?.activeLabel; if (l !== undefined) choose(Number(l)); }}>
            <defs><linearGradient id="eg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#22D3EE" stopOpacity={0.6} /><stop offset="1" stopColor="#22D3EE" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid stroke="#1E2235" vertical={false} />
            <XAxis dataKey="t" stroke="#64748B" fontSize={10} tickFormatter={(v: number) => fmt(v)} />
            <YAxis stroke="#64748B" fontSize={10} width={26} domain={[0, 100]} />
            <Tooltip contentStyle={{ background: "#12141D", border: "1px solid #1E2235", borderRadius: 12 }} labelFormatter={(l: string) => `${fmt(Number(l))} · click to start here`} />
            {a.highlights.map((h) => <ReferenceArea key={h.rank} x1={Math.round(h.start)} x2={Math.min(data.length - 1, Math.round(h.end))} fill={HIGHLIGHT_COLORS[h.rank - 1]} fillOpacity={0.12} />)}
            {chosen !== null && <ReferenceArea x1={chosen} x2={Math.min(data.length - 1, chosen + duration)} fill="#FFFFFF" fillOpacity={0.18} stroke="#FFFFFF" strokeDasharray="4 3" />}
            {a.sections.map((s) => <ReferenceLine key={s.start} x={s.start} stroke="#475569" strokeDasharray="2 4" />)}
            <Area type="monotone" dataKey="energy" stroke="#22D3EE" fill="url(#eg)" strokeWidth={2} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <Waveform peaks={a.waveform} duration={a.duration} height={56} testid="signal-waveform"
        highlights={chosen !== null ? [{ ...a.highlights[0], rank: 1, start: chosen, end: chosen + duration, label: "Your pick" }] : a.highlights}
        progress={player.current?.id === track.id ? player.time : 0} onSeek={choose} />
      <div className="flex flex-wrap items-center gap-3">
        <input type="range" min={0} max={maxStart} step={1} value={chosen ?? 0} onChange={(e) => choose(Number(e.target.value))} aria-label="Segment start" data-testid="segment-start-slider" className="min-w-40 flex-1 accent-pink-500" />
        <span className="font-mono text-xs text-slate-300" data-testid="segment-summary">{chosen === null ? "Auto: one video per ranked highlight" : `${fmt(chosen)} – ${fmt(chosen + duration)} · energy ${segEnergy}`}</span>
        <button type="button" onClick={preview} disabled={chosen === null} data-testid="segment-preview" className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold disabled:opacity-40"><Play className="size-3.5 fill-current" /> Preview segment</button>
      </div>
    </div>
  );
}

function Generator({ track, busy }: { track: Track; busy: boolean }) {
  const qc = useQueryClient();
  const [p, setP] = useState<VideoParams>({ duration: 10, style: "trending", audience: "Gen Z music fans", objective: "Song awareness", platform: "TikTok", visual_source: "cover", media_ids: [] });
  const [media, setMedia] = useState<MediaOut[]>([]);
  const upload = useMutation({
    mutationFn: (f: File) => { const fd = new FormData(); fd.append("file", f); return apiUpload<MediaOut>("/studio/media", fd); },
    onSuccess: (m) => { setMedia((x) => [...x, m]); setP((x) => ({ ...x, visual_source: "uploaded", media_ids: [...x.media_ids, m.id] })); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const [pick, setPick] = useState<number | null>(null);
  const gen = useMutation({
    mutationFn: () => apiPost<Video[]>(`/studio/tracks/${track.id}/generate`, { ...p, custom_start: pick === null ? null : Math.min(pick, Math.max(0, Math.floor((track.analysis?.duration ?? 0) - Math.min(p.duration, track.analysis?.duration ?? 0)))) }),
    onSuccess: () => { toast.success("Rendering 3 videos — AI copy first, then real MP4 encoding"); qc.invalidateQueries({ queryKey: ["videos", track.id] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className="space-y-5 rounded-3xl border border-cyan-400/20 bg-[#0D1418] p-5 md:p-6" data-testid="video-generator">
      <div><Overline color="text-cyan-300">JACKPOT AI · UGC video generator</Overline><h2 className="mt-1 font-heading text-2xl font-bold">Generate 3 promotional videos</h2>
        <p className="text-sm text-slate-400">One video per ranked highlight — or 3 creative variants of the segment you pick — rendered server-side with FFmpeg as real 9:16 MP4s with synced audio.</p></div>
      <SignalPicker track={track} duration={p.duration} pick={pick} setPick={setPick} />
      <div className="space-y-2"><p className="text-xs uppercase tracking-wider text-slate-500">Duration</p>
        <div className="flex gap-2">{([10, 15, 30, 60] as const).map((d) => <Chip key={d} on={p.duration === d} onClick={() => setP({ ...p, duration: d })} testid={`gen-duration-${d}`}>{d === 10 ? "10s · best moment" : `${d}s`}</Chip>)}</div></div>
      <div className="space-y-2"><p className="text-xs uppercase tracking-wider text-slate-500">Content style</p>
        <div className="flex flex-wrap gap-2">{STYLES.map((s) => <Chip key={s} on={p.style === s} onClick={() => setP({ ...p, style: s })} testid={`gen-style-${s.replace(" ", "-")}`}>{s}</Chip>)}</div></div>
      <div className="space-y-2"><p className="text-xs uppercase tracking-wider text-slate-500">Platform</p>
        <div className="flex flex-wrap gap-2">{PLATFORMS.map((s) => <Chip key={s} on={p.platform === s} onClick={() => setP({ ...p, platform: s })} testid={`gen-platform-${s.split(" ")[0].toLowerCase()}`}>{s}</Chip>)}</div></div>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="space-y-1"><span className="text-xs uppercase tracking-wider text-slate-500">Target audience</span>
          <input value={p.audience} maxLength={80} onChange={(e) => setP({ ...p, audience: e.target.value })} data-testid="gen-audience-input" className="h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm outline-none focus:border-cyan-400/60" /></label>
        <label className="space-y-1"><span className="text-xs uppercase tracking-wider text-slate-500">Campaign objective</span>
          <input value={p.objective} maxLength={80} onChange={(e) => setP({ ...p, objective: e.target.value })} data-testid="gen-objective-input" className="h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm outline-none focus:border-cyan-400/60" /></label>
      </div>
      <div className="space-y-2"><p className="text-xs uppercase tracking-wider text-slate-500">Visuals</p>
        <div className="flex flex-wrap gap-2">
          <Chip on={p.visual_source === "cover"} onClick={() => setP({ ...p, visual_source: "cover" })} testid="gen-visual-cover">Real footage, synced to the beat</Chip>
          <Chip on={p.visual_source === "ai"} onClick={() => setP({ ...p, visual_source: "ai" })} testid="gen-visual-ai">AI creator scenes · 2 long sequences</Chip>
          <Chip on={p.visual_source === "uploaded"} onClick={() => setP({ ...p, visual_source: "uploaded" })} testid="gen-visual-uploaded">My uploaded photos</Chip>
        </div>
        {p.visual_source === "ai" && <p className="text-xs text-slate-400">Generates 2 vertical scene images with AI (adds ~30s). Falls back to cover art if image generation fails.</p>}
        {p.visual_source === "uploaded" && (
          <div className="flex flex-wrap items-center gap-2">
            {media.map((m) => <img key={m.id} src={m.url} alt="" className="size-14 rounded-lg object-cover" />)}
            <label className="grid size-14 cursor-pointer place-items-center rounded-lg border border-dashed border-white/20 hover:bg-white/5" data-testid="gen-media-upload">
              {upload.isPending ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-5 text-slate-400" />}
              <input type="file" accept=".jpg,.jpeg,.png,.webp" className="hidden" data-testid="gen-media-input" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ""; }} />
            </label>
          </div>
        )}
      </div>
      <button onClick={() => gen.mutate()} disabled={gen.isPending || busy || (p.visual_source === "uploaded" && p.media_ids.length === 0)} data-testid="gen-submit-button"
        className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-cyan-400 to-pink-500 px-7 py-3 font-semibold text-black transition-opacity disabled:opacity-40">
        {busy ? <><Loader2 className="size-4 animate-spin" /> Rendering in progress…</> : <><Wand2 className="size-4" /> {pick === null ? "Generate 3 videos" : `Generate 3 videos from ${fmt(Math.min(pick, Math.max(0, Math.floor((track.analysis?.duration ?? 0) - Math.min(p.duration, track.analysis?.duration ?? 0)))))}`}</>}
      </button>
    </div>
  );
}

function EditDialog({ v, onClose }: { v: Video; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState<VideoEdit>({ hook: v.hook, captions: v.captions, cta: v.cta, description: v.description, hashtags: v.hashtags });
  const save = useMutation({
    mutationFn: async (render: boolean) => { await apiPut<Video>(`/videos/${v.id}`, f); if (render) await apiPost(`/videos/${v.id}/render`, { regenerate_copy: false }); return render; },
    onSuccess: (r) => { toast.success(r ? "Saved — re-rendering video" : "Saved"); qc.invalidateQueries({ queryKey: ["videos", v.track_id] }); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const inp = "w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm outline-none focus:border-cyan-400/60";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>Edit video #{v.highlight.rank}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <label className="block space-y-1 text-sm">Opening hook<input value={f.hook} maxLength={60} onChange={(e) => setF({ ...f, hook: e.target.value })} className={inp} data-testid="edit-hook-input" /></label>
          <label className="block space-y-1 text-sm">On-screen captions (one per line)<textarea rows={5} value={f.captions.join("\n")} onChange={(e) => setF({ ...f, captions: e.target.value.split("\n") })} className={inp} data-testid="edit-captions-input" /></label>
          <label className="block space-y-1 text-sm">Call to action<input value={f.cta} maxLength={50} onChange={(e) => setF({ ...f, cta: e.target.value })} className={inp} data-testid="edit-cta-input" /></label>
          <label className="block space-y-1 text-sm">Post description<textarea rows={3} maxLength={300} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className={inp} data-testid="edit-description-input" /></label>
          <label className="block space-y-1 text-sm">Hashtags (space separated)<input value={f.hashtags.join(" ")} onChange={(e) => setF({ ...f, hashtags: e.target.value.split(/\s+/).map((h) => h.replace(/^#/, "")).filter(Boolean) })} className={inp} data-testid="edit-hashtags-input" /></label>
        </div>
        <DialogFooter className="gap-2">
          <button onClick={() => save.mutate(false)} disabled={save.isPending || !f.hook.trim() || !f.cta.trim()} data-testid="edit-save-button" className="rounded-full border border-white/20 px-4 py-2 text-sm">Save text only</button>
          <button onClick={() => save.mutate(true)} disabled={save.isPending || !f.hook.trim() || !f.cta.trim()} data-testid="edit-save-render-button" className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-black">Save & re-render</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function downloadPackage(videoId: string) {
  return apiPost<{ url: string }>(`/videos/${videoId}/package`).then((r) => { const a = document.createElement("a"); a.href = r.url; a.download = ""; a.click(); toast.success("Content package ready"); })
    .catch((e) => toast.error(errMsg(e)));
}

function VideoCard({ v }: { v: Video }) {
  const qc = useQueryClient();
  const [edit, setEdit] = useState(false);
  const [pkg, setPkg] = useState(false);
  const inv = () => qc.invalidateQueries({ queryKey: ["videos", v.track_id] });
  const pub = useMutation({ mutationFn: () => apiPost<Video>(`/videos/${v.id}/publish`), onSuccess: (r) => { toast.success(r.published ? "Published to the Discover feed" : "Unpublished"); inv(); qc.invalidateQueries({ queryKey: ["feed"] }); }, onError: (e) => toast.error(errMsg(e)) });
  const regen = useMutation({ mutationFn: () => apiPost<Video>(`/videos/${v.id}/render`, { regenerate_copy: true }), onSuccess: () => { toast.success("Regenerating copy & re-rendering"); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const del = useMutation({ mutationFn: () => apiDelete(`/videos/${v.id}`), onSuccess: () => { toast.success("Video deleted"); inv(); } });
  const working = v.status === "queued" || v.status === "rendering";
  const color = HIGHLIGHT_COLORS[v.highlight.rank - 1];
  return (
    <div className="overflow-hidden rounded-3xl border border-white/5 bg-[#12141D]" data-testid={`video-card-${v.id}`}>
      <div className="relative aspect-[9/16] bg-black">
        {v.status === "done" ? (
          <video src={v.video_url} poster={v.thumb_url} controls playsInline preload="metadata" className="size-full object-cover" data-testid={`video-player-${v.id}`} onPlay={() => window.dispatchEvent(new Event("yh-video-play"))} />
        ) : (
          <div className="grid size-full place-items-center p-6 text-center">
            {v.status === "failed" ? <div><p className="font-semibold text-rose-300">Render failed</p><p className="mt-1 text-xs text-slate-400">{v.error}</p></div> : (
              <div className="w-full space-y-3" data-testid={`video-progress-${v.id}`}>
                <Loader2 className="mx-auto size-8 animate-spin text-cyan-300" />
                <p className="text-sm">{v.status === "queued" ? (v.hook ? "Queued for rendering" : "Writing hooks & captions…") : `Encoding MP4 · ${v.progress}%`}</p>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-gradient-to-r from-cyan-400 to-pink-500 transition-[width] duration-700" style={{ width: `${v.progress}%` }} /></div>
              </div>
            )}
          </div>
        )}
        <span className="absolute left-3 top-3 rounded-full bg-black/70 px-2.5 py-1 font-mono text-[11px] font-bold" style={{ color }}>#{v.highlight.rank} · {fmt(v.highlight.start)} · {v.params.duration}s</span>
      </div>
      <div className="space-y-2 p-4">
        <p className="font-heading font-semibold" data-testid={`video-hook-${v.id}`}>{v.hook || "…"}</p>
        <p className="line-clamp-2 text-xs text-slate-400">{v.description}</p>
        <p className="line-clamp-1 text-xs text-cyan-300">{v.hashtags.map((h) => `#${h}`).join(" ")}</p>
        <p className="font-mono text-[10px] text-slate-500">{v.params.style} · {v.params.platform} · copy: {v.copy_source === "ai" ? "AI (Claude)" : v.copy_source === "template" ? "template (AI unavailable)" : "pending"}</p>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {v.status === "done" && <PostButton v={v} />}
          {v.status === "done" && <a href={v.video_url} download={`${v.track_title}-${v.highlight.rank}.mp4`} data-testid={`video-download-${v.id}`} className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-black"><Download className="size-3.5" /> MP4</a>}
          {v.status === "done" && <button onClick={async () => { setPkg(true); await downloadPackage(v.id); setPkg(false); }} data-testid={`video-package-${v.id}`} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-xs">{pkg ? <Loader2 className="size-3.5 animate-spin" /> : <Package className="size-3.5" />} Pack</button>}
          {v.status === "done" && <button onClick={() => pub.mutate()} data-testid={`video-publish-${v.id}`} className={cn("inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs", v.published ? "border-lime-300/50 text-lime-200" : "border-white/15")}>{v.published ? <><Eye className="size-3.5" /> Live</> : <><EyeOff className="size-3.5" /> Publish</>}</button>}
          {!working && <button onClick={() => setEdit(true)} data-testid={`video-edit-${v.id}`} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-xs"><Pencil className="size-3.5" /> Edit</button>}
          {!working && <button onClick={() => regen.mutate()} disabled={regen.isPending} data-testid={`video-regenerate-${v.id}`} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-xs"><RefreshCw className="size-3.5" /> Regenerate</button>}
          {!working && <button onClick={() => { if (confirm("Delete this video?")) del.mutate(); }} aria-label="Delete video" data-testid={`video-delete-${v.id}`} className="rounded-full border border-white/15 px-2.5 py-1.5 text-xs text-slate-400 hover:text-rose-300"><Trash2 className="size-3.5" /></button>}
        </div>
      </div>
      {edit && <EditDialog v={v} onClose={() => setEdit(false)} />}
    </div>
  );
}

function Inner() {
  const { id = "" } = useParams();
  const { me } = useMe();
  const track = useQuery({ queryKey: ["track", id], queryFn: () => apiGet<Track>(`/tracks/${id}`) });
  const videos = useQuery({
    queryKey: ["videos", id], queryFn: () => apiGet<Video[]>(`/studio/tracks/${id}/videos`),
    refetchInterval: (q) => ((q.state.data ?? []).some((v) => v.status === "queued" || v.status === "rendering") ? 2000 : false),
  });
  const kits = useQuery({ queryKey: ["kits", id, (videos.data ?? []).filter((v) => v.status === "done").length], queryFn: () => apiGet<CreativeKit[]>(`/studio/tracks/${id}/kits`) });
  if (track.isError) return <Empty title="Track not found" body="This track doesn't exist." />;
  const t = track.data;
  if (!t) return <div className="h-64 animate-pulse rounded-3xl bg-white/5" />;
  if (me && me.user_id !== t.owner_id) return <Empty testid="studio-not-owner" title="Not your track" body="Only the artist who uploaded this track can generate videos for it." />;
  const busy = (videos.data ?? []).some((v) => v.status === "queued" || v.status === "rendering");
  const kit = kits.data?.[0];
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><Overline color="text-cyan-300">HypeJACK Studio</Overline><h1 className="mt-1 font-heading text-3xl font-bold md:text-4xl" data-testid="studio-track-title">{t.title}</h1>
          <p className="text-slate-400">{t.artist_name} · {t.genre}{t.is_catalog ? ` · REVIVE catalog (${t.release_year})` : ""}</p></div>
        <Link to={`/creators?new=${t.id}`} data-testid="studio-launch-campaign" className="inline-flex items-center gap-2 rounded-full bg-lime-300 px-5 py-2.5 text-sm font-semibold text-black"><Megaphone className="size-4" /> Launch creator campaign</Link>
      </div>
      <AnalysisPanel track={t} />
      <Generator track={t} busy={busy} />
      <section>
        <h2 className="mb-4 font-heading text-2xl font-bold">Generated videos</h2>
        {videos.data && videos.data.length === 0 && <Empty testid="studio-no-videos" title="No videos yet" body="Pick a style and generate — three MP4s will render here." />}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid="studio-video-grid">{(videos.data ?? []).map((v) => <VideoCard key={v.id} v={v} />)}</div>
      </section>
      {kit && kit.script && (
        <section className="grid gap-4 md:grid-cols-2" data-testid="creative-kit">
          {[["UGC script", kit.script], ["Creator instructions", kit.creator_instructions], ["Challenge ideas", kit.challenge_ideas.map((c) => `• ${c}`).join("\n")], ["Posting strategy", kit.posting_strategy]].map(([h, b]) => (
            <div key={h} className="rounded-2xl border border-white/5 bg-[#12141D] p-5"><Overline color="text-cyan-300">{h}</Overline><p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-300">{b}</p></div>
          ))}
        </section>
      )}
    </div>
  );
}

export default function StudioTrack() { return <RequireAuth><Inner /></RequireAuth>; }
