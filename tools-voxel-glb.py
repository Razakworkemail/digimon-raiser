#!/usr/bin/env python3
"""Voxel GLB generator: each opaque V-Pet pixel becomes a column of cubes.
Depth (1-4 voxels per side) grows with distance from the silhouette edge.
Greedy meshing, vertex colours, baked ambient occlusion. Output world/models/<id>.glb
"""
import json, os, struct, sys
import numpy as np
from PIL import Image

ROOT = '/workspace/digimon-raiser'
SRC = os.path.join(ROOT, 'sprites-png')
OUT = os.path.join(ROOT, 'world', 'models')
os.makedirs(OUT, exist_ok=True)

def dist_to_edge(mask):
    H, W = mask.shape
    INF = 1e6
    d = np.where(mask, INF, 0.0)
    # pad with empty border so image border counts as edge
    P = np.zeros((H + 2, W + 2))
    P[1:-1, 1:-1] = d
    for y in range(H + 2):
        for x in range(W + 2):
            if P[y, x] == 0: continue
            best = P[y, x]
            if y > 0:
                best = min(best, P[y-1, x] + 1)
                if x > 0: best = min(best, P[y-1, x-1] + 1.414)
                if x < W + 1: best = min(best, P[y-1, x+1] + 1.414)
            if x > 0: best = min(best, P[y, x-1] + 1)
            P[y, x] = best
    for y in range(H + 1, -1, -1):
        for x in range(W + 1, -1, -1):
            if P[y, x] == 0: continue
            best = P[y, x]
            if y < H + 1:
                best = min(best, P[y+1, x] + 1)
                if x > 0: best = min(best, P[y+1, x-1] + 1.414)
                if x < W + 1: best = min(best, P[y+1, x+1] + 1.414)
            if x < W + 1: best = min(best, P[y, x+1] + 1)
            P[y, x] = best
    return P[1:-1, 1:-1]

def build(path):
    im = Image.open(path).convert('RGBA')
    a = np.array(im)
    H, W = a.shape[:2]
    mask = a[..., 3] > 96
    opaque = a[mask][:, :3]
    if len(opaque) and len(np.unique(opaque.reshape(-1, 3), axis=0)) > 6:
        q = Image.fromarray(a[..., :3]).quantize(colors=6, method=Image.Quantize.MEDIANCUT).convert('RGB')
        a[..., :3] = np.array(q)
    if not mask.any():
        mask[:] = True
    d = dist_to_edge(mask)
    # half-depth 1..4 voxels
    half = np.clip(np.round(1 + (d - 1) * 1.6).astype(int), 1, 7)  # thicker centre, tapered edges
    D = 14  # z layers, centre at 7
    occ = np.zeros((W, H, D), dtype=bool)   # x, y(up), z
    col = np.zeros((W, H, 3), dtype=np.float32)
    for py in range(H):
        for px in range(W):
            if not mask[py, px]: continue
            x = px; y = H - 1 - py
            h = int(half[py, px])
            occ[x, y, 7 - h:7 + h] = True
            col[x, y] = a[py, px, :3] / 255.0
    return occ, col

# face definitions: (axis, sign) ; axes 0=x 1=y 2=z
FACES = [(0, 1), (0, -1), (1, 1), (1, -1), (2, 1), (2, -1)]

