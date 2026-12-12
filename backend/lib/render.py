"""hypeJACK video renderer: real 9:16 MP4s rendered frame-by-frame (Pillow) and encoded by FFmpeg
with the selected highlight's audio. Cuts land on detected beats; text, captions, CTA and an
audio-reactive equalizer are animated per frame."""
import os
import subprocess
import textwrap

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageFilter

from lib.audio import FFMPEG, decode

W, H, FPS = 540, 960, 24

STYLES = {
    "lifestyle": {"accent": (255, 159, 67), "beats_per_cut": 4, "flash": False, "tint": None},
    "dance challenge": {"accent": (190, 242, 100), "beats_per_cut": 2, "flash": True, "tint": None},
    "pov": {"accent": (56, 189, 248), "beats_per_cut": 4, "flash": False, "tint": None},
    "storytelling": {"accent": (251, 191, 36), "beats_per_cut": 8, "flash": False, "tint": (40, 30, 20)},
    "festival": {"accent": (251, 146, 60), "beats_per_cut": 2, "flash": True, "tint": None},
    "cinematic": {"accent": (226, 232, 240), "beats_per_cut": 8, "flash": False, "tint": (10, 20, 40)},
    "urban": {"accent": (236, 72, 153), "beats_per_cut": 2, "flash": True, "tint": None},
    "nostalgic": {"accent": (245, 158, 11), "beats_per_cut": 4, "flash": False, "tint": (70, 45, 15)},
    "trending": {"accent": (34, 211, 238), "beats_per_cut": 2, "flash": True, "tint": None},
}

FONT_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
]


def font(size: int):
    for p in FONT_CANDIDATES:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default(size=size)


def _cover(img: Image.Image, w: int, h: int) -> Image.Image:
    return ImageOps.fit(img.convert("RGB"), (w, h), Image.LANCZOS)


def _gradient_card(accent, idx) -> Image.Image:
    """Animated-graphics fallback background when no images exist."""
    y, x = np.mgrid[0:H, 0:W]
    a = np.array(accent, dtype=np.float32)
    base = np.array([12, 12, 20], dtype=np.float32)
    t = ((x / W) * 0.5 + (y / H) * 0.5 + idx * 0.25) % 1.0
    arr = base[None, None, :] * (1 - t[..., None]) + a[None, None, :] * t[..., None] * 0.8
    return Image.fromarray(arr.astype(np.uint8))


def _text_layer(text: str, size: int, color=(255, 255, 255), pill=None, width=22, align="center") -> Image.Image:
    f = font(size)
    lines = textwrap.wrap(text, width=width) or [""]
    d0 = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    widths = [d0.textbbox((0, 0), ln, font=f)[2] for ln in lines]
    lh = int(size * 1.25)
    pw, ph = max(widths) + 40, lh * len(lines) + 28
    layer = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    if pill:
        d.rounded_rectangle([0, 0, pw - 1, ph - 1], radius=22, fill=pill)
    for i, ln in enumerate(lines):
        x = (pw - widths[i]) // 2 if align == "center" else 20
        d.text((x + 2, 14 + i * lh + 2), ln, font=f, fill=(0, 0, 0, 160))
        d.text((x, 14 + i * lh), ln, font=f, fill=color + (255,))
    return layer


