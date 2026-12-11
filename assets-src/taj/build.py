"""Build the Taj Mahal complex from measurements: blender -b --factory-startup --python build.py -- OUT.glb [--nobake]
World: metres, x east, y north, z up, the tomb's centre at the origin, the garden's ground at z 0.
Sizes: spec.md. Photographs are projected through the cameras below (cameras: see spec.md, "Cameras").
"""
import bpy, sys, json, os, math
import numpy as np
from math import pi, sin, cos, tan, sqrt, radians
HERE=os.path.dirname(os.path.abspath(__file__)); ARG=sys.argv[sys.argv.index('--')+1:]; OUT=ARG[0]; BAKE='--nobake' not in ARG
TRIM=json.load(open(HERE+'/out/trim.json')); PAN=json.load(open(HERE+'/out/panels.json'))
TERR=1.2; PL=6.9               # riverfront terrace and the plinth's floor, above the garden
R0,XC=28.45,21.345             # the tomb: half its width, and where each chamfer starts
bpy.ops.wm.read_factory_settings(use_empty=True)

# ---------------------------------------------------------------- kit
class Kit:
    def __init__(s): s.v=[];s.uv=[];s.f=[];s.m=[];s.sm=[];s.n=0;s.mats=[];s.ov=[];s.over=False
    def mat(s,name):
        if name not in s.mats: s.mats.append(name)
        return s.mats.index(name)
    def grid(s,P,UV,mat,smooth=False,flip=False,skip=None):
        P=np.asarray(P,float); UV=np.asarray(UV,float); a,b=P.shape[:2]; i0=s.n
        s.v.extend(P.reshape(-1,3).tolist()); s.uv.extend(UV.reshape(-1,2).tolist()); s.n+=a*b; mi=s.mat(mat)
        for i in range(a-1):
            for j in range(b-1):
                if skip and skip(P[i:i+2,j:j+2].reshape(-1,3).mean(0)): continue
                q=[i0+i*b+j,i0+(i+1)*b+j,i0+(i+1)*b+j+1,i0+i*b+j+1]
                if flip: q=q[::-1]
                p=[tuple(np.round(s.v[k],5)) for k in q]
                q=[q[k] for k in range(4) if p[k]!=p[k-1]]
                if len(q)>2: s.f.append(q); s.m.append(mi); s.sm.append(smooth); s.ov.append(s.over)
    def mesh(s,name,keep):
        ids=[i for i,o in enumerate(s.ov) if o==keep]; fs=[s.f[i] for i in ids]; used=sorted({q for f in fs for q in f}); re={q:i for i,q in enumerate(used)}
        me=bpy.data.meshes.new(name); me.from_pydata([s.v[q] for q in used],[],[[re[q] for q in f] for f in fs]); U=np.asarray(s.uv)[used]
        uv=me.uv_layers.new(name='UVMap'); li=np.zeros(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',li); uv.data.foreach_set('uv',U[li].ravel().astype(np.float32))
        for m in s.mats: me.materials.append(material(m))
        me.polygons.foreach_set('material_index',np.asarray([s.m[i] for i in ids],np.int32)); me.polygons.foreach_set('use_smooth',np.asarray([s.sm[i] for i in ids],bool)); me.update()
        ob=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(ob); return ob
    def obj(s,name):
        ob=s.mesh(name,False)
        if any(s.ov): o=s.mesh(name+'_over',True); o.parent=ob; o.visible_shadow=False; o.visible_diffuse=False; OVER[ob.name]=o
        return ob
OVER={}
def over(fn):
    def w(k,*a,**q):
        was=k.over; k.over=True; r=fn(k,*a,**q); k.over=was; return r
    return w
MATS={}
def material(n):
    if n not in MATS:
        m=bpy.data.materials.new(n); m.use_nodes=True; MATS[n]=m
        b=m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=.6
        f={'pish':'pish.jpg','bay':'bay.jpg','mosque':'mosque.jpg','gate':'gate.jpg','trim':'trim.jpg','panels':'panels.jpg','jali':'jali.png'}.get(n.replace('in_',''),n.replace('in_','')+'.jpg')
        if os.path.exists(HERE+'/out/tex/'+f):
            t=m.node_tree.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(HERE+'/out/tex/'+f,check_existing=True); m.node_tree.links.new(t.outputs[0],b.inputs['Base Color'])
            if n=='jali': m.node_tree.links.new(t.outputs[1],b.inputs['Alpha'])
        else:
            b.inputs['Base Color'].default_value={'metal':(.30,.19,.07,1),'dark':(.01,.01,.012,1),'water':(.05,.12,.12,1),'glow':(1,.97,.9,1)}.get(n.replace('in_',''),(.5,.5,.5,1))
    return MATS[n]
class Frame:
    """A wall: u along it, h up, d into it."""
    def __init__(s,x,y,deg): s.o=np.array([x,y]); t=radians(deg); s.U=np.array([cos(t),sin(t)]); s.N=np.array([-sin(t),cos(t)])
    def __call__(s,u,h,d=0.):
        u,h,d=np.broadcast_arrays(np.asarray(u,float),np.asarray(h,float),np.asarray(d,float))
        xy=s.o+u[...,None]*s.U+d[...,None]*s.N; return np.concatenate([xy,h[...,None]],-1)
SIZE={'marble':6.4,'floor':6.4,'mortar':6.4,'sand':5.0,'pave':4.8,'grass':9.0,'infloor':2.4,'in_hall':6.4,'in_infloor':2.4,'dark':9,'metal':9,'water':9,'in_glow':9,'in_dark':9}
def tile(mat): k=SIZE[mat]; return lambda u,h,d: np.stack([(u+d)/k,h/k],-1)
def lin(a,b,step): return np.linspace(a,b,max(1,int(math.ceil(abs(b-a)/step-1e-6)))+1)
STEP=1.3
def plane(k,F,u0,u1,h0,h1,mat,uv=None,d=0.,flip=False,step=None,skip=None):
    U,H=np.meshgrid(lin(u0,u1,step or STEP),lin(h0,h1,step or STEP),indexing='ij'); D=np.full_like(U,d); k.grid(F(U,H,D),(uv or tile(mat))(U,H,D),mat,flip=flip,skip=skip)
@over
def rect(k,F,u0,u1,h0,h1,d,name,mat='panels',flip=False):
    x0,y0,x1,y1=PAN[name]; U=np.array([[u0,u0],[u1,u1]]); H=np.array([[h0,h1],[h0,h1]]); k.grid(F(U,H,d),np.stack([np.where(U==u0,x0,x1),np.where(H==h0,y0,y1)],-1),mat,flip=flip)
@over
def row(k,F,u0,u1,h0,h1,d,name,mat='trim',scale=1.,d1=None):
    """A strip of the trim sheet. d1: its depth at the top, to slope it."""
    t=TRIM[name]; us=lin(u0,u1,3.); U=np.stack([us,us],1); H=np.array([[h0,h1]]).repeat(len(us),0); D=np.array([[d,d if d1 is None else d1]]).repeat(len(us),0)
    k.grid(F(U,H,D),np.stack([U/(t['metres']*scale),np.where(H==h0,t['v0'],t['v1'])],-1),mat)
@over
def vrow(k,F,u0,u1,h0,h1,d,name,mat='trim'):
    t=TRIM[name]; hs=lin(h0,h1,4.); U=np.array([[u0]*len(hs),[u1]*len(hs)]); H=np.array([hs,hs]); k.grid(F(U,H,d),np.stack([H/t['metres'],np.where(U==u0,t['v0'],t['v1'])],-1),mat)
def across(k,F,u0,u1,d0,d1,h,mat,flip=False,step=None):
    """A floor or a top: normal up, unless flipped."""
    U,D=np.meshgrid(lin(u0,u1,step or STEP*2),lin(d0,d1,step or STEP*2),indexing='ij'); P=F(U,np.full_like(U,h),D); s=SIZE[mat]; k.grid(P,P[...,:2]/s,mat,flip=flip)
def side(k,F,u,d0,d1,h0,h1,mat,flip=False,uv=None,step=None):
    D,H=np.meshgrid(lin(d0,d1,step or STEP),lin(h0,h1,step or STEP),indexing='ij'); U=np.full_like(D,u); k.grid(F(U,H,D),(uv or tile(mat))(U,H,D),mat,flip=flip)
def box(k,F,u0,u1,d0,d1,h0,h1,mat,top=True,bottom=False,back=True):
    plane(k,F,u0,u1,h0,h1,mat,d=d0,step=4); side(k,F,u0,d0,d1,h0,h1,mat,flip=True,step=4); side(k,F,u1,d0,d1,h0,h1,mat,step=4)
    if back: plane(k,F,u0,u1,h0,h1,mat,d=d1,flip=True,step=4)
    if top: across(k,F,u0,u1,d0,d1,h1,mat,step=6)
    if bottom: across(k,F,u0,u1,d0,d1,h0,mat,flip=True,step=6)
def lathe(k,prof,n,mat,c=(0,0),uv=None,smooth=True,phase=0.,lobes=None):
    """prof: (r,z) from the bottom up."""
    th=np.linspace(0,2*pi,n+1)+phase; r=np.array([p[0] for p in prof]); z=np.array([p[1] for p in prof]); T,Rr=np.meshgrid(th,r,indexing='ij'); Z=np.broadcast_to(z,T.shape)
    if lobes: Rr=Rr*(1+lobes[1]*np.abs(np.cos(T*lobes[0]/2)))
    P=np.stack([c[0]+Rr*np.cos(T),c[1]+Rr*np.sin(T),Z],-1); s=np.concatenate([[0],np.cumsum(np.hypot(np.diff(r),np.diff(z)))]); rm=max(r.max(),.2)
    if uv is None: m=SIZE.get(mat,6.4); q=max(1,round(2*pi*rm/m)); UV=np.stack([(T-phase)/(2*pi)*q,np.broadcast_to(z[0]+s,T.shape)/m],-1)
    else: UV=uv(T-phase,s/max(s[-1],1e-6))
    k.grid(P,UV,mat,smooth=smooth)
def ringrow(k,prof,n,name,c=(0,0),mat='trim',reps=None):
    t=TRIM[name]; rm=max(p[0] for p in prof); q=(reps or max(1,round(2*pi*rm/t['metres']*4)/4)); q=max(1,round(q*4))/4
    q=round(q) or 1 if q>=1 else 1
    lathe(k,prof,n,mat,c,uv=lambda T,s:np.stack([T/(2*pi)*q,t['v0']+(t['v1']-t['v0'])*s*np.ones_like(T)],-1))
def arch(a,hs,ha,n=9):
    """A Mughal pointed arch, left spring to right spring: (u,h)."""
    t=np.linspace(0,1,n)[:,None]; c=np.array([[1,0],[1,.55],[.55,.79],[0,1]]); b=(1-t)**3*c[0]+3*(1-t)**2*t*c[1]+3*(1-t)*t*t*c[2]+t**3*c[3]
    b=b*[a,ha-hs]+[0,hs]; l=b*[-1,1]; return np.concatenate([l,b[::-1][1:]])
def wall_arch(k,F,u0,u1,h0,h1,uc,a,hs,ha,fl,mat,uv=None,d=0.,flip=False,nv=4):
    uv=uv or tile(mat)
    plane(k,F,u0,uc-a,h0,h1,mat,uv,d,flip); plane(k,F,uc+a,u1,h0,h1,mat,uv,d,flip)
    if fl>h0: plane(k,F,uc-a,uc+a,h0,fl,mat,uv,d,flip)
    A=arch(a,hs,ha)+[uc,0]; U=A[:,:1].repeat(nv,1); H=A[:,1:]+(h1-A[:,1:])*np.linspace(0,1,nv)[None]; D=np.full_like(U,d); k.grid(F(U,H,D),uv(U,H,D),mat,flip=flip)
def soffit(k,F,uc,a,hs,ha,fl,d0,d1,mat,uv=None):
    """The thickness of an arched opening."""
    A=np.concatenate([[[-a,fl]],arch(a,hs,ha),[[a,fl]]])+[uc,0]; s=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(A,axis=0).T))]); n=2
    U=A[:,:1].repeat(n,1); H=A[:,1:].repeat(n,1); D=np.broadcast_to(np.linspace(d0,d1,n),U.shape); m=SIZE.get(mat,6.4)
    UV=uv(U,H,D) if uv else np.stack([np.broadcast_to(D/m,U.shape),np.broadcast_to(s[:,None]/m,U.shape)],-1); k.grid(F(U,H,D),UV,mat,flip=True)
