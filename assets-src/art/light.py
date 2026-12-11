"""The rooms' baked light, denoised, as JPEGs; the rooms' GLBs beside them; and David's GLB.

    python light.py [starry scream wave cena david]
"""
import json
import os
import shutil
import struct
import sys

import cv2
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
W = os.path.join(HERE, 'work')
APPS = os.path.join(HERE, '..', '..', 'apps')


def srgb(a):
    return np.where(a <= .0031308, a * 12.92, 1.055 * np.power(np.maximum(a, 1e-9), 1 / 2.4) - .055)


# How much of the baked light's own tint is taken out: what a camera balanced for the room's lamps does.
BALANCE = {'starry': .8, 'scream': .3, 'wave': .75, 'cena': .65, 'david': .75, 'pearl': .3, 'bosch': .6, 'saturn': .35, 'bayeux': .5, 'qin': .4, 'sistine': .8}
# The light's own tint where its picture doesn't give every place the same share (the Tribune's halls get less, and they
# are the warmest): its mean over the whole, evenly.
TINT = {'david': (1.147, 1.006, .846)}
# How bright (a percentile) the lightmap goes before it is white: less in saturn, whose windows' reveals are in full daylight.
TOP = {'saturn': 95}


def light(n, which='_light'):
    a = np.load(os.path.join(W, f'{n}{which}.npy')).astype(np.float32)
    used = a.max(2) > 0
    mean = np.float32(TINT.get(n, a[used].mean(0)))
    a = a * (mean.mean() / mean) ** (.6 if which == '_light2' else BALANCE[n])
    if which == '_light2':      # candles: golden, not green
        a = a * np.float32([1.04, .93, 1.0])
    if n == 'wave':        # so dim that what bounces off the floor colours the dark: less of that, and a little more light
        y = a.mean(2, keepdims=True)
        a = (y + (a - y) * .3 + .02) * (a.max(2, keepdims=True) > 0)
    print(n, 'tint', mean / mean.mean())
    top = float(np.percentile(a[used].max(1), 99.5 if which == '_light2' else TOP.get(n, 99.7)))
    a = np.clip(a / top, 0, 1)
    # What noise is left, off smooth plaster only: shadows' edges are kept by the filter's range.
    g = srgb(a).astype(np.float32)
    g = cv2.bilateralFilter(g, 7, .035, 3)
    g = cv2.bilateralFilter(g, 5, .02, 2)
    # Where nothing was baked (between faces, and on slivers under a texel wide, which would be black), the nearest light.
    _, near = cv2.distanceTransformWithLabels((~used).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    look = np.zeros((near.max() + 1, 3), np.float32); look[near[used]] = g[used]
    g = np.where(used[..., None], g, look[near])
    return g, top, used


def write(n):
    out = os.path.join(APPS, n, 'public', 'models')
    os.makedirs(out, exist_ok=True)
    g, top, used = light(n)
    meta = {'max': round(top, 4)}
    Image.fromarray((g * 255 + .5).astype(np.uint8)).save(os.path.join(out, 'light.jpg'), **({'quality': 90, 'subsampling': 2} if n == 'david' else {'quality': 93, 'subsampling': 0}))
    if os.path.exists(os.path.join(W, f'{n}_light2.npy')):        # the room's other light (saturn's candles)
        g, top2, _ = light(n, '_light2')
        meta['max2'] = round(top2, 4)
        Image.fromarray((g * 255 + .5).astype(np.uint8)).save(os.path.join(out, 'light2.jpg'), quality=93, subsampling=0)
    json.dump(meta, open(os.path.join(out, 'room.json'), 'w'))
    shutil.copy(os.path.join(W, f'{n}.glb'), os.path.join(out, 'room.glb'))
    print(n, 'max', top, 'used', used.mean(), {f: os.path.getsize(os.path.join(out, f)) // 1000 for f in os.listdir(out)})


def david():
    """vertex colours: rgb the baked light's square root over its scale, a the occlusion; Scan the World, CC BY-SA 4.0."""
    d, b = np.load(os.path.join(W, 'david.npz')), np.load(os.path.join(W, 'david_light.npz'))
    v, n, f, L, ao = d['v'], d['n'], d['f'], b['light'], b['ao'][:, 0]
    top = float(np.percentile(L, 99.9))
    col = np.concatenate([np.sqrt(np.clip(L / top, 0, 1)), ao[:, None]], 1)
    # Blender's frame to glTF's: x right, y up, -y towards the viewer becomes +z.
    g = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    v, n = g(v), g(n)
    lo, hi = v.min(0), v.max(0)
    q = np.zeros((len(v), 4), np.uint16); s = float((hi - lo).max())
    q[:, :3] = np.round((v - lo) / s * 65535)
    nq = np.zeros((len(v), 4), np.int16); nq[:, :3] = np.round(n * 32767)
    cq = np.round(np.clip(col, 0, 1) * 65535).astype(np.uint16)
    idx = f.astype(np.uint32).ravel()
    blobs = [q.tobytes(), nq.tobytes(), cq.tobytes(), idx.tobytes()]
    views, off = [], 0
    for k, bl in enumerate(blobs):
        views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(bl), 'target': 34962 if k < 3 else 34963, **({'byteStride': 8} if k < 3 else {})})
        off += len(bl)
    qmax, qmin = [int(i) for i in q[:, :3].max(0)], [int(i) for i in q[:, :3].min(0)]
    js = {'asset': {'version': '2.0', 'generator': 'vrtor', 'copyright': 'Scan the World, CC BY-SA 4.0'},
          'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
          'scene': 0, 'scenes': [{'nodes': [0]}],
          'nodes': [{'name': 'david', 'mesh': 0, 'translation': [float(i) for i in lo], 'scale': [s] * 3}],
          'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'COLOR_0': 2}, 'indices': 3, 'material': 0}]}],
          'materials': [{'name': 'marble', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .5}}],
          'accessors': [{'bufferView': 0, 'componentType': 5123, 'normalized': True, 'count': len(v), 'type': 'VEC3', 'min': qmin, 'max': qmax},
                        {'bufferView': 1, 'componentType': 5122, 'normalized': True, 'count': len(v), 'type': 'VEC3'},
                        {'bufferView': 2, 'componentType': 5123, 'normalized': True, 'count': len(v), 'type': 'VEC4'},
                        {'bufferView': 3, 'componentType': 5125, 'count': len(idx), 'type': 'SCALAR'}],
          'bufferViews': views, 'buffers': [{'byteLength': off}]}
    jb = json.dumps(js, separators=(',', ':')).encode(); jb += b' ' * (-len(jb) % 4)
    out = os.path.join(APPS, 'david', 'public', 'models')
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, 'david.glb'), 'wb') as fo:
        fo.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(jb) + 8 + off))
        fo.write(struct.pack('<I4s', len(jb), b'JSON') + jb + struct.pack('<I4s', off, b'BIN\0'))
        for bl in blobs:
            fo.write(bl)
    p = os.path.join(out, 'room.json')
    meta = json.load(open(p)); meta['statue'] = round(top, 4); meta['ref'] = round(float(np.percentile(L, 96)), 4); json.dump(meta, open(p, 'w'))
    print('david', len(v), 'vertices', os.path.getsize(os.path.join(out, 'david.glb')) / 1e6, 'MB; light scale', top, 'median', np.median(L))


for n in sys.argv[1:] or ['starry', 'scream', 'wave', 'cena', 'david']:
    write(n)
    if n == 'david':
        david()
