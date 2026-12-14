"""Pose-dependent pieces and static posed copies: skirts draped from the posed body (a curtain
falling from the widest point above each level, with the A-line flare of 1824), coat tails,
top hats and handkerchiefs held in the hand."""
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix
import rbx, pieces as P, figure as FG


def make_proxy(fig):
    """Untouched skinned copy of the avatar body (legs included) for draping."""
    pass


def _hull2d(pts):
    pts = sorted(set(map(tuple, np.round(pts, 5))))
    if len(pts) < 3:
        return np.array(pts)
    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo = []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    up = []
    for p in reversed(pts):
        while len(up) >= 2 and cross(up[-2], up[-1], p) <= 0:
            up.pop()
        up.append(p)
    return np.array(lo[:-1] + up[:-1])


def _polar(hull, c, thetas):
    """Distance from c to the hull boundary along each direction theta (0 = -Y, pi/2 = +X)."""
    out = []
    n = len(hull)
    for th in thetas:
        d = np.array([math.sin(th), -math.cos(th)])
        best = 0.0
        for i in range(n):
            a = hull[i] - c; b = hull[(i + 1) % n] - c
            e = b - a
            M = np.array([[d[0], -e[0]], [d[1], -e[1]]])
            det = np.linalg.det(M)
            if abs(det) < 1e-12:
                continue
            t, s = np.linalg.solve(M, a)
            if t > 0 and -1e-6 <= s <= 1 + 1e-6:
                best = max(best, t)
        out.append(best)
    return np.array(out)


def posed_points(fig, obj):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    me = ev.to_mesh()
    co = np.array([v.co[:] for v in me.vertices], np.float32)
    ev.to_mesh_clear()
    return co


def skirt(fig, proxy_co, seated=False, segs=24, name='skirt'):
    """proxy_co: posed positions of the proxy body (fig.proxy vertex order)."""
    L = fig.L; k = fig.k; spec = fig.spec; d = spec['dress']
    W = fig.proxyW; rest = fig.proxy_rest
    ci = {c: FG.CAT_NAMES.index(c) for c in FG.CAT_NAMES}
    armw = W[:, ci['upper']] + W[:, ci['fore']] + W[:, ci['hand']] + W[:, ci['clav']]
    footw = W[:, ci['foot']]
    zr = rest[:, 2]
    waist = L['waist_z']
    lower = (armw < 0.2) & (footw < 0.5) & (zr < waist + 0.005)
    # waist ring anchors
    ring_sel = (armw < 0.2) & (np.abs(zr - waist) < 0.02)
    Wp = proxy_co[ring_sel]
    cxy = Wp[:, :2].mean(0)
    zc = Wp[:, 2].mean()
    pel = proxy_co[lower]
    zhem = 0.05 * k if not seated else 0.045 * k
    n_lv = 12
    ts = np.linspace(0, 1, n_lv) ** 1.25
    levels = zc - ts * (zc - zhem)
    thetas = [-math.pi + 2 * math.pi * (j + 0.5) / segs for j in range(segs)]
    flare = d.get('flare', 0.135) * (1.0 if not seated else 0.75)
    # ring 0: around the waist anchors
    rows = []
    for i, z in enumerate(levels):
        sel = pel[:, 2] >= z - 0.005
        pts = np.concatenate([pel[sel][:, :2], Wp[:, :2]], 0)
        hull = _hull2d(pts)
        r = _polar(hull, cxy, thetas)
        drop = zc - z
        row = []
        for j, th in enumerate(thetas):
            back = max(0.0, -math.cos(th))
            front = max(0.0, math.cos(th))
            off = 0.006 + flare * drop * (1.0 + 0.45 * back - 0.25 * front) * (1.0 if i > 0 else 0.0)
            if seated and drop > 0.05:
                off += 0.012
            row.append([cxy[0] + (r[j] + off) * math.sin(th), cxy[1] - (r[j] + off) * math.cos(th), z])
        rows.append(row)
    R = np.array(rows)
    # smooth radii between levels (except top) to avoid kinks
    for _ in range(2):
        R[1:-1, :, :2] = 0.25 * R[:-2, :, :2] + 0.5 * R[1:-1, :, :2] + 0.25 * R[2:, :, :2]
    # make each ring's radius monotone non-decreasing going down (fabric falls, never tucks in)
    for i in range(1, n_lv):
        for j in range(segs):
            v0 = R[i - 1, j, :2] - cxy; v1 = R[i, j, :2] - cxy
            if np.linalg.norm(v1) < np.linalg.norm(v0):
                R[i, j, :2] = cxy + v1 / (np.linalg.norm(v1) + 1e-9) * np.linalg.norm(v0)
    # hem rouleaux bulge (geometric) in the lowest rings
    rows = [[Vector(p) for p in row] for row in R[::-1]]  # bottom first (v=0 at hem)
    o = P.grid_surface(name, rows, closed_u=True, swatch='skirt', flip=False)
    # u from the back: rotate uv so u=0.5 is the front (theta=0)
    uv = o.data.uv_layers[0].data
    for l in uv:
        l.uv = ((l.uv[0] + 0.0) % 1.0001, l.uv[1])
    # petticoat cap a little above the hem (seen from below)
    zcap = zhem + 0.03
    ring = []
    for j, th in enumerate(thetas):
        p = R[-1, j]
        v = np.array(p[:2]) - cxy
        ring.append(Vector((cxy[0] + v[0] * 0.97, cxy[1] + v[1] * 0.97, zcap)))
    cen = Vector((cxy[0], cxy[1], zcap))
    verts = ring + [cen]
    faces = [(j, len(ring), (j + 1) % segs) for j in range(segs)]
    uvs = [[(0.5 + 0.5 * math.sin(thetas[j]), 0.5 - 0.5 * math.cos(thetas[j])), (0.5, 0.5),
            (0.5 + 0.5 * math.sin(thetas[(j + 1) % segs]), 0.5 - 0.5 * math.cos(thetas[(j + 1) % segs]))] for j in range(segs)]
    cap = P.make_mesh('petticoat', verts, faces, uvs, 'petticoat', smooth=False)
    return [o, cap], (cxy, zc, R)


