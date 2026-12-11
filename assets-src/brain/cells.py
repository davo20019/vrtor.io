"""Chooses the cells and works out, for each, where the cell body is and how far every point is along its branches. -> work/cells.json, work/skel/*.npz"""
import csv, json, os, sys, numpy as np
from concurrent.futures import ThreadPoolExecutor
from scipy.spatial import cKDTree
import scipy.sparse as sp, scipy.sparse.csgraph as cg
import h01, frame, gzip
RAW = os.environ.get('RAW', '/private/tmp/claude-501/s/211242332978/scratchpad/raw/brain'); W = os.environ.get('WORK', '/private/tmp/claude-501/s/211242332978/scratchpad/brain/work')
os.makedirs(W + '/skel', exist_ok=True)
rows = list(csv.DictReader(open(RAW + '/somas.csv')))
def num(s): return int(s) if s not in ('NULL', '') else 0
for r in rows: r['um'] = np.array([float(r['x']) * .008, float(r['y']) * .008, float(r['z']) * .033]); r['p'] = frame.to_place(r['um'])
KIND = {'PYRAMIDAL': 'pyramidal', 'SPINY_ATYPICAL': 'spiny', 'SPINY_STELLATE': 'spiny', 'INTERNEURON': 'interneuron', 'ASTROCYTE': 'astrocyte', 'MG_OPC': 'microglia', 'OLIGO': 'oligo', 'UNCLASSIFIED_NEURON': 'neuron'}
LAY = {f'Layer {i}': i for i in range(1, 7)}; LAY['White matter'] = 7
cells = []; seen = set()
for r in rows:
    s = num(r['proofread_104_rep'])
    if not s or s in seen: continue
    if r['celltype'] in ('OLIGO', 'MG_OPC') and any(num(o['proofread_104_rep']) == s and o is not r and o['celltype'] not in ('OLIGO', 'MG_OPC') for o in rows): continue
    seen.add(s); cells.append(dict(seg=s, vol='20210601/proofread_104', kind=KIND[r['celltype']], layer=LAY.get(r['layer'], 0), um=r['um'].tolist(), proof=1))
done = {num(r['c3_rep_strict']) for r in rows if num(r['proofread_104_rep'])} | seen
props = json.load(open(RAW + '/c3props.json'))['inline']; ids = [int(i) for i in props['ids']]
val = {p['id']: dict(zip(ids, p['values'])) for p in props['properties'] if p['type'] != 'tags'}
def pick(types, n, score, gap, rad):
    out = []
    c = [r for r in rows if r['celltype'] in types and num(r['c3_rep_strict']) not in done and num(r['c3_rep_strict']) and abs(r['p'][0]) < rad[0] and abs(r['p'][1]) < rad[1] and abs(r['p'][2]) < 80]
    c.sort(key=lambda r: -score(num(r['c3_rep_strict'])))
    for r in c:
        s = num(r['c3_rep_strict'])
        if score(s) <= 0 or any(np.linalg.norm(r['p'] - o['p']) < gap for o in out) or s in done: continue
        # One cell body only: two in a piece means the computer joined two cells.
        if sum(num(o['c3_rep_strict']) == s for o in rows) > 1: continue
        out.append(r); done.add(s)
        cells.append(dict(seg=s, vol='20210601/c3', kind=KIND[r['celltype']], layer=LAY.get(r['layer'], 0), um=r['um'].tolist(), proof=0))
        if len(out) == n: break
V = lambda k: lambda s: val[k].get(s) or 0
pick(('PYRAMIDAL',), 9, lambda s: V('NSp')(s) if 4000 < V('NDe')(s) < 11000 else 0, 45, (300, 200))
pick(('INTERNEURON',), 7, lambda s: V('NSI')(s) if 900 < V('NDe')(s) < 4000 else 0, 50, (300, 200))
pick(('ASTROCYTE',), 10, lambda s: V('NVx')(s) / 1e6 if V('NVx')(s) < 7e9 else 0, 45, (280, 190))
pick(('MG_OPC',), 11, lambda s: V('NVx')(s) / 1e6 if V('NVx')(s) < 1.3e9 else 0, 35, (250, 170))
pick(('OLIGO',), 18, lambda s: V('NVx')(s) / 1e6 if V('NVx')(s) < 1.5e9 else 0, 25, (240, 160))
for c in cells:
    for k in ('NSI', 'NSIe', 'NSIi', 'NSO'): c[k] = val[k].get(c['seg'], 0)
