import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Headphones, Mic2, Building2, Video } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPut, errMsg } from "@/lib/api";
import type { Profile, ProfileUpdate, Role } from "@/lib/types";
import { useMe } from "@/lib/hooks";
import { PageHeader, RequireAuth } from "@/components/common";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";

const ROLES: { v: Role; l: string; d: string; icon: typeof Mic2; color: string }[] = [
  { v: "listener", l: "Listener", d: "Discover, vote, save and earn HypePoints", icon: Headphones, color: "#EC4899" },
  { v: "artist", l: "Artist", d: "Upload songs, hypeJACK Studio, campaigns, festivals", icon: Mic2, color: "#22D3EE" },
  { v: "creator", l: "Creator", d: "Apply to campaigns, download UGC packs", icon: Video, color: "#A3E635" },
  { v: "partner", l: "Industry partner", d: "Labels, radio, festivals, brands — catalog & shortlists", icon: Building2, color: "#FBBF24" },
];

function Inner() {
  const { me } = useMe();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const genres = useQuery({ queryKey: ["genres"], queryFn: () => apiGet<string[]>("/genres") });
  const [f, setF] = useState<ProfileUpdate>({ display_name: "", role: "listener", bio: "", genres: [], is_public: true, handle: "" });
  useEffect(() => { if (me) setF({ display_name: me.display_name, role: me.role, bio: me.bio, genres: me.genres, is_public: me.is_public, handle: me.handle }); }, [me]);
  const save = useMutation({
    mutationFn: () => apiPut<Profile>("/me", f),
    onSuccess: (p) => {
      qc.setQueryData(["me"], p); qc.invalidateQueries({ queryKey: ["me"] }); toast.success("Profile saved");
      if (sp.get("welcome")) nav(p.role === "artist" ? "/studio" : p.role === "creator" ? "/creators" : "/discover");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const welcome = !!sp.get("welcome") || (me && !me.onboarded);
  return (
    <div className="max-w-3xl">
      <PageHeader over={welcome ? "Welcome to YouHype" : "Settings"} color="text-pink-400" title={welcome ? "Set up your account" : "Profile & privacy"} sub="Choose how you'll use YouHype. You can change this any time." />
      <form className="space-y-8" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <div className="grid gap-3 sm:grid-cols-2" data-testid="role-picker">
          {ROLES.map((r) => {
            const Icon = r.icon;
            return (
              <button type="button" key={r.v} onClick={() => setF({ ...f, role: r.v })} data-testid={`role-option-${r.v}`}
                className={cn("rounded-2xl border p-5 text-left transition-colors", f.role === r.v ? "border-white/40 bg-white/[0.06]" : "border-white/10 hover:border-white/25")}>
                <Icon className="size-6" style={{ color: r.color }} />
                <p className="mt-3 font-heading font-semibold">{r.l}</p>
                <p className="text-sm text-slate-400">{r.d}</p>
              </button>
            );
          })}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5"><span className="text-sm text-slate-300">Display / artist name</span>
            <input required minLength={2} value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} data-testid="settings-display-name" className="h-11 w-full rounded-xl border border-white/10 bg-white/5 px-4 outline-none focus:border-pink-500/60" /></label>
          <label className="space-y-1.5"><span className="text-sm text-slate-300">Social handle (optional)</span>
            <input value={f.handle} onChange={(e) => setF({ ...f, handle: e.target.value })} placeholder="@yourname" data-testid="settings-handle" className="h-11 w-full rounded-xl border border-white/10 bg-white/5 px-4 outline-none focus:border-pink-500/60" /></label>
        </div>
        <label className="block space-y-1.5"><span className="text-sm text-slate-300">Bio</span>
          <textarea value={f.bio} maxLength={400} onChange={(e) => setF({ ...f, bio: e.target.value })} rows={3} data-testid="settings-bio" className="w-full rounded-xl border border-white/10 bg-white/5 p-4 outline-none focus:border-pink-500/60" /></label>
        <div><p className="mb-2 text-sm text-slate-300">Favourite genres (used for recommendations & creator matching)</p>
          <div className="flex flex-wrap gap-2">{(genres.data ?? []).map((g) => {
            const on = f.genres.includes(g);
            return <button type="button" key={g} data-testid={`settings-genre-${g}`} onClick={() => setF({ ...f, genres: on ? f.genres.filter((x) => x !== g) : [...f.genres, g] })}
              className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors", on ? "border-pink-400 bg-pink-500/15" : "border-white/10 hover:border-white/30")}>{g}</button>;
          })}</div></div>
        <label className="flex items-center gap-3 rounded-xl border border-white/10 p-4">
          <Checkbox checked={f.is_public} onCheckedChange={(v) => setF({ ...f, is_public: !!v })} data-testid="settings-public-checkbox" />
          <span className="text-sm"><b>Public profile</b> — others can see your profile page and published tracks. Turn off to hide your profile.</span>
        </label>
        <button disabled={save.isPending} data-testid="settings-save-button" className="rounded-full bg-gradient-to-r from-pink-500 to-orange-400 px-8 py-3 font-semibold text-white transition-opacity disabled:opacity-50">
          {save.isPending ? "Saving…" : welcome ? "Continue" : "Save changes"}
        </button>
      </form>
    </div>
  );
}

export default function SettingsPage() { return <RequireAuth><Inner /></RequireAuth>; }
