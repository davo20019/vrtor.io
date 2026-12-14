"""Where things are on a Rocketbox head, from its own skeleton: the beard area, the scalp, the cheeks and the eyes,
as weights per vertex and as masks in the head texture's UV space (for paint.py)."""
import numpy as np
import pose as P_


def head_frame(arm):
    W = arm.matrix_world
    pb = arm.pose.bones
    p = P_.P(arm)
    E = (W @ pb[p + 'REye'].head + W @ pb[p + 'LEye'].head) / 2
    lips = [W @ pb[p + n].head for n in ('MUpperLip', 'MBottomLip') if p + n in pb]
    M = sum(lips, lips[0] * 0) / len(lips)
    return np.array(E[:]), np.array(M[:])


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def vertex_masks(arm, mesh, head_part='head'):
    """Rest-pose world positions of the mesh's head vertices -> dict of per-vertex masks (all vertices; 0 off the head)."""
    E, M = head_frame(arm)
    me = mesh.data
    mw = np.array(mesh.matrix_world)
    co = np.array([v.co[:] for v in me.vertices]) @ mw[:3, :3].T + mw[:3, 3]
    # Armature-deformed rest positions equal the mesh's own here (rest pose, modifier at rest).
    r = co - E
    x, y, z = np.abs(r[:, 0]), r[:, 1], r[:, 2]
    zm = M[2] - E[2]
    # Beard: below a line from beside the nose to in front of the ear, above the throat, in front of the ears.
    top = -0.046 + np.clip(y + 0.05, 0, None) * 0.42
    beard = smoothstep(0.006, -0.006, z - top) * smoothstep(0.085, 0.065, y) * smoothstep(-0.150, -0.128, z - 0.025 * np.clip(y + 0.02, 0, None) / 0.1)
    nose = (x < 0.021) & (z > zm + 0.024)
    lips = smoothstep(0.03, 0.022, x) * smoothstep(0.014, 0.008, np.abs(z - zm)) * (y < -0.04)
    beard = beard * (~nose) * (1 - lips)
    scalp = np.maximum(smoothstep(0.035, 0.06, z), smoothstep(0.06, 0.09, y) * smoothstep(-0.07, -0.04, z))
    ear = (x > 0.06) & (z < 0.035) & (y < 0.13) & (y > 0.03)
    scalp = scalp * (~ear)
    parts = [s.material['part'] for s in mesh.material_slots]
    on = np.zeros(len(co), bool)
    for p in me.polygons:
        if parts[p.material_index] == head_part:
            on[list(p.vertices)] = True
    groups = {g.index: g.name for g in mesh.vertex_groups}
    cheek = np.zeros(len(co))
    eye = np.zeros(len(co))
    for v in me.vertices:
        for g in v.groups:
            n = groups.get(g.group, '')
            if n.endswith('Cheek'):
                cheek[v.index] = max(cheek[v.index], g.weight)
            if n.endswith('REye') or n.endswith('LEye'):
                eye[v.index] = max(eye[v.index], g.weight)
    return {k: v * on for k, v in dict(beard=beard, scalp=scalp, cheek=cheek, eye=eye).items()}


def raster(mesh, values, size=2048, part='head'):
    """Rasterises per-vertex values over the faces of material `part` into (size, size) images, top row = v 1."""
    me = mesh.data
    uvl = me.uv_layers.active.data
    parts = [s.material['part'] for s in mesh.material_slots]
    out = {k: np.zeros((size, size), np.float32) for k in values}
    cover = np.zeros((size, size), np.float32)
    for p in me.polygons:
        if parts[p.material_index] != part:
            continue
        li = list(p.loop_indices)
        for a, b, c in [(li[0], li[i], li[i + 1]) for i in range(1, len(li) - 1)]:
            uv = np.array([uvl[a].uv[:], uvl[b].uv[:], uvl[c].uv[:]])
            px = np.stack([uv[:, 0] * size, (1 - uv[:, 1]) * size], 1)
            vi = [me.loops[a].vertex_index, me.loops[b].vertex_index, me.loops[c].vertex_index]
            x0, y0 = np.floor(px.min(0)).astype(int)
            x1, y1 = np.ceil(px.max(0)).astype(int)
            x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, size - 1), min(y1, size - 1)
            if x1 < x0 or y1 < y0:
                continue
            X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            (ax, ay), (bx, by), (cx, cy) = px
            d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(d) < 1e-12:
                continue
            l1 = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / d
            l2 = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / d
            l3 = 1 - l1 - l2
            ins = (l1 >= -0.02) & (l2 >= -0.02) & (l3 >= -0.02)
            if not ins.any():
                continue
            sl = (slice(y0, y1 + 1), slice(x0, x1 + 1))
            for k, v in values.items():
                val = l1 * v[vi[0]] + l2 * v[vi[1]] + l3 * v[vi[2]]
                out[k][sl] = np.where(ins, val, out[k][sl])
            cover[sl] = np.where(ins, 1, cover[sl])
    out['cover'] = cover
    return out
