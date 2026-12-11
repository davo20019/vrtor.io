"""The trees around the Interlaken landing (apps/jump), found in swisstopo's aerial photos.
Run after prepare-jump-interlaken.py and prepare-jump-buildings.py (it reads the photos they leave in
~/vrtor-data/interlaken-cache, and the buildings):
  python3 scripts/prepare-jump-trees.py        (needs numpy, scipy and Pillow)

A tree is a patch of dark, uneven green that isn't a roof. Each gets a place, a crown as wide as its patch,
a height from that (typical of the trees there: the photo doesn't say), and its own colour from the photo, so
the trees in the scene stand on their pictures. Within 500 m of the landing the photo is 24 cm a pixel and single
trees are told apart; from there to RADIUS it is 1 m a pixel, so in the woods the crowns are spread evenly instead.

Output apps/jump/public/terrain/trees.bin, 10 bytes a tree: int16 x, z (decimetres, local east and north), uint8 height
(quarter metres), crown radius (tenths of a metre), red, green, blue (sRGB), kind (0 broadleaf, 1 conifer).
Source photos: SWISSIMAGE © swisstopo.
"""
import json,sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage
Image.MAX_IMAGE_PIXELS=None
repo=Path(__file__).resolve().parent.parent;out=repo/'apps/jump/public/terrain'
cache=Path.home()/'vrtor-data/interlaken-cache'
RADIUS=1250
rng=np.random.default_rng(7)
np.seterr(all='ignore')                       # macOS's matmul raises warnings that mean nothing
# The middle of the meadow you land on (local x, z, radius): specks of dark grass there aren't trees.
MEADOW=(105,-110,115)

# Roofs, rasterised from the buildings: nothing grows there.
meta=json.loads((out/'buildings.json').read_text());raw=(out/'buildings.bin').read_bytes()
v=meta['vertices'];pos=np.frombuffer(raw,'<i2',v*4).reshape(-1,4)[:,:3]/10
tri=np.frombuffer(raw,'<u4',meta['triangles']*3,v*12).reshape(-1,3)
from PIL import ImageDraw
def roofs(extent,n):
  im=Image.new('L',(n,n));d=ImageDraw.Draw(im);s=n/extent
  px=np.stack([(pos[:,0]+extent/2)*s,(extent/2-pos[:,2])*s],1)
  for t in tri:d.polygon([tuple(px[i]) for i in t],fill=255)
  return np.asarray(im)>0

def find(name,extent,n,spacing,inside,outside):
  img=np.asarray(Image.open(cache/f'{name}.jpg').convert('RGB').resize((n,n),Image.BOX)).astype(np.float32)
  m=extent/n                                   # metres a pixel
  g=lambda a,s:ndimage.gaussian_filter(a,s/m)
  r,gr,b=(g(img[...,k],.7) for k in range(3));lum=.3*r+.59*gr+.11*b
  raw_lum=img@np.array([.3,.59,.11],np.float32)
  rough=np.sqrt(np.maximum(g(raw_lum**2,1.6)-g(raw_lum,1.6)**2,0))
  # Green and dark; or a little brighter, if it is as uneven as leaves are and grass is not.
  green=(gr>r*1.02)&(gr>b*1.12)
  # Deep shade is bluer and nearly black: a tree's shadow, not a tree.
  tree=green&(gr>26)&((lum<62)|((lum<84)&(rough>7)))
  built=ndimage.binary_dilation(roofs(extent,n),iterations=max(1,round(.8/m)))
  tree&=~built
  size=max(1,round(.8/m));tree=ndimage.binary_opening(tree,iterations=size)
  tree=ndimage.binary_closing(tree,iterations=size)&~built
  d=ndimage.distance_transform_edt(tree)*m
  # The middles of the crowns: the photo's bright tops, deep inside the patch.
  score=np.minimum(d,3.2)+.035*(g(raw_lum,1.1)-g(raw_lum,3.5))+rng.random(d.shape)*.15
  peak=(score==ndimage.maximum_filter(score,size=max(3,int(spacing/m)|1)))&(d>1.0)
  rows,cols=np.nonzero(peak);order=np.argsort(-d[rows,cols]);rows,cols=rows[order],cols[order]
  trees=[];cell={}
  for row,col in zip(rows,cols):
    x=(col+.5)*m-extent/2;z=extent/2-(row+.5)*m;far=max(abs(x),abs(z)) if inside==0 else np.hypot(x,z)
    if inside and max(abs(x),abs(z))<inside:continue
    if far>outside:continue
    rad=float(np.clip(d[row,col]*1.12,1.3,4.6))
    if np.hypot(x-MEADOW[0],z-MEADOW[1])<MEADOW[2] and rad<2.4:continue
    if d[row,col]>5:rad=float(rng.uniform(3.2,4.8))
    key=(int(x//6),int(z//6));near=[t for i in (-1,0,1) for k in (-1,0,1) for t in cell.get((key[0]+i,key[1]+k),[])]
    if any(np.hypot(x-t[0],z-t[1])<.62*(rad+t[2]) for t in near):continue
    a=max(1,int(rad*.6/m));patch=img[max(0,row-a):row+a+1,max(0,col-a):col+a+1].reshape(-1,3)
    c=np.percentile(patch,62,axis=0)           # the lit leaves, not the gaps
    # Conifers read darker and bluer from above.
    conifer=c@np.array([.3,.59,.11])<58 and c[2]>c[1]*.66 and rad<3.8
    h=rad*(3.6 if conifer else 2.5)+rng.uniform(1.2,3.4)
    t=(x,z,rad,min(h,26.),c,int(conifer));trees.append(t);cell.setdefault(key,[]).append(t)
  print(name,'trees',len(trees),'conifers',sum(t[5] for t in trees))
  return trees,img,tree

near,img,mask=find('l0',1000,2048,3.4,0,500)
far,_,_=find('l1',4000,4096,7.0,500,RADIUS)
trees=near+far
rec=np.zeros(len(trees),dtype=[('x','<i2'),('z','<i2'),('h','u1'),('r','u1'),('c','u1',3),('k','u1')])
for i,(x,z,rad,h,c,k) in enumerate(trees):rec[i]=(round(x*10),round(z*10),min(255,round(h*4)),round(rad*10),tuple(np.clip(c,0,255).astype(int)),k)
(out/'trees.bin').write_bytes(rec.tobytes())
print(len(trees),'trees',rec.nbytes,'bytes')
if len(sys.argv)>1:                            # a picture to check them by
  im=Image.fromarray(img.astype(np.uint8));d=ImageDraw.Draw(im)
  for x,z,rad,h,c,k in near:
    px,py=(x+500)*2.048,(500-z)*2.048;q=rad*2.048;d.ellipse([px-q,py-q,px+q,py+q],outline=(255,60,60) if not k else (60,160,255))
  im.save(sys.argv[1])
