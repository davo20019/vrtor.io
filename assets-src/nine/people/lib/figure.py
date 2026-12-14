import os
"""Builds a period-dressed figure on a Rocketbox body.

build(spec) -> Fig with:
  arm   : armature (Bip01)
  body  : one skinned mesh (avatar + rest-pose garment pieces), UV layer 'TILE' in tile space [0,1]^2
  spec, L (landmarks), tile painter.
Pose-dependent pieces (skirts, coat tails, held props) are made per pose by posed.py.
Blender frame: figure faces -Y (glTF +Z), its left is +X, z up, feet on z=0.
"""
import bpy, bmesh, math, os, random
import numpy as np
from mathutils import Vector, Matrix
import rbx, pieces as P, paint as PT

# ----------------------------------------------------------------------------- tile layout
# tile-local rects (u0, v0, u1, v1); v up.
HEAD_RECT = (0.0, 0.5, 0.5, 1.0)
BODY_RECT = (0.5, 0.5, 1.0, 1.0)
SW_COLS, SW_ROWS = 4, 4          # swatch grid in the bottom half
SWATCH_SPAN = {'skirt': (2, 2), 'hair': (2, 1)}


def alloc_swatches(names):
    """Shelf-pack swatches into the 4x4 grid of the bottom half. Returns name -> rect."""
    occ = [[False] * SW_COLS for _ in range(SW_ROWS)]
    out = {}
    order = sorted(names, key=lambda n: -SWATCH_SPAN.get(n, (1, 1))[0] * SWATCH_SPAN.get(n, (1, 1))[1])
    for n in order:
        w, h = SWATCH_SPAN.get(n, (1, 1))
        done = False
        for r in range(SW_ROWS - h + 1):
            for c in range(SW_COLS - w + 1):
                if all(not occ[r + i][c + j] for i in range(h) for j in range(w)):
                    for i in range(h):
                        for j in range(w):
                            occ[r + i][c + j] = True
                    cw = 1.0 / SW_COLS; ch = 0.5 / SW_ROWS
                    out[n] = (c * cw, r * ch, (c + w) * cw, (r + h) * ch)
                    done = True
                    break
            if done:
                break
        if not done:
            raise RuntimeError('swatch grid full: ' + n)
    return out


# ----------------------------------------------------------------------------- landmarks
def landmarks(arm, mesh, H, sex):
    L = {'H': H}
    g = lambda b: rbx.rest_head(arm, b)
    L['neck'] = g('Neck'); L['head'] = g('Head'); L['pelvis'] = g('Pelvis')
    L['shL'] = g('L UpperArm'); L['shR'] = g('R UpperArm')
    L['elbowL'] = g('L Forearm'); L['wristL'] = g('L Hand')
    L['hipL'] = g('L Thigh'); L['kneeL'] = g('L Calf'); L['ankleL'] = g('L Foot')
    L['eyeL'] = g('LEye'); L['eyeR'] = g('REye')
    L['neck_z'] = L['neck'].z
    L['sh_z'] = L['shL'].z
    L['yc'] = L['pelvis'].y
    L['waist_z'] = 0.615 * H if sex == 'm' else L['neck_z'] - 0.17 * H / 1.55
    L['hip_z'] = L['hipL'].z
    L['knee_z'] = L['kneeL'].z
    L['ankle_z'] = L['ankleL'].z
    L['eye_z'] = L['eyeL'].z
    L['upper'] = (L['elbowL'] - L['shL']).length
    L['fore'] = (L['wristL'] - L['elbowL']).length
    return L


# ----------------------------------------------------------------------------- vertex attributes
CATS = {
    'hand': lambda n: 'Hand' in n or 'Finger' in n,
    'foot': lambda n: 'Foot' in n or 'Toe' in n,
    'thigh': lambda n: 'Thigh' in n,
    'calf': lambda n: 'Calf' in n,
    'upper': lambda n: 'UpperArm' in n,
    'fore': lambda n: 'Forearm' in n,
    'clav': lambda n: 'Clavicle' in n,
    'torso': lambda n: n.endswith(('Pelvis', 'Spine', 'Spine1', 'Spine2')),
    'neck': lambda n: n.endswith('Neck'),
}
CAT_NAMES = list(CATS)


def vertex_cats(mesh):
    gname = {g.index: g.name for g in mesh.vertex_groups}
    nv = len(mesh.data.vertices)
    W = np.zeros((nv, len(CAT_NAMES)), np.float32)
    for v in mesh.data.vertices:
        for g in v.groups:
            n = gname[g.group]
            for k, c in enumerate(CAT_NAMES):
                if CATS[c](n):
                    W[v.index, k] += g.weight
    s = W.sum(1, keepdims=True); s[s == 0] = 1
    return W / np.maximum(s, 1e-6) * (W.sum(1, keepdims=True) > 0)


def arm_param(co, L, side):
    """Distance along the arm from the shoulder joint (rest pose), for sleeves and gloves."""
    sh = L['shL'] if side > 0 else L['shR']
    el = Vector((L['elbowL'].x * side, L['elbowL'].y, L['elbowL'].z))
    wr = Vector((L['wristL'].x * side, L['wristL'].y, L['wristL'].z))
    shv = Vector((sh.x, sh.y, sh.z))
    u = el - shv; lu = u.length; u.normalize()
    t1 = (Vector(co) - shv).dot(u)
    if t1 <= lu:
        return max(t1, -0.05)
    f = wr - el; lf = f.length; f.normalize()
    return lu + (Vector(co) - el).dot(f)


