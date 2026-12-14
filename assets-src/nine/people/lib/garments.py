"""Cloth with volume for 1824 men and women, built on the rest-pose body.

Men (Wiener Moden 1823 to 1825, Wien Museum plates 48713, 48117, 48692; Decker 1824):
  neckcloth  a white muslin cravat wound high round the neck, with horizontal wraps, tied in front in a
             small bow or knot (or a black silk stock for officers and a few players)
  points     the starched shirt collar standing out of the cravat, its points against the cheeks
  collar     the coat's high rolled stand-and-fall collar, highest at the back, meeting the lapels
  lapels     broad turned-back lapels with an M-notch, narrowing to the square-cut waist
  hem        the edge of the square-cut front at the waist, round to where the tails begin
  cuffs      the sleeve ends, a little flared, over the wrist
Women: a sash at the high waist and a trimmed edge round the neckline.
All pieces carry their swatch name and skin weights; positions are rest pose, Blender frame."""
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import pieces as P


def _FG():
    import figure as FG
    return FG


def body_tree(fig, kinds=('body', 'head')):
    mesh = fig.mesh
    sk = list(mesh['slot_kinds'])
    bm = bmesh.new(); bm.from_mesh(mesh.data)
    kill = [f for f in bm.faces if f.material_index >= len(sk) or sk[f.material_index] not in kinds]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    t = BVHTree.FromBMesh(bm); bm.free()
    return t


def chin_z(fig):
    mesh = fig.mesh; L = fig.L
    kinds = list(mesh['slot_kinds'])
    ey = L['eyeL'].y
    zs = []
    for p in mesh.data.polygons:
        if kinds[p.material_index] != 'head':
            continue
        c = p.center
        if abs(c.x) < 0.015 and c.y < ey + 0.03 and c.z > L['neck_z'] - 0.02 and c.z < L['eye_z'] - 0.05:
            zs.append(c.z)
    return min(zs) if zs else L['eye_z'] - 0.12


def neck_rings(fig, zs, n=24, cap=1.3):
    """Radial outline of neck and jaw at each height, clamped so shoulders and the chin do not blow it up."""
    FG = _FG(); L = fig.L
    c = (0.0, L['neck'].y - 0.004)
    rn = FG.body_ring(fig.mesh, L['neck_z'] + 0.035 * fig.k, c, n=n, dz=0.012, W=fig.W)
    out = []
    for z in zs:
        rr = FG.body_ring(fig.mesh, z, c, n=n, dz=0.012, W=fig.W)
        out.append(np.minimum(rr, rn * cap))
    return c, rn, out