class ClipReel:
    """Sequential frame readers over pre-normalised 540x960/24fps stock clips; each sequence index gets its own clip
    (cycling), starting at a varied offset and looping if the clip runs out."""

    def __init__(self, clips: list[str]):
        self.clips, self.cur, self.proc, self.uses = clips, -1, None, 0

    def _open(self, idx: int):
        self.close()
        off = (idx * 1.7) % 4
        self.proc = subprocess.Popen([FFMPEG, "-v", "error", "-ss", f"{off:.2f}", "-i", self.clips[idx % len(self.clips)],
                                      "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-"],
                                     stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        self.cur = idx

    def frame(self, idx: int) -> Image.Image:
        if idx != self.cur or self.proc is None:
            self._open(idx)
        buf = self.proc.stdout.read(W * H * 3)
        if len(buf) < W * H * 3:  # clip ended: loop it
            self._open(idx)
            buf = self.proc.stdout.read(W * H * 3)
        if len(buf) < W * H * 3:
            return Image.new("RGB", (W, H), (12, 12, 18))
        return Image.frombytes("RGB", (W, H), buf)

    def close(self):
        if self.proc:
            self.proc.kill()
            self.proc.wait()
            self.proc = None


def render_video(*, audio_path: str, start: float, duration: int, beats: list, images: list[str],
                 hook: str, captions: list[str], cta: str, artist: str, title: str, style: str,
                 platform: str, out_path: str, thumb_path: str, progress=None, clips: list[str] | None = None) -> None:
    st = STYLES.get(style, STYLES["trending"])
    accent = st["accent"]
    # audio segment for equalizer + bounds
    y_full = decode(audio_path)
    total = len(y_full) / 22050
    start = max(0.0, min(start, max(0.0, total - duration)))
    dur = min(duration, total - start)
    seg = y_full[int(start * 22050): int((start + dur) * 22050)]
    n_frames = int(dur * FPS)
    spf = 22050 // FPS
    bands = 18
    eq = np.zeros((n_frames, bands))
    for i in range(n_frames):
        chunk = seg[i * spf:(i + 1) * spf]
        if len(chunk) < 64:
            continue
        sp = np.abs(np.fft.rfft(chunk * np.hanning(len(chunk))))
        edges = np.unique(np.geomspace(2, len(sp) - 1, bands + 1).astype(int))
        vals = [sp[edges[j]:edges[j + 1]].mean() if j + 1 < len(edges) else 0 for j in range(bands)]
        eq[i] = vals
    eq = np.log1p(eq)
    eq = eq / (np.percentile(eq, 98) + 1e-9)
    eq = np.clip(eq, 0, 1)

    # beat-synced cut points (relative to segment)
    rel_beats = [b - start for b in beats if start <= b < start + dur]
    if len(rel_beats) < 4:
        rel_beats = list(np.arange(0, dur, 0.5))
    bpc = max(4, st["beats_per_cut"]) if clips else (st["beats_per_cut"] if len(images or []) > 2 else max(8, st["beats_per_cut"] * 2))  # few scenes -> longer sequences
    cuts = [0.0] + rel_beats[bpc::bpc]
    cuts = [c for c in cuts if c < dur - 0.4]

    # backgrounds
    bgs = []
    for i, p in enumerate(images or []):
        try:
            img = Image.open(p)
            img = _cover(img, int(W * 1.18), int(H * 1.18))
            if st["tint"]:
                img = Image.blend(img, Image.new("RGB", img.size, st["tint"]), 0.28)
            if style == "nostalgic":
                img = ImageOps.colorize(ImageOps.grayscale(img), (30, 20, 10), (255, 225, 180)).convert("RGB")
            bgs.append(img)
        except Exception:
            continue
    readers = ClipReel(clips) if clips else None
    if not bgs and not readers:
        bgs = [_cover(_gradient_card(accent, i), int(W * 1.18), int(H * 1.18)) for i in range(3)]

    # static overlays
    scrim = Image.new("RGBA", (W, H))
    sa = np.zeros((H, W, 4), dtype=np.uint8)
    yy = np.linspace(0, 1, H)
    alpha = (np.clip((yy - 0.45) / 0.55, 0, 1) ** 1.4 * 210 + np.clip((0.18 - yy) / 0.18, 0, 1) * 120).astype(np.uint8)
    sa[..., 3] = alpha[:, None]
    scrim = Image.fromarray(sa, "RGBA")
    flash = Image.new("RGB", (W, H), (255, 255, 255))
    flash_mask = Image.new("L", (W, H), 70)
    brand = _text_layer("YouHype  ·  hypeJACK", 18, (255, 255, 255), pill=(0, 0, 0, 110), width=40)
    credit = _text_layer(f"{artist} — {title}", 22, (255, 255, 255), width=34)
    plat = _text_layer(platform.upper(), 14, accent, pill=(0, 0, 0, 120), width=30)
    hook_l = _text_layer(hook.upper() if style in ("urban", "trending", "dance challenge", "festival") else hook, 40, (255, 255, 255), pill=accent + (225,), width=16)
    cta_l = _text_layer(cta, 30, (15, 15, 20), pill=(255, 255, 255, 240), width=22)
    cap_ls = [_text_layer(c, 28, (255, 255, 255), pill=(0, 0, 0, 150), width=24) for c in captions if c.strip()]
    cap_every = max(2.2, (dur - 6) / max(1, len(cap_ls))) if cap_ls else 999

    cmd = [FFMPEG, "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
           "-ss", f"{start:.2f}", "-t", f"{dur:.2f}", "-i", audio_path,
           "-af", f"afade=t=in:st=0:d=0.25,afade=t=out:st={max(0, dur - 1.2):.2f}:d=1.2",
           "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", out_path]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    thumb_saved = False
    try:
        for f in range(n_frames):
            t = f / FPS
            ci = max(i for i, c in enumerate(cuts) if c <= t)
            c0 = cuts[ci]
            c1 = cuts[ci + 1] if ci + 1 < len(cuts) else dur
            p = (t - c0) / max(0.1, c1 - c0)
            if readers:  # real footage: one stock clip per beat-synced sequence, slow push-in
                frame = readers.frame(ci)
                z = 1.0 + 0.06 * p
                cw, ch = int(W / z), int(H / z)
                frame = frame.crop(((W - cw) // 2, (H - ch) // 2, (W + cw) // 2, (H + ch) // 2)).resize((W, H), Image.BILINEAR)
                if st["tint"]:
                    frame = Image.blend(frame, Image.new("RGB", frame.size, st["tint"]), 0.22)
            else:
                bg = bgs[ci % len(bgs)]
                bw, bh = bg.size
                z = 1.0 + 0.12 * (p if ci % 2 == 0 else 1 - p)
                cw, ch = int(bw / z), int(bh / z)
                ox = int((bw - cw) * (0.5 + 0.35 * (p - 0.5) * (1 if ci % 3 else -1)))
                oy = int((bh - ch) * 0.5)
                frame = bg.crop((ox, oy, ox + cw, oy + ch)).resize((W, H), Image.BILINEAR)
            if st["flash"] and any(0 <= t - b < 0.07 for b in rel_beats):
                frame.paste(flash, (0, 0), flash_mask)
            if t - c0 < 0.12 and ci > 0:  # quick cut punch-in
                frame = frame.filter(ImageFilter.GaussianBlur(2))
            frame.paste(scrim, (0, 0), scrim)
            d = ImageDraw.Draw(frame)
            # progress bar + brand
            d.rectangle([0, 0, int(W * t / dur), 5], fill=accent)
            frame.paste(brand, (16, 22), brand)
            frame.paste(plat, (W - plat.width - 16, 22), plat)
            # hook (0–3.2s) slide + pop
            if t < 3.2:
                k = min(1.0, t / 0.35)
                hl = hook_l if k >= 1 else hook_l.resize((max(1, int(hook_l.width * (0.7 + 0.3 * k))), max(1, int(hook_l.height * (0.7 + 0.3 * k)))))
                frame.paste(hl, ((W - hl.width) // 2, int(H * 0.30 - 40 * (1 - k))), hl)
            # captions
            elif cap_ls and t < dur - 3.5:
                idx = int((t - 3.2) // cap_every)
                if idx < len(cap_ls):
                    cl = cap_ls[idx]
                    k = min(1.0, ((t - 3.2) - idx * cap_every) / 0.25)
                    frame.paste(cl, ((W - cl.width) // 2, int(H * 0.62 + 30 * (1 - k))), cl)
            # CTA
            if t >= dur - 3.5:
                k = min(1.0, (t - (dur - 3.5)) / 0.3)
                frame.paste(cta_l, ((W - cta_l.width) // 2, int(H * 0.40 + 60 * (1 - k))), cta_l)
            # equalizer
            bw_ = (W - 80) // bands
            for j in range(bands):
                hgt = int(8 + eq[f, j] * 70)
                x0 = 40 + j * bw_
                d.rounded_rectangle([x0, H - 130 - hgt, x0 + bw_ - 6, H - 130], radius=3, fill=accent)
            frame.paste(credit, ((W - credit.width) // 2, H - 110), credit)
            if not thumb_saved and t >= 1.0:
                frame.save(thumb_path, "JPEG", quality=82)
                thumb_saved = True
            proc.stdin.write(frame.tobytes())
            if progress and f % 24 == 0:
                progress(int(100 * f / n_frames))
        proc.stdin.close()
        err = proc.stderr.read().decode()[-500:]
        if proc.wait(timeout=300) != 0:
            raise RuntimeError(f"FFmpeg failed: {err}")
    except Exception:
        proc.kill()
        raise
    finally:
        if readers:
            readers.close()
    if not thumb_saved:
        frame.save(thumb_path, "JPEG", quality=82)


def cut_audio(audio_path: str, start: float, dur: float, out_path: str) -> None:
    subprocess.run([FFMPEG, "-y", "-v", "error", "-ss", f"{start:.2f}", "-t", f"{dur:.2f}", "-i", audio_path,
                    "-af", f"afade=t=out:st={max(0, dur - 1):.2f}:d=1", "-c:a", "libmp3lame", "-b:a", "192k", out_path],
                   check=True, timeout=120)
