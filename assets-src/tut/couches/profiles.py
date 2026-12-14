"""Side profiles of the nine animal parts, in the animal's own plane: (N, Z) metres, N north in room coordinates,
Z above the pedestal top. Traced pixels (trace.json) go through Burton's solved cameras (cams.py) onto the plane of
each couch's east animal; the west animal is the same carving mirrored (the cards differ by 2 to 7 cm between the
two sides, within what this method can see).

  python3 assets-src/tut/couches/profiles.py [debug.png]   # writes profiles.json

020 (the lion's east side from close in front, square on) has no solved camera: the photo plane is parallel to the
animal (its body top and paws are level across the frame), so it is a similarity, set by two numbers already fixed
elsewhere: the body's top 97.5 cm above the paws (card 35: tail 155.5, rising 58 above the body; 009 agrees, 96.9),
and the back of the hind leg at N 5.438 (009).
"""
import json
import os
import sys

import numpy as np

import cams

HERE = os.path.dirname(os.path.abspath(__file__))
T = json.load(open(os.path.join(HERE, 'trace.json')))
C = json.load(open(os.path.join(HERE, 'cams.json')))

# Couches: pedestal footprint from Carter's 1:10 plan i.G.11 (antechamber-objects.md 3a). Animal planes: the
# bed (91.5 wide, card 35) between them, the animals 12 thick, 0.5 cm clearance for the hooks: centre +/- 0.5225.
COUCH = {
    'lion':  {'N': (5.35, 7.10), 'E': (0.05, 1.28)},
    'cow':   {'N': (3.12, 4.93), 'E': (0.05, 1.30)},
    'hippo': {'N': (0.88, 2.70), 'E': (0.05, 1.27)},
}
HALF = 0.5225
for c in COUCH.values():
    c['Ec'] = sum(c['E']) / 2
    c['Eeast'] = c['Ec'] + HALF

L020 = {'s': 523.0, 'x0': 100.0, 'N0': 5.427, 'y0': 728.0}   # px per m, and the anchor


def to_plane(photo, kind, px):
    px = np.asarray(px, float)
    if photo == '020':
        N = L020['N0'] + (px[:, 0] - L020['x0']) / L020['s']
        Z = (L020['y0'] - px[:, 1]) / L020['s']
        return np.stack([N, Z], 1)
    P = cams.unproject_to_plane(C[photo], px, 0, COUCH[kind]['Eeast'])
    return np.stack([P[:, 1], P[:, 2] - cams.PED], 1)


def main():
    out = {}
    for photo, ph in T.items():
        for name, poly in ph['polys'].items():
            kind = name.split('_')[0]
            q = to_plane(photo, kind, poly['px'])
            out[f'{name}@{photo}'] = {'kind': kind, 'closed': poly.get('closed', True), 'NZ': q.round(4).tolist()}
    json.dump(out, open(os.path.join(HERE, 'profiles.json'), 'w'), indent=0)
    for k, v in out.items():
        a = np.array(v['NZ'])
        print(f'{k:28s} N {a[:,0].min():.3f}..{a[:,0].max():.3f}  Z {a[:,1].min():.3f}..{a[:,1].max():.3f}')
    if len(sys.argv) > 1:
        plot(out, sys.argv[1])


def plot(out, path):
    from PIL import Image, ImageDraw
    s = 300
    im = Image.new('RGB', (int(8.0 * s), int(2.2 * s)), 'white')
    d = ImageDraw.Draw(im)
    for n in np.arange(0, 8.01, 0.1):
        d.line([(n * s, 0), (n * s, im.height)], fill=(225, 225, 225) if round(n * 10) % 10 else (150, 150, 150))
    for z in np.arange(0, 2.21, 0.1):
        y = im.height - z * s
        d.line([(0, y), (im.width, y)], fill=(225, 225, 225) if round(z * 10) % 10 else (150, 150, 150))
    for c in COUCH.values():
        d.rectangle([c['N'][0] * s, im.height - 2, c['N'][1] * s, im.height], fill=(0, 0, 0))
    cols = {'009': (200, 0, 0), '011': (0, 120, 220), '020': (0, 160, 0), '021': (200, 0, 200), 'card': (0, 0, 0)}
    for k, v in out.items():
        a = np.array(v['NZ'])
        pts = [(n * s, im.height - z * s) for n, z in a]
        if v['closed']:
            pts.append(pts[0])
        d.line(pts, fill=cols.get(k.split('@')[1], (0, 0, 0)), width=2)
    im.save(path)


if __name__ == '__main__':
    main()