# ----------------------------------------------------------------------------- men
def neckcloth(fig, style='bow', swatch='linen'):
    FG = _FG(); L = fig.L; k = fig.k
    cz = chin_z(fig)
    fig.chin_z = cz
    lo = getattr(fig, 'detail', 0)
    nu = 24 if not lo else 16
    nv = 6 if not lo else 4
    z0f = L['neck_z'] - 0.014 * k; z1f = cz - 0.003
    z0b = L['neck_z'] + 0.004 * k; z1b = L['neck_z'] + 0.075 * k
    rows = []
    zs_all = np.linspace(z0f, z1b, 8)
    c, rn, rings = neck_rings(fig, zs_all, n=nu, cap=1.22)
    for i in range(nv):
        t = i / (nv - 1)
        row = []
        for j in range(nu):
            th = -math.pi + 2 * math.pi * (j + 0.5) / nu
            front = max(0.0, math.cos(th)) ** 1.5
            z0 = z0b + (z0f - z0b) * front; z1 = z1b + (z1f - z1b) * front
            z = z0 + (z1 - z0) * t
            # radius at this height from the rings
            zi = np.interp(z, zs_all, np.arange(len(zs_all)))
            a = int(math.floor(zi)); f = zi - a; b = min(a + 1, len(zs_all) - 1)
            r = FG.interp_ring(rings[a], th) * (1 - f) + FG.interp_ring(rings[b], th) * f
            wrap = 0.0009 * math.sin(t * math.pi * 4 + th * 0.7)
            puff = (0.003 + 0.004 * front) * math.sin(math.pi * (0.15 + 0.85 * t)) + 0.005
            row.append(FG.ring_point(c, r + puff + wrap, th, z))
        rows.append(row)
    o = P.grid_surface('cravat', rows, closed_u=True, swatch=swatch, flip=False)
    out = [o]
    # bow or knot in front, a third of the way up
    zc = z0f + 0.35 * (z1f - z0f)
    zi = np.interp(zc, zs_all, np.arange(len(zs_all)))
    r0 = FG.interp_ring(rings[int(zi)], 0.0) + 0.018
    cen = FG.ring_point(c, r0, 0.0, zc)
    if style in ('bow', 'knot', 'ends'):
        out.append(P.ellipsoid('cravat_knot', cen + Vector((0, 0.003, 0)), (0.013 * k, 0.009, 0.011 * k), segs=8, rings=4, swatch=swatch))
    if style == 'knot':
        for s in (1, -1):
            pts = [cen + Vector((s * 0.004, -0.003, -0.006)), cen + Vector((s * 0.01, -0.004, -0.022 * k)), cen + Vector((s * 0.013, -0.002, -0.036 * k))]
            rowsE = [[p + Vector((-0.007, 0, 0)), p + Vector((0.007, 0, 0))] for p in pts]
            e = P.grid_surface('cravat_end', rowsE, swatch=swatch)
            P.solidify(e, 0.002)
            out.append(e)
    if style == 'bow':
        for s in (1, -1):
            m = Matrix.Rotation(math.radians(-18 * s), 4, 'Y')
            lp = P.ellipsoid('cravat_loop', (0, 0, 0), (0.02 * k, 0.007, 0.011 * k), segs=8, rings=4, swatch=swatch, m=m)
            lp.data.transform(Matrix.Translation(cen + Vector((s * 0.021 * k, 0.004, 0.001))))
            out.append(lp)
            # short ends falling below the bow
            pts = [cen + Vector((s * 0.008, -0.002, -0.006)), cen + Vector((s * 0.016, -0.0035, -0.03 * k)), cen + Vector((s * 0.02, -0.002, -0.05 * k))]
            rowsE = [[p + Vector((-0.009, 0, 0)), p + Vector((0.009, 0, 0))] for p in pts]
            e = P.grid_surface('cravat_end', rowsE, swatch=swatch)
            P.solidify(e, 0.002)
            out.append(e)
    elif style == 'ends':
        for s in (1, -1):
            pts = [cen + Vector((s * 0.006, -0.003, -0.004)), cen + Vector((s * 0.014, -0.004, -0.04 * k)), cen + Vector((s * 0.018, -0.002, -0.075 * k))]
            rowsE = [[p + Vector((-0.012, 0, 0)), p + Vector((0.012, 0, 0))] for p in pts]
            e = P.grid_surface('cravat_end', rowsE, swatch=swatch)
            P.solidify(e, 0.002)
            out.append(e)
    for x in out:
        P.weights_fn(x, lambda co: {'Bip01 Neck': 0.65, 'Bip01 Spine2': 0.35})
    fig.cravat_top = (z1f, z1b)
    return out


