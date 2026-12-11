"""Drops what the jar left inside the chambers: pieces as bright as fat whose surface is mostly open to a chamber.
Real fat lies on or between the walls. Changes work/real/vol.npz; needs regions.py's hollows. Run before mesh.py."""
import numpy as np
from scipy import ndimage as nd
D = dict(np.load('work/real/vol.npz')); f, fat = D['f'].astype('f4'), D['fat']
near = nd.binary_dilation(np.load('work/real/reg.npz')['hollow'] > 0, iterations=2)
l, n = nd.label(fat & (f > 0)); size = np.bincount(l.ravel(), minlength=n + 1)
edge = (l > 0) & ~nd.binary_erosion(l > 0)
share = np.bincount(l[edge & near], minlength=n + 1) / np.maximum(np.bincount(l[edge], minlength=n + 1), 1)
drop = share > 0.28; drop[0] = False; k = drop[l]
print('clots dropped', int(drop.sum()), f'{k.sum() * 0.3176 ** 3 / 1000:.1f} cm3')
g = f.copy(); g[k] = -1; g = nd.gaussian_filter(g, 0.7); reach = nd.binary_dilation(k, iterations=2) & ~nd.binary_dilation(D['mus'], iterations=1)
f[reach | k] = np.minimum(f, g)[reach | k]
t = f > 0; l, _ = nd.label(t); s = np.bincount(l.ravel()); s[0] = 0; f[t & (l != s.argmax())] = -0.3
D['f'] = f.astype('f2'); D['fat'] = fat & ~k
np.savez('work/real/vol.npz', **D)
