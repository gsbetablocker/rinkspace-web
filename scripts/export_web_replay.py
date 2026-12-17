"""Export registered RinkSpace programmes to rinkspace-web replay bundles. Run with --help for input and output paths."""
import argparse
import hashlib
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.spatial.transform import Rotation

from anny_body import build_anny_body, build_competition_boot
from replay_glb import Glb, material


SITE = Path(__file__).resolve().parents[1] / "dist"
DEFAULT_ELEMENTS_DB = Path(__file__).resolve().parent / "elements_ankara_2026.json"
PROGRAM_SLUGS = {
    "okada_mei_sp": "okada-mei-ankara-2026-sp",
    "nayeon_ko_sp": "ko-nayeon-ankara-2026-sp",
    "jin_shuxian_sp": "jin-shuxian-ankara-2026-sp",
    "chen_xi_jin_sp": "jin-chenxi-ankara-2026-sp",
    "stefania_gladki_sp": "gladki-stefania-ankara-2026-sp",
}
JOINTS = ("pelvis left_hip right_hip spine1 left_knee right_knee spine2 left_ankle right_ankle "
          "chest left_foot right_foot neck left_collar right_collar head left_shoulder right_shoulder "
          "left_elbow right_elbow left_wrist right_wrist").split()
PARENTS = [-1,0,0,0,1,2,3,4,5,6,7,8,9,9,9,12,13,14,16,17,18,19]
Z_TO_Y = [-2**-.5, 0, 0, 2**-.5]
DEFAULT_COM_MASS_MODEL = "complete shaped body segment volume proxy plus rigid shoes; not measured subject mass"


def read(path):
    return json.loads(Path(path).read_text(encoding="utf8"))


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2)+"\n", encoding="utf8", newline="\n")


def sha(path):
    with Path(path).open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def asset(folder, name, ext, data):
    digest = hashlib.sha256(data).hexdigest()
    path = folder / f"{name}.{digest[:12]}.{ext}"
    path.write_bytes(data)
    return dict(path=path.name, bytes=len(data), sha256=digest)


def unit_quats(rotations):
    values = Rotation.from_matrix(rotations).as_quat()
    # q and -q encode the same orientation. Keep neighbouring keys on the same hemisphere.
    dots = np.sum(values[:-1]*values[1:], axis=1)
    values[1:] *= np.cumprod(np.where(dots < 0, -1, 1))[:,None]
    return values.astype("<f4")


