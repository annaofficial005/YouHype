import { useQuery } from "@tanstack/react-query";
import { Flame, Heart, Pause, Play } from "lucide-react";
import { apiGet } from "@/lib/api";
import { usePlayer } from "@/lib/player";
import type { IndieTrack } from "@/lib/types";
import { useIndieReact } from "@/components/IndieFeed";
import { cn } from "@/lib/utils";

/** ON AIR underground chart: real independent songs (Audius, < 10k followers). Signed-in listeners vote once per song per week. */
export default function UndergroundChart() {
  const q = useQuery({ queryKey: ["indie", "radio"], queryFn: () => apiGet<IndieTrack[]>("/indie?slot=radio") });
  const player = usePlayer();
  const { act } = useIndieReact();
  const item = (x: IndieTrack) => ({ id: x.id, title: x.title, artist: x.artist, cover: x.artwork_url, src: x.stream_url, kind: "indie" as const, link: "/on-air" });
  const list = q.data ?? [];
  return (
    <section className="mb-10" data-testid="underground-chart">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div><h2 className="font-heading text-xl font-semibold">Underground call-in chart</h2>
          <p className="text-sm text-slate-400">Independent artists under 10K followers, every genre. Vote once per song each week and earn HypePoints.</p></div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Music via Audius</span>
      </div>
      {q.isLoading && <p className="text-slate-400">Loading chart…</p>}
      {q.isError && <p className="text-red-300" data-testid="underground-error">Couldn't load the chart. <button className="underline" onClick={() => q.refetch()}>Retry</button></p>}
      <ol className="grid gap-2 md:grid-cols-2">
        {list.map((t, i) => {
          const playing = player.current?.id === t.id && player.playing;
          return (
            <li key={t.id} className="flex items-center gap-3 rounded-2xl border border-white/5 bg-[#12141D]/80 p-2.5 backdrop-blur transition-colors hover:bg-[#181B26]" data-testid={`underground-row-${t.id}`}>
              <span className="w-6 text-center font-mono text-sm text-sky-300">{i + 1}</span>
              <button onClick={() => (player.current?.id === t.id ? player.toggle() : player.play(item(t), list.map(item)))} aria-label={playing ? "Pause" : "Play"}
                className="relative size-12 shrink-0 overflow-hidden rounded-lg" data-testid={`underground-play-${t.id}`}>
                <img src={t.artwork_url} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} className="size-full bg-gradient-to-br from-sky-700 to-pink-700 object-cover" />
                <span className="absolute inset-0 grid place-items-center bg-black/40">{playing ? <Pause className="size-4" /> : <Play className="ml-0.5 size-4 fill-current" />}</span>
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{t.title}</p>
                <p className="truncate text-xs text-slate-400">{t.artist} · {t.genre} · {t.followers} followers</p>
              </div>
              <span className="flex items-center gap-1 text-xs text-slate-400"><Heart className="size-3" />{t.likes}</span>
              <button onClick={() => act(t.id, "vote")} disabled={t.voted} data-testid={`underground-vote-${t.id}`}
                className={cn("inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition-transform active:scale-95", t.voted ? "bg-orange-500/80 text-white" : "bg-white text-black")}>
                <Flame className="size-3.5" /> {t.voted ? "Voted" : t.votes}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