d = json.loads(gzip.open(RAW + '/proofread_104_segment_properties_info').read()) if open(RAW + '/proofread_104_segment_properties_info', 'rb').read(2) == b'\x1f\x8b' else json.load(open(RAW + '/proofread_104_segment_properties_info'))
pv = {p['id']: dict(zip([int(i) for i in d['inline']['ids']], p['values'])) for p in d['inline']['properties'] if p['type'] != 'tags'}
for c in cells:
    if c['proof']:
        for k in ('NSI', 'NSIe', 'NSIi', 'NSO'): c[k] = pv[k].get(c['seg'], 0)

skel = {v: h01.Skeletons(v) for v in ('20210601/proofread_104', '20210601/c3')}
ann = {}
for v in skel:
    p = v + '/subcompartments/annotations'; inf = h01.info(p); rel = inf['relationships'][0]
    ann[v] = (h01.Shards(p + '/' + rel['key'], rel['sharding']), inf)
def labels(c):
    """Points with a class: 0 axon, 1 dendrite, 2 astrocyte, 3 soma, 4 cilium, 5 the axon's start."""
    sh, inf = ann[c['vol']]
    b = sh.data(c['seg'])
    if b is None: return None
    n = int(np.frombuffer(b, '<u8', 1)[0]); t = np.dtype([('p', '<f4', 3), ('c', '<i4')])
    a = np.frombuffer(b, t, n, 8); return a['p'] / 1000, a['c']
def one(c):
    fn = f"{W}/skel/{c['seg']}.npz"
    if os.path.exists(fn): return
    k = skel[c['vol']].get(c['seg'])
    if k is None: c['bad'] = 1; return
    v, e = k['v'].astype('f8') * [frame.STRETCH, 1, 1], k['e']; n = len(v)
    w = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1) + 1e-6
    g = sp.coo_matrix((w, (e[:, 0], e[:, 1])), (n, n)).tocsr()
    nc, lab = cg.connected_components(g, False)
    # Pieces of skeleton left apart are joined to the main one at their nearest point.
    sizes = np.bincount(lab); order = np.argsort(-sizes); add = []
    main = lab == order[0]; t = cKDTree(v[main]); ix = np.nonzero(main)[0]
    for q in order[1:]:
        m = np.nonzero(lab == q)[0]; dd, jj = t.query(v[m]); a = dd.argmin(); add.append((m[a], ix[jj[a]], dd[a]))
    if add:
        a = np.array([x[:2] for x in add]); g = g + sp.coo_matrix(([x[2] + 1e-6 for x in add], (a[:, 0], a[:, 1])), (n, n)).tocsr()
    soma = np.array(c['um']) * [frame.STRETCH, 1, 1]
    root = np.linalg.norm(v - soma, axis=1).argmin()
    dist, pred = cg.dijkstra(g, False, root, return_predecessors=True)
    cl = np.full(n, 1)
    L = labels(c)
    if L is not None and len(L[0]):
        _, j = cKDTree(L[0] * [frame.STRETCH, 1, 1]).query(v); cl = L[1][j]
    np.savez(fn, v=k['v'], r=k['radius'] / 1000, d=dist, pred=pred, c=cl.astype('i1'), e=e)
if __name__ == '__main__':
    with ThreadPoolExecutor(6) as ex: list(ex.map(one, cells))
    import collections
    print(len(cells), collections.Counter((c['kind'], c['proof']) for c in cells), 'no skeleton', sum('bad' in c for c in cells))
    json.dump(cells, open(W + '/cells.json', 'w'))