# ----------------------------------------------------------------------------- hair volume
def head_skin_ref(headtex):
    h, w = headtex.shape[:2]
    pts = [(0.42, 0.60), (0.58, 0.60), (0.5, 0.52)]
    cs = [headtex[int(v * h) - 6:int(v * h) + 6, int(u * w) - 6:int(u * w) + 6, :3].reshape(-1, 3).mean(0) for u, v in pts]
    return np.mean(cs, 0)


def hairness_map(headtex, skin):
    c = headtex[..., :3]
    lc = PT.lum(c)[..., None] + 1e-3; ls = PT.lum(skin[None, None]) + 1e-3
    chroma = c / lc; cs = skin / ls
    d = np.linalg.norm(chroma - cs, axis=-1) * 1.6 + np.abs(np.log(lc[..., 0] / ls)) * 0.9
    hm = PT.smoothstep(0.35, 0.8, PT.box_blur(d, 3))
    return hm


def inflate_hair(mesh, L, headtex, amount, noise=0.0, seed=0, top_boost=0.0):
    """Push scalp vertices with hair texture outward (hair volume without alpha cards)."""
    kinds = list(mesh['slot_kinds'])
    skin = head_skin_ref(headtex)
    hm = hairness_map(headtex, skin)
    hh, hw = hm.shape
    me = mesh.data
    uvl = me.uv_layers[0].data
    hv = {}
    for p in me.polygons:
        if kinds[p.material_index] != 'head':
            continue
        for li, vi in zip(p.loop_indices, p.vertices):
            u, v = uvl[li].uv
            # eyeballs, teeth and mouth sit in the lower third of the head texture: never hair
            hv.setdefault(vi, []).append(0.0 if v < 0.36 else hm[min(int(v * hh), hh - 1), min(int(u * hw), hw - 1)])
    # only above the ears / behind; not the face
    hc = L['head']
    rng = np.random.default_rng(seed)
    adj = {i: set() for i in hv}
    for e in me.edges:
        a, b = e.vertices
        if a in adj and b in adj:
            adj[a].add(b); adj[b].add(a)
    val = {}
    for vi, hs in hv.items():
        co = me.vertices[vi].co
        h = float(np.mean(hs))
        if co.z < L['eye_z'] - 0.035 and co.y < hc.y + 0.02:
            h = 0.0
        if co.z < L['eye_z'] - 0.09:
            h = 0.0
        if co.z < L['eye_z'] + 0.035 and co.y < hc.y - 0.04 and abs(co.x) < 0.06:
            h = 0.0
        val[vi] = h
    for _ in range(3):
        val = {i: 0.5 * val[i] + 0.5 * (np.mean([val[j] for j in adj[i]]) if adj[i] else val[i]) for i in val}
    for vi, h in val.items():
        if h <= 0.02:
            continue
        v = me.vertices[vi]
        n = v.normal
        k = amount * h * (1 + noise * (rng.random() - 0.5))
        if top_boost:
            k += top_boost * h * max(0.0, (v.co.z - L['eye_z']) / 0.12)
        v.co += n * k
    me.update()


# ----------------------------------------------------------------------------- helpers
def body_ring(mesh, z, center_xy, n=32, dz=0.02, cats=None, W=None, exclude=('upper', 'fore', 'hand')):
    """Radial outline r(theta) of the body at height z (rest pose), theta=0 at -Y (front), +pi/2 at +X."""
    co = np.array([v.co[:] for v in mesh.data.vertices])
    m = np.abs(co[:, 2] - z) < dz
    if W is not None:
        ex = sum(W[:, CAT_NAMES.index(c)] for c in exclude)
        m &= ex < 0.3
    pts = co[m]
    cx, cy = center_xy
    th = np.arctan2(pts[:, 0] - cx, -(pts[:, 1] - cy))
    r = np.hypot(pts[:, 0] - cx, pts[:, 1] - cy)
    out = np.zeros(n)
    for k in range(n):
        a = -math.pi + 2 * math.pi * (k + 0.5) / n
        d = np.abs((th - a + math.pi) % (2 * math.pi) - math.pi)
        sel = d < (2 * math.pi / n) * 1.2
        out[k] = r[sel].max() if sel.any() else np.nan
    # fill gaps
    idx = np.arange(n); ok = ~np.isnan(out)
    if ok.sum() >= 2:
        out = np.interp(idx, idx[ok], out[ok], period=n)
    return out


def ring_point(c, r, theta, z):
    return Vector((c[0] + r * math.sin(theta), c[1] - r * math.cos(theta), z))


def interp_ring(rr, theta):
    n = len(rr)
    x = (theta + math.pi) / (2 * math.pi) * n - 0.5
    i0 = int(math.floor(x)) % n; f = x - math.floor(x)
    return rr[i0] * (1 - f) + rr[(i0 + 1) % n] * f


# ----------------------------------------------------------------------------- rest-pose pieces
def piece_cravat(fig):
    L = fig.L; mesh = fig.mesh
    c = (0.0, L['neck'].y - 0.008)
    z0 = L['neck_z'] - 0.012; z1 = L['neck_z'] + 0.042 * fig.k
    rings = []
    for z in np.linspace(z0, z1, 4):
        rr = body_ring(mesh, z, c, n=16, dz=0.02, W=fig.W)
        rings.append((z, rr))
    Pts = []
    for i, (z, rr) in enumerate(rings):
        bulge = 0.006 + 0.004 * math.sin(math.pi * i / 3)
        row = []
        for j in range(16):
            th = -math.pi + 2 * math.pi * (j + 0.5) / 16
            front = max(0.0, math.cos(th))
            row.append(ring_point(c, interp_ring(rr, th) + bulge + 0.004 * front, th, z - 0.006 * front))
        Pts.append(row)
    o = P.grid_surface('cravat', Pts, closed_u=True, swatch='linen', flip=False)
    # knot in front
    kn = P.ellipsoid('cravat_knot', ring_point(c, interp_ring(rings[1][1], 0) + 0.022, 0, z0 + 0.025 * fig.k),
                     (0.028 * fig.k, 0.014, 0.018 * fig.k), segs=8, rings=4, swatch='linen')
    out = [o, kn]
    for o2 in out:
        P.weights_fn(o2, lambda co: {'Bip01 Neck': 0.7, 'Bip01 Spine2': 0.3})
    return out


