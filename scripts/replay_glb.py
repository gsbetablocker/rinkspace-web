"""Small glTF 2.0 writer for the static replay exporter (metres, Y up)."""
import json
import struct

import numpy as np
from scipy.spatial.transform import Rotation


class Glb:
    def __init__(self):
        self.data = bytearray()
        self.doc = dict(asset={"version": "2.0", "generator": "RinkSpace web replay"},
                        buffers=[], bufferViews=[], accessors=[], nodes=[], meshes=[],
                        scenes=[{"nodes": []}], scene=0)
        self.roots = self.doc["scenes"][0]["nodes"]

    def node(self, name, parent=None, **fields):
        index = len(self.doc["nodes"])
        self.doc["nodes"].append(dict(name=name, **fields))
        children = self.roots if parent is None else self.doc["nodes"][parent].setdefault("children", [])
        children.append(index)
        return index

    def array(self, values, dtype="<f4", target=None):
        array = np.ascontiguousarray(values, dtype=dtype)
        if dtype != "<u2" and dtype != "<u4" and not np.isfinite(array).all():
            raise ValueError("Cannot encode non-finite values")
        flat = array.reshape(len(array), -1)
        self.data.extend(b"\0" * (-len(self.data) % 4))
        view = dict(buffer=0, byteOffset=len(self.data), byteLength=array.nbytes)
        if target is not None:
            view["target"] = target
        self.data.extend(array.tobytes())
        views, accessors = self.doc["bufferViews"], self.doc["accessors"]
        views.append(view)
        ctype = {"<u2": 5123, "<u4": 5125}.get(dtype, 5126)
        vtype = {1: "SCALAR", 3: "VEC3", 4: "VEC4", 16: "MAT4"}[flat.shape[1]]
        info = dict(bufferView=len(views)-1, componentType=ctype, count=len(array), type=vtype)
        if flat.shape[1] != 16:
            mn, mx = flat.min(0), flat.max(0)
            info.update(min=mn.tolist() if flat.shape[1] > 1 else [mn.item()],
                        max=mx.tolist() if flat.shape[1] > 1 else [mx.item()])
        accessors.append(info)
        return len(accessors)-1

    def mesh(self, positions, material, mode=4, normals=None):
        attrs = {"POSITION": self.array(positions)}
        if normals is not None:
            attrs["NORMAL"] = self.array(normals)
        meshes = self.doc["meshes"]
        meshes.append({"primitives": [dict(attributes=attrs, material=material, mode=mode)]})
        return len(meshes)-1

    def indexed_mesh(self, positions, indices, material, normals=None, joints=None, weights=None):
        attrs = {"POSITION": self.array(positions, "<f4", target=34962)}
        if normals is None:
            normals = smooth_normals(positions, indices)
        attrs["NORMAL"] = self.array(normals, "<f4", target=34962)
        if joints is not None:
            attrs["JOINTS_0"] = self.array(joints, "<u2", target=34962)
        if weights is not None:
            attrs["WEIGHTS_0"] = self.array(weights, "<f4", target=34962)
        idx_flat = np.asarray(indices).reshape(-1)
        idx_dtype = "<u2" if len(positions) < 65535 else "<u4"
        prim = dict(attributes=attrs, indices=self.array(idx_flat, idx_dtype, target=34963),
                    material=material, mode=4)
        meshes = self.doc["meshes"]
        meshes.append({"primitives": [prim]})
        return len(meshes)-1

    def finish(self):
        self.doc["buffers"] = [{"byteLength": len(self.data)}]
        desc = json.dumps(self.doc, separators=(",", ":")).encode()
        desc += b" " * (-len(desc) % 4)
        return (struct.pack("<4sII", b"glTF", 2, 28+len(desc)+len(self.data))
                + struct.pack("<I4s", len(desc), b"JSON") + desc
                + struct.pack("<I4s", len(self.data), b"BIN\0") + self.data)


def material(rgb, roughness=.8, metallic=0.0, alpha=1.0, double_sided=True):
    mat = {
        "pbrMetallicRoughness": {
            "baseColorFactor": [*rgb, alpha],
            "metallicFactor": metallic,
            "roughnessFactor": roughness,
        },
        "doubleSided": double_sided,
    }
    if alpha < 1.0:
        mat["alphaMode"] = "BLEND"
    return mat


def smooth_normals(positions, faces):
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


def sphere():
    """Original unit surface reused for neutral body segments and boot shells."""
    lat = np.linspace(-np.pi/2, np.pi/2, 11)
    lon = np.linspace(0, 2*np.pi, 17)
    rings = np.stack(np.broadcast_arrays(np.cos(lat[:,None])*np.cos(lon),
                                         np.sin(lat[:,None]), np.cos(lat[:,None])*np.sin(lon)), -1)
    a,b,c,d = rings[:-1,:-1], rings[1:,:-1], rings[1:,1:], rings[:-1,1:]
    return np.stack([a,b,c,a,c,d], axis=2).reshape(-1,3)


def segment(glb, name, parent, mesh, a, b, radius, depth=None):
    direction = np.asarray(b)-a
    length = np.linalg.norm(direction)
    rotation, _ = Rotation.align_vectors([direction/length], [[0,1,0]])
    return glb.node(name, parent, mesh=mesh, translation=((np.asarray(a)+b)/2).tolist(),
                    rotation=rotation.as_quat().tolist(), scale=[radius,length*.55,depth or radius])
