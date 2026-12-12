#!/usr/bin/env python3
"""Render a programme poster (960x480 WebP) on the generic night-arena rink template.

Usage:
    python scripts/render_poster.py dist/programs/<id>/<version>/manifest.json

The COM path comes from the manifest's analysis payload (the ``model_com`` point; its x/y are the
vertical projection onto the ice). Rink geometry mirrors ``web/rink-template.js`` (60 x 30 m, R 8.5 m
unless ``rink_template`` overrides it), so the poster matches the 3D player before WebGL loads.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 960, 480
SS = 2  # supersampling factor for smooth edges
PX_PER_M = 14.0
BG = (7, 15, 25)
ICE = (232, 239, 245)
BOARD = (16, 42, 67)
LED = (95, 212, 255)
BRAND_BLUE = (54, 124, 157)
BRAND_NAVY = (36, 50, 71)
PATH = (26, 111, 134)


def resolve_rink(manifest: dict | None) -> tuple[float, float, float]:
    t = (manifest or {}).get("rink_template") or {}

    def num(v, lo, hi, d):
        return float(v) if isinstance(v, (int, float)) and lo <= v <= hi else d

    length = num(t.get("length_m"), 50, 62, 60.0)
    width = num(t.get("width_m"), 24, 32, 30.0)
    radius = num(t.get("corner_radius_m"), 4, min(width / 2, 10), min(8.5, width / 2))
    return length, width, radius


def rink_outline(length: float, width: float, r: float, segs: int = 32, inset: float = 0.0):
    hx, hy = length / 2 - inset, width / 2 - inset
    rr = max(0.01, r - inset)
    cx, cy = hx - rr, hy - rr
    pts = []
    for ox, oy, a0 in ((cx, cy, 0.0), (-cx, cy, math.pi / 2), (-cx, -cy, math.pi), (cx, -cy, 1.5 * math.pi)):
        for i in range(segs + 1):
            a = a0 + i / segs * (math.pi / 2)
            pts.append((ox + rr * math.cos(a), oy + rr * math.sin(a)))
    return pts


def _font_named(names, size: int):
    for name in names:
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    try:
        return ImageFont.load_default(size=size)
    except TypeError:  # Pillow < 10.1
        return ImageFont.load_default()


def render_rink_base(manifest: dict | None = None, ss: int = SS):
    """Draw the night-arena sheet + centre watermark. Returns (RGB image, project(x, y) -> px)."""
    length, width, radius = resolve_rink(manifest)
    s = PX_PER_M * ss
    cx0, cy0 = W * ss / 2, H * ss / 2

    def project(x, y):
        return (cx0 + x * s, cy0 - y * s)

    img = Image.new("RGB", (W * ss, H * ss), BG)

    # Soft arena glow behind the sheet.
    glow = Image.new("L", img.size, 0)
    gd = ImageDraw.Draw(glow)
    gd.ellipse([cx0 - 520 * ss, cy0 - 300 * ss, cx0 + 520 * ss, cy0 + 300 * ss], fill=70)
    glow = glow.filter(ImageFilter.GaussianBlur(90 * ss))
    img = Image.composite(Image.new("RGB", img.size, (30, 56, 84)), img, glow)

    d = ImageDraw.Draw(img, "RGBA")
    outer = [project(x, y) for x, y in rink_outline(length, width, radius, inset=-0.35)]
    d.polygon(outer, fill=BOARD)
    inner = [project(x, y) for x, y in rink_outline(length, width, radius)]
    d.polygon(inner, fill=ICE)
    d.line(inner + [inner[0]], fill=LED + (200,), width=max(1, ss))

    # Faint lit pool toward centre ice (vignette inside the sheet).
    shade = Image.new("L", img.size, 0)
    sd = ImageDraw.Draw(shade)
    sd.polygon(inner, fill=36)
    sd.ellipse([cx0 - 330 * ss, cy0 - 170 * ss, cx0 + 330 * ss, cy0 + 170 * ss], fill=0)
    shade = shade.filter(ImageFilter.GaussianBlur(60 * ss))
    img = Image.composite(Image.new("RGB", img.size, (150, 170, 190)), img, shade)

    # Centre-ice watermark (borderless): "Rink" light + "Space" semibold, cyan tracking-dot tittle.
    wm = Image.new("RGBA", img.size, (0, 0, 0, 0))
    wd = ImageDraw.Draw(wm)
    target_w = 15.0 * s
    size = 40 * ss
    f_light = _font_named(["segoeuil.ttf", "seguisl.ttf", "arial.ttf", "DejaVuSans.ttf"], size)
    f_bold = _font_named(["seguisb.ttf", "segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf"], size)
    rink_t, space_t = "R\u0131nk", "Space"
    total = wd.textlength(rink_t, font=f_light) + wd.textlength(space_t, font=f_bold)
    size = max(8, int(size * target_w / max(total, 1)))
    f_light = _font_named(["segoeuil.ttf", "seguisl.ttf", "arial.ttf", "DejaVuSans.ttf"], size)
    f_bold = _font_named(["seguisb.ttf", "segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf"], size)
    rink_w = wd.textlength(rink_t, font=f_light)
    space_w = wd.textlength(space_t, font=f_bold)
    x0 = cx0 - (rink_w + space_w) / 2
    cap_top = wd.textbbox((0, 0), "S", font=f_bold, anchor="ls")[1]
    base_y = cy0 - cap_top / 2
    wd.text((x0, base_y), rink_t, font=f_light, fill=(122, 162, 187, 120), anchor="ls")
    wd.text((x0 + rink_w, base_y), space_t, font=f_bold, fill=(61, 118, 150, 120), anchor="ls")
    r_w = wd.textlength("R", font=f_light)
    i_w = wd.textlength("\u0131", font=f_light)
    x_top = wd.textbbox((0, 0), "\u0131", font=f_light, anchor="ls")[1]
    dot_r = size * 0.066
    dcx, dcy = x0 + r_w + i_w / 2, base_y + x_top - size * 0.12 - dot_r
    wd.ellipse([dcx - dot_r, dcy - dot_r, dcx + dot_r, dcy + dot_r], fill=(63, 184, 216, 150))
    wm = wm.filter(ImageFilter.GaussianBlur(1.2 * ss))
    img.paste(wm, (0, 0), wm)
    return img, project


def draw_poster(com_xy, path, manifest: dict | None = None) -> None:
    """com_xy: (N, >=2) rink-metric x/y of the COM ice projection."""
    img, project = render_rink_base(manifest)
    d = ImageDraw.Draw(img, "RGBA")

    # COM path.
    pts = [project(float(p[0]), float(p[1])) for p in np.asarray(com_xy)[:, :2] if np.all(np.isfinite(p[:2]))]
    if len(pts) > 1:
        d.line(pts, fill=PATH + (235,), width=3 * SS, joint="curve")

    img = img.resize((W, H), Image.LANCZOS)
    img.save(path, quality=84, method=6)


def poster_from_manifest(manifest_path: Path) -> Path:
    manifest_path = Path(manifest_path).resolve()
    manifest = json.loads(manifest_path.read_text(encoding="utf8"))
    info = manifest["analysis"]
    data = np.fromfile(manifest_path.parent / info["path"], dtype="<f4").reshape(info["shape"])
    com_index = info["points"].index("model_com")
    out = manifest_path.parent / manifest.get("poster", "poster.webp")
    draw_poster(data[:, com_index, :2], out, manifest)
    return out


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    for arg in sys.argv[1:]:
        print(poster_from_manifest(Path(arg)))