def piece_shirt_points(fig):
    L = fig.L
    out = []
    zb = L['neck_z'] + 0.035 * fig.k
    for s in (1, -1):
        hc = L['head']
        base_front = Vector((0.022 * s, L['neck'].y - 0.055, zb))
        base_side = Vector((0.055 * s, L['neck'].y - 0.025, zb - 0.005))
        tip = Vector((0.058 * s, L['neck'].y - 0.058, zb + 0.05 * fig.k))
        verts = [base_front, base_side, tip, (base_front + tip) / 2 + Vector((0, -0.004, 0))]
        faces = [(0, 1, 2, 3)] if s > 0 else [(0, 3, 2, 1)]
        uvs = [[(0, 0), (1, 0), (1, 1), (0, 1)]] if s > 0 else [[(0, 0), (0, 1), (1, 1), (1, 0)]]
        o = P.make_mesh('shirtpt', verts, faces, uvs, 'linen')
        P.solidify(o, 0.002)
        P.weights_fn(o, lambda co: {'Bip01 Neck': 0.5, 'Bip01 Head': 0.5})
        out.append(o)
    return out


def piece_collar(fig, swatch='coat', height=0.075, open_deg=38):
    """Stand-and-fall coat collar standing high behind the neck, open in front."""
    L = fig.L; mesh = fig.mesh
    c = (0.0, L['neck'].y + 0.004)
    zb = L['neck_z'] - 0.035 * fig.k
    rr = body_ring(mesh, zb, c, n=24, dz=0.025, W=fig.W)
    rr2 = body_ring(mesh, L['neck_z'] + 0.02, c, n=24, dz=0.02, W=fig.W)
    n = 15
    a0 = math.radians(open_deg); a1 = 2 * math.pi - a0
    rows = []
    for i, t in enumerate((0.0, 0.5, 1.0)):
        row = []
        for j in range(n):
            th = a0 + (a1 - a0) * j / (n - 1)
            thc = (th + math.pi) % (2 * math.pi) - math.pi
            back = max(0.0, -math.cos(thc))  # 1 at the back
            hgt = height * fig.k * (0.45 + 0.55 * back)
            r_in = interp_ring(rr, thc) * (1 - t) + (interp_ring(rr2, thc) + 0.008) * t
            r = r_in + 0.006 + t * (0.012 + 0.01 * back)
            row.append(ring_point(c, r, thc, zb + hgt * t + 0.01 * (1 - back) * t))
        rows.append(row)
    o = P.grid_surface('collar', rows, swatch=swatch)
    P.solidify(o, 0.006)
    P.weights_fn(o, lambda co: {'Bip01 Spine2': 0.6, 'Bip01 Neck': 0.4})
    return [o]


def piece_puff(fig, side, swatch='dress'):
    L = fig.L
    sh = Vector((L['shL'].x * side, L['shL'].y, L['shL'].z))
    el = Vector((L['elbowL'].x * side, L['elbowL'].y, L['elbowL'].z))
    d = (el - sh).normalized()
    cen = sh + d * 0.065 * fig.k + Vector((0, 0, 0.012))
    m = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    o = P.ellipsoid('puff', (0, 0, 0), (0.068 * fig.k, 0.064 * fig.k, 0.075 * fig.k), segs=10, rings=6, swatch=swatch, m=m)
    o.data.transform(Matrix.Translation(cen))
    bn = 'Bip01 %s UpperArm' % ('L' if side > 0 else 'R')
    P.weights_fn(o, lambda co: {bn: 0.85, 'Bip01 %s Clavicle' % ('L' if side > 0 else 'R'): 0.15})
    return [o]


def piece_hair_curls(fig, color_swatch='hair', knot=True, curls=True):
    L = fig.L; hc = L['head']; k = fig.k
    out = []
    ez = L['eye_z']
    if curls:
        rng = random.Random(fig.spec.get('seed', 0))
        for s in (1, -1):
            # a bunch of small ringlets at each temple (a la Sevigne), hanging to the cheekbone
            for i in range(7):
                a = rng.uniform(-0.6, 0.6); dz = 0.045 - i * 0.011 + rng.uniform(-0.004, 0.004)
                dx = 0.066 + 0.006 * math.cos(a) + rng.uniform(-0.003, 0.004)
                dy = -0.045 + 0.02 * math.sin(a) + (i % 2) * 0.012
                r = 0.0115 + rng.uniform(-0.002, 0.002)
                out.append(P.ellipsoid('curl', (s * dx * k, hc.y + dy * k, ez + dz * k), (r * k, r * k, r * 1.5 * k), segs=6, rings=4, swatch=color_swatch))
    if knot:
        out.append(P.ellipsoid('knot', (0, hc.y + 0.045 * k, ez + 0.105 * k), (0.045 * k, 0.04 * k, 0.04 * k), segs=8, rings=5, swatch=color_swatch))
        P.weights_fn(out[-1], lambda co: {'Bip01 Head': 1.0})
    for o in out:
        if not o.vertex_groups:
            P.weights_fn(o, lambda co: {'Bip01 Head': 1.0})
    return out


