# The walking animal's shadow: the standing one's, softened, in the blue of <world>_shade.png.
from PIL import Image, ImageFilter
for w in ('creek', 'steppe'):
    r, g, _ = Image.open(f'{w}_shade.png').convert('RGB').split(); Image.merge('RGB', (r, g, g.filter(ImageFilter.GaussianBlur(26)))).save(f'{w}_shade.png')
