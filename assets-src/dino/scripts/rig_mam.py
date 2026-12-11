import numpy as np, json
from glb import *
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates
m=np.load('mam_lowmesh.npz'); V,N,U,F=m['V'],m['N'],m['U'],m['F']; fl=np.load('mam_flesh.npz'); _,ii=cKDTree(fl['V']).query(V); head=fl['head'][ii]; tt=fl['trunkt'][ii]; Tc=fl['trunk']
LG=json.load(open('mam_legs.json'))
B=[('root',None,(0,0,0)),('hips',0,(0,2.4,-1.5)),('chest',1,(0,2.6,-.2)),('belly',1,(0,2.1,-.9)),('neck',2,(0,2.85,.35)),('head',4,(.05,2.9,.68)),('tail1',1,(0,2.4,-2.3)),('tail2',6,(.01,1.95,-2.46)),('earL',5,(.45,2.95,.75)),('earR',5,(-.35,2.95,.75))]
for k in range(8): B.append((f'tr{k}',5 if k==0 else len(B)-1,tuple(Tc[int(round(6+k*42/8))])))
for n,h in(('HL','hips'),('HR','hips'),('FL','chest'),('FR','chest')):
    i=len(B); a=LG[n]; B+=[('up'+n,[b[0] for b in B].index(h),tuple(a[0])),('lo'+n,i,tuple(a[1])),('ft'+n,i+1,tuple(a[2]))]
ix={b[0]:i for i,b in enumerate(B)}
def label(V,head,tt):
    x,y,z=V.T; l=np.full(len(V),ix['hips']); l[z>-.75]=ix['chest']; l[(y<2.3)&(z>-1.5)&(z<-.35)]=ix['belly']; l[(z>.38)]=ix['neck']; l[(head>.35)&(z>.45)|(z>.72)]=ix['head']
    for k,s in((1,'L'),(-1,'R')): l[((x-.05)*k>.39)&(abs(y-2.8)<.25)&(z>.45)&(z<.83)]=ix['ear'+s]
    tb=(tt>.10); l[tb]=ix['tr0']+np.clip(((tt[tb]-.12)/.88*8).astype(int),0,7)
    tl=(z<-2.28)&(abs(x)<.17)&(y<2.35); l[tl]=ix['tail1']; l[tl&(y<1.95)]=ix['tail2']
    for n,zc in(('HL',-1.75),('HR',-2.1),('FL',.2),('FR',-.05)):
        k=1 if n[1]=='L' else -1; sd=(x*k>0)&(tt<.05)
        if n[0]=='H': q=sd&(z<-1.35); l[q&(y<1.95)&(x*k>.12)&~tl]=ix['up'+n]; l[q&(y<1.05)]=ix['lo'+n]; l[q&(y<.34)]=ix['ft'+n]
        else: q=sd&(z>-.6)&(z<1.0); l[q&(y<2.05)&(x*k>.22)]=ix['up'+n]; l[q&(y<1.25)]=ix['lo'+n]; l[q&(y<.42)]=ix['ft'+n]
    return l
l=label(V,head,tt); o,w=diffuse(V,F,l,len(B),18)
hh=(head>.9)&(V[:,2]>.8)&(tt<.06)&(o[:,0]!=ix['earL'])&(o[:,0]!=ix['earR']); o[hh]=[ix['head'],0,0,0]; w[hh]=[1,0,0,0]
g=Glb(); idx=[]
for n,p,t in B: idx.append(g.node(n,None if p is None else idx[p],np.array(t)-(np.array(B[p][2]) if p is not None else 0)))
sk=g.skin(idx,[b[2] for b in B]); U2=U.copy(); U2[:,1]=1-U2[:,1]
g.node('skin',mesh=g.mesh('skin',V,F,'skin',N,U2,J=o,W=w),skin=sk)
# ---------------- the coat: locks of hair, each a tapering strip that hangs and lies along the body
rng=np.random.default_rng(7); S=np.load('mam_sdf.npz'); sd=S['d'].astype('f4'); lo=S['lo']; h=float(S['h']); gr=np.stack(np.gradient(sd,h),-1)
def sdf(p): q=((p-lo)/h).T; return map_coordinates(sd,q,order=1,mode='nearest'), np.stack([map_coordinates(gr[...,k],q,order=1,mode='nearest') for k in range(3)],-1)
tri=V[F]; ar=np.linalg.norm(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),axis=1)/2
cy=tri.mean(1); dens=np.ones(len(F)); dens[head[F[:,0]]>.5]=4.2; dens[(tt[F[:,0]]>.1)]=6.0; dens[(cy[:,1]<1.0)&(cy[:,2]<.8)]=1.9
NL=12000; pr=ar*dens; f=rng.choice(len(F),NL*3,p=pr/pr.sum()); r=np.sqrt(rng.random(len(f))); r2=rng.random(len(f)); bc=np.stack([1-r,r*(1-r2),r*r2],1)
P=(tri[f]*bc[:,:,None]).sum(1); Nn=(N[F[f]]*bc[:,:,None]).sum(1); Nn/=np.linalg.norm(Nn,axis=1)[:,None]; hd=(head[F[f]]*bc).sum(1); tk=(tt[F[f]]*bc).sum(1)
# keep them evenly spread: drop the ones too close to another
key=np.lexsort((rng.random(len(P)),)); keep=np.zeros(len(P),bool); t=cKDTree(P); dead=np.zeros(len(P),bool); rad=.052/np.sqrt(dens[f])*1.15
for i in key:
    if dead[i]: continue
    keep[i]=True
    dead[t.query_ball_point(P[i],rad[i])]=True