def bow(F,uc,a,dd,n,th,d0):
    c,s=np.cos(th),np.abs(np.sin(th)); q=np.maximum(np.abs(c),s); q=q*((np.abs(c)/q)**n+(s/q)**n)**(1./n); return uc-a*c/q, d0+dd*s/q
def niche(k,F,uc,a,fl,hs,ha,dd,mat,uv,n0=40,d0=0.,floor='marble',nth=24,skip=None,step=1.1):
    """A recess with a half vault: its plan a rectangle (n0 large) or a bow (n0 about 2.6)."""
    th=np.linspace(0,pi,nth+1); hh=lin(fl,hs,step); u,d=bow(F,uc,a,dd,n0,th,d0)
    U=u[:,None].repeat(len(hh),1); D=d[:,None].repeat(len(hh),1); H=np.broadcast_to(hh,U.shape); k.grid(F(U,H,D),uv(U,H,D),mat,skip=skip)
    A=arch(a,hs,ha)[:9][::1]; w=-A[:,0]; hv=A[:,1]; U=[];D=[];H=[]
    for wi,hi in zip(w,hv):
        t=(hi-hs)/(ha-hs); n=2+(n0-2)*(1-t)**3; ui,di=bow(F,uc,wi,dd*(wi/a)**.85 if wi>1e-6 else 0,n,th,d0); U.append(ui);D.append(di);H.append(np.full_like(ui,hi))
    U,D,H=np.array(U).T,np.array(D).T,np.array(H).T; k.grid(F(U,H,D),uv(U,H,D),mat,smooth=True)
    across(k,F,uc-a,uc+a,d0,d0+dd,fl,floor)

# ---------------------------------------------------------------- cameras (display pixels of each photograph)
def uv_pish(u,h,d):
    u=np.where(u<-10.15,-u,u); d=np.maximum(d,0); S=49.8*150/(150+d); x=517+S*u; y=1775-S*(h+3); return np.stack([np.clip(x/1110,.002,.998),np.clip(1-(y-225)/1295,.004,.998)],-1)
def uv_bay(uc,dh=0.):
    def f(u,h,d):
        q=180*16.9/(16.9+np.maximum(d,0)); x=q*np.abs(u-uc); y=1332-q*(h-dh-2.08); return np.stack([np.clip(x/799,.002,.995),np.clip(1-y/1540,.002,.998)],-1)
    return f
def uv_mosque(u,h,d):
    S=23.4*80/(80+np.maximum(d,0)); x=773+S*u; y=711-S*(h-7.3); return np.stack([np.clip((x-100)/1346,.002,.998),np.clip(1-(y-330)/570,.01,.998)],-1)
def uv_gate(u,h,d):
    S=29.6*48/(48+np.maximum(d,0)); x=768+S*u; y=808-S*(h-1.7); return np.stack([np.clip((x-150)/1240,.002,.998),np.clip(1-(y-225)/645,.03,.998)],-1)

# ---------------------------------------------------------------- shared pieces
def octo(o):
    """Half lengths of the tomb's outline pushed out by o: (south face, chamfer)."""
    X=(XC+R0)/sqrt(2); X=(X+o)*sqrt(2)-(R0+o); return X,(R0+o-X)/sqrt(2)
def rim(o): X,c=octo(o); m=(R0+o+X)/2; return (Frame(0,-(R0+o),0),X),(Frame(m,-m,45),c)
def finial(k,c,z,h,r,n=8,mat='metal'):
    p=[(.45,0),(.6,.04),(.25,.10),(.62,.16),(1.0,.23),(.62,.30),(.2,.36),(.7,.43),(1.25,.52),(1.0,.60),(.3,.68),(.12,.72),(.5,.77),(.18,.83),(.06,.88),(.02,1.)]
    lathe(k,[(r*a,z+h*b) for a,b in p],n,mat,c)
def guldasta(k,x,y,z0,z1,cap,tip,r=.34,name='zig',body='marble',mat='trim'):
    t=TRIM[name]; n=8; th=np.linspace(0,2*pi,n+1)+pi/8; zs=lin(z0,z1,6.)
    for i in range(n):
        P=np.array([[[x+r*cos(a),y+r*sin(a),z] for z in zs] for a in th[i:i+2]]); k.grid(P,np.array([[[z/t['metres'],t['v0'] if j==0 else t['v1']] for z in zs] for j in (0,1)]),mat)
    for z in np.arange(z0+3.5,z1-2,6.8): lathe(k,[(r,z-.25),(r*1.3,z-.1),(r*1.3,z+.1),(r,z+.25)],8,body,(x,y),phase=pi/8)
    lathe(k,[(r*1.35,z0),(r*1.35,z0+.35),(r*1.9,z0+.8),(r*1.2,z0+1.5),(r*1.0,z0+1.7)],8,body,(x,y),phase=pi/8)
    lathe(k,[(r,z1-.1),(r*1.15,z1+.2),(r*1.9,cap-.35),(r*2.0,cap-.15),(r*1.5,cap),(r*1.5,cap+.15),(r*1.35,cap+.45),(r*.7,cap+.75),(r*.2,cap+.85)],8,body,(x,y),phase=pi/8)
    finial(k,(x,y),cap+.8,tip-cap-.8,r*.42,6)
def onion(k,c,prof,n,mat='marble',lotus=None,lob=(32,.05)):
    lathe(k,prof,n,mat,c)
    if lotus: lathe(k,lotus,n*2 if n<40 else n,mat,c,lobes=lob)
def chhatri(k,c,z0,r,hcol,dome,stone='marble',eave=1.32,n=8,arches=True,tri=24):
    """A pavilion of eight columns: z0 its floor, r to the column centres, dome the dome's radius."""
    z1=z0+hcol; ap=r*cos(pi/8)
    for i in range(n):
        a=i*2*pi/n+pi/8; lathe(k,[(r*.085,z0),(r*.085,z0+.12*hcol),(r*.055,z0+.16*hcol),(r*.055,z0+.8*hcol),(r*.1,z0+.9*hcol)],6,stone,(c[0]+r*cos(a),c[1]+r*sin(a)))
        if arches:
            m=i*2*pi/n; F=Frame(c[0]+ap*cos(m),c[1]+ap*sin(m),math.degrees(m)+90); hw=r*sin(pi/8)
            for dd,fl in((0,False),(r*.07,True)): wall_arch(k,F,-hw,hw,z0+.62*hcol,z1,0,hw*.78,z0+.64*hcol,z0+.88*hcol,z0+.62*hcol,stone,d=dd,flip=fl,nv=2)
            soffit(k,F,0,hw*.78,z0+.64*hcol,z0+.88*hcol,z0+.62*hcol,0,r*.07,stone)
    lathe(k,[(r*.9,z1-.05),(r*eave,z1-.14*r),(r*eave,z1-.11*r),(r*1.0,z1+.16*r),(dome*1.02,z1+.18*r),(dome*1.02,z1+.30*r)],8,stone,c,smooth=False,phase=pi/8)
    lathe(k,[(0.02,z1-.1),(r*.9,z1-.05)],8,stone,c,phase=pi/8) if False else None
    k.grid(np.array([[[c[0]+q*cos(a),c[1]+q*sin(a),z1-.04] for a in np.linspace(0,2*pi,9)+pi/8] for q in (.01,r*.95)]),np.zeros((2,9,2)),stone)
    b=z1+.30*r; R=dome; H=R
    p=[(1.0,0),(1.03,.14),(1.02,.28),(.97,.46),(.87,.64),(.74,.82),(.60,.97)]
    onion(k,c,[(R*x,b+H*y) for x,y in p],tri,'marble',[(R*.62,b+H*.95),(R*.64,b+H*1.0),(R*.40,b+H*1.10),(R*.24,b+H*1.22),(R*.10,b+H*1.36),(R*.06,b+H*1.42)],(16,.08))
    finial(k,c,b+H*1.40,H*.72,R*.085,6)
    return b+H*2.1