def greedy(occ, col):
    dims = occ.shape
    positions, normals, colors, indices = [], [], [], []
    def occupied(x, y, z):
        if x < 0 or y < 0 or z < 0 or x >= dims[0] or y >= dims[1] or z >= dims[2]:
            return False
        return occ[x, y, z]
    for axis, sign in FACES:
        u, v = [i for i in range(3) if i != axis]
        for s in range(dims[axis]):
            # collect face mask for this slice: key = (colour, ao)
            cells = {}
            for iu in range(dims[u]):
                for iv in range(dims[v]):
                    c = [0, 0, 0]; c[axis] = s; c[u] = iu; c[v] = iv
                    if not occ[tuple(c)]: continue
                    n = list(c); n[axis] += sign
                    if occupied(*n): continue
                    # AO: count occupied neighbours around the outside cell in the face plane
                    # simple baked shading: top lit, sides mid, bottom dark; plus AO from neighbours around the face
                    shade = {(0, 1): 0.84, (0, -1): 0.84, (1, 1): 1.0, (1, -1): 0.62, (2, 1): 0.96, (2, -1): 0.72}[(axis, sign)]
                    occ_n = 0
                    for du in (-1, 0, 1):
                        for dv in (-1, 0, 1):
                            if du == 0 and dv == 0: continue
                            q = list(n); q[u] += du; q[v] += dv
                            if occupied(*q): occ_n += 1
                    shade *= 1.0 - 0.035 * occ_n
                    key = (tuple(np.round(col[c[0], c[1]] * shade, 3)),)
                    cells[(iu, iv)] = key
            # greedy merge
            done = set()
            for iv in range(dims[v]):
                for iu in range(dims[u]):
                    if (iu, iv) not in cells or (iu, iv) in done: continue
                    key = cells[(iu, iv)]
                    w = 1
                    while (iu + w, iv) in cells and (iu + w, iv) not in done and cells[(iu + w, iv)] == key:
                        w += 1
                    h = 1
                    grow = True
                    while grow:
                        for k in range(w):
                            p = (iu + k, iv + h)
                            if p not in cells or p in done or cells[p] != key:
                                grow = False; break
                        if grow: h += 1
                    for k in range(w):
                        for m in range(h):
                            done.add((iu + k, iv + m))
                    # quad corners
                    base = len(positions)
                    plane = s + (1 if sign > 0 else 0)
                    corners = []
                    for (cu, cv) in ((iu, iv), (iu + w, iv), (iu + w, iv + h), (iu, iv + h)):
                        p = [0, 0, 0]; p[axis] = plane; p[u] = cu; p[v] = cv
                        corners.append(p)
                    # winding: ensure normal points outward
                    nrm = [0, 0, 0]; nrm[axis] = sign
                    e1 = np.subtract(corners[1], corners[0]); e2 = np.subtract(corners[2], corners[0])
                    cr = np.cross(e1, e2)
                    if np.dot(cr, nrm) < 0:
                        corners = [corners[0], corners[3], corners[2], corners[1]]
                    for p in corners:
                        positions.append(p); normals.append(nrm); colors.append(key[0])
                    indices += [base, base + 1, base + 2, base, base + 2, base + 3]
    return positions, normals, colors, indices

def write_glb(path, positions, normals, colors, indices, scale_xy):
    return write_glb_split(path, positions, colors, indices)
    P = np.array(positions, dtype=np.float32)
    # centre x and z, put feet at y=0; voxel size so sprite height maps naturally (loader rescales anyway)
    xs = P[:, 0]; zs = P[:, 2]
    cx = float((xs.min() + xs.max()) / 2); cz = float((zs.min() + zs.max()) / 2)
    P[:, 0] = P[:, 0] - xs.min()
    P[:, 2] = P[:, 2] - zs.min()
    P[:, 1] = P[:, 1] - P[:, 1].min()
    shift = [float(xs.min()) - cx, 0.0, float(zs.min()) - cz]
    N = np.array(normals, dtype=np.float32)
    C = np.array(colors, dtype=np.float32)
    # linearise? glTF COLOR_0 is linear. Convert sRGB->linear for correct look.
    C = np.where(C <= 0.04045, C / 12.92, ((C + 0.055) / 1.055) ** 2.4).astype(np.float32)
    I = np.array(indices, dtype=np.uint32 if len(P) > 65535 else np.uint16)
    # KHR_mesh_quantization: positions as int16 (node scale restores), normals/colours as int8 normalized
    # positions as unsigned bytes in voxel units (node scale restores); colours as bytes; normals omitted (flat-shaded per face by three.js)
    P = np.round(P).astype(np.uint8)
    C = np.round(np.clip(C, 0, 1) * 255).astype(np.uint8)
    bufs = []
    views = []
    offset = 0
    def add(arr, target):
        nonlocal offset
        b = arr.tobytes()
        pad = (-len(b)) % 4
        views.append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(b), 'target': target})
        bufs.append(b + b'\x00' * pad)
        offset += len(b) + pad
        return len(views) - 1
    pv = add(P, 34962); cv = add(C, 34962); iv = add(I, 34963)
    gltf = {
        'asset': {'version': '2.0', 'generator': 'digimon-raiser voxel builder'},
        'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': 'voxel', 'scale': [1, 1, 1], 'translation': shift}],
        'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
        'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'COLOR_0': 1}, 'indices': 2, 'material': 0}]}],
        'materials': [{'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0.0, 'roughnessFactor': 0.75}}],
        'buffers': [{'byteLength': offset}],
        'bufferViews': views,
        'accessors': [
            {'bufferView': pv, 'componentType': 5121, 'count': len(P), 'type': 'VEC3', 'min': P.min(axis=0).astype(int).tolist(), 'max': P.max(axis=0).astype(int).tolist()},
            {'bufferView': cv, 'componentType': 5121, 'normalized': True, 'count': len(C), 'type': 'VEC3'},
            {'bufferView': iv, 'componentType': 5125 if I.dtype == np.uint32 else 5123, 'count': len(I), 'type': 'SCALAR'},
        ],
    }
    js = json.dumps(gltf, separators=(',', ':')).encode()
    js += b' ' * ((-len(js)) % 4)
    bin_ = b''.join(bufs)
    total = 12 + 8 + len(js) + 8 + len(bin_)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bin_)
    return len(P), len(I) // 3

