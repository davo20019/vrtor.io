# The two skeletons as GLBs: the scan's surface, split into the pieces that can be lifted, each corner marked with the
# name of the part it belongs to, and a plain unseen shape round each part for pointing at.
import numpy as np, json, sys, colorsys
from scipy.spatial import ConvexHull, cKDTree
from glb import *
def seg(P,a,b,r):
    a,b=np.array(a,float),np.array(b,float); t=np.clip(((P-a)@(b-a))/((b-a)@(b-a)),0,1); return np.linalg.norm(P-a-t[:,None]*(b-a),axis=1)-r
def hull(P,n=90):
    P=P[np.random.default_rng(1).choice(len(P),min(len(P),4000),replace=False)]; h=ConvexHull(P); Q=P[h.vertices]
    if len(Q)>n:  # spread out
        o=[0]; d=np.linalg.norm(Q-Q[0],axis=1)
        while len(o)<n: i=int(d.argmax()); o.append(i); d=np.minimum(d,np.linalg.norm(Q-Q[i],axis=1))
        Q=Q[o]
    h=ConvexHull(Q); F=h.simplices.copy(); c=Q.mean(0); s=((np.cross(Q[F[:,1]]-Q[F[:,0]],Q[F[:,2]]-Q[F[:,0]])*(Q[F[:,0]]-c)).sum(1)<0); F[s]=F[s][:,::-1]; return Q,F
def build(out,V,N,U,F,part,names,pieces,flipv=False):
    g=Glb(); U=U.copy()
    tp=part
    for pn,ids in pieces.items():
        sel=np.isin(tp,ids); f=F[sel]; p=tp[sel]; key=f*64+p[:,None]; u,inv=np.unique(key,return_inverse=True); inv=inv.reshape(-1,3); vi=u//64; pi=u%64
        C=np.zeros((len(vi),4)); C[:,0]=pi*4/255; C[:,3]=1
        g.node(pn,mesh=g.mesh(pn,V[vi],inv,'bone',N[vi],U[vi],C=C)); print(pn,len(vi),len(f))
    for i,(k,nm) in enumerate(names):
        s=tp==i
        if s.sum()<20: print('EMPTY',nm); continue
        Q,H=hull(V[F[s]].reshape(-1,3)); g.node('pick_%d'%i,mesh=g.mesh('pick_%d'%i,Q,H,'pick'))
    g.save(out); json.dump([dict(id=i,key=k,name=n) for i,(k,n) in enumerate(names)],open(out.replace('.glb','_parts.json'),'w'))
def show(pre,V,F,part,views):
    from wrender import render,VIEWS
    col=np.array([[255*c for c in colorsys.hsv_to_rgb((i*.381)%1,.65,1)] for i in range(40)])
    for v,c,s in views: render(V,F,*VIEWS[v],c,s,size=900,color=col[part],out=f'{pre}-{v}.png',grid=.5)
if 'tri' in sys.argv:
    d=np.load('tri_posed.npz'); V,N,F,U,l=d['V'],d['N'],d['F'],d['U'],d['l']; c=V[F].mean(1); x,y,z=c.T; L=np.sort(l[F],1)[:,1]
    names=[('neck','Neck bones'),('back','Backbone'),('rib','Ribs'),('hip','Hip bones'),('tail','Tail'),('scap','Shoulder blade'),('hum','Upper arm (humerus)'),('fore','Forearm'),('hand','Front foot'),('fem','Thigh (femur)'),('shin','Shin'),('foot','Back foot'),('face','Skull'),('horn','Brow horn'),('nose','Nose horn'),('beak','Beak'),('frill','Frill'),('jaw','Lower jaw')]
    ix={k:i for i,(k,_) in enumerate(names)}; p=np.full(len(F),ix['back']); ax=L==0
    p[ax&(abs(x)>.15)&(z<2.1)&(z>.4)]=ix['rib']; p[ax&(y<1.35)&(z>.3)]=ix['rib']; p[ax&(z>2.05)]=ix['neck']; p[ax&(z<.42)&((abs(x)>.14)|(z<.1))]=ix['hip']; p[ax&(abs(x)>.2)&(y>1.95)&(z>.3)&(z<.95)&(y<2.5)]=ix['hip']; p[ax&(z<-.62)&(abs(x)<.25)]=ix['tail']; p[ax&(z<-.95)]=ix['tail']
    for a,k in((1,'scap'),(2,'scap'),(3,'hum'),(4,'hum'),(5,'fore'),(6,'fore'),(7,'hand'),(8,'hand'),(9,'fem'),(10,'fem'),(11,'shin'),(12,'shin'),(13,'foot'),(14,'foot'),(15,'face'),(16,'jaw')): p[L==a]=ix[k]
    sk=L==15; p[sk&(z<2.95)&(y>1.45)]=ix['frill']; p[sk&(z<3.1)&(y>2.0)]=ix['frill']; p[sk&(z>3.72)&(y<1.36)]=ix['beak']; p[sk&(z>3.4)&(y>1.86)]=ix['horn']; p[sk&(z>3.6)&(y>1.58)&(y<1.9)&(abs(x)<.14)]=ix['nose']
    sk=[ix[k] for k in('face','horn','nose','beak','frill')]; rest=[i for i in range(len(names)) if i not in sk+[ix['jaw']]]
    build('tri_bones.glb',V,N,U,F,p,names,dict(bones=rest,skull=sk,jaw=[ix['jaw']]))
    show('s',V,F,p,[('L',[0,1.4,.8],7),('F',[0,1.4,0],3.2),('T',[0,1.4,.8],7)])
