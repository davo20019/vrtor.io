"""The triangles made small: sorted along a curve that keeps neighbours together (which a graphics chip likes too), each number
kept as its difference from the one before, and gzipped. land.js undoes it."""
import gzip
import numpy as np

def spread(x):
    x = x & 0xffff; x = (x | x << 8) & 0xff00ff; x = (x | x << 4) & 0xf0f0f0f; x = (x | x << 2) & 0x33333333
    return (x | x << 1) & 0x55555555

def pack(blob, chunks):
    out, made = bytearray(), []
    for id_, lo, size, verts, v_at, tris, i_at, big in chunks:
        q = np.frombuffer(blob, '<u2', verts * 4, v_at).reshape(-1, 4)[:, :3]
        ix = np.frombuffer(blob, '<u4' if big else '<u2', tris * 3, i_at).astype('i8').reshape(-1, 3)
        c = q.astype('i8')[ix].sum(1) // 3
        ix = ix[np.argsort(spread(c[:, 0]) | spread(c[:, 2]) << 1)].ravel()
        u, first = np.unique(ix, return_index=True); order = u[np.argsort(first)]      # points in the order they are met
        new = np.empty(verts, 'i8'); new[order] = np.arange(verts); ix = new[ix]
        top = np.concatenate([[0], np.maximum.accumulate(ix) + 1])[:-1]
        if len(out) % 4: out += bytes(4 - len(out) % 4)
        v = len(out); out += np.diff(q[order].astype('i4'), axis=0, prepend=0).astype('<u2').T.tobytes()
        if len(out) % 4: out += bytes(4 - len(out) % 4)
        i = len(out); out += (top - ix).astype('<u4' if big else '<u2').tobytes()
        made.append([id_, lo, size, verts, v, tris, i, big])
    return gzip.compress(bytes(out), 9, mtime=0), made
