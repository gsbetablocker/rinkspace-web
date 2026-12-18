#!/usr/bin/env python3
"""Render a Light-Glacial 2D rink programme cover (960x480 WebP) for catalog cards,
player loading placeholders, editorial previews, and social share cards.

Usage:
    python scripts/render_cover.py dist/programs/<id>/<version>/manifest.json

Matches the Light-Glacial 2D rink visualization in ``dist/assets/kinematics.js``:
* crisp glacial-white rounded rink on ``#f8fbff`` with subtle IIHF center/blue markings;
* spin-collapsed CoM trajectory colored by the 5-stop perceptual speed colormap with a
  white separation halo underneath crossing loops;
* purple spin center rings with collision-avoided ISU code pills (``FCSp``, ``LSp``, ``CCoSp``);
* amber technical jump span arrows (takeoff dot -> landing arrow) with code pills (``3F+3T``, ``2A``, ``3Lz``).

Output: ``cover.webp`` (960x480) plus ``share.png`` (1200x630 Open Graph / X card) next to the
manifest. Pass ``--share-only`` to regenerate just ``share.png``. Not used for any measurement.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from render_poster import H, W, resolve_rink, rink_outline  # noqa: E402

SS = 3
BG_OUTER = (248, 251, 255)
ICE_TOP = (244, 249, 254)
ICE_MID = (251, 253, 255)
ICE_BOT = (242, 248, 253)
RINK_BORDER = (150, 177, 201, 255)
RED_LINE = (220, 68, 68, 56)
BLUE_LINE = (37, 114, 198, 51)

# High-contrast 5-stop perceptual speed colormap (mirrors SPEED_STOPS in kinematics.js).
SPEED_STOPS = (
    (0.0, (148, 168, 190)),   # slate-ice
    (9.0, (31, 154, 196)),    # cerulean teal
    (15.5, (28, 95, 212)),    # royal cobalt
    (20.5, (234, 88, 12)),    # vivid flame-orange
    (26.0, (185, 28, 28)),    # deep crimson
)

SPIN_PURPLE = (143, 108, 245)
SPIN_HALO = (143, 108, 245, 42)
SPIN_PILL = {"fg": (91, 53, 197, 255), "bg": (248, 245, 255, 245), "border": (203, 186, 249, 255)}

JUMP_AMBER = (232, 149, 12)
JUMP_PILL = {"fg": (146, 84, 6, 255), "bg": (255, 251, 235, 245), "border": (244, 201, 122, 255)}

WHITE = (255, 255, 255)


def glacial_speed_color(kmh: float) -> tuple[int, int, int, int]:
    v = max(0.0, min(27.0, float(kmh or 0.0)))
    c0 = SPEED_STOPS[0]
    c1 = SPEED_STOPS[-1]
    for i in range(len(SPEED_STOPS) - 1):
        if SPEED_STOPS[i][0] <= v <= SPEED_STOPS[i + 1][0]:
            c0 = SPEED_STOPS[i]
            c1 = SPEED_STOPS[i + 1]
            break
    span = max(1e-6, c1[0] - c0[0])
    u = max(0.0, min(1.0, (v - c0[0]) / span))
    r = int(round(c0[1][0] + (c1[1][0] - c0[1][0]) * u))
    g = int(round(c0[1][1] + (c1[1][1] - c0[1][1]) * u))
    b = int(round(c0[1][2] + (c1[1][2] - c0[1][2]) * u))
    return (r, g, b, 255)


def _font_bold(size: int):
    for name in ("seguisb.ttf", "segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf", "DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def _gaussian_smooth_1d(arr: np.ndarray, sigma: float) -> np.ndarray:
    radius = max(1, int(math.ceil(sigma * 3)))
    k = np.arange(-radius, radius + 1, dtype=float)
    kernel = np.exp(-0.5 * (k / sigma) ** 2)
    kernel /= kernel.sum()
    padded = np.pad(arr, (radius, radius), mode="edge")
    return np.convolve(padded, kernel, mode="valid")


def _build_ice_gradient(width_px: int, height_px: int, y_top: float, y_bot: float) -> Image.Image:
    ys = np.arange(height_px, dtype=np.float32)
    span = max(1.0, y_bot - y_top)
    u = np.clip((ys - y_top) / span, 0.0, 1.0)
    top = np.array(ICE_TOP, dtype=np.float32)
    mid = np.array(ICE_MID, dtype=np.float32)
    bot = np.array(ICE_BOT, dtype=np.float32)
    col = np.where(
        u[:, None] <= 0.5,
        top + (mid - top) * (u[:, None] * 2.0),
        mid + (bot - mid) * ((u[:, None] - 0.5) * 2.0),
    )
    row_rgb = np.clip(np.rint(col), 0, 255).astype(np.uint8)
    arr = np.broadcast_to(row_rgb[:, None, :], (height_px, width_px, 3)).copy()
    return Image.fromarray(arr, mode="RGB")


def _draw_round_segment(d: ImageDraw.ImageDraw, x0: float, y0: float, x1: float, y1: float, color, width: float):
    w = max(1, int(round(width)))
    d.line([(x0, y0), (x1, y1)], fill=color, width=w)
    r = width * 0.5
    if r >= 1.2:
        d.ellipse([x0 - r, y0 - r, x0 + r, y0 + r], fill=color)
        d.ellipse([x1 - r, y1 - r, x1 + r, y1 + r], fill=color)


def _draw_arrow_segment(d: ImageDraw.ImageDraw, x0: float, y0: float, x1: float, y1: float, color_rgb, width: float):
    dx = x1 - x0
    dy = y1 - y0
    length = math.hypot(dx, dy)
    if length < 3.0 * SS:
        return
    color = color_rgb + (255,)
    # White separation halo underneath the jump arrow.
    _draw_round_segment(d, x0, y0, x1, y1, (255, 255, 255, 240), width + 3.4 * SS)
    _draw_round_segment(d, x0, y0, x1, y1, color, width)

    # Takeoff dot (white center + colored ring).
    r_outer = 5.2 * SS
    r_inner = 3.2 * SS
    d.ellipse([x0 - r_outer, y0 - r_outer, x0 + r_outer, y0 + r_outer], fill=color)
    d.ellipse([x0 - r_inner, y0 - r_inner, x0 + r_inner, y0 + r_inner], fill=WHITE + (255,))

    # Arrowhead at landing.
    ang = math.atan2(dy, dx)
    ah = min(10.5 * SS, max(7.2 * SS, length * 0.28))
    p1 = (x1, y1)
    p2 = (x1 - ah * math.cos(ang - 0.45), y1 - ah * math.sin(ang - 0.45))
    p3 = (x1 - ah * math.cos(ang + 0.45), y1 - ah * math.sin(ang + 0.45))
    d.polygon([p1, p2, p3], fill=color)


def _draw_pill_tag(
    d: ImageDraw.ImageDraw,
    text: str,
    cx: float,
    cy: float,
    font,
    style: dict,
) -> tuple[float, float, float, float]:
    bbox = d.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    pad_x = 7.0 * SS
    ph = 23.0 * SS
    pw = tw + 2.0 * pad_x
    rx = cx - pw / 2.0
    ry = cy - ph / 2.0
    d.rounded_rectangle(
        [rx, ry, rx + pw, ry + ph],
        radius=6.8 * SS,
        fill=style["bg"],
        outline=style["border"],
        width=max(1, int(round(1.35 * SS))),
    )
    tx = cx - tw / 2.0 - bbox[0]
    ty = cy - th / 2.0 - bbox[1]
    d.text((tx, ty), text, font=font, fill=style["fg"])
    return (rx, ry, pw, ph)


def _extract_cover_data(com: np.ndarray, manifest: dict, report: dict | None):
    if report and report.get("timeline") and report["timeline"].get("count"):
        tl = report["timeline"]
        n = int(tl["count"])
        t_prog = np.asarray(tl["t_prog_s"], dtype=float)
        disp_x = np.asarray(tl["com_x_m"], dtype=float).copy()
        disp_y = np.asarray(tl["com_y_m"], dtype=float).copy()
        speed_kmh = np.asarray(tl["speed_kmh"], dtype=float)
        phase = np.asarray(tl.get("phase") or [0] * n, dtype=int)

        spins = []
        for sp in report.get("spins") or []:
            ta, tb = sp["t_prog_range"]
            cx, cy = sp.get("center_xy_m") or [0.0, 0.0]
            mask = (t_prog >= ta) & (t_prog <= tb)
            disp_x[mask] = cx
            disp_y[mask] = cy
            spins.append({"code": sp.get("code") or sp.get("name") or "Sp", "center_xy_m": (float(cx), float(cy))})

        jumps_by_id = {j["id"]: j for j in (report.get("jumps") or []) if "id" in j}
        jump_elements = []
        for je in report.get("jump_elements") or []:
            parts = [jumps_by_id[pid] for pid in (je.get("part_ids") or []) if pid in jumps_by_id]
            if not parts:
                parts = [je]
            spans = []
            for p in parts:
                to_xy = p.get("takeoff_xy_m")
                la_xy = p.get("landing_xy_m")
                if to_xy and la_xy:
                    spans.append(((float(to_xy[0]), float(to_xy[1])), (float(la_xy[0]), float(la_xy[1]))))
            anchor = spans[0][0] if spans else (
                (float(je["takeoff_xy_m"][0]), float(je["takeoff_xy_m"][1])) if je.get("takeoff_xy_m") else None
            )
            jump_elements.append({"code": je.get("code") or "", "spans": spans, "anchor": anchor})

        rg = (report.get("spatial_and_3d_expression") or {}).get("rink_geometry_m") or {}
        if rg.get("length") and rg.get("width"):
            rink_dims = (float(rg["length"]), float(rg["width"]), float(rg.get("corner_radius") or 8.5))
        else:
            rink_dims = resolve_rink(manifest)
        return disp_x, disp_y, speed_kmh, phase, spins, jump_elements, rink_dims

    # Fallback when no report JSON is present: derive speed & elements from analysis.bin + manifest.
    fps = float(manifest["clock"]["fps"])
    n = len(com)
    xs = _gaussian_smooth_1d(com[:, 0].astype(float), 0.12 * fps)
    ys = _gaussian_smooth_1d(com[:, 1].astype(float), 0.12 * fps)
    vx = np.gradient(xs, 1.0 / fps)
    vy = np.gradient(ys, 1.0 / fps)
    speed_kmh = _gaussian_smooth_1d(np.hypot(vx, vy) * 3.6, 0.14 * fps)
    phase = np.zeros(n, dtype=int)
    spins = []
    jump_elements = []
    for e in manifest.get("elements") or []:
        label = str(e.get("label") or "")
        a = max(0, int(e["frame"]))
        b = min(n, int(e.get("end_frame") or a + int(2 * fps)))
        if "Sp" in label and b > a:
            cx, cy = float(np.median(xs[a:b])), float(np.median(ys[a:b]))
            xs[a:b], ys[a:b] = cx, cy
            phase[a:b] = 1
            spins.append({"code": label, "center_xy_m": (cx, cy)})
        elif "Sq" not in label and b > a:
            p0 = (float(xs[a]), float(ys[a]))
            p1 = (float(xs[min(n - 1, b - 1)]), float(ys[min(n - 1, b - 1)]))
            jump_elements.append({"code": label, "spans": [(p0, p1)], "anchor": p0})
    step = max(1, int(round(fps / 10.0)))
    idx = np.arange(0, n, step)
    return xs[idx], ys[idx], speed_kmh[idx], phase[idx], spins, jump_elements, resolve_rink(manifest)


def draw_cover(
    com: np.ndarray,
    manifest: dict,
    out: Path,
    report: dict | None = None,
    canvas_size: tuple[int, int] = (W, H),
    out_size: tuple[int, int] | None = None,
) -> None:
    """Draw the cover on a ``canvas_size`` layout grid (stroke widths are tuned for 960 px wide)
    and save it at ``out_size`` (defaults to ``canvas_size``). Format follows ``out``'s suffix."""
    disp_x, disp_y, speed_kmh, phase, spins, jump_elements, (L, B, cr) = _extract_cover_data(com, manifest, report)

    W_hi, H_hi = canvas_size[0] * SS, canvas_size[1] * SS
    pad_x = 28.0 * SS
    pad_y = 20.0 * SS
    sc = min((W_hi - 2.0 * pad_x) / L, (H_hi - 2.0 * pad_y) / B)
    ox = W_hi / 2.0
    oy = H_hi / 2.0
    rx = (L / 2.0) * sc
    ry = (B / 2.0) * sc

    def X(xm: float) -> float:
        return ox + xm * sc

    def Y(ym: float) -> float:
        return oy - ym * sc

    rink_pts = [(X(x), Y(y)) for x, y in rink_outline(L, B, cr, segs=40)]

    # Build clipped interior rink layer.
    rink_mask = Image.new("L", (W_hi, H_hi), 0)
    ImageDraw.Draw(rink_mask).polygon(rink_pts, fill=255)

    interior = _build_ice_gradient(W_hi, H_hi, oy - ry, oy + ry)
    d = ImageDraw.Draw(interior, "RGBA")

    # Subtle IIHF markings (center red line, blue lines, center circle).
    line_w = max(1, int(round(1.35 * SS)))
    d.line([(X(0), Y(-B / 2)), (X(0), Y(B / 2))], fill=RED_LINE, width=line_w)
    d.line([(X(-7.5), Y(-B / 2)), (X(-7.5), Y(B / 2))], fill=BLUE_LINE, width=line_w)
    d.line([(X(7.5), Y(-B / 2)), (X(7.5), Y(B / 2))], fill=BLUE_LINE, width=line_w)
    r_cc = 4.5 * sc
    d.ellipse([X(0) - r_cc, Y(0) - r_cc, X(0) + r_cc, Y(0) + r_cc], outline=BLUE_LINE, width=line_w)

    # Pass 1: White separation halo under active trajectory segments.
    halo_w = 6.2 * SS
    white_halo = (255, 255, 255, 218)
    n = len(disp_x)
    run: list[tuple[float, float]] = []
    for i in range(n):
        if phase[i] == 1:
            if len(run) > 1:
                d.line(run, fill=white_halo, width=int(round(halo_w)), joint="curve")
            run = []
            continue
        run.append((X(float(disp_x[i])), Y(float(disp_y[i]))))
    if len(run) > 1:
        d.line(run, fill=white_halo, width=int(round(halo_w)), joint="curve")

    # Pass 2: Speed-colored trajectory segments with round caps/joins.
    seg_w = 3.65 * SS
    for i in range(1, n):
        if phase[i] == 1 and phase[i - 1] == 1:
            continue
        x0, y0 = X(float(disp_x[i - 1])), Y(float(disp_y[i - 1]))
        x1, y1 = X(float(disp_x[i])), Y(float(disp_y[i]))
        if abs(x1 - x0) < 0.05 and abs(y1 - y0) < 0.05:
            continue
        _draw_round_segment(d, x0, y0, x1, y1, glacial_speed_color(speed_kmh[i]), seg_w)

    # Collision-avoided pill tag placement (mirrors kinematics.js).
    font_tag = _font_bold(int(round(13.8 * SS)))
    placed_boxes: list[tuple[float, float, float, float]] = []

    def place_label(text: str, px: float, py: float, style: dict) -> None:
        if not text:
            return
        offsets = (
            (0.0, -21.5 * SS),
            (0.0, 22.5 * SS),
            (35.0 * SS, -13.5 * SS),
            (-35.0 * SS, -13.5 * SS),
            (37.0 * SS, 16.0 * SS),
            (-37.0 * SS, 16.0 * SS),
        )
        bbox = d.textbbox((0, 0), text, font=font_tag)
        w = (bbox[2] - bbox[0]) + 14.0 * SS
        h = 23.0 * SS
        margin_x = max(w / 2.0 + 10.0 * SS, 34.0 * SS)
        margin_y = 19.0 * SS
        for dx, dy in offsets:
            lx = max(ox - rx + margin_x, min(ox + rx - margin_x, px + dx))
            ly = max(oy - ry + margin_y, min(oy + ry - margin_y, py + dy))
            bx, by = lx - w / 2.0, ly - h / 2.0
            clash = any(
                bx < ox0 + ow + 4.0 * SS
                and ox0 < bx + w + 4.0 * SS
                and by < oy0 + oh + 3.0 * SS
                and oy0 < by + h + 3.0 * SS
                for (ox0, oy0, ow, oh) in placed_boxes
            )
            if not clash:
                placed_boxes.append(_draw_pill_tag(d, text, lx, ly, font_tag, style))
                return
        lx = max(ox - rx + margin_x, min(ox + rx - margin_x, px))
        ly = max(oy - ry + margin_y, py - 21.5 * SS)
        placed_boxes.append(_draw_pill_tag(d, text, lx, ly, font_tag, style))

    # Draw collapsed spin center rings first and reserve their circles so pills don't cover them.
    spin_px = []
    for sp in spins:
        cx, cy = sp["center_xy_m"]
        px, py = X(cx), Y(cy)
        r_halo = 15.5 * SS
        r_ring = 9.6 * SS
        r_white = 6.6 * SS
        r_dot = 3.3 * SS
        d.ellipse([px - r_halo, py - r_halo, px + r_halo, py + r_halo], fill=SPIN_HALO)
        d.ellipse([px - r_ring, py - r_ring, px + r_ring, py + r_ring], fill=SPIN_PURPLE + (255,))
        d.ellipse([px - r_white, py - r_white, px + r_white, py + r_white], fill=WHITE + (255,))
        d.ellipse([px - r_dot, py - r_dot, px + r_dot, py + r_dot], fill=SPIN_PURPLE + (255,))
        placed_boxes.append((px - r_ring, py - r_ring, r_ring * 2.0, r_ring * 2.0))
        spin_px.append((sp["code"], px, py))

    for code, px, py in spin_px:
        place_label(code, px, py, SPIN_PILL)

    # Draw technical jump span arrows + amber pill labels.
    for je in jump_elements:
        for (to_xy, la_xy) in je["spans"]:
            _draw_arrow_segment(d, X(to_xy[0]), Y(to_xy[1]), X(la_xy[0]), Y(la_xy[1]), JUMP_AMBER, 3.3 * SS)
        if je["anchor"]:
            place_label(je["code"], X(je["anchor"][0]), Y(je["anchor"][1]), JUMP_PILL)

    # Composite clipped interior onto light-glacial canvas, then stroke outer rink boards.
    canvas = Image.new("RGB", (W_hi, H_hi), BG_OUTER)
    canvas.paste(interior, (0, 0), rink_mask)
    cd = ImageDraw.Draw(canvas, "RGBA")
    cd.line(rink_pts + [rink_pts[0]], fill=RINK_BORDER, width=max(1, int(round(2.6 * SS))), joint="curve")

    img = canvas.resize(out_size or canvas_size, Image.LANCZOS)
    if Path(out).suffix.lower() == ".png":
        img.save(out, optimize=True)
    else:
        img.save(out, quality=90, method=6)


