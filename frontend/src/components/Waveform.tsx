import { useMemo } from "react";
import { cn } from "@/lib/utils";
import type { Highlight, Section } from "@/lib/types";

const HL_COLORS = ["#EC4899", "#22D3EE", "#A3E635"];

// Interactive waveform: click to seek, highlights drawn as colored overlays, live progress.
export function Waveform({ peaks, duration, highlights = [], sections = [], progress = 0, onSeek, height = 120, testid = "waveform" }: {
  peaks: number[]; duration: number; highlights?: Highlight[]; sections?: Section[]; progress?: number;
  onSeek?: (t: number) => void; height?: number; testid?: string;
}) {
  const bars = useMemo(() => {
    const n = 180, step = Math.max(1, Math.floor(peaks.length / n));
    return Array.from({ length: Math.min(n, Math.floor(peaks.length / step)) }, (_, i) => Math.max(...peaks.slice(i * step, (i + 1) * step)));
  }, [peaks]);
  const pct = (t: number) => `${(t / duration) * 100}%`;
  return (
    <div className="select-none [perspective:900px]" data-testid={testid}>
      <div className="relative w-full cursor-pointer transition-transform duration-700 [transform-style:preserve-3d] hover:[transform:rotateX(0deg)]" style={{ height, transform: "rotateX(28deg)", filter: "drop-shadow(0 18px 18px rgba(34,211,238,0.18))" }} role="slider" aria-label="Waveform timeline" aria-valuemin={0} aria-valuemax={duration} aria-valuenow={progress}
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onSeek?.(((e.clientX - r.left) / r.width) * duration); }}>
        {highlights.map((h) => (
          <div key={h.rank} className="absolute inset-y-0 rounded-md" style={{ left: pct(h.start), width: pct(h.end - h.start), background: `${HL_COLORS[h.rank - 1]}22`, borderLeft: `2px solid ${HL_COLORS[h.rank - 1]}` }}>
            <span className="absolute -top-0.5 left-1 font-mono text-[10px] font-bold" style={{ color: HL_COLORS[h.rank - 1] }}>#{h.rank}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex items-center gap-[2px]">
          {bars.map((v, i) => {
            const t = (i / bars.length) * duration;
            const hl = highlights.find((h) => t >= h.start && t < h.end);
            return (
              <div key={i} className="flex-1 rounded-full transition-[background-color,transform] duration-300" style={{
                transform: Math.abs(t - progress) < duration / 60 ? "translateZ(30px) scaleY(1.25)" : "translateZ(0)",
                boxShadow: hl ? `0 0 8px ${HL_COLORS[hl.rank - 1]}66` : undefined,
                height: `${Math.max(6, v * 100)}%`,
                background: t <= progress ? (hl ? HL_COLORS[hl.rank - 1] : "#F8FAFC") : hl ? `${HL_COLORS[hl.rank - 1]}AA` : "#334155",
              }} />
            );
          })}
        </div>
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_white]" style={{ left: pct(progress) }} />
      </div>
      {sections.length > 0 && (
        <div className="mt-2 flex h-6 w-full overflow-hidden rounded-md text-[10px]" data-testid={`${testid}-sections`}>
          {sections.map((s, i) => (
            <div key={i} className={cn("truncate border-r border-black/40 px-1 leading-6 text-slate-200")} title={`${s.label} ${s.start}s–${s.end}s`}
              style={{ width: pct(s.end - s.start), background: `rgba(34,211,238,${0.08 + s.energy * 0.35})` }}>{s.label}</div>
          ))}
        </div>
      )}
    </div>
  );
}

export const HIGHLIGHT_COLORS = HL_COLORS;

export function MiniEq({ active }: { active: boolean }) {
  return (
    <span className="inline-flex h-4 items-end gap-[2px]" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={cn("w-[3px] rounded-full bg-pink-400", active ? "animate-eq" : "h-1")} style={{ height: active ? "100%" : undefined, animationDelay: `${i * 0.15}s` }} />
      ))}
    </span>
  );
}
