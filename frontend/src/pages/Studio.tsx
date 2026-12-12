import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileAudio, ImagePlus, Loader2, Sparkles, Upload } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiUpload, errMsg } from "@/lib/api";
import type { Track } from "@/lib/types";
import { Cover, Empty, HypeRing, PageHeader, RequireAuth, RoleGate } from "@/components/common";
import { Checkbox } from "@/components/ui/checkbox";
import { STUDIO_IMG } from "@/lib/assets";

const STEPS = ["Upload MP3/WAV", "Real audio analysis", "3 ranked highlights", "Render 3 MP4s", "Download · publish · campaign"];

function UploadForm() {
  const qc = useQueryClient();
  const nav = useNavigate();
  const genres = useQuery({ queryKey: ["genres"], queryFn: () => apiGet<string[]>("/genres") });
  const [audio, setAudio] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState("Pop");
  const [lyrics, setLyrics] = useState("");
  const [rights, setRights] = useState(false);
  const [catalog, setCatalog] = useState(false);
  const [year, setYear] = useState("");
  const up = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.append("title", title); fd.append("genre", genre); fd.append("lyrics", lyrics); fd.append("rights_confirmed", String(rights));
      fd.append("is_catalog", String(catalog)); if (catalog && year) fd.append("release_year", year);
      fd.append("audio", audio as File); if (cover) fd.append("cover", cover);
      return apiUpload<Track>("/studio/tracks", fd);
    },
    onSuccess: (t) => { toast.success(`Analyzed! HypeScore ${t.hypescore?.score ?? "—"}`); qc.invalidateQueries({ queryKey: ["studio-tracks"] }); qc.invalidateQueries({ queryKey: ["me"] }); nav(`/studio/${t.id}`); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const ok = audio && title.trim() && rights && (!catalog || year);
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (ok) up.mutate(); }} className="space-y-5 rounded-3xl border border-cyan-400/20 bg-[#0D1418] p-5 md:p-7" data-testid="studio-upload-form">
      <div className="grid gap-4 md:grid-cols-2">
        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-cyan-400/40 bg-cyan-400/[0.04] p-6 text-center transition-colors hover:bg-cyan-400/[0.08]">
          <FileAudio className="size-8 text-cyan-300" />
          <span className="text-sm font-semibold">{audio ? audio.name : "Choose MP3 or WAV"}</span>
          <span className="text-xs text-slate-400">Max 40 MB · min 5 seconds</span>
          <input type="file" accept=".mp3,.wav,audio/mpeg,audio/wav" className="hidden" data-testid="studio-audio-input" onChange={(e) => { const f = e.target.files?.[0] ?? null; setAudio(f); if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, "")); }} />
        </label>
        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 p-6 text-center transition-colors hover:bg-white/[0.03]">
          {cover ? <img src={URL.createObjectURL(cover)} alt="" className="size-20 rounded-xl object-cover" /> : <ImagePlus className="size-8 text-slate-400" />}
          <span className="text-sm font-semibold">{cover ? cover.name : "Album cover (optional)"}</span>
          <span className="text-xs text-slate-400">JPG, PNG or WEBP · max 8 MB</span>
          <input type="file" accept=".jpg,.jpeg,.png,.webp" className="hidden" data-testid="studio-cover-input" onChange={(e) => setCover(e.target.files?.[0] ?? null)} />
        </label>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Track title" required data-testid="studio-title-input" className="h-11 rounded-xl border border-white/10 bg-white/5 px-4 outline-none focus:border-cyan-400/60" />
        <select value={genre} onChange={(e) => setGenre(e.target.value)} data-testid="studio-genre-select" className="h-11 rounded-xl border border-white/10 bg-[#181B28] px-4 outline-none focus:border-cyan-400/60">
          {(genres.data ?? ["Pop"]).map((g) => <option key={g}>{g}</option>)}
        </select>
      </div>
      <textarea value={lyrics} onChange={(e) => setLyrics(e.target.value)} rows={4} placeholder="Lyrics (optional — used for on-screen captions)" data-testid="studio-lyrics-input" className="w-full rounded-xl border border-white/10 bg-white/5 p-4 outline-none focus:border-cyan-400/60" />
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-amber-400/20 bg-amber-400/[0.04] p-4">
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={catalog} onCheckedChange={(v) => setCatalog(!!v)} data-testid="studio-catalog-checkbox" /> REVIVE: this is an older catalog song I control</label>
        {catalog && <input type="number" min={1950} max={2025} value={year} onChange={(e) => setYear(e.target.value)} placeholder="Original release year" data-testid="studio-year-input" className="h-10 w-48 rounded-lg border border-white/10 bg-white/5 px-3 text-sm outline-none" />}
      </div>
      <label className="flex items-start gap-3 text-sm text-slate-300">
        <Checkbox checked={rights} onCheckedChange={(v) => setRights(!!v)} data-testid="studio-rights-checkbox" className="mt-0.5" />
        I confirm I own or control the master and publishing rights to this recording (or am authorized by the rights holder) and allow YouHype to analyze it and render promotional clips.
      </label>
      <button disabled={!ok || up.isPending} data-testid="studio-upload-submit" className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-cyan-400 to-sky-500 px-7 py-3 font-semibold text-black transition-opacity disabled:opacity-40">
        {up.isPending ? <><Loader2 className="size-4 animate-spin" /> Uploading & analyzing…</> : <><Upload className="size-4" /> Upload & analyze</>}
      </button>
    </form>
  );
}

