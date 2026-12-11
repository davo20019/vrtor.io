# The hair's picture: four locks side by side, each many strands that gather into a few points. Alpha holds where there is hair.
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
rng=np.random.default_rng(11); W,H=1024,1024; SS=2; lum=Image.new('L',(W*SS,H*SS),0); al=Image.new('L',(W*SS,H*SS),0); dl=ImageDraw.Draw(lum); da=ImageDraw.Draw(al); cw=W//4
for c in range(4):
    x0=c*cw; tips=np.sort(rng.uniform(.14,.86,rng.integers(5,8))); ends=rng.uniform(.72,.95,len(tips))
    strands=[]
    for k in range(430):
        u=rng.uniform(.04,.96); i=np.argmin(abs(tips-u)+rng.uniform(0,.10,len(tips))); e=ends[i]*rng.uniform(.72,1.0); strands.append((rng.random(),u,tips[i]+rng.normal(0,.012),e,rng.uniform(.006,.02),rng.uniform(0,6.3)))
    for o,u,tp,e,wv,ph in sorted(strands):
        t=np.linspace(0,1,26); x=u+(tp-u)*t**1.35+wv*np.sin(t*7+ph)*t; y=t*e; b=int(np.clip(rng.normal(150,44),50,255)); wd=rng.uniform(2.2,4.6)*SS
        for a in range(25):
            ww=max(1,int(wd*(1-.75*t[a]))); p=[(x0+x[a]*cw)*SS,y[a]*H*SS,(x0+x[a+1]*cw)*SS,y[a+1]*H*SS]; dl.line(p,fill=b,width=ww); da.line(p,fill=255,width=ww)
lum=lum.resize((W,H),Image.LANCZOS); al=al.resize((W,H),Image.LANCZOS); L=np.asarray(lum).astype(float); A=np.asarray(al).astype(float)
A[int(H*.965):]=0; Lb=L.copy(); Am=A/255
for r in(2,4,8,16,32): bl=np.asarray(Image.fromarray((L).astype('u1')).filter(ImageFilter.GaussianBlur(r))).astype(float); ba=np.asarray(al.filter(ImageFilter.GaussianBlur(r))).astype(float)/255; fill=np.where(ba>.01,bl/np.maximum(ba,.01),0); Lb=np.where((Am<.5)&(Lb<30)&(fill>0),fill,Lb)
Lb=np.where(Lb<20,130,Lb)
Image.fromarray(np.dstack([Lb]*3+[A]).clip(0,255).astype('u1')).save('hair.png')
