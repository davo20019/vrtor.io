"""A cell's mesh made again: the scan's own meshes have folds and slits that fall to shards when simplified. The mesh is filled
(how many times it wraps round each point of a grid, from columns of crossings), blurred a little, and skinned afresh."""
import numpy as np
from scipy import ndimage as nd
from skimage.measure import marching_cubes
from meshing import compact, smooth, drop_bits
def crossings(v, f, h):
    """Where upright lines through the grid's points go in (+1) and out (-1). v in um."""
    p = v / h + np.array([.1371, .2193, 0]); t = p[f]; xy = t[:, :, :2]
    lo = np.ceil(xy.min(1)).astype('i8'); n = np.maximum(np.floor(xy.max(1)).astype('i8') - lo + 1, 0); m = n[:, 0] * n[:, 1]
    i = np.repeat(np.arange(len(f)), m); k = np.arange(m.sum()) - np.repeat(np.cumsum(m) - m, m); x = lo[i, 0] + k % n[i, 0]; y = lo[i, 1] + k // n[i, 0]
    a, b, c = t[:, 0], t[:, 1], t[:, 2]; e = lambda p, q: (q[i, 0] - p[i, 0]) * (y - p[i, 1]) - (q[i, 1] - p[i, 1]) * (x - p[i, 0])
    wc, wa, wb = e(a, b), e(b, c), e(c, a); area = wa + wb + wc; ok = ((wa > 0) & (wb > 0) & (wc > 0)) | ((wa < 0) & (wb < 0) & (wc < 0)); i = i[ok]; area = area[ok]
    z = (wa[ok] * a[i, 2] + wb[ok] * b[i, 2] + wc[ok] * c[i, 2]) / area
    return x[ok], y[ok], z, np.where(area > 0, -1.0, 1.0)
def remesh(v, f, h=.2, blur=.65, iso=.3, T=64, least=900, thick=1.8, close=5):
    x, y, z, s = crossings(v, f, h); M = 10; parts = []; k = 0; V = []; F = []
    # every tile that a crossing falls in, its margin included
    key = lambda x, y: (x + 2 ** 20) * 2 ** 22 + (y + 2 ** 20); pieces = []
    tx, ty = x // T, y // T
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            m = np.ones(len(x), bool)
            if dx < 0: m &= x - tx * T <= M
            if dx > 0: m &= x - tx * T >= T - M
            if dy < 0: m &= y - ty * T <= M
            if dy > 0: m &= y - ty * T >= T - M
            j = np.nonzero(m)[0]; pieces.append(np.stack([key(tx[j] + dx, ty[j] + dy), j], 1))
    pieces = np.concatenate(pieces); pieces = pieces[np.argsort(pieces[:, 0], kind='stable')]; cut = np.nonzero(np.diff(pieces[:, 0]))[0] + 1
    for g in np.split(pieces, cut):
        c = int(g[0, 0]); ax = c // 2 ** 22 - 2 ** 20; ay = c % 2 ** 22 - 2 ** 20; j = g[:, 1]; X = x[j] - ax * T + M; Y = y[j] - ay * T + M; Z = z[j]; S = s[j]
        z0 = int(np.floor(Z.min())) - M - 1; n = int(np.ceil(Z.max())) + M + 2 - z0; w = T + 1 + 2 * M
        inside = (X >= 0) & (X < w) & (Y >= 0) & (Y < w); X, Y, Z, S = X[inside], Y[inside], Z[inside], S[inside]
        if not len(X): continue
        col = X * w + Y; leak = np.bincount(col, S, w * w) != 0; ok = ~leak[col]; X, Y, Z, S, col = X[ok], Y[ok], Z[ok], S[ok], col[ok]
        u = np.floor(Z + .5).astype(int); fr = u + .5 - Z; u -= z0
        a = np.bincount(col * n + u, S * fr, w * w * n) + np.bincount(col * n + u + 1, S * (1 - fr), w * w * n)
        a = np.clip(np.cumsum(a.reshape(w * w, n), 1), 0, 1).reshape(w, w, n).astype('f4')
        # A leaking line takes its neighbours' word for it.
        if leak.any(): L = leak.reshape(w, w); q = nd.uniform_filter(a, (3, 3, 1)) * 9; c_ = nd.uniform_filter((~L).astype('f4'), 3) * 9; a[L] = (q / np.maximum(c_, 1)[..., None])[L]
        # Thick parts (bodies, trunks) are blurred more than thin ones, which would vanish.
        w3 = np.clip((nd.uniform_filter(a, 7) - .4) / .25, 0, 1); a = nd.gaussian_filter(a, blur, truncate=3)
        if w3.any(): a = a * (1 - w3) + w3 * nd.gaussian_filter(nd.minimum_filter(nd.maximum_filter(a, close), close) if close else a, thick, truncate=2.5)
        a = a[M:M + T + 1, M:M + T + 1]
        if a.max() <= iso: continue
        p, q, _, _ = marching_cubes(a, iso); p = p + [ax * T - .1371, ay * T - .2193, z0]; V.append(p * h); F.append(q + k); k += len(p)
    V = np.concatenate(V); F = np.concatenate(F)
    _, ix, inv = np.unique(np.round(V / h * 1000).astype('i8'), axis=0, return_index=True, return_inverse=True); V = V[ix]; F = inv.reshape(-1)[F]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    return drop_bits(V, F, least)
