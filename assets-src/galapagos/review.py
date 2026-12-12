"""Side, top and front views of each built animal, shaded, for checking against photographs and drawings.

  uv run --no-project --with numpy --with matplotlib python assets-src/galapagos/review.py <pack.bin> <out dir> [names]

With `--over <name>=<image>:<view>:<x0>,<y0>,<x1>,<y1>` the view is drawn over a reference picture, the model's
snout and tail tip (or top and bottom) placed on the given pixels, to compare outlines.
"""
import json
import sys
from pathlib import Path

import numpy as np


def load(pack, name):
  idx = json.loads(Path(pack).with_suffix('.json').read_text())
  e = idx[name]
  buf = Path(pack).read_bytes()
  vert = np.frombuffer(buf, dtype=[('p', '<i2', 3), ('n', 'i1', 3), ('e', 'i1')], count=e['vertices'], offset=e['vertexOffset'])
  lo, hi = np.array(e['lo']), np.array(e['hi'])
  v = lo + (vert['p'].astype(float) + 32767) / 65534 * (hi - lo)
  f = np.frombuffer(buf, dtype='<u4' if e['index32'] else '<u2', count=e['indices'], offset=e['indexOffset']).reshape(-1, 3)
  return v, f.astype(int), vert['e'], e


VIEWS = {
  'side': (lambda v: (-v[:, 2], v[:, 1]), np.array([1.0, 0, 0])),     # seen from its right: snout to the left
  'top': (lambda v: (-v[:, 2], -v[:, 0]), np.array([0, 1.0, 0])),
  'front': (lambda v: (v[:, 0], v[:, 1]), np.array([0, 0, 1.0])),
}


def draw(ax, v, f, part, view):
  from matplotlib.collections import PolyCollection
  proj, toward = VIEWS[view]
  a, b = proj(v)
  depth = v @ toward
  tri = f[np.argsort(depth[f].mean(1))]
  n = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]])
  n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
  light = np.clip(np.abs(n @ (toward * 0.8 + np.array([0.2, 0.5, 0.3]))), 0.15, 1)
  colour = np.where((part[tri].max(1) > 0)[:, None], [0.85, 0.55, 0.35], [0.55, 0.62, 0.7]) * light[:, None]
  polys = np.stack([np.c_[a[t], b[t]] for t in tri.T], 1)
  ax.add_collection(PolyCollection(polys, facecolors=colour, edgecolors='none', antialiased=False))
  ax.set_aspect('equal')
  ax.autoscale()


def main():
  import matplotlib
  matplotlib.use('Agg')
  import matplotlib.pyplot as plt
  pack, out = sys.argv[1], Path(sys.argv[2])
  out.mkdir(parents=True, exist_ok=True)
  names = [a for a in sys.argv[3:] if not a.startswith('--')]
  idx = json.loads(Path(pack).with_suffix('.json').read_text())
  for name in names or idx:
    v, f, part, e = load(pack, name)
    fig, axs = plt.subplots(1, 3, figsize=(18, 5), gridspec_kw={'width_ratios': [3, 3, 1.4]})
    for ax, view in zip(axs, VIEWS):
      draw(ax, v, f, part, view)
      ax.set_title(f'{name} {view}')
      ax.grid(alpha=0.25)
    fig.tight_layout()
    fig.savefig(out / f'{name}.png', dpi=110)
    plt.close(fig)
    print('wrote', out / f'{name}.png')


if __name__ == '__main__':
  main()
