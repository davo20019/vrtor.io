"""Writes out/manifest.json from work/<name>.json entries for the files in out/, and joins each file's review
renders into one picture in the previews folder: python3 manifest.py"""
import json
import os
from pathlib import Path
from cast import FIGURES
from poses import POSES

HERE = Path(__file__).resolve().parent
WORK, OUT = HERE / 'work', HERE / 'out'
PREVIEW = Path(os.environ.get('PEOPLE_PREVIEW', Path.home() / 'projects/vrtor-notes/people/previews'))

ANIMAL = {
    'donkey': ('donkey', None, 'adult', 'grey-dun donkey, about 1.1 m at the withers, a folded mantle over its back as the saddle'),
    'colt': ('donkey', None, 'young', 'young donkey (the colt of Mark 11:2), 0.86 m at the withers, folded mantle on its back'),
    'sheep': ('sheep', None, 'adult', 'sheep, unwashed fleece'),
    'dovecage': ('object', None, None, 'wicker cage with two doves, as sold in the Temple court'),
    'burial': ('object', None, None, 'linen burial'),
}
BURIAL = {
    'body': 'the body wound in a linen shroud bound with strips, lying on its back',
    'bier': 'the wound body on a wooden bier with two carrying poles at the carriers\' hand height',
    'cloths': 'the linen shroud and strips lying collapsed on the bench, the body gone',
    'headcloth': 'the face cloth, rolled up, lying apart',
}
CLIP = {'walk': 'walking in place, one stride cycle', 'idle': 'standing, shifting weight and looking about',
        'wave_branch': 'waving a palm branch overhead', 'row': 'rowing seated on a thwart, one stroke', 'bail_loop': 'seated, scooping water with a bowl and throwing it over the side, looping',
        'bail': 'seated, scooping water with a bowl and throwing it over the side'}


def main():
    entries = []
    for j in sorted(WORK.glob('*__*.json')):
        e = json.loads(j.read_text())
        f = OUT / e['file']
        if not f.exists():
            continue
        e['bytes'] = f.stat().st_size
        lo = OUT / e.get('lo', '')
        if e.get('lo') and lo.exists():
            e['lo_bytes'] = lo.stat().st_size
        fid, pose = e['figure'], e['pose']
        if fid in FIGURES:
            s = FIGURES[fid]
            e['sex'] = {'m': 'male', 'f': 'female', 'c': 'male' if fid == 'boy' else 'female'}[s['sex']]
            e['age'] = s['age']
            e['height_m'] = s['height']
            what = CLIP.get(pose) or POSES.get(pose, {}).get('note', pose)
            e['description'] = f"{s.get('text', fid)}; {what}"
            if fid == 'jesus':
                e['description'] += '; to be seen from the side and behind (hood, hair at the temple, beard line), the face left in the hood\'s shadow'
        else:
            kind, sex, age, text = ANIMAL.get(fid, ('object', None, None, fid))
            e['sex'], e['age'] = sex, age
            e['description'] = BURIAL.get(pose, text) if fid == 'burial' else text
        e.pop('origin', None)
        entries.append(e)
    doc = dict(units='metres', up='+Y', forward='+Z (the figure faces +Z)', textures='one material, one 1024 KTX2 texture (512 in .lo)',
               compression='KHR_draco_mesh_compression, KHR_texture_basisu',
               origin='standing: on the ground between the feet; seated: on the seat top (extras.surfaceHeight is the seat height above the feet); lying: on the surface under the body',
               files=entries)
    (OUT / 'manifest.json').write_text(json.dumps(doc, indent=1))
    print('MANIFEST', len(entries))
    # One review picture per file.
    try:
        from PIL import Image
    except ImportError:
        return
    for e in entries:
        name = e['file'][:-4]
        ims = [PREVIEW / f'{name}_{v}.png' for v in ('front', 'side', 'back')]
        ims = [p for p in ims if p.exists()] or sorted(PREVIEW.glob(f'{name}_?_side.png'))
        if not ims:
            continue
        ims = [Image.open(p).convert('RGB') for p in ims]
        W = Image.new('RGB', (sum(i.width for i in ims), ims[0].height))
        x = 0
        for i in ims:
            W.paste(i, (x, 0))
            x += i.width
        W.save(PREVIEW / f'{name}.jpg', quality=86)


if __name__ == '__main__':
    main()
