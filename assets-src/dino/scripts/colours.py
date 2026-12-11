# The last step for the colours: the Triceratops' own (from its scan) a little less red and lighter, and the baked skins with their shade in.
from PIL import Image
import numpy as np
c = np.asarray(Image.open('Tricer-0.jpeg').convert('RGB')).astype(float) / 255; a = np.asarray(Image.open('Tricer-1.jpeg').convert('L')).astype(float) / 255
g = c.mean(2, keepdims=True); c = g + (c - g) * .72; c = c ** .86 * (.5 + .5 * a[..., None]); Image.fromarray((c * 255).clip(0, 255).astype('u1')).save('tri_bone_col.png')
for p, k in (('tri', .35), ('mam', .72)):
    c = np.asarray(Image.open(f'{p}_col.png').convert('RGB')).astype(float); a = np.asarray(Image.open(f'{p}_ao.png').convert('L')).astype(float) / 255
    Image.fromarray((c * (k + (1 - k) * a[..., None])).clip(0, 255).astype('u1')).save(f'{p}_skin_col.png')
