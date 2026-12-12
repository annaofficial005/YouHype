"""Real audio analysis for hypeJACK Studio (numpy-only DSP over an FFmpeg decode).

Detects tempo, beat grid, energy curve, spectral brightness, key, repetition (self-similarity),
structure (novelty segmentation) and ranks three promotional highlights. HypeScore is an
experimental, transparent indicator built from these measurable features + platform engagement.
"""
import math
import subprocess

import numpy as np
import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
SR = 22050
HOP = 512
NFFT = 2048


def decode(path: str, sr: int = SR) -> np.ndarray:
    cmd = [FFMPEG, "-v", "error", "-i", path, "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"]
    out = subprocess.run(cmd, capture_output=True, check=True, timeout=180).stdout
    y = np.frombuffer(out, dtype=np.float32)
    if y.size < sr * 5:
        raise ValueError("Audio is too short — upload at least 5 seconds")
    return y


def _stft_mag(y: np.ndarray) -> np.ndarray:
    n_frames = 1 + (len(y) - NFFT) // HOP
    idx = np.arange(NFFT)[None, :] + HOP * np.arange(n_frames)[:, None]
    win = np.hanning(NFFT).astype(np.float32)
    mags = []
    for s in range(0, n_frames, 2000):  # chunked to keep memory bounded
        frames = y[idx[s:s + 2000]] * win
        mags.append(np.abs(np.fft.rfft(frames, axis=1)).astype(np.float32))
    return np.vstack(mags)  # (frames, bins)


def _norm(x: np.ndarray) -> np.ndarray:
    lo, hi = np.percentile(x, 5), np.percentile(x, 95)
    return np.clip((x - lo) / (hi - lo + 1e-9), 0, 1)


def _smooth(x: np.ndarray, n: int) -> np.ndarray:
    if n <= 1:
        return x
    k = np.ones(n) / n
    return np.convolve(x, k, mode="same")


KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
MAJOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])


