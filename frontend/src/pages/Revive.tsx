import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { ExternalLink, ListMusic, Pause, Play, ThumbsUp, Upload } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPost, errMsg } from "@/lib/api";
import type { ReviveSong } from "@/lib/types";
import { usePlayer, type PlayItem } from "@/lib/player";
import { useMe } from "@/lib/hooks";
import { Cover, Empty, Overline, PageHeader } from "@/components/common";
import { cn } from "@/lib/utils";
import { YouTubeButton } from "@/components/Immersive";

const toItem = (r: ReviveSong): PlayItem => ({ id: r.id, title: r.title, artist: `${r.artist} · ${r.year}`, cover: r.artwork_url, src: r.preview_url, kind: "revive", link: "/revive" });

function Vinyl({ r, i, queue }: { r: ReviveSong; i: number; queue: ReviveSong[] }) {
  const p = usePlayer();
  const qc = useQueryClient();
  const { isSignedIn } = useMe();
  const active = p.current?.id === r.id && p.playing;
  const vote = useMutation({
    mutationFn: () => apiPost<ReviveSong>(`/revive/${r.id}/vote`),
    onSuccess: (x) => { toast.success(x.voted ? `Voted to revive ${x.title}` : "Vote removed"); qc.invalidateQueries({ queryKey: ["revive"] }); qc.invalidateQueries({ queryKey: ["me"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: (i % 8) * 0.05 }} className="group rounded-3xl border border-amber-500/10 bg-[#15100B] p-4" data-testid={`revive-card-${r.id}`}>
      <div className="relative aspect-square">
        <div className={cn("absolute inset-[6%] rounded-full border-4 border-[#2A231C] bg-[repeating-radial-gradient(circle,#1A1410_0,#1A1410_2px,#0D0B09_3px,#0D0B09_5px)] shadow-2xl transition-transform duration-500 group-hover:translate-x-[18%]", active && "animate-spin-slow translate-x-[18%]")}>
          <div className="absolute inset-[35%] overflow-hidden rounded-full"><Cover src={r.artwork_url} alt="" className="size-full" /></div>
        </div>
        <Cover src={r.artwork_url} alt={`${r.title} artwork`} className="relative size-[88%] rounded-xl shadow-xl" />
        <button onClick={() => (p.current?.id === r.id ? p.toggle() : p.play(toItem(r), queue.filter((x) => x.preview_url).map(toItem)))} disabled={!r.preview_url}
          aria-label={active ? "Pause preview" : "Play official preview"} data-testid={`revive-play-${r.id}`}
          className="absolute bottom-3 left-3 grid size-12 place-items-center rounded-full bg-amber-300 text-black shadow-lg transition-transform hover:scale-105 disabled:opacity-30">
          {active ? <Pause className="size-5 fill-current" /> : <Play className="ml-0.5 size-5 fill-current" />}
        </button>
      </div>
      <div className="mt-4 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-heading font-semibold">{r.title}</p>
          <p className="truncate text-sm text-amber-100/70">{r.artist}</p>
          <p className="mt-1 font-mono text-[11px] text-slate-500">{r.year} · {r.country} · {r.genre}{r.album ? ` · ${r.album}` : ""}</p>
        </div>
        <span className="shrink-0 rounded-full bg-amber-400/10 px-2 py-1 font-mono text-[11px] text-amber-200" title="Rediscovery potential: based on YouHype votes and plays">RP {r.rediscovery}</span>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button onClick={() => (isSignedIn ? vote.mutate() : toast("Sign in to vote"))} data-testid={`revive-vote-${r.id}`}
          className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors", r.voted ? "border-amber-300 bg-amber-300 text-black" : "border-amber-300/30 text-amber-200 hover:bg-amber-300/10")}>
          <ThumbsUp className="size-3.5" /> Revive · {r.votes}
        </button>
        <YouTubeButton id={r.youtube_id} title={`${r.artist} — ${r.title} (${r.year})`} />
        {r.store_url && <a href={r.store_url} target="_blank" rel="noreferrer" data-testid={`revive-store-${r.id}`} className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white">Full song <ExternalLink className="size-3" /></a>}
        <span className="ml-auto font-mono text-[10px] text-slate-500">{r.plays} plays</span>
      </div>
    </motion.div>
  );
}

export default function Revive() {
  const [decade, setDecade] = useState("");
  const [country, setCountry] = useState("");
  const [genre, setGenre] = useState("");
  const [sort, setSort] = useState("votes");
  const all = useQuery({ queryKey: ["revive", "", "", ""], queryFn: () => apiGet<ReviveSong[]>("/revive") });
  const q = useQuery({ queryKey: ["revive", decade, country, genre, sort], queryFn: () => apiGet<ReviveSong[]>(`/revive?decade=${decade}&country=${encodeURIComponent(country)}&genre=${genre}&sort=${sort}`) });
  const p = usePlayer();
  const opts = useMemo(() => {
    const d = all.data ?? [];
    return { decades: [...new Set(d.map((x) => x.decade))].sort(), countries: [...new Set(d.map((x) => x.country))].sort(), genres: [...new Set(d.map((x) => x.genre))].sort() };
  }, [all.data]);
  const playlists = useMemo(() => {
    const d = (all.data ?? []).filter((x) => x.preview_url);
    return [
      ...opts.decades.map((dec) => ({ name: `Back to the ${dec}`, items: d.filter((x) => x.decade === dec) })),
      { name: "Romanian dance flashback", items: d.filter((x) => ["Romania", "Moldova"].includes(x.country)) },
    ].filter((pl) => pl.items.length);
  }, [all.data, opts.decades]);
  const ranking = [...(all.data ?? [])].sort((a, b) => b.votes - a.votes || b.plays - a.plays).slice(0, 10);
  const sel = "h-10 rounded-full border border-amber-500/20 bg-[#15100B] px-4 text-sm outline-none";
  return (
    <div className="relative">
      <div className="pointer-events-none absolute -top-10 right-0 size-96 rounded-full bg-orange-500/10 blur-3xl" />
      <PageHeader over="REVIVE · bring back forgotten hits" color="text-amber-300" title={<>The hits that <span className="bg-gradient-to-r from-amber-300 via-orange-400 to-pink-500 bg-clip-text text-transparent">deserve a second life</span></>}
        sub="Real songs, real artists, original release years. Initial rediscovery candidates — not claims they're forgotten. Audio is the official 30-second preview from Apple iTunes or Deezer; tap Watch for the official YouTube video."
        right={<Link to="/studio" data-testid="revive-submit-catalog" className="inline-flex items-center gap-2 rounded-full bg-amber-300 px-5 py-2.5 text-sm font-semibold text-black"><Upload className="size-4" /> Submit a catalog song</Link>} />
      <section className="mb-10" data-testid="revive-playlists">
        <Overline color="text-amber-300">Nostalgia playlists</Overline>
        <div className="no-scrollbar mt-3 flex gap-4 overflow-x-auto">
          {playlists.map((pl) => (
            <button key={pl.name} onClick={() => p.play(toItem(pl.items[0]), pl.items.map(toItem))} data-testid={`revive-playlist-${pl.name.replace(/\W+/g, "-").toLowerCase()}`}
              className="flex w-64 shrink-0 items-center gap-3 rounded-2xl border border-amber-500/15 bg-gradient-to-br from-orange-500/15 to-pink-500/10 p-3 text-left transition-colors hover:border-amber-300/50">
              <div className="grid size-14 grid-cols-2 overflow-hidden rounded-lg">{pl.items.slice(0, 4).map((x) => <Cover key={x.id} src={x.artwork_url} alt="" className="size-7" />)}</div>
              <div className="min-w-0"><p className="truncate font-semibold">{pl.name}</p><p className="flex items-center gap-1 text-xs text-amber-100/60"><ListMusic className="size-3" /> {pl.items.length} previews · Play all</p></div>
            </button>
          ))}
        </div>
      </section>
      <div className="mb-6 flex flex-wrap gap-2" data-testid="revive-filters">
        <select value={decade} onChange={(e) => setDecade(e.target.value)} className={sel} data-testid="revive-filter-decade"><option value="">All decades</option>{opts.decades.map((d) => <option key={d}>{d}</option>)}</select>
        <select value={country} onChange={(e) => setCountry(e.target.value)} className={sel} data-testid="revive-filter-country"><option value="">All countries</option>{opts.countries.map((d) => <option key={d}>{d}</option>)}</select>
        <select value={genre} onChange={(e) => setGenre(e.target.value)} className={sel} data-testid="revive-filter-genre"><option value="">All genres</option>{opts.genres.map((d) => <option key={d}>{d}</option>)}</select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} className={sel} data-testid="revive-sort"><option value="votes">Most voted</option><option value="year">Newest release</option><option value="plays">Most played</option></select>
      </div>
      <div className="grid gap-8 xl:grid-cols-4">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:col-span-3" data-testid="revive-grid">
          {q.data?.length === 0 && <Empty title="No songs match" body="Clear a filter to see more." />}
          {(q.data ?? []).map((r, i) => <Vinyl key={r.id} r={r} i={i} queue={q.data ?? []} />)}
        </div>
        <aside className="h-fit rounded-3xl border border-amber-500/15 bg-[#15100B] p-5 xl:sticky xl:top-24" data-testid="revive-ranking">
          <Overline color="text-amber-300">Revive campaign ranking</Overline>
          <p className="mt-1 text-xs text-slate-500">Live from YouHype votes. One vote per account per song.</p>
          <ol className="mt-4 space-y-3">
            {ranking.map((r, i) => (
              <li key={r.id} className="flex items-center gap-3"><span className="w-5 font-mono text-sm text-amber-300">{i + 1}</span><Cover src={r.artwork_url} alt="" className="size-9 rounded" />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{r.title}</p><p className="truncate text-xs text-slate-500">{r.artist}</p></div><span className="font-mono text-xs">{r.votes}</span></li>
            ))}
          </ol>
        </aside>
      </div>
    </div>
  );
}
