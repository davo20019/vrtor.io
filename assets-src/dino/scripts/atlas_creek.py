# The creek's plants in one picture (2048): fern fronds (Poly Haven fern_02, CC0), and drawn by us: dawn redwood sprays,
# a fan palm, broad leaves, horsetail, and a strip of Poly Haven's dawn redwood bark.
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
rng=np.random.default_rng(5); R='../raw/dino/ph/'; S=2; W=2048
im=Image.new('RGB',(W*S//2,W*S//2)); 
def cell(w,h): a=Image.new('RGBA',(w*S,h*S),(0,0,0,0)); return a,ImageDraw.Draw(a)
def g(base,v=18):
    k=1+rng.normal(0,v)/90; return tuple(int(np.clip(c*k,0,255)) for c in base)+(255,)
atlas=Image.new('RGBA',(W,W),(0,0,0,0))
f=Image.open(R+'fern_02/textures/fern_02_diff_1k.jpg').convert('RGB'); a=Image.open(R+'fern_alpha.png'); a=Image.fromarray((np.asarray(a).astype(float)/257).astype('u1')); f.putalpha(a); atlas.paste(f,(0,0))
# dawn redwood sprays: flat needles in two rows along side twigs that hang in pairs
for k in range(2):
    c,d=cell(512,1024); ax=lambda t:(256+22*np.sin(t*3+k*2)*t,1015-t*985)
    P=[ax(t) for t in np.linspace(0,1,30)]
    pairs=[]
    for i in range(25):
        t=.08+.90*i/24
        for sd in(-1,1): pairs.append((t+rng.normal(0,.008),sd))
    for t,sd in pairs:
        x0,y0=ax(t); L=(235*(1-t**1.6)+32)*rng.uniform(.85,1.08); an=np.radians(52+12*t+rng.normal(0,4)); n=int(L/6.2); 
        tw=[(x0+sd*np.sin(an)*L*q,y0-np.cos(an)*L*q+34*q*q*sd*0+30*q*q) for q in np.linspace(0,1,n)]
        col=(58,92,34) if rng.random()<.75 else (86,112,44)
        for j,(x,y) in enumerate(tw):
            q=j/max(1,n-1); nl=15*np.sin(np.pi*min(1,.18+q*.86))+5; dx,dy=sd*np.sin(an),-np.cos(an)+.25*q; l=np.hypot(dx,dy); dx/=l; dy/=l
            for s2 in(-1,1):
                nx,ny=-dy*s2*.86+dx*.5,dx*s2*.86+dy*.5; d.line([x*S,y*S,(x+nx*nl)*S,(y+ny*nl)*S],fill=g(col,13),width=int(4.4*S))
        d.line([(x*S,y*S) for x,y in tw],fill=(92,84,48,255),width=2*S)
    d.line([(x*S,y*S) for x,y in P],fill=(96,66,44,255),width=5*S); atlas.paste(c.resize((512,1024),Image.LANCZOS),(1024+512*k,0))
# fan palm: pleated blades from one point, split at their ends
c,d=cell(1024,1024); cx,cy=512,690
blades=[(an,i) for i,an in enumerate(np.linspace(-128,128,30))]
for an,i in sorted(blades,key=lambda q:-abs(q[0])):
    L=(470 if abs(an)<70 else 400)*rng.uniform(.93,1.03); th=np.radians(an); dr=np.array([np.sin(th),-np.cos(th)]); nr=np.array([dr[1],-dr[0]])*-1; w=lambda q:(46*q if q<.55 else 46*.55*(1-(q-.55)/.45)**.75+1.2)
    Q=np.linspace(0.02,1,16); base=np.array([cx,cy]); L1=[base+dr*L*q+nr*w(q) for q in Q]; L2=[base+dr*L*q-nr*w(q) for q in Q]; M=[base+dr*L*q for q in Q]; col=np.array([84,112,50])*(1+rng.normal(0,.07))
    d.polygon([tuple(p*S) for p in L1+M[::-1]],fill=tuple(int(v) for v in np.clip(col*1.08,0,255))+(255,)); d.polygon([tuple(p*S) for p in L2+M[::-1]],fill=tuple(int(v) for v in np.clip(col*.78,0,255))+(255,)); d.line([tuple(p*S) for p in M],fill=(140,150,86,255),width=S)
    tip=M[-1]; d.ellipse([tip[0]*S-5,tip[1]*S-5,tip[0]*S+5,tip[1]*S+5],fill=(120,96,54,255))
atlas.paste(c.resize((1024,1024),Image.LANCZOS),(0,1024))
# broad leaves on a twig
c,d=cell(512,1024); d.line([(256*S,1020*S),(262*S,60*S)],fill=(88,70,46,255),width=5*S)
for i in range(26):
    t=.02+.95*i/25; sd=-1 if i%2 else 1; x0,y0=256+6*t,1000-t*930; an=np.radians(rng.uniform(38,78)*(1-.45*t)); L=rng.uniform(170,235)*(1-.35*t); dr=np.array([sd*np.sin(an),-np.cos(an)]); nr=np.array([-dr[1],dr[0]]); Q=np.linspace(0,1,14); b=np.array([x0,y0]); w=lambda q:L*.2*np.sin(np.pi*q**.8)**.9
    A_=[b+dr*L*q+nr*w(q) for q in Q]; B_=[b+dr*L*q-nr*w(q) for q in Q]; M=[b+dr*L*q for q in Q]; col=np.array([64,88,42])*(1+rng.normal(0,.12)); d.polygon([tuple(p*S) for p in A_+M[::-1]],fill=tuple(int(v) for v in np.clip(col*1.12,0,255))+(255,)); d.polygon([tuple(p*S) for p in B_+M[::-1]],fill=tuple(int(v) for v in np.clip(col*.85,0,255))+(255,)); d.line([tuple(p*S) for p in M],fill=(128,142,84,255),width=2*S)
atlas.paste(c.resize((512,1024),Image.LANCZOS),(1024,1024))
# horsetail stem
h=np.zeros((1024,256,3)); xx=np.arange(256)[None,:,None]; yy=np.arange(1024)[:,None,None]; h[:]=np.array([70,92,54]); h*=1+.22*np.sin(xx*2*np.pi/32); yb=(yy%128); h*=np.where(yb<9,.35,1)*np.where((yb>=9)&(yb<16),1.45,1); h*=.9+.2*rng.random((1024,256,1)); atlas.paste(Image.fromarray(h.clip(0,255).astype('u1')).convert('RGBA'),(1536,1024))
bk=Image.open(R+'metasequoia_bark/metasequoia_bark_Diffuse.jpg').convert('RGB').resize((1024,1024)).crop((0,0,256,1024)); bk=np.asarray(bk).astype(float)*.95; atlas.paste(Image.fromarray(bk.clip(0,255).astype('u1')).convert('RGBA'),(1792,1024))
# colour under the cut-outs
A=np.asarray(atlas).astype(float); al=A[...,3:]/255; rgb=A[...,:3]; out=rgb.copy(); done=al[...,0]>.6
for r in(2,4,8,16,40,90):
    pm=Image.fromarray((rgb*al).clip(0,255).astype('u1')).filter(ImageFilter.GaussianBlur(r)); am=Image.fromarray((al[...,0]*255).astype('u1')).filter(ImageFilter.GaussianBlur(r)); p=np.asarray(pm).astype(float); m=np.asarray(am).astype(float)/255; k=(~done)&(m>.03); out[k]=(p[k]/m[k][:,None]); done|=k
out[~done]=(50,70,34)
atlas=Image.fromarray(np.dstack([out,A[...,3:]]).clip(0,255).astype('u1')); atlas.save('creek_plants.png')