def piece_headwear(fig, hw):
    L = fig.L; hc = L['head']; k = fig.k; ez = L['eye_z']
    kind = hw['kind']
    out = []
    if kind == 'turban':
        # wrapped turban sitting on the crown, tilted back a little
        prof = [(0.0, 0.0), (0.085, 0.0), (0.105, 0.03), (0.112, 0.06), (0.1, 0.095), (0.07, 0.12), (0.0, 0.125)]
        o = P.lathe('turban', [(r * k * hw.get('size', 1.0), z * k) for r, z in prof], segs=16, swatch='headwear')
        o.data.transform(Matrix.Rotation(math.radians(-14), 4, 'X'))
        o.data.transform(Matrix.Translation((0, hc.y + 0.012 * k, ez + 0.035 * k)))
        P._merge(o)
        out.append(o)
        # a twist band around it
        tw = P.lathe('turban_band', [(0.109 * k, 0.025 * k), (0.118 * k, 0.045 * k), (0.112 * k, 0.07 * k)], segs=16, swatch='trim')
        tw.data.transform(Matrix.Rotation(math.radians(-14), 4, 'X'))
        tw.data.transform(Matrix.Translation((0, hc.y + 0.012 * k, ez + 0.035 * k)))
        out.append(tw)
    elif kind in ('beret', 'toque'):
        # velvet beret worn flat and tilted, wide brimless crown
        R = 0.145 if kind == 'beret' else 0.115
        prof = [(0.0, 0.0), (0.075, 0.0), (R * 0.8, 0.008), (R, 0.022), (R * 0.9, 0.034), (R * 0.5, 0.042), (0.0, 0.044)]
        if kind == 'toque':
            prof = [(0.0, 0.0), (0.085, 0.0), (0.098, 0.03), (0.11, 0.09), (0.105, 0.11), (0.05, 0.118), (0.0, 0.12)]
        o = P.lathe(kind, [(r * k, z * k) for r, z in prof], segs=16, swatch='headwear')
        o.data.transform(Matrix.Rotation(math.radians(-18), 4, 'X') @ Matrix.Rotation(math.radians(10 * hw.get('tilt', 1)), 4, 'Y'))
        o.data.transform(Matrix.Translation((0.01 * hw.get('tilt', 1), hc.y + 0.01 * k, ez + (0.045 if kind == 'beret' else 0.06) * k)))
        P._merge(o)
        out.append(o)
    elif kind == 'cap':
        # lace cap (Haube): soft dome with a frill around the face
        prof = [(0.0, 0.0), (0.09, 0.0), (0.1, 0.04), (0.095, 0.08), (0.06, 0.11), (0.0, 0.115)]
        o = P.lathe('cap', [(r * k, z * k) for r, z in prof], segs=16, swatch='headwear')
        o.data.transform(Matrix.Rotation(math.radians(-30), 4, 'X'))
        o.data.transform(Matrix.Translation((0, hc.y + 0.03 * k, ez + 0.02 * k)))
        P._merge(o)
        out.append(o)
        fr = P.lathe('cap_frill', [(0.098 * k, 0.0), (0.125 * k, 0.012 * k)], segs=16, swatch='trim', a0=-2.4, a1=2.4)
        fr.data.transform(Matrix.Rotation(math.radians(-100), 4, 'X'))
        fr.data.transform(Matrix.Translation((0, hc.y - 0.02 * k, ez + 0.04 * k)))
        P.solidify(fr, 0.002)
        out.append(fr)
    elif kind == 'bonnet':
        # day bonnet: soft crown and a wide brim framing the face
        prof = [(0.0, 0.0), (0.085, 0.0), (0.095, 0.05), (0.085, 0.1), (0.05, 0.125), (0.0, 0.13)]
        o = P.lathe('bonnet', [(r * k, z * k) for r, z in prof], segs=14, swatch='headwear')
        o.data.transform(Matrix.Rotation(math.radians(-62), 4, 'X'))
        o.data.transform(Matrix.Translation((0, hc.y + 0.035 * k, ez + 0.03 * k)))
        P._merge(o); out.append(o)
        rows = []
        for t, (rr, fw) in enumerate(((0.1, 0.0), (0.125, 0.04), (0.15, 0.085))):
            row = []
            for j in range(11):
                a = math.radians(-100 + 200 * j / 10)
                row.append(Vector((rr * math.sin(a) * k, hc.y - 0.02 * k - fw * k - 0.02 * k * math.cos(a), ez + 0.03 * k + rr * math.cos(a) * k * 0.95)))
            rows.append(row)
        br = P.grid_surface('bonnet_brim', rows, swatch='headwear')
        P.solidify(br, 0.003); out.append(br)
        rb = P.lathe('bonnet_ribbon', [(0.096 * k, 0.03 * k), (0.1 * k, 0.05 * k)], segs=14, swatch='trim')
        rb.data.transform(Matrix.Rotation(math.radians(-62), 4, 'X'))
        rb.data.transform(Matrix.Translation((0, hc.y + 0.035 * k, ez + 0.03 * k)))
        out.append(rb)
    if hw.get('feather'):
        # ostrich plumes: curved tapered strips
        for i, (ang, ln) in enumerate(((20, 0.22), (40, 0.19), (-5, 0.17))[:hw.get('feathers', 2)]):
            pts = []
            for t in np.linspace(0, 1, 6):
                w = 0.022 * k * math.sin(math.pi * min(t * 1.1, 1.0)) + 0.004
                x = 0.0; y = 0.16 * t * t * ln / 0.2; z = ln * k * t * (1 - 0.35 * t)
                pts.append([Vector((x - w, y, z)), Vector((x + w, y + 0.01 * math.sin(t * 3), z))])
            f = P.grid_surface('feather', [list(r) for r in pts], swatch='feather')
            P.solidify(f, 0.003)
            m = Matrix.Translation((0.06 * k * (1 if i % 2 == 0 else -0.6), hc.y + 0.02 * k, ez + 0.1 * k)) @ \
                Matrix.Rotation(math.radians(ang), 4, 'Y') @ Matrix.Rotation(math.radians(-35), 4, 'X')
            f.data.transform(m)
            out.append(f)
    for o in out:
        if not o.vertex_groups:
            P.weights_fn(o, lambda co: {'Bip01 Head': 1.0})
    return out