def tails(fig, proxy_co, name='tails'):
    """Two coat tails from the back waist to the back of the knee, hanging over the seat."""
    L = fig.L; k = fig.k
    W = fig.proxyW; rest = fig.proxy_rest
    ci = {c: FG.CAT_NAMES.index(c) for c in FG.CAT_NAMES}
    armw = W[:, ci['upper']] + W[:, ci['fore']] + W[:, ci['hand']] + W[:, ci['clav']]
    footw = W[:, ci['foot']]
    zr = rest[:, 2]
    waist = L['waist_z'] - 0.02 * k
    lower = (armw < 0.2) & (footw < 0.5) & (zr < waist + 0.005) & (zr > L['knee_z'] - 0.1)
    ring_sel = (armw < 0.2) & (np.abs(zr - waist) < 0.02)
    Wp = proxy_co[ring_sel]
    cxy = Wp[:, :2].mean(0); zc = Wp[:, 2].mean()
    pel = proxy_co[lower]
    # knee height in pose: posed knee joints
    zk = min(rbx.head(fig.arm, 'L Calf').z, rbx.head(fig.arm, 'R Calf').z) + 0.03 * k
    zk = max(zk, zc - 0.62 * k)
    n_lv = 7
    levels = zc - np.linspace(0, 1, n_lv) * (zc - zk)
    out = []
    for s in (1, -1):
        rows = []
        for i, z in enumerate(levels):
            t = i / (n_lv - 1)
            sel = pel[:, 2] >= z - 0.005
            pts = np.concatenate([pel[sel][:, :2], Wp[:, :2]], 0)
            hull = _hull2d(pts)
            a_in = math.pi - 0.03
            a_out = math.pi - (1.45 - 0.75 * t)  # narrow toward the bottom
            ths = [s * (a_in + (a_out - a_in) * q) for q in np.linspace(0, 1, 4)]
            r = _polar(hull, cxy, ths)
            row = []
            for j, th in enumerate(ths):
                rr = r[j] + 0.012 + 0.03 * t * t
                row.append(Vector((cxy[0] + rr * math.sin(th), cxy[1] - rr * math.cos(th), z)))
            rows.append(row if s > 0 else row[::-1])
        o = P.grid_surface(name, rows, swatch='tails', flip=(s < 0))
        P.solidify(o, 0.005)
        out.append(o)
    return out


