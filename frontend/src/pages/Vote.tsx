import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Crown } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPost, errMsg } from "@/lib/api";
import type { Contest, VoteOut } from "@/lib/types";
import { deviceId } from "@/lib/hooks";
import { Cover, Logo, NibiruBadge } from "@/components/common";
import { NIBIRU } from "@/lib/assets";

export default function VotePage() {
  const { contestId = "" } = useParams();
  const qc = useQueryClient();
  const key = `yh-voted-${contestId}`;
  const [voted, setVoted] = useState<string | null>(localStorage.getItem(key));
  const q = useQuery({ queryKey: ["contest", contestId], queryFn: () => apiGet<Contest>(`/contests/${contestId}`), refetchInterval: 4000 });
  const vote = useMutation({
    mutationFn: (pid: string) => apiPost<VoteOut>(`/contests/${contestId}/vote`, { performer_id: pid, device_id: deviceId() }),
    onSuccess: (r, pid) => {
      if (r.ok) { toast.success(r.message); localStorage.setItem(key, pid); setVoted(pid); } else { toast.error(r.message); if (r.message.includes("already voted")) { localStorage.setItem(key, "done"); setVoted("done"); } }
      qc.invalidateQueries({ queryKey: ["contest", contestId] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const c = q.data;
  const total = (c?.performers ?? []).reduce((s, p) => s + p.votes, 0);
  return (
    <div className="min-h-dvh bg-[#0B0C10] pb-safe">
      <div className="relative h-56 overflow-hidden">
        <img src={NIBIRU.stage} alt="" className="animate-kenburns absolute inset-0 size-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/30 to-[#0B0C10]" />
        <div className="pt-safe relative flex h-full flex-col justify-between p-4">
          <Link to="/" data-testid="vote-home-link"><Logo size={30} /></Link>
          <div><NibiruBadge /><h1 className="mt-2 font-heading text-3xl font-extrabold" data-testid="vote-contest-name">{c?.name ?? "Live vote"}</h1>
            <p className="text-sm text-slate-300">{c ? `${c.stage} · ${c.date}` : ""}</p></div>
        </div>
      </div>
      <div className="mx-auto max-w-lg space-y-3 p-4">
        {q.isError && <p className="rounded-2xl border border-rose-400/30 p-4 text-sm text-rose-200">Contest not found.</p>}
        {c && c.status !== "voting" && <p className="rounded-2xl border border-amber-300/30 bg-amber-300/5 p-4 text-sm text-amber-100" data-testid="vote-closed-note">Voting is not open for this contest right now ({c.status}). Rankings are shown below.</p>}
        {voted && <p className="flex items-center gap-2 rounded-2xl border border-lime-300/30 bg-lime-300/5 p-4 text-sm text-lime-100" data-testid="vote-thanks"><CheckCircle2 className="size-5" /> Thanks! Your vote for this contest is recorded on this device.</p>}
        {(c?.performers ?? []).map((p, i) => (
          <div key={p.id} className="rounded-2xl border border-white/5 bg-[#12141D] p-4" data-testid={`vote-performer-${p.id}`}>
            <div className="flex items-center gap-3">
              <span className="w-5 font-mono text-orange-300">{i === 0 && p.votes > 0 ? <Crown className="size-4" /> : i + 1}</span>
              <Cover src={p.cover_url} alt="" className="size-14 rounded-xl" />
              <div className="min-w-0 flex-1"><p className="truncate font-heading font-semibold">{p.stage_name}</p><p className="truncate text-xs text-slate-400">{p.slot} · “{p.track_title}”</p></div>
              <span className="font-mono text-lg font-bold" data-testid={`vote-count-${p.id}`}>{p.votes}</span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full bg-gradient-to-r from-orange-400 to-pink-500 transition-[width] duration-700" style={{ width: `${total ? (p.votes / total) * 100 : 0}%` }} /></div>
            {c?.status === "voting" && !voted && (
              <button onClick={() => vote.mutate(p.id)} disabled={vote.isPending} data-testid={`vote-button-${p.id}`} className="mt-3 h-12 w-full rounded-full bg-gradient-to-r from-orange-400 to-pink-500 font-semibold text-black transition-opacity disabled:opacity-50">Vote for {p.stage_name}</button>
            )}
            {voted === p.id && <p className="mt-2 text-center text-xs text-lime-200">Your vote</p>}
          </div>
        ))}
        <p className="pt-4 text-center text-[11px] text-slate-500">One vote per device and per account. Rankings update live. YouHype × NIBIRU is a proposed concept — no partnership signed.</p>
      </div>
    </div>
  );
}