P,Nn,hd,tk=P[keep],Nn[keep],hd[keep],tk[keep]; x,y,z=P.T
ss=lambda a,b,q:np.clip((q-a)/(b-a),0,1)
L=.30+.22*ss(2.9,2.3,y)+.30*ss(2.2,1.5,y)*(z<.6); wd=np.full(len(P),.085)
leg=(y<1.45)&(hd<.4)&(tk<.05); L[leg]=(.14+.30*ss(.3,1.3,y))[leg]; wd[leg]=.07
thr=(z>.2)&(z<.8)&(y<2.6)&(hd<.6); L[thr]=.55
dome=(hd>.5)&(y>3.2); L[dome]=.26; face=(hd>.5)&(y<=3.2); L[face]=.20+.06*ss(2.62,2.35,y[face]); wd[hd>.5]=.05; L[dome]=.2+.1*ss(3.35,3.5,y[dome])
ch=(hd>.5)&(y<2.75)&(z<1.1); L[ch]=.28
tr=tk>.05; L[tr]=(.17-.10*tk)[tr]; wd[tr]=.04
tl=(z<-2.3)&(abs(x)<.17)&(y<2.3); L[tl]=.22; L[tl&(y<1.6)]=.55; wd[tl]=.06
up_=(Nn[:,1]>.45)&(hd<.5)&(y>2.3); L[up_]=.46; wd[up_]=.075
sh_=(hd>.5)&(abs(x-.05)>.14)&(y<2.36)&(z>1.2)&(tk<.02); L[sh_]=.13
L*=rng.uniform(.75,1.2,len(L))
eye=np.minimum(np.linalg.norm(P-[.405,2.935,1.06],axis=1),np.linalg.norm(P-[-.305,2.935,1.06],axis=1))
no=(eye<.095)|(tk>.84)|((y<.16)&(hd<.5))|((hd>.5)&(abs(x-.05)>.1)&(y<2.05)&(z>1.49)&(tk<.02)); k_=~no; P,Nn,hd,tk,L,wd,leg,tr,tl,dome=[q[k_] for q in(P,Nn,hd,tk,L,wd,leg,tr,tl,dome)]; x,y,z=P.T; n=len(P); print('locks',n)
SEG=5; sx=np.sign(x+.0001)
want=np.stack([.15*sx,np.full(n,-1.),np.full(n,-.35)],1); want[dome]=np.stack([.45*np.sign(x[dome]-.05),-.6+0*x[dome],-.5+0*x[dome]],1); want[tr]=np.array([0,-1,.0]); want[(hd>.5)&~dome&~tr]=[0,-1,-.45]
want/=np.linalg.norm(want,axis=1)[:,None]
top=ss(.45,.9,Nn[:,1])[:,None]; back=np.stack([.55*sx,-.25*np.ones(n),-.85*np.ones(n)],1); w0=want*(1-top)+back*top
tan=w0-Nn*(w0*Nn).sum(1)[:,None]; tan/=np.linalg.norm(tan,axis=1)[:,None]+1e-6
jit=rng.normal(0,.22,(n,3)); sl=(((hd>.5)&~dome)|tr)[:,None]; jit=np.where(sl,jit*.35,jit); d=tan+Nn*np.where(sl,.05,np.where(Nn[:,1:2]>.45,.10,.30))+jit*.5; d/=np.linalg.norm(d,axis=1)[:,None]
pts=[P-Nn*.012]; st=(L/SEG)[:,None]; g_=np.stack([np.zeros(n),-np.ones(n),-.12*np.ones(n)],1); g_[tr]=[0,-1,0]
for s in range(SEG):
    q=pts[-1]+d*st; dd,gg=sdf(q); clear=np.where(sl[:,0],.006+.003*s,.018+.012*s*np.clip(L/.5,0,1)); push=np.clip(clear-dd,0,.08)[:,None]; q=q+gg/(np.linalg.norm(gg,axis=1)[:,None]+1e-6)*push; q[:,1]=np.maximum(q[:,1],.04)
    d=(q-pts[-1]); d/=np.linalg.norm(d,axis=1)[:,None]+1e-6; d=d+(g_+jit*.12-d)*(.22*np.clip(L/.4,.5,1.6))[:,None]; d/=np.linalg.norm(d,axis=1)[:,None]; pts.append(q)