def analyze(path: str, highlight_len: float = 15.0) -> dict:
    y = decode(path)
    duration = len(y) / SR
    S = _stft_mag(y)
    fps = SR / HOP
    freqs = np.fft.rfftfreq(NFFT, 1 / SR)

    rms = np.sqrt(np.mean((S ** 2), axis=1)) / NFFT
    logS = np.log1p(S)
    flux = np.maximum(0, np.diff(logS, axis=0)).sum(axis=1)
    onset = np.concatenate([[0], flux])
    onset = onset - _smooth(onset, int(fps * 0.5))
    onset = np.maximum(onset, 0)
    centroid = (S * freqs[None, :]).sum(axis=1) / (S.sum(axis=1) + 1e-9)

    # Tempo: autocorrelation of the onset envelope in 70–180 BPM, weighted toward ~120.
    oe = onset - onset.mean()
    ac = np.correlate(oe[: int(fps * 60)], oe[: int(fps * 60)], mode="full")[len(oe[: int(fps * 60)]) - 1:]
    lags = np.arange(len(ac))
    bpm_axis = 60 * fps / np.maximum(lags, 1)
    valid = (bpm_axis >= 70) & (bpm_axis <= 180)
    weight = np.exp(-0.5 * (np.log2(bpm_axis / 120.0) / 0.9) ** 2)
    score = np.where(valid, ac * weight, -np.inf)
    best_lag = int(np.argmax(score))
    bpm = float(60 * fps / best_lag)
    beat_strength = float(np.clip(ac[best_lag] / (ac[0] + 1e-9), 0, 1))

    # Beat phase: offset that maximizes onset energy on the grid.
    period = best_lag
    phase = int(np.argmax([onset[p::period].sum() for p in range(period)]))
    beats = (np.arange(phase, len(onset), period) / fps).round(3).tolist()

    # Per-second curves
    secs = int(duration)
    def per_sec(x):
        return np.array([x[int(i * fps): int((i + 1) * fps)].mean() if int((i + 1) * fps) <= len(x) else x[int(i * fps):].mean() for i in range(secs)])
    energy_s = _norm(_smooth(per_sec(rms), 3))
    onset_s = _norm(_smooth(per_sec(onset), 3))
    bright_s = _norm(_smooth(per_sec(centroid), 3))

    # Chroma for key + repetition
    pitch = np.where(freqs > 30, np.round(12 * np.log2(np.maximum(freqs, 1) / 440.0) + 69) % 12, -1)
    chroma = np.zeros((S.shape[0], 12), dtype=np.float32)
    for pc in range(12):
        chroma[:, pc] = S[:, pitch == pc].sum(axis=1)
    cm = chroma.mean(axis=0)
    cands = []
    for i in range(12):
        cands.append((np.corrcoef(np.roll(MAJOR, i), cm)[0, 1], f"{KEYS[i]} major"))
        cands.append((np.corrcoef(np.roll(MINOR, i), cm)[0, 1], f"{KEYS[i]} minor"))
    key = max(cands)[1]

    # Self-similarity on 1-second chroma+energy vectors
    feat = np.array([chroma[int(i * fps): int((i + 1) * fps)].mean(axis=0) for i in range(secs)])
    feat = feat / (np.linalg.norm(feat, axis=1, keepdims=True) + 1e-9)
    ssm = feat @ feat.T
    L = int(min(highlight_len, max(5, duration / 3)))
    rep_s = np.zeros(secs)
    for t in range(secs - L + 1):
        best = 0.0
        for u in range(0, secs - L + 1, 2):
            if abs(u - t) < L:
                continue
            best = max(best, float(np.mean(np.diag(ssm[t:t + L, u:u + L]))))
        rep_s[t] = best
    rep_n = _norm(rep_s) if rep_s.max() > 0 else rep_s

    # Structure: novelty with checkerboard kernel
    k = 4
    kern = np.kron(np.array([[1, -1], [-1, 1]]), np.ones((k, k)))
    nov = np.zeros(secs)
    for t in range(k, secs - k):
        nov[t] = (ssm[t - k:t + k, t - k:t + k] * kern).sum()
    nov = _smooth(np.maximum(nov, 0), 3)
    bounds = [0]
    for t in np.argsort(-nov):
        if nov[t] <= 0:
            break
        if all(abs(t - b) >= 12 for b in bounds) and secs - t >= 8:
            bounds.append(int(t))
        if len(bounds) >= 9:
            break
    bounds = sorted(bounds) + [secs]
    sections = []
    for i in range(len(bounds) - 1):
        a, b = bounds[i], bounds[i + 1]
        e = float(energy_s[a:b].mean()) if b > a else 0
        r = float(rep_n[a:max(a + 1, b - L + 1)].mean()) if b > a else 0
        if i == 0 and e < 0.5:
            label = "Intro"
        elif i == len(bounds) - 2 and e < 0.5:
            label = "Outro"
        elif e > 0.8 and r > 0.5:
            label = "Chorus"
        elif e > 0.8:
            label = "Drop / Peak"
        elif i + 1 < len(bounds) - 1 and energy_s[bounds[i + 1]:bounds[i + 1] + 8].mean() > e + 0.15:
            label = "Build-up"
        else:
            label = "Verse"
        sections.append({"start": a, "end": b, "label": label, "energy": round(e, 2)})

    highlights = rank_windows(energy_s, onset_s, rep_n, beats, sections, duration, L)

    # Waveform peaks for UI (600 bars)
    nb = 600
    chunk = max(1, len(y) // nb)
    peaks = np.abs(y[: chunk * nb]).reshape(nb, chunk).max(axis=1)
    peaks = (peaks / (peaks.max() + 1e-9)).round(3).tolist()

    first_peak = next((i for i, v in enumerate(energy_s) if v > 0.6), secs)
    return {
        "duration": round(duration, 2), "bpm": round(bpm, 1), "beat_strength": round(beat_strength, 2),
        "key": key, "energy": round(float(energy_s.mean()), 2),
        "danceability": round(float(np.clip(0.6 * beat_strength + 0.4 * onset_s.mean() + (0.1 if 95 <= bpm <= 130 else 0), 0, 1)), 2),
        "brightness": round(float(bright_s.mean()), 2), "repetition": round(float(rep_s.max()), 2),
        "time_to_peak": int(first_peak), "beats": beats[:2000], "sections": sections,
        "highlights": highlights, "waveform": peaks,
        "energy_curve": [round(float(v), 3) for v in energy_s],
        "highlight_length": L,
        "onset_curve": [round(float(v), 3) for v in onset_s],
        "rep_curve": [round(float(v), 3) for v in rep_n],
    }


def rank_windows(energy_s, onset_s, rep_n, beats, sections, duration: float, L: int, n: int = 3) -> list[dict]:
    """Score every L-second window (energy, rhythm, repetition, lift) and return the top n, beat-snapped.
    Prefers non-overlapping windows; on short recordings relaxes overlap so n candidates are always returned."""
    energy_s, onset_s, rep_n = np.asarray(energy_s, float), np.asarray(onset_s, float), np.asarray(rep_n, float)
    secs = len(energy_s)
    L = max(1, min(int(L), secs))
    cands = []
    for t in range(0, max(1, secs - L + 1)):
        e = energy_s[t:t + L].mean()
        o = onset_s[t:t + L].mean() if len(onset_s) else 0.0
        r = rep_n[t] if t < len(rep_n) else 0.0
        pre = energy_s[max(0, t - 4):t].mean() if t >= 4 else energy_s[t]
        contrast = np.clip((energy_s[t:t + 4].mean() - pre) * 2, 0, 1)
        s = 0.35 * e + 0.25 * o + 0.25 * r + 0.15 * contrast
        cands.append((float(s), t, float(e), float(o), float(r), float(contrast)))
    cands.sort(reverse=True)
    beat_arr = np.array(beats) if beats else np.array([0.0])
    picked: list[tuple] = []
    for gap in (L, L / 2, 1):  # relax overlap on short songs
        for c in cands:
            if len(picked) == n:
                break
            if c in picked or any(abs(c[1] - p[1]) < gap for p in picked):
                continue
            picked.append(c)
    while picked and len(picked) < n:  # recording shorter than one window: reuse best start
        picked.append(picked[0])
    out = []
    for s, t, e, o, r, c in picked:
        start = float(beat_arr[np.argmin(np.abs(beat_arr - t))]) if abs(float(beat_arr[np.argmin(np.abs(beat_arr - t))]) - t) < 1.5 else float(t)
        start = max(0.0, min(start, duration - L))
        reasons = []
        if r > 0.6: reasons.append("repeats elsewhere in the song (likely hook/chorus)")
        if e > 0.65: reasons.append("high sustained energy")
        if o > 0.6: reasons.append("dense rhythmic activity")
        if c > 0.4: reasons.append("strong energy lift at the entry point")
        if not reasons: reasons.append("most balanced section for a short clip")
        sec_label = next((x["label"] for x in sections if x["start"] <= t < x["end"]), "Section")
        out.append({
            "rank": len(out) + 1, "start": round(start, 2), "end": round(start + L, 2),
            "score": round(s * 100), "label": sec_label, "energy": round(e, 2), "rhythm": round(o, 2),
            "repetition": round(r, 2), "lift": round(c, 2), "reasons": reasons,
        })
    return out


def hypescore(a: dict, stats: dict | None = None) -> dict:
    """Experimental 0–100 promotional potential indicator. Transparent weighted sum."""
    stats = stats or {}
    hook = (a["highlights"][0]["score"] / 100) if a.get("highlights") else 0
    tempo_fit = math.exp(-0.5 * ((a["bpm"] - 115) / 25) ** 2)
    intro = max(0.0, 1 - a["time_to_peak"] / 45)
    parts = [
        ("Hook strength", 22, hook, "Score of the strongest 15s highlight (energy, rhythm, repetition, lift)."),
        ("Energy", 14, a["energy"], "Average loudness/intensity across the track."),
        ("Danceability", 14, a["danceability"], "Beat regularity and rhythmic density."),
        ("Repetition / memorability", 12, min(1.0, a["repetition"]), "How strongly a section recurs (chorus-like hooks)."),
        ("Tempo fit for short video", 10, tempo_fit, "Closeness to 90–140 BPM, common in short-form trends."),
        ("Fast intro", 8, intro, "How quickly the song reaches a high-energy moment."),
    ]
    eng_raw = stats.get("plays", 0) * 0.2 + stats.get("likes", 0) + stats.get("saves", 0) * 1.5 + stats.get("shares", 0) * 2 + stats.get("votes", 0) * 1.5
    eng = min(1.0, math.log1p(eng_raw) / math.log1p(500))
    parts.append(("Audience engagement", 20, eng, "Real YouHype plays, likes, saves, shares and votes (log-scaled). 0 until people interact."))
    breakdown = [{"factor": n, "weight": w, "value": round(v, 2), "points": round(w * v, 1), "explain": d} for n, w, v, d in parts]
    total = round(sum(b["points"] for b in breakdown))
    return {"score": int(min(100, total)), "breakdown": breakdown,
            "disclaimer": "HypeScore is an experimental indicator based on measurable audio features and on-platform engagement. It does not predict or guarantee virality."}
