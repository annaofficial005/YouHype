import { useAuth } from "@clerk/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { apiGet, apiPost, errMsg } from "@/lib/api";
import type { MyState, Profile, ReactOut, Track } from "@/lib/types";
import type { PlayItem } from "@/lib/player";

export function useMe() {
  const { isSignedIn, isLoaded } = useAuth();
  const q = useQuery({ queryKey: ["me"], queryFn: () => apiGet<Profile>("/me"), enabled: !!isSignedIn });
  return { me: isSignedIn ? q.data : undefined, isSignedIn: !!isSignedIn, isLoaded, loading: q.isLoading };
}

export function useTrackState(trackId: string) {
  const { isSignedIn } = useAuth();
  return useQuery({ queryKey: ["track-state", trackId], queryFn: () => apiGet<MyState>(`/tracks/${trackId}/state`), enabled: !!isSignedIn && !!trackId });
}

export function useReact(trackId: string) {
  const qc = useQueryClient();
  const nav = useNavigate();
  const { isSignedIn } = useAuth();
  const m = useMutation({
    mutationFn: (kind: "like" | "save" | "vote" | "share") => apiPost<ReactOut>(`/tracks/${trackId}/react`, { kind }),
    onSuccess: (r, kind) => {
      qc.setQueryData(["track-state", trackId], r.state);
      qc.invalidateQueries({ queryKey: ["tracks"] });
      qc.invalidateQueries({ queryKey: ["feed"] });
      qc.invalidateQueries({ queryKey: ["track", trackId] });
      qc.invalidateQueries({ queryKey: ["library"] });
      if (r.points > 0) { toast.success(`+${r.points} HypePoints`); qc.invalidateQueries({ queryKey: ["me"] }); }
      else if (kind === "vote") toast.success(r.state.voted ? "Vote counted" : "Vote removed");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  return {
    ...m,
    act: (kind: "like" | "save" | "vote" | "share") => {
      if (!isSignedIn) { toast("Sign in to react to tracks"); nav("/sign-in"); return; }
      m.mutate(kind);
    },
  };
}

export async function shareLink(path: string, title: string): Promise<boolean> {
  const url = `${window.location.origin}${path}`;
  try {
    if (navigator.share) { await navigator.share({ title, url }); return true; }
    await navigator.clipboard.writeText(url);
    toast.success("Link copied to clipboard");
    return true;
  } catch {
    return false;
  }
}

export const toPlay = (t: Track): PlayItem => ({ id: t.id, title: t.title, artist: t.artist_name, cover: t.cover_url, src: t.audio_url, kind: "track", link: `/track/${t.id}` });

export const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const compact = (n: number) => Intl.NumberFormat("en", { notation: "compact" }).format(n);

export function deviceId(): string {
  let id = localStorage.getItem("yh-device");
  if (!id) { id = crypto.randomUUID(); localStorage.setItem("yh-device", id); }
  return id;
}
