"""The checklist's page 2-3, from NASA's scan of it (public domain), as a picture on cream card.
    pdftoppm -r 92 -f 25 -l 25 -png "Apollo 17 LM Lunar Surface Checklist.pdf" page ; python page.py page-025.png WORK/tex/Page23.png"""
import sys
import numpy as np
from PIL import Image
a = np.asarray(Image.open(sys.argv[1]).convert('L')).astype(float) / 255
paper, ink = np.array([0.90, 0.88, 0.81]), np.array([0.06, 0.06, 0.07])
Image.fromarray(((ink + (paper - ink) * a[..., None]) * 255).astype(np.uint8)).convert('RGBA').save(sys.argv[2])
