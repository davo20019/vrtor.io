"""The baked light as a JPEG, and everything to apps/snd/src/models.   python ship.py
With only some of it in work/ (say, just the head), only that is replaced."""
import json, os, shutil
import cv2, numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(HERE, 'work'); OUT = os.path.join(HERE, '..', '..', 'apps', 'snd', 'src', 'models')
os.makedirs(OUT, exist_ok=True)
have = lambda n: os.path.exists(os.path.join(W, n))
m = json.load(open(os.path.join(OUT, 'scene.json'))) if os.path.exists(os.path.join(OUT, 'scene.json')) else {}
if have('room_light.npy'):
    a = np.load(os.path.join(W, 'room_light.npy')).astype(np.float32)
    used = a.max(2) > 0; mean = a[used].mean(0); a = a * (mean.mean() / mean) ** .85        # a camera's white balance, part of the way
    top = float(np.percentile(a[used].max(1), 99.4)); a = np.clip(a / top, 0, 1)
    g = np.where(a <= .0031308, a * 12.92, 1.055 * np.power(np.maximum(a, 1e-9), 1 / 2.4) - .055).astype(np.float32)
    g = cv2.bilateralFilter(g, 7, .04, 3); g = cv2.bilateralFilter(g, 5, .025, 2)
    _, near = cv2.distanceTransformWithLabels((~used).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    look = np.zeros((near.max() + 1, 3), np.float32); look[near[used]] = g[used]; g = np.where(used[..., None], g, look[near])
    Image.fromarray((g * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, 'light.jpg'), quality=90, subsampling=0)
    m['light'] = round(top, 4)
if have('mouth.json'): m = {**json.load(open(os.path.join(W, 'mouth.json'))), 'light': m['light']}
json.dump(m, open(os.path.join(OUT, 'scene.json'), 'w'), separators=(',', ':'))
for n in ('room.glb', 'head.glb', 'words.glb'):
    if have(n): shutil.copy(os.path.join(W, n), OUT)
print({f: os.path.getsize(os.path.join(OUT, f)) // 1000 for f in os.listdir(OUT)})