def shirt_points(fig, height=1.0):
    """Stand-up shirt collar (Vatermoerder): a band showing above the cravat, rising to points by the cheeks."""
    FG = _FG(); L = fig.L; k = fig.k
    cz = getattr(fig, 'chin_z', chin_z(fig))
    z1f, z1b = fig.cravat_top
    tip_z = cz + (L['eye_z'] - cz) * 0.42 * height
    out = []
    c = (0.0, L['neck'].y - 0.004)
    ez = L['eye_z']
    for s in (1, -1):
        angs = [math.radians(a) for a in ((16, 24, 32, 44, 60, 80, 100, 120) if not getattr(fig, 'detail', 0) else (16, 28, 44, 70, 100, 120))]
        rows = []
        for t in (0.0, 0.5, 1.0):
            row = []
            for a in angs:
                th = s * a
                front = max(0.0, math.cos(a)) ** 1.5
                zb = (z1b + (z1f - z1b) * front) - 0.012
                deg = math.degrees(a)
                # top edge: low at the opening, peak by the cheek, falling toward the back
                if deg <= 30:
                    zt = zb + 0.012 + (tip_z - zb - 0.012) * ((deg - 16) / 14) ** 0.8
                else:
                    zt = tip_z - (tip_z - (z1b + 0.012)) * min(1.0, (deg - 30) / 75) ** 0.7
                z = zb + (zt - zb) * t
                rr = FG.body_ring(fig.mesh, z, c, n=36, dz=0.008, W=fig.W)
                r = FG.interp_ring(rr, th)
                r = min(r, 0.11 * k)
                row.append(FG.ring_point(c, r + 0.005 + 0.004 * t, th, z))
            rows.append(row if s > 0 else row[::-1])
        o = P.grid_surface('shirtpt', rows, swatch='linen', flip=(s < 0))
        P.solidify(o, 0.0018)
        P.weights_fn(o, lambda co: {'Bip01 Neck': 0.35, 'Bip01 Head': 0.65})
        out.append(o)
    return out


def _surface_front(tree, x, z, y_from=-1.0):
    """Point on the body surface seen from the front at (x, z)."""
    loc, n, i, d = tree.ray_cast(Vector((x, y_from, z)), Vector((0, 1, 0)), 3.0)
    return loc, n


def wv_at(fig, z):
    L = fig.L; k = fig.k
    waist = L['waist_z']; neck = L['neck_z']; chest = waist + 0.55 * (neck - waist)
    t = min(max((z - waist) / (chest + 0.08 - waist), 0), 1); t = t * t * (3 - 2 * t)
    return (0.036 + 0.036 * t) * k


def lapels(fig, tree, closed=False):
    """Turned-back lapels on the chest, broad at the top with an M-notch, narrowing to the waist."""
    L = fig.L; k = fig.k
    waist = L['waist_z']; neck = L['neck_z']
    zb = waist - 0.03 * k
    zt = neck - 0.05 * k
    out = []
    for s in (1, -1):
        rows = []
        nz = 9
        for i in range(nz):
            t = i / (nz - 1)
            z = zb + (zt - zb) * t
            xin = wv_at(fig, z) if not closed else 0.03 * k
            w = (0.022 + 0.06 * t ** 1.3) * k
            row = []
            for q, f in enumerate((0.0, 0.45, 1.0)):
                x = xin + w * f
                zz = z
                if i == nz - 1:
                    # M-notch: the middle of the top edge cut down, the outer point standing up
                    zz = z + (-0.018 * k if q == 1 else (0.01 * k if q == 2 else 0.0))
                    x = xin + w * (0.0, 0.5, 1.05)[q]
                p, n = _surface_front(tree, s * x, zz)
                if p is None:
                    p = Vector((s * x, L['yc'] - 0.12, zz)); n = Vector((0, -1, 0))
                roll = 0.004 + 0.006 * t * (1 - f)   # the roll line lifts off the chest at the top
                row.append(p + n * roll + Vector((0, -0.002, 0)))
            rows.append(row if s > 0 else row[::-1])
        o = P.grid_surface('lapel', rows, swatch='lapel', flip=(s > 0))
        P.solidify(o, 0.003)
        P.transfer_weights(o, fig.mesh)
        out.append(o)
    return out