def piece_shawl(fig):
    """Long cashmere shawl worn round the back, over both upper arms, ends hanging in front of the arms."""
    L = fig.L; mesh = fig.mesh; k = fig.k
    c = (0.0, L['yc'])
    zs = [L['sh_z'] + 0.02 * k, L['sh_z'] - 0.06 * k, L['sh_z'] - 0.16 * k, L['waist_z'] - 0.02 * k, L['waist_z'] - 0.12 * k]
    rows = []
    for i, z in enumerate(zs):
        rr = body_ring(mesh, z, c, n=32, dz=0.025, W=fig.W, exclude=())
        row = []
        span = 2.25 if i < 3 else 2.0 - 0.25 * (i - 3)
        for j in range(13):
            th = math.pi + (-span + 2 * span * j / 12)
            thc = (th + math.pi) % (2 * math.pi) - math.pi
            r = interp_ring(rr, thc) + 0.018 + 0.006 * i
            row.append(ring_point(c, r, thc, z))
        rows.append(row)
    o = P.grid_surface('shawl', rows, swatch='shawl', flip=True)
    P.solidify(o, 0.004)
    P.transfer_weights(o, mesh)
    return [o]


def piece_sword(fig):
    """Officer's sabre in its scabbard on the left hip."""
    L = fig.L; k = fig.k
    o = P.lathe('sword', [(0.012, 0.0), (0.016, 0.03), (0.016, 0.78), (0.01, 0.84), (0.0, 0.85)], segs=6, swatch='metal')
    o.data.transform(Matrix.Rotation(math.radians(180 + 14), 4, 'X') @ Matrix.Rotation(math.radians(4), 4, 'Y'))
    o.data.transform(Matrix.Translation((0.15 * k, L['yc'] + 0.03, L['waist_z'] - 0.06 * k)))
    hilt = P.lathe('hilt', [(0.0, 0.0), (0.014, 0.01), (0.012, 0.1), (0.0, 0.12)], segs=6, swatch='gold')
    hilt.data.transform(Matrix.Rotation(math.radians(30), 4, 'X'))
    hilt.data.transform(Matrix.Translation((0.15 * k, L['yc'] + 0.01, L['waist_z'] - 0.05 * k)))
    for x in (o, hilt):
        P.weights_fn(x, lambda co: {'Bip01 Pelvis': 1.0})
    return [o, hilt]


# ----------------------------------------------------------------------------- the figure
class Fig:
    pass


def transplant_head(arm, mesh, head_avatar):
    """Replace the body's head by another avatar's (same Bip01 skeleton): the neck seam sits under the cravat."""
    arm2, mesh2 = rbx.load_avatar(head_avatar, height=None, keep_hair_cards=False)
    # align the other skeleton's neck to ours (identical for adults of one sex; children differ a little)
    off = rbx.rest_head(arm, 'Neck') - rbx.rest_head(arm2, 'Neck')
    k2 = list(mesh2['slot_kinds'])
    bm = bmesh.new(); bm.from_mesh(mesh2.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if k2[f.material_index] != 'head'], context='FACES')
    bm.to_mesh(mesh2.data); bm.free()
    mesh2.data.transform(Matrix.Translation(off))
    rbx.remove_slot_faces(mesh, 'head')
    tex = dict(mesh['tex']); tex['head'] = dict(mesh2['tex'])['head']
    for md in list(mesh2.modifiers):
        mesh2.modifiers.remove(md)
    mesh2.parent = None
    mesh2.data.uv_layers[0].name = mesh.data.uv_layers[0].name
    bpy.ops.object.select_all(action='DESELECT')
    mesh2.select_set(True); mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.join()
    bpy.data.objects.remove(arm2)
    mesh['tex'] = tex
    kinds = []
    for m in mesh.data.materials:
        n = m.name.lower() if m else ''
        kinds.append('head' if 'head' in n else 'opacity' if 'opacity' in n else 'body' if 'body' in n else 'other')
    mesh['slot_kinds'] = kinds