def merlons(k,F,u0,u1,h0,h1,thick=.45,stone='marble',name='merlon',mat='trim',d=0.):
    """A parapet: the inlaid band outside, stone inside and on top."""
    q=(h1-h0); plane(k,F,u0,u1,h0,h0+q*.12,stone,d=d,step=6); row(k,F,u0,u1,h0+q*.12,h1-q*.14,d,name,mat,scale=(q*.74)/.8); plane(k,F,u0,u1,h1-q*.14,h1,stone,d=d-.05,step=6)
    across(k,F,u0,u1,d-.05,d+thick,h1,stone,step=6); plane(k,F,u0,u1,h0,h1,stone,d=d+thick,flip=True,step=6)
def cornice(k,F,u0,u1,h,stone='marble',p=.4,d=0.,t=.3):
    for a,b,q in((0,t*.5,p*.5),(t*.5,t,p)):
        plane(k,F,u0,u1,h+a,h+b,stone,d=d-q,step=6); across(k,F,u0,u1,d-q,d,h+b,stone,step=6); across(k,F,u0,u1,d-q,d-q*.4,h+a,stone,flip=True,step=6)

# ---------------------------------------------------------------- the tomb (z 0 is the plinth's floor)
BASE=.95; PA=-.45; DOOR=(.75,3.0)      # the tomb's own base, how far the pishtaq stands out, its door (half width, top)
def bays(k,F,uc,u0,u1):
    for dh,h0 in((0,BASE),(10.05,11.0)):
        uv=uv_bay(uc,dh); wall_arch(k,F,u0,u1,h0,h0+8.53,uc,2.75,6.0+dh,8.6+dh,h0,'bay',uv)
        niche(k,F,uc,2.75,h0,6.0+dh,8.6+dh,3.5,'bay',uv)
    for a,b in((9.48,11.0),(19.53,21.1)): plane(k,F,u0,u1,a,b,'marble')
def tomb_quarter():
    k=Kit()
    for off,h0,h1,name in((.75,0,.26,'baseC'),(.62,.26,.62,'baseB'),(.5,.62,BASE,'baseA')):
        for F,X in rim(off): row(k,F,-X,X,h0,h1,0,name); across(k,F,-X,X,0,.8,h1,'marble',step=8)
    (F,X),(G,c)=rim(0)
    for s in(-1,1):
        u0,u1=sorted((s*11.7,s*X)); bays(k,F,s*16.3,u0,u1); cornice(k,F,u0,u1,21.1); merlons(k,F,u0,u1,21.4,23.0); side(k,F,s*11.7,PA,0,BASE,28,'marble',flip=s<0)
        side(k,F,s*11.7,0,2.9,21.2,28,'marble',flip=s<0)
        guldasta(k,s*11.35,-R0+PA-.12,BASE,31.0,32.1,33.6,.38); guldasta(k,*(F(s*X,0,-.12)[:2]),BASE,25.9,26.9,28.5,.38)
        # the pishtaq's outer dado, and the two sides of the base below it
        x0,x1=sorted((s*6.95,s*10.9)); P=np.array([[[x0,BASE+.02],[x0,2.62]],[[x1,BASE+.02],[x1,2.62]]]); k.grid(F(P[...,0],P[...,1],PA-.03),np.array([[[.165,.040],[.165,.194]],[[.511,.040],[.511,.194]]]),'bay')
    bays(k,G,0,-c,c); cornice(k,G,-c,c,21.1); merlons(k,G,-c,c,21.4,23.0)
    # the pishtaq
    uv=lambda u,h,d:uv_pish(u,h,np.maximum(d,0)*(d>.01)); hs,ha=14.0,19.96; a=6.65
    wall_arch(k,F,-10.1,10.1,BASE,28.0,0,a,hs,ha,BASE,'pish',lambda u,h,d:uv_pish(u,h,0*d),d=PA); [plane(k,F,*sorted((q*10.1,q*11.7)),BASE,28.0,'marble',d=PA) for q in(-1,1)]; soffit(k,F,0,a,hs,ha,BASE,PA,0,'marble')
    door=lambda p:abs(p[0])<DOOR[0]-.01 and p[2]<DOOR[1]-.01 and p[1]>-R0+6.9
    th=np.linspace(0,pi,25); hh=np.array([BASE,DOOR[1],4.2,5.5,6.8,8.1,9.4,10.7,11.1,12.5,hs]); dd=7.0
    # back wall, with the doorway cut through it, then the sides, then the half vault
    us=np.array([-a,-5.4,-4.1,-2.8,-1.8,-DOOR[0],0,DOOR[0],1.8,2.8,4.1,5.4,a]); U,H=np.meshgrid(us,hh,indexing='ij'); D=np.full_like(U,dd); k.grid(F(U,H,D),uv_pish(U,H,D),'pish',skip=door)
    for s in(-1,1): side(k,F,s*a,0,dd,BASE,11.1,'marble',flip=s>0); side(k,F,s*a,0,dd,11.1,hs,'marble',flip=s>0)
    kk=Kit(); niche(k,F,0,a,hs-.02,hs,ha,dd,'pish',uv_pish,floor='marble') if False else None
    A=arch(a,hs,ha)[:9]; U,D,H=[],[],[]; th=np.linspace(0,pi,33)
    U.append(a*np.cos(th)*-1/np.maximum(abs(np.cos(th)),np.sin(th)));D.append(dd*np.sin(th)/np.maximum(abs(np.cos(th)),np.sin(th)));H.append(np.full_like(th,hs-.01))
    for wi,hi in zip(-A[:,0],A[:,1]):
        t=(hi-hs)/(ha-hs); ui,di=bow(F,0,max(wi,0),dd*(max(wi,0)/a)**.85,2+60*(1-t)**3,th,0); U.append(ui);D.append(di);H.append(np.full_like(ui,hi))
    U,D,H=np.array(U).T,np.array(D).T,np.array(H).T; k.grid(F(U,H,D),uv_pish(U,H,D),'pish',smooth=True)
    across(k,F,-a,a,PA,dd,BASE+.004,'floor'); box(k,F,-a,a,dd-.35,dd,10.75,11.05,'marble',bottom=True,back=False)
    for s in(-1,1):
        f=Frame(*(F(s*a,0,dd/2)[:2]),-90*s); q=dd/2-.05   # the recess's side walls, panelled
        for j,(h0,h1) in enumerate(((3.1,5.4),(5.7,8.0),(8.3,10.6),(11.4,13.8))):
            for i in range(4): w=2*q/4; rect(k,f,-q+i*w+.14,-q+(i+1)*w-.14,h0,h1,-.02,'cusp')
        dado(k,f,-q,q,BASE+.02,2.75); x0,x1=sorted((s*1.95,s*6.5)); dado(k,F,x0,x1,BASE+.02,2.75,dd-.02)
    rect(k,F,-1.75,-DOOR[0],BASE,3.0,dd-.03,'hexdark'); rect(k,F,DOOR[0],1.75,BASE,3.0,dd-.03,'hexdark')
    for i in range(5): box(k,F,-2.2+.1*i,2.2-.1*i,-1.9+.3*i,.2,0,BASE*(i+1)/5,'marble',back=False)
    rope(k,F,a+.1,hs,ha,BASE,PA-.06)
    across(k,F,-11.7,11.7,PA,2.9,28.0,'marble',step=6); plane(k,F,-11.7,11.7,21.2,28.0,'marble',d=2.9,flip=True); box(k,F,-11.8,11.8,PA-.12,PA+.4,27.86,28.06,'marble',bottom=True); cornice(k,F,-11.8,11.8,26.55,d=PA,t=.22,p=.3)
    return k.obj('tomb_quarter')
def dado(k,f,u0,u1,h0,h1,d=-.02):
    b=.24; row(k,f,u0,u1,h1-b,h1,d,'border'); row(k,f,u0,u1,h0,h0+b,d,'border'); vrow(k,f,u0,u0+b,h0+b,h1-b,d,'border'); vrow(k,f,u1-b,u1,h0+b,h1-b,d,'border')
    n=max(1,round((u1-u0-2*b)/2.7)); w=(u1-u0-2*b)/n
    for i in range(n): rect(k,f,u0+b+i*w,u0+b+(i+1)*w,h0+b,h1-b,d,'relief')
def rope(k,F,a,hs,ha,fl,d,r=.13,name='rope'):
    A=np.concatenate([[[-a,fl]],[[-a,(fl+hs)/2]],arch(a,hs,ha+.1,12),[[a,(fl+hs)/2]],[[a,fl]]]); T=np.gradient(A,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]; s=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(A,axis=0).T))]); t=TRIM[name]
    P=[];UV=[]
    for q in np.linspace(0,pi,5): P.append(F(A[:,0]+T[:,1]*r*cos(q),A[:,1]-T[:,0]*r*cos(q),d-r*sin(q)+0*s)); UV.append(np.stack([s/t['metres'],t['v0']+(t['v1']-t['v0'])*q/pi+0*s],-1))
    k.grid(np.array(P),np.array(UV),'trim',smooth=True,flip=True)
