"""Copies the figures this place uses from the people workshop (~/projects/vrtor-people, assets-src/people/out and
work/*.json) into apps/galilee/public/people/, with manifest.json: one entry per figure and pose, as the workshop
writes them (file, lo, figure, pose, triangles, floor, height, extras). Poses not made yet are skipped; people.js
puts a plain stand-in in their place. Then keep only the files people.js picks (run the page with ?debug and
__galilee.people.arrange each stop; each role keeps figure man<i>): the rest are deleted from public/people by hand. Run: python3 assets-src/galilee/copy_people.py [workshop root]"""
import json, shutil, sys
from pathlib import Path

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else Path.home() / 'projects/vrtor-people') / 'assets-src/people'
OUT = Path(__file__).resolve().parents[2] / 'apps/galilee/public/people'
POSES = {'sit_thwart', 'row', 'grip_gunwale', 'bail', 'haul_sail', 'helmsman', 'cower', 'kneel', 'stand'}
JESUS = {'asleep_stern', 'calm_storm'}
WANT = sorted(p.stem for p in (SRC / 'out').glob('*.glb') if not p.stem.endswith('.lo') and (
    (p.stem.split('__')[0] == 'jesus' and p.stem.split('__')[1] in JESUS) or
    (p.stem.split('__')[0].startswith('man') and p.stem.split('__')[1] in POSES)))
OUT.mkdir(parents=True, exist_ok=True)
entries = []
for name in WANT:
    glb, meta = SRC / 'out' / f'{name}.glb', SRC / 'work' / f'{name}.json'
    if not glb.exists() or not meta.exists():
        continue
    shutil.copy2(glb, OUT / glb.name)
    e = json.loads(meta.read_text())
    e.pop('lo', None)
    entries.append(e)
    print(f'{name}: {e["triangles"]} triangles')
(OUT / 'manifest.json').write_text(json.dumps(entries, indent=1) + '\n')
