"""Make the Taj's textures from openly licensed photographs (raw/, listed in refs/SOURCES.md) into out/tex/.
Run: .venv/bin/python textures.py [name ...]

Photographs taken square-on are kept as they are, evened out in light and colour; build.py projects them
onto the measured geometry with the same cameras (see cameras.py). Ornament is cut from close-ups into trim.jpg,
a sheet of rows that repeat along U. Marble, sandstone, paving and grass are drawn.
"""
import sys, json, os
import cv2, numpy as np
from scipy.ndimage import gaussian_filter, zoom
HERE=os.path.dirname(os.path.abspath(__file__)); RAW=HERE+'/raw/'; OUT=HERE+'/out/tex/'
os.makedirs(OUT,exist_ok=True)
rng=np.random.default_rng(1632)
MARBLE=np.array([222,217,206],float)      # sRGB, the clean stone in open shade
def load(n): return cv2.cvtColor(cv2.imread(RAW+n,cv2.IMREAD_COLOR),cv2.COLOR_BGR2RGB).astype(np.float32)
def save(n,a,q=86):
    a=np.clip(a,0,255).astype(np.uint8)
    cv2.imwrite(OUT+n,cv2.cvtColor(a,cv2.COLOR_RGB2BGR) if a.ndim==3 and a.shape[2]==3 else a,[cv2.IMWRITE_JPEG_QUALITY,q])
    print(n,a.shape)