DOME=[(13.98,39.0),(14.2,39.8),(14.36,40.9),(14.37,41.6),(14.31,42.77),(14.11,44.04),(13.78,45.3),(13.28,46.56),(12.57,47.83),(11.65,49.1),(10.6,50.35),(9.35,51.62),(7.95,52.88),(6.55,53.95),(6.1,54.3)]
def core():
    k=Kit(); X,c=octo(-.3); p=[(X,-(R0-.3)),(R0-.3,-X)]; ring=[]
    for q in range(4):
        for x,y in p: t=q*pi/2; ring.append((x*cos(t)-y*sin(t),x*sin(t)+y*cos(t)))
    ring=np.array(ring+ring[:1]); P=np.array([[[x*f,y*f,21.3] for x,y in ring] for f in(.02,.5,.75,1.)]); k.grid(P,P[...,:2]/6.4,'floor',flip=False)
    n=64
    lathe(k,[(13.15,21.2),(13.15,27),(13.15,32.9)],n,'marble'); ringrow(k,[(13.17,32.9),(13.17,34.1)],n,'lily'); lathe(k,[(13.2,34.1),(13.28,34.4)],n,'marble')
    ringrow(k,[(13.25,34.4),(13.55,34.65),(13.65,34.95),(13.55,35.25),(13.25,35.5)],n,'rope',reps=6); lathe(k,[(13.25,35.5),(13.3,35.8)],n,'marble')
    ringrow(k,[(13.3,35.8),(13.62,37.1),(13.8,38.1)],n,'lattice',reps=48/20); ringrow(k,[(13.82,38.1),(13.98,39.0)],n,'border',reps=3); lathe(k,DOME,n,'marble')
    lathe(k,[(6.1,54.3),(6.35,54.5),(6.4,54.8),(6.1,55.05),(5.0,55.3)],128,'marble',lobes=(32,.05)); lathe(k,[(5.0,55.3),(3.9,55.95),(3.1,56.67),(2.44,57.3),(1.75,57.9),(1.45,58.15),(1.6,58.3),(1.45,58.45),(1.15,58.6)],128,'marble',lobes=(32,.12))
    f=[(1.18,58.6),(1.0,58.86),(.88,59.11),(.70,59.36),(.31,59.7),(.31,59.87),(.55,60.12),(.61,60.37),(.58,60.63),(.44,60.88),(.28,61.1),(.59,61.38),(.76,61.64),(.81,61.89),(.80,62.14),(.71,62.4),(.53,62.65),(.34,62.9),(.18,63.2),(.18,63.45),(.33,63.66),(.23,63.91),(.41,64.16),(.50,64.42),(.49,64.67),(.29,64.92),(.14,65.2),(.10,65.8)]
    lathe(k,f,20,'metal')
    t=np.linspace(-pi*.92,-pi*.08,15); P=[]   # the crescent
    for q in np.linspace(0,2*pi,6): w=.10*np.sin(np.linspace(.12,pi-.12,15))**.7; P.append(np.stack([(.72+w*cos(q))*np.cos(t),w*sin(q),66.75+(.72+w*cos(q))*np.sin(t)],-1))
    k.grid(np.array(P),np.zeros((6,15,2)),'metal',smooth=True,flip=True); lathe(k,[(.06,66.1),(.17,66.5),(.17,66.8),(.04,67.3),(.02,67.97)],8,'metal')
    return k.obj('tomb_dome')
def roof_chhatri():
    k=Kit(); lathe(k,[(4.5,21.3),(4.5,23.6),(4.35,23.8),(4.35,24.5),(.1,24.5)],8,'marble',smooth=False,phase=pi/8)
    z0=24.5; z1=28.9; r=3.75; ap=r*cos(pi/8); hw=r*sin(pi/8)
    for i in range(8):
        m=i*pi/4; F=Frame(ap*cos(m),ap*sin(m),math.degrees(m)+90)
        for dd,fl in((0,False),(.4,True)): wall_arch(k,F,-hw,hw,z0,z1-.3,0,1.02,26.5,27.75,z0,'marble',d=dd,flip=fl,nv=2)
        soffit(k,F,0,1.02,26.5,27.75,z0,0,.4,'marble')
    lathe(k,[(4.0,z1-.35),(5.7,z1-.25),(5.7,z1-.1),(4.2,z1+.65),(4.3,z1+.8),(4.3,30.0)],8,'marble',smooth=False,phase=pi/8)
    k.grid(np.array([[[q*cos(a),q*sin(a),z1-.34] for a in np.linspace(0,2*pi,9)+pi/8] for q in(.01,4.1)]),np.zeros((2,9,2)),'marble')
    lathe(k,[(4.28,30.0),(4.33,30.4),(4.28,30.9),(4.18,31.44),(3.99,32.08),(3.55,32.72),(3.1,33.3),(2.7,33.68),(2.3,34.0)],40,'marble')
    lathe(k,[(2.3,34.0),(2.4,34.2),(1.9,34.4),(1.35,34.7),(.95,35.0),(.55,35.3),(.4,35.5)],48,'marble',lobes=(24,.07)); finial(k,(0,0),35.45,3.1,.36,8)
    return k.obj('chhatri')
def minaret():
    k=Kit(); n=40
    def shaft(a,b,r0,r1): lathe(k,[(r0+(r1-r0)*t,a+(b-a)*t) for t in np.linspace(0,1,6)],n,'mortar')
    def balcony(z0,z1,r0,r):
        ringrow(k,[(r0+.03,z0-.75),(r0+.03,z0-.35)],n,'border',reps=3); ringrow(k,[(r0+.03,z0-.35),(r0+.14,z0-.2),(r0+.03,z0-.05)],n,'rope',reps=2); lathe(k,[(r0,z0-.05),(r0+(r-r0)*.35,z0+.35),(r-.05,z1-.95),(r,z1-.9),(r,z1-.75)],n,'marble')
        for i in range(20):
            t=i*pi/10; F=Frame((r0)*cos(t),(r0)*sin(t),math.degrees(t)+90); L=r-r0-.02
            U=np.array([[-.09,-.09],[.09,.09]]); H=np.array([[z0-.02,z1-.9]]*2); D=np.array([[-.06,-L]]*2); k.grid(F(U,H,D),U[...,None].repeat(2,-1),'marble')
            for s in(-1,1): k.grid(F(np.full((2,2),s*.09),np.array([[z0-.02,z1-.9],[z0+.4,z1-.9]]),np.array([[-.06,-L],[0,-L*.2]])),np.zeros((2,2,2)),'marble',flip=s>0)
        lathe(k,[(r,z1-.75),(r,z1-.02),(r-.14,z1-.02),(r-.14,z1-.72),(r0*.8,z1-.72)],n,'marble',smooth=False); ringrow(k,[(r+.01,z1-.66),(r+.01,z1-.14)],n,'lines',reps=2)
        for i in range(16): t=i*pi/8; lathe(k,[(.08,z1-.05),(.12,z1+.06),(.03,z1+.18)],5,'marble',((r-.07)*cos(t),(r-.07)*sin(t)))
    lathe(k,[(3.0,0),(3.0,.35),(2.9,.45),(2.87,.5)],n,'marble'); shaft(.5,9.6,2.87,2.64); balcony(10.0,11.9,2.63,3.44); shaft(11.2,20.5,2.62,2.40); balcony(21.2,23.0,2.39,3.10); shaft(22.3,32.7,2.31,1.98); balcony(33.2,34.8,1.97,2.70)
    for z,t in((.4,-pi/2),(12.6,.4),(24,2.2),(16.5,pi)):
        r=2.9 if z<1 else (2.62 if z<20 else 2.3); F=Frame(r*cos(t),r*sin(t),math.degrees(t)+90); plane(k,F,-.45 if z<1 else -.2,.45 if z<1 else .2,z+(0 if z<1 else .6),z+(2.0 if z<1 else 1.4),'dark',d=-.04); 
    z0=34.08; r=1.8; ap=r*cos(pi/8); hw=r*sin(pi/8)
    for i in range(8):
        m=i*pi/4; F=Frame(ap*cos(m),ap*sin(m),math.degrees(m)+90)
        for dd,fl in((0,False),(.2,True)): wall_arch(k,F,-hw,hw,z0,37.9,0,.5,36.3,37.1,z0,'marble',d=dd,flip=fl,nv=2)
        soffit(k,F,0,.5,36.3,37.1,z0,0,.2,'marble')
    lathe(k,[(1.9,37.75),(2.86,37.95),(2.86,38.08),(2.0,38.5),(1.95,38.6)],8,'marble',smooth=False,phase=pi/8)
    lathe(k,[(1.93,38.6),(2.0,38.8),(1.93,39.1),(1.85,39.3),(1.72,39.67),(1.53,40.06),(1.2,40.4)],24,'marble'); lathe(k,[(1.2,40.4),(1.22,40.5),(.82,40.75),(.45,41.05),(.25,41.2)],32,'marble',lobes=(16,.08)); finial(k,(0,0),41.15,2.0,.23,6)
    return k.obj('minaret')