# Social share card: 1200x630 PNG (1.91:1, the Open Graph / X summary_large_image standard).
# Laid out on a 960x504 grid so strokes and pills keep the cover's proportions, then upscaled
# from the supersampled canvas. PNG keeps it readable by crawlers that reject WebP.
SHARE_SIZE = (1200, 630)
SHARE_GRID = (960, 504)


def _load_cover_inputs(manifest_path: Path):
    manifest = json.loads(manifest_path.read_text(encoding="utf8"))
    info = manifest["analysis"]
    data = np.fromfile(manifest_path.parent / info["path"], dtype="<f4").reshape(info["shape"])
    com = data[:, info["points"].index("model_com"), :3]
    report = None
    if manifest.get("report", {}).get("path"):
        rep_path = manifest_path.parent / manifest["report"]["path"]
        if rep_path.exists():
            report = json.loads(rep_path.read_text(encoding="utf8"))
    return com, manifest, report


def share_card_from_manifest(manifest_path: Path) -> Path:
    manifest_path = Path(manifest_path).resolve()
    com, manifest, report = _load_cover_inputs(manifest_path)
    out = manifest_path.parent / "share.png"
    draw_cover(com, manifest, out, report=report, canvas_size=SHARE_GRID, out_size=SHARE_SIZE)
    return out


def cover_from_manifest(manifest_path: Path, share_card: bool = True) -> Path:
    manifest_path = Path(manifest_path).resolve()
    com, manifest, report = _load_cover_inputs(manifest_path)
    out = manifest_path.parent / "cover.webp"
    draw_cover(com, manifest, out, report=report)
    if share_card:
        share_card_from_manifest(manifest_path)
    return out


if __name__ == "__main__":
    args = sys.argv[1:]
    share_only = "--share-only" in args
    args = [a for a in args if a != "--share-only"]
    if not args:
        sys.exit(__doc__)
    for arg in args:
        print(share_card_from_manifest(Path(arg)) if share_only else cover_from_manifest(Path(arg)))