def _smoothstep(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def _norm_weights(j_ids, w_vals):
    """Pack up to 4 (joint, weight) pairs per vertex into glTF JOINTS_0/WEIGHTS_0 arrays."""
    n = len(j_ids)
    joints = np.zeros((n, 4), dtype=np.uint16)
    weights = np.zeros((n, 4), dtype=np.float32)
    for i, (js, ws) in enumerate(zip(j_ids, w_vals)):
        pairs = sorted([(j, w) for j, w in zip(js, ws) if w > 1e-5], key=lambda p: -p[1])[:4]
        total = sum(w for _, w in pairs) or 1.0
        for k, (j, w) in enumerate(pairs):
            joints[i, k] = j
            weights[i, k] = w / total
    return joints, weights


def _loft_rings(rings, ring_joints, ring_weights, cap_start=True, cap_end=True):
    """Turn a stack of closed cross-section rings (M, K, 3) into a smooth indexed mesh."""
    rings = np.asarray(rings, dtype=np.float64)
    m, k, _ = rings.shape
    verts = rings.reshape(m * k, 3)
    v_j = np.repeat(ring_joints, k, axis=0)
    v_w = np.repeat(ring_weights, k, axis=0)
    faces = []
    for i in range(m - 1):
        r0, r1 = i * k, (i + 1) * k
        for c in range(k):
            cn = (c + 1) % k
            faces.append((r0 + c, r0 + cn, r1 + cn))
            faces.append((r0 + c, r1 + cn, r1 + c))
    verts_list = [verts]
    j_list, w_list = [v_j], [v_w]
    if cap_start:
        ci = sum(len(v) for v in verts_list)
        verts_list.append(rings[0].mean(axis=0, keepdims=True))
        j_list.append(ring_joints[0:1])
        w_list.append(ring_weights[0:1])
        for c in range(k):
            faces.append((ci, (c + 1) % k, c))
    if cap_end:
        ci = sum(len(v) for v in verts_list)
        verts_list.append(rings[-1].mean(axis=0, keepdims=True))
        j_list.append(ring_joints[-1:])
        w_list.append(ring_weights[-1:])
        base = (m - 1) * k
        for c in range(k):
            faces.append((ci, base + c, base + (c + 1) % k))
    all_v = np.concatenate(verts_list, axis=0)
    all_j = np.concatenate(j_list, axis=0)
    all_w = np.concatenate(w_list, axis=0)
    faces_arr = np.asarray(faces, dtype=np.int32)
    # Orient outward: ensure signed volume / radial normal points away from axis.
    center = all_v.mean(axis=0)
    v0, v1, v2 = all_v[faces_arr[:, 0]], all_v[faces_arr[:, 1]], all_v[faces_arr[:, 2]]
    signed = np.sum(np.cross(v1 - v0, v2 - v0) * (v0 - center))
    if signed < 0:
        faces_arr = faces_arr[:, [0, 2, 1]]
    return all_v.astype("<f4"), faces_arr, all_j, all_w


def _chain_weights(s, chain_joints):
    """Smooth skin weights interpolating along chain_joints for s in [0, len(chain_joints)-1]."""
    max_i = len(chain_joints) - 1
    out_j, out_w = [], []
    for val in s:
        v = float(np.clip(val, 0.0, max_i))
        i0 = int(np.floor(v))
        i1 = min(i0 + 1, max_i)
        if i0 == i1:
            out_j.append([chain_joints[i0]])
            out_w.append([1.0])
        else:
            b = float(_smoothstep(v - i0))
            out_j.append([chain_joints[i0], chain_joints[i1]])
            out_w.append([1.0 - b, b])
    return _norm_weights(out_j, out_w)


def _build_torso(bind):
    """Sculpted continuous skating bodice from pelvis through chest & shoulder yoke."""
    spine_ids = [0, 3, 6, 9, 12]
    pts = bind[spine_ids]
    y_min, y_chest, y_neck = pts[0, 1], pts[3, 1], pts[4, 1]
    scale_y = (y_chest - y_min) / 0.253
    # (y_offset_scaled, width_x, front_z, back_z, skin_s_along_spine)
    profile = [
        (-0.105, 0.068, 0.048, 0.056, 0.00),
        (-0.082, 0.114, 0.064, 0.084, 0.00),
        (-0.050, 0.132, 0.073, 0.096, 0.05),
        (-0.015, 0.129, 0.075, 0.092, 0.18),
        ( 0.025, 0.118, 0.072, 0.083, 0.45),
        ( 0.068, 0.104, 0.068, 0.074, 0.80),
        ( 0.105, 0.102, 0.069, 0.073, 1.10),
        ( 0.145, 0.112, 0.076, 0.077, 1.48),
        ( 0.190, 0.124, 0.087, 0.081, 1.92),
        ( 0.235, 0.134, 0.096, 0.082, 2.55),
        ( 0.278, 0.140, 0.088, 0.078, 3.00),
        ( 0.315, 0.144, 0.074, 0.070, 3.08),
        ( 0.348, 0.124, 0.060, 0.060, 3.16),
        ( 0.368, 0.068, 0.052, 0.052, 3.30),
    ]
    n_ang = 28
    angles = np.linspace(0, 2 * np.pi, n_ang, endpoint=False)
    ca, sa = np.cos(angles), np.sin(angles)
    rings, s_vals = [], []
    for y_raw, wx, fz, bz, s_val in profile:
        y = y_min + y_raw * scale_y
        cx = float(np.interp(y, pts[:, 1], pts[:, 0]))
        cz = float(np.interp(y, pts[:, 1], pts[:, 2]))
        # Subtle shoulder-width adaptation from actual collar/shoulder span near top
        rz = np.where(sa >= 0, fz, bz)
        # Gentle thoracic/back sculpting
        indent = np.where(sa < 0, 1.0 - 0.06 * (np.abs(sa) ** 3), 1.0)
        x = cx + wx * ca
        z = cz + rz * sa * indent
        rings.append(np.stack([x, np.full_like(x, y), z], axis=-1))
        s_vals.append(s_val)
    rj, rw = _chain_weights(s_vals, spine_ids)
    return _loft_rings(rings, rj, rw, cap_start=True, cap_end=True)


def _build_skirt(bind):
    """Short, tailored skating dress skirt flaring softly from waist over upper hips."""
    y0 = bind[0, 1]
    y_waist = bind[3, 1] * 0.85 + y0 * 0.15
    cx, cz = bind[0, 0], bind[0, 2]
    levels = [
        (y_waist,        0.106, 0.071, 0.076, 0.000),
        (y0 + 0.032,     0.124, 0.078, 0.088, 0.002),
        (y0 - 0.015,     0.144, 0.090, 0.106, 0.005),
        (y0 - 0.068,     0.168, 0.106, 0.124, 0.009),
        (y0 - 0.125,     0.194, 0.126, 0.142, 0.014),
    ]
    n_ang = 36
    angles = np.linspace(0, 2 * np.pi, n_ang, endpoint=False)
    ca, sa = np.cos(angles), np.sin(angles)
    rings = []
    # Build per-vertex weights so left/right hem subtly follows hip abduction
    v_list, j_list, w_list = [], [], []
    for li, (y, wx, fz, bz, wave) in enumerate(levels):
        rz = np.where(sa >= 0, fz, bz)
        ripple = 1.0 + wave * np.cos(6.0 * angles) / max(wx, 0.05)
        drop = -0.012 * (li / (len(levels) - 1)) * np.cos(2.0 * angles)
        x = cx + wx * ca * ripple
        z = cz + rz * sa * ripple
        ring = np.stack([x, np.full_like(x, y) + drop, z], axis=-1)
        rings.append(ring)
        hip_share = 0.28 * _smoothstep(li / (len(levels) - 1))
        for ang_c in ca:
            if ang_c > 0.15:
                w_hip = hip_share * min(1.0, (ang_c - 0.15) / 0.6)
                j_list.append([0, 1])
                w_list.append([1.0 - w_hip, w_hip])
            elif ang_c < -0.15:
                w_hip = hip_share * min(1.0, (-ang_c - 0.15) / 0.6)
                j_list.append([0, 2])
                w_list.append([1.0 - w_hip, w_hip])
            else:
                j_list.append([0])
                w_list.append([1.0])
    rings_arr = np.asarray(rings, dtype=np.float64)
    m, k, _ = rings_arr.shape
    verts = rings_arr.reshape(m * k, 3)
    faces = []
    for i in range(m - 1):
        r0, r1 = i * k, (i + 1) * k
        for c in range(k):
            cn = (c + 1) % k
            faces.append((r0 + c, r1 + cn, r0 + cn))
            faces.append((r0 + c, r1 + c, r1 + cn))
    faces_arr = np.asarray(faces, dtype=np.int32)
    center = verts.mean(axis=0)
    v0, v1, v2 = verts[faces_arr[:, 0]], verts[faces_arr[:, 1]], verts[faces_arr[:, 2]]
    if np.sum(np.cross(v1 - v0, v2 - v0) * (v0 - center)) < 0:
        faces_arr = faces_arr[:, [0, 2, 1]]
    vj, vw = _norm_weights(j_list, w_list)
    return verts.astype("<f4"), faces_arr, vj, vw


def _build_neck_head(bind):
    """Smooth sculpted neck transitioning into an anatomical minimalist head."""
    p_chest, p_neck, p_head = bind[9], bind[12], bind[15]
    # Neck rings from chest top up into skull base
    neck_start = p_chest + np.array([0.0, 0.088, -0.014])
    neck_mid = p_neck + np.array([0.0, 0.025, 0.002])
    head_base = p_head + np.array([0.0, -0.048, -0.006])
    n_ang = 24
    angles = np.linspace(0, 2 * np.pi, n_ang, endpoint=False)
    ca, sa = np.cos(angles), np.sin(angles)
    # Sculpted profile along neck + head (t_pos, rx, fz, bz, z_shift, s_val along [9, 12, 15])
    steps = [
        (neck_start,                              0.056, 0.052, 0.050,  0.000, 0.45),
        (0.55*neck_start + 0.45*neck_mid,         0.045, 0.044, 0.044,  0.000, 0.90),
        (neck_mid,                                0.043, 0.043, 0.044,  0.000, 1.15),
        (head_base,                               0.046, 0.049, 0.048,  0.004, 1.55),
        (p_head + np.array([0.0, -0.022,  0.008]),0.058, 0.072, 0.064,  0.006, 1.85),
        (p_head + np.array([0.0,  0.012,  0.010]),0.069, 0.083, 0.078,  0.004, 2.00),
        (p_head + np.array([0.0,  0.052,  0.006]),0.073, 0.084, 0.088,  0.000, 2.00),
        (p_head + np.array([0.0,  0.095,  0.000]),0.070, 0.078, 0.088, -0.004, 2.00),
        (p_head + np.array([0.0,  0.132, -0.004]),0.056, 0.062, 0.070, -0.004, 2.00),
        (p_head + np.array([0.0,  0.156, -0.005]),0.032, 0.036, 0.040, -0.002, 2.00),
    ]
    rings, s_vals = [], []
    for c, rx, fz, bz, zs, sv in steps:
        rz = np.where(sa >= 0, fz, bz)
        # Subtle chin/face taper on front half
        taper = np.where(sa > 0, 1.0 - 0.08 * (sa ** 2), 1.0)
        x = c[0] + rx * ca * taper
        z = c[2] + zs + rz * sa
        rings.append(np.stack([x, np.full_like(x, c[1]), z], axis=-1))
        s_vals.append(sv)
    rj, rw = _chain_weights(s_vals, [9, 12, 15])
    return _loft_rings(rings, rj, rw, cap_start=True, cap_end=True)


def _build_hair_chignon(bind):
    """Minimalist sculpted hair cap + classic figure-skater chignon bun (signals head facing cleanly)."""
    p_head = bind[15]
    # Part 1: Neat sculpted hair cap hugging upper/back cranium
    lat = np.linspace(-0.22 * np.pi, 0.5 * np.pi, 10)
    lon = np.linspace(0, 2 * np.pi, 24, endpoint=False)
    rings_cap = []
    for phi in lat:
        cp, sp = np.cos(phi), np.sin(phi)
        r_ring = []
        for th in lon:
            ct, st = np.cos(th), np.sin(th)
            # Slightly larger than skull on top/back, pulled back cleanly off the forehead/face
            back_lift = 1.0 if st < 0.25 else max(0.0, 1.0 - (st - 0.25) / 0.75)
            rx = 0.0765 * cp
            ry = 0.095 * sp + 0.074
            rz = (0.093 if st < 0 else 0.082) * cp * st - 0.005
            # Keep forehead exposed by pushing lower-front rim upward
            if st > 0.15 and phi < 0.22 * np.pi:
                ry += (0.22 * np.pi - phi) * 0.055 * max(0.0, st - 0.15)
            r_ring.append([p_head[0] + rx * ct, p_head[1] + ry, p_head[2] + rz])
        rings_cap.append(r_ring)
    j_head, w_head = _norm_weights([[15]] * len(rings_cap), [[1.0]] * len(rings_cap))
    v1, f1, j1, w1 = _loft_rings(rings_cap, j_head, w_head, cap_start=False, cap_end=True)

    # Part 2: Smooth chignon bun at upper back of head
    bun_center = p_head + np.array([0.0, 0.098, -0.096])
    lat_b = np.linspace(-0.46 * np.pi, 0.46 * np.pi, 9)
    lon_b = np.linspace(0, 2 * np.pi, 20, endpoint=False)
    rings_bun = []
    for phi in lat_b:
        cp, sp = np.cos(phi), np.sin(phi)
        rings_bun.append([
            [bun_center[0] + 0.039 * cp * np.cos(th),
             bun_center[1] + 0.036 * sp,
             bun_center[2] + 0.035 * cp * np.sin(th)]
            for th in lon_b
        ])
    j_bun, w_bun = _norm_weights([[15]] * len(rings_bun), [[1.0]] * len(rings_bun))
    v2, f2, j2, w2 = _loft_rings(rings_bun, j_bun, w_bun, cap_start=True, cap_end=True)

    verts = np.concatenate([v1, v2], axis=0)
    faces = np.concatenate([f1, f2 + len(v1)], axis=0)
    joints = np.concatenate([j1, j2], axis=0)
    weights = np.concatenate([w1, w2], axis=0)
    return verts, faces, joints, weights


def _frame_along_chain(pts):
    """Build parallel-transport (tangent, right, forward) frames along a 3D polyline."""
    pts = np.asarray(pts, dtype=np.float64)
    n = len(pts)
    tangents = np.zeros_like(pts)
    tangents[0] = pts[1] - pts[0]
    tangents[-1] = pts[-1] - pts[-2]
    if n > 2:
        tangents[1:-1] = pts[2:] - pts[:-2]
    tangents /= np.maximum(np.linalg.norm(tangents, axis=1, keepdims=True), 1e-9)
    fwd_hint = np.array([0.0, 0.0, 1.0])
    if abs(np.dot(tangents[0], fwd_hint)) > 0.9:
        fwd_hint = np.array([0.0, 1.0, 0.0])
    u = np.cross(fwd_hint, tangents[0])
    u /= np.linalg.norm(u)
    v = np.cross(tangents[0], u)
    us, vs = [u], [v]
    for i in range(1, n):
        t_prev, t_cur = tangents[i - 1], tangents[i]
        axis = np.cross(t_prev, t_cur)
        s = np.linalg.norm(axis)
        if s > 1e-7:
            angle = np.arctan2(s, np.clip(np.dot(t_prev, t_cur), -1.0, 1.0))
            rot = Rotation.from_rotvec(axis / s * angle).as_matrix()
            u = rot @ us[-1]
        else:
            u = us[-1]
        u = u - np.dot(u, t_cur) * t_cur
        u /= np.linalg.norm(u)
        v = np.cross(t_cur, u)
        us.append(u)
        vs.append(v)
    return tangents, np.asarray(us), np.asarray(vs)


def _sample_chain(control_pts, samples):
    """Sample positions along a piecewise linear chain given segment coordinates s in [0, N-1]."""
    out = []
    n_seg = len(control_pts) - 1
    for s in samples:
        if s < 0:
            d = control_pts[1] - control_pts[0]
            out.append(control_pts[0] + s * d)
        elif s > n_seg:
            d = control_pts[-1] - control_pts[-2]
            out.append(control_pts[-1] + (s - n_seg) * d)
        else:
            i = min(int(np.floor(s)), n_seg - 1)
            f = s - i
            out.append((1.0 - f) * control_pts[i] + f * control_pts[i + 1])
    return np.asarray(out)


def _build_leg(bind, side):
    """Continuous sculpted leg from hip socket through thigh, knee, calf into skate boot collar."""
    hip, knee, ankle, foot = (1, 4, 7, 10) if side == "left" else (2, 5, 8, 11)
    ctrl = np.array([bind[hip], bind[knee], bind[ankle], bind[foot]])
    # Parameter s: 0=hip, 1=knee, 2=ankle, 3=foot
    # (s, rx, ry_front, ry_back, back_shift)
    spec = [
        (-0.14, 0.062, 0.062, 0.068, -0.004),
        (-0.02, 0.074, 0.072, 0.080, -0.006),
        ( 0.14, 0.073, 0.072, 0.078, -0.004),
        ( 0.36, 0.066, 0.067, 0.070, -0.002),
        ( 0.60, 0.057, 0.059, 0.058,  0.000),
        ( 0.84, 0.049, 0.052, 0.048,  0.002),
        ( 1.00, 0.046, 0.050, 0.044,  0.003),  # knee
        ( 1.16, 0.046, 0.045, 0.050, -0.003),
        ( 1.34, 0.049, 0.045, 0.058, -0.007),  # sculpted calf muscle
        ( 1.56, 0.042, 0.040, 0.048, -0.005),
        ( 1.78, 0.035, 0.036, 0.039, -0.002),
        ( 1.96, 0.031, 0.035, 0.035,  0.000),  # ankle (enters boot collar)
        ( 2.18, 0.030, 0.034, 0.034,  0.000),
    ]
    s_vals = [x[0] for x in spec]
    centers = _sample_chain(ctrl, s_vals)
    _, us, vs = _frame_along_chain(centers)
    # Ensure v aligns roughly with +Z forward
    if vs[0, 2] < 0:
        vs, us = -vs, -us
    n_ang = 20
    angles = np.linspace(0, 2 * np.pi, n_ang, endpoint=False)
    ca, sa = np.cos(angles), np.sin(angles)
    rings = []
    for idx, (_, rx, rf, rb, bshift) in enumerate(spec):
        rv = np.where(sa >= 0, rf, rb)
        ring = centers[idx] + np.outer(rx * ca, us[idx]) + np.outer(rv * sa + bshift, vs[idx])
        rings.append(ring)
    # Smooth weights across pelvis(0) -> hip -> knee -> ankle
    out_j, out_w = [], []
    for s in s_vals:
        if s < 0.12:
            b = _smoothstep((s + 0.14) / 0.26)
            out_j.append([0, hip]); out_w.append([1.0 - b, b])
        elif s < 0.78:
            out_j.append([hip]); out_w.append([1.0])
        elif s < 1.22:
            b = _smoothstep((s - 0.78) / 0.44)
            out_j.append([hip, knee]); out_w.append([1.0 - b, b])
        elif s < 1.86:
            out_j.append([knee]); out_w.append([1.0])
        else:
            b = _smoothstep((s - 1.86) / 0.26)
            out_j.append([knee, ankle]); out_w.append([1.0 - b, b])
    rj, rw = _norm_weights(out_j, out_w)
    return _loft_rings(rings, rj, rw, cap_start=True, cap_end=True)


def _build_arm(bind, side):
    """Continuous sculpted arm from shoulder cap through elbow & wrist into a poised skating hand."""
    collar, shoulder, elbow, wrist = (13, 16, 18, 20) if side == "left" else (14, 17, 19, 21)
    hand_dir = bind[wrist] - bind[elbow]
    hand_dir /= max(np.linalg.norm(hand_dir), 1e-6)
    hand_tip = bind[wrist] + hand_dir * 0.135
    ctrl = np.array([bind[collar], bind[shoulder], bind[elbow], bind[wrist], hand_tip])
    # s: 0=collar, 1=shoulder, 2=elbow, 3=wrist, 4=fingertip
    spec = [
        (0.58, 0.044, 0.046),  # anchored inside shoulder yoke
        (0.88, 0.048, 0.048),  # deltoid cap
        (1.06, 0.044, 0.044),
        (1.35, 0.039, 0.040),  # upper arm
        (1.68, 0.035, 0.036),
        (2.00, 0.033, 0.034),  # elbow
        (2.28, 0.033, 0.033),  # forearm
        (2.62, 0.027, 0.028),
        (2.96, 0.021, 0.024),  # wrist
        (3.22, 0.015, 0.031),  # palm (gracefully flattened vertically)
        (3.55, 0.013, 0.032),  # mid hand
        (3.84, 0.009, 0.023),  # fingers
        (4.00, 0.005, 0.010),  # fingertip
    ]
    s_vals = [x[0] for x in spec]
    centers = _sample_chain(ctrl, s_vals)
    _, us, vs = _frame_along_chain(centers)
    # Orient u vertically (palm thickness) and v horizontally (palm width)
    up = np.array([0.0, 1.0, 0.0])
    new_u, new_v = [], []
    tangents, _, _ = _frame_along_chain(centers)
    for t in tangents:
        u = up - np.dot(up, t) * t
        if np.linalg.norm(u) < 1e-5:
            u = np.array([0.0, 0.0, 1.0])
            u = u - np.dot(u, t) * t
        u /= np.linalg.norm(u)
        v = np.cross(t, u)
        new_u.append(u); new_v.append(v)
    n_ang = 18
    angles = np.linspace(0, 2 * np.pi, n_ang, endpoint=False)
    ca, sa = np.cos(angles), np.sin(angles)
    rings = [centers[i] + np.outer(ru * ca, new_u[i]) + np.outer(rv * sa, new_v[i])
             for i, (_, ru, rv) in enumerate(spec)]
    out_j, out_w = [], []
    for s in s_vals:
        if s < 0.85:
            b = _smoothstep((s - 0.58) / 0.27)
            out_j.append([9, collar]); out_w.append([1.0 - b, b])
        elif s < 1.18:
            b = _smoothstep((s - 0.85) / 0.33)
            out_j.append([collar, shoulder]); out_w.append([1.0 - b, b])
        elif s < 1.78:
            out_j.append([shoulder]); out_w.append([1.0])
        elif s < 2.22:
            b = _smoothstep((s - 1.78) / 0.44)
            out_j.append([shoulder, elbow]); out_w.append([1.0 - b, b])
        elif s < 2.86:
            out_j.append([elbow]); out_w.append([1.0])
        elif s < 3.12:
            b = _smoothstep((s - 2.86) / 0.26)
            out_j.append([elbow, wrist]); out_w.append([1.0 - b, b])
        else:
            out_j.append([wrist]); out_w.append([1.0])
    rj, rw = _norm_weights(out_j, out_w)
    return _loft_rings(rings, rj, rw, cap_start=True, cap_end=True)


def _compact_submesh(verts, faces):
    """Extract only referenced vertices for a subset of faces and remap indices."""
    uniq, inv = np.unique(faces.reshape(-1), return_inverse=True)
    return verts[uniq].astype("<f4"), inv.reshape(-1, 3).astype(np.int32)


def _skater_materials():
    # Style 1: Olympic / sports-science studio ceramic-titanium anatomical model
    # 0: Matte satin pearl-titanium anatomical body (Anny Apache-2.0)
    # 1: Crisp pearl-silver competition skate boot upper
    # 2: Dark slate contoured outsole & stacked heel block
    # 3: Mirror-polished chrome steel blade & stanchions
    return [
        material((0.56, 0.61, 0.67), roughness=0.42, metallic=0.14, double_sided=False),
        material((0.86, 0.89, 0.93), roughness=0.34, metallic=0.06, double_sided=False),
        material((0.12, 0.14, 0.18), roughness=0.48, metallic=0.06, double_sided=False),
        material((0.82, 0.87, 0.93), roughness=0.10, metallic=0.95, double_sided=True),
    ]


def _add_skater_meshes(g, nodes, bind, shoe_nodes, boot_specs=None):
    g.doc["materials"] = _skater_materials()

    inverse = np.repeat(np.eye(4)[None], len(JOINTS), axis=0)
    inverse[:, :3, 3] = -bind
    g.doc["skins"] = [dict(
        joints=list(nodes),
        inverseBindMatrices=g.array(inverse.transpose(0, 2, 1).reshape(len(JOINTS), 16)),
    )]

    body = build_anny_body(bind)
    m_body = g.indexed_mesh(
        body["verts"], body["faces"], 0,
        normals=body["normals"], joints=body["joints"], weights=body["weights"],
    )
    g.node("body_anatomical", mesh=m_body, skin=0)

    if boot_specs is None:
        boot_up, boot_so = build_competition_boot()
        for foot, node in enumerate(shoe_nodes):
            g.node("boot_upper_" + str(foot), node, mesh=g.indexed_mesh(boot_up["verts"], boot_up["faces"], 1, normals=boot_up["normals"]))
            g.node("boot_sole_" + str(foot), node, mesh=g.indexed_mesh(boot_so["verts"], boot_so["faces"], 2, normals=boot_so["normals"]))
    else:
        for foot, (node, spec) in enumerate(zip(shoe_nodes, boot_specs)):
            boot_up, boot_so = build_competition_boot(spec)
            g.node("boot_upper_" + str(foot), node, mesh=g.indexed_mesh(boot_up["verts"], boot_up["faces"], 1, normals=boot_up["normals"]))
            g.node("boot_sole_" + str(foot), node, mesh=g.indexed_mesh(boot_so["verts"], boot_so["faces"], 2, normals=boot_so["normals"]))


def _standardize_coupled_skates(z):
    """Convert ankle-local coupled whole-skate data into Okada's standardized skate-local frame (+X fwd, +Y left, +Z up)."""
    sp_ank = z["skate_ankle_origin"].astype(np.float64)    # (N, 2, 3)
    sr_ank = z["skate_ankle_rotation"].astype(np.float64)  # (N, 2, 3, 3)
    mesh = z["skate_mesh_local_m"].astype(np.float64)      # (2, V, 3)
    edges_dual = z["skate_edge_local_m"].astype(np.float64)  # (2, 2, K, 3)
    edge_mid = edges_dual.mean(axis=1)                     # (2, K, 3)
    faces = z["skate_mesh_faces"]
    parts = z["skate_mesh_parts"]
    blade_mask = ~np.isin(parts, ["upper", "outsole", "heel_block"])
    blade_faces_all = faces[blade_mask]

    n_frames = len(sp_ank)
    shoe_p = np.zeros((n_frames, 2, 3), dtype=np.float64)
    shoe_r = np.zeros((n_frames, 2, 3, 3), dtype=np.float64)
    local_edges = []
    world_edges = []
    blade_meshes = []
    boot_specs = []

    for foot in (0, 1):
        em = edge_mid[foot]
        # Recover exact 3D skate axes (+X fwd, +Y left, +Z up) in ankle-local coordinates,
        # handling both zero-tilt bindings and T_FB-rotated ankle-to-skate mounts.
        edge_sep = (edges_dual[foot, 0] - edges_dual[foot, 1]).mean(axis=0)
        rear_mp_idx = np.unique(faces[parts == "rear_mount_plate"])
        if np.linalg.norm(edge_sep) > 1e-4 and len(rear_mp_idx) >= 3:
            ey = edge_sep / np.linalg.norm(edge_sep)
            if ey[0] < 0:
                ey = -ey
            rmp_v = mesh[foot][rear_mp_idx]
            _, _, vt = np.linalg.svd(rmp_v - rmp_v.mean(axis=0))
            ez = vt[-1]
            if ez[1] < 0:
                ez = -ez
            ez = ez - np.dot(ez, ey) * ey
            ez /= np.linalg.norm(ez)
            ex = np.cross(ey, ez)
            ex /= np.linalg.norm(ex)
            if np.dot(ex, em[-1] - em[0]) < 0:
                ex = -ex
                ey = -ey
        else:
            d = em[-1] - em[0]
            ex = np.array([d[0], 0.0, d[2]], dtype=np.float64)
            ex /= np.linalg.norm(ex)
            ez = np.array([0.0, 1.0, 0.0], dtype=np.float64)
            ey = np.cross(ez, ex)
        R_ank_from_std = np.column_stack([ex, ey, ez])
        assert np.isclose(np.linalg.det(R_ank_from_std), 1.0, atol=1e-9)

        v_rot = mesh[foot] @ R_ank_from_std
        e_rot = em @ R_ank_from_std
        out_v = v_rot[np.unique(faces[parts == "outsole"])]
        origin_in_std = np.array([out_v[:, 0].min(), e_rot[:, 1].mean(), e_rot[:, 2].min()], dtype=np.float64)
        origin_in_ank = R_ank_from_std @ origin_in_std

        shoe_r[:, foot] = sr_ank[:, foot] @ R_ank_from_std
        shoe_p[:, foot] = sp_ank[:, foot] + np.einsum("nij,j->ni", sr_ank[:, foot], origin_in_ank)

        v_std = v_rot - origin_in_std
        e_std = e_rot - origin_in_std
        w_edge = sp_ank[:, foot, None, :] + np.einsum("nij,vj->nvi", sr_ank[:, foot], em)
        local_edges.append(e_std)
        world_edges.append(w_edge)
        blade_meshes.append(_compact_submesh(v_std, blade_faces_all))

        out_std = v_std[np.unique(faces[parts == "outsole"])]
        up_std = v_std[np.unique(faces[parts == "upper"])]
        rear_mp = v_std[np.unique(faces[parts == "rear_mount_plate"])]
        front_mp = v_std[np.unique(faces[parts == "front_mount_plate"])]
        ankle_in_std = -origin_in_std
        boot_specs.append(dict(
            length=float(out_std[:, 0].max() - out_std[:, 0].min()),
            half_width=float(0.5 * (out_std[:, 1].max() - out_std[:, 1].min())),
            z_rear_mount=float(rear_mp[:, 2].max()),
            z_front_mount=float(front_mp[:, 2].max()),
            z_sole_top=float(out_std[:, 2].max()),
            z_top=float(up_std[:, 2].max()),
            cuff_y_shift=float(ankle_in_std[1]),
        ))

    return (
        shoe_p,
        shoe_r,
        np.stack(local_edges, axis=0),
        np.stack(world_edges, axis=1),
        blade_meshes,
        boot_specs,
    )


def add_appearance(g, nodes, offsets, shoe_nodes, local_edges, z, shoe_p, shoe_r, blade_meshes=None, boot_specs=None):
    bind = np.zeros((len(JOINTS), 3), dtype=np.float64)
    for j in range(1, len(JOINTS)):
        bind[j] = bind[PARENTS[j]] + offsets[j]

    _add_skater_meshes(g, nodes, bind, shoe_nodes, boot_specs=boot_specs)

    has_native_blades = blade_meshes is None and all(k in z.files for k in (
        "skate_lower_world_mid", "skate_lower_faces", "skate_lower_face_parts"
    ))
    if has_native_blades:
        lower_faces = z["skate_lower_faces"]
        parts = z["skate_lower_face_parts"]
        sole_mask = np.isin(parts, ["outsole", "heel_block"])
        blade_faces_all = lower_faces[~sole_mask]

    for foot, node in enumerate(shoe_nodes):
        edge = local_edges[foot]
        # Keep steel_0/steel_1 exact runner strip for check_replays.mjs readback verification.
        raised = edge + [0, 0, .014]
        blade = np.stack([edge[:-1], edge[1:], raised[1:], edge[:-1], raised[1:], raised[:-1]], axis=1)
        g.node("steel_" + str(foot), node, mesh=g.mesh(blade.reshape(-1, 3), 3))

        if blade_meshes is not None:
            v_blade, f_blade = blade_meshes[foot]
            g.node("blade_mesh_" + str(foot), node, mesh=g.indexed_mesh(v_blade, f_blade, 3))
        elif has_native_blades:
            lo_local = np.einsum("ji,vj->vi", shoe_r[0, foot], z["skate_lower_world_mid"][0, foot] - shoe_p[0, foot])
            v_blade, f_blade = _compact_submesh(lo_local, blade_faces_all)
            g.node("blade_mesh_" + str(foot), node, mesh=g.indexed_mesh(v_blade, f_blade, 3))


def replay(z, pts, seconds, speed_series=None):
    joints = z["native22_world_mid"]
    root = z["P_world_mid"]
    rotations = np.concatenate([z["Q_world_mid"][:,None],z["local_R_mid"]], axis=1)
    if "native_body_FK_world_R_mid" in z.files:
        basis = z["native_body_FK_world_R_mid"]
    else:
        fk = [rotations[:, 0]]
        for j in range(1, len(JOINTS)):
            fk.append(fk[PARENTS[j]] @ rotations[:, j])
        basis = np.stack(fk, axis=1)

    if "skate_origin_world_mid" in z.files:
        shoe_p, shoe_r = z["skate_origin_world_mid"], z["skate_R_world_mid"]
        edges = z["skate_edge_world_mid"].mean(axis=2)
        local_edges = np.einsum("fji,fvj->fvi",shoe_r[0],edges[0]-shoe_p[0,:,None,:])
        blade_meshes, boot_specs = None, None
    else:
        shoe_p, shoe_r, local_edges, edges, blade_meshes, boot_specs = _standardize_coupled_skates(z)

    g = Glb()
    world = g.node("RinkSpace_Z_up", rotation=Z_TO_Y)
    nodes, offsets, world_rot, world_pos = [], [], [], []
    anim = {"name":"programme", "channels":[], "samplers":[]}
    g.doc["animations"] = [anim]
    clock = g.array(seconds)
    def track(node, prop, values):
        idx = len(anim["samplers"])
        anim["samplers"].append(dict(input=clock, output=g.array(values), interpolation="STEP"))
        anim["channels"].append(dict(sampler=idx, target=dict(node=node, path=prop)))
    for j, name in enumerate(JOINTS):
        parent = PARENTS[j]
        off = basis[0,parent].T @ (joints[0,j]-joints[0,parent]) if j else np.zeros(3)
        offsets.append(off)
        node = g.node(name, nodes[parent] if j else world, translation=off.tolist())
        nodes.append(node)
        quat = unit_quats(rotations[:,j])
        track(node, "rotation", quat)
        # Rebuild FK from the precision actually stored in glTF, for every native exposure.
        rot = Rotation.from_quat(quat).as_matrix()
        if j:
            world_rot.append(world_rot[parent] @ rot)
            world_pos.append(world_pos[parent]+world_rot[parent] @ off)
        else:
            track(node, "translation", root)
            world_rot.append(rot)
            world_pos.append(root.astype("<f4"))
        np.testing.assert_allclose(world_pos[j], joints[:,j], atol=4e-6, rtol=0)
        np.testing.assert_allclose(world_rot[j], basis[:,j], atol=2e-6, rtol=0)
    shoe_nodes = []
    for k, name in enumerate(["left_skate","right_skate"]):
        q = unit_quats(shoe_r[:,k])
        if "skate_origin_world_mid" in z.files:
            node = g.node(name, world)
            track(node, "rotation", q)
            track(node, "translation", shoe_p[:,k])
        else:
            # Keep the same rigid ankle mount even in interpolating readers.
            ankle = 7 + k
            bind_r = basis[0,ankle].T @ shoe_r[0,k]
            bind_p = basis[0,ankle].T @ (shoe_p[0,k]-joints[0,ankle])
            np.testing.assert_allclose(world_rot[ankle] @ bind_r, shoe_r[:,k], atol=4e-6, rtol=0)
            np.testing.assert_allclose(world_pos[ankle] + world_rot[ankle] @ bind_p, shoe_p[:,k], atol=5e-6, rtol=0)
            node = g.node(name, nodes[ankle], translation=bind_p.tolist(),
                          rotation=Rotation.from_matrix(bind_r).as_quat().tolist())
        shoe_nodes.append(node)
        restored = np.einsum("nij,vj->nvi",Rotation.from_quat(q).as_matrix(),local_edges[k])
        np.testing.assert_allclose(restored+shoe_p[:,k,None,:].astype("<f4"),edges[:,k],atol=5e-6,rtol=0)
    add_appearance(g, nodes, offsets, shoe_nodes, local_edges, z, shoe_p, shoe_r, blade_meshes=blade_meshes, boot_specs=boot_specs)
    com_world = z["com_world_mid"] if "com_world_mid" in z.files else root
    com_proj = z["com_projection_world_mid"] if "com_projection_world_mid" in z.files else np.column_stack([com_world[:, :2], np.zeros(len(pts))])
    if speed_series:
        com_speed = np.asarray(speed_series["m_s"], dtype=np.float64)
        if com_speed.shape != (len(pts),) or not np.isfinite(com_speed).all():
            raise ValueError("Report speed does not cover the exposure clock")
    else:
        from scipy.ndimage import gaussian_filter1d
        dt = float(np.median(np.diff(seconds)))
        position = gaussian_filter1d(com_world[:, :2].astype(float), .08/dt, axis=0)
        com_speed = gaussian_filter1d(np.linalg.norm(np.gradient(position,seconds,axis=0),axis=1),.14/dt)
    g.doc["extras"] = {
        "comPlanarSpeed": g.array(com_speed),
        "comProjection": g.array(com_proj),
        "pelvisPlanarSpeed": g.array(com_speed),
    }
    # Match check_replays.mjs steel strip sample indices: [0, (K - 1) // 2, K - 1].
    k_edge = edges.shape[2]
    runner_idx = [0, (k_edge - 1) // 2, k_edge - 1]
    points = np.concatenate([joints, edges[:, :, runner_idx].reshape(len(pts), 6, 3), com_world[:, None, :]], axis=1)
    data = points.astype("<f4")
    np.testing.assert_allclose(data, points, atol=2e-6, rtol=0)
    return g.finish(), data, com_proj


def rink(scene_dir, expected_scene_sha256, metres_per_scene_unit=None):
    info = read(scene_dir/"review_scene.json")
    actual_sha = info.get("scene_values_sha256") or info.get("geometry_value_sha256")
    if expected_scene_sha256:
        assert actual_sha == expected_scene_sha256
    if metres_per_scene_unit is None:
        metric = read(scene_dir/"metric_binding.json")
        metres_per_scene_unit = metric["metres_per_scene_unit"]
    xyz = np.load(scene_dir/"review_scene.npz")["xyz"] * float(metres_per_scene_unit)
    g = Glb()
    g.doc["materials"] = [material((.41,.61,.75)),material((.63,.76,.83))]
    world = g.node("RinkSpace_Z_up", rotation=Z_TO_Y)
    paths = []
    for c in info["cuts"]:
        if c["layer"] not in ("ice","board"):
            continue
        pts = xyz[c["begin"]:c["end"]]
        max_pts = 240 if c["layer"] == "board" else 180
        indices = np.linspace(0,len(pts)-1,min(max_pts,len(pts)),dtype=int)
        points = pts[indices]
        meta = dict(layer=c["layer"], kind=c.get("kind",""), label=c.get("label",""), closed=bool(c.get("closed",False)))
        g.node("mark_"+str(len(paths)),world,mesh=g.mesh(points,int(c["layer"]=="board"),mode=3),extras=meta)
        paths.append(points)
    return g.finish(), paths, actual_sha


def poster(path, paths, com_proj):
    # Generic night-arena rink template (matches web/rink-template.js); venue lines are not drawn.
    from render_poster import draw_poster
    draw_poster(np.asarray(com_proj)[:, :2], path)


def runs(values):
    starts = np.flatnonzero(np.r_[True, values[1:] != values[:-1]])
    return [[int(a),int(b),values[a].item()] for a,b in zip(starts,np.r_[starts[1:],len(values)])]


def _find_programme_dir(registration):
    for p in (registration.parent, registration.parent.parent):
        if (p / "rebuild_scope.json").exists() or (p / "action_timeline_1119.json").exists():
            return p
    return registration.parent


def _shots_from_scope(scope, pts):
    required = set(scope.get("required_shot_ids") or [])
    p_first, p_last = int(pts[0]), int(pts[-1])
    shots = []
    for s in scope["shots"]:
        if required and s["id"] not in required:
            continue
        proc = s["processing"]
        if proc["last_pts"] < p_first or proc["first_pts"] > p_last:
            continue
        i0 = int(np.searchsorted(pts, max(proc["first_pts"], p_first)))
        i1 = int(np.searchsorted(pts, min(proc["last_pts"], p_last))) + 1
        shots.append([i0, i1, s["id"]])
    end = 0
    for a, b, _ in shots:
        assert a == end and b > a, f"Non-contiguous shot range {a}..{b} (expected {end})"
        end = b
    assert end == len(pts), f"Shots end at {end}, expected {len(pts)}"
    return shots


def _load_elements_and_source(programme_dir, programme_id, source_pts, pts, elements_path=None):
    timeline_p = programme_dir / "action_timeline_1119.json"
    if timeline_p.exists():
        timeline = read(timeline_p)
        assert timeline["scope_pts"] == source_pts
        elements = [
            dict(
                label=e["official_code"],
                frame=int(np.searchsorted(pts, e["first_pts"])),
                end_frame=int(np.searchsorted(pts, e["last_pts"])),
            )
            for e in timeline["elements"]
        ]
        return elements, timeline["source"]["url"]

    db_path = elements_path or DEFAULT_ELEMENTS_DB
    db = read(db_path)
    entry = db["programmes"][programme_id]
    assert entry["scope_pts"] == source_pts, f"Element scope mismatch for {programme_id}"
    elements = [
        dict(
            label=e["official_code"],
            frame=int(np.searchsorted(pts, e["first_pts"])),
            end_frame=int(np.searchsorted(pts, e["last_pts"])),
        )
        for e in entry["elements"]
    ]
    source_url = entry.get("source_url")
    if not source_url and (programme_dir / "rebuild_scope.json").exists():
        source_url = read(programme_dir / "rebuild_scope.json")["source"]["url"]
    return elements, source_url


def export(registration, output, programme_slug=None, elements_path=None):
    r = read(registration)
    review = r.get("review") or {}
    viewer_path = r.get("viewer") or review.get("viewer3d.json") or review.get("viewer3d")
    source_pts = r.get("source_pts") or r["video"]["source_pts"]
    v = read(viewer_path)
    variant = next(x for x in v["variants"] if x["id"]==v["default_variant"])
    result = Path(variant["result"])
    if sha(result)!=variant["result_sha256"] or sha(r["parameter"])!=r["sha256"] or variant["parameter_sha256"]!=r["sha256"]:
        raise ValueError("Registered result/parameter SHA-256 mismatch")

    programme_dir = _find_programme_dir(registration)
    programme_id = r.get("programme_id") or v.get("programme") or programme_dir.name
    slug = programme_slug or PROGRAM_SLUGS.get(programme_id)
    if not slug:
        raise ValueError(f"Unknown programme_id {programme_id!r}; pass --programme <slug>")

    folder = output/slug/r["sha256"][:12]
    folder.mkdir(parents=True,exist_ok=True)
    binding = variant.get("camera_binding")
    with np.load(result,allow_pickle=False) as z:
        pts = z["source_pts"] if "source_pts" in z.files else z["pts"]
        if "source_pts" in z.files and "pts" in z.files:
            np.testing.assert_array_equal(pts, z["pts"])
        if "time_base" in z.files:
            np.testing.assert_array_equal(z["time_base"], r["source_time_base"])
        assert len(pts)==r["frames"] and np.all(np.diff(pts)==256) and list(pts[[0,-1]])==source_pts
        seconds = (pts-pts[0])*r["source_time_base"][0]/r["source_time_base"][1]
        source_report = review.get("analysis_report_json")
        report = read(Path(source_report)) if source_report else None
        speed_series = report.get("speed_series") if report else None
        if report and (not speed_series or report["provenance"]["parameter_sha256"] != r["sha256"]
                       or report["provenance"]["camera_sha256"] != r["camera_sha256"]
                       or report["provenance"]["source_pts_range"] != source_pts
                       or report["provenance"]["time_base"] != r["source_time_base"]):
            raise ValueError("Regenerate the analysis for this version and original PTS before exporting")
        glb,analysis,com_proj = replay(z,pts,seconds,speed_series)
        com_mass_model = str(z["com_mass_model"].item()) if "com_mass_model" in z.files else DEFAULT_COM_MASS_MODEL

        n_frames = len(pts)
        flags = {}
        if "source_lower_body_inferred" in z.files:
            flags["source_lower_body_inferred"] = runs(z["source_lower_body_inferred"].astype(bool))
        else:
            flags["source_lower_body_inferred"] = [[0, n_frames, True]]

        if "source_identity_suspect" in z.files:
            flags["source_identity_suspect"] = runs(z["source_identity_suspect"].astype(bool))
        else:
            inp_p = result.parent / "input.npz"
            if inp_p.exists():
                with np.load(inp_p, allow_pickle=False) as iz:
                    arr = iz["source_identity_suspect"].astype(bool) if "source_identity_suspect" in iz.files else np.zeros(n_frames, dtype=bool)
                flags["source_identity_suspect"] = runs(arr)
            else:
                flags["source_identity_suspect"] = [[0, n_frames, False]]

        if "source_repair_original_missing" in z.files:
            flags["source_repair_original_missing"] = runs(z["source_repair_original_missing"].astype(bool))
        else:
            flags["source_repair_original_missing"] = [[0, n_frames, False]]

        flags["valid"] = runs(z["window_mask"].astype(bool)) if "window_mask" in z.files else [[0, n_frames, True]]

        for field in ("geometry_review_mask","source_visibility_unknown","source_identity_unknown","source_geometry_repaired"):
            if field in z.files:
                flags[field] = runs(z[field].astype(bool))
        if "source_visibility_unknown" not in flags:
            flags["source_visibility_unknown"] = [[0,n_frames,not bool(z.get("visibility_metadata_present",False))]]
        if "source_identity_unknown" not in flags:
            flags["source_identity_unknown"] = [[0,n_frames,not bool(z.get("identity_metadata_present",False))]]
        if speed_series:
            for field,key in (("speed_valid","valid"),("peak_eligible","peak_pool")):
                values = np.asarray(speed_series[key],bool)
                if values.shape != pts.shape:
                    raise ValueError(f"Misaligned {field}")
                flags[field] = runs(values)
            suspect = report["provenance"]["suspect_step_end_pts"]
            flags["suspect_time_step"] = runs(np.isin(pts,suspect))
        if "sequence_contact_status" in z.files:
            for foot,label in enumerate(("left","right")):
                flags[label+"_contact"] = runs(z["sequence_contact_status"][:,foot])
        else:
            with np.load(r["parameter"], allow_pickle=False) as cz:
                probs = cz["contact_state_probabilities"]  # ['airborne', 'left_support', 'right_support', 'both_support']
                np.testing.assert_array_equal(cz["pts"], pts)
                # A contact prior alone is insufficient when a blade is lifted
                # or its pose is flagged. The full runner and picks set height.
                vertices = np.unique(cz["skate_mesh_faces"][np.isin(
                    cz["skate_mesh_parts"], ["steel_runner","toe_pick_head"])])
                blade = cz["skate_mesh_local_m"][:,vertices]
                low = (cz["skate_world_rotation"][:,:,2:3] @ blade.transpose(0,2,1)).min(-1)[:,:,0]
                low += cz["skate_world_origin_m"][:,:,2]
                available = ~np.asarray(z.get("source_lower_body_inferred", np.ones(n_frames)), bool)
                for key in ("source_visibility_unknown", "geometry_review_mask", "source_identity_suspect"):
                    available &= ~np.asarray(z.get(key, np.zeros(n_frames)), bool)
                for foot, label in enumerate(("left", "right")):
                    inferred = available & (low[:,foot] <= 0.010) & ((probs[:,1+foot]+probs[:,3]) >= 0.5)
                    flags[label+"_contact"] = runs(np.where(inferred, "inferred", "unknown"))

        if "source_shot_ids" in z.files:
            shots = runs(z["source_shot_ids"])
        else:
            scope = read(programme_dir / "rebuild_scope.json")
            shots = _shots_from_scope(scope, pts)

    scene_dir = Path(v["scene_root"]) if "scene_root" in v else Path(v["source_run"])
    expected_scene_sha = binding["scene"]["value_sha256"] if binding else None
    metres_per_unit = None if (scene_dir / "metric_binding.json").exists() else v["display_metres_per_scene_unit"]
    scene, paths, scene_sha256 = rink(scene_dir, expected_scene_sha, metres_per_scene_unit=metres_per_unit)
    camera_sha256 = binding["state"]["sha256"] if binding else r["camera_sha256"]
    accuracy_accepted = bool(variant.get("accuracy_accepted", r.get("accuracy_accepted", False)))

    # Remove any superseded hashed assets in the same version folder before writing new hashes.
    for old in (
        list(folder.glob("replay.*.glb"))
        + list(folder.glob("rink.*.glb"))
        + list(folder.glob("analysis.*.bin"))
        + list(folder.glob("report.*.json"))
    ):
        old.unlink()
    replay_file=asset(folder,"replay","glb",glb)
    rink_file=asset(folder,"rink","glb",scene)
    analysis_file=asset(folder,"analysis","bin",analysis.tobytes())
    report_file = None
    report_src = review.get("analysis_report_json")
    if report_src and Path(report_src).is_file():
        rep_doc = read(report_src)
        rep_sha = rep_doc.get("provenance", {}).get("parameter_sha256")
        if rep_sha and rep_sha != r["sha256"]:
            raise ValueError(f"Report parameter SHA-256 mismatch: {rep_sha} != {r['sha256']}")
        rep_bytes = (json.dumps(rep_doc, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf8")
        report_file = asset(folder, "report", "json", rep_bytes)
    poster(folder/"poster.webp",paths,com_proj)
    elements, source_url = _load_elements_and_source(programme_dir, programme_id, source_pts, pts, elements_path=elements_path)
    manifest=dict(schema="rinkspace.web-replay.v1",programme=slug,version=r["sha256"][:12],
                  source_result_sha256=variant["result_sha256"],parameter_sha256=r["sha256"],
                  scene_sha256=scene_sha256,camera_sha256=camera_sha256,
                  status="provisional_reconstruction",metric_scale_verified=False,accuracy_accepted=accuracy_accepted,
                  trajectory_reference="com",com_mass_model=com_mass_model,
                  clock=dict(first_pts=int(pts[0]),last_pts=int(pts[-1]),step_pts=int(pts[1]-pts[0]),
                             time_base=r["source_time_base"],frames=len(pts),fps=50),
                  axes="Metric rink XYZ, Z up. glTF XYZ = (X, Z, -Y).",
                  joints=JOINTS,parents=PARENTS,shots=shots,elements=elements,flags=flags,
                  replay=replay_file,rink=rink_file,poster="poster.webp",cover="cover.webp",source_url=source_url,
                  analysis=dict(**analysis_file,dtype="float32-le",shape=list(analysis.shape),
                                points=JOINTS+[side+"_"+point for side in ("left","right") for point in ("runner_rear","runner_mid","runner_front")]+["model_com"]))
    if report_file is not None:
        manifest["report"] = report_file
    write_json(folder/"manifest.json",manifest)
    from render_cover import cover_from_manifest
    cover_from_manifest(folder/"manifest.json")
    print(folder)
    print("Frames:",len(pts),"Replay:",len(glb),"Rink:",len(scene),"Analysis:",analysis.nbytes,"Report:",report_file["bytes"] if report_file else 0)


def upgrade_manifest_glb(manifest_path):
    """Rebuild the replay GLB body/boot mesh from an existing manifest/GLB, preserving motion & blades."""
    manifest_path = Path(manifest_path).resolve()
    manifest = read(manifest_path)
    folder = manifest_path.parent
    old_glb_path = folder / manifest["replay"]["path"]
    raw = old_glb_path.read_bytes()
    jlen = struct.unpack("<I", raw[12:16])[0]
    old_doc = json.loads(raw[20:20 + jlen])
    blen = struct.unpack("<I", raw[20 + jlen:24 + jlen])[0]
    old_bin = raw[28 + jlen:28 + jlen + blen]

    def read_acc(idx):
        acc = old_doc["accessors"][idx]
        bv = old_doc["bufferViews"][acc["bufferView"]]
        off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[acc["componentType"]]
        cnt = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[acc["type"]]
        return np.frombuffer(old_bin, dtype=dt, count=acc["count"] * cnt, offset=off).reshape(acc["count"], cnt)

    old_nodes = {n["name"]: n for n in old_doc["nodes"]}
    old_anim = old_doc["animations"][0]
    tracks = {}
    clock_arr = None
    for ch in old_anim["channels"]:
        samp = old_anim["samplers"][ch["sampler"]]
        if clock_arr is None:
            clock_arr = read_acc(samp["input"]).reshape(-1)
        nname = old_doc["nodes"][ch["target"]["node"]]["name"]
        tracks[(nname, ch["target"]["path"])] = read_acc(samp["output"])

    g = Glb()
    world = g.node("RinkSpace_Z_up", rotation=Z_TO_Y)
    nodes = []
    anim = {"name": "programme", "channels": [], "samplers": []}
    g.doc["animations"] = [anim]
    clock = g.array(clock_arr)

    def add_track(node_idx, prop, values):
        idx = len(anim["samplers"])
        anim["samplers"].append(dict(input=clock, output=g.array(values), interpolation="STEP"))
        anim["channels"].append(dict(sampler=idx, target=dict(node=node_idx, path=prop)))

    for j, name in enumerate(JOINTS):
        parent = PARENTS[j]
        fields = {}
        if j:
            fields["translation"] = old_nodes[name]["translation"]
        node_idx = g.node(name, nodes[parent] if j else world, **fields)
        nodes.append(node_idx)
        add_track(node_idx, "rotation", tracks[(name, "rotation")])
        if not j:
            add_track(node_idx, "translation", tracks[(name, "translation")])

    shoe_nodes = []
    for sname in ("left_skate", "right_skate"):
        node_idx = g.node(sname, world)
        shoe_nodes.append(node_idx)
        add_track(node_idx, "rotation", tracks[(sname, "rotation")])
        add_track(node_idx, "translation", tracks[(sname, "translation")])

    skin = old_doc["skins"][0]
    ibm = read_acc(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
    bind = -ibm[:, :3, 3]
    _add_skater_meshes(g, nodes, bind, shoe_nodes)

    for foot, node_idx in enumerate(shoe_nodes):
        sn = old_nodes[f"steel_{foot}"]
        sp = old_doc["meshes"][sn["mesh"]]["primitives"][0]
        steel_pos = read_acc(sp["attributes"]["POSITION"])
        g.node(f"steel_{foot}", node_idx, mesh=g.mesh(steel_pos, 3))

        bname = f"blade_mesh_{foot}"
        if bname in old_nodes:
            bn = old_nodes[bname]
            bp = old_doc["meshes"][bn["mesh"]]["primitives"][0]
            b_pos = read_acc(bp["attributes"]["POSITION"])
            b_norm = read_acc(bp["attributes"]["NORMAL"])
            b_idx = read_acc(bp["indices"]).reshape(-1)
            g.node(bname, node_idx, mesh=g.indexed_mesh(b_pos, b_idx, 3, normals=b_norm))

    old_extras = old_doc.get("extras", {})
    g.doc["extras"] = {k: g.array(read_acc(v).reshape(-1) if read_acc(v).shape[1] == 1 else read_acc(v)) for k, v in old_extras.items()}

    new_bytes = g.finish()
    if old_glb_path.exists():
        old_glb_path.unlink()
    manifest["replay"] = asset(folder, "replay", "glb", new_bytes)
    write_json(manifest_path, manifest)
    print(f"Upgraded {manifest['programme']}: {old_glb_path.name} -> {manifest['replay']['path']} ({len(new_bytes)} bytes)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("registration", nargs="+", type=Path, help="Programme registration JSON(s) or manifest.json (with --upgrade-manifest)")
    parser.add_argument("--output", type=Path, default=SITE / "programs")
    parser.add_argument("--programme", type=str, default=None, help="Override web programme slug (e.g. jin-shuxian-ankara-2026-sp)")
    parser.add_argument("--elements", type=Path, default=None, help="Optional element schedule JSON when action_timeline_1119.json is absent")
    parser.add_argument("--upgrade-manifest", action="store_true", help="Rebuild skater body inside an existing web replay manifest/GLB")
    args = parser.parse_args()
    for reg_path in args.registration:
        if args.upgrade_manifest:
            upgrade_manifest_glb(reg_path)
        else:
            export(reg_path.resolve(), args.output, programme_slug=args.programme, elements_path=args.elements)
