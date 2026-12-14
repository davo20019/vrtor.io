"""Copy the people built in assets-src/people (the vrtor-people pipeline) into apps/jerusalem/public/people.

Each built figure is one static, posed mesh with one material (<figure>__<pose>.glb, and .lo.glb with fewer
triangles). The scene asks for poses by what the person is doing; POSES maps those to the poses that pipeline
builds. A pose not built yet is left out of the manifest, and the scene draws its plain stand-in instead.

    python assets-src/jerusalem/copy_people.py [path/to/people/out]
"""
import json
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO / 'assets-src' / 'people' / 'out'
DST = REPO / 'apps' / 'jerusalem' / 'public' / 'people'

# The scene's pose -> the pipeline's poses, first one built wins. Animated poses (wave_branch, walk) are skinned and
# are left out: the scene draws every figure as one static mesh with one instance per person.
POSES = {
    'stand': ['stand'], 'walk': ['stand'], 'watch': ['watch', 'stand'], 'wave': ['palm_raised', 'stand'],
    'branch': ['palm_raised', 'stand'], 'kneel': ['kneel'], 'pray': ['pray', 'kneel'], 'sit': ['sit', 'sit_thwart'],
    'sell': ['money_changer'], 'sleep': ['asleep_tree'], 'lie': ['asleep_lying'], 'recline': ['recline'],
    'carry': ['carry_front'], 'carry_back': ['carry_back'], 'ride': ['on_donkey'], 'spread': ['spread_mantle'],
    'graze': ['graze'],
}
# The bier and the burial cloths are drawn from this place's own models (bier.py, tomb.py), not the pipeline's.
SKIP = {'burial'}


def main():
    if not (SRC / 'manifest.json').exists():
        sys.exit(f'no people built yet at {SRC}')
    built = {e['file'][:-4]: e for e in json.loads((SRC / 'manifest.json').read_text())['files'] if 'animation' not in e}
    # Every figure, the grown donkey too: Jesus rides it (Matt 21:7), the riding pose built as its pair.
    figures = sorted({b.split('__')[0] for b in built} - SKIP)
    DST.mkdir(parents=True, exist_ok=True)
    for old in DST.glob('*.glb'):
        old.unlink()
    files, needed = {}, set()
    for fig in figures:
        for pose, wants in POSES.items():
            got = next((w for w in wants if f'{fig}__{w}' in built), None)
            if got:
                e = built[f'{fig}__{got}']
                # Seated figures have their origin on the seat: lift is the seat's height over the feet.
                ex = e.get('extras') or {}
                files[f'{fig}__{pose}'] = {'file': f'{fig}__{got}', 'lift': ex.get('surfaceHeight', 0.0)}
                # A rider built as a pair with its mount: both stand at the same point with the same heading.
                if ex.get('mount'):
                    files[f'{fig}__{pose}']['mount'] = ex['mount']
                    needed.add(ex['mount'])
                needed.add(f'{fig}__{got}')
    # Each built file once: the near one for close views, the .lo one for crowds.
    for name in sorted(needed):
        for suffix in ('.glb', '.lo.glb'):
            if (SRC / f'{name}{suffix}').exists():
                shutil.copyfile(SRC / f'{name}{suffix}', DST / f'{name}{suffix}')
    (DST / 'manifest.json').write_text(json.dumps({'files': files}, indent=1))
    print(len(files), 'figure poses from', len(built), 'built (static)')


if __name__ == '__main__':
    main()
