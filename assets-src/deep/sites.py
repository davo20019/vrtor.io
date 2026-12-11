"""The baked scans (bake.py) -> what the app loads, before packing (pack.mjs).
  python3 sites.py <bake folder> [site ...]
For each place: levels it, evens out the cast of the camera's lamps, makes the sea floor beyond the scan's edge and the
floor feet stand on, and works out which parts of it the robot's lamps reach. Writes <site>.bin, <site>.json, and the
pictures <site>_c.png and <site>_n.png. Axes here: x, y level, z up; in the app: x, z up (y), y."""
import json, sys, warnings
import numpy as np
from PIL import Image
from scipy import ndimage as nd

Image.MAX_IMAGE_PIXELS = None
warnings.filterwarnings('ignore', message='.*matmul.*')   # numpy on a Mac cries wolf
out = sys.argv[1]
only = sys.argv[2:]
rng = np.random.default_rng(7)
# stand: where you arrive (x, y); look: what you face. deck: where the lander rests. rov: the robot (x, y, metres over the
# floor) and the point its lamps aim at. cast: how much of the camera's blue-green light to take out, and of its unevenness.
# ground: the colour the bare floor should average to (linear), from the same animals and rocks in MBARI's film.
SITES = {
    'garden': dict(stand=(2.4, 0.1), look=(1.6, 3.4), deck=(2.6, -2.2), rov=(6.4, 0.9, 2.6), aim=(1.6, 3.5, 0.1), chroma=0.85, level=0.45, ground=(0.062, 0.055, 0.050), rough=0.16, noise=0.10, reach=15),
    'whale': dict(stand=(-0.4, 1.9), look=(-3.3, 0.2), deck=(1.7, 2.6), rov=(1.6, -4.6, 1.8), aim=(-3.2, 0.0, 0.3), chroma=0.8, level=0.5, ground=(0.092, 0.082, 0.062), rough=0.02, noise=0.02, reach=17),
    'vent': dict(stand=(0.9, -3.5), look=(0.2, 0.0), deck=(2.6, -5.0), rov=(-4.6, -1.4, 2.6), aim=(0.1, 0.0, 1.7), own=True, ground=(0.03, 0.028, 0.026), chroma=0, level=0, rough=0.16, noise=0.14, reach=15),
}
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)

def fbm(shape, cell, seed):
    r = np.random.default_rng(seed); o = np.zeros(shape); amp = 1.0; tot = 0
    while cell >= 2:
        g = r.normal(size=(int(shape[0] / cell) + 3, int(shape[1] / cell) + 3))
        z = nd.zoom(g, (shape[0] / (g.shape[0] - 2), shape[1] / (g.shape[1] - 2)), order=3)[:shape[0], :shape[1]]
        o += z * amp; tot += amp; amp *= 0.5; cell /= 2
    return o / tot

def blur(v, w, s):
    """Average of v where w counts, spread s cells."""
    if v.ndim == 3: return np.stack([blur(v[..., k], w, s) for k in range(v.shape[2])], -1)
    return nd.gaussian_filter(v * w, s) / np.maximum(nd.gaussian_filter(w.astype(float), s), 1e-9)

def fill(v, known):
    """Carries what's known smoothly out over the rest (coarse to fine)."""
    o = np.where(known, v, 0.0); w = known.astype(float); res = o.copy(); done = known.copy()
    s = 1.0
    while not done.all() and s < 600:
        n = nd.gaussian_filter(o * w, s); d = nd.gaussian_filter(w, s)
        ok = (d > 1e-3) & ~done
        res[ok] = n[ok] / d[ok]; done |= ok; s *= 1.6
    soft = nd.gaussian_filter(res, 4)
    far = nd.distance_transform_edt(~known)
    k = np.clip(far / 12, 0, 1)
    return res * (1 - k) + soft * k