def build(spec, decimate=None, keep_tongue=False, lod=0):
    """decimate: target triangle count for the avatar part (None keeps all)."""
    import hair as HR, garments as GA, face as FC
    fig = Fig(); fig.spec = spec
    fig.detail = spec.get('detail', 0)
    H = spec['height']
    body_av = spec.get('body') or spec['avatar']; head_av = spec.get('head') or spec.get('avatar') or body_av
    spec.setdefault('avatar', head_av)
    arm, mesh = rbx.load_avatar(body_av, height=None, keep_hair_cards=False)
    if head_av != body_av:
        transplant_head(arm, mesh, head_av)
    rbx.scale_to_height(arm, mesh, H)
    fig.arm = arm; fig.mesh = mesh; fig.k = H / (1.65 if spec['sex'] == 'm' else 1.55)
    fig.L = landmarks(arm, mesh, H, spec['sex'])
    tex = dict(mesh['tex'])
    fig.headtex = PT.load_image_np(tex['head'], spec.get('texres', 1024))
    fig.bodytex = PT.load_image_np(tex['body'], spec.get('texres', 1024))
    _strip_inner(mesh, keep_tongue)
    kinds = list(mesh['slot_kinds'])
    # modern hair geometry outside the scalp goes; the scalp stays under the sculpted hair
    sk = HR.Skull(mesh, kinds, fig.L)
    skin = head_skin_ref(fig.headtex); hm = hairness_map(fig.headtex, skin)
    hh, hw_ = hm.shape
    import bmesh as _bm
    def hm_fn(f):
        vals = []
        for l in f.loops:
            u, v = l[_uvlayer[0]].uv
            vals.append(hm[min(max(int(v * hh), 0), hh - 1), min(max(int(u * hw_), 0), hw_ - 1)])
        return float(np.mean(vals))
    _uvlayer = [None]
    bm = _bm.new(); bm.from_mesh(mesh.data); _uvlayer[0] = bm.loops.layers.uv.active
    kill = []
    for f in bm.faces:
        if f.material_index >= len(kinds) or kinds[f.material_index] != 'head':
            continue
        c = f.calc_center_median()
        v = c - sk.C
        if v.length < 1e-4:
            continue
        loc, n, i, dist = sk.tree.ray_cast(sk.C, v.normalized(), 1.0)
        if c.y < sk.ey + 0.03 and abs(c.x) < 0.075 and c.z < sk.ez + 0.045:
            continue                      # the face: lips, lids and brows stay
        if loc is not None and v.length > dist + 0.009 and hm_fn(f) > 0.35:
            kill.append(f)
    _bm.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(mesh.data); bm.free()
    if spec.get('face'):
        FC.apply(mesh, kinds, fig.L, spec['face'])
    # untouched skinned copy of the body for draping skirts and tails in any pose
    proxy = mesh.copy(); proxy.data = mesh.data.copy(); proxy.name = mesh.name + '_proxy'
    bpy.context.scene.collection.objects.link(proxy)
    proxy.hide_render = True
    fig.proxy = proxy
    fig.proxy_rest = np.array([v.co[:] for v in proxy.data.vertices], np.float32)
    fig.proxyW = vertex_cats(proxy)
    fig.W = vertex_cats(mesh)
    if spec['sex'] == 'f':
        _remove_hair_flaps(fig)
    if spec['sex'] == 'f' and spec.get('skirt', True):
        _delete_lower_body(fig)
        fig.W = vertex_cats(mesh)
    if spec.get('girth'):
        apply_girth(fig, spec['girth'], spec.get('belly', 0.0), spec.get('shoulders', 1.0))
    if spec['sex'] == 'm' and (spec.get('legs') or {}).get('kind') == 'breeches':
        slim_lower_legs(fig)
    if decimate:
        _decimate(mesh, decimate)
        fig.W = vertex_cats(mesh)
    fig.skull = HR.Skull(mesh, list(mesh['slot_kinds']), fig.L)
    # rest-pose pieces
    pcs = []
    hs = spec.get('hair', {})
    if spec['sex'] == 'm':
        coat = spec['coat']
        officer = coat.get('kind') == 'officer'
        boy = spec.get('boy')
        tree = GA.body_tree(fig)
        if spec.get('cravat', True):
            pcs += GA.neckcloth(fig, spec.get('neckcloth', 'knot' if not officer else 'plain'),
                                swatch='stock' if (officer or spec.get('stock')) else 'linen')
            if not officer:
                pcs += GA.shirt_points(fig, spec.get('points', 0.8))
        elif boy:
            pcs += boy_collar(fig)
        if spec.get('collar', True):
            pcs += GA.coat_collar(fig, 'collar' if coat.get('collar_color') else 'coat',
                                  height=0.058 if officer else 0.088, officer=officer)
        if not officer and not boy:
            pcs += GA.lapels(fig, tree, closed=coat.get('closed', False))
            pcs += GA.front_hem(fig, tree)
        pcs += GA.cuffs(fig, 'cuffc' if coat.get('cuff_color') else 'coat', length=0.075 if not officer else 0.095)
        if spec.get('buckles'):
            pcs += GA.buckles(fig)
        if officer:
            pcs += piece_sword(fig)
            pcs += GA.officer_sash(fig)
    else:
        d = spec['dress']
        if d.get('sleeves', 'puff') == 'puff':
            pcs += piece_puff(fig, 1) + piece_puff(fig, -1)
        pcs += GA.waist_band(fig)
        hw = spec.get('headwear', {'kind': 'none'})
        if hw['kind'] not in ('none', 'flowers'):
            pcs += piece_headwear(fig, hw)
    if hs.get('style') or spec['sex'] == 'f':
        hs2 = dict(hs); hs2.setdefault('style', 'dressed' if spec['sex'] == 'f' else 'crop')
        hw = spec.get('headwear', {'kind': 'none'})
        if spec['sex'] == 'f' and hw['kind'] in ('turban', 'toque', 'bonnet', 'cap'):
            hs2['knot'] = 'none'
        pcs += hair_pieces(fig, hs2, lod)
    for x in spec.get('extra_pieces', []):
        pcs += x(fig)
    fig.rest_pieces = pcs
    if os.environ.get('PIECE_TRIS'):
        from collections import Counter
        cnt = Counter()
        for o in pcs:
            cnt[o.name.split('.')[0]] += P.tri_count(o)
        print('PIECES', spec.get('id'), P.tri_count(mesh), dict(cnt))
    posed_sw = spec.get('posed_swatches', ['tails', 'hat'] if spec['sex'] == 'm' else ['skirt', 'petticoat', 'hankie'])
    swn = sorted(set(o['swatch'] for o in pcs) | set(posed_sw))
    fig.swatches = alloc_swatches(swn)
    _join(fig)
    return fig