def coat_collar(fig, swatch='collar', height=0.072, officer=False):
    """High rolled collar: stands up behind the cravat, folds over and falls outside; in front it runs down to the lapel notch."""
    FG = _FG(); L = fig.L; k = fig.k
    c = (0.0, L['neck'].y + 0.004)
    zb = L['neck_z'] - 0.03 * k
    rr = FG.body_ring(fig.mesh, zb, c, n=32, dz=0.02, W=fig.W)
    rn = FG.body_ring(fig.mesh, L['neck_z'] + 0.03 * k, c, n=32, dz=0.015, W=fig.W)
    zt_notch = L['neck_z'] - 0.05 * k
    cols = []
    ncol = 13 if not getattr(fig, 'detail', 0) else 8
    for s in (-1, 1):
        rng_ = range(ncol) if s < 0 else range(ncol - 1, -1, -1)
        for q in rng_:
            u = q / (ncol - 1)          # 0 at the front end, 1 at the centre back
            th = s * (math.radians(40) + (math.pi - math.radians(40)) * u)
            if s > 0 and q == ncol - 1:
                continue                 # centre back shared
            back = u
            r_base = min(FG.interp_ring(rr, th), FG.interp_ring(rn, th) * 1.45) + 0.012
            base = FG.ring_point(c, r_base, th, zb + 0.012 * back)
            if officer:
                h = height * k
                front_drop = 0.0
            else:
                h = height * k * (0.35 + 0.65 * back ** 0.6)
                front_drop = (1 - back) ** 2 * (zb - zt_notch + 0.01)
            base.z -= front_drop
            outw = Vector((base.x - c[0], base.y - c[1], 0)).normalized()
            top = base + Vector((0, 0, h)) + outw * (0.006 + 0.008 * back)
            if officer:
                cols.append([base, base + (top - base) * 0.5, top, top + outw * 0.004])
            else:
                fall = 0.038 * k * (0.55 + 0.45 * back)
                f1 = top + outw * 0.012 + Vector((0, 0, -0.006))
                f2 = top + outw * (0.02 + 0.01 * back) - Vector((0, 0, fall))
                cols.append([base, base + (top - base) * 0.55, top, f1, f2])
    rows = [[cols[j][i] for j in range(len(cols))] for i in range(len(cols[0]))]
    o = P.grid_surface('collar', rows, swatch=swatch, flip=True)
    P.solidify(o, 0.004)
    P.weights_fn(o, lambda co: {'Bip01 Spine2': 0.55, 'Bip01 Neck': 0.45})
    return [o]


def front_hem(fig, tree):
    """The square-cut front of the dress coat ends at the waist: a cloth edge from the front to the hip."""
    FG = _FG(); L = fig.L; k = fig.k
    z = L['waist_z'] - 0.035 * k
    c = (0.0, L['yc'])
    out = []
    rr0 = FG.body_ring(fig.mesh, z, c, n=48, dz=0.015, W=fig.W)
    rr1 = FG.body_ring(fig.mesh, z + 0.035 * k, c, n=48, dz=0.015, W=fig.W)
    for s in (1, -1):
        x0 = wv_at(fig, z)
        # angle of the front edge
        a0 = math.atan2(x0, 0.12)
        angs = np.linspace(a0, math.radians(112), 8)
        rows = []
        for t, (zz, rr) in enumerate(((z - 0.002, rr0), (z + 0.035 * k, rr1))):
            row = []
            for a in angs:
                th = s * a
                r = FG.interp_ring(rr, th) + (0.007 if t == 0 else 0.004)
                row.append(FG.ring_point(c, r, th, zz))
            rows.append(row if s > 0 else row[::-1])
        o = P.grid_surface('hem', rows, swatch='coat', flip=(s < 0))
        P.solidify(o, 0.003)
        P.transfer_weights(o, fig.mesh)
        out.append(o)
    return out


