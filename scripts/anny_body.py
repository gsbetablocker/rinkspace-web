"""Build a clean, redistributable anatomical 3D body mesh using NAVER Anny (Apache 2.0)
and sculpted competition skate boots aligned to the 22-joint RinkSpace skeleton.

Anny (https://github.com/naver/anny) is licensed under Apache-2.0 and grounded in
MakeHuman/WHO anthropometric data, permitting public non-profit and commercial GLB delivery.
"""
import numpy as np
import torch
import roma
import anny
import trimesh


# Mapping from Anny's 104-bone rig to RinkSpace/SMPL 22 joints:
# 0:pelvis, 1:left_hip, 2:right_hip, 3:spine1, 4:left_knee, 5:right_knee,
# 6:spine2, 7:left_ankle, 8:right_ankle, 9:chest, 10:left_foot, 11:right_foot,
# 12:neck, 13:left_collar, 14:right_collar, 15:head, 16:left_shoulder, 17:right_shoulder,
# 18:left_elbow, 19:right_elbow, 20:left_wrist, 21:right_wrist
def _build_bone_map(bone_labels):
    """Return dense (104, 22) projection matrix mapping Anny bones to the 22 replay joints."""
    M = np.zeros((len(bone_labels), 22), dtype=np.float64)
    for bi, name in enumerate(bone_labels):
        if name in ("root", "pelvis.L", "pelvis.R", "spine05"):
            M[bi, 0] = 1.0
        elif name == "spine04":
            M[bi, 0] = 0.35
            M[bi, 3] = 0.65
        elif name == "spine03":
            M[bi, 3] = 1.0
        elif name == "spine02":
            M[bi, 6] = 1.0
        elif name == "spine01":
            M[bi, 9] = 1.0
        elif name in ("neck01", "neck02"):
            M[bi, 12] = 1.0
        elif name == "neck03":
            M[bi, 12] = 0.45
            M[bi, 15] = 0.55
        elif name in ("head", "eye.L", "eye.R"):
            M[bi, 15] = 1.0
        elif name == "clavicle.L":
            M[bi, 13] = 1.0
        elif name == "shoulder01.L":
            M[bi, 13] = 0.45
            M[bi, 16] = 0.55
        elif name in ("upperarm01.L", "upperarm02.L"):
            M[bi, 16] = 1.0
        elif name in ("lowerarm01.L", "lowerarm02.L"):
            M[bi, 18] = 1.0
        elif name == "wrist.L" or name.startswith("finger") and name.endswith(".L") or name.startswith("metacarpal") and name.endswith(".L"):
            M[bi, 20] = 1.0
        elif name == "clavicle.R":
            M[bi, 14] = 1.0
        elif name == "shoulder01.R":
            M[bi, 14] = 0.45
            M[bi, 17] = 0.55
        elif name in ("upperarm01.R", "upperarm02.R"):
            M[bi, 17] = 1.0
        elif name in ("lowerarm01.R", "lowerarm02.R"):
            M[bi, 19] = 1.0
        elif name == "wrist.R" or name.startswith("finger") and name.endswith(".R") or name.startswith("metacarpal") and name.endswith(".R"):
            M[bi, 21] = 1.0
        elif name in ("upperleg01.L", "upperleg02.L"):
            M[bi, 1] = 1.0
        elif name in ("lowerleg01.L", "lowerleg02.L"):
            M[bi, 4] = 1.0
        elif name == "foot.L":
            M[bi, 7] = 1.0
        elif name.startswith("toe") and name.endswith(".L"):
            M[bi, 10] = 1.0
        elif name in ("upperleg01.R", "upperleg02.R"):
            M[bi, 2] = 1.0
        elif name in ("lowerleg01.R", "lowerleg02.R"):
            M[bi, 5] = 1.0
        elif name == "foot.R":
            M[bi, 8] = 1.0
        elif name.startswith("toe") and name.endswith(".R"):
            M[bi, 11] = 1.0
        else:
            M[bi, 0] = 1.0
    return M


