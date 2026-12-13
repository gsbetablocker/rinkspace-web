#!/usr/bin/env python3
"""Render a stylised programme cover (960x480 WebP) for catalog cards, player loading placeholders, and social previews.

Usage:
    python scripts/render_cover.py dist/programs/<id>/<version>/manifest.json

Unlike ``render_poster.py`` (the raw faithful COM path plot archived alongside the manifest),
the cover is a smoothed *illustration* of the same performance:

* the COM ice path is smoothed over ~0.4 s so frame-level wobble disappears;
* every spin (manifest elements whose code contains ``Sp``) is collapsed to one ring
  marker at its centre instead of dozens of overlapping loops;
* jumps get an amber marker at the COM height peak(s) inside the element window;
* the step sequence (``Sq``) is tinted mint; colours match the player timeline;
* the line is a time gradient (light -> deep teal, thin -> thicker) with a soft shadow.

Output: ``cover.webp`` next to the manifest. Not used for any measurement.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from render_poster import H, W, render_rink_base  # noqa: E402

SS = 3
# Element hues: the "-ink" variants used on light backgrounds in replay.css.
JUMP = (232, 149, 12)
SPIN = (143, 108, 245)
SEQ = (31, 180, 124)
PATH_START = (84, 160, 188)
PATH_END = (12, 74, 104)
WHITE = (255, 255, 255)


def element_kind(label: str) -> str:
    if "Sp" in label:
        return "spin"
    if "Sq" in label:
        return "seq"
    return "jump"


def gaussian_smooth(values: np.ndarray, sigma: float) -> np.ndarray:
    radius = int(np.ceil(sigma * 3))
    k = np.arange(-radius, radius + 1, dtype=float)
    kernel = np.exp(-0.5 * (k / sigma) ** 2)
    kernel /= kernel.sum()
    padded = np.pad(values, ((radius, radius), (0, 0)), mode="edge")
    return np.stack([np.convolve(padded[:, c], kernel, mode="valid") for c in range(values.shape[1])], axis=1)


def jump_peaks(z: np.ndarray, start: int, end: int, count: int, min_gap: int) -> list[int]:
    """Frames of the `count` highest COM-height local maxima in [start, end), at least min_gap apart."""
    seg = z[start:end]
    if len(seg) < 3:
        return [start]
    local = [i for i in range(1, len(seg) - 1) if seg[i] >= seg[i - 1] and seg[i] >= seg[i + 1]]
    local.sort(key=lambda i: seg[i], reverse=True)
    picked: list[int] = []
    for i in local:
        if all(abs(i - p) >= min_gap for p in picked):
            picked.append(i)
        if len(picked) == count:
            break
    return sorted(start + i for i in (picked or [int(np.argmax(seg))]))


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(len(a)))


def draw_cover(com: np.ndarray, manifest: dict, out: Path) -> None:
    fps = float(manifest["clock"]["fps"])
    n = len(com)
    xy = com[:, :2].astype(float).copy()
    z = com[:, 2].astype(float)
    elements = [
        {**e, "end": min(n, int(e.get("end_frame") or e["frame"] + 2 * fps)), "kind": element_kind(e["label"])}
        for e in manifest.get("elements", [])
    ]

    # 1. Spins -> a single point (their centre), so the path enters and leaves cleanly.
    spin_centres = []
    for e in elements:
        if e["kind"] == "spin":
            a, b = e["frame"], e["end"]
            centre = np.median(xy[a:b], axis=0)
            xy[a:b] = centre
            spin_centres.append(centre)

    # 2. Smooth the illustrated path (~0.4 s Gaussian).
    smooth = gaussian_smooth(xy, sigma=0.4 * fps)

    # 3. Jump markers at COM height peaks (one per jump in a combination such as 3F+3T).
    z_s = gaussian_smooth(z[:, None], sigma=0.06 * fps)[:, 0]
    jump_points = []
    for e in elements:
        if e["kind"] == "jump":
            for f in jump_peaks(z_s, e["frame"], e["end"], e["label"].count("+") + 1, int(0.5 * fps)):
                jump_points.append(smooth[f])

    seq_ranges = [(e["frame"], e["end"]) for e in elements if e["kind"] == "seq"]

    img, project = render_rink_base(manifest, ss=SS)
    step = 2  # draw every 2nd frame; the path is smooth enough
    idx = list(range(0, n, step)) + ([n - 1] if (n - 1) % step else [])
    pts = [project(*smooth[i]) for i in idx]

    # Soft, tight contact shadow under the whole line (lifts it off the ice without blurring it).
    shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.line(pts, fill=(6, 28, 48, 60), width=5 * SS, joint="curve")
    shadow = shadow.filter(ImageFilter.GaussianBlur(1.6 * SS))
    img.paste(shadow, (int(0.6 * SS), int(1.4 * SS)), shadow)

    d = ImageDraw.Draw(img, "RGBA")

    def in_seq(frame: int) -> bool:
        return any(a <= frame < b for a, b in seq_ranges)

    def colour_at(t: float, frame: int):
        base = lerp(PATH_START, PATH_END, t ** 0.85)
        if in_seq(frame):
            base = lerp(base, SEQ, 0.8)
        return base + (255,)

    def width_at(t: float) -> float:
        return (2.4 + 1.4 * t) * SS

    # Draw as short polylines (curve joints) in ~120 colour/width buckets, overlapping by
    # one vertex, so the gradient stays smooth without per-vertex dots roughening the edge.
    buckets = 120
    per = max(2, len(pts) // buckets)
    for s0 in range(0, len(pts) - 1, per):
        s1 = min(len(pts) - 1, s0 + per)
        mid = (s0 + s1) // 2
        t = mid / max(1, len(pts) - 1)
        d.line(pts[s0 : s1 + 1], fill=colour_at(t, idx[mid]), width=max(1, int(round(width_at(t)))), joint="curve")

    def disc(centre, r, fill, ring=None, ring_w=0):
        x, y = centre
        if ring:
            R = r + ring_w
            d.ellipse([x - R, y - R, x + R, y + R], fill=ring)
        d.ellipse([x - r, y - r, x + r, y + r], fill=fill)

    # Spin rings (halo + white disc + coloured ring + centre dot).
    halo = Image.new("RGBA", img.size, (0, 0, 0, 0))
    hd = ImageDraw.Draw(halo)
    for c in spin_centres:
        x, y = project(*c)
        R = 17 * SS
        hd.ellipse([x - R, y - R, x + R, y + R], fill=SPIN + (70,))
    halo = halo.filter(ImageFilter.GaussianBlur(5 * SS))
    img.paste(halo, (0, 0), halo)
    d = ImageDraw.Draw(img, "RGBA")
    for c in spin_centres:
        p = project(*c)
        disc(p, 9.5 * SS, WHITE + (245,), ring=SPIN + (255,), ring_w=3 * SS)
        disc(p, 3.6 * SS, SPIN + (255,))

    for c in jump_points:
        disc(project(*c), 5.6 * SS, JUMP + (255,), ring=WHITE + (250,), ring_w=2.2 * SS)

    # Start (hollow) and finish (filled) markers.
    disc(pts[0], 5.2 * SS, WHITE + (255,), ring=PATH_START + (255,), ring_w=2.4 * SS)
    disc(pts[-1], 5.6 * SS, PATH_END + (255,), ring=WHITE + (255,), ring_w=2.4 * SS)

    img = img.resize((W, H), Image.LANCZOS)
    img.save(out, quality=88, method=6)


def cover_from_manifest(manifest_path: Path) -> Path:
    manifest_path = Path(manifest_path).resolve()
    manifest = json.loads(manifest_path.read_text(encoding="utf8"))
    info = manifest["analysis"]
    data = np.fromfile(manifest_path.parent / info["path"], dtype="<f4").reshape(info["shape"])
    com = data[:, info["points"].index("model_com"), :3]
    out = manifest_path.parent / "cover.webp"
    draw_cover(com, manifest, out)
    return out


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    for arg in sys.argv[1:]:
        print(cover_from_manifest(Path(arg)))