def cuffs(fig, swatch='coat', length=0.075, flare=0.006):
    """Sleeve ends over the wrists."""
    FG = _FG(); L = fig.L; k = fig.k
    mesh = fig.mesh
    co = np.array([v.co[:] for v in mesh.data.vertices], np.float32)
    W = fig.W
    ia = [FG.CAT_NAMES.index(c) for c in ('fore', 'hand')]
    out = []
    sl = L['upper'] + L['fore']
    for side in (1, -1):
        sh = Vector((L['shL'].x * side, L['shL'].y, L['shL'].z))
        el = Vector((L['elbowL'].x * side, L['elbowL'].y, L['elbowL'].z))
        wr = Vector((L['wristL'].x * side, L['wristL'].y, L['wristL'].z))
        ax = (wr - el).normalized()
        sel = (W[:, ia[0]] > 0.5) & (np.sign(co[:, 0]) == side)
        pts = co[sel]
        rows = []
        for t, a in enumerate((sl - 0.012 * k - length * k, sl - 0.012 * k)):
            cen = el + ax * (a - L['upper'])
            # local frame
            up = Vector((0, 0, 1)); x = ax.cross(up).normalized(); y = ax.cross(x)
            d = pts - np.array(cen[:])
            along = d @ np.array(ax[:])
            near = np.abs(along) < 0.015
            dd = d[near] - np.outer(along[near], np.array(ax[:]))
            row = []
            for j in range(10):
                ang = 2 * math.pi * j / 10
                dirv = x * math.cos(ang) + y * math.sin(ang)
                if len(dd):
                    proj = dd @ np.array(dirv[:])
                    r = float(np.percentile(proj, 95)) if len(proj) else 0.035
                    r = max(r, 0.025)
                else:
                    r = 0.035
                row.append(cen + dirv * (r + 0.004 + flare * t))
            rows.append(row)
        o = P.grid_surface('cuff', rows, closed_u=True, swatch=swatch, flip=(side < 0))
        P.solidify(o, 0.002)
        bn = 'Bip01 %s Forearm' % ('L' if side > 0 else 'R')
        P.weights_fn(o, lambda co, bn=bn: {bn: 1.0})
        out.append(o)
    return out


def officer_sash(fig):
    """Gold and black waist sash (Feldbinde) with the knot and tassels at the left hip."""
    FG = _FG(); L = fig.L; k = fig.k
    c = (0.0, L['yc'])
    z = L['waist_z'] - 0.005
    rows = []
    for dz in (-0.03 * k, 0.0, 0.03 * k):
        rr = FG.body_ring(fig.mesh, z + dz, c, n=24, dz=0.015, W=fig.W)
        rows.append([FG.ring_point(c, FG.interp_ring(rr, -math.pi + 2 * math.pi * (j + 0.5) / 24) + 0.008, -math.pi + 2 * math.pi * (j + 0.5) / 24, z + dz) for j in range(24)])
    o = P.grid_surface('sash', rows, closed_u=True, swatch='sash')
    P.solidify(o, 0.003)
    out = [o]
    for i, dx in enumerate((0.0, 0.025)):
        p = FG.ring_point(c, 0.17 * k, math.radians(70), z - 0.06 * k - i * 0.02)
        out.append(P.ellipsoid('tassel', p + Vector((dx * 0.3, 0, 0)), (0.016, 0.016, 0.05 * k), segs=6, rings=4, swatch='sash'))
    for x in out:
        P.transfer_weights(x, fig.mesh)
    return out


# ----------------------------------------------------------------------------- women
def waist_band(fig, swatch='band'):
    FG = _FG(); L = fig.L; k = fig.k
    c = (0.0, L['yc'])
    z = L['waist_z']
    rows = []
    for dz in (-0.017 * k, 0.017 * k):
        rr = FG.body_ring(fig.mesh, z + dz, c, n=28, dz=0.012, W=fig.W)
        rows.append([FG.ring_point(c, FG.interp_ring(rr, -math.pi + 2 * math.pi * (j + 0.5) / 28) + 0.004, -math.pi + 2 * math.pi * (j + 0.5) / 28, z + dz) for j in range(28)])
    o = P.grid_surface('band', rows, closed_u=True, swatch=swatch)
    P.solidify(o, 0.002)
    P.transfer_weights(o, fig.mesh)
    return [o]


