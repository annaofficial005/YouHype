import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { apiGet, apiPost } from "@/lib/api";
import type { IndieTrack } from "@/lib/types";
import { getPrefs } from "@/lib/prefs";

export interface PlayItem {
  id: string; title: string; artist: string; cover: string; src: string;
  kind: "track" | "revive" | "indie"; link?: string;
}

interface PlayerCtx {
  current: PlayItem | null; playing: boolean; time: number; duration: number; volume: number;
  segmentEnd: number | null;
  play: (item: PlayItem, queue?: PlayItem[], start?: number, end?: number) => void;
  toggle: () => void; seek: (t: number) => void; next: () => void; prev: () => void;
  setVolume: (v: number) => void; pause: () => void;
}

const Ctx = createContext<PlayerCtx | null>(null);

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [current, setCurrent] = useState<PlayItem | null>(null);
  const [queue, setQueue] = useState<PlayItem[]>([]);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVol] = useState(() => getPrefs().volume);
  const [segmentEnd, setSegmentEnd] = useState<number | null>(null);
  const segRef = useRef<number | null>(null);

  useEffect(() => {
    const a = new Audio();
    a.preload = "metadata";
    audio.current = a;
    const onTime = () => {
      setTime(a.currentTime);
      if (segRef.current !== null && a.currentTime >= segRef.current) { a.pause(); segRef.current = null; setSegmentEnd(null); }
    };
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("loadedmetadata", () => setDuration(a.duration || 0));
    a.addEventListener("play", () => setPlaying(true));
    a.addEventListener("pause", () => setPlaying(false));
    a.addEventListener("ended", () => { setPlaying(false); window.dispatchEvent(new Event("yh-ended")); });
    a.addEventListener("error", () => { setPlaying(false); if (a.src) window.dispatchEvent(new CustomEvent("yh-audio-error", { detail: "this track" })); });
    a.volume = getPrefs().volume;
    // any video starting playback pauses music so sounds never overlap
    const onVideo = () => a.pause();
    window.addEventListener("yh-video-play", onVideo);
    return () => { a.pause(); window.removeEventListener("yh-video-play", onVideo); };
  }, []);

  const play = useCallback((item: PlayItem, q?: PlayItem[], start?: number, end?: number) => {
    const a = audio.current;
    if (!a) return;
    if (q) setQueue(q);
    else setQueue((old) => (old.some((x) => x.id === item.id) ? old : [item]));
    const same = current?.id === item.id && current.src === item.src;
    if (!same) {
      a.src = item.src;
      setCurrent(item);
      setTime(0);
      if (item.kind === "track") apiPost(`/tracks/${item.id}/play`).catch(() => undefined);
      else if (item.kind === "revive") apiPost(`/revive/${item.id}/play`).catch(() => undefined);
    }
    segRef.current = end ?? null;
    setSegmentEnd(end ?? null);
    // play() must run synchronously inside the tap/click (iOS Safari & Chrome autoplay rules); seek once metadata is known.
    const seekTo = () => { if (start !== undefined) a.currentTime = start; };
    if (start !== undefined) { if (a.readyState >= 1) seekTo(); else a.addEventListener("loadedmetadata", seekTo, { once: true }); }
    a.play().catch((err: unknown) => {
      setPlaying(false);
      if (err instanceof DOMException && err.name === "NotAllowedError") return;
      window.dispatchEvent(new CustomEvent("yh-audio-error", { detail: item.title }));
    });
    window.dispatchEvent(new Event("yh-audio-play"));
  }, [current]);

  const toggle = useCallback(() => {
    const a = audio.current;
    if (!a || !current) return;
    if (a.paused) { a.play().catch(() => undefined); window.dispatchEvent(new Event("yh-audio-play")); } else a.pause();
  }, [current]);

  const pause = useCallback(() => audio.current?.pause(), []);
  const seek = useCallback((t: number) => { if (audio.current) audio.current.currentTime = t; }, []);
  const setVolume = useCallback((v: number) => { setVol(v); if (audio.current) audio.current.volume = v; localStorage.setItem("yh-prefs", JSON.stringify({ ...getPrefs(), volume: v })); }, []);
  const step = useCallback(async (dir: 1 | -1) => {
    const a = audio.current;
    if (!current || !a) return;
    // standard player behaviour: "previous" restarts the song if it is more than 3s in
    if (dir === -1 && a.currentTime > 3) { a.currentTime = 0; if (a.paused) a.play().catch(() => undefined); return; }
    let q = queue;
    if (q.length <= 1) {
      // single song started on its own: continue through the independent-artists radio so next/prev always move
      const list = await apiGet<IndieTrack[]>("/indie?slot=radio").catch(() => [] as IndieTrack[]);
      q = [current, ...list.filter((x) => x.id !== current.id).map((x): PlayItem => ({ id: x.id, title: x.title, artist: x.artist, cover: x.artwork_url, src: x.stream_url, kind: "indie", link: "/on-air" }))];
      setQueue(q);
    }
    if (q.length <= 1) return;
    const i = Math.max(0, q.findIndex((x) => x.id === current.id));
    play(q[(i + dir + q.length) % q.length], q);
  }, [current, queue, play]);

  useEffect(() => {
    const onEnd = () => step(1);
    window.addEventListener("yh-ended", onEnd);
    return () => window.removeEventListener("yh-ended", onEnd);
  }, [step]);

  return (
    <Ctx.Provider value={{ current, playing, time, duration, volume, segmentEnd, play, toggle, seek, next: () => void step(1), prev: () => void step(-1), setVolume, pause }}>
      {children}
    </Ctx.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePlayer(): PlayerCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePlayer outside PlayerProvider");
  return c;
}
