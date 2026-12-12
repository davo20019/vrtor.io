"""Bake the carapace colour in dorsal projection, with hardware mip filtering in /gal.
Run with uv run --no-project --with numpy --with scipy --with pillow python carapace.py
Reference https://commons.wikimedia.org/wiki/File:Green_Sea_Turtle_Swimming_in_the_Galápagos.jpg
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import zoom

from swimmers import SHELL

rng = np.random.default_rng(327)
size = 1024


def noise(n):
  return zoom(rng.standard_normal((n,n)).astype('f'),size/n,order=1 if n>256 else 3)


def fade(a,b,t):
  t = np.clip((t-a)/(b-a),0,1)
  return t*t*(3-2*t)


# Five vertebrals, four staggered costals on either side and a row of small
# marginal shields. Make a slightly irregular seam network in shell space.
s,x = np.mgrid[0:size,0:size].astype('f')/size
s = .20+.8*s
x = (x-.5)*.68
width = PchipInterpolator(SHELL[:,0],SHELL[:,1])(np.clip(s,.218,.965)).astype('f')
u = x + .003*noise(12)+.0009*noise(56)+.0003*noise(256)
v = s + .003*noise(18)+.0007*noise(72)+.0003*noise(256)
a = np.abs(u)
plates = [(0,.289),(0,.442),(0,.592),(0,.734),(0,.865),
          (.172,.36),(.198,.51),(.172,.663),(.132,.80)]
best = second = np.full_like(x,10.)
light = rays = np.zeros_like(x)
for i,(cx,cy) in enumerate(plates):
  dx,dy = a-cx,v-cy
  d = np.hypot(dx,dy) - (.012 if i>=5 else 0)
  th = np.arctan2(u-np.sign(u)*cx,dy-.042)
  # Streaks spreading out from the older, posterior part of each plate.
  streaks = .48*np.sin(24*th+i)+.31*np.sin(51*th)+.22*np.sin(102*th+.8)
  rays = np.where(d<best,streaks,rays)
  light = np.where(d<best,rng.uniform(-.06,.06),light)
  best,second = np.minimum(best,d),np.minimum(second,np.maximum(best,d))
rim = (width-a)*.91 - .024
rim = np.minimum(rim,np.minimum(v-.234,.941-v))
edge = np.minimum((second-best)*.5, rim)
rows = np.abs(np.sin(np.arctan2(u*1.31,.56-v)*12+v*5))*.030
edge = np.where(rim<0,np.minimum(-rim,rows),edge)
# Weathering, thin algae film, radial striae, then unevenly worn sutures.
fine = noise(512)
grain = noise(1024)
moss = .42*noise(8)+.27*noise(19)+.23*noise(45)+.16*noise(105)
weather = .085*fine+.078*grain+.07*noise(235)+.055*noise(76)
value = .96+light+.13*moss+.073*rays+weather
value += .04*np.sin(1180*edge+.6*fine)*fade(.044,.002,edge)
value += .49*fade(.005,.0011,edge) - .45*fade(.0016,.0003,edge)
value += .095*fade(-.014,-.023,rim)
rgb = value[...,None]*np.array([117,83,65]) + moss[...,None]*[0,5,7]
# Scuffs and small pale encrustations break up the darker, older surface.
flecks = fade(1.24,2.29,noise(275)+.31*noise(65)+.24*grain)
rgb += flecks[...,None]*[58,64,61]
for i in range(84):
  j,k = rng.integers(0,size,2)
  r = rng.uniform(1,6)
  y0,y1 = max(j-9,0),min(j+10,size)
  x0,x1 = max(k-9,0),min(k+10,size)
  yy,xx = np.mgrid[y0:y1,x0:x1]
  distance = np.hypot(yy-j,xx-k)/r
  rgb[y0:y1,x0:x1] += (fade(1.4,.77,distance)-.7*fade(.64,.21,distance))[...,None]*113
out = Path(__file__).resolve().parents[2]/'apps/gal/public/models/carapace.webp'
Image.fromarray(np.clip(rgb,0,255).astype('uint8')).save(out,quality=86)