pts=np.stack(pts,1) # n,SEG+1,3
ek=np.min(np.stack([np.linalg.norm(pts-np.array(e),axis=2).min(1) for e in([.43,2.94,1.09],[-.33,2.94,1.09])]),0)>.06
P,Nn,hd,tk,L,wd,leg,tr,tl,dome,sx,tan,x,y,z,pts=[q[ek] for q in(P,Nn,hd,tk,L,wd,leg,tr,tl,dome,sx,tan,x,y,z,pts)]; n=len(P)
# the strip's side: across the lie of the hair, mostly flat to the body, with some turn
side=np.cross(Nn,tan); a=rng.normal(0,.35,n)[:,None]; side=side*np.cos(a)+Nn*np.sin(a); tt_=np.linspace(0,1,SEG+1); prof=np.array([.8,1.0,1.0,.92,.8,.6]); wid=(wd*rng.uniform(.8,1.3,n))[:,None]*prof[None]
A=pts-side[:,None]*wid[:,:,None]*.5*1.6; Bq=pts+side[:,None]*wid[:,:,None]*.5*1.6
FV=np.stack([A,Bq],2).reshape(-1,3); var=rng.integers(0,4,n); fl_=rng.random(n)<.5
uA=(var+np.where(fl_,1,0))/4.; uB=(var+np.where(fl_,0,1))/4.; FU=np.zeros((n,SEG+1,2,2)); FU[:,:,0,0]=uA[:,None]; FU[:,:,1,0]=uB[:,None]; FU[:,:,:,1]=(tt_*.985+.005)[None,:,None]
nb=Nn+rng.normal(0,.16,(n,3)); nb/=np.linalg.norm(nb,axis=1)[:,None]; mid=(pts[:,1:]-pts[:,:-1]); FN=np.zeros((n,SEG+1,2,3)); 
for s in range(SEG+1):
    dr=mid[:,min(s,SEG-1)]; dr=dr/np.linalg.norm(dr,axis=1)[:,None]; q=nb-dr*(nb*dr).sum(1)[:,None]*.8; q/=np.linalg.norm(q,axis=1)[:,None]
    for k,sg in((0,-1),(1,1)): e=q+side*sg*.35; FN[:,s,k]=e/np.linalg.norm(e,axis=1)[:,None]
# colour: dark under-coat to warm, sun-bleached ends; darker under the belly and between the legs
dk=np.array([.27,.155,.085]); wm=np.array([.64,.335,.14]); bl=np.array([.86,.54,.26]); slk=(((hd>.5)&~dome)|tr); mixv=np.clip(.45+rng.normal(0,.28,n)*np.where(slk,.35,np.where(Nn[:,1]>.45,.5,1)),0,1)[:,None]; base=dk*(1-mixv)+wm*mixv; low=ss(1.7,2.4,y)[:,None]
shade=.62+.38*np.clip(.5+.6*Nn[:,1:2]+.2,0,1); shade*=1-.35*((abs(x)<.28)&(y<1.6)&(tk<.05)&(hd<.5))[:,None]
FC=np.zeros((n,SEG+1,2,4)); FC[...,3]=1
for s in range(SEG+1):
    t_=tt_[s]; c=base*(.55+.55*t_)*(1-.0)+(bl-base)*(.35*t_**2*mixv); FC[:,s,:,:3]=np.clip(c*shade,0,1)[:,None]
q=np.arange(n)[:,None]*(2*(SEG+1)); tri_=[]
for s in range(SEG): b=q+2*s; tri_+= [np.concatenate([b,b+1,b+2],1),np.concatenate([b+1,b+3,b+2],1)]
FF=np.stack(tri_,1).reshape(-1,3)
_,near=cKDTree(V).query(P); near_o,near_w=o[near],w[near]; Jn=np.repeat(near_o,2*(SEG+1),0); Wn=np.repeat(near_w,2*(SEG+1),0)
# hanging trunk and legs: the lock rides with its root
FC4=FC.reshape(-1,4)
g.node('fur',mesh=g.mesh('fur',FV,FF,'fur',FN.reshape(-1,3),FU.reshape(-1,2),C=FC4,J=Jn,W=Wn),skin=sk)
# tusks, from the scan
d_=np.load('woolly.npz'); tv=np.load('mam_tusks_posed.npz'); TV,TF=tv['V'],tv['F']; used=np.unique(TF); mp=-np.ones(len(TV),int); mp[used]=np.arange(len(used)); TU=d_['U'].copy()
jj=np.zeros((len(used),4),int); jj[:,0]=ix['head']; ww=np.zeros((len(used),4)); ww[:,0]=1
g.node('tusks',mesh=g.mesh('tusks',TV[used],mp[TF],'tusk',d_['N'][used],TU[used],J=jj,W=ww),skin=sk)
g.save('mam_live.glb'); json.dump({b[0]:b[2] for b in B},open('mam_rig.json','w')); print(len(FV),len(FF))
