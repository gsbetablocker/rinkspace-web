"""Export the registered Okada short programme. Run with --help for input and output paths."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.spatial.transform import Rotation

from replay_glb import Glb, material, segment, sphere


SITE = Path(__file__).resolve().parents[1] / "dist"
PROGRAM = "okada-mei-ankara-2026-sp"
JOINTS = ("pelvis left_hip right_hip spine1 left_knee right_knee spine2 left_ankle right_ankle "
          "chest left_foot right_foot neck left_collar right_collar head left_shoulder right_shoulder "
          "left_elbow right_elbow left_wrist right_wrist").split()
PARENTS = [-1,0,0,0,1,2,3,4,5,6,7,8,9,9,9,12,13,14,16,17,18,19]
Z_TO_Y = [-2**-.5, 0, 0, 2**-.5]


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


def add_torso(g, nodes, offsets):
    """Smooth original jacket with rings weighted along the solved spinal chain."""
    spine = [0,3,6,9]
    centers = np.cumsum(np.asarray(offsets)[spine], axis=0)
    levels = [(-.09,.11,.078),(-.045,.134,.087),(.035,.127,.087),(.105,.104,.074),
              (.16,.112,.079),(.235,.14,.087),(.30,.163,.087),(.345,.151,.074),(.37,.056,.056)]
    angles = np.linspace(0,2*np.pi,21)
    rings, weights = [], []
    for height,width,depth in levels:
        y = height * centers[-1,1] / .26
        center = [np.interp(y,centers[:,1],centers[:,i]) for i in range(3)]
        rings.append(np.stack([center[0]+width*np.cos(angles),np.full_like(angles,y),
                               center[2]+depth*np.sin(angles)],axis=-1))
        weights.append(np.interp(y,centers[:,1],range(4)))
    coords = np.asarray(rings)
    rows, cols = np.indices((len(levels)-1,len(angles)-1))
    ri = np.stack([rows,rows+1,rows+1,rows,rows+1,rows],axis=-1).ravel()
    ci = np.stack([cols,cols,cols+1,cols,cols+1,cols+1],axis=-1).ravel()
    positions = coords[ri,ci]
    normals = np.stack([np.cos(angles[ci]),np.zeros(len(ci)),1.55*np.sin(angles[ci])],axis=-1)
    normals /= np.linalg.norm(normals,axis=1)[:,None]
    fraction = np.asarray(weights)[ri]
    joints = np.zeros((len(ri),4),dtype=np.uint16)
    joints[:,0] = np.floor(fraction)
    joints[:,1] = np.minimum(joints[:,0]+1,3)
    influence = np.zeros((len(ri),4))
    influence[:,1] = fraction-joints[:,0]
    influence[:,0] = 1-influence[:,1]
    mesh = g.mesh(positions,1,normals=normals)
    attr = g.doc["meshes"][mesh]["primitives"][0]["attributes"]
    attr.update(JOINTS_0=g.array(joints,"<u2"),WEIGHTS_0=g.array(influence))
    inverse = np.repeat(np.eye(4)[None],4,axis=0)
    inverse[:,:3,3] = -centers
    g.doc["skins"] = [dict(joints=[nodes[j] for j in spine],
                           inverseBindMatrices=g.array(inverse.transpose(0,2,1).reshape(4,16)))]
    g.node("body_jacket",mesh=mesh,skin=0)


def add_appearance(g, nodes, offsets, shoe_nodes, local_edges):
    g.doc["materials"] = [material(c) for c in [(0.035,.17,.37),(.09,.44,.60),
                                                 (.75,.56,.43),(.10,.16,.24),(.38,.55,.68)]]
    unit = sphere()
    meshes = [g.mesh(unit, i, normals=unit) for i in range(5)]
    radii = {4:.065,5:.065,7:.047,8:.047,12:.052,15:.046,16:.059,17:.059,
             18:.044,19:.044,20:.036,21:.036}
    # Each segment has its own rigid joint transform. No external model surfaces are used.
    for j, width in radii.items():
        m = 1 if j in (3,6,9,12,13,14,16,17,18,19) else 2 if j in (15,20,21) else 0
        segment(g, "body_"+JOINTS[j], nodes[PARENTS[j]], meshes[m], np.zeros(3), offsets[j], width)
    add_torso(g,nodes,offsets)
    g.node("body_head", nodes[15], mesh=meshes[2], translation=[0,.063,.014], scale=[.076,.109,.080])
    for j, side in [(20,1),(21,-1)]:
        g.node("body_hand_"+str(j), nodes[j], mesh=meshes[2], translation=[.049*side,0,0],
               scale=[.074,.033,.022])
    for foot, node in enumerate(shoe_nodes):
        edge = local_edges[foot]
        lower, upper = edge.min(0), edge.max(0)
        mid = (lower+upper)/2
        g.node("shell_"+str(foot), node, mesh=meshes[3], translation=[mid[0],mid[1],mid[2]+.075],
               scale=[(upper[0]-lower[0])*.49,.045,.058])
        g.node("cuff_"+str(foot), node, mesh=meshes[3], translation=[mid[0]-.058,mid[1],mid[2]+.122],
               scale=[.054,.046,.073])
        # Extrude a narrow strip above the original runner centreline in shoe-local coordinates.
        raised = edge + [0,0,.014]
        blade = np.stack([edge[:-1],edge[1:],raised[1:],edge[:-1],raised[1:],raised[:-1]], axis=1)
        g.node("steel_"+str(foot), node, mesh=g.mesh(blade.reshape(-1,3),4))


def replay(z, pts, seconds):
    joints = z["native22_world_mid"]
    basis = z["native_body_FK_world_R_mid"]
    root = z["P_world_mid"]
    rotations = np.concatenate([z["Q_world_mid"][:,None],z["local_R_mid"]], axis=1)
    shoe_p, shoe_r = z["skate_origin_world_mid"], z["skate_R_world_mid"]
    edges = z["skate_edge_world_mid"].mean(axis=2)
    local_edges = np.einsum("fji,fvj->fvi",shoe_r[0],edges[0]-shoe_p[0,:,None,:])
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
        node = g.node(name, world)
        shoe_nodes.append(node)
        q = unit_quats(shoe_r[:,k])
        track(node, "rotation", q)
        track(node, "translation", shoe_p[:,k])
        restored = np.einsum("nij,vj->nvi",Rotation.from_quat(q).as_matrix(),local_edges[k])
        np.testing.assert_allclose(restored+shoe_p[:,k,None,:].astype("<f4"),edges[:,k],atol=4e-6,rtol=0)
    add_appearance(g,nodes,offsets,shoe_nodes,local_edges)
    speed = np.linalg.norm(z["P_velocity_world_mps"][:,:2],axis=1)
    g.doc["extras"] = {"pelvisPlanarSpeed": g.array(speed)}
    # The optional analysis payload uses the original rink XYZ axes and source joint order.
    points = np.concatenate([joints,edges[:,:,[0,40,80]].reshape(len(pts),6,3)],axis=1)
    data = points.astype("<f4")
    np.testing.assert_allclose(data,points,atol=2e-6,rtol=0)
    return g.finish(), data, root


def rink(scene_dir, binding):
    info = read(scene_dir/"review_scene.json")
    assert info["scene_values_sha256"] == binding["scene"]["value_sha256"]
    metric = read(scene_dir/"metric_binding.json")
    xyz = np.load(scene_dir/"review_scene.npz")["xyz"] * metric["metres_per_scene_unit"]
    g = Glb()
    g.doc["materials"] = [material((.41,.61,.75)),material((.63,.76,.83))]
    world = g.node("RinkSpace_Z_up", rotation=Z_TO_Y)
    paths = []
    for c in info["cuts"]:
        if c["layer"] not in ("ice","board"):
            continue
        pts = xyz[c["begin"]:c["end"]]
        indices = np.linspace(0,len(pts)-1,min(180,len(pts)),dtype=int)
        points = pts[indices]
        g.node("mark_"+str(len(paths)),world,mesh=g.mesh(points,int(c["layer"]=="board"),mode=3))
        paths.append(points)
    return g.finish(),paths


def poster(path, paths, pelvis):
    image = Image.new("RGB",(960,480),"#f0f6fb")
    draw = ImageDraw.Draw(image)
    def project(line):
        return [(round(480+x*14),round(240-y*14)) for x,y,*_ in line]
    for pts in paths:
        draw.line(project(pts), fill="#b7cddd",width=2)
    draw.line(project(pelvis),fill="#167595",width=3)
    image.save(path,quality=84,method=6)


def runs(values):
    starts = np.flatnonzero(np.r_[True, values[1:] != values[:-1]])
    return [[int(a),int(b),values[a].item()] for a,b in zip(starts,np.r_[starts[1:],len(values)])]


def export(registration, output):
    r = read(registration)
    v = read(r["viewer"])
    variant = next(x for x in v["variants"] if x["id"]==v["default_variant"])
    result = Path(variant["result"])
    if sha(result)!=variant["result_sha256"] or sha(r["parameter"])!=r["sha256"] or variant["parameter_sha256"]!=r["sha256"]:
        raise ValueError("Registered result/parameter SHA-256 mismatch")
    folder = output/PROGRAM/r["sha256"][:12]
    folder.mkdir(parents=True,exist_ok=True)
    programme = registration.parent.parent
    binding = variant["camera_binding"]
    with np.load(result,allow_pickle=False) as z:
        pts = z["source_pts"]
        np.testing.assert_array_equal(pts,z["pts"])
        np.testing.assert_array_equal(z["time_base"],r["source_time_base"])
        assert len(pts)==r["frames"] and np.all(np.diff(pts)==256) and list(pts[[0,-1]])==r["video"]["source_pts"]
        seconds = (pts-pts[0])*r["source_time_base"][0]/r["source_time_base"][1]
        glb,analysis,pelvis = replay(z,pts,seconds)
        flags = {key:runs(z[key]) for key in ("source_lower_body_inferred","source_identity_suspect","source_repair_original_missing")}
        flags["valid"] = runs(z["window_mask"])
        for foot,label in enumerate(("left","right")):
            flags[label+"_contact"] = runs(z["sequence_contact_status"][:,foot])
        shots = runs(z["source_shot_ids"])
    scene, paths = rink(Path(v["scene_root"]),binding)
    replay_file=asset(folder,"replay","glb",glb)
    rink_file=asset(folder,"rink","glb",scene)
    analysis_file=asset(folder,"analysis","bin",analysis.tobytes())
    poster(folder/"poster.webp",paths,pelvis)
    timeline = read(programme/"action_timeline_1119.json")
    assert timeline["scope_pts"]==r["video"]["source_pts"]
    elements = [dict(label=e["official_code"],frame=int(np.searchsorted(pts,e["first_pts"]))) for e in timeline["elements"]]
    manifest=dict(schema="rinkspace.web-replay.v1",programme=PROGRAM,version=r["sha256"][:12],
                  source_result_sha256=variant["result_sha256"],parameter_sha256=r["sha256"],
                  scene_sha256=binding["scene"]["value_sha256"],camera_sha256=binding["state"]["sha256"],
                  status="provisional_reconstruction",metric_scale_verified=False,accuracy_accepted=variant["accuracy_accepted"],
                  clock=dict(first_pts=int(pts[0]),last_pts=int(pts[-1]),step_pts=int(pts[1]-pts[0]),
                             time_base=r["source_time_base"],frames=len(pts),fps=50),
                  axes="Metric rink XYZ, Z up. glTF XYZ = (X, Z, -Y).",
                  joints=JOINTS,parents=PARENTS,shots=shots,elements=elements,flags=flags,
                  replay=replay_file,rink=rink_file,poster="poster.webp",source_url=timeline["source"]["url"],
                  analysis=dict(**analysis_file,dtype="float32-le",shape=list(analysis.shape),
                                points=JOINTS+[side+"_"+point for side in ("left","right") for point in ("runner_rear","runner_mid","runner_front")]))
    write_json(folder/"manifest.json",manifest)
    print(folder)
    print("Frames:",len(pts),"Replay:",len(glb),"Rink:",len(scene),"Analysis:",analysis.nbytes)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("registration",type=Path,help="Programme fit_v11/whole_pose_1122.json")
    parser.add_argument("--output",type=Path,default=SITE/"programs")
    args=parser.parse_args()
    export(args.registration.resolve(),args.output)