def write_glb_split(path, positions, colors, indices):
    P = np.array(positions, dtype=np.float32)
    xs = P[:, 0]; zs = P[:, 2]
    cx = float((xs.min() + xs.max()) / 2); cz = float((zs.min() + zs.max()) / 2)
    P[:, 0] = P[:, 0] - xs.min(); P[:, 2] = P[:, 2] - zs.min(); P[:, 1] = P[:, 1] - P[:, 1].min()
    shift = [float(xs.min()) - cx, 0.0, float(zs.min()) - cz]
    P = np.round(P).astype(np.uint8)
    C = np.array(colors, dtype=np.float32)
    I = np.array(indices, dtype=np.int64)
    groups = {}
    for t in range(0, len(I), 3):
        key = tuple(np.round(C[I[t]] * 255).astype(int).tolist())
        groups.setdefault(key, []).extend(I[t:t+3].tolist())
    bufs = []; views = []; offset = 0
    def add(arr, target):
        nonlocal offset
        b = arr.tobytes(); pad = (-len(b)) % 4
        views.append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(b), 'target': target})
        bufs.append(b + b'\x00' * pad); offset += len(b) + pad
        return len(views) - 1
    pv = add(P, 34962)
    accessors = [{'bufferView': pv, 'componentType': 5121, 'count': len(P), 'type': 'VEC3', 'min': P.min(axis=0).astype(int).tolist(), 'max': P.max(axis=0).astype(int).tolist()}]
    prims = []; mats = []
    for key, idx in groups.items():
        mx = max(idx)
        arr = np.array(idx, dtype=np.uint16 if len(P) <= 65535 else np.uint32)
        iv = add(arr, 34963)
        accessors.append({'bufferView': iv, 'componentType': 5123 if arr.dtype == np.uint16 else 5125, 'count': len(arr), 'type': 'SCALAR'})
        lin = [c / 255 for c in key]
        lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in lin]
        mats.append({'pbrMetallicRoughness': {'baseColorFactor': lin + [1], 'metallicFactor': 0.0, 'roughnessFactor': 0.75}})
        prims.append({'attributes': {'POSITION': 0}, 'indices': len(accessors) - 1, 'material': len(mats) - 1})
    gltf = {
        'asset': {'version': '2.0', 'generator': 'digimon-raiser voxel builder'},
        'scene': 0, 'scenes': [{'nodes': [0]}],
        'nodes': [{'mesh': 0, 'name': 'voxel', 'translation': shift}],
        'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
        'meshes': [{'primitives': prims}], 'materials': mats,
        'buffers': [{'byteLength': offset}], 'bufferViews': views, 'accessors': accessors,
    }
    js = json.dumps(gltf, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
    bin_ = b''.join(bufs)
    total = 12 + 8 + len(js) + 8 + len(bin_)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bin_)
    return len(P), len(I) // 3

def main():
    ids = sorted(f[:-4] for f in os.listdir(SRC) if f.endswith('.png'))
    manifest = {}
    total = 0; tris = []
    for sid in ids:
        occ, col = build(os.path.join(SRC, sid + '.png'))
        pos, nrm, cols, idx = greedy(occ, col)
        out = os.path.join(OUT, sid + '.glb')
        nv, nt = write_glb(out, pos, nrm, cols, idx, 1)
        sz = os.path.getsize(out); total += sz; tris.append(nt)
        manifest[sid] = {'file': sid + '.glb', 'kind': 'voxel'}
    with open(os.path.join(OUT, 'manifest.json'), 'w') as f:
        json.dump({'version': 2, 'notes': 'Voxel GLB figures generated from the transparent humulos V-Pet sprite PNGs (each opaque pixel extruded, depth 1-4 voxels by distance from the silhouette edge, greedy-meshed, vertex colours, baked AO). kind=voxel is the baseline; kind=ai marks image-to-3D figures in models/ai/.', 'models': manifest}, f, separators=(',', ':'))
    print('models', len(ids), 'total MB', round(total / 1e6, 2), 'avg KB', round(total / len(ids) / 1024, 1), 'tris min/avg/max', min(tris), int(np.mean(tris)), max(tris))

if __name__ == '__main__':
    main()