def plinth_quarter():
    k=Kit(); L=47.68; F=Frame(0,-L,0); e=L-4.3; b=-(PL-TERR)
    def wall(F,u0,u1,d=0.):
        row(k,F,u0,u1,b,b+.45,d-.12,'baseA'); across(k,F,u0,u1,d-.12,d,b+.45,'marble',step=8)
        plane(k,F,u0,u1,b+.45,b+.9,'marble',d=d,step=8); plane(k,F,u0,u1,-.75,-.3,'marble',d=d,step=8); cornice(k,F,u0,u1,-.3,d=d,t=.3,p=.22); row(k,F,u0,u1,-.95,-.75,d-.01,'lines')
        n=max(1,round((u1-u0)/2.95)); w=(u1-u0)/n; h0,h1=b+.9,-.75
        for i in range(n):
            a0=u0+i*w; a1=a0+w; m=.28
            plane(k,F,a0,a0+m,h0,h1,'marble',d=d,step=9); plane(k,F,a1-m,a1,h0,h1,'marble',d=d,step=9); plane(k,F,a0+m,a1-m,h0,h0+.2,'marble',d=d,step=9); plane(k,F,a0+m,a1-m,h1-.2,h1,'marble',d=d,step=9)
            rr=(a0+m,a1-m,h0+.2,h1-.2); rect(k,F,rr[0],rr[1],rr[2],rr[3],d+.12,'cusp'); side(k,F,rr[0],d,d+.12,rr[2],rr[3],'marble',step=9); side(k,F,rr[1],d,d+.12,rr[2],rr[3],'marble',flip=True,step=9); across(k,F,rr[0],rr[1],d,d+.12,rr[2],'marble',step=9); across(k,F,rr[0],rr[1],d,d+.12,rr[3],'marble',flip=True,step=9)
        # the low railing on top
        plane(k,F,u0,u1,-.01,.42,'marble',d=d,step=8); plane(k,F,u0,u1,0,.42,'marble',d=d+.2,flip=True,step=8); across(k,F,u0,u1,d,d+.2,.42,'marble',step=8); row(k,F,u0,u1,.08,.34,d-.012,'lines')
        for u in lin(u0,u1,2.95): box(k,F,u-.09,u+.09,d-.03,d+.24,0,.52,'marble'); x,y=F(u,0,d+.125)[:2]; lathe(k,[(.09,.52),(.12,.6),(.03,.74)],5,'marble',(x,y))
    wall(F,-e,-10.6); wall(F,10.6,e); wall(F,-10.6,10.6,-1.2)
    for s in(-1,1): side(k,F,s*10.6,-1.2,0,b,.42,'marble',flip=s<0); side(k,F,s*10.61,-1.0,-.1,b,b+2.5,'dark',flip=s<0)
    across(k,F,-10.6,10.6,-1.2,0,0,'floor')
    c=(L,-L); R=4.7/cos(pi/8); lathe(k,[(R+.15,b),(R+.15,b+.45),(R,b+.45),(R,b+.9),(R,-.75),(R,-.3),(R+.22,-.3),(R+.22,0),(R+.05,0),(R+.05,.42),(R-.1,.42),(R-.1,0)],8,'marble',c,smooth=False,phase=pi/8)
    for i in range(8):
        m=i*pi/4; G=Frame(c[0]+4.7*cos(m),c[1]+4.7*sin(m),math.degrees(m)+90)
        rect(k,G,-1.5,1.5,b+1.1,-1.0,-.02,'cusp')
    # the floor: this quarter's slice, and the bastion's top
    P=np.array([[[x*t,-L*t,0] for x in np.linspace(-L,L,17)] for t in(.3,.45,.6,.75,.9,1.)]); k.grid(P,P[...,:2]/6.4,'floor')
    k.grid(np.array([[[c[0]+q*cos(a),c[1]+q*sin(a),.006] for a in np.linspace(0,2*pi,9)+pi/8] for q in(.1,R)]),np.array([[[(c[0]+q*cos(a))/6.4,(c[1]+q*sin(a))/6.4] for a in np.linspace(0,2*pi,9)+pi/8] for q in(.1,R)]),'floor')
    return k.obj('plinth_quarter')

# ---------------------------------------------------------------- inside
def inside():
    global STEP; old=STEP; STEP=.62; k=Kit(); M='in_hall'; A=9.1; hw=A*tan(pi/8); SIZE['in_panels']=6.4; SIZE['in_hall']=6.4
    for i in range(8):
        t=-pi/2+i*pi/4; F=Frame(A*cos(t),A*sin(t),math.degrees(t)-90); card=i%2==0; south=i==0
        # N points away from the middle, so walls face inward
        for lev,(h0,h1,fl,hs,ha) in enumerate(((BASE,9.6,BASE,5.6,7.6),(9.6,18.3,10.4,13.6,15.6))):
            wall_arch(k,F,-hw,hw,h0,h1,0,2.2,hs,ha,fl,M)
            W=2.3; hT=ha+.42; x0,y0,x1,y1=PAN['spandrel']; e=.012*(x1-x0); x0+=e; x1-=e; y1-=e
            def sp(u,h,d): return np.stack([x0+(x1-x0)*(u+W)/(2*W),y0+(y1-y0)*np.clip((h-(hT-2*W*PAN['spandrelAspect']))/(2*W*PAN['spandrelAspect']),0,1)],-1)
            wall_arch(k,F,-W,W,hs,hT,0,2.2,hs,ha,hs,'in_panels',sp,d=-.02)
            for a,b in((-W-.22,-W),(W,W+.22)): vrow(k,F,a,b,fl+.0 if lev else 2.75,hT,-.015,'border','in_trim')
            row(k,F,-W-.22,W+.22,hT,hT+.22,-.015,'border','in_trim')
            if south and lev==0: soffit(k,F,0,2.2,hs,ha,fl,0,1.7,M)
            else:
                dd=1.7; soffit(k,F,0,2.2,hs,ha,fl,0,dd,M); across(k,F,-2.2,2.2,0,dd,fl,M)
                U=arch(2.2,hs,ha); 
                P=np.stack([U,np.stack([U[:,0],np.full(len(U),fl)],1)],1)[:, ::-1]; UU,HH=P[...,0],P[...,1]
                k.grid(F(UU,HH,dd),np.stack([UU/6.4,HH/6.4],-1),M)
                if card:
                    for a in np.arange(-1.8,1.8,.9):
                        for b in np.arange(fl+.35,ha-1.0,.9):
                            m=abs(a+.45); top=b+.9; lim=np.interp(m+.4,-arch(2.2,hs,ha)[:9][::-1,0],arch(2.2,hs,ha)[:9][::-1,1])
                            if top<=lim: rect(k,F,a+.03,a+.87,b+.03,b+.87,dd-.04,'hexlight','in_panels')
                elif lev==0: rect(k,F,-.75,.75,fl,fl+2.3,dd-.04,'hexdark','in_panels')
        for a,b in((-hw,-2.55),(2.55,hw)) : 
            if lev>=0: rect(k,F,a+.12,b-.02 if a<0 else b-.12,BASE+.3,2.6,-.02,'relief','in_panels'); row(k,F,a+.12,b-.12,2.6,2.8,-.02,'border','in_trim')
        row(k,F,-hw,hw,8.5,9.2,-.02,'border','in_trim',scale=2.); plane(k,F,-hw-.1,hw+.1,9.4,9.7,M,d=-.18); across(k,F,-hw-.1,hw+.1,-.18,0,9.7,M); across(k,F,-hw-.1,hw+.1,-.18,0,9.4,M,flip=True)
        row(k,F,-hw,hw,17.4,18.0,-.02,'border','in_trim',scale=2.)
    R=A/cos(pi/8)
    def inlathe(prof,n,mat,uv=None):
        th=np.linspace(0,2*pi,n+1); P=np.array([[[r*cos(a),r*sin(a),z] for r,z in prof] for a in th]); UV=np.array([[[a/(2*pi)*9,j/len(prof)*2.2] for j in range(len(prof))] for a in th]); k.grid(P,UV,mat,smooth=True,flip=True)
    inlathe([(R,18.3),(9.2,18.3),(9.25,18.7)]+[(9.25*cos(t)**.9,18.7+6.5*sin(t)) for t in np.linspace(0.02,pi/2,15)],48,M)
    P=np.array([[[q*R*cos(a),q*R*sin(a),BASE] for a in np.linspace(0,2*pi,49)] for q in np.linspace(.001,1.02,16)]); k.grid(P,P[...,:2]/2.4,'in_infloor',flip=False)
    # the way in: from the pishtaq's doorway to the hall
    y0=-R0+7.0; y1=-(A+1.6); w=2.2; h=7.0
    for s in(-1,1): side(k,Frame(0,y0,0),s*w,0,y1-y0,BASE,h,M,flip=s>0)
    G=Frame(0,y0,0); across(k,G,-w,w,0,y1-y0+1.7,BASE+.002,'in_infloor'); across(k,G,-w,w,0,y1-y0,h,M,flip=True)
    B=Frame(0,y0,180); plane(k,B,-w,w,BASE,h,M,d=0.,skip=lambda p:abs(p[0])<DOOR[0] and p[2]<DOOR[1]) if False else None
    us=np.array([-w,-DOOR[0],DOOR[0],w]); hh=np.array([BASE,DOOR[1],5,h]); U,H=np.meshgrid(us,hh,indexing='ij'); k.grid(B(U,H,0*U),np.stack([U/6.4,H/6.4],-1),M,skip=lambda p:abs(p[0])<.1 and p[2]<DOOR[1])
    E=Frame(0,y1,0); wall_arch(k,E,-w,w,BASE,h,0,2.199,5.6,6.95,BASE,M,flip=False)
    screen(k); tombs(k)
    k.grid(np.array([[[q*cos(a),q*sin(a),z] for a in np.linspace(0,2*pi,9)] for q,z in((.02,25.1),(.02,5.2))]),np.zeros((2,9,2)),'in_dark'); lathe(k,[(.03,4.2),(.18,4.25),(.28,4.5),(.22,4.75),(.10,5.0),(.16,5.05),(.02,5.3)],12,'in_metal'); SIZE['in_metal']=9
    STEP=old; return k.obj('inside')
def ends(u0,u1): m=min(.16,(u1-u0)/4); return np.array([u0,u0+m,(u0+u1)/2,u1-m,u1])
def bar(k,F,u0,u1,d0,d1,h0,h1,mat):
    u=ends(u0,u1); U=np.stack([u,u],1); s=SIZE[mat]
    for d,fl in((d0,False),(d1,True)): H=np.array([[h0,h1]]*5); k.grid(F(U,H,d),np.stack([U/s,H/s],-1),mat,flip=fl)
    for h,fl in((h1,False),(h0,True)): D=np.array([[d0,d1]]*5); k.grid(F(U,h,D),np.stack([U/s,D/s],-1),mat,flip=fl)
def jal(k,F,u0,u1,h0,h1,d,part):
    (x0,x1),(y0,y1)=(((2/900,738/900),(402/1426,1424/1426)) if part=='net' else ((2/900,898/900),(2/1426,400/1426)))
    u=ends(u0,u1); h=np.linspace(h0,h1,4); U,H=np.meshgrid(u,h,indexing='ij'); UV=np.stack([x0+(x1-x0)*(U-u0)/(u1-u0),y0+(y1-y0)*(H-h0)/(h1-h0)],-1)
    for dd,fl in((d,False),(d+.05,True)): k.grid(F(U,H,dd),UV,'jali',flip=fl)
