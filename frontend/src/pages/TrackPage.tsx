import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Play, Sparkles } from "lucide-react";
import { apiGet } from "@/lib/api";
import type { Track } from "@/lib/types";
import { usePlayer } from "@/lib/player";
import { fmt, toPlay, useMe } from "@/lib/hooks";
import { Cover, Empty, HypeRing, Overline, PlayButton, TrackActions } from "@/components/common";
import { HIGHLIGHT_COLORS, Waveform } from "@/components/Waveform";

export function AnalysisPanel({ track }: { track: Track }) {
  const p = usePlayer();
  const a = track.analysis;
  if (!a) return null;
  const isCurrent = p.current?.id === track.id;
  const metrics = [
    { l: "Tempo", v: `${a.bpm} BPM` }, { l: "Key", v: a.key }, { l: "Energy", v: `${Math.round(a.energy * 100)}` },
    { l: "Danceability", v: `${Math.round(a.danceability * 100)}` }, { l: "Beat strength", v: `${Math.round(a.beat_strength * 100)}` },
    { l: "Peak reached at", v: `${a.time_to_peak}s` },
  ];
  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-cyan-400/15 bg-[#0E1419] p-5 md:p-6" data-testid="analysis-waveform-card">
        <div className="mb-4 flex items-center justify-between">
          <Overline color="text-cyan-300">Waveform · structure · highlights</Overline>
          <span className="font-mono text-xs text-slate-400">{fmt(isCurrent ? p.time : 0)} / {fmt(a.duration)}</span>
        </div>
        <Waveform peaks={a.waveform} duration={a.duration} highlights={a.highlights} sections={a.sections} progress={isCurrent ? p.time : 0}
          onSeek={(t) => { if (isCurrent) p.seek(t); else p.play(toPlay(track), undefined, t); }} />
        <div className="mt-6 grid gap-3 md:grid-cols-3" data-testid="highlight-list">
          {a.highlights.map((h) => (
            <div key={h.rank} className="rounded-2xl border border-white/5 bg-black/30 p-4" data-testid={`highlight-card-${h.rank}`}>
              <div className="flex items-center justify-between">
                <span className="font-heading font-bold" style={{ color: HIGHLIGHT_COLORS[h.rank - 1] }}>#{h.rank} · {h.label}</span>
                <span className="font-mono text-xs text-slate-300">score {h.score}</span>
              </div>
              <p className="mt-1 font-mono text-sm text-slate-300">{fmt(h.start)} – {fmt(h.end)}</p>
              <ul className="mt-2 space-y-1 text-xs text-slate-400">{h.reasons.map((r) => <li key={r}>• {r}</li>)}</ul>
              <button onClick={() => p.play(toPlay(track), undefined, h.start, h.end)} data-testid={`highlight-play-${h.rank}`}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-white/20">
                <Play className="size-3.5 fill-current" /> Play highlight
              </button>
            </div>
          ))}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="grid grid-cols-2 gap-3 lg:col-span-2" data-testid="analysis-metrics">
          {metrics.map((m) => (
            <div key={m.l} className="rounded-2xl border border-white/5 bg-[#12141D] p-4">
              <p className="text-xs uppercase tracking-wider text-slate-500">{m.l}</p>
              <p className="mt-1 font-mono text-xl font-semibold">{m.v}</p>
            </div>
          ))}
        </div>
        {track.hypescore && (
          <div className="rounded-3xl border border-pink-400/15 bg-[#160E14] p-5 lg:col-span-3" data-testid="hypescore-breakdown">
            <div className="flex items-center gap-4">
              <HypeRing score={track.hypescore.score} size={76} testid="hypescore-value" />
              <div><Overline color="text-pink-300">HypeScore · experimental</Overline><p className="mt-1 text-sm text-slate-400">{track.hypescore.disclaimer}</p></div>
            </div>
            <div className="mt-4 space-y-2.5">
              {track.hypescore.breakdown.map((b) => (
                <div key={b.factor} title={b.explain}>
                  <div className="flex justify-between text-xs"><span>{b.factor} <span className="text-slate-500">· weight {b.weight}</span></span><span className="font-mono">{b.points}/{b.weight}</span></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-pink-500" style={{ width: `${b.value * 100}%` }} /></div>
                  <p className="mt-0.5 text-[11px] text-slate-500">{b.explain}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function TrackPage() {
  const { id = "" } = useParams();
  const { me } = useMe();
  const q = useQuery({ queryKey: ["track", id], queryFn: () => apiGet<Track>(`/tracks/${id}`) });
  if (q.isError) return <Empty testid="track-not-found" title="Track not found" body="It may have been removed by the artist." />;
  const t = q.data;
  if (!t) return <div className="h-64 animate-pulse rounded-3xl bg-white/5" />;
  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-6 md:flex-row md:items-end">
        <Cover src={t.cover_url} alt={t.title} className="aspect-square w-full max-w-[260px] rounded-3xl shadow-2xl" />
        <div className="flex-1 space-y-3">
          <Overline>{t.is_catalog ? `Catalog release · ${t.release_year ?? ""}` : t.genre}</Overline>
          <h1 className="font-heading text-4xl font-extrabold tracking-tight md:text-5xl" data-testid="track-title">{t.title}</h1>
          <Link to={`/artist/${t.owner_id}`} className="text-lg text-slate-300 hover:underline" data-testid="track-artist-link">{t.artist_name}</Link>
          {t.is_demo && <p className="font-mono text-xs text-slate-500">Demo artist · original synthesized demo recording for the YouHype demo</p>}
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <PlayButton track={t} className="size-14" />
            <TrackActions track={t} />
            {me?.user_id === t.owner_id && (
              <Link to={`/studio/${t.id}`} data-testid="track-open-studio" className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 px-4 py-2 text-sm text-cyan-200 transition-colors hover:bg-cyan-400/10">
                <Sparkles className="size-4" /> Open in HypeJACK Studio
              </Link>
            )}
          </div>
          <p className="font-mono text-xs text-slate-500" data-testid="track-stats">{t.stats.plays} plays · {t.stats.likes} likes · {t.stats.saves} saves · {t.stats.shares} shares · {t.stats.votes} votes</p>
        </div>
      </div>
      <AnalysisPanel track={t} />
      {t.lyrics && (
        <div className="rounded-3xl border border-white/5 bg-[#12141D] p-6" data-testid="track-lyrics"><Overline color="text-slate-400">Lyrics</Overline>
          <p className="mt-3 whitespace-pre-line leading-relaxed text-slate-300">{t.lyrics}</p></div>
      )}
    </div>
  );
}