def top_hat(name='hat', k=1.0):
    """V&A O1140163 c.1820: 165 mm high, about 295 mm wide over the brim. Origin at brim centre, crown +Z."""
    H = 0.165
    prof = [(0.0, 0.004), (0.072, 0.004), (0.075, 0.03), (0.078, 0.09), (0.082, H - 0.01), (0.084, H), (0.0, H)]
    crown = P.lathe(name, prof, segs=14, swatch='hat')
    crown.data.transform(Matrix.Diagonal((1.0, 1.2, 1.0, 1)))  # oval: front-back longer
    P._merge(crown)
    # brim, curled up at the sides
    rows = []
    for rr, lift in ((0.08, 0.0), (0.112, 0.004), (0.13, 0.018)):
        row = []
        for j in range(14):
            a = 2 * math.pi * j / 14
            side = abs(math.cos(a))
            row.append(Vector((rr * math.cos(a), rr * 1.13 * math.sin(a), lift * (0.4 + 1.6 * side) + 0.004)))
        rows.append(row)
    brim = P.grid_surface(name + '_brim', rows, closed_u=True, swatch='hat')
    P.solidify(brim, 0.004)
    _join([crown, brim])
    crown.data.transform(Matrix.Scale(k, 4))
    return crown


def handkerchief(phase=0.0, name='hankie', size=0.4):
    """White linen handkerchief held by one corner, hanging and swinging with the wave."""
    nu, nv = 5, 6
    rows = []
    for i in range(nv):
        v = i / (nv - 1)
        w = size * 0.42 * math.sin(math.pi * min(v * 1.15, 1.0)) ** 0.8 + 0.004
        row = []
        for j in range(nu):
            u = j / (nu - 1) - 0.5
            x = u * w + math.sin(phase) * 0.22 * v * v * size
            y = 0.025 * math.sin(u * math.pi * 3 + phase + v * 2) * (0.3 + v)
            z = -v * size * 0.95
            row.append(Vector((x, y, z)))
        rows.append(row)
    o = grid_surface_local(name, rows)
    P.solidify(o, 0.002)
    return o


def grid_surface_local(name, rows):
    return P.grid_surface(name, rows, swatch='hankie')


