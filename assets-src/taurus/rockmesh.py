"""The boulders' second step (rocks.py): thins each fine mesh to what a headset can draw, keeping its edges, dusts its ledges, works out
how open each corner is to the light and writes the models.
    blender -b --factory-startup -P rockmesh.py -- WORKDIR OUTDIR [names]
"""
import json
import math
import os
import struct
import sys
import bpy
import numpy as np
from mathutils import Vector as V, noise
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index('--') + 1:]
WORK, OUT, want = args[0], args[1], args[2:]
# How many triangles; each name with its levels of detail.
LODS = {'tracy2': [('', 30000)], 'tracy1': [('', 24000)], 'tracy4': [('', 11000)], 'tracy5': [('', 11000)], 'tracy3': [('', 4000)], 'shortyrock': [('', 16000)], 'georock': [('', 8000)]}
for s in range(6):
    LODS[f'stone{s}'] = [('a', 1300), ('b', 220), ('c', 60)]
ROCK, DUST = np.array((0.188, 0.188, 0.184)), np.array((0.132, 0.126, 0.116))


def thin(v, t, n):
    me = bpy.data.meshes.new('m')
    me.from_pydata(v.tolist(), [], t.tolist())
    ob = bpy.data.objects.new('m', me)
    bpy.context.collection.objects.link(ob)
    mod = ob.modifiers.new('d', 'DECIMATE')
    mod.ratio = min(1, n / len(t))
    me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    P = np.empty(len(me2.vertices) * 3, 'f4')
    me2.vertices.foreach_get('co', P)
    me2.calc_loop_triangles()
    T = np.empty(len(me2.loop_triangles) * 3, 'i4')
    me2.loop_triangles.foreach_get('vertices', T)
    bpy.data.objects.remove(ob)
    return P.reshape(-1, 3), T.reshape(-1, 3)


dirs = []
for i in range(96):
    y = 1 - 2 * (i + 0.5) / 96
    s = math.sqrt(1 - y * y)
    dirs.append(V((math.cos(2.39996 * i) * s, y, math.sin(2.39996 * i) * s)))

for name, lods in LODS.items():
    if want and name not in want:
        continue
    z = np.load(f'{WORK}/{name}.npz')
    v0, t0 = z['v'], z['t']
    for suffix, n in lods:
        v, t = thin(v0, t0, n)
        e1, e2 = v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]
        N = np.cross(e1, e2)
        # Outward.
        if (N * (v[t].mean(1) - v.mean(0))).sum() < 0:
            t = t[:, ::-1].copy()
            N = -N
        area = np.linalg.norm(N, axis=1)
        keep = area > 1e-9
        t, N, area = t[keep], N[keep], area[keep]
        U = N / area[:, None]
        faces = [[] for _ in v]
        for i, q in enumerate(t):
            for k in q:
                faces[k].append(i)
        size = float(np.ptp(v, 0).max())
        bvh = BVHTree.FromPolygons(v.tolist(), t.tolist())
        # Edges sharper than this stay sharp.
        cos = math.cos(math.radians(33 if suffix in ('', 'a') else 55))
        out, idx, seen = [], [], {}
        for i, q in enumerate(t):
            for k in q:
                near = [j for j in faces[k] if U[j] @ U[i] > cos]
                nn = N[near].sum(0)
                nn /= np.linalg.norm(nn)
                key = (k, tuple(np.round(nn, 1)))
                if key not in seen:
                    p, m = V(v[k].tolist()), V(nn.tolist())
                    hit = w = 0.0
                    for d in dirs:
                        c = d.dot(m)
                        if c <= 0.02:
                            continue
                        w += c
                        dist = bvh.ray_cast(p + m * 0.01 * size / 5, d, size * 0.5)[3]
                        if dist is not None:
                            hit += c * (1 - dist / (size * 0.5))
                    open_ = max(0, 1 - hit / w)
                    g = p / max(1, size / 3)
                    var = 1 + 0.10 * noise.noise(g * 3) + 0.07 * noise.noise(g * 9)
                    up = (nn[1] - 0.45 + 0.22 * noise.noise(g * 2.2 + V((7, 3, 1))) + 0.10 * noise.noise(g * 8)) / 0.30
                    dust = min(1, max(0, up)) * open_
                    col = (ROCK * (1 - dust) + DUST * dust) * var
                    seen[key] = len(out)
                    out.append((v[k], nn, open_, col, round(255 - 175 * dust)))
                idx.append(seen[key])
        lo, hi = v.min(0), v.max(0)
        body = bytearray()
        for p, nn, o, c, k in out:
            body += struct.pack('<3H', *[round((p[a] - lo[a]) / max(1e-6, hi[a] - lo[a]) * 65535) for a in range(3)])
            body += struct.pack('<3bB', *[round(nn[a] * 127) for a in range(3)], round(o * 255))
            body += struct.pack('<4B', *[round(math.sqrt(x) * 255) for x in c], k)
        big = len(out) > 65535
        head = json.dumps({'v': len(out), 'i': len(idx), 'lo': [round(float(x), 5) for x in lo], 'size': [round(float(x), 5) for x in hi - lo], 'big': big}).encode()
        head += b' ' * (-(len(head) + 4) % 4)
        order = [j for i in range(0, len(idx), 3) for j in (idx[i], idx[i + 2], idx[i + 1])]
        with open(f'{OUT}/{name}{suffix}.bin', 'wb') as f:
            f.write(struct.pack('<I', len(head)) + head + body + b'\0' * (-len(body) % 4))
            f.write(struct.pack(f'<{len(order)}{"I" if big else "H"}', *order))
        print(name + suffix, len(out), 'corners', len(t), 'triangles', np.round(hi - lo, 2), flush=True)