def _pack_top4_weights(dense_w):
    n = len(dense_w)
    joints = np.zeros((n, 4), dtype=np.uint16)
    weights = np.zeros((n, 4), dtype=np.float32)
    order = np.argsort(-dense_w, axis=1)[:, :4]
    top_w = np.take_along_axis(dense_w, order, axis=1)
    top_w = np.where(top_w > 1e-5, top_w, 0.0)
    sums = np.maximum(top_w.sum(axis=1, keepdims=True), 1e-8)
    top_w /= sums
    joints[:] = order.astype(np.uint16)
    weights[:] = top_w.astype(np.float32)
    return joints, weights


def _smooth_normals(positions, faces):
    verts = np.asarray(positions, dtype=np.float64)
    tris = np.asarray(faces, dtype=np.int64).reshape(-1, 3)
    normals = np.zeros_like(verts)
    v0, v1, v2 = verts[tris[:, 0]], verts[tris[:, 1]], verts[tris[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    for k in range(3):
        np.add.at(normals, tris[:, k], fn)
    lens = np.linalg.norm(normals, axis=1, keepdims=True)
    normals = np.where(lens > 1e-12, normals / np.maximum(lens, 1e-12), np.array([0.0, 1.0, 0.0]))
    return normals.astype("<f4")


def _compact_mesh(verts, faces, joints, weights):
    uniq, inv = np.unique(faces.reshape(-1), return_inverse=True)
    v_sub = verts[uniq].astype("<f4")
    f_sub = inv.reshape(-1, 3).astype(np.int32)
    return dict(
        verts=v_sub,
        faces=f_sub,
        normals=_smooth_normals(v_sub, f_sub),
        joints=joints[uniq].astype("<u2"),
        weights=weights[uniq].astype("<f4"),
    )


def build_anny_body(bind):
    """Fit Anny (Apache-2.0) female athletic build to the 22-joint bind skeleton, trim feet for skates."""
    bind = np.asarray(bind, dtype=np.float64)
    model = anny.Anny(rig="anny", topology="anny", skinning_method="lbs", pose_parameterization="local-ref")
    R_a2b = torch.tensor([[1.0, 0.0, 0.0], [0.0, 0.0, 1.0], [0.0, -1.0, 0.0]], dtype=torch.float64)

    # Fit Anny to key anatomical joints (hips, knees, ankles, shoulders, elbows, wrists, head, neck)
    # while keeping spine upright & natural
    match_spec = [
        (1, "upperleg01.L", 2.0), (2, "upperleg01.R", 2.0),
        (4, "lowerleg01.L", 3.2), (5, "lowerleg01.R", 3.2),
        (7, "foot.L", 4.5), (8, "foot.R", 4.5),
        (12, "neck01", 1.5), (15, "head", 3.5),
        (13, "clavicle.L", 0.6), (14, "clavicle.R", 0.6),
        (16, "upperarm01.L", 3.0), (17, "upperarm01.R", 3.0),
        (18, "lowerarm01.L", 3.5), (19, "lowerarm01.R", 3.5),
        (20, "wrist.L", 4.5), (21, "wrist.R", 4.5),
    ]
    smpl_ids = [s for s, _, _ in match_spec]
    anny_ids = [model.bone_labels.index(a) for _, a, _ in match_spec]
    w_match = torch.tensor([w for _, _, w in match_spec], dtype=torch.float64)[:, None]
    targets = torch.tensor(bind[smpl_ids], dtype=torch.float64)

    rotvecs = torch.zeros((1, model.bone_count, 3), dtype=torch.float64, requires_grad=True)
    root_trans = torch.tensor([0.0, -0.04, 0.0], dtype=torch.float64, requires_grad=True)
    height_p = torch.tensor([0.52], dtype=torch.float64, requires_grad=True)
    prop_p = torch.tensor([0.50], dtype=torch.float64, requires_grad=True)

    # Only allow natural body/limb posing (keep toes/fingers/eyes/mouth in clean neutral rest)
    active_pose_names = {
        "root", "spine05", "spine04", "spine03", "spine02", "spine01",
        "neck01", "neck02", "neck03", "head",
        "clavicle.L", "shoulder01.L", "upperarm01.L", "upperarm02.L", "lowerarm01.L", "lowerarm02.L", "wrist.L",
        "clavicle.R", "shoulder01.R", "upperarm01.R", "upperarm02.R", "lowerarm01.R", "lowerarm02.R", "wrist.R",
        "pelvis.L", "upperleg01.L", "upperleg02.L", "lowerleg01.L", "lowerleg02.L",
        "pelvis.R", "upperleg01.R", "upperleg02.R", "lowerleg01.R", "lowerleg02.R",
    }
    pose_mask = torch.tensor(
        [1.0 if lbl in active_pose_names else 0.0 for lbl in model.bone_labels],
        dtype=torch.float64,
    )[None, :, None]

    # Relaxed graceful hand pose (slight gentle finger curl on metacarpal/finger joints)
    finger_bias = torch.zeros((1, model.bone_count, 3), dtype=torch.float64)
    for bi, lbl in enumerate(model.bone_labels):
        if lbl.startswith("finger") and "-1." in lbl and not lbl.startswith("finger1"):
            finger_bias[0, bi, 0] = 0.14
        elif lbl.startswith("finger") and "-2." in lbl and not lbl.startswith("finger1"):
            finger_bias[0, bi, 0] = 0.22
        elif lbl.startswith("finger") and "-3." in lbl and not lbl.startswith("finger1"):
            finger_bias[0, bi, 0] = 0.16

    opt = torch.optim.Adam([rotvecs, root_trans, height_p, prop_p], lr=0.03)
    for _ in range(320):
        opt.zero_grad()
        rv = rotvecs * pose_mask + finger_bias
        R_mats = roma.rotvec_to_rotmat(rv)
        pose = torch.eye(4, dtype=torch.float64).view(1, 1, 4, 4).repeat(1, model.bone_count, 1, 1)
        pose[:, :, :3, :3] = R_mats
        phen = {
            "gender": torch.tensor([1.0], dtype=torch.float64),
            "age": torch.tensor([0.46], dtype=torch.float64),
            "muscle": torch.tensor([0.54], dtype=torch.float64),
            "weight": torch.tensor([0.28], dtype=torch.float64),
            "height": torch.clamp(height_p, 0.30, 0.78),
            "proportions": torch.clamp(prop_p, 0.35, 0.65),
        }
        out = model(pose_parameters=pose, phenotype_kwargs=phen)
        bp = out["bone_poses"][0, anny_ids, :3, 3]
        bp_b = bp @ R_a2b.T + root_trans
        loss_pos = torch.mean(w_match * (bp_b - targets) ** 2)
        loss_reg = 0.0025 * torch.mean((rotvecs * pose_mask) ** 2)
        loss_root = 0.08 * torch.sum(rotvecs[:, 0, :] ** 2)
        loss = loss_pos + loss_reg + loss_root
        loss.backward()
        opt.step()

    with torch.no_grad():
        rv = rotvecs * pose_mask + finger_bias
        R_mats = roma.rotvec_to_rotmat(rv)
        pose = torch.eye(4, dtype=torch.float64).view(1, 1, 4, 4).repeat(1, model.bone_count, 1, 1)
        pose[:, :, :3, :3] = R_mats
        phen = {
            "gender": torch.tensor([1.0], dtype=torch.float64),
            "age": torch.tensor([0.46], dtype=torch.float64),
            "muscle": torch.tensor([0.54], dtype=torch.float64),
            "weight": torch.tensor([0.28], dtype=torch.float64),
            "height": torch.clamp(height_p, 0.30, 0.78),
            "proportions": torch.clamp(prop_p, 0.35, 0.65),
        }
        out = model(pose_parameters=pose, phenotype_kwargs=phen)
        verts_b = (out["vertices"][0] @ R_a2b.T + root_trans).numpy()
        faces_all = model.faces.numpy().astype(np.int32)

    # Remove the hidden inner mouth pouch component (keep continuous body + filled orbital eye globes)
    mesh = trimesh.Trimesh(vertices=verts_b, faces=faces_all, process=False)
    # Identify components by vertex count: body ~13348, eyes 72 each, mouth pouch ~226
    cc = trimesh.graph.connected_components(mesh.edges, min_len=1)
    keep_v = np.zeros(len(verts_b), dtype=bool)
    for comp in cc:
        if len(comp) > 1000 or len(comp) == 72:
            keep_v[comp] = True

    # Build 104-bone dense weights -> 22-joint weights
    vbi = model.vertex_bone_indices.numpy()
    vbw = model.vertex_bone_weights.numpy()
    bone_map = _build_bone_map(model.bone_labels)
    dense_22 = np.zeros((len(verts_b), 22), dtype=np.float64)
    for k in range(vbi.shape[1]):
        dense_22 += vbw[:, k:k + 1] * bone_map[vbi[:, k]]
    dense_22 /= np.maximum(dense_22.sum(axis=1, keepdims=True), 1e-8)

    # Tuck/trim bare feet cleanly inside the skate boot collar so toes never protrude through skates
    foot_weight = dense_22[:, 7] + dense_22[:, 8] + dense_22[:, 10] + dense_22[:, 11]
    # Keep shins down to ankle level (~y >= ankle_y - 0.018), remove toe/foot mesh below boot collar
    ankle_y_cut = min(bind[7, 1], bind[8, 1]) - 0.015
    in_foot = (foot_weight > 0.38) | ((verts_b[:, 1] < ankle_y_cut) & ((dense_22[:, 4] + dense_22[:, 5] + foot_weight) > 0.5))
    # Gently taper ankle vertices near cut edge slightly inward so ankle sits inside boot collar cleanly
    near_cut = (verts_b[:, 1] < min(bind[7, 1], bind[8, 1]) + 0.035) & ((dense_22[:, 4] + dense_22[:, 5] + foot_weight) > 0.5)
    for side_j, ankle_pos in [(7, bind[7]), (8, bind[8])]:
        side_mask = near_cut & ((dense_22[:, side_j] + dense_22[:, side_j - 3] + dense_22[:, side_j + 3]) > 0.5)
        if np.any(side_mask):
            rel = verts_b[side_mask] - ankle_pos
            rel[:, 0] *= 0.90
            rel[:, 2] *= 0.90
            verts_b[side_mask] = ankle_pos + rel

    valid_face = keep_v[faces_all].all(axis=1) & (in_foot[faces_all].sum(axis=1) == 0)
    faces_clean = faces_all[valid_face]

    # Cap any open ankle boundary loops cleanly so the body remains watertight even if skates are hidden
    directed = set((int(f[k]), int(f[(k + 1) % 3])) for f in faces_clean for k in range(3))
    boundary_edges = [(v, u) for (u, v) in directed if (v, u) not in directed]
    if boundary_edges:
        next_map = {}
        for u, v in boundary_edges:
            next_map.setdefault(u, []).append(v)
        visited = set()
        extra_verts, extra_w, extra_faces = [], [], []
        base_v = len(verts_b)
        for start_u, _ in boundary_edges:
            if start_u in visited:
                continue
            loop = []
            cur = start_u
            while cur not in visited:
                visited.add(cur)
                loop.append(cur)
                nxts = [n for n in next_map.get(cur, []) if n not in visited]
                if not nxts:
                    break
                cur = nxts[0]
            if len(loop) >= 3:
                c_idx = base_v + len(extra_verts)
                extra_verts.append(verts_b[loop].mean(axis=0))
                w_mean = dense_22[loop].mean(axis=0)
                w_mean /= max(w_mean.sum(), 1e-8)
                extra_w.append(w_mean)
                for k in range(len(loop)):
                    u_i, v_i = loop[k], loop[(k + 1) % len(loop)]
                    extra_faces.append((u_i, v_i, c_idx))
        if extra_verts:
            verts_b = np.vstack([verts_b, np.asarray(extra_verts, dtype=np.float64)])
            dense_22 = np.vstack([dense_22, np.asarray(extra_w, dtype=np.float64)])
            faces_clean = np.vstack([faces_clean, np.asarray(extra_faces, dtype=np.int32)])

    j_idx, w_val = _pack_top4_weights(dense_22)
    return _compact_mesh(verts_b, faces_clean, j_idx, w_val)


def _subdivide_cc_simple(verts, quads, levels=1):
    """Minimal Catmull-Clark quad subdivision for sculpted competition skate boots."""
    verts = np.asarray(verts, dtype=np.float64)
    quads = np.asarray(quads, dtype=np.int32)
    for _ in range(levels):
        nv, nf = len(verts), len(quads)
        face_pts = verts[quads].mean(axis=1)
        edge_faces = {}
        for fi, q in enumerate(quads):
            for k in range(4):
                u, v = int(q[k]), int(q[(k + 1) % 4])
                edge_faces.setdefault((u, v) if u < v else (v, u), []).append(fi)
        edge_keys = list(edge_faces.keys())
        e_map = {k: i for i, k in enumerate(edge_keys)}
        edge_pts = np.zeros((len(edge_keys), 3), dtype=np.float64)
        v_faces = [[] for _ in range(nv)]
        v_edges = [[] for _ in range(nv)]
        for fi, q in enumerate(quads):
            for k in range(4):
                v_faces[int(q[k])].append(fi)
        for ei, (u, v) in enumerate(edge_keys):
            fl = edge_faces[(u, v)]
            v_edges[u].append(ei)
            v_edges[v].append(ei)
            edge_pts[ei] = 0.25 * (verts[u] + verts[v] + face_pts[fl[0]] + face_pts[fl[1]])
        new_v = np.zeros_like(verts)
        for vi in range(nv):
            fl, el = v_faces[vi], v_edges[vi]
            n = float(len(fl))
            q_avg = face_pts[fl].mean(axis=0)
            r_avg = np.mean([0.5 * (verts[edge_keys[e][0]] + verts[edge_keys[e][1]]) for e in el], axis=0)
            new_v[vi] = (q_avg + 2.0 * r_avg + (n - 3.0) * verts[vi]) / n
        verts = np.concatenate([new_v, face_pts, edge_pts], axis=0)
        f_off, e_off = nv, nv + nf
        nq = np.empty((nf * 4, 4), dtype=np.int32)
        for fi, q in enumerate(quads):
            a, b, c, d = int(q[0]), int(q[1]), int(q[2]), int(q[3])
            eab = e_off + e_map[(a, b) if a < b else (b, a)]
            ebc = e_off + e_map[(b, c) if b < c else (c, b)]
            ecd = e_off + e_map[(c, d) if c < d else (d, c)]
            eda = e_off + e_map[(d, a) if d < a else (a, d)]
            fp = f_off + fi
            base = fi * 4
            nq[base:base + 4] = [(a, eab, fp, eda), (eab, b, ebc, fp), (fp, ebc, c, ecd), (eda, fp, ecd, d)]
        quads = nq
    return verts, quads


def build_competition_boot(spec=None):
    """Build smooth sculpted skate boot upper & sole/heel matching blade_mesh mounts.

    When `spec` is None, builds the default Okada-reference boot. Otherwise `spec` may provide
    measured skate-local dimensions (`length`, `half_width`, `z_rear_mount`, `z_front_mount`,
    `z_sole_top`, `z_top`, `cuff_y_shift`) so the sole sits flush on the chrome mounting plates
    and the boot collar wraps cleanly around the skater's ankle.
    """
    base_stations = [
        (0.002, 0.018, 0.068, 0.195, 0.000),
        (0.014, 0.032, 0.068, 0.214, 0.004),
        (0.040, 0.038, 0.068, 0.218, 0.006),
        (0.068, 0.039, 0.069, 0.212, 0.007),
        (0.092, 0.040, 0.068, 0.172, 0.006),
        (0.122, 0.042, 0.063, 0.138, 0.005),
        (0.156, 0.043, 0.059, 0.114, 0.003),
        (0.188, 0.040, 0.058, 0.098, 0.001),
        (0.212, 0.032, 0.059, 0.086, 0.000),
        (0.225, 0.016, 0.061, 0.075, 0.000),
    ]
    base_sole_stations = [
        (0.000, 0.024, 0.040, 0.070),
        (0.028, 0.033, 0.040, 0.070),
        (0.056, 0.033, 0.040, 0.070),
        (0.072, 0.029, 0.062, 0.071),
        (0.110, 0.035, 0.060, 0.070),
        (0.145, 0.043, 0.053, 0.063),
        (0.188, 0.040, 0.053, 0.062),
        (0.220, 0.029, 0.053, 0.062),
        (0.228, 0.015, 0.054, 0.062),
    ]
    if spec is None:
        sx = sy_up = sy_so = 1.0
        cuff_y_shift = 0.0
        stations = base_stations
        sole_stations = base_sole_stations
    else:
        sx = float(spec.get("length", 0.2268)) / 0.2268
        sy_so = float(spec.get("half_width", 0.0435)) / 0.0435
        sy_up = min(sy_so, 1.12)
        z_rear = float(spec.get("z_rear_mount", 0.040))
        z_front = float(spec.get("z_front_mount", 0.053))
        z_heel_top = max(float(spec.get("z_sole_top", 0.068)) - 0.002, z_rear + 0.020)
        z_fore_top = z_front + 0.012
        z_top = float(spec.get("z_top", 0.218))
        cuff_y_shift = float(spec.get("cuff_y_shift", 0.0))

        sole_stations = []
        for x, yw, zb, zt in base_sole_stations:
            if x <= 0.056:
                zb_n, zt_n = z_rear, z_heel_top
            elif x <= 0.080:
                zb_n, zt_n = max(z_rear, z_front) + 0.011, z_heel_top + 0.001
            elif x <= 0.120:
                zb_n, zt_n = max(z_rear, z_front) + 0.008, z_heel_top
            else:
                zb_n, zt_n = z_front, z_fore_top + (0.001 if x <= 0.150 else 0.0)
            sole_stations.append((x * sx, yw * sy_so, zb_n, zt_n))

        zb_heel_up = z_heel_top - 0.004
        zb_fore_up = z_fore_top - 0.004
        h_span = max(z_top - zb_heel_up, 0.08)
        stations = []
        for x, yw, zb, zt, ridge in base_stations:
            t_fore = float(np.clip((x - 0.092) / (0.156 - 0.092), 0.0, 1.0))
            zb_n = zb_heel_up * (1.0 - t_fore) + zb_fore_up * t_fore
            h_frac = (zt - zb) / (0.218 - 0.068)
            zt_n = zb_n + h_frac * h_span
            stations.append((x * sx, yw * sy_up, zb_n, zt_n, ridge))

    n_ang = 16
    th = np.linspace(0, 2 * np.pi, n_ang, endpoint=False)
    verts, quads = [], []
    rings = []
    for x, yw, zb, zt, ridge in stations:
        zc, zr = 0.5 * (zb + zt), 0.5 * (zt - zb)
        t_x = float(np.clip((0.155 * sx - x) / (0.085 * sx), 0.0, 1.0))
        u_x = t_x * t_x * (3.0 - 2.0 * t_x)
        ring = []
        for a in th:
            ca, sa = np.cos(a), np.sin(a)
            y_scale = 1.0 - 0.18 * max(0.0, ca) ** 1.5
            cuff_flare = 0.0035 if (0.014 * sx <= x <= 0.070 * sx and ca > 0.7) else 0.0
            pz = (zb + zr * (1.0 + ca) * 0.65) if ca < 0 else (zc + zr * (ca ** 0.85) + ridge * (ca ** 4))
            u_z = float(np.clip((pz - zb) / max(zt - zb, 0.01), 0.0, 1.0))
            y_off = cuff_y_shift * (u_z ** 0.6) * u_x if cuff_y_shift else 0.0
            py = (yw * y_scale + cuff_flare) * sa + y_off
            ring.append(len(verts))
            verts.append([x, py, pz])
        rings.append(ring)
    for ri in range(len(rings) - 1):
        r0, r1 = rings[ri], rings[ri + 1]
        for ai in range(n_ang):
            an = (ai + 1) % n_ang
            quads.append((r0[ai], r1[ai], r1[an], r0[an]))
    r = rings[0]
    quads.extend([(r[15], r[0], r[1], r[2]), (r[15], r[2], r[3], r[14]), (r[14], r[3], r[4], r[13]),
                  (r[13], r[4], r[5], r[12]), (r[12], r[5], r[6], r[11]), (r[11], r[6], r[7], r[10]), (r[10], r[7], r[8], r[9])])
    r = rings[-1]
    quads.extend([(r[2], r[1], r[0], r[15]), (r[14], r[3], r[2], r[15]), (r[13], r[4], r[3], r[14]),
                  (r[12], r[5], r[4], r[13]), (r[11], r[6], r[5], r[12]), (r[10], r[7], r[6], r[11]), (r[9], r[8], r[7], r[10])])
    up_v, up_q = _subdivide_cc_simple(verts, quads, levels=1)
    up_t = np.concatenate([up_q[:, [0, 1, 2]], up_q[:, [0, 2, 3]]], axis=0)

    s_verts, s_quads, s_rings = [], [], []
    for x, yw, zb, zt in sole_stations:
        zc, zr = 0.5 * (zb + zt), 0.5 * (zt - zb)
        ring = []
        for a in th:
            ca, sa = np.cos(a), np.sin(a)
            ring.append(len(s_verts))
            s_verts.append([x, yw * np.sign(sa) * (abs(sa) ** 0.72), zc + zr * np.sign(ca) * (abs(ca) ** 0.65)])
        s_rings.append(ring)
    for ri in range(len(s_rings) - 1):
        r0, r1 = s_rings[ri], s_rings[ri + 1]
        for ai in range(n_ang):
            an = (ai + 1) % n_ang
            s_quads.append((r0[ai], r1[ai], r1[an], r0[an]))
    r = s_rings[0]
    s_quads.extend([(r[15], r[0], r[1], r[2]), (r[15], r[2], r[3], r[14]), (r[14], r[3], r[4], r[13]),
                    (r[13], r[4], r[5], r[12]), (r[12], r[5], r[6], r[11]), (r[11], r[6], r[7], r[10]), (r[10], r[7], r[8], r[9])])
    r = s_rings[-1]
    s_quads.extend([(r[2], r[1], r[0], r[15]), (r[14], r[3], r[2], r[15]), (r[13], r[4], r[3], r[14]),
                    (r[12], r[5], r[4], r[13]), (r[11], r[6], r[5], r[12]), (r[10], r[7], r[6], r[11]), (r[9], r[8], r[7], r[10])])
    so_v, so_q = _subdivide_cc_simple(s_verts, s_quads, levels=1)
    so_t = np.concatenate([so_q[:, [0, 1, 2]], so_q[:, [0, 2, 3]]], axis=0)

    return (
        dict(verts=up_v.astype("<f4"), faces=up_t.astype(np.int32), normals=_smooth_normals(up_v, up_t)),
        dict(verts=so_v.astype("<f4"), faces=so_t.astype(np.int32), normals=_smooth_normals(so_v, so_t)),
    )
