"""The waterfalls of the Lauterbrunnen valley, and its river, for the flight (apps/soar).
Run after prepare-soar-lauterbrunnen.py (it reads the swissALTI3D mosaic that script leaves in the cache):
  python3 scripts/prepare-soar-falls.py

Where: every waterfall OpenStreetMap maps in the valley (natural=waterfall or waterway=waterfall), on the stream it maps
through it (OSM draws streams in the direction they flow). Each fall is followed on swissALTI3D's 2 m heights, upstream
to where the stream comes over the edge (the lip) and downstream to where it reaches gentler ground (the foot); its path
is the stream's line down the rock between. Where the rock is steeper than 72 degrees the water is in free fall, and the
tall free falls (Staubbach, Mürrenbach, Spissbach, Buchenbach, Ägertenbach) turn to spray before they land, as
Staubbach's name ("dust stream") says. The heights OSM gives (Staubbach 297 m, Mürrenbach 417 m) are checked against the
ones found. Trümmelbach falls inside the mountain and is left out (you can only hear it, from the valley floor).

How wide the water is at the lip is a judgement from photos (OSM doesn't say): a few metres for the tall falls, more for
the Sefinen-Lütschine. OSM data © OpenStreetMap contributors, ODbL.

Output apps/soar/public/terrain/falls.json (local metres in the scene's frame: x east, y up from the reference, z north)
and river.json (the Weisse Lütschine and the Lütschine, every 20 m).
"""
import json,math
from pathlib import Path
import numpy as np
repo=Path(__file__).resolve().parent.parent;out=repo/'apps/soar/public/terrain'
cache=Path.home()/'vrtor-data/lauterbrunnen-cache'
meta=json.loads((out/'valley.json').read_text())
E0,N0=meta['center']['lv95'];REF=meta['reference'];CORE=meta['core']['extent']

def wgs_to_lv95(lat,lon):
  p=(lat*3600-169028.66)/10000;l=(lon*3600-26782.5)/10000
  e=2600072.37+211455.93*l-10938.51*l*p-.36*l*p*p-44.54*l**3
  n=1200147.07+308807.95*p+3745.25*l*l+76.63*p*p-194.56*l*l*p+119.79*p**3
  return e,n
