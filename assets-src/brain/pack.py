"""Cuts the tiers into square tiles and packs each tier into one file. -> apps/brain/public/cells/{near,mid,far}.bin, cells.json

File: gzip of [u32 length of header][JSON header][data]. 16 bytes a vertex: x y z as u16 within the tile's box; distance along the
branches from the cell body (u16, 0.05 um); normal (3 x i8); cell number (u8); thickness (u8, um x 30); class (u8); two spare.
Vertices and triangles are coded with meshoptimizer (MIT)."""
import gzip, json, os, struct, sys, numpy as np, meshoptimizer as mo
W = os.environ.get('WORK', '/private/tmp/claude-501/s/211242332978/scratchpad/brain/work')
OUT = os.path.join(os.path.dirname(__file__), '../../apps/brain/public/cells'); os.makedirs(OUT, exist_ok=True)
THIN = {'near': .06, 'mid': .1}   # simplified this much more (um)
SIZE = {'near': 75, 'mid': 75, 'far': 300}
def write(path, head, blobs):
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4)
    b = gzip.compress(struct.pack('<I', len(h)) + h + b''.join(blobs), 9, mtime=0); open(path, 'wb').write(b); return len(b)
def vertices(v, n, d, cell, r, c, lo, s):
    a = np.zeros((len(v), 16), 'u1')
    a[:, 0:6] = np.clip(np.round((v - lo) / s * 65535), 0, 65535).astype('<u2').view('u1').reshape(-1, 6)
    a[:, 6:8] = np.clip(np.round(d / .05), 0, 65535).astype('<u2').view('u1').reshape(-1, 2)
    a[:, 8:11] = np.round(n * 127).astype('i1').view('u1'); a[:, 11] = cell
    a[:, 12] = np.clip(np.round(r * 30), 1, 255); a[:, 13] = np.clip(c, 0, 7)
    return a
def code(a, f):
    f = np.ascontiguousarray(f, 'u4').ravel(); n = len(a); g = np.zeros_like(f); mo.optimize_vertex_cache(g, f, f.size, n)
    b = np.zeros_like(a); m = mo.optimize_vertex_fetch(b, g, a, g.size, n, a.shape[1]); b = b[:m]
    return bytes(mo.encode_vertex_buffer(b, m, b.shape[1])), bytes(mo.encode_index_buffer(g, g.size, m)), m, g.size
if __name__ == '__main__':
    cells = [c for c in json.load(open(W + '/cells.json')) if os.path.exists(f"{W}/tiers/{c['seg']}.npz")]
    import frame, tiers as tiers
    from meshing import normals
    cells = cells[:254]
    listed = [dict(id=i + 1, seg=str(c['seg']), kind=c['kind'], layer=c['layer'], at=[round(float(x), 2) for x in frame.to_place(c['um'])], proof=c['proof'], ins=c.get('NSI', 0), out=c.get('NSO', 0), exc=c.get('NSIe', 0), inh=c.get('NSIi', 0)) for i, c in enumerate(cells)]
    allc = [(i + 1, c['seg']) for i, c in enumerate(cells)] + [(255, 1)]
    for tier, T in SIZE.items():
        tiles = {}
        for k, seg in allc:
            z = np.load(f'{W}/tiers/{seg}.npz')
            if tier + '_f' not in z: continue
            v, f, n, r, d, c = [z[f'{tier}_{x}'] for x in 'vfnrdc']
            x = cells[k - 1] if k < 255 else None
            if x and tier == 'mid' and x['kind'] not in tiers.GLIA and f"skel/{seg}.npz" and os.path.exists(f'{W}/skel/{seg}.npz'):
                # Thin branches as tubes along the scan's skeleton: whole, where the simplified mesh would come apart.
                soma = frame.to_place(np.array(x['um'])); thick = (r[f].min(1) > .55) | (np.linalg.norm(v[f].mean(1) - soma, axis=1) < 26); f = f[thick]
                t = tiers.tubes(tiers.skeleton(x), None, least=4.0, tol=.9, sides=3, fat=.95, thin=.1); b = len(v)
                v = np.concatenate([v, t[0]]); n = np.concatenate([n, normals(t[0], t[1])]); r = np.concatenate([r, t[2]]); d = np.concatenate([d, t[3]]); c = np.concatenate([c, t[4]]); tube = t[1][np.linalg.norm(t[0][t[1]].mean(1) - soma, axis=1) > 24] + b
            else: tube = None
            if tier in THIN and len(f):
                ix = np.ascontiguousarray(f, 'u4').ravel(); o = np.zeros(ix.size, 'u4'); m = mo.simplify(o, ix, np.ascontiguousarray(v, 'f4'), target_index_count=3, target_error=THIN[tier], options=mo.SIMPLIFY_ERROR_ABSOLUTE); f = o[:m].reshape(-1, 3).astype('i4')
            if tube is not None: f = np.concatenate([f, tube])
            if tier == 'mid' and k < 255: listed[k - 1]['reach'] = round(float(np.percentile(np.linalg.norm(v - np.array(listed[k - 1]['at']), axis=1), 98)), 1); listed[k - 1]['box'] = [np.round(v.min(0), 1).tolist(), np.round(v.max(0), 1).tolist()]
            key = np.floor(v[f].mean(1)[:, :2] / T).astype(int); u, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
            for j, q in enumerate(u):
                if tier == 'near' and not (-4 <= q[0] < 4 and -2 <= q[1] < 2): continue
                g = f[inv == j]; w, gi = np.unique(g, return_inverse=True)
                tiles.setdefault(tuple(q.tolist()), []).append((v[w], gi.reshape(-1, 3), n[w], r[w], d[w], c[w], k))
        head = {'tile': T, 'tiles': []}; blobs = []; off = 0; tris = 0
        for q, parts in sorted(tiles.items()):
            v = np.concatenate([p[0] for p in parts]); lo = v.min(0); s = float((v.max(0) - lo).max()); base = np.cumsum([0] + [len(p[0]) for p in parts])
            a = vertices(v, np.concatenate([p[2] for p in parts]), np.concatenate([p[4] for p in parts]), np.concatenate([np.full(len(p[0]), p[6]) for p in parts]), np.concatenate([p[3] for p in parts]), np.concatenate([p[5] for p in parts]), lo, s)
            f = np.concatenate([p[1] + b for p, b in zip(parts, base)])
            ve, ie, nv, ni = code(a, f); pad = lambda b: b + b'\0' * (-len(b) % 4)
            head['tiles'].append(dict(q=q, lo=[round(float(x), 4) for x in lo], s=round(s, 4), hi=[round(float(x), 2) for x in v.max(0)], nv=nv, ni=ni, v=[off, len(ve)], i=[off + len(pad(ve)), len(ie)]))
            blobs += [pad(ve), pad(ie)]; off += len(pad(ve)) + len(pad(ie)); tris += ni // 3
        print(tier, len(tiles), 'tiles', tris, 'triangles', round(write(f'{OUT}/{tier}.bin', head, blobs) / 1e6, 2), 'MB', 'largest tile', max(t['ni'] // 3 for t in head['tiles']))
    json.dump(listed, open(f'{OUT}/cells.json', 'w'), separators=(',', ':'))
