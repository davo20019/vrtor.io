"""Reads an Orbiter mesh (NASSP's LM_VC.msh) into numpy arrays, and its textures into PNGs.
    uv run --with numpy --with pillow python msh.py NASSP WORK
NASSP: a checkout of github.com/orbiternassp/NASSP. WORK: where to write (nothing in it is kept in the repository).
Axes are Orbiter's, which are Babylon's: x right, y up, z forward; metres from the middle of the cabin."""
import json
import os
import sys
import numpy as np
from PIL import Image


def read(path):
    """[{name, mat, tex, P, N, UV, T}], material names, material colours, texture names."""
    groups, mats, cols, texs = [], [], {}, []
    name, mat, tex = None, 0, 0
    with open(path, errors='replace') as f:
        for line in f:
            w = line.split()
            if not w:
                continue
            if w[0] == 'LABEL':
                name = w[1]
            elif w[0] == 'MATERIAL' and w[1].isdigit():
                mat = int(w[1])
            elif w[0] == 'TEXTURE':
                tex = int(w[1])
            elif w[0] == 'GEOM':
                nv, nt = int(w[1]), int(w[2])
                V = np.array([(next(f).split() + ['0'] * 8)[:8] for _ in range(nv)], dtype=np.float32).reshape(-1, 8)
                T = np.array([next(f).split()[:3] for _ in range(nt)], dtype=np.int32).reshape(-1, 3)
                groups.append(dict(name=name or f'group{len(groups)}', mat=mat, tex=tex, P=V[:, :3], N=V[:, 3:6], UV=V[:, 6:8], T=T))
                name = None
            elif w[0] == 'MATERIALS':
                mats = [next(f).split()[0] for _ in range(int(w[1]))]
            elif w[0] == 'MATERIAL':
                cols[w[1]] = [[float(x) for x in next(f).split()] for _ in range(4)]
            elif w[0] == 'TEXTURES':
                texs = [next(f).split()[0].replace('\\', '/') for _ in range(int(w[1]))]
    return groups, mats, cols, texs


def main(nassp, work):
    groups, mats, cols, texs = read(f'{nassp}/Meshes/ProjectApollo/LM_VC.msh')
    os.makedirs(f'{work}/tex', exist_ok=True)
    out, meta = {}, []
    for i, g in enumerate(groups):
        for k in ('P', 'N', 'UV', 'T'):
            out[f'{i}{k}'] = g[k]
        meta.append(dict(name=g['name'], mat=mats[g['mat'] - 1] if g['mat'] else None, tex=texs[g['tex'] - 1].split('/')[-1][:-4] if g['tex'] else None))
    np.savez(f'{work}/mesh0.npz', **out)
    json.dump(dict(groups=meta, colours=cols), open(f'{work}/mesh0.json', 'w'))
    for t in texs:
        try:
            im = Image.open(f'{nassp}/Textures/{t}')
            im.save(f'{work}/tex/{t.split("/")[-1][:-4]}.png')
            print(t, im.size, im.mode)
        except Exception as e:
            print(t, 'failed', e)


if __name__ == '__main__':
    main(*sys.argv[1:3])
