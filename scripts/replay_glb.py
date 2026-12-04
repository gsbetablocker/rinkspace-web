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

    def array(self, values, dtype="<f4"):
        array = np.ascontiguousarray(values, dtype=dtype)
        if not np.isfinite(array).all():
            raise ValueError("Cannot encode non-finite values")
        flat = array.reshape(len(array), -1)
        self.data.extend(b"\0" * (-len(self.data) % 4))
        view = dict(buffer=0, byteOffset=len(self.data), byteLength=array.nbytes)
        self.data.extend(array.tobytes())
        views, accessors = self.doc["bufferViews"], self.doc["accessors"]
        views.append(view)
        info = dict(bufferView=len(views)-1, componentType=5123 if dtype=="<u2" else 5126,
                    count=len(array), type={1:"SCALAR",3:"VEC3",4:"VEC4",16:"MAT4"}[flat.shape[1]])
        if flat.shape[1] != 16:
            info.update(min=flat.min(0).tolist(), max=flat.max(0).tolist())
        accessors.append(info)
        return len(accessors)-1

    def mesh(self, positions, material, mode=4, normals=None):
        attrs = {"POSITION": self.array(positions)}
        if normals is not None:
            attrs["NORMAL"] = self.array(normals)
        meshes = self.doc["meshes"]
        meshes.append({"primitives": [dict(attributes=attrs, material=material, mode=mode)]})
        return len(meshes)-1

    def finish(self):
        self.doc["buffers"] = [{"byteLength": len(self.data)}]
        desc = json.dumps(self.doc, separators=(",", ":")).encode()
        desc += b" " * (-len(desc) % 4)
        return (struct.pack("<4sII", b"glTF", 2, 28+len(desc)+len(self.data))
                + struct.pack("<I4s", len(desc), b"JSON") + desc
                + struct.pack("<I4s", len(self.data), b"BIN\0") + self.data)


def material(rgb):
    return {"pbrMetallicRoughness": {"baseColorFactor": [*rgb, 1], "metallicFactor": 0,
                                     "roughnessFactor": .8}, "doubleSided": True}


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
