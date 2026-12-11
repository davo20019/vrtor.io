"""Smoothing, simplifying and packing meshes."""
import numpy as np, scipy.sparse as sp, scipy.sparse.csgraph as cg, meshoptimizer as mo
def compact(v, f):
    u, inv = np.unique(f, return_inverse=True); return v[u], inv.reshape(-1, 3).astype('i4')
def smooth(v, f, n=8, lam=.5, mu=-.53):
    """Taubin: takes the scan's stair-steps off without shrinking."""
    e = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0); m = len(v)
    A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (m, m)).tocsr()
    d = np.asarray(A.sum(1)).ravel(); D = sp.diags(1 / np.maximum(d, 1)); A = D @ A; alone = d == 0
    v = v.astype('f8').copy()
    for _ in range(n):
        for k in (lam, mu):
            dv = A @ v - v; dv[alone] = 0; v += k * dv
    return v
def drop_bits(v, f, least):
    """Loose pieces under `least` triangles go."""
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]]]); n, lab = cg.connected_components(sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(v), len(v))), False)
    c = np.bincount(lab[f[:, 0]], minlength=n); keep = c[lab[f[:, 0]]] >= least
    return compact(v, f[keep])
def simplify(v, f, err, least=0):
    v = np.ascontiguousarray(v, 'f4'); ix = np.ascontiguousarray(f, 'u4').ravel(); out = np.zeros(ix.size, 'u4')
    n = mo.simplify(out, ix, v, target_index_count=max(3, least * 3), target_error=err, options=mo.SIMPLIFY_ERROR_ABSOLUTE)
    return compact(v, out[:n].reshape(-1, 3).astype('i4'))
def normals(v, f):
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); out = np.zeros_like(v)
    for k in range(3):
        for d in range(3): out[:, d] += np.bincount(f[:, k], n[:, d], len(v))
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)
def volume(v, f): return np.einsum('ij,ij->i', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])).sum() / 6
