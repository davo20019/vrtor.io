"""Build the Lauterbrunnen valley for the flight (apps/soar) from swisstopo open data.
Run: python3 scripts/prepare-soar-lauterbrunnen.py   (needs numpy, Pillow, curl and basisu)

The valley itself is a 12 x 12 km square of 1 km tiles, from Isenfluh in the north to past Stechelberg in the
south, from Mürren in the west to the Eiger, the Mönch and the Jungfrau in the east. Each tile has:
  heights  257 x 257 (3.9 m apart) from swissALTI3D 2 m, uint16 decimetres above the sea
  photo    2048 x 2048 (49 cm a pixel) from SWISSIMAGE 10 cm (read at zoom 18, 41 cm), KTX2
The scene draws a tile from these when you are near it, and from one 641 x 641 grid and one 4096 photo of the
whole square (2.9 m a pixel) when you are not. Round the square, two nested squares (48 km and 256 km) carry
the land out to the horizon, as in the parachute subject (scripts/prepare-jump-interlaken.py), each bent at its
edge onto the one outside it so they meet without cracks.

Heights: swissALTI3D 2 m (swisstopo) in the valley; beyond, Mapzen Terrain Tiles (Terrarium; SRTM/GMTED2010
courtesy USGS). Imagery: SWISSIMAGE (swisstopo) to 40 km; beyond, Sentinel-2 cloudless 2016 by EOX IT Services
GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0. swisstopo data: free geodata (OGD), use with
source credit "© swisstopo".

Frame: the Swiss LV95 grid (metres) centred on the valley: x east, z north, y up from REFERENCE m above the sea
(the valley floor at Lauterbrunnen).
"""
import math,json,hashlib,subprocess,io,zipfile,os,sys,threading,concurrent.futures as cf
from pathlib import Path
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
repo=Path(__file__).resolve().parent.parent;out=repo/'apps/soar/public/terrain';(out/'tiles').mkdir(parents=True,exist_ok=True)
cache=Path.home()/'vrtor-data/lauterbrunnen-cache';cache.mkdir(parents=True,exist_ok=True)
E0,N0=2638000,1158500          # the middle of the square, LV95
CORE,TILE=12000,1000;TILES=CORE//TILE
TV=257                          # tile vertices a side
RV=769                          # the whole square's grid, every 4th tile vertex
TEX,RTEX=2048,4096
REFERENCE=795.0                 # Lauterbrunnen's valley floor, m above the sea
# name, extent, vertices a side, terrarium zoom, imagery, imagery zoom, texture size
OUTER=[('o2',256000,257,8,'eox',10,2048),('o1',48000,513,12,'swissimage',15,4096)]
IMAGERY={'swissimage':'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg',
  'eox':'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'}
HEIGHTS='https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png'
only=set(sys.argv[1:])          # e.g. "outer region tiles" to redo a part

def lv95_to_wgs(e,n):
  y=(e-2600000)/1e6;x=(n-1200000)/1e6
  lon=2.6779094+4.728982*y+.791484*y*x+.1306*y*x*x-.0436*y**3
  lat=16.9023892+3.238272*x-.270978*y*y-.002528*x*x-.0447*y*y*x-.0140*x**3
  return lat*100/36,lon*100/36

def download(url):
  path=cache/(hashlib.sha1(url.encode()).hexdigest()+Path(url.split('?')[0]).suffix)
  if not path.exists():
    # Neighbouring tiles share photo tiles: each download writes its own temporary file, and the first one wins.
    tmp=path.with_suffix(path.suffix+f'.{os.getpid()}-{threading.get_ident()}.part')
    subprocess.run(['curl','-sfL','--retry','5','--retry-all-errors','-m','120','-A','vrtor-educational-terrain/1.0','-o',str(tmp),url],check=True)
    try:os.replace(tmp,path)
    except FileNotFoundError:pass
  return path
def fetch_all(urls):
  with cf.ThreadPoolExecutor(10) as pool:return list(pool.map(download,urls))

def grid(e0,n0,extent,size,centred):
  """East/north metres (local) of a size x size grid whose south-west corner is e0, n0; rows SOUTH to north.
  centred: pixel centres (for photos), else vertices on the edges."""
  t=(np.arange(size)+.5)/size*extent if centred else np.arange(size)/(size-1)*extent
  east,north=np.meshgrid(e0+t,n0+t);return east,north
def to_mercator(east,north):
  lat,lon=lv95_to_wgs(E0+east,N0+north)
  return (lon+180)/360*256,(1-np.arcsinh(np.tan(np.radians(lat)))/math.pi)/2*256

def bilinear(img,x,y):
  h,w=img.shape[:2];x=np.clip(x,0,w-1.001);y=np.clip(y,0,h-1.001)
  a=x.astype(int);b=y.astype(int);tx=x-a;ty=y-b
  if img.ndim==3:tx=tx[...,None];ty=ty[...,None]
  return (img[b,a]*(1-tx)+img[b,a+1]*tx)*(1-ty)+(img[b+1,a]*(1-tx)+img[b+1,a+1]*tx)*ty