def size(a,w,h): return cv2.resize(a,(int(w),int(h)),interpolation=cv2.INTER_AREA if a.shape[1]>w else cv2.INTER_CUBIC)
def even(a,sig,k=.6,tone=MARBLE,sat=.65,pct=70):
    """Flatten slow light changes by k, bring the stone to `tone`, pull colour casts in."""
    lum=a.mean(2); base=cv2.GaussianBlur(size(lum,lum.shape[1]//8,lum.shape[0]//8),(0,0),sig/8)
    base=size(base,lum.shape[1],lum.shape[0]); g=np.median(base)
    a=a*((g/np.maximum(base,20))**k)[...,None]
    ref=np.array([np.percentile(a[...,c],pct) for c in range(3)]); a=a*(tone/ref)
    l=a.mean(2,keepdims=True); d=a-l; target=(MARBLE-MARBLE.mean())*(l/MARBLE.mean())
    return target*(1-sat)+d*sat+l if tone is MARBLE else d*sat+l
def quad(a,pts,w,h):
    M=cv2.getPerspectiveTransform(np.float32(pts),np.float32([[0,0],[w,0],[w,h],[0,h]])); return cv2.warpPerspective(a,M,(int(w),int(h)),flags=cv2.INTER_AREA)
def mirror(t): return np.concatenate([t,t[:,::-1]],1)
def fbm(h,w,octs=6,beta=.55,seed=0,ax=(1,1)):
    r=np.random.default_rng(seed); o=np.zeros((h,w),np.float32)
    for k in range(octs):
        n=2**(k+2); g=r.standard_normal((max(2,n*ax[0]),max(2,n*ax[1]))).astype(np.float32)
        g=np.pad(g,2,mode='wrap'); z=cv2.resize(g,(int(w*g.shape[1]/(g.shape[1]-4)),int(h*g.shape[0]/(g.shape[0]-4))),interpolation=cv2.INTER_CUBIC)
        oy=(z.shape[0]-h)//2; ox=(z.shape[1]-w)//2; o+=z[oy:oy+h,ox:ox+w]*beta**k
    return o/o.std()

# ---- photographs projected onto the buildings (crops in display pixels, see cameras.py) ----
def pish():
    k=3878/1150; a=load('pish.jpg')[int(225*k):int(1520*k),:int(1110*k)]
    H,W=a.shape[:2]; y=np.arange(H)[:,None]/k+225; x=np.arange(W)[None]/k
    out=even(a,900,.45,MARBLE,.62)
    # the recess glows yellow with light off the floor: the light goes, the stone stays
    m=((x>185)&(x<850)&(y>640)).astype(np.float32); m=cv2.GaussianBlur(m,(0,0),60)
    rec=even(a,500,.75,MARBLE*.96,.38); out=out*(1-m[...,None])+rec*m[...,None]
    save('pish.jpg',size(out,3072,3584),84)
def bay():
    k=2800/1614; a=load('bay.jpg')[:int(1540*k),int(815*k):]
    out=even(a,260,.8,MARBLE,.5); out=cv2.addWeighted(out.astype(np.float32),1.25,cv2.GaussianBlur(out.astype(np.float32),(0,0),3),-.25,0)
    save('bay.jpg',size(out,1400,2688),85)
def mosque():
    k=3334/1500; a=load('mosque.jpg')[int(330*k):int(900*k),int(100*k):int(1446*k)]
    a=255*(a/255)**.72; l=a.mean(2,keepdims=True); a=l+(a-l)*1.05
    save('mosque.jpg',size(a,3072,1300),86)
def gate():
    k=3189/1500; a=load('gate.jpg')[int(225*k):int(870*k),int(150*k):int(1390*k)]
    a=255*(a/255)**.8
    save('gate.jpg',size(a,2880,1498),86)

# ---- stone ----
def ashlar(S,m,course,lens,seed,tone,var,vein,joint,veins=1.):
    """Slabs of `course` rows with lengths around `lens` (m), each with its own piece of stone."""
    px=S/m; r=np.random.default_rng(seed); out=np.zeros((S,S,3),np.float32); H=np.zeros((S,S),np.float32)
    big=fbm(S,S,7,.6,seed+1,(1,2)); fine=fbm(S,S,8,.8,seed+2); y=0; rows=[]
    n=int(round(m/course)); hs=[S*i//n for i in range(n+1)]
    for i in range(n):
        k=max(2,int(round(m/lens))); cut=np.sort((np.arange(k)+r.uniform(-.28,.28,k)+(i%2)*.5)/k%1); xs=(cut*S).astype(int)
        for j in range(k):
            x0=xs[j]; x1=xs[(j+1)%k]; w=(x1-x0)%S or S; h=hs[i+1]-hs[i]
            yy,xx=np.mgrid[0:h,0:w].astype(np.float32)
            th=r.uniform(-.9,.9); sx,sy=r.integers(0,S,2)
            q=(xx*np.cos(th)+yy*np.sin(th)); p=(-xx*np.sin(th)+yy*np.cos(th))
            def tap(u,v): return cv2.remap(big,((u+sx)%S).astype(np.float32),((v+sy)%S).astype(np.float32),cv2.INTER_LINEAR)
            warp=tap(xx*.5,yy*.5); st=tap(q*.16+warp*9,p*1.5+warp*14)          # streaks run along the slab
            v=np.clip(st*.55+.05,0,1.2)*r.uniform(.15,1.)**1.5
            t=tone+r.normal(0,var)+r.normal(0,var*.22)*np.array([1,.1,-1.1])
            a=t[None,None]-(v*vein*veins)[...,None]*np.array([.96,1,1.06])+warp[...,None]*1.6
            ix=(x0+np.arange(w))%S; out[hs[i]:hs[i+1],ix]=a
            e=np.minimum(np.minimum(xx,w-1-xx),np.minimum(yy,h-1-yy)); H[hs[i]:hs[i+1],ix]=np.clip(e/max(joint*px,.5),0,1)
    out+=fine[...,None]*1.6
    out*=(1-.26*(joint>0)+.26*(joint>0)*cv2.GaussianBlur(H,(0,0),.8))[...,None]
    return out
def marble(): save('marble.jpg',ashlar(2048,6.4,.5818,1.15,5,MARBLE+[3,2,1],6,30,.010),88)
def mortar():
    # the minarets: white blocks with dark inlaid joints
    a=ashlar(2048,6.4,.5333,1.2,61,MARBLE+[1,0,-2],6,24,.0); b=ashlar(2048,6.4,.5333,1.2,61,MARBLE*0+100,0,0,.022,0)
    m=np.clip((b.mean(2)-74)/24,0,1)[...,None]; save('mortar.jpg',a*m+np.array([70,68,66.])*(1-m),87)
def infloor():
    S=1024; m=2.4; a=ashlar(S,m,m,m,91,MARBLE,1,14,.0); yy,xx=np.mgrid[0:S,0:S]/S*2; u=(xx%1)-.5; v=(yy%1)-.5
    d=np.minimum(np.maximum(abs(u),abs(v))-.30,(abs(u)+abs(v))/np.sqrt(2)-.30); L=np.clip(1-np.abs(d)/.016,0,1)
    c=np.minimum(np.abs(np.abs(u)-.5),np.abs(np.abs(v)-.5)); L=np.maximum(L,np.clip(1-c/.012,0,1)*(d>.0)); L=cv2.GaussianBlur(L.astype(np.float32),(0,0),1.)[...,None]
    save('infloor.jpg',a*(1-L)+np.array([46,44,44.])*L,88)
def hall():
    save('hall.jpg',ashlar(2048,6.4,1.28,2.1,95,MARBLE+[3,1,-3],2.2,22,.007),88)
def leaf():
    # leaves: small strokes of light and dark, laid over each other
    S=512; r=np.random.default_rng(7); a=np.empty((S,S,3),np.float32); a[:]=(96,104,78)
    for i in range(9000):
        x,y=r.integers(0,S,2); l=r.uniform(3,9); t=r.uniform(0,np.pi); c=np.array([176,196,132.])*r.uniform(.28,1.15)*(.5+.5*i/9000)
        for dx in(-S,0,S):
            for dy in(-S,0,S):
                if -20<x+dx<S+20 and -20<y+dy<S+20: cv2.ellipse(a,(int(x+dx),int(y+dy)),(int(l),max(1,int(l*.35))),np.degrees(t),0,360,c.tolist(),-1,cv2.LINE_AA)
    save('leaf.jpg',a,84)
def floor(): save('floor.jpg',ashlar(2048,6.4,.71,1.3,9,np.array([208,201,187.]),9,30,.014),87)
def sand():
    a=ashlar(2048,5.0,.5,.9,21,np.array([146,82,67.]),8,10,.012,.6); sp=fbm(2048,2048,9,.95,31)
    save('sand.jpg',a+sp[...,None]*4*np.array([1,.8,.7]),85)
def pave():
    """The riverfront terrace: red sandstone hexagons and six-point stars outlined in pale stone."""
    S=2048; m=4.8; a=ashlar(S,m,.6,.8,41,np.array([158,92,74.]),8,8,.012)
    yy,xx=np.mgrid[0:S,0:S]/S; n=4; L=np.zeros((S,S),np.float32)
    for th in (0,np.pi/4,np.pi/2,3*np.pi/4):
        c=xx*np.cos(th)+yy*np.sin(th); f=n if th%(np.pi/2)<1e-6 else n*np.sqrt(2)
        d=np.abs(((c*f)%1)-.5)/f*m; L=np.maximum(L,1-np.clip((d-.016)/.004,0,1))
    c=np.array([182,146,124.]); L=cv2.GaussianBlur(L,(0,0),1.2)[...,None]; n2=fbm(S,S,8,.8,44)[...,None]
    save('pave.jpg',a*(1-L*.8)+c*L*.8+n2*3,85)
def grass():
    S=1024; g=fbm(S,S,9,.95,51); b=fbm(S,S,4,.6,52); a=np.array([86,110,48.])+g[...,None]*np.array([11,13,8])+b[...,None]*np.array([3,2.4,1.5])
    save('grass.jpg',a,84)

# ---- the trim sheet ----
def trim():
    W=4096; rows=[]; meta={}
    def row(name,t,reps,h,metres):
        w=W//reps; t=size(t,w,h); r=np.tile(t,(1,reps+1,1))[:,:W]; rows.append((name,r,metres))
    def clean(t,white=MARBLE,k=.5):
        ref=np.array([np.percentile(t[...,c],75) for c in range(3)]); t=t*(white/ref); bl=cv2.GaussianBlur(t.mean(2),(0,0),max(t.shape)//6); return t*((bl.mean()/np.maximum(bl,30))**k)[...,None]
    k=3.968; a=load('merlon.jpg'); t=quad(a,[(160*k,274*k),(357*k,277*k),(357*k,588*k),(160*k,585*k)],256,320); row('merlon',clean(mirror(t)),8,320,7.2)
    k=3878/1150; a=load('pish.jpg')
    t=a[int(0*k):int(92*k),int(499*k):int(545*k)]; row('lattice',clean(mirror(t) if False else mirror(a[int(0*k):int(92*k),int(498*k):int(545*k)]),k=.2),20,300,20*1.9)
    t=a[int(148*k):int(188*k),int(454*k):int(584*k)]; row('lily',clean(t,k=.3),16,110,16*2.6)
    k=5.975; a=load('border.jpg'); t=a[int(103*k):int(260*k),int(156*k):int(403*k)]; row('border',clean(mirror(t)),10,256,10*.62)
    k=3.84; a=load('base.jpg')
    row('baseA',clean(mirror(a[int(58*k):int(212*k),int(357*k):int(438*k)])),20,150,20*.22)
    row('baseB',clean(mirror(a[int(228*k):int(480*k),int(345*k):int(645*k)])),8,220,8*.83)
    row('baseC',clean(mirror(a[int(497*k):int(606*k),int(57*k):int(131*k)])),20,110,20*.2)
    def zig(bg,c1,c2,w,h,lw):
        s=4; im=np.empty((h*s,w*s,3),np.float32); im[:]=bg; yy,xx=np.mgrid[0:h*s,0:w*s].astype(np.float32)
        f=np.abs(((yy/(h*s)*2)%1)-.5)*2; q=((xx/(w*s))-f*.55)%1
        im[(q>.10)&(q<.10+lw)]=c1; im[(q>.55)&(q<.55+lw)]=c2; return size(im,w,h)
    row('zig',zig(MARBLE,(70,68,66),(176,160,128),128,128,.085),32,128,32*.36)
    row('zigred',zig((146,70,56),(225,218,205),(50,44,44),128,128,.2),32,128,32*.45)
    row('chevron',zig(MARBLE,(58,52,46),(176,136,72),128,128,.17),32,128,32*.16)
    s=np.empty((64,256,3),np.float32); s[:]=MARBLE; s[18:24]=s[40:46]=(40,42,44); row('lines',s,16,64,16)
    s=np.empty((96,256,3),np.float32); s[:]=MARBLE; yy,xx=np.mgrid[0:96,0:256]; s*=(.62+.38*np.sin(((xx/256*2+yy/96*.8)%1)*np.pi))[...,None]; row('rope',s,16,96,16*.5)
    m=load('mosque.jpg'); k=3334/1500; t=m[int(359*k):int(375*k),int(700*k):int(742*k)]; row('redfrieze',255*(t/255)**.72,12,110,12*1.8)
    t=m[int(845*k):int(878*k),int(530*k):int(636*k)]; row('reddado',255*(t/255)**.72,10,160,10*4.5)
    PAD=8; y=0; H=sum(r.shape[0]+2*PAD for _,r,_ in rows); sheet=np.zeros((H,W,3),np.float32)
    for name,r,metres in rows:
        h=r.shape[0]; sheet[y:y+h+2*PAD]=np.pad(r,((PAD,PAD),(0,0),(0,0)),mode='edge')
        meta[name]=dict(v0=1-(y+PAD+h-1)/H,v1=1-(y+PAD+1)/H,metres=metres,px=h); y+=h+2*PAD
    json.dump(meta,open(HERE+'/out/trim.json','w'),indent=1); save('trim.jpg',sheet,88)

# ---- inside, and flat panels ----
def panels():
    """A 4096 x 2048 sheet of things that don't repeat; out/panels.json has each one's place."""
    W,H=4096,2048; sh=np.empty((H,W,3),np.float32); sh[:]=MARBLE; meta={}
    def put(name,t,x,y,w,h):
        sh[y:y+h,x:x+w]=size(t,w,h); meta[name]=[(x+2)/W,1-(y+h-2)/H,(x+w-2)/W,1-(y+2)/H]
    def tone(t,p=72,sat=.7):
        ref=np.array([np.percentile(t[...,c],p) for c in range(3)]); t=t*(MARBLE/ref); l=t.mean(2,keepdims=True); return l+(t-l)*sat
    sp=cv2.cvtColor(cv2.imread(RAW+'spandrel.png',-1),cv2.COLOR_BGRA2RGBA).astype(np.float32)
    al=sp[...,3]; ys,xs=np.where(al>40); sp=sp[ys.min():ys.max()+1,xs.min():xs.max()+1]
    blue=(sp[...,2]>sp[...,0]+35)&(sp[...,2]>sp[...,1]+20)
    rgb=sp[...,:3].copy(); A=sp[...,3:]/255; rgb=rgb*A+MARBLE*(1-A); rgb[blue&(sp[...,3]>40)]=(60,58,54)
    hi=rgb.min(2)>235; rgb[hi]=MARBLE; put('spandrel',rgb,0,0,1800,int(1800*rgb.shape[0]/rgb.shape[1])); meta['spandrelAspect']=rgb.shape[0]/rgb.shape[1]
    k=3.84; a=load('dado.jpg'); t=a[int(225*k):int(640*k),int(62*k):int(945*k)]; put('relief',tone(t,70,.35),1810,0,1280,600)
    k=3154/1000; a=load('ceno.jpg')
    put('cenoBase',tone(a[int(425*k):int(662*k),int(52*k):int(952*k)],60,.95),1810,610,1600,420)
    put('cenoEnd',tone(a[int(82*k):int(228*k),int(424*k):int(582*k)],60,.95),3100,0,620,570)
    put('cenoMould',tone(a[int(302*k):int(344*k),int(368*k):int(648*k)],60,.95),1810,1040,1000,150)
    put('cenoSlab',tone(a[int(376*k):int(418*k),int(300*k):int(703*k)],60,.95),2820,1040,1100,120)
    # the screen round the tombs, from an 1860s photograph: the inlay coloured (big dark shapes red, thin ones green)
    g=load('screen2.jpg').mean(2); k=1000/700; Y=lambda y:int(1400+y*k); X=lambda x:int(x*k)
    def inlay(t):
        n=np.clip((t-70)/110,0,1); d=((1-n)>.5).astype(np.uint8); core=cv2.morphologyEx(d,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7)))
        core=cv2.GaussianBlur(core.astype(np.float32),(0,0),2.)[...,None]; col=np.array([48,66,52.])*(1-core)+np.array([140,40,34.])*core
        return MARBLE*n[...,None]+col*(1-n[...,None])
    put('post',inlay(g[Y(425):Y(1230),X(462):X(543)]),0,760,160,1280)
    put('rail',inlay(g[Y(328):Y(410),X(0):X(460)]),170,760,900,160)
    # a window or door screen: marble bars, hexagon holes onto the dark
    w=640; im=np.empty((w,w,3),np.float32); im[:]=MARBLE*.95; yy,xx=np.mgrid[0:w,0:w].astype(np.float32); hole=np.zeros((w,w),np.float32); R=w/12/2
    for j in range(14):
        for i in range(13):
            cx=(i+.5*(j%2))*2*R; cy=j*R*1.732; dx=np.abs(xx-cx); dy=np.abs(yy-cy); hole=np.maximum(hole,((np.maximum(dx,dx*.5+dy*.866))<R*.78).astype(np.float32))
    e=np.minimum(np.minimum(xx,w-1-xx),np.minimum(yy,w-1-yy)); hole[e<w*.045]=0; hole=cv2.GaussianBlur(hole,(0,0),1.)[...,None]
    put('hexdark',im*(1-hole)+np.array([38,34,30.])*hole,170,930,640,640); put('hexlight',im*.62*(1-hole)+np.array([255,252,240.])*hole,820,930,640,640)
    # a cusped blind panel cut in the stone
    w,h=360,520; yy,xx=np.mgrid[0:h,0:w].astype(np.float32); ht=np.ones((h,w),np.float32)
    ht[(xx>24)&(xx<w-24)&(yy>24)&(yy<h-24)]=.55; u=np.abs(xx-w/2)/(w*.36); top=h*.22+h*.20*u**1.5+np.abs(np.sin(u*np.pi*2.6))*-10+10
    ht[(u<1)&(yy>top)&(yy<h-60)]=.15; ht=cv2.GaussianBlur(ht,(0,0),2.); gx=cv2.Sobel(ht,cv2.CV_32F,1,0); gy=cv2.Sobel(ht,cv2.CV_32F,0,1)
    b=ashlar(1024,6.4,6.4,6.4,77,MARBLE,1,12,.0)[:h,:w]; put('cusp',b*(1+gy*.34-gx*.20)[...,None],1470,930,w,h)
    # the net of ribs on a half vault
    w,h=1024,700; yy,xx=np.mgrid[0:h,0:w].astype(np.float32); u=xx/w; v=1-yy/h; L=np.zeros((h,w),np.float32)
    for s in (1,-1):
        q=((u*9+s*v*4.5)%1); L=np.maximum(L,np.clip(1-np.abs(q-.5)/.035,0,1)*(v>.26))
    n=((u*14)%1)-.5; arch=.22-.09*np.abs(n*2)**2; L=np.maximum(L,np.clip(1-np.abs(v-arch)/.012,0,1)*(np.abs(n)<.4)); L=np.maximum(L,np.clip(1-np.abs(np.abs(n)-.4)/.03,0,1)*(v<.14))
    L=cv2.GaussianBlur(L,(0,0),1.6); gy=cv2.Sobel(L,cv2.CV_32F,0,1)
    b=size(ashlar(1024,6.4,.5818,1.2,79,MARBLE*.985,6,20,.01),w,h); put('vault',b*(1+L*.05+gy*.10)[...,None],1840,1330,w,h)
    json.dump(meta,open(HERE+'/out/panels.json','w'),indent=1); save('panels.jpg',sh,88)
    # the pierced lattice itself, holes cut through (alpha)
    p=g[Y(462):Y(1445),X(58):X(414)]; t=np.concatenate([p[:,::-1],p],1); t=size(t,740,1024)
    bl=cv2.GaussianBlur(t,(0,0),1.6); al=np.clip((bl-72)/46,0,1); al=np.maximum(al,cv2.GaussianBlur(cv2.dilate((al>.5).astype(np.uint8),np.ones((4,4))).astype(np.float32),(0,0),1.2)*.95)
    lum=np.clip(206+(t-110)*.35,165,245)[...,None]*MARBLE/MARBLE.max(); q=g[Y(95):Y(296),X(0):X(450)]; q=size(q,900,402); qa=np.clip((cv2.GaussianBlur(q,(0,0),1.5)-66)/40,0,1)
    H=np.zeros((1024+402,900,4),np.float32); H[...,:3]=MARBLE*.8; H[:1024,:740,:3]=lum; H[:1024,:740,3]=al*255; H[1024:,:,:3]=np.clip(196+(q-110)*.5,110,245)[...,None]*MARBLE/MARBLE.max(); H[1024:,:,3]=np.maximum(qa,cv2.dilate((qa>.5).astype(np.uint8),np.ones((5,5))).astype(np.float32)*.9)*255
    b=np.clip(H,0,255).astype(np.uint8); cv2.imwrite(OUT+'jali.png',cv2.cvtColor(b,cv2.COLOR_RGBA2BGRA)); print('jali.png',b.shape)
if __name__=='__main__':
    todo=sys.argv[1:] or ['pish','bay','mosque','gate','marble','floor','mortar','infloor','hall','leaf','sand','pave','grass','trim','panels']
    for f in todo: globals()[f]()
