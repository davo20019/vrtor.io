"""Review sheets: Burton photo | render through its solved camera (all groups) | render of this group alone blended
over the photo; and a sheet of extra views of objects no available photo shows. Photos are read from the research
folder and never copied into the repo.

  python3 sheets.py <render dir (all groups)> <render dir (--only-mine)> <views dir> <out dir>
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

PHOTOS = Path(__import__('os').environ.get('TUT_RESEARCH', 'tut-research')) / 'photos'
SHOTS = {'011': 'Burton_album2_011_neg_p0011.jpg', '012': 'Burton_album2_012_neg_p0012.jpg', '018': 'Burton_album2_018_neg_p0018.jpg'}


def label(im, text):
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 8 * len(text) + 10, 18], fill=(0, 0, 0))
    d.text((5, 3), text, fill=(255, 255, 255))
    return im


def main():
    full, mine, views, out = map(Path, sys.argv[1:5])
    out.mkdir(parents=True, exist_ok=True)
    for i, (k, f) in enumerate(SHOTS.items(), 1):
        a = Image.open(PHOTOS / f).convert('RGB')
        b = Image.open(full / f'render_{k}.png').convert('RGB').resize(a.size)
        c = Image.blend(a, Image.open(mine / f'render_{k}.png').convert('RGB').resize(a.size), 0.5)
        w, h = a.size
        s = Image.new('RGB', (w * 3 + 20, h), 'white')
        for j, (im, t) in enumerate(((a, f'Burton {k}'), (b, 'render, all groups'), (c, 'objects_east over photo'))):
            s.paste(label(im.copy(), t), (j * (w + 10), 0))
        s.save(out / f'sheet-{i}.png')
    ims = [label(Image.open(p).convert('RGB').resize((600, 450)), p.stem.replace('render_', 'view ')) for p in sorted(views.glob('render_*.png'))]
    if ims:
        cols = 2
        rows = (len(ims) + cols - 1) // cols
        s = Image.new('RGB', (cols * 610, rows * 460), 'white')
        for j, im in enumerate(ims):
            s.paste(im, ((j % cols) * 610, (j // cols) * 460))
        s.save(out / f'sheet-{len(SHOTS) + 1}.png')


if __name__ == '__main__':
    main()