def mercator_sample(template,z,px,py,decode,dtype,channels):
  X=px*2**z;Y=py*2**z
  x0,x1=int(X.min()//256),int(X.max()//256);y0,y1=int(Y.min()//256),int(Y.max()//256)
  urls=[template.format(z=z,x=x,y=y) for y in range(y0,y1+1) for x in range(x0,x1+1)]
  paths=fetch_all(urls);w=x1-x0+1
  big=np.zeros(((y1-y0+1)*256,w*256)+((channels,) if channels>1 else ()),dtype=dtype)
  for i,path in enumerate(paths):
    r,c=divmod(i,w);big[r*256:(r+1)*256,c*256:(c+1)*256]=decode(Image.open(path))
  result=np.empty(px.shape+((channels,) if channels>1 else ()),dtype=np.float32)
  for r0 in range(0,px.shape[0],256):
    sl=slice(r0,r0+256);result[sl]=bilinear(big,X[sl]-x0*256-.5,Y[sl]-y0*256-.5)
  return result,len(urls)

def terrarium(im):
  rgb=np.asarray(im.convert('RGB'),dtype=np.float64);return rgb[:,:,0]*256+rgb[:,:,1]+rgb[:,:,2]/256-32768
def rgb(im):return np.asarray(im.convert('RGB'))

def photo(src,z,e0,n0,extent,size):
  """The aerial photo of a square, north at the top, as uint8 RGB."""
  e,n=grid(e0,n0,extent,size,True);px,py=to_mercator(e,n)
  img,count=mercator_sample(IMAGERY[src],z,px,py,rgb,np.uint8,3)
  return np.clip(img[::-1]+.5,0,255).astype(np.uint8),count

def alti():
  """swissALTI3D 2 m over the square (and 4 m round it), newest survey of every 1 km tile; returns sample(east, north)."""
  half=CORE/2+8;e0=int((E0-half)//1000);e1=int((E0+half)//1000);n0=int((N0-half)//1000);n1=int((N0+half)//1000)
  npy=cache/f'alti-{e0}-{e1}-{n0}-{n1}.npy'
  if not npy.exists():
    lat_a,lon_a=lv95_to_wgs(e0*1000,n0*1000);lat_b,lon_b=lv95_to_wgs((e1+1)*1000,(n1+1)*1000)
    url=f'https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissalti3d/items?bbox={lon_a-.01},{lat_a-.01},{lon_b+.01},{lat_b+.01}&limit=100'
    newest={}
    while url:
      page=json.loads(subprocess.run(['curl','-sfL',url],check=True,capture_output=True).stdout)
      for f in page['features']:
        year,tile=f['id'].split('_')[1:3];key=tuple(int(v) for v in tile.split('-'))
        href=next(a['href'] for k,a in f['assets'].items() if k.endswith('.xyz.zip') and '_2_2056_' in k)
        if key not in newest or year>newest[key][0]:newest[key]=(year,href)
      url=next((l['href'] for l in page.get('links',[]) if l['rel']=='next'),None)
    keys=[(e,n) for e in range(e0,e1+1) for n in range(n0,n1+1)]
    missing=[k for k in keys if k not in newest];assert not missing,missing
    paths=fetch_all([newest[k][1] for k in keys])
    g=np.full(((n1-n0+1)*500,(e1-e0+1)*500),np.nan,dtype=np.float32)
    def read(job):
      (e,n),path=job
      with zipfile.ZipFile(path) as z:
        xyz=np.loadtxt(io.TextIOWrapper(z.open(z.namelist()[0])),skiprows=1,dtype=np.float64)
      c=np.floor((xyz[:,0]-e0*1000)/2).astype(int);r=np.floor((xyz[:,1]-n0*1000)/2).astype(int)
      g[r,c]=xyz[:,2]
    with cf.ThreadPoolExecutor(6) as pool:list(pool.map(read,zip(keys,paths)))
    assert np.isfinite(g).all();np.save(npy,g)
    print('swissALTI3D',len(keys),'tiles',flush=True)
  g=np.load(npy)
  # Cell centres sit 1 m in from each 2 m cell's corner; rows south to north.
  return lambda east,north:bilinear(g,(E0+east-e0*1000-1)/2,(N0+north-n0*1000-1)/2)

def level_at(level,east,north):
  """Bilinear height (m above the sea) of an outer square at local east/north."""
  n=level['size'];h=level['heights'];ext=level['extent']
  return bilinear(h,(east/ext+.5)*(n-1),(north/ext+.5)*(n-1))
def bend(heights,east,north,half,outer):
  """Meet the next coarser square exactly along this square's edge: blend over its outer two cells."""
  step=outer['extent']/(outer['size']-1);assert abs(half/step-round(half/step))<1e-9
  gap=half-np.maximum(abs(east),abs(north));w=np.clip(gap/(2*step),0,1);w=w*w*(3-2*w)
  return level_at(outer,east,north)*(1-w)+heights*w

def ktx2(jpg,dest,quality=128):
  subprocess.run(['basisu','-etc1s','-ktx2','-mipmap','-quality',str(quality),'-effort','3',str(jpg),'-output_file',str(dest)],check=True,capture_output=True)

meta={'center':{'lv95':[E0,N0]},'reference':REFERENCE,'core':{'extent':CORE,'tile':TILE,'tiles':TILES,'vertices':TV,'texture':TEX,
  'region':{'size':RV,'heights':'region.bin','texture':'region.ktx2','textureSize':RTEX}},'outer':[]}

# --- The two outer squares, coarsest first ---
outers=[]
for name,extent,size,hz,isrc,iz,tex in OUTER:
  e,n=grid(-extent/2,-extent/2,extent,size,False)
  npy=cache/f'{name}-heights.npy'
  if npy.exists():h=np.load(npy)
  else:
    px,py=to_mercator(e,n);h,_=mercator_sample(HEIGHTS,hz,px,py,terrarium,np.float64,1);np.save(npy,h)
  if outers:h=bend(h,e,n,extent/2,outers[-1])
  level={'name':name,'extent':extent,'size':size,'heights':h.astype(np.float64)};outers.append(level)
  if not only or 'outer' in only:
    (out/f'{name}.bin').write_bytes((h-REFERENCE).astype('<f4').tobytes())
    jpg=cache/f'{name}.jpg'
    if not jpg.exists():
      img,count=photo(isrc,iz,-extent/2,-extent/2,extent,tex);Image.fromarray(img).save(jpg,quality=92)
    ktx2(jpg,out/f'{name}.ktx2')
  meta['outer'].append({'name':name,'extent':extent,'size':size,'heights':f'{name}.bin','texture':f'{name}.ktx2',
    'hole':(CORE if name=='o1' else OUTER[1][1]),'elevationRange':[round(float(h.min()),1),round(float(h.max()),1)]})
  print(name,extent,'m',size,'grid',flush=True)

sample=alti()
def core_heights(east,north):return bend(sample(east,north).astype(np.float64),east,north,CORE/2,outers[-1])

# --- The whole square at once: the far grid and photo ---
e,n=grid(-CORE/2,-CORE/2,CORE,RV,False);region=core_heights(e,n)
(out/'region.bin').write_bytes(np.round(region*10).astype('<u2').tobytes())
meta['core']['elevationRange']=[round(float(region.min()),1),round(float(region.max()),1)]
if not only or 'region' in only:
  jpg=cache/'region.jpg'
  if not jpg.exists():
    img,count=photo('swissimage',16,-CORE/2,-CORE/2,CORE,RTEX);Image.fromarray(img).save(jpg,quality=92)
  ktx2(jpg,out/'region.ktx2')
print('region',RV,'grid',flush=True)

# --- The tiles ---
def make_tile(ij):
  i,j=ij;e0=-CORE/2+i*TILE;n0=-CORE/2+j*TILE;name=f't{i:02d}{j:02d}'
  e,n=grid(e0,n0,TILE,TV,False);h=core_heights(e,n)
  (out/'tiles'/f'{name}.bin').write_bytes(np.round(h*10).astype('<u2').tobytes())
  jpg=cache/f'{name}.jpg'
  if not jpg.exists():
    img,count=photo('swissimage',18,e0,n0,TILE,TEX);Image.fromarray(img).save(jpg,quality=93)
  dest=out/'tiles'/f'{name}.ktx2'
  if not dest.exists() or 'tiles' in only:ktx2(jpg,dest)
  return name,float(h.min()),float(h.max())
if not only or 'tiles' in only or 'heights' in only:
  jobs=[(i,j) for j in range(TILES) for i in range(TILES)]
  with cf.ThreadPoolExecutor(3) as pool:
    for name,lo,hi in pool.map(make_tile,jobs):print(name,round(lo),round(hi),flush=True)

meta.update(format=('outer heights: little-endian float32 metres above the reference, rows south to north, columns west to east. '
  'core heights (region.bin, tiles/tIIJJ.bin with II east, JJ north from the south-west): little-endian uint16 decimetres above the sea, same order. '
  'textures: north at the top.'),
  credit='Terrain and imagery © swisstopo (swissALTI3D, SWISSIMAGE). Distant relief: Mapzen Terrain Tiles (SRTM/GMTED2010, USGS). Distant imagery: Sentinel-2 cloudless 2016 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0.',
  accessed='2026-12-11')
(out/'valley.json').write_text(json.dumps(meta,indent=2)+'\n')
print('done',flush=True)