def _join(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    return objs[0]


def attach_to_hand(obj, fig, side, grip_local=(0, 0, 0), aim_axis=None, up=None):
    """Place obj (in its own local frame) so its local origin sits at the palm centre."""
    arm = fig.arm
    h = rbx.head(arm, f'{side} Hand')
    d = rbx.hand_dir(arm, side)
    n = rbx.palm_normal(arm, side)
    palm = h + d * 0.07 * fig.k + n * 0.015
    return palm, d, n


def finish_piece(o, fig):
    """Give a posed piece its src id and TILE uv."""
    me = o.data
    if me.uv_layers:
        me.uv_layers[0].name = 'UVChannel_1'
    a = me.attributes.get('src') or me.attributes.new('src', 'INT', 'FACE')
    sid = 10 + fig.swatch_names.index(o['swatch'])
    for p in me.polygons:
        a.data[p.index].value = sid
    FG.make_tile_uv(o, fig.swatches, fig.swatch_names)
    for vg in list(o.vertex_groups):
        o.vertex_groups.remove(vg)
    return o


def static_copy(fig, name, extras=()):
    """Evaluate the posed body and join posed extras into one static mesh."""
    body = rbx.evaluated_copy(fig.mesh, name)
    for vg in list(body.vertex_groups):
        body.vertex_groups.remove(vg)
    for md in list(body.modifiers):
        body.modifiers.remove(md)
    ex = [finish_piece(o, fig) for o in extras]
    if ex:
        bpy.ops.object.select_all(action='DESELECT')
        for o in ex:
            o.select_set(True)
        body.select_set(True)
        bpy.context.view_layer.objects.active = body
        bpy.ops.object.join()
    for v in body.data.vertices:
        if v.co.z < 0.002:
            v.co.z = 0.002
    body.data.validate(verbose=False, clean_customdata=False)
    return body


def shako(name='shako', k=1.0):
    """Austrian infantry officer's shako of the 1820s: black felt, flaring a little, gold top band, leather peak."""
    prof = [(0.0, 0.0), (0.088, 0.0), (0.092, 0.06), (0.1, 0.17), (0.104, 0.2), (0.0, 0.2)]
    o = P.lathe(name, prof, segs=12, swatch='shako')
    o.data.transform(Matrix.Diagonal((1.0, 1.15, 1.0, 1)))
    P._merge(o)
    rows = []
    for rr in (0.0, 0.05):
        row = []
        for j in range(7):
            a = math.radians(-60 + 120 * j / 6)
            row.append(Vector((0.088 * math.sin(a) * (1 + rr * 4), -0.1 * math.cos(a) - rr, 0.01 - rr * 0.3)))
        rows.append(row)
    pk = P.grid_surface(name + '_peak', rows, swatch='shako')
    P.solidify(pk, 0.004)
    _join([o, pk])
    o.data.transform(Matrix.Scale(k, 4))
    return o


def palm_frame(fig, side):
    arm = fig.arm
    h = rbx.head(arm, f'{side} Hand')
    d = rbx.hand_dir(arm, side)
    n = rbx.palm_normal(arm, side)
    palm = h + d * 0.065 * fig.k + n * 0.012
    return palm, d, n


def _frame_matrix(origin, z_axis, y_hint):
    z = Vector(z_axis).normalized()
    x = Vector(y_hint).cross(z)
    if x.length < 1e-4:
        x = Vector((1, 0, 0)).cross(z)
    x.normalize(); y = z.cross(x)
    M = Matrix((x, y, z)).transposed().to_4x4()
    M.translation = origin
    return M


def hold_hat_wave(obj, fig, side='R', brim_r=0.12):
    """Hat raised in the hand, gripped by the brim, crown pointing up and out."""
    palm, d, n = palm_frame(fig, side)
    axis = (d * 0.8 + Vector((0, 0, 0.6))).normalized()
    M = _frame_matrix(palm + n * brim_r * 0.9 - d * 0.02, axis, n)
    obj.data.transform(M)
    return obj


def hold_hat_side(obj, fig, side='L', brim_r=0.12):
    """Hat carried at the side, crown down, brim in the hand (fashion plate 48713, 1824)."""
    palm, d, n = palm_frame(fig, side)
    sx = 1 if side == 'L' else -1
    out = Vector((sx, 0.15, 0)).normalized()
    M = _frame_matrix(palm + n * brim_r * 0.85 + Vector((0, 0, -0.02)), Vector((0, 0, -1)), Vector((0, -1, 0)))
    obj.data.transform(M)
    return obj


def hold_hankie(obj, fig, side='R'):
    palm, d, n = palm_frame(fig, side)
    obj.data.transform(Matrix.Translation(palm + d * 0.04))
    return obj


def shawl(fig, proxy_co, name='shawl'):
    """Long shawl draped round the back and over both arms, ends falling in front of the arms.
    Built as a curtain over the posed shoulders and arms (cashmere shawls, plates 48125, 48115)."""
    L = fig.L; k = fig.k
    W = fig.proxyW; rest = fig.proxy_rest
    ci = {c: FG.CAT_NAMES.index(c) for c in FG.CAT_NAMES}
    zr = rest[:, 2]
    keep = (W[:, ci['hand']] < 0.3) & (W[:, ci['fore']] < 0.5) & (zr < L['neck_z'] - 0.01) & (zr > L['hip_z'] - 0.1)
    pts = proxy_co[keep]
    sh = (rbx.head(fig.arm, 'L UpperArm') + rbx.head(fig.arm, 'R UpperArm')) / 2
    cxy = np.array([sh.x, sh.y + 0.0])
    ztop = sh.z + 0.035 * k
    zs = ztop - np.array([0.0, 0.05, 0.13, 0.24, 0.36, 0.46]) * k
    rows = []
    for i, z in enumerate(zs):
        sel = pts[:, 2] >= z - 0.01
        hull = _hull2d(pts[sel][:, :2]) if sel.sum() > 3 else None
        span = 2.45 - 0.12 * i
        ths = [math.pi + (-span + 2 * span * j / 12) for j in range(13)]
        ths = [(t + math.pi) % (2 * math.pi) - math.pi for t in ths]
        r = _polar(hull, cxy, ths) if hull is not None else np.full(13, 0.15)
        row = []
        for j, th in enumerate(ths):
            rr = r[j] + 0.014 + 0.004 * i
            row.append(Vector((cxy[0] + rr * math.sin(th), cxy[1] - rr * math.cos(th), z)))
        rows.append(row)
    o = P.grid_surface(name, rows, swatch='shawl', flip=True)
    P.solidify(o, 0.004)
    return [o]