def railing(k,F,u0,u1,h0,h1,d,fl):
    x0,y0,x1,y1=PAN['rail']; u=ends(u0,u1); U=np.stack([u,u],1); H=np.array([[h0,h1]]*5); k.grid(F(U,H,d),np.stack([x0+(x1-x0)*(U-u0)/(u1-u0),np.where(H==h0,y0,y1)],-1),'in_panels',flip=fl)
def screen(k):
    """The marble lattice round the tombs: eight sides, 1.85 m, a taller gateway to the south and north."""
    A=4.55; hw=A*tan(pi/8); z=BASE; SIZE['in_panels']=6.4
    def post(F,u,h,w=.13):
        for d,fl in((-.07,False),(.12,True)):
            x0,y0,x1,y1=PAN['post']; U=np.array([[u-w,u-w],[u+w,u+w]]); H=np.array([[z,h]]*2); k.grid(F(U,H,d),np.stack([np.where(U<u,x0,x1),np.where(H==z,y1-(y1-y0)*min(1,(h-z)/1.95),y1)],-1),'in_panels',flip=fl)
        side(k,F,u-w,-.07,.12,z,h,'in_hall',flip=True); side(k,F,u+w,-.07,.12,z,h,'in_hall'); across(k,F,u-w,u+w,-.07,.12,h,'in_hall'); x,y=F(u,0,.02)[:2]; lathe(k,[(.10,h),(.12,h+.05),(.05,h+.09),(.10,h+.18),(.03,h+.30),(.01,h+.42)],8,'in_hall',(x,y))
    def panel(F,u0,u1):
        bar(k,F,u0,u1,-.09,.14,z,z+.14,'in_hall')
        for a,b in((z+.14,z+.22),(z+1.28,z+1.34),(z+1.50,z+1.55),(z+1.82,z+1.88)): bar(k,F,u0,u1,-.04,.09,a,b,'in_hall')
        jal(k,F,u0,u1,z+.22,z+1.28,0,'net'); jal(k,F,u0,u1,z+1.55,z+1.82,0,'top')
        x0,y0,x1,y1=PAN['rail']
        for d,fl in((-.02,False),(.07,True)): railing(k,F,u0,u1,z+1.34,z+1.50,d,fl)
    for i in range(8):
        t=-pi/2+i*pi/4; F=Frame(A*cos(t),A*sin(t),math.degrees(t)+90); gate=i in(0,4); post(F,-hw,z+1.9)
        if gate:
            for s in(-1,1):
                u0,u1=sorted((s*.62,s*hw)); panel(F,u0,u1); post(F,s*.62,z+2.6)
            for d,fl in((-.05,False),(.1,True)): wall_arch(k,F,-.5,.5,z+1.4,z+2.3,0,.46,z+1.5,z+2.0,z+1.4,'in_hall',d=d,flip=fl,nv=2)
            jal(k,F,-.5,.5,z+2.3,z+2.58,0,'top'); soffit(k,F,0,.46,z+1.5,z+2.0,z+1.4,-.05,.1,'in_hall')
            if i==4: jal(k,F,-.48,.48,z+.1,z+1.5,0,'net')
        else:
            n=3; w=2*hw/n
            for j in range(n): panel(F,-hw+j*w,-hw+(j+1)*w); post(F,-hw+j*w,z+1.88) if j else None
def tombs(k):
    """Mumtaz Mahal's cenotaph in the middle, Shah Jahan's larger one to its west."""
    def slab(cx,cy,w,l,h0,h1,w1,l1,tx,su):
        for q in range(4):
            a,b,a1,b1=(w,l,w1,l1) if q%2==0 else (l,w,l1,w1); t=q*pi/2-pi/2
            F=Frame(cx+b/2*cos(t),cy+b/2*sin(t),math.degrees(t)+90); x0,y0,x1,y1=PAN[tx]; n=max(1,round(a/su)); ua=np.linspace(-.5,.5,n+1)
            for i in range(n):
                U=np.array([[ua[i]*a,ua[i]*a1],[ua[i+1]*a,ua[i+1]*a1]]); H=np.array([[h0,h1]]*2); D=np.array([[0,(b-b1)/2]]*2); k.grid(F(U,H,D),np.array([[[x0,y0],[x0,y1]],[[x1,y0],[x1,y1]]]),'in_panels')
        k.grid(np.array([[[cx-w1/2,cy-l1/2,h1],[cx-w1/2,cy+l1/2,h1]],[[cx+w1/2,cy-l1/2,h1],[cx+w1/2,cy+l1/2,h1]]]),np.array([[[0,0],[0,.3]],[[.2,0],[.2,.3]]]),'in_hall')
    for cx,s in((0,1.),(-2.25,1.18)):
        z=BASE; w,l=1.75*s,3.2*s
        slab(cx,0,w,l,z,z+.58*s,w*.97,l*.97,'cenoBase',2.1); z+=.58*s
        slab(cx,0,w*.62,l*.72,z,z+.10*s,w*.62,l*.72,'cenoSlab',1.3); z+=.10*s
        slab(cx,0,w*.54,l*.66,z,z+.17*s,w*.36,l*.56,'cenoMould',.8); z+=.17*s
        slab(cx,0,w*.33,l*.54,z,z+.34*s,w*.36,l*.56,'cenoEnd',.5)

# ---------------------------------------------------------------- mosque, jawab and gate
def uv_side(uvf,u0,w):
    """Plain red walls wear the photograph's own panelled wing, back and forth."""
    def f(u,h,d):
        q=np.abs(((u/w)%2)-1); return uvf(u0+w*q,h,0*h)
    return f
def tower(k,x,y,r,top,uvf,uc,mat,stone='sand',ch=None):
    n=8
    for i in range(n):
        a0,a1=[(i+j)*2*pi/n+pi/8 for j in(0,1)]; hs=lin(0,top,2.6); P=np.array([[[x+r*cos(a),y+r*sin(a),h] for h in hs] for a in(a0,a1)]); U=np.array([[uc-.62]*len(hs),[uc+.62]*len(hs)]); H=np.array([hs,hs]); k.grid(P,uvf(U,H,0*U),mat)
    lathe(k,[(r,top-1.2),(r*1.25,top-.7),(r*1.42,top-.55),(r*1.42,top-.2),(.05,top-.2)],8,stone,(x,y),smooth=False,phase=pi/8)
    return chhatri(k,(x,y),top-.2,r*ch[0],ch[1],r*ch[2],stone,eave=1.55)
def mosque():
    k=Kit(); W=28.3; D=23.38; F=Frame(0,-D/2,0); mt='mosque'; top=19.7; uv=uv_mosque; uv0=lambda u,h,d:uv_mosque(u,h,0*d)
    wall_arch(k,F,-11.2,11.2,0,22.6,0,5.35,10.2,14.9,0,mt,uv0,d=-.5); niche(k,F,0,5.35,0,10.2,14.9,5.0,mt,uv,floor='pave'); soffit(k,F,0,5.35,10.2,14.9,0,-.5,0,'sand')
    plane(k,F,-2.55,2.55,0,5.6,'dark',d=4.93)
    for s in(-1,1):
        u0,u1=sorted((s*11.2,s*W)); wall_arch(k,F,u0,u1,0,top,s*15.5,2.6,5.0,7.4,0,mt,uv0); soffit(k,F,s*15.5,2.6,5.0,7.4,0,0,2.4,'sand')
        plane(k,F,s*15.5-2.7,s*15.5+2.7,0,7.5,'dark',d=2.4); across(k,F,s*15.5-2.6,s*15.5+2.6,0,2.4,.004,'pave')
        side(k,F,s*11.2,-.5,3,0,22.6,'sand',flip=s<0); side(k,F,s*W,0,D,0,top,mt,flip=s<0,uv=lambda u,h,d:uv_side(uv_mosque,20.8,4.2)(d,h,0*d))
        guldasta(k,s*11.2,-D/2-.6,0,26.2,27.0,28.2,.36,'zigred','sand'); guldasta(k,s*20.3,-D/2-.1,0,22.6,23.4,24.8,.34,'zigred','sand')
        for yy in(-D/2+.6,D/2-.6): tower(k,s*(W-1.0),yy,1.62,20.6,uv_mosque,s*26.6,mt,ch=(.78,2.9,.92))
        chhatri(k,(s*20.4,-D/2+6),18.9,1.6,2.2,1.5,'sand')
    plane(k,F,-W,W,0,top,mt,uv_side(uv_mosque,20.8,4.2),d=D,flip=True); plane(k,F,-11.2,11.2,18,22.6,'sand',d=3,flip=True); across(k,F,-11.2,11.2,-.5,3,22.6,'sand'); across(k,F,-W,W,0,D,18.9,'sand')
    plane(k,F,-W,W,18.9,top,'sand',d=.4,flip=True); across(k,F,-W,W,0,.4,top,'sand')
    cy=.4
    for x,r,zb,h in((0,7.8,22.2,1.),(-15.3,5.6,20.0,.72),(15.3,5.6,20.0,.72)):
        lathe(k,[(r*.97,18.9),(r*.97,zb)],40,'sand',(x,cy)); ringrow(k,[(r*.985,zb),(r*.985,zb+.9*h)],40,'lily',(x,cy)); b=zb+.9*h
        q=[(.985,0),(1.0,2.6),(.985,4.2),(.93,5.9),(.83,7.5),(.70,8.9),(.545,10.1)] if x==0 else [(.985,0),(1.0,1.6),(.985,2.8),(.93,4.2),(.83,5.4),(.70,6.5),(.54,7.4)]
        e=q[-1]; lathe(k,[(r*u,b+z) for u,z in q],40,'marble',(x,cy)); t=b+e[1]
        lathe(k,[(r*.545,t),(r*.565,t+.2*h),(r*.42,t+.6*h),(r*.29,t+1.3*h),(r*.17,t+2.1*h),(r*.1,t+2.8*h)],40,'marble',(x,cy),lobes=(24,.07)); finial(k,(x,cy),t+2.7*h,3.4*h,.36*h,8)
    box(k,F,-W-1.5,W+1.5,-7,D+.5,-.6,.0,'sand') if False else None
    return k.obj('mosque')