else:
    from mam import V,d
    F,N,U,lab=d['T'],d['N'],d['U'],d['lab']; c=V[F].mean(1); x,y,z=c.T; CL=d['tl']
    names=[('neck','Neck bones'),('back','Backbone'),('rib','Ribs'),('hip','Hip bones'),('tail','Tail'),('scap','Shoulder blade'),('hum','Upper arm (humerus)'),('fore','Forearm'),('hand','Front foot'),('fem','Thigh (femur)'),('shin','Shin'),('foot','Back foot'),('face','Skull'),('jaw','Lower jaw'),('tuskL','Left tusk'),('tuskR','Right tusk')]
    ix={k:i for i,(k,_) in enumerate(names)}; p=np.full(len(F),ix['rib'])
    p[(y>2.62-.0*z)&(abs(x)<.22)&(z<.4)]=ix['back']; p[(y>2.2)&(abs(x)<.16)&(z<.4)]=ix['back']
    p[(CL==1)|((z>.12)&(z<.62)&(abs(x)<.25)&(y>2.3))]=ix['neck']; p[(z<-1.55)&(y>1.7)]=ix['hip']; p[(CL==2)|((z<-2.0)&(abs(x)<.13)&(y<2.6))]=ix['tail']
    J=[('FL',(.46,2.2,.1),(.42,1.27,.21),(.26,.5,.43),(.23,.05,.51)),('FR',(-.45,2.2,.05),(-.35,1.3,-.05),(-.25,.5,-.17),(-.26,.05,-.16)),('HL',(.42,2.1,-1.87),(.42,1.08,-1.78),(.41,.35,-1.77),(.40,.05,-1.6)),('HR',(-.37,2.1,-1.8),(-.31,1.08,-2.03),(-.32,.35,-2.4),(-.35,.05,-2.2))]
    for n,a,b,q,f in J:
        k=1 if n[1]=='L' else -1; nm=('hum','fore','hand') if n[0]=='F' else ('fem','shin','foot'); near=(x*k>0)&((z>-.7) if n[0]=='F' else (z<-1.3))
        if n[0]=='F': p[near&(seg(c,a,(k*.28,2.95,-.25),.25)<0)&(abs(x)>.22)]=ix['scap']
        p[near&(seg(c,a,b,.20)<0)&(y<a[1]+(.02 if n[0]=='F' else -.05))&(y>1.2)]=ix[nm[0]]; p[near&(y<b[1]+.02)&(y>.40)]=ix[nm[1]]; p[near&(y<=.44)]=ix[nm[2]]
    p[(z>.62)&(y>2.1)]=ix['face']; p[(z>.45)&(y>2.75)&(abs(x)>.2)]=ix['face']; p[(z>.66)&(y<2.46)&(z<1.17)]=ix['jaw']
    tusk=((y<2.36)&(z>1.0)&(abs(x)>.12))|(z>1.36); p[tusk&(x>0.05)]=ix['tuskL']; p[tusk&(x<=0.05)]=ix['tuskR']
    rest=[i for i in range(len(names)) if not names[i][0].startswith('tusk')]
    build('mam_bones.glb',V,N,U,F,p,names,dict(bones=rest,tuskL=[ix['tuskL']],tuskR=[ix['tuskR']]))
    show('s',V,F,p,[('L',[0,1.75,0],5.4),('F',[0,1.75,0],3.8),('T',[0,1.75,0],5.4)])
