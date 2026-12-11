"""One synapse, close: the two cells from the scan, everything round them, and the microscope's own pictures.
-> apps/brain/public/synapse/{mesh.bin, em/000.avif...}, work/syn_*.npz
Here the frame is not turned: x across the picture (stretched back), y up it, z into the stack, micrometres from the synapse."""
import os, sys, json, numpy as np
from PIL import Image
from scipy import ndimage as nd
from skimage.measure import marching_cubes
import h01, frame
from meshing import *
from remesh import remesh
from pack import vertices, code, write
W = os.environ.get('WORK', '/private/tmp/claude-501/s/211242332978/scratchpad/brain/work')
OUT = os.path.join(os.path.dirname(__file__), '../../apps/brain/public/synapse'); os.makedirs(OUT + '/em', exist_ok=True)
AT = np.array([319730, 200602, 2350]); POST = 3896803064; POST_PROOF = 3955003482; PRE = 40943659015
HALF = np.array([3.6, 3.0, 2.4]); S = frame.STRETCH
def em():
    fn = W + '/syn_em.npy'
    if not os.path.exists(fn):
        V = h01.Volume('20210601/4nm_raw'); c = AT * [2, 2, 1]; h = np.ceil(HALF / [.004 * S, .004, .033]).astype(int) + 2
        np.save(fn, V.block(0, c - h, c + h + 1, workers=24))
    a = np.load(fn); print('em', a.shape); n = np.array(a.shape); mid = (n - 1) // 2
    px = 0.006; w, hh = int(2 * HALF[0] / px), int(2 * HALF[1] / px)
    X = (np.arange(w) + .5) * px - HALF[0]; Y = HALF[1] - (np.arange(hh) + .5) * px
    sx = X / (.004 * S) + mid[0]; sy = -Y / .004 + mid[1]
    gy, gx = np.meshgrid(sy, sx, indexing='ij'); k = 0; zs = []
    # A few sections have pieces of the picture out of place. Of every two sections the one more like its neighbours is kept.
    small = np.stack([nd.gaussian_filter(a[:, :, i].astype('f4'), 5)[::5, ::5].ravel() for i in range(a.shape[2])]); small -= small.mean(1, keepdims=True); small /= small.std(1, keepdims=True)
    like = (small[1:] * small[:-1]).mean(1); score = np.r_[0, np.minimum(like[1:], like[:-1]), 0]; cut = np.percentile(score, 12)
    for z0 in range(mid[2] - 72, mid[2] + 72, 2):
        z = max((z0, z0 + 1), key=lambda q: score[q] + (9 if q == mid[2] else 0))
        if score[z] < cut and z != mid[2]: print('skip', z, score[z].round(2)); continue
        im = nd.map_coordinates(nd.gaussian_filter(a[:, :, z].astype('f4'), 1.2), [gx, gy], order=1)
        lo, hi = np.percentile(im, [1, 99]); im = np.clip((im - lo) / (hi - lo) * 255, 0, 255).astype('u1')
        Image.fromarray(im).save(f'{OUT}/em/{k:03d}.avif', quality=40); zs.append(round((z - mid[2]) * .033, 3)); k += 1
    print(k, 'sections', sum(os.path.getsize(f'{OUT}/em/{f}') for f in os.listdir(OUT + '/em')) / 1e6, 'MB'); return zs
def seg():
    fn = W + '/syn_seg.npy'
    if not os.path.exists(fn):
        V = h01.Volume('20210601/c3'); h = np.ceil(HALF / [.008 * S, .008, .033]).astype(int) + 1
        np.save(fn, V.block(0, AT - h, AT + h + 1, workers=24))
    return np.load(fn)