def hair_pieces(fig, hs, lod=0):
    import hair as HR
    sk = fig.skull
    seed = fig.spec.get('seed', 0)
    out = [HR.shell(fig, sk, hs['style'], seed=seed, thick_scale=hs.get('thick', 1.0),
                    nu=28 if not fig.detail else 22, nv=9 if not fig.detail else 7)]
    if hs['style'] == 'dressed':
        if hs.get('knot', 'knot') != 'none':
            out += HR.knot(fig, sk, hs.get('knot', 'knot'), seed)
        if hs.get('ringlets', True):
            out += HR.ringlets(fig, sk, seed, n=hs.get('n_ringlets', 3), length=hs.get('ringlet_len', 0.05), lod=lod)
    if hs['style'] in ('queue', 'wig'):
        out += HR.queue(fig, sk, length=hs.get('queue_len', 0.14))
    if hs['style'] == 'wig':
        out += HR.wig_rolls(fig, sk, n=hs.get('rolls', 1))
    return out


def boy_collar(fig):
    """Wide open white collar of a skeleton suit, lying on the shoulders."""
    L = fig.L; mesh = fig.mesh; k = fig.k
    c = (0.0, L['neck'].y)
    rows = []
    for t, (dz, off) in enumerate(((0.01, 0.004), (-0.025, 0.012), (-0.06, 0.016))):
        z = L['neck_z'] + dz * k
        rr = body_ring(mesh, z, c, n=24, dz=0.015, W=fig.W)
        row = []
        for j in range(15):
            th = math.radians(28) + (2 * math.pi - math.radians(56)) * j / 14
            thc = (th + math.pi) % (2 * math.pi) - math.pi
            row.append(ring_point(c, interp_ring(rr, thc) + off, thc, z))
        rows.append(row)
    o = P.grid_surface('boycollar', rows, swatch='linen')
    P.solidify(o, 0.002)
    P.weights_fn(o, lambda co: {'Bip01 Spine2': 0.6, 'Bip01 Neck': 0.4})
    return [o]


def apply_girth(fig, g, belly, shoulders=1.0):
    """Stockier or slimmer trunk: widen the torso and thighs, push the belly forward. Body and proxy."""
    L = fig.L; k = fig.k
    waist = L['waist_z']; neck = L['neck_z']
    for o in (fig.mesh, fig.proxy):
        kinds = list(o['slot_kinds']) if 'slot_kinds' in o else None
        for v in o.data.vertices:
            c = v.co
            if c.z > neck + 0.02 or c.z < L['knee_z']:
                continue
            if abs(c.x) > 0.19 * k and c.z > waist:   # arms
                continue
            t = 1.0 - abs(c.z - (waist + 0.02)) / (neck - L['knee_z'])
            s = 1.0 + (g - 1.0) * max(0.0, min(1.0, t * 1.6))
            c.x *= s
            c.y = L['yc'] + (c.y - L['yc']) * (1.0 + (s - 1.0) * 0.8)
            if c.y < L['yc']:
                bz = math.exp(-((c.z - (waist + 0.01)) / (0.13 * k)) ** 2)
                bx = math.exp(-(c.x / (0.13 * k)) ** 2)
                c.y -= belly * bz * bx
    fig.proxy_rest = np.array([v.co[:] for v in fig.proxy.data.vertices], np.float32)


def slim_lower_legs(fig):
    """Knee breeches and stockings (1824): the modern trouser legs of the donor body, wide to the shoe, are drawn in
    round the calf and ankle so the leg below the knee has a stockinged shape. Body and proxy."""
    L = fig.L; k = fig.k
    kz, az = L['knee_z'], L['ankle_z']
    for o in (fig.mesh, fig.proxy):
        W = vertex_cats(o)
        ic, ifo = CAT_NAMES.index('calf'), CAT_NAMES.index('foot')
        for i, v in enumerate(o.data.vertices):
            c = v.co
            if c.z > kz - 0.02 or c.z < az - 0.01 or W[i, ifo] > 0.6 or W[i, ic] < 0.3:
                continue
            side = 1 if c.x > 0 else -1
            kn = Vector((L['kneeL'].x * side, L['kneeL'].y, kz)); an = Vector((L['ankleL'].x * side, L['ankleL'].y, az))
            t = (kz - c.z) / max(kz - az, 0.05)                 # 0 at the knee, 1 at the ankle
            ax = kn + (an - kn) * t
            d = Vector((c.x - ax.x, c.y - ax.y, 0))
            r = d.length
            # calf fullest a third of the way down, a slim ankle (stockinged leg, men about 1.65 m)
            target = (0.052 - 0.006 * abs(t - 0.3) / 0.7 - 0.016 * max(0.0, t - 0.45) / 0.55) * k
            if t < 0.3:
                target = (0.05 + 0.002 * t / 0.3) * k
            if d.y > 0:
                target *= 1.12                                 # the calf's swell at the back
            if r > target and r > 1e-6:
                f = target / r
                blend = min(1.0, (kz - 0.02 - c.z) / 0.06)     # ease in below the knee band
                f = 1 - (1 - f) * blend
                c.x = ax.x + d.x * f; c.y = ax.y + d.y * f
    fig.proxy_rest = np.array([v.co[:] for v in fig.proxy.data.vertices], np.float32)


