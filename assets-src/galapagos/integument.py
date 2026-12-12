"""Tileable scalar fields for Galápagos wildlife, sampled with mip filtering.
Run with uv run --no-project --with numpy --with scipy --with pillow python integument.py

R overlapping feather pigment, G feather relief, B directional fur, A fish scale relief.
The local v coordinate increases towards the feather or hair tips.
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

rng = np.random.default_rng(927)
size = 512
v,u = np.mgrid[0:size,0:size] / size


def noise(nx,ny):
  samples = rng.standard_normal((ny,nx))
  return map_coordinates(samples,[v*ny,u*nx],mode='grid-wrap',order=3)


def ramp(a,b,t):
  t = np.clip((t-a)/(b-a),0,1)
  return t*t*(3-2*t)


def plumage():
  # Work from the trailing feathers forwards. The offset rows wrap in
  # both directions and each feather covers the base of the one below.
  height = np.zeros_like(v)
  tone = np.zeros_like(v)
  across,down = 13,8
  x = across*u+.12*noise(5,3)+.033*noise(17,9)
  y = down*v+.088*noise(7,4)+.021*noise(38,22)
  variation = rng.random((down,across,5))
  for j in (0,-1,-2):
    row = np.floor(y)+j
    a = x+.5*row
    for k in (-1,0,1):
      col = np.floor(a)+k
      hue,span,reach,bend,phase = variation[row.astype(int)%down,col.astype(int)%across].transpose(2,0,1)
      b = (y-row)/(1.55+.44*reach)
      t = (a-col-.5+(bend-.5)*b*.48)/(.54+.16*span)
      edge = 1.-t*t-b**4
      barb = b-.27*np.abs(t)**1.25
      strand = np.sin(238*barb+phase*6.28)
      cover = ramp(-.052,.054,edge+.037*strand)
      shaft = np.exp(-340*t*t)*(1.-b*b)
      rim = 1.-ramp(0.,.35,edge)
      value = .24+.29*hue+.21*rim+.055*strand+.15*shaft+.07*b
      tone += (value-tone)*cover
      relief = .16+.47*np.maximum(edge,0.)**.6+.16*b+.11*shaft+.033*strand
      height += (relief-height)*cover
  return tone,height


pigment,depth = plumage()
fibres = .5+.105*noise(28,5)+.12*noise(99,11)+.127*noise(223,28)+.061*noise(345,90)
# Imbricate scales with a recessed front and a rounded free edge.
a,b = 21*u+.09*noise(5,5),16*v+.061*noise(8,5)
scale = np.zeros_like(v)
for j in (0,-1):
  row = np.floor(b)+j
  x = (a+.5*row)%1-.5
  y = b-row
  rim = y+.95*x*x
  scale = np.where(rim<1.25,.23+.43*y-.24*x*x+.22*ramp(1.14,1.24,rim),scale)
scale = gaussian_filter(scale,.6,mode='wrap')
data = np.stack([pigment,depth,fibres,scale],axis=-1)
out = Path(__file__).resolve().parents[2]/'apps/gal/public/models/integument.png'
Image.fromarray(np.clip(data*255,0,255).astype('uint8')).save(out,optimize=True)