def gate():
    k=Kit(); W=20.6; D=34.; mt='gate'; top=17.0; uv0=lambda u,h,d:uv_gate(u,h,0*d)
    for F in(Frame(0,-D/2,0),Frame(0,D/2,180)):
        wall_arch(k,F,-9.5,9.5,0,21.2,0,6.1,11.4,15.7,0,mt,uv0,d=-.4); niche(k,F,0,6.1,0,11.4,15.7,6.6,mt,uv_gate,n0=2.5,floor='pave'); soffit(k,F,0,6.1,11.4,15.7,0,-.4,0,'sand')
        A=arch(1.35,3.4,4.6); P=np.stack([np.stack([A[:,0],0*A[:,0]],1),A],1); k.grid(F(P[...,0],P[...,1],6.45),np.zeros(P.shape),'dark')
        for s in(-1,1):
            u0,u1=sorted((s*9.5,s*18.4)); uc=s*12.7
            wall_arch(k,F,u0,u1,0,7.6,uc,1.95,4.7,6.3,.3,mt,uv0); niche(k,F,uc,1.95,.3,4.7,6.3,2.0,mt,uv_gate,n0=6,floor='sand')
            wall_arch(k,F,u0,u1,7.6,top,uc,1.95,11.8,13.4,8.4,mt,uv0); niche(k,F,uc,1.95,8.4,11.8,13.4,2.0,mt,uv_gate,n0=6,floor='sand')
            side(k,F,s*9.5,-.4,3,0,21.2,'sand',flip=s<0); x,y=F(s*9.5,0,-.5)[:2]; guldasta(k,x,y,0,26.3,27.0,28.3,.36,'zigred','sand')
            x,y=F(s*18.1,0,2.5)[:2]; tower(k,x,y,2.75,17.7,uv_gate,s*18.6,mt,ch=(.80,3.4,.82))
        across(k,F,-9.5,9.5,-.4,3,21.2,'sand'); plane(k,F,-9.5,9.5,16.5,21.2,'sand',d=3,flip=True)
        # the row of eleven small domes
        for i in range(12): u=-8.6+i*17.2/11; x,y=F(u,0,.35)[:2]; lathe(k,[(.15,21.2),(.10,21.4),(.10,22.8),(.22,23.2)],6,'sand',(x,y))
        box(k,F,-9.0,9.0,-.1,1.7,23.1,23.5,'sand',bottom=True); box(k,F,-9.3,9.3,-.75,2.2,23.5,23.68,'sand',bottom=True); plane(k,F,-8.6,8.6,21.2,23.1,'dark',d=1.6)
        for i in range(11):
            u=-8.0+i*1.6; x,y=F(u,0,.7)[:2]; lathe(k,[(.62,23.68),(.70,24.0),(.62,24.45),(.42,24.8),(.12,25.05)],12,'marble',(x,y)); finial(k,(x,y),25.0,.95,.1,5)
    for s in(-1,1): side(k,Frame(0,-D/2,0),s*W,2.5,D-2.5,0,top,mt,flip=s<0,uv=lambda u,h,d:uv_side(uv_gate,15.9,2.2)(d,h,0*d))
    across(k,Frame(0,-D/2,0),-W,W,0,D,top-.6,'sand')
    return k.obj('gate')
def pavilion():
    """A river tower: three octagonal storeys and a domed kiosk."""
    k=Kit(); uv=uv_side(uv_mosque,20.8,4.2); n=8
    for r,z0,z1 in((7.3,-2,7.5),(5.2,7.5,11.2)):
        for i in range(n):
            m=i*pi/4; ap=r*cos(pi/8); hw=r*sin(pi/8); F=Frame(ap*cos(m),ap*sin(m),math.degrees(m)+90); a=hw*.62
            wall_arch(k,F,-hw,hw,z0,z1,0,a,z0+(z1-z0)*.5,z0+(z1-z0)*.78,z0+.1 if z0>0 else 1.3,'mosque' if False else 'sand'); plane(k,F,-a-.1,a+.1,z0,z1,'dark',d=.7); soffit(k,F,0,a,z0+(z1-z0)*.5,z0+(z1-z0)*.78,z0,0,.7,'sand')
        lathe(k,[(r,z1-.3),(r*1.2,z1-.1),(r*1.2,z1+.1),(r*1.02,z1+.45),(.1,z1+.45)],8,'sand',smooth=False,phase=pi/8); ringrow(k,[(r*1.03,z1+.4),(r*1.03,z1+1.1)],8,'redfrieze')
    chhatri(k,(0,0),11.65,3.0,3.0,2.9,'sand',eave=1.5); return k.obj('pavilion')
def side_pavilion():
    """The pavilion that closes each end of the cross channel. Faces south in its own frame."""
    k=Kit(); F=Frame(0,-6.5,0); W=11.
    for h0,h1 in((0,7.2),(7.6,11.4)):
        U=lin(-W,W,22/5)
        for i in range(5):
            c=(U[i]+U[i+1])/2; wall_arch(k,F,U[i],U[i+1],h0,h1,c,1.5,h0+(h1-h0)*.5,h0+(h1-h0)*.76,h0+.2,'sand'); soffit(k,F,c,1.5,h0+(h1-h0)*.5,h0+(h1-h0)*.76,h0+.2,0,1.2,'sand'); plane(k,F,c-1.6,c+1.6,h0,h1,'dark',d=1.2)
        row(k,F,-W,W,h1-.9,h1-.2,-.02,'redfrieze'); box(k,F,-W-.8,W+.8,-.9,13.,h1,h1+.25,'sand',bottom=True)
    for s in(-1,1): side(k,F,s*W,0,13,0,11.4,'sand',flip=s<0)
    plane(k,F,-W,W,0,11.4,'sand',d=13,flip=True); chhatri(k,(0,0),11.65,3.4,3.2,3.2,'sand',eave=1.5); return k.obj('side_pavilion')

# ---------------------------------------------------------------- the ground
def ground():
    k=Kit(); CY=-205.; G=148.15
    X=[0,2.6,3.2,6.2,10.2,15.5,77.5,82.,143.5,G]; Xs=sorted(set([-x for x in X]+X))
    Y=[0,2.6,3.2,6.2,10.2,15.5,17.7,77.,82.,141.,G]; Ys=sorted(set([CY-y for y in Y]+[CY+y for y in Y]))
    Xs=sorted(set(Xs+[-17.7,17.7,-135.,135.,-12.,12.]))
    def kind(x,y):
        ax,ay=abs(x),abs(y-CY)
        if max(ax,ay)<12: return None
        if max(ax,ay)<17.7: return 'pave'
        if ay>143 : return 'pave' if ax<15.5 else 'grass' if ay<148 and ax<143 else 'pave'
        for a,b,e in((ax,ay,141.),(ay,ax,135.)):
            if a<15.5:
                if b>e: return 'pave'
                return None if a<2.6 else 'floor' if a<3.2 else 'pave' if a<6.2 else 'grass' if a<10.2 else 'pave'
        if 77.5<ax<82 or ax>143.5 or 77<ay<82: return 'pave'
        return 'grass'
    for x0,x1 in zip(Xs[:-1],Xs[1:]):
        for y0,y1 in zip(Ys[:-1],Ys[1:]):
            m=kind((x0+x1)/2,(y0+y1)/2)
            if m: P=np.array([[[x0,y0,0],[x0,y1,0]],[[x1,y0,0],[x1,y1,0]]]); k.grid(P,P[...,:2]/SIZE[m],m)
    # kerbs of the channels, and their sides below the water's edge
    S=Frame(0,CY,0)
    for (a0,a1) in((17.7,141.),(-141.,-17.7)):
        for s in(-1,1):
            P=np.array([[[s*2.6,CY+a0,-.5],[s*2.6,CY+a0,0]],[[s*2.6,CY+a1,-.5],[s*2.6,CY+a1,0]]]); k.grid(P,P[...,1:]/5,'sand',flip=s>0)
            b0,b1=(17.7,135.) if a0>0 else (-135.,-17.7); P=np.array([[[b0,CY+s*2.6,-.5],[b0,CY+s*2.6,0]],[[b1,CY+s*2.6,-.5],[b1,CY+s*2.6,0]]]); k.grid(P,P[...,[0,2]]/5,'sand',flip=s<0)
    # the raised tank in the middle
    F=Frame(0,CY-11.8,0); w=11.8; h=1.1
    for q in range(4):
        t=q*pi/2-pi/2; f=Frame(w*cos(t),CY+w*sin(t),math.degrees(t)+90); plane(k,f,-w,w,0,h,'marble',step=4); cornice(k,f,-w,w,h-.22,t=.22,p=.15); ring=np.array([[[-w,0],[w,0]],[[-6.2,w-6.2],[6.2,w-6.2]]]); k.grid(f(ring[...,0],h,ring[...,1]),ring/6.4,'floor',flip=True); plane(k,f,-6.2,6.2,h-.5,h,'marble',d=w-6.2,flip=True,step=4)
        for s in(-1,1): box(k,f,s*4-1.6,s*4+1.6,-1.2,0,0,.55,'marble')
    # water's floor is left open: the app puts the reflection there
    # the terrace by the river: 300 x 111.9, red sandstone
    y0,y1=-57.,54.89; T=Frame(0,y0,0); plane(k,T,-150,150,0,TERR,'sand',step=20); B=Frame(0,y1,180); plane(k,B,-150,150,-8,TERR,'sand',step=20)
    xs=[-150,-84,-72,-47.0,47.0,72,84,150]; ys=[y0,-47.0,-6,6,47.0,y1]
    for a,b in zip(xs[:-1],xs[1:]):
        for c,d in zip(ys[:-1],ys[1:]):
            m=(a+b)/2,(c+d)/2
            if abs(m[0])<47 and abs(m[1])<47: continue
            if 72<abs(m[0])<84 and abs(m[1])<6: continue
            P=np.array([[[a,c,TERR],[a,d,TERR]],[[b,c,TERR],[b,d,TERR]]]); k.grid(P,P[...,:2]/4.8,'pave')
    for s in(-1,1):
        E=Frame(s*150,0,90*s); plane(k,E,-60,60,-8,TERR,'sand',step=20) if False else None
        for q in range(4): t=q*pi/2-pi/2; f=Frame(s*78+6*cos(t),6*sin(t),math.degrees(t)+90); plane(k,f,-6,6,TERR-.6,TERR,'sand',flip=True,d=0.); box(k,f,-6.4,6.4,-.4,0,TERR,TERR+.35,'sand')
        for i in range(6): box(k,Frame(s*28,y0-.35*(6-i),0),-4,4,0,.36,0,TERR*(i+1)/7,'sand')
        box(k,Frame(s*28,0,0),-.1,.1,0,.1,0,.1,'sand') if False else None
    # low parapet to the river
    for a,b in((-148,148),): box(k,B,a,b,.0,.4,TERR,TERR+1.0,'sand'); row(k,B,a,b,TERR+.2,TERR+.9,-.02,'redfrieze'); row(k,Frame(0,y1-.41,0),a,b,TERR+.2,TERR+.9,-.01,'redfrieze')
    return k.obj('ground')
