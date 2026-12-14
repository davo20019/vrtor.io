"""Side-by-side sheets: Burton's photo | the model through the solved camera | the two blended."""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
out = Path(sys.argv[1])
photos = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__import__('os').environ.get('TUT_RESEARCH', 'tut-research'))
S = json.loads((HERE / 'solved.json').read_text())
for i, (k, cam) in enumerate(S['cameras'].items(), 1):
    ph = Image.open(photos / cam['photo']).convert('RGB')
    rd = Image.open(out / f'render_{k}.png').convert('RGB').resize(ph.size)
    bl = Image.blend(ph, rd, 0.5)
    sheet = Image.new('RGB', (ph.size[0] * 3 + 20, ph.size[1] + 30), 'white')
    for j, im in enumerate((ph, rd, bl)):
        sheet.paste(im, (j * (ph.size[0] + 10), 30))
    d = ImageDraw.Draw(sheet)
    d.text((5, 8), f'Burton {k} (public domain)  |  chariots.glb through the solved camera  |  blended', fill='black')
    sheet.save(out / f'sheet-{i}.png')
    print(out / f'sheet-{i}.png')
