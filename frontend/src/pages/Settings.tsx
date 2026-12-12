import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Headphones, Mic2, Building2, Video } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPut, errMsg } from "@/lib/api";
import type { Profile, ProfileUpdate, Role } from "@/lib/types";
import { useMe } from "@/lib/hooks";
import { Overline, PageHeader } from "@/components/common";
import { Show, SignInButton } from "@clerk/react";
import { getPrefs, setPrefs, type Prefs } from "@/lib/prefs";
import { usePlayer } from "@/lib/player";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";

const ROLES: { v: Role; l: string; d: string; icon: typeof Mic2; color: string }[] = [
  { v: "listener", l: "Listener", d: "Discover, vote, save and earn HypePoints", icon: Headphones, color: "#EC4899" },
  { v: "artist", l: "Artist", d: "Upload songs, HypeJACK Studio, campaigns, festivals", icon: Mic2, color: "#22D3EE" },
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

function AppPrefs() {
  const [p, setP] = useState<Prefs>(getPrefs);
  const player = usePlayer();
  const upd = (x: Partial<Prefs>) => { setP(setPrefs(x)); toast.success("Preference saved on this device"); };
  return (
    <section className="mb-10 max-w-3xl space-y-4 rounded-3xl border border-white/10 bg-[#12141D] p-5 md:p-6" data-testid="app-preferences">
      <Overline color="text-cyan-300">App preferences · no account needed</Overline>
      <label className="flex items-center gap-3"><Checkbox checked={p.feedSound} onCheckedChange={(v) => upd({ feedSound: !!v })} data-testid="pref-feed-sound" />
        <span className="text-sm"><b>Play Discover videos with sound</b> — if your browser blocks it, tap "Tap for sound" once.</span></label>
      <label className="flex items-center gap-3"><Checkbox checked={p.reduceMotion} onCheckedChange={(v) => upd({ reduceMotion: !!v })} data-testid="pref-reduce-motion" />
        <span className="text-sm"><b>Reduce motion</b> — calmer page transitions.</span></label>
      <label className="block space-y-1 text-sm"><span><b>Player volume</b> · {Math.round(player.volume * 100)}%</span>
        <input type="range" min={0} max={1} step={0.05} value={player.volume} onChange={(e) => player.setVolume(Number(e.target.value))} className="w-full max-w-xs accent-cyan-400" data-testid="pref-volume" /></label>
    </section>
  );
}

export default function SettingsPage() {
  return (
    <div>
      <Show when="signed-in"><Inner /></Show>
      <Show when="signed-out">
        <PageHeader over="Settings" color="text-pink-400" title="Settings" sub="Your playback preferences work right away. Sign in to edit your profile, role and privacy." />
        <div className="mb-8 flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-3xl border border-pink-400/20 bg-pink-500/5 p-5" data-testid="settings-signin-card">
          <p className="text-sm text-slate-300">Profile, account type (listener · artist · creator · partner) and privacy need an account.</p>
          <SignInButton><button className="rounded-full bg-white px-5 py-2 text-sm font-semibold text-black" data-testid="settings-sign-in-button">Sign in / Sign up</button></SignInButton>
        </div>
      </Show>
      <AppPrefs />
    </div>
  );
}
