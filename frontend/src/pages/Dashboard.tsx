import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiGet } from "@/lib/api";
import type { DashboardOut } from "@/lib/types";
import { useMe } from "@/lib/hooks";
import { Cover, Empty, HypeRing, Overline, PageHeader, RequireAuth } from "@/components/common";

function Inner() {
  const { me } = useMe();
  const q = useQuery({ queryKey: ["dashboard"], queryFn: () => apiGet<DashboardOut>("/dashboard"), refetchInterval: 20000 });
  const d = q.data;
  const kpis = d ? [
    { l: "Plays", v: d.totals.plays, c: "#EC4899" }, { l: "Likes", v: d.totals.likes, c: "#FB7185" }, { l: "Saves", v: d.totals.saves, c: "#22D3EE" },
    { l: "Shares", v: d.totals.shares, c: "#A3E635" }, { l: "Votes", v: d.totals.votes, c: "#FBBF24" }, { l: "Avg HypeScore", v: d.avg_hypescore, c: "#A855F7" },
  ] : [];
  return (
    <div>
      <PageHeader over="Artist dashboard" color="text-purple-300" title={<>Hi {me?.display_name}, here's your <span className="text-purple-300">real</span> activity</>}
        sub="Every number comes from actual YouHype plays, reactions and votes on your tracks — nothing is simulated." />
      {d && d.tracks.length === 0 && <Empty testid="dashboard-empty" title="No tracks yet" body="Upload a song in HypeJACK Studio to start collecting analytics." action={<Link to="/studio" className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-black" data-testid="dashboard-go-studio">Open Studio</Link>} />}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6" data-testid="dashboard-kpis">
        {kpis.map((k) => (
          <div key={k.l} className="rounded-2xl border border-white/5 bg-[#12141D] p-4" data-testid={`kpi-${k.l.toLowerCase().replace(" ", "-")}`}>
            <p className="text-xs uppercase tracking-wider text-slate-500">{k.l}</p><p className="mt-1 font-mono text-2xl font-bold" style={{ color: k.c }}>{k.v}</p>
          </div>
        ))}
      </div>
      {d && (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="rounded-3xl border border-white/5 bg-[#12141D] p-5 lg:col-span-2" data-testid="dashboard-activity-chart">
            <Overline color="text-purple-300">Last 14 days</Overline>
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={d.series}>
                  <defs><linearGradient id="gp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#EC4899" stopOpacity={0.5} /><stop offset="1" stopColor="#EC4899" stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid stroke="#1E2235" vertical={false} />
                  <XAxis dataKey="day" tickFormatter={(v: string) => v.slice(5)} stroke="#64748B" fontSize={11} />
                  <YAxis allowDecimals={false} stroke="#64748B" fontSize={11} width={28} />
                  <Tooltip contentStyle={{ background: "#12141D", border: "1px solid #1E2235", borderRadius: 12 }} />
                  <Area type="monotone" dataKey="plays" stroke="#EC4899" fill="url(#gp)" strokeWidth={2} />
                  <Area type="monotone" dataKey="likes" stroke="#22D3EE" fill="transparent" strokeWidth={2} />
                  <Area type="monotone" dataKey="votes" stroke="#FBBF24" fill="transparent" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="rounded-3xl border border-white/5 bg-[#12141D] p-5" data-testid="dashboard-notifications">
            <Overline color="text-purple-300">Notifications</Overline>
            {d.notifications.length === 0 && <p className="mt-3 text-sm text-slate-500">No notifications yet.</p>}
            {d.notifications.map((n) => <Link key={n.id} to={n.link || "/"} className="mt-3 block text-sm hover:underline"><b>{n.title}</b><br /><span className="text-slate-400">{n.body}</span></Link>)}
          </div>
          {d.tracks.length > 0 && (
            <div className="rounded-3xl border border-white/5 bg-[#12141D] p-5 lg:col-span-2" data-testid="dashboard-tracks">
              <Overline color="text-cyan-300">Your tracks & HypeScore</Overline>
              <div className="mt-4 h-48"><ResponsiveContainer width="100%" height="100%">
                <BarChart data={d.tracks.map((t) => ({ name: t.title.slice(0, 12), plays: t.stats.plays, likes: t.stats.likes, votes: t.stats.votes }))}>
                  <XAxis dataKey="name" stroke="#64748B" fontSize={11} /><YAxis allowDecimals={false} stroke="#64748B" fontSize={11} width={28} />
                  <Tooltip contentStyle={{ background: "#12141D", border: "1px solid #1E2235", borderRadius: 12 }} />
                  <Bar dataKey="plays" fill="#EC4899" radius={4} /><Bar dataKey="likes" fill="#22D3EE" radius={4} /><Bar dataKey="votes" fill="#FBBF24" radius={4} />
                </BarChart></ResponsiveContainer></div>
              <div className="mt-4 space-y-2">{d.tracks.map((t) => (
                <Link key={t.id} to={`/studio/${t.id}`} className="flex items-center gap-3 rounded-xl p-2 hover:bg-white/5" data-testid={`dashboard-track-${t.id}`}>
                  <Cover src={t.cover_url} alt="" className="size-10 rounded-lg" /><span className="flex-1 truncate text-sm">{t.title}</span>
                  <span className="hidden font-mono text-xs text-slate-400 sm:inline">{t.stats.plays}▶ {t.stats.likes}♥ {t.stats.saves}⤓ {t.stats.shares}↗ {t.stats.votes}✓</span>
                  {t.hypescore && <HypeRing score={t.hypescore.score} size={40} />}
                </Link>
              ))}</div>
            </div>
          )}
          <div className="space-y-4">
            <div className="rounded-3xl border border-white/5 bg-[#12141D] p-5" data-testid="dashboard-videos"><Overline color="text-cyan-300">Generated UGC videos</Overline>
              <p className="mt-2 font-mono text-2xl">{d.videos.filter((v) => v.status === "done").length}<span className="text-sm text-slate-500"> ready · {d.videos.filter((v) => v.published).length} published</span></p></div>
            <div className="rounded-3xl border border-white/5 bg-[#12141D] p-5" data-testid="dashboard-campaigns"><Overline color="text-lime-300">Creator collaborations</Overline>
              {d.campaigns.length === 0 && <p className="mt-2 text-sm text-slate-500">No campaigns yet.</p>}
              {d.campaigns.map((c) => <Link key={c.id} to={`/creators/campaign/${c.id}`} className="mt-2 block text-sm hover:underline">{c.title} <span className="text-slate-500">· {c.applications} applied · {c.submissions} delivered</span></Link>)}</div>
            <div className="rounded-3xl border border-white/5 bg-[#12141D] p-5" data-testid="dashboard-radio"><Overline color="text-sky-300">Radio opportunities</Overline>
              {d.radio_entries.length === 0 && <p className="mt-2 text-sm text-slate-500">Not entered in ON AIR yet. <Link to="/on-air" className="text-sky-300 underline">Enter</Link></p>}
              {d.radio_entries.map((e) => <p key={e.id} className="mt-2 text-sm">{e.track.title} · {e.week} · {e.votes} votes{e.shortlisted_by.length ? " · shortlisted" : ""}</p>)}</div>
            <div className="rounded-3xl border border-white/5 bg-[#12141D] p-5" data-testid="dashboard-festival"><Overline color="text-orange-300">Festival applications</Overline>
              {d.festival_entries.length === 0 && <p className="mt-2 text-sm text-slate-500">None yet. <Link to="/live" className="text-orange-300 underline">Apply</Link></p>}
              {d.festival_entries.map((p) => <p key={p.id} className="mt-2 text-sm">{p.stage_name} · {p.slot} · {p.votes} live votes</p>)}</div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Dashboard() { return <RequireAuth><Inner /></RequireAuth>; }
