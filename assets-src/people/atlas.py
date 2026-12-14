"""Builds each figure's colour atlas (1024 x 1024): its face and hair recoloured, its skin, its clothes and the small
swatches, in the regions export.py maps the UVs to.
    python3 atlas.py <figure> ...     (numpy, scipy, Pillow; needs work/<figure>-masks.npz from dress.py)
Layout (u right, v up; image rows from the top):
    head  u 0-0.5, v 0.5-1      body skin  u 0.5-1, v 0.5-1
    tunic u 0-0.5, v 0-0.5 (front panel below, back panel above)
    mantle u 0.5-1, v 0.0625-0.5      swatches u 0.5-1, v 0-0.0625 (eight 64 px squares)
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
import paint
from cast import FIGURES, BODY, cut
from rb import SRC
from colour import to_lab

HERE = Path(__file__).resolve().parent
WORK = HERE / 'work'
SWATCH = ['leather', 'cord', 'linen', 'hair', 'palm', 'wood', 'tassel', 'clay']
Image.MAX_IMAGE_PIXELS = None


def tex(avatar, part):
    t = SRC / avatar / 'Textures'
    f = next(p for p in t.glob('*_color*.tga') if p.stem.split('_')[1] == part)
    return np.asarray(Image.open(f).convert('RGB'))


def build(fid):
    spec = FIGURES[fid]
    rng = np.random.default_rng(abs(hash(fid)) % 2 ** 32)
    A = np.zeros((1024, 1024, 3), np.uint8)
    donor = BODY[spec['sex']]
    # Head.
    if spec['head']:
        mk = dict(np.load(WORK / f'{fid}-masks.npz'))
        img = tex(spec['head'], 'head')
        beard = spec.get('beard')
        lab, skin = paint.recolour_head(img, mk, skin=spec.get('skin'), hair=spec.get('hair') or ((30, 24, 20) if spec.get('cap') == 'hair' else None) or (spec.get('beard') if isinstance(beard, tuple) and spec['age'] < 45 else None),
                                        beard=beard if isinstance(beard, tuple) else None, rng=rng, veil=spec.get('veil'),
                                        flatten=spec.get('cap') == 'hair', fair=spec.get('fair', False))
        A[:512, :512] = np.asarray(Image.fromarray(paint.rgb(lab)).resize((512, 512), Image.LANCZOS))
    else:
        skin = to_lab(np.array(spec['skin'], float))
        A[:512, :512] = paint.rgb(paint.flat(512, 512, (20, 16, 13), rng, 1.0))
    # Body skin.
    b = tex(donor, 'body')
    lab = paint.recolour_body(b, skin, garment_to_skin=spec['sex'] == 'c')
    A[:512, 512:] = np.asarray(Image.fromarray(paint.rgb(lab)).resize((512, 512), Image.LANCZOS))
    # Tunic: two panels, true to size.
    c = cut(spec)
    k = 1.0
    W = 2 * c['tunic']['half_width']
    Lt = 1.10 if spec['sex'] == 'm' else 1.40
    cx = 0.17 if spec['sex'] != 'c' else 0.12
    for row0, seed in ((768, 1), (512, 2)):
        pan = paint.tunic_panel(256, 512, W, Lt, spec['tunic'], spec.get('clavi'), np.random.default_rng(seed + rng.integers(1000)),
                                clavus_w=0.025 if spec['sex'] != 'c' else 0.018, clavus_x=cx)
        A[row0:row0 + 256, :512] = np.flipud(paint.rgb(pan))
    # Mantle.
    if spec.get('mantle') is not None and c['mantle']:
        m = paint.mantle(448, 512, c['mantle']['length'], c['mantle']['depth'], spec['mantle'], spec.get('mark', MARK.get(fid)), rng)
        A[512:960, 512:] = np.flipud(paint.rgb(m))
    # Swatches.
    sw = {
        'leather': paint.leather(64, 64, rng),
        'cord': paint.flat(64, 64, (120, 98, 70), rng),
        'linen': paint.wool(64, 64, (222, 214, 194), rng, linen=True),
        'hair': paint.hair(64, 64, spec.get('hair') or (34, 26, 20), rng),
        'palm': paint.flat(64, 64, (96, 112, 58), rng, 3.0),
        'wood': paint.flat(64, 64, (122, 92, 60), rng, 3.0),
        'tassel': paint.flat(64, 64, (226, 220, 204), rng, 1.5),
        'clay': paint.flat(64, 64, (168, 108, 72), rng, 3.0),
    }
    for i, n in enumerate(SWATCH):
        A[960:1024, 512 + 64 * i:512 + 64 * (i + 1)] = paint.rgb(sw[n])
    Image.fromarray(A).save(WORK / f'{fid}-atlas.png')
    print('ATLAS', fid)


# The marks woven into mantles: dark, or the cheap purple (madder over woad) on the better-off.
MARK = {'man1': (70, 52, 40), 'man2': (52, 40, 32), 'man3': (60, 42, 58), 'man4': (84, 48, 62), 'man5': (58, 46, 38),
        'man6': (40, 32, 26), 'man7': (60, 40, 52), 'man8': (40, 26, 40), 'woman1': (40, 32, 28), 'woman2': (84, 48, 62),
        'woman3': (90, 62, 40), 'woman4': (84, 48, 62), 'jesus': (92, 78, 62)}

if __name__ == '__main__':
    for f in sys.argv[1:]:
        build(f)