half=CORE/2+8;e0=int((E0-half)//1000);e1=int((E0+half)//1000);n0=int((N0-half)//1000);n1=int((N0+half)//1000)
alti=np.load(cache/f'alti-{e0}-{e1}-{n0}-{n1}.npy')
def ground(x,z):
  """swissALTI3D at local x, z (m above the sea), bilinear."""
  u=(E0+x-e0*1000-1)/2;v=(N0+z-n0*1000-1)/2
  a=int(math.floor(u));b=int(math.floor(v));tu=u-a;tv=v-b
  g=alti
  return float((g[b,a]*(1-tu)+g[b,a+1]*tu)*(1-tv)+(g[b+1,a]*(1-tu)+g[b+1,a+1]*tu)*tv)
def local(lat,lon):
  e,n=wgs_to_lv95(lat,lon);return e-E0,n-N0
inside=lambda x,z:abs(x)<CORE/2-50 and abs(z)<CORE/2-50

falls=json.loads((cache/'osm-waterfalls.json').read_text())['elements']
streams=json.loads((cache/'osm-fall-streams.json').read_text())['elements']
# How wide at the lip (m), how wide its spray at the foot (m), how much water (for the sound), by name.
LOOK={'Staubbachfall':(5,30,1.0),'Mürrenbachfall':(4,24,0.9),'Spissbachfall':(3,16,0.6),'Buchenbachfall':(3,16,0.6),
  'Ägertenbachfall':(3,14,0.55),'Sefinenfall':(7,12,1.0),'Mattenbachfälle':(3,8,0.6),'Staldenbachfälle':(3,8,0.55),
  'Wydeweidbachfall':(2.5,7,0.45),'Hasenbachfall':(2.5,8,0.45),'Sprutz':(3,10,0.5),'Weschbächli':(2,6,0.35)}

def polyline(way):
  pts=[local(p['lat'],p['lon']) for p in way['geometry']]
  # Every 2 m along it.
  out=[pts[0]]
  for (ax,az),(bx,bz) in zip(pts,pts[1:]):
    n=max(1,int(math.hypot(bx-ax,bz-az)/2))
    out+=[(ax+(bx-ax)*k/n,az+(bz-az)*k/n) for k in range(1,n+1)]
  return np.array(out)

# Streams mapped in pieces (Mürrenbach ends at its fall, and the fall goes on as a way of its own): joined end to start.
def joined(ways):
  ways=[dict(w,geometry=list(w['geometry'])) for w in ways]
  same=lambda a,b:abs(a['lat']-b['lat'])<1e-6 and abs(a['lon']-b['lon'])<1e-6
  merged=True
  while merged:
    merged=False
    for a in ways:
      for b in ways:
        if a is not b and same(a['geometry'][-1],b['geometry'][0]):
          a['geometry']+=b['geometry'][1:]
          if not a['tags'].get('name') or 'fall' in (a['tags'].get('name') or ''):a['tags']=b['tags'] if b['tags'].get('name') and 'fall' not in b['tags']['name'] else a['tags']
          ways.remove(b);merged=True;break
      if merged:break
  return ways
streams=joined(streams)

result=[];seen=set()
for f in falls:
  t=f.get('tags',{})
  if f['type']!='node' or not (t.get('waterway')=='waterfall' or t.get('natural')=='waterfall'):continue
  x,z=local(f['lat'],f['lon'])
  if not inside(x,z):continue
  # Its stream: the longest that passes within 3 m of it (a fall is sometimes mapped as a short way of its own as well).
  best=None
  for w in streams:
    if w['tags'].get('name')=='Trümmelbach':continue
    line=polyline(w);d=np.hypot(line[:,0]-x,line[:,1]-z);i=int(d.argmin())
    if d[i]<3 and (best is None or len(line)>len(best[1])):best=(w,line,d[i],i)
  if best is None:continue
  w,line,_,i0=best
  h=np.array([ground(px,pz) for px,pz in line])
  # Steepness downstream at each point, over 8 m.
  s=np.zeros(len(h))
  for i in range(len(h)):
    a=max(0,i-2);b=min(len(h)-1,i+2)
    s[i]=(h[a]-h[b])/max(2,2*(b-a))
  STEEP=0.7
  lip=i0
  # (A fall's lip is often mapped a few metres off: look 20 m either way for steep rock.)
  while lip>0 and i0-lip<400 and s[max(0,lip-6):lip].max(initial=0)>STEEP:lip-=1
  foot=i0
  while foot<len(h)-1 and foot-i0<500 and s[foot+1:foot+11].max(initial=0)>STEEP:foot+=1
  # Back to where it is last steep.
  while foot>lip and s[foot]<STEEP:foot-=1
  while lip<foot and s[lip]<STEEP:lip+=1
  drop=h[lip]-h[foot]
  if drop<12:continue
  key=(lip,foot,w['id'])
  if key in seen:continue
  seen.add(key)
  name=t.get('name') or w['tags'].get('name')
  width,spray,water=LOOK.get(t.get('name') or '',(2,6,0.35))
  # The path down: by its length in 3D, a point every 5 m; in front of the rock as the scene draws it.
  pts=[];acc=0
  seg=[(line[i,0],h[i],line[i,1]) for i in range(lip,foot+1)]
  L=[0]
  for a,b in zip(seg,seg[1:]):L.append(L[-1]+math.dist(a,b))
  for d in np.arange(0,L[-1]+1e-6,5.0):
    k=int(np.searchsorted(L,d,side='right')-1);k=min(k,len(seg)-2);u=(d-L[k])/max(1e-6,L[k+1]-L[k])
    p=[seg[k][j]+(seg[k+1][j]-seg[k][j])*u for j in range(3)]
    pts.append(p)
  pts.append(list(seg[-1]))
  # Downstream, level: the way out from the rock.
  dx,dz=line[foot,0]-line[lip,0],line[foot,1]-line[lip,1];l=math.hypot(dx,dz)
  if l<1:
    gx=ground(line[i0,0]+2,line[i0,1])-ground(line[i0,0]-2,line[i0,1]);gz=ground(line[i0,0],line[i0,1]+2)-ground(line[i0,0],line[i0,1]-2)
    dx,dz=-gx,-gz;l=math.hypot(dx,dz) or 1
  dx/=l;dz/=l
  path=[]
  for px,py,pz in pts:
    # Out until it is clear of the ground by 1.5 m, measured as the scene's finest mesh (3.9 m apart) has it.
    k=0
    while k<40 and py<ground(px+dx*k*.5,pz+dz*k*.5)+1.5:k+=1
    path.append([round(px+dx*k*.5-0,2),round(py-REF,2),round(pz+dz*k*.5,2)])
  free=sum(1 for i in range(lip,foot) if s[i]>3)/max(1,foot-lip)
  kind='spray' if drop>150 and free>0.25 else 'cascade'
  result.append({'name':name,'osm':f['id'],'stream':w['tags'].get('name'),'mapped':t.get('height'),'drop':round(drop),
    'kind':kind,'free':round(free,2),'width':width,'spray':spray,'water':water,'path':path,'out':[round(dx,3),round(dz,3)]})
  print(f"{name or '(unnamed)':22} {w['tags'].get('name') or '':20} drop {drop:5.0f} m (OSM {t.get('height') or '-':>4})  {kind:7} free {free:.2f}  {len(path)} points")

# Duplicates: unnamed nodes on the same drop as a named one.
result.sort(key=lambda r:(r['name'] is None,-r['drop']))
keep=[]
for r in result:
  if any(math.dist(r['path'][0],k['path'][0])<25 or math.dist(r['path'][-1],k['path'][-1])<25 for k in keep):continue
  keep.append(r)
(out/'falls.json').write_text(json.dumps({'source':'OpenStreetMap contributors (ODbL), swissALTI3D © swisstopo','falls':keep},separators=(',',':'))+'\n')
print(len(keep),'falls')

rivers=json.loads((cache/'osm-rivers.json').read_text())['elements']
lines=[]
for w in rivers:
  if w['tags'].get('waterway')!='river':continue
  pts=[local(p['lat'],p['lon']) for p in w['geometry']]
  pts=[p for p in pts if inside(*p)]
  if len(pts)<2:continue
  thin=[pts[0]]
  for p in pts[1:]:
    if math.dist(p,thin[-1])>=20:thin.append(p)
  lines.append({'name':w['tags'].get('name'),'points':[[round(x,1),round(ground(x,z)-REF+0.5,1),round(z,1)] for x,z in thin]})
(out/'river.json').write_text(json.dumps({'source':'OpenStreetMap contributors (ODbL)','rivers':lines},separators=(',',':'))+'\n')
print(len(lines),'rivers',[l['name'] for l in lines])