def walls():
    k=Kit(); G=149.; y0,y1=-355.,54.
    for s in(-1,1):
        F=Frame(s*G,(y0+y1)/2,-90 if s<0 else 90); L=(y1-y0)/2   # faces inward
        F=Frame(s*G,(y0+y1)/2,90 if s>0 else -90); box(k,F,-L,L,0,1.2,0,6.2,'sand'); row(k,F,-L,L,5.2,6.0,-.02,'redfrieze')
        for u in np.arange(-L+1,L,1.6): box(k,F,u-.5,u+.5,0,.4,6.2,6.9,'sand',back=False)
    # the south range: arcades either side of the gate
    for s in(-1,1):
        u0,u1=sorted((s*20.6,s*148.)); F=Frame(0,-353.5,180); n=18; U=np.linspace(u0,u1,n+1)
        for i in range(n):
            c=(U[i]+U[i+1])/2; wall_arch(k,F,U[i],U[i+1],0,6.2,c,2.5,2.9,4.6,0,'sand',nv=2); soffit(k,F,c,2.5,2.9,4.6,0,0,.6,'sand')
        plane(k,F,u0,u1,0,6.2,'dark',d=3.2,step=20); across(k,F,u0,u1,0,3.2,0,'pave',step=20); box(k,F,u0,u1,-1.1,3.5,5.6,5.8,'sand',bottom=True); box(k,F,u0,u1,0,3.5,5.8,7.0,'sand'); row(k,F,u0,u1,6.0,6.8,-.02,'redfrieze')
    return k.obj('walls')

# ---------------------------------------------------------------- put together
def put(ob,loc=(0,0,0),deg=0,name=None,copy=False):
    if copy: ob2=bpy.data.objects.new(name or ob.name,ob.data); bpy.context.scene.collection.objects.link(ob2); ob=ob2
    ob.location=loc; ob.rotation_euler=(0,0,radians(deg)); return ob
def bake(objs,kind):
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=SAMP; sc.cycles.use_denoising=False
    try:
        pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type='METAL'; pr.get_devices()
        for dv in pr.devices: dv.use=True
        sc.cycles.device='GPU'
    except Exception as e: print('gpu',e)
    todo=[]
    for ob in objs: todo.append(ob); todo+=[OVER[ob.name]] if ob.name in OVER else []
    for ob in todo:
        me=ob.data; at=me.color_attributes.get('Col') or me.color_attributes.new('Col','FLOAT_COLOR','POINT'); me.color_attributes.active_color=at; me.color_attributes.render_color_index=0
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active=ob
        if kind=='AO': bpy.ops.object.bake(type='AO',target='VERTEX_COLORS')
        else: bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},target='VERTEX_COLORS')
        c=np.zeros(len(at.data)*4,np.float32); at.data.foreach_get('color',c); c=c.reshape(-1,4)
        E=np.array([e.vertices[:] for e in me.edges]); low=.04 if kind=='AO' else .02*np.percentile(c[:,:3],90)
        for _ in range(6):
            ok=c[:,:3].mean(1)>low; S=np.zeros((len(c),3)); N=np.zeros(len(c))
            for i,j in((0,1),(1,0)): m=ok[E[:,j]]; np.add.at(S,E[m,i],c[E[m,j],:3]); np.add.at(N,E[m,i],1)
            m=~ok&(N>0)
            if not m.any(): break
            c[m,:3]=S[m]/N[m][:,None]
        if kind!='AO' and not ob.name.endswith('_over'): ob['m']=float(np.percentile(c[:,:3].mean(1),92))
        print('baked',ob.name,kind,c[:,:3].mean(),(c[:,:3].mean(1)<low).mean())
        if kind=='AO': c[:,:3]=np.clip(.30+.70*c[:,:3]**.8,0,1)*[1,.995,.985]
        else:
            g=c[:,:3]; m=(ob if 'm' in ob else ob.parent)['m']; g=g/m; g=np.minimum(g,3.); g=g/(1+.35*g)*1.35; l=g.mean(1,keepdims=True); c[:,:3]=np.clip(.10+.9*(l+(g-l)*.5)**.75,0,1)*[1,.985,.955]
        c[:,3]=1; at.data.foreach_set('color',c.ravel())
SAMP=64
def main():
    sc=bpy.context.scene; w=bpy.data.worlds.new('w'); sc.world=w; w.light_settings.distance=14
    objs={}
    q=tomb_quarter(); put(q,(0,0,PL)); [put(q,(0,0,PL),90*i,'tomb_quarter_%d'%i,True) for i in(1,2,3)]
    d=core(); put(d,(0,0,PL)); ch=roof_chhatri(); mi=minaret(); pq=plinth_quarter()
    for i,(sx,sy) in enumerate(((1,-1),(1,1),(-1,1),(-1,-1))): put(ch,(sx*16.3,sy*16.3,PL),0,'chhatri_%d'%i,i>0); put(mi,(sx*47.68,sy*47.68,PL),90*i,'minaret_%d'%i,i>0); put(pq,(0,0,PL),90*i,'plinth_%d'%i,i>0)
    ms=mosque(); put(ms,(-139.,0,TERR),90); put(ms,(139.,0,TERR),-90,'jawab',True)
    ga=gate(); put(ga,(0,-370.3,0)); pv=pavilion()
    for i,(x,y) in enumerate(((-147,-53),(147,-53),(147,50),(-147,50),(-147,-357),(147,-357))): put(pv,(x,y,TERR if y>-60 else 0),22.5 if False else 0,'pavilion_%d'%i,i>0)
    sp=side_pavilion(); put(sp,(-147,-205,0),90); put(sp,(147,-205,0),-90,'side_pavilion_1',True)
    gr=ground(); wl=walls(); ext=[q,d,ch,mi,pq,ms,ga,pv,sp,gr,wl]
    ins=inside(); put(ins,(0,0,PL))
    for o in [*ext,ins]: pass
    for o in []: print('TRI',o.name,sum(len(p.vertices)-2 for p in o.data.polygons),'verts',len(o.data.vertices),[m.name for m in o.data.materials])
    bpy.context.view_layer.update()
    if BAKE:
        ins.hide_render=True; bake(ext,'AO'); ins.hide_render=False
        for o in sc.objects: o.hide_render=o is not ins and o.parent is not ins
        # daylight through the grilles, and a little from the door
        def area(x,y,z,tx,ty,sx,sy,e,col):
            L=bpy.data.lights.new('a','AREA'); L.energy=e; L.shape='RECTANGLE'; L.size=sx; L.size_y=sy; L.color=col; ob=bpy.data.objects.new('a',L); sc.collection.objects.link(ob); ob.location=(x,y,z)
            from mathutils import Vector; ob.rotation_euler=Vector((tx-x,ty-y,-.15*abs(z))).to_track_quat('-Z','Y').to_euler() if False else Vector((tx-x,ty-y,-2.)).to_track_quat('-Z','Y').to_euler()
        for i in range(4):
            t=-pi/2+i*pi/2; c,s=cos(t),sin(t)
            for z,e in((4.2,700 if i else 250),(12.6,900)): area(10.4*c,10.4*s,PL+z,0,0,3.2,4.2,e,(1,.95,.86))
        area(0,-21.2,PL+2.,0,-10,1.6,2.4,300,(1,.95,.86)); area(0,0,PL+7,0,0.01,3,3,140,(1,.86,.66))
        bake([ins],'DIFFUSE')
        for o in list(sc.objects):
            o.hide_render=False
            if o.type=='LIGHT': bpy.data.objects.remove(o)
    for n,o in OVER.items():
        ob=bpy.data.objects[n]; bpy.ops.object.select_all(action='DESELECT'); o.parent=None; o.matrix_world=ob.matrix_world.copy(); o.select_set(True); ob.select_set(True); bpy.context.view_layer.objects.active=ob; bpy.ops.object.join()
    # Babylon reads x west and z south out of glTF's axes, so the whole scene is turned half round
    from mathutils import Matrix
    for o in sc.objects: o.matrix_world=Matrix.Rotation(pi,4,'Z')@o.matrix_world
    for m in MATS.values():   # textures come from the app, by material name
        for n in list(m.node_tree.nodes):
            if n.type=='TEX_IMAGE': m.node_tree.nodes.remove(n)
    if '--blend' in ARG: bpy.ops.wm.save_as_mainfile(filepath=HERE+'/out/taj.blend')
    bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',export_apply=False,export_materials='EXPORT',export_vertex_color='ACTIVE',export_draco_mesh_compression_enable=True,export_draco_mesh_compression_level=7,export_draco_position_quantization=16,export_draco_normal_quantization=10,export_draco_texcoord_quantization=14,export_draco_color_quantization=10)
    print('wrote',OUT,os.path.getsize(OUT))
main()