def _strip_inner(mesh, keep_tongue):
    gname = {g.index: g.name for g in mesh.vertex_groups}
    bm = bmesh.new(); bm.from_mesh(mesh.data)
    dl = bm.verts.layers.deform.active
    kill = []
    for f in bm.faces:
        ws = {}
        for v in f.verts:
            for gi, w in v[dl].items():
                ws[gname[gi]] = ws.get(gname[gi], 0) + w
        if ws and max(ws, key=ws.get).endswith('MTongue') and not keep_tongue:
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(mesh.data); bm.free()


def _remove_hair_flaps(fig):
    """Modern long hair hangs from the scalp as flaps; 1824 hair was dressed up, so drop them."""
    mesh = fig.mesh; L = fig.L; k = fig.k
    kinds = list(mesh['slot_kinds'])
    skin = head_skin_ref(fig.headtex); hm = hairness_map(fig.headtex, skin)
    hh, hw = hm.shape
    uvl = mesh.data.uv_layers[0].data
    hc = L['head']
    c = Vector((0, hc.y + 0.012 * k, L['eye_z'] + 0.02 * k))
    rad = Vector((0.082, 0.1, 0.115)) * k
    bm = bmesh.new(); bm.from_mesh(mesh.data)
    uvb = bm.loops.layers.uv.active
    kill = []
    for f in bm.faces:
        if kinds[f.material_index] != 'head':
            continue
        cen = f.calc_center_median()
        if cen.z > L['eye_z'] - 0.01:
            continue
        if cen.y < L['eyeL'].y + 0.045 and abs(cen.x) < 0.065 * k:
            continue
        hs = np.mean([hm[min(int(l[uvb].uv[1] * hh), hh - 1), min(int(l[uvb].uv[0] * hw), hw - 1)] for l in f.loops])
        if hs < 0.45:
            continue
        d = cen - c
        e = (d.x / rad.x) ** 2 + (d.y / rad.y) ** 2 + (d.z / rad.z) ** 2
        neck_r = math.hypot(cen.x, cen.y - L['neck'].y)
        if e > 1.05 or (cen.z < L['eye_z'] - 0.07 * k and neck_r > 0.06 * k):
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(mesh.data); bm.free()


def _delete_lower_body(fig):
    """Under a skirt nothing from the hips to the ankles shows."""
    mesh = fig.mesh; L = fig.L; W = fig.W
    ia = [CAT_NAMES.index(c) for c in ('upper', 'fore', 'hand')]
    armw = W[:, ia].sum(1)
    z_top = L['hip_z'] + 0.04
    z_bot = L['ankle_z'] + 0.035
    bm = bmesh.new(); bm.from_mesh(mesh.data)
    kill = []
    for f in bm.faces:
        c = f.calc_center_median()
        aw = max(armw[v.index] for v in f.verts)
        if aw < 0.2 and z_bot < c.z < z_top:
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(mesh.data); bm.free()


def _decimate(mesh, target):
    me = mesh.data; me.calc_loop_triangles()
    n = len(me.loop_triangles)
    if n <= target:
        return
    md = mesh.modifiers.new('dec', 'DECIMATE'); md.ratio = target / n
    md.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = mesh
    while mesh.modifiers[0].name != 'dec':
        bpy.ops.object.modifier_move_up(modifier='dec')
    bpy.ops.object.select_all(action='DESELECT'); mesh.select_set(True)
    bpy.ops.object.modifier_apply(modifier='dec')


def _join(fig):
    """Join rest pieces into the body; build TILE uvs; remember per-face source."""
    mesh = fig.mesh
    kinds = list(mesh['slot_kinds'])
    me = mesh.data
    src = me.attributes.new('src', 'INT', 'FACE')
    for p in me.polygons:
        src.data[p.index].value = {'body': 0, 'head': 1}.get(kinds[p.material_index], 0)
    me.uv_layers[0].name = 'UVChannel_1'
    names = sorted(fig.swatches)
    for o in fig.rest_pieces:
        o.data.uv_layers[0].name = 'UVChannel_1'
        a = o.data.attributes.new('src', 'INT', 'FACE')
        sid = 10 + names.index(o['swatch'])
        for p in o.data.polygons:
            a.data[p.index].value = sid
    fig.swatch_names = names
    if fig.rest_pieces:
        bpy.ops.object.select_all(action='DESELECT')
        for o in fig.rest_pieces:
            o.select_set(True)
        mesh.select_set(True)
        bpy.context.view_layer.objects.active = mesh
        bpy.ops.object.join()
    me = mesh.data
    # single material
    while len(me.materials) > 1:
        me.materials.pop()
    for p in me.polygons:
        p.material_index = 0
    make_tile_uv(mesh, fig.swatches, names)


def rect_of(srcid, swatches, names):
    if srcid == 0:
        return BODY_RECT
    if srcid == 1:
        return HEAD_RECT
    return swatches[names[srcid - 10]]


def make_tile_uv(obj, swatches, names):
    me = obj.data
    if 'TILE' not in me.uv_layers:
        me.uv_layers.new(name='TILE')
    src = me.attributes['src'].data
    uv0 = me.uv_layers['UVChannel_1'].data; uvt = me.uv_layers['TILE'].data
    for p in me.polygons:
        r = rect_of(src[p.index].value, swatches, names)
        for li in p.loop_indices:
            u, v = uv0[li].uv
            u = min(max(u, 0.0), 1.0); v = min(max(v, 0.0), 1.0)
            uvt[li].uv = (r[0] + (r[2] - r[0]) * u, r[1] + (r[3] - r[1]) * v)