function Inner() {
  const tracks = useQuery({ queryKey: ["studio-tracks"], queryFn: () => apiGet<Track[]>("/studio/tracks") });
  return (
    <div>
      <div className="relative -mx-4 -mt-6 mb-8 overflow-hidden px-4 pb-10 pt-12 md:-mx-8 md:-mt-10 md:px-8">
        <img src={STUDIO_IMG} alt="" className="absolute inset-0 size-full object-cover opacity-30" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B0C10]/40 to-[#0B0C10]" />
        <div className="relative">
          <PageHeader over="JACKPOT · HypeJACK Studio" color="text-cyan-300" title={<>Turn your song into <span className="text-gradient">ready-to-post UGC</span></>}
            sub="Real tempo, energy and structure analysis. Three ranked highlights. Three playable, downloadable 9:16 MP4s with beat-synced cuts, hooks, captions and CTAs." />
          <div className="no-scrollbar flex gap-2 overflow-x-auto">
            {STEPS.map((s, i) => <span key={s} className="shrink-0 rounded-full border border-cyan-400/20 bg-black/40 px-3 py-1.5 font-mono text-xs text-cyan-100">{i + 1}. {s}</span>)}
          </div>
        </div>
      </div>
      <RoleGate roles={["artist", "partner"]} what="HypeJACK Studio uploads">
        <div className="grid gap-8 xl:grid-cols-5">
          <div className="xl:col-span-3"><UploadForm /></div>
          <div className="xl:col-span-2">
            <h2 className="mb-4 font-heading text-xl font-semibold">Your tracks</h2>
            {tracks.data && tracks.data.length === 0 && <Empty testid="studio-no-tracks" title="No tracks yet" body="Upload your first song to see its HypeScore and highlights." />}
            <div className="space-y-3">
              {(tracks.data ?? []).map((t) => (
                <Link key={t.id} to={`/studio/${t.id}`} data-testid={`studio-track-${t.id}`} className="flex items-center gap-4 rounded-2xl border border-white/5 bg-[#12141D] p-3 transition-colors hover:border-cyan-400/30">
                  <Cover src={t.cover_url} alt="" className="size-14 rounded-xl" />
                  <div className="min-w-0 flex-1"><p className="truncate font-semibold">{t.title}</p><p className="text-xs text-slate-400">{t.genre} · {t.bpm} BPM · {t.key}</p></div>
                  {t.hypescore && <HypeRing score={t.hypescore.score} size={48} />}
                  <Sparkles className="size-4 text-cyan-300" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </RoleGate>
    </div>
  );
}

export default function Studio() { return <RequireAuth><Inner /></RequireAuth>; }