def neckline_trim(fig, zn_fn, swatch='trim'):
    """A narrow lace or blonde edge standing off the low neckline."""
    FG = _FG(); L = fig.L; k = fig.k
    c = (0.0, L['yc'])
    rows = []
    for t in (0.0, 1.0):
        row = []
        for j in range(32):
            th = -math.pi + 2 * math.pi * (j + 0.5) / 32
            z = zn_fn(th) - 0.004 + 0.014 * k * t
            rr = FG.body_ring(fig.mesh, z, c, n=32, dz=0.01, W=fig.W, exclude=('fore', 'hand'))
            row.append(FG.ring_point(c, FG.interp_ring(rr, th) + 0.003 + 0.005 * t, th, z))
        rows.append(row)
    o = P.grid_surface('trim', rows, closed_u=True, swatch=swatch)
    P.solidify(o, 0.0015)
    P.transfer_weights(o, fig.mesh)
    return [o]


def buckles(fig, swatch='metal'):
    """Shoe buckles (Thalberg: "shoes with buckles"): a flat rectangular frame on the instep of each shoe,
    about 30 by 24 mm, lying on the leather, riding with the foot."""
    import rbx
    L = fig.L; tree = body_tree(fig, kinds=('body',))
    out = []
    for side, s in ((1, 'L'), (-1, 'R')):
        an = Vector((L['ankleL'].x * side, L['ankleL'].y, L['ankleL'].z))
        try:
            toe = rbx.rest_head(fig.arm, f'{s} Toe0')
        except KeyError:
            toe = an + Vector((0, -0.12, -0.06))
        p = an + (toe - an) * 0.62
        hit = tree.ray_cast(Vector((p.x, p.y, an.z - 0.005)), Vector((0, 0, -1)))   # under the trouser hem
        if hit[0] is None:
            continue
        c, n = hit[0], hit[1].normalized()
        if n.z < 0.3:
            n = Vector((0, 0, 1))
        f = Vector((toe.x - an.x, toe.y - an.y, 0)).normalized()
        f = (f - n * f.dot(n)).normalized(); x = f.cross(n).normalized()
        hw, hl, out_, t = 0.015, 0.012, 0.0035, 0.0028
        frame = []
        for (a, b) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            frame.append((a, b))
        verts = []; faces = []
        # a rim of four bars: outer and inner rectangle, top and bottom faces
        for lift in (out_, out_ + t):
            for sc in (1.0, 0.62):
                for a, b in frame:
                    verts.append(c + n * lift + x * (a * hw * sc) + f * (b * hl * sc))
        def q(i0, i1, i2, i3): faces.append((i0, i1, i2, i3))
        # indices: layer 0 outer 0-3, inner 4-7; layer 1 outer 8-11, inner 12-15
        for i in range(4):
            j = (i + 1) % 4
            q(8 + i, 8 + j, 12 + j, 12 + i)          # top
            q(0 + j, 0 + i, 4 + i, 4 + j)            # bottom
            q(0 + i, 0 + j, 8 + j, 8 + i)            # outer side
            q(4 + j, 4 + i, 12 + i, 12 + j)          # inner side
        uvs = [[(0, 0), (1, 0), (1, 1), (0, 1)]] * len(faces)
        o = P.make_mesh('buckle', [tuple(v) for v in verts], faces, uvs=uvs, swatch=swatch, smooth=False)
        P.weights_fn(o, lambda co, bn=f'Bip01 {s} Foot': {bn: 1.0})
        out.append(o)
    return out
