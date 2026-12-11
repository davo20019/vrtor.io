# The person for size: a plain outline 1.75 m tall, to person.webp.
from PIL import Image, ImageDraw
W, H, S = 400, 1000, 2
im = Image.new('L', (W * S, H * S), 0); d = ImageDraw.Draw(im); m = W * S / 2; k = H * S / 1.75
def E(cx, cy, rx, ry): d.ellipse([m + (cx - rx) * k, H * S - (cy + ry) * k, m + (cx + rx) * k, H * S - (cy - ry) * k], fill=255)
def L(pts):
    for (a, b, r1), (c, e, r2) in zip(pts, pts[1:]):
        for i in range(60): t = i / 59; r = r1 + (r2 - r1) * t; E(a + (c - a) * t, b + (e - b) * t, r, r)
E(0, 1.645, .078, .10); L([(0, 1.56, .05), (0, 1.48, .06)]); L([(-.15, 1.42, .055), (0, 1.45, .07), (.15, 1.42, .055)]); L([(0, 1.4, .1), (0, .95, .1)])
for s in (-1, 1):
    L([(s * .10, 1.38, .09), (s * .07, 1.12, .085), (s * .085, .95, .09)]); L([(s * .185, 1.41, .052), (s * .225, 1.14, .042), (s * .235, .90, .034), (s * .235, .82, .038)])
    L([(s * .09, .93, .088), (s * .10, .52, .058), (s * .105, .10, .042)]); E(s * .125, .035, .065, .035)
im = im.resize((W, H), Image.LANCZOS); o = Image.new('RGBA', (W, H), (255, 255, 255, 0)); o.putalpha(im); o.save('person.webp', lossless=True)
