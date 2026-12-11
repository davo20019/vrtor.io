"""photo | render | blink-style overlay (photo's edges on the render), from tools/preview.py's output."""
import json, sys
from pathlib import Path
from PIL import Image
import numpy as np, cv2
H = Path(__file__).resolve().parent.parent; o = Path(sys.argv[1]); m = json.load(open(o / 'meta.json'))
for n, p in m['PH'].items():
    f = o / f'{n}.png'
    if not f.exists(): continue
    r = Image.open(f).convert('RGB'); ph = Image.open(H / p).convert('RGB').crop(m['BOX'][n]).resize(r.size, Image.LANCZOS)
    a = (np.asarray(ph) / 255.) ** (.8 if n in ('q34', 'top', 'r91') else .6); a = (a * 255).astype('uint8')
    ed = cv2.Canny(cv2.GaussianBlur(a, (3, 3), 0), 40, 110); ov = np.asarray(r).copy(); ov[ed > 0] = (255, 0, 60)
    Image.fromarray(np.vstack([a, np.asarray(r), ov])).save(o / f'{n}_pair.jpg', quality=85)