def all_pieces():
    a = seg()[::2, ::2, :]; print('seg', a.shape); sp = np.array([.016 * S, .016, .033]); o = (np.array(a.shape) - 1) / 2
    ids, inv = np.unique(a, return_inverse=True); inv = inv.reshape(a.shape); cnt = np.bincount(inv.ravel()); box = nd.find_objects(inv + 1); out = []
    for i in np.argsort(-cnt):
        if ids[i] in (0, POST, PRE) or cnt[i] < 2500: continue
        b = tuple(slice(max(0, s.start - 2), s.stop + 2) for s in box[i]); m = np.pad(nd.gaussian_filter(np.pad((inv[b] == i).astype('f4'), 2, mode='constant'), (.9, 1.2, .7)), 1)
        if m.max() < .55: continue
        v, f, _, _ = marching_cubes(m, .5); v = (v - 3 + [s.start for s in b] - o) * sp * [1, -1, 1]
        v, f = drop_bits(v, f, 60)
        if len(f) < 60: continue
        v = smooth(v, f, 6); v, f = simplify(v, f, .018)
        if len(f) < 12: continue
        if volume(v, f) < 0: f = f[:, ::-1]
        out.append((int(ids[i]), v, f))
    print(len(out), 'pieces', sum(len(p[2]) for p in out), 'triangles', 'not traced:', round(cnt[ids == 0].sum() / cnt.sum(), 3)); return out
def hero(vol, sid, err, r=9.0):
    c = AT * [.008, .008, .033]; v, f = h01.Meshes(vol).get(sid, 0, (c - [r, r, r], c + [r, r, r])); v = (v - c) * [S, -1, 1]
    v, f = drop_bits(v, f, 400); f = f if volume(v, f) > 0 else f[:, ::-1]; v, f = remesh(v, f, .045, 1.0, .42, 64, 800, 1.2); v = smooth(v, f, 12); v, f = simplify(v, f, err)
    return v, (f if volume(v, f) > 0 else f[:, ::-1])
if __name__ == '__main__':
    zs = em(); pieces = all_pieces(); parts = [hero('20210601/proofread_104', POST_PROOF, .008), hero('20210601/c3', PRE, .008)]
    print('heroes', [len(p[1]) for p in parts])
    # How far each point is along: the axon towards the bouton (its far end is the synapse), for the pulse.
    tip = np.array([0, 0, 0.])
    groups = {'post': [(1, *parts[0])], 'pre': [(2, *parts[1])], 'rest': [(3 + i % 250, v, f) for i, (s, v, f) in enumerate(pieces)]}
    head = {'zs': zs, 'half': HALF.tolist(), 'meshes': {}}; blobs = []; off = 0
    import scipy.sparse as sps, scipy.sparse.csgraph as cg
    for name, g in groups.items():
        V = np.concatenate([x[1] for x in g]); k = np.cumsum([0] + [len(x[1]) for x in g]); F = np.concatenate([x[2] + b for x, b in zip(g, k)]); cell = np.concatenate([np.full(len(x[1]), x[0]) for x in g])
        d = np.zeros(len(V))
        if name != 'rest':
            e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); G = sps.coo_matrix((np.linalg.norm(V[e[:, 0]] - V[e[:, 1]], axis=1) + 1e-5, (e[:, 0], e[:, 1])), (len(V), len(V))).tocsr()
            d = cg.dijkstra(G, False, int(np.linalg.norm(V - tip, axis=1).argmin())); d[~np.isfinite(d)] = 60
        lo = V.min(0); s = float((V.max(0) - lo).max())
        ve, ie, nv, ni = code(vertices(V, normals(V, F), d * 100, cell, np.full(len(V), 8.0), np.full(len(V), 1 if name == 'pre' else 0), lo, s), F); pad = lambda b: b + b'\0' * (-len(b) % 4)
        head['meshes'][name] = dict(lo=lo.tolist(), s=s, hi=V.max(0).tolist(), nv=nv, ni=ni, v=[off, len(ve)], i=[off + len(pad(ve)), len(ie)]); blobs += [pad(ve), pad(ie)]; off += len(pad(ve)) + len(pad(ie)); print(name, ni // 3)
    print('mesh', write(OUT + '/mesh.bin', head, blobs) / 1e6, 'MB')