for site in (only or SITES):
    S = SITES[site]
    z = np.load(f'{out}/{site}.npz'); P = z['P'].astype(np.float64); tri = z['tri']; N = z['N']; uv = z['uv']
    img = Image.open(f'{out}/{site}_color.png').convert('RGB'); img.save(f'{out}/{site}_c.png')
    Image.open(f'{out}/{site}_normal.png').convert('RGB').save(f'{out}/{site}_n.png')
    sm = np.asarray(img.resize((2048, 2048), Image.BOX))
    ao = np.asarray(Image.open(f'{out}/{site}_ao.png').convert('L').resize((1024, 1024), Image.BOX))
    def at(a, q):
        n = a.shape[0]; return a[np.clip(((1 - q[:, 1]) * n).astype(int), 0, n - 1), np.clip((q[:, 0] * n).astype(int), 0, n - 1)]
    flat = tri.reshape(-1); nv = len(P)
    cnt = np.bincount(flat, minlength=nv).clip(1)
    lc = lin(at(sm, uv) / 255.0)
    vc = np.stack([np.bincount(flat, lc[:, k], nv) / cnt for k in range(3)], -1)
    va = np.bincount(flat, at(ao, uv) / 255.0, nv) / cnt
    vn = np.stack([np.bincount(flat, N[:, k], nv) / cnt for k in range(3)], -1); vn /= np.linalg.norm(vn, axis=1)[:, None].clip(1e-9)

    alive = np.zeros(nv); phase = np.zeros(nv)
    if site == 'garden':     # the octopuses (octopuses.py): finer there, so they can breathe
        z = np.load(f'{out}/garden_alive.npz'); alive, phase = z['w'], z['phase']
        for _ in range(2):
            busy = alive[tri].max(1) > 0.04; T = tri[busy]; ti = np.nonzero(busy)[0]
            e = np.sort(np.stack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]], 1).reshape(-1, 2), axis=1)
            ue, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.reshape(-1, 3) + nv
            a, b = ue.T; mid = (P[a] + P[b]) / 2
            off = (vn[a] * ((P[a] - mid) * vn[a]).sum(1)[:, None] + vn[b] * ((P[b] - mid) * vn[b]).sum(1)[:, None]) / 2
            mw = (alive[a] + alive[b]) / 2
            P = np.r_[P, mid + off * 0.6 * np.minimum(1, mw * 2)[:, None]]
            for nm in ('vc', 'va', 'vn', 'alive'): globals()[nm] = np.concatenate([globals()[nm], (globals()[nm][a] + globals()[nm][b]) / 2])
            vn /= np.linalg.norm(vn, axis=1)[:, None].clip(1e-9)
            phase = np.r_[phase, np.where(alive[a] > alive[b], phase[a], phase[b])]
            uvT = uv.reshape(-1, 3, 2); keep = uvT[~busy]; u0, u1, u2 = (uvT[busy][:, k] for k in range(3)); ua, ub, uc = (u0 + u1) / 2, (u1 + u2) / 2, (u2 + u0) / 2
            ia, ib, ic = inv.T
            tri = np.r_[tri[~busy], np.c_[T[:, 0], ia, ic], np.c_[ia, T[:, 1], ib], np.c_[ic, ib, T[:, 2]], np.c_[ia, ib, ic]]
            uv = np.r_[keep, np.stack([u0, ua, uc], 1), np.stack([ua, u1, ub], 1), np.stack([uc, ub, u2], 1), np.stack([ua, ub, uc], 1)].reshape(-1, 2)
            nv = len(P)
        flat = tri.reshape(-1)
    if S.get('dome'):   # the scan's floor bulges (long photo mosaics do): take the bulge out, keep the slope's bumps
        r2 = (P[:, :2] ** 2).sum(1); m = r2 > 3.2 ** 2
        A = np.c_[np.ones(m.sum()), P[m, 0], P[m, 1], r2[m]]
        k = np.linalg.lstsq(A, P[m, 2], rcond=None)[0]; print(site, 'bulge', k)
        P[:, 2] -= k[0] + k[1] * P[:, 0] + k[2] * P[:, 1] + k[3] * np.minimum(r2, 45)
    # ---- the place as a map
    R = 0.1; M = 14.0
    lo = P[:, :2].min(0) - M; hi = P[:, :2].max(0) + M
    W, H = (np.ceil((hi - lo) / R).astype(int) + 1)
    ix = ((P[:, 0] - lo[0]) / R).astype(int); iy = ((P[:, 1] - lo[1]) / R).astype(int); cell = iy * W + ix
    num = np.bincount(cell, minlength=W * H).reshape(H, W); known = num > 0
    mean = lambda q: np.bincount(cell, q, W * H).reshape(H, W) / num.clip(1)
    hmean = mean(P[:, 2])
    hmin = np.full(W * H, 1e9); np.minimum.at(hmin, cell, P[:, 2]); hmin = np.where(known, hmin.reshape(H, W), 0)
    known = nd.binary_closing(known, iterations=2) | known
    hmean = fill(hmean, num > 0); hmin = fill(hmin, num > 0)
    # ---- the floor beyond the edge
    far = nd.distance_transform_edt(~known) * R
    k = np.clip(far / 2.5, 0, 1)
    bumps = fbm((H, W), 40, 3) * S['rough'] + fbm((H, W), 10, 5) * S['noise'] * 0.5
    height = np.where(known, hmean - 0.05, hmean + bumps * k)
    if site == 'whale': height = np.where(known, hmin - 0.05 * np.clip((nd.distance_transform_edt(known) * R - 0.35) / 0.2, 0, 1), height)
    # ---- even out the picture's light
    lum = vc @ [0.2126, 0.7152, 0.0722]
    w = np.minimum(1, np.median(lum) * 2.2 / lum.clip(1e-4))   # pale animals and bones don't steer it
    cc = np.stack([mean(vc[:, k] * w) for k in range(3)], -1); cw = mean(w) * (num > 0)
    avg = np.stack([nd.gaussian_filter(cc[..., k] * (num > 0), 7) for k in range(3)], -1) / np.maximum(nd.gaussian_filter(cw, 7), 1e-6)[..., None]
    local = np.maximum(avg[iy, ix], 1e-4)
    ll = local @ [0.2126, 0.7152, 0.0722]
    g = np.array(S['ground']); gl = g @ [0.2126, 0.7152, 0.0722]
    chroma = (g / gl) / (local / ll[:, None])
    tint = chroma ** S['chroma'] * ((gl / ll) ** S['level'])[:, None] * (gl / np.median(ll)) ** (1 - S['level'])
    # what's far paler than the floor round it keeps more of its own colour
    tint = np.clip(tint, 0.25, 4.0)
    if S.get('own'): tint[:] = 1.0        # ours: its colours are already as they should be
    print(site, 'floor', np.median(local, 0).round(4), 'tint', np.median(tint, 0).round(2), np.percentile(tint, [5, 95], 0).round(2).tolist())
    # the rim of a scan is its worst-seen part, and often off-colour: our floor takes its colour from further in, and the rim is brought to match
    inside = nd.distance_transform_edt(known) * R
    sound = (num > 0) & (inside > (0 if S.get('own') else 0.8))
    gc = np.stack([fill(mean(vc[:, k] * tint[:, k] * w / 1), sound) for k in range(3)], -1)
    gc = np.stack([nd.gaussian_filter(gc[..., k], 5) for k in range(3)], -1)
    if not S.get('own'):
        rim = np.clip(1 - (nd.gaussian_filter(inside, 2)[iy, ix] - 0.15) / 0.9, 0, 1) * np.clip(1.6 - (P[:, 2] - hmin[iy, ix]) / 0.15, 0, 1)
        rim = (rim * rim * (3 - 2 * rim))[:, None]
        tint = np.clip(tint * (1 - rim) + rim * gc[iy, ix] / np.maximum(local * 0.25 + vc * w[:, None] * 0.75, 2e-3), 0.2, 7.9)
    # ---- lamps: how much of the robot's light gets to each vertex (over the map of heights)
    fine = 0.04
    fW, fH = (np.ceil((hi - lo) / fine).astype(int) + 1)
    fx = ((P[:, 0] - lo[0]) / fine).astype(int); fy = ((P[:, 1] - lo[1]) / fine).astype(int)
    fh = np.full((fH, fW), -1e9); np.maximum.at(fh, (fy, fx), P[:, 2])
    fh = np.where(fh < -1e8, nd.grey_dilation(fh, size=3), fh)
    base = nd.zoom(height, (fH / H, fW / W), order=1)[:fH, :fW]
    fh = np.where(fh < -1e8, base, fh)
    floor = lambda x, y: float(nd.map_coordinates(nd.gaussian_filter(hmin, 3), [[(y - lo[1]) / R], [(x - lo[0]) / R]], order=1)[0])
    sx, sy = S['stand']; sz = floor(sx, sy)
    rx, ry, rz = S['rov']; rz += floor(rx, ry)
    axz = floor(*S['aim'][:2]) + S['aim'][2]
    heading = np.arctan2(S['aim'][1] - ry, S['aim'][0] - rx)
    side = np.array([-np.sin(heading), np.cos(heading)]); fwd = np.array([np.cos(heading), np.sin(heading)])
    lamps = [np.r_[np.array([rx, ry]) + side * s + fwd * 1.7, rz + h] for s, h in [(-0.75, 0.15), (-0.3, -0.1), (0.3, -0.1), (0.75, 0.15)]]
    def lit(Q, QN):
        v = np.zeros(len(Q))
        for L in lamps:
            o = Q + QN * 0.05; d = L - o; clear = np.ones(len(Q))
            for t in np.geomspace(0.015, 0.9, 46):
                q = o + d * t
                a = fh[np.clip(((q[:, 1] - lo[1]) / fine).astype(int), 0, fH - 1), np.clip(((q[:, 0] - lo[0]) / fine).astype(int), 0, fW - 1)]
                clear = np.minimum(clear, np.clip((q[:, 2] - a) / 0.03 + 1, 0, 1))
            v += clear / len(lamps)
        return v
    vis = lit(P, vn)
    print(site, 'lit', vis.mean().round(2))
    # ---- apron mesh: a coarse grid everywhere the scan isn't (and a little under its edge)
    step = 2
    inner = nd.binary_erosion(known, iterations=9 if site == 'whale' else 4)
    cx, cy = (sx - lo[0]) / R, (sy - lo[1]) / R
    yy, xx = np.mgrid[0:H, 0:W]
    near = np.hypot(xx - cx, yy - cy) * R < S['reach']
    gy, gx = np.mgrid[0:H - step:step, 0:W - step:step]
    use = near[gy, gx] & ~(inner[gy, gx] & inner[gy + step, gx] & inner[gy, gx + step] & inner[gy + step, gx + step])
    ids = -np.ones((H, W), int); gxs, gys = gx[use], gy[use]
    for dy, dx in [(0, 0), (0, step), (step, 0), (step, step)]: ids[gys + dy, gxs + dx] = 1
    py, px = np.nonzero(ids == 1); ids[py, px] = np.arange(len(py))
    aP = np.c_[lo[0] + px * R, lo[1] + py * R, height[py, px]]
    dzx = np.gradient(height, R, axis=1)[py, px]; dzy = np.gradient(height, R, axis=0)[py, px]
    aN = np.c_[-dzx, -dzy, np.ones(len(px))]; aN /= np.linalg.norm(aN, axis=1)[:, None]
    q0, q1, q2, q3 = ids[gys, gxs], ids[gys, gxs + step], ids[gys + step, gxs], ids[gys + step, gxs + step]
    aT = np.r_[np.c_[q0, q1, q3], np.c_[q0, q3, q2]]
    aC = gc[py, px] * (0.72 if site == 'whale' else 1); aV = lit(aP, aN)
    edge = np.clip((S['reach'] - np.hypot(px - cx, py - cy) * R) / 4, 0, 1)
    # ---- the floor for feet: not on the bones or the chimney, not too steep
    fl = nd.gaussian_filter(hmin, 2.2)
    tall = (hmean - nd.percentile_filter(hmin, 30, size=15)) > (0.45 if site == 'garden' else 0.22)
    steep = np.hypot(np.gradient(fl, R, axis=0), np.gradient(fl, R, axis=1)) > 0.9
    ok = near & ~nd.binary_dilation(tall & known, iterations=1) & ~steep & (np.hypot(xx - cx, yy - cy) * R < 9.5)
    lab, n = nd.label(ok); ok = lab == lab[int(cy), int(cx)]
    st = 2
    fgy, fgx = np.mgrid[0:H - st:st, 0:W - st:st]
    fu = ok[fgy, fgx] & ok[fgy + st, fgx] & ok[fgy, fgx + st] & ok[fgy + st, fgx + st]
    fi = -np.ones((H, W), int); a, b = fgy[fu], fgx[fu]
    for dy, dx in [(0, 0), (0, st), (st, 0), (st, st)]: fi[a + dy, b + dx] = 1
    qy, qx = np.nonzero(fi == 1); fi[qy, qx] = np.arange(len(qy))
    fP = np.c_[lo[0] + qx * R, lo[1] + qy * R, fl[qy, qx] + 0.02]
    fT = np.r_[np.c_[fi[a, b], fi[a, b + st], fi[a + st, b + st]], np.c_[fi[a, b], fi[a + st, b + st], fi[a + st, b]]]
    print(site, 'apron', len(aT), 'floor', len(fT), 'area', len(fT) * 0.02)

    O = np.array([sx, sy, sz]); app = lambda q: (np.asarray(q) - O)[..., [0, 2, 1]]
    meta = dict(look=app([*S['look'], floor(*S['look'])]).round(3).tolist(), deck=app([*S['deck'], floor(*S['deck'])]).round(3).tolist(),
                rov=app([rx, ry, rz]).round(3).tolist(), aim=app([*S['aim'][:2], axz]).round(3).tolist(),
                lamp=app(np.mean(lamps, 0)).round(3).tolist(), origin=O.round(3).tolist())
    if site == 'whale':     # the rim's last hand's breadth is smeared: cut it off, where it's only mud
        ragged = nd.gaussian_filter(inside, 1.5) + fbm((H, W), 8, 9) * 0.12
        cut = (ragged[iy, ix] < 0.42) & (P[:, 2] - hmin[iy, ix] < np.where(ragged[iy, ix] < 0.3, 0.3, 0.12))
        keep = ~cut[tri].any(1); tri = tri[keep]; uv = uv.reshape(-1, 3, 2)[keep].reshape(-1, 2); flat = tri.reshape(-1)
    # the scan's corners: split where the picture's seams are
    key = np.c_[flat, (uv * 8192).round().astype(int)]
    u, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
    first = np.zeros(len(u), int); first[inv] = np.arange(len(inv))
    vi = u[:, 0]
    blob = {
        'P': app(P[vi]), 'N': vn[vi][:, [0, 2, 1]], 'U': np.c_[uv[first, 0], 1 - uv[first, 1]], 'T': tint[vi], 'A': va[vi], 'V': vis[vi], 'L': alive[vi], 'F': phase[vi],
        'I': inv.reshape(-1, 3), 'aP': app(aP), 'aN': aN[:, [0, 2, 1]], 'aC': aC, 'aV': aV, 'aE': edge, 'aI': aT, 'fP': app(fP), 'fI': fT,
    }
    off = 0; head = {}
    with open(f'{out}/{site}.bin', 'wb') as f:
        for name, v in blob.items():
            v = np.ascontiguousarray(v, dtype=np.uint32 if name in ('I', 'aI', 'fI') else np.float32)
            head[name] = [off, int(v.size)]; f.write(v.tobytes()); off += v.nbytes
    meta['parts'] = head
    if S.get('own'):     # where the tubeworms stand (place, way they lean, length, seed) and the smoke comes out
        z = np.load(f'{out}/{site}_life.npz'); w = z['worms']
        worms = np.c_[app(w[:, :3]), w[:, 3:6][:, [0, 2, 1]], w[:, 6:]]
        json.dump(dict(worms=worms.round(3).tolist(), smoke=app(z['smoke']).round(3).tolist()), open(f'{out}/{site}_life.json', 'w'))
    json.dump(meta, open(f'{out}/{site}.json', 'w'))
    np.savez_compressed(f'{out}/{site}_map.npz', height=hmean, lo=lo, R=R, O=O)
    print(site, 'verts', len(vi), 'tris', len(tri), {k: v for k, v in meta.items() if k != 'parts'})
