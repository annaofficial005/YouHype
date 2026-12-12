import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type { SearchOut, Track } from "@/lib/types";
import { Cover, Empty, PageHeader, TrackCard } from "@/components/common";
import { cn } from "@/lib/utils";

const SORTS = [{ v: "trending", l: "Trending" }, { v: "new", l: "Newest" }, { v: "hype", l: "HypeScore" }];

export default function SearchPage() {
  const [sp, setSp] = useSearchParams();
  const q = sp.get("q") ?? "";
  const genre = sp.get("genre") ?? "";
  const sort = sp.get("sort") ?? "trending";
  const genres = useQuery({ queryKey: ["genres"], queryFn: () => apiGet<string[]>("/genres") });
  const tracks = useQuery({
    queryKey: ["tracks", "search", q, genre, sort],
    queryFn: () => apiGet<Track[]>(`/tracks?q=${encodeURIComponent(q)}&genre=${encodeURIComponent(genre)}&sort=${sort}&limit=60`),
  });
  const all = useQuery({ queryKey: ["search", q], queryFn: () => apiGet<SearchOut>(`/search?q=${encodeURIComponent(q)}`), enabled: q.trim().length > 0 });
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n); };
  return (
    <div>
      <PageHeader over="Search & rankings" color="text-pink-400" title={q ? <>Results for “{q}”</> : genre ? genre : "Browse all music"} />
      <div className="mb-6 flex flex-wrap gap-2" data-testid="search-filters">
        <button onClick={() => set("genre", "")} data-testid="filter-genre-all" className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors", !genre ? "border-pink-400 bg-pink-500/15" : "border-white/10 hover:border-white/30")}>All genres</button>
        {(genres.data ?? []).map((g) => (
          <button key={g} onClick={() => set("genre", g)} data-testid={`filter-genre-${g}`} className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors", genre === g ? "border-pink-400 bg-pink-500/15" : "border-white/10 hover:border-white/30")}>{g}</button>
        ))}
        <span className="mx-2 hidden h-8 w-px bg-white/10 md:block" />
        {SORTS.map((s) => (
          <button key={s.v} onClick={() => set("sort", s.v)} data-testid={`sort-${s.v}`} className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors", sort === s.v ? "border-cyan-400 bg-cyan-500/15" : "border-white/10 hover:border-white/30")}>{s.l}</button>
        ))}
      </div>
      {tracks.data && tracks.data.length === 0 && <Empty testid="search-empty" title="No tracks match" body="Try another word or genre." />}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" data-testid="search-track-results">
        {(tracks.data ?? []).map((t, i) => <TrackCard key={t.id} track={t} queue={tracks.data} i={i} />)}
      </div>
      {all.data && (
        <div className="mt-10 grid gap-8 md:grid-cols-3">
          <div data-testid="search-artist-results"><h3 className="mb-3 font-heading font-semibold">Artists</h3>
            {all.data.artists.length === 0 && <p className="text-sm text-slate-500">No artists</p>}
            {all.data.artists.map((a) => <Link key={a.user_id} to={`/artist/${a.user_id}`} className="block rounded-lg px-3 py-2 hover:bg-white/5" data-testid={`search-artist-${a.user_id}`}>{a.display_name}</Link>)}
          </div>
          <div data-testid="search-revive-results"><h3 className="mb-3 font-heading font-semibold">REVIVE hits</h3>
            {all.data.revive.length === 0 && <p className="text-sm text-slate-500">No REVIVE songs</p>}
            {all.data.revive.map((r) => <Link key={r.id} to="/revive" className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-white/5" data-testid={`search-revive-${r.id}`}><Cover src={r.artwork_url} alt={r.title} className="size-10 rounded" />{r.artist} — {r.title} ({r.year})</Link>)}
          </div>
          <div data-testid="search-campaign-results"><h3 className="mb-3 font-heading font-semibold">Campaigns</h3>
            {all.data.campaigns.length === 0 && <p className="text-sm text-slate-500">No campaigns</p>}
            {all.data.campaigns.map((c) => <Link key={c.id} to={`/creators/campaign/${c.id}`} className="block rounded-lg px-3 py-2 hover:bg-white/5" data-testid={`search-campaign-${c.id}`}>{c.title}</Link>)}
          </div>
        </div>
      )}
    </div>
  );
}
