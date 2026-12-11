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
    for k,s in((1,'L'),(-1,'R')): l[((x-.05)*k>.45)&(abs(y-2.79)<.2)&(z>.58)&(z<.86)]=ix['ear'+s]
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
lip=(hd>.5)&(abs(x-.05)>.17)&(y<2.36)&(z>1.2)&(tk<.02); L[lip]=.12; wd[lip]=.04
nr=(hd>.5)&(abs(x-.05)>.3)&(y>2.5)&(y<3.05)&(z<1.0); L[nr]=.13   # shorter before the ear, so that it shows
ks=np.sign(x-.05); ea=np.radians(58); ex,ey,ez=abs(x-.05)-.53,y-2.78,z-.76; ew=ex*-np.sin(ea)+ez*np.cos(ea); et=ex*np.cos(ea)+ez*np.sin(ea); er=np.hypot(ey/.18,ew/.145)   # on the ear: how far from its middle, 1 at its rim
ear=(er<1.15)&(abs(et)<.06)&(abs(x-.05)>.43); L[ear]=.08+.06*np.clip(er[ear],0,1); wd[ear]=.042; L[dome&(Nn[:,1]>.85)]=.11
ea_dir=np.stack([ks*(ew*-np.sin(ea)),ey,ew*np.cos(ea)],1); ea_dir/=np.linalg.norm(ea_dir,axis=1)[:,None]+1e-6; nearear=(np.sqrt(ex**2+ey**2+(ez+.1)**2)<.3)&~ear
L*=rng.uniform(.75,1.2,len(L))
eye=np.minimum(np.linalg.norm(P-[.405,2.935,1.06],axis=1),np.linalg.norm(P-[-.305,2.935,1.06],axis=1))
no=(eye<.095)|(tk>.84)|((y<.16)&(hd<.5)); k_=~no; P,Nn,hd,tk,L,wd,leg,tr,tl,dome,lip,ear,er,et,ea_dir,nearear=[q[k_] for q in(P,Nn,hd,tk,L,wd,leg,tr,tl,dome,lip,ear,er,et,ea_dir,nearear)]; x,y,z=P.T; n=len(P); print('locks',n)
SEG=5; sx=np.sign(x+.0001)
want=np.stack([.15*sx,np.full(n,-1.),np.full(n,-.35)],1); want[dome]=np.stack([.45*np.sign(x[dome]-.05),-.6+0*x[dome],-.5+0*x[dome]],1); want[tr]=np.array([0,-1,.0]); want[(hd>.5)&~dome&~tr]=[0,-1,-.45]; want[lip]=np.stack([.6*np.sign(x[lip]-.05),-.6+0*x[lip],.5+0*x[lip]],1); want[ear]=ea_dir[ear]*.75+[0,-.6,-.15]
want/=np.linalg.norm(want,axis=1)[:,None]
top=(ss(.45,.9,Nn[:,1])*~(lip|ear))[:,None]; back=np.stack([.55*sx,-.25*np.ones(n),-.85*np.ones(n)],1); w0=want*(1-top)+back*top
tan=w0-Nn*(w0*Nn).sum(1)[:,None]; tan/=np.linalg.norm(tan,axis=1)[:,None]+1e-6
jit=rng.normal(0,.22,(n,3)); sl=(((hd>.5)&~dome)|tr|ear)[:,None]; jit=np.where(sl,jit*.35,jit); d=tan+Nn*np.where(sl,.05,np.where(Nn[:,1:2]>.45,.10,.30))+jit*.5; d/=np.linalg.norm(d,axis=1)[:,None]
pts=[P-Nn*.012]; st=(L/SEG)[:,None]; g_=np.stack([np.zeros(n),-np.ones(n),-.12*np.ones(n)],1); g_[tr]=[0,-1,0]
for s in range(SEG):
    q=pts[-1]+d*st; dd,gg=sdf(q); clear=np.where(sl[:,0],.006+.003*s,.018+.012*s*np.clip(L/.5,0,1)); push=np.clip(clear-dd,0,.08)[:,None]; q=q+gg/(np.linalg.norm(gg,axis=1)[:,None]+1e-6)*push; q[:,1]=np.maximum(q[:,1],.04)
    d=(q-pts[-1]); d/=np.linalg.norm(d,axis=1)[:,None]+1e-6; d=d+(g_+jit*.12-d)*(.22*np.clip(L/.4,.5,1.6))[:,None]; d/=np.linalg.norm(d,axis=1)[:,None]; pts.append(q)
pts=np.stack(pts,1) # n,SEG+1,3
ek=np.min(np.stack([np.linalg.norm(pts-np.array(e),axis=2).min(1) for e in([.43,2.94,1.09],[-.33,2.94,1.09])]),0)>.06
P,Nn,hd,tk,L,wd,leg,tr,tl,dome,lip,ear,er,et,ea_dir,nearear,sx,tan,x,y,z,pts=[q[ek] for q in(P,Nn,hd,tk,L,wd,leg,tr,tl,dome,lip,ear,er,et,ea_dir,nearear,sx,tan,x,y,z,pts)]; n=len(P)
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
dk=np.array([.27,.155,.085]); wm=np.array([.64,.335,.14]); bl=np.array([.86,.54,.26]); slk=(((hd>.5)&~dome)|tr); mixv=np.clip(.45+rng.normal(0,.28,n)*np.where(slk,.35,np.where(Nn[:,1]>.45,.5,1)),0,1)[:,None]; mixv[ear]=np.clip(np.where(er[ear]>.6,.9,np.where(et[ear]>0,.35,.5))[:,None]+.15*(mixv[ear]-.45),0,1); base=dk*(1-mixv)+wm*mixv; low=ss(1.7,2.4,y)[:,None]
shade=.62+.38*np.clip(.5+.6*Nn[:,1:2]+.2,0,1); shade*=1-.35*((abs(x)<.28)&(y<1.6)&(tk<.05)&(hd<.5))[:,None]
shade[ear]=1.1; shade[nearear]*=.76
FC=np.zeros((n,SEG+1,2,4)); FC[...,3]=1
for s in range(SEG+1):
    t_=tt_[s]; c=base*(.74+.36*t_)+(bl-base)*(.35*t_**2*mixv); FC[:,s,:,:3]=np.clip(c*shade,0,1)[:,None]
q=np.arange(n)[:,None]*(2*(SEG+1)); tri_=[]
for s in range(SEG): b=q+2*s; tri_+= [np.concatenate([b,b+1,b+2],1),np.concatenate([b+1,b+3,b+2],1)]
FF=np.stack(tri_,1).reshape(-1,3)
_,near=cKDTree(V).query(P); near_o,near_w=o[near],w[near]; Jn=np.repeat(near_o,2*(SEG+1),0); Wn=np.repeat(near_w,2*(SEG+1),0)
# hanging trunk and legs: the lock rides with its root
FC4=FC.reshape(-1,4)
g.node('fur',mesh=g.mesh('fur',FV,FF,'fur',FN.reshape(-1,3),FU.reshape(-1,2),C=FC4,J=Jn,W=Wn),skin=sk)
# tusks, from the scan; what is left of their sockets is cut away, and each is carried on back into the face
d_=np.load('woolly.npz'); tv=np.load('mam_tusks_posed.npz'); TV,TF=tv['V'].astype(float),tv['F']; TU=d_['U']; TN=d_['N'].astype(float)
CUT=[((.424,2.056,1.435),(.047,-.046,.058),(.20,2.40,1.12)),((-.297,2.040,1.449),(-.079,-.052,.050),(-.11,2.38,1.14))]   # left, right: a point, the way to the tip, where it ends in the face
tc=TV[TF].mean(1); ok=np.ones(len(TF),bool); bits=[]
for (c,a,r) in CUT:
    c,a,r=[np.array(q,float) for q in(c,a,r)]; a/=np.linalg.norm(a); side_=(tc[:,0]-.05)*a[0]>0; ok&=~(side_&(((tc-c)@a)<-.005)&(np.linalg.norm(tc-c,axis=1)<.6))
    # a tapering tube along a smooth curve from the cut to the face, coloured from a plain patch of the tusk itself
    ring=TV[np.unique(TF[side_])]; t_=(ring-c)@a; ring=ring[(abs(t_)<.02)&(np.linalg.norm(ring-c-t_[:,None]*a,axis=1)<.2)]; c=c+(ring.mean(0)-c)-((ring.mean(0)-c)@a)*a; R0=np.linalg.norm((ring-c)-((ring-c)@a)[:,None]*a,axis=1).mean(); print('tusk',c.round(3),R0.round(4))
    K,M_=9,16; u=np.linspace(0,1,K)[:,None]; m0=-a*.42; m1=(r-c)*.9; C=(2*u**3-3*u**2+1)*(c+a*.012)+(u**3-2*u**2+u)*m0+(-2*u**3+3*u**2)*r+(u**3-u**2)*m1
    T_=np.gradient(C,axis=0); T_/=np.linalg.norm(T_,axis=1)[:,None]; e1=np.cross(T_,[0,1,0]); e1/=np.linalg.norm(e1,axis=1)[:,None]; e2=np.cross(T_,e1); th=np.linspace(0,2*np.pi,M_+1)
    rad=(R0+.0025)*(1+.04*u[:,0]); nn=e1[:,None]*np.cos(th)[None,:,None]+e2[:,None]*np.sin(th)[None,:,None]; tv_=(C[:,None]+nn*rad[:,None,None]).reshape(-1,3)
    tt2=np.arange(M_+1)/M_; w_=abs(tt2*2-1)     # there and back round it, so that it has no seam
    i0=np.arange(K-1)[:,None]*(M_+1)+np.arange(M_); i0=i0.ravel(); f_=np.concatenate([np.stack([i0,i0+1,i0+M_+1],1),np.stack([i0+1,i0+M_+2,i0+M_+1],1)])
    nr=np.cross(tv_[f_[:,1]]-tv_[f_[:,0]],tv_[f_[:,2]]-tv_[f_[:,0]]); flip=((nr*nn.reshape(-1,3)[f_[:,0]]).sum(1)<0)
    f_[flip]=f_[flip][:,::-1]; bits.append((tv_,nn.reshape(-1,3),np.stack([np.tile(w_,K),np.repeat(u[:,0],M_+1)],1),f_))
TF=TF[ok]
# the patch: the tusk vertex furthest, on the picture, from anything that is not tusk
tu=TU[np.unique(TF)]; ot=TU[np.setdiff1d(np.arange(len(TU)),np.unique(TF))]; from PIL import Image
pic=np.asarray(Image.open('mam_bone_col.png').convert('RGB').resize((1024,1024))).astype(float); rv=np.concatenate([TU[np.unique(TF)][np.linalg.norm(TV[np.unique(TF)]-np.array(c),axis=1)<.2] for c,_,_ in CUT]); want_=np.median(pic[(rv[:,1]*1024).astype(int).clip(0,1023),(rv[:,0]*1024).astype(int).clip(0,1023)],0); print('ivory',want_); gx=(np.arange(1024)+.5)/1024; pg=np.stack(np.meshgrid(gx,gx),-1).reshape(-1,2)
near_t=cKDTree(tu).query(tu)[0]*0; best=None
for p in tu[rng.choice(len(tu),min(700,len(tu)),replace=False)]:
    d1=cKDTree(tu).query(p+np.array([[.012,0],[-.012,0],[0,.012],[0,-.012],[.009,.009],[-.009,-.009],[.009,-.009],[-.009,.009]]))[0].max(); d2=np.linalg.norm(ot-p,axis=1).min() if len(ot) else 1
    q=pic[(p[1]*1024-12).astype(int).clip(0):(p[1]*1024+12).astype(int),(p[0]*1024-12).astype(int).clip(0):(p[0]*1024+12).astype(int)]
    if d1<.008 and d2>.016 and q.size>300:
        q=q.reshape(-1,3); sc=-np.abs(q.mean(0)-want_).sum()-1.5*q.std(0).mean()
        if best is None or sc>best[0]: best=(sc,p,q.mean(0),q.std(0).mean())
print('patch',best); pc=best[1]
used=np.unique(TF); mp=-np.ones(len(TV),int); mp[used]=np.arange(len(used)); XV,XN,XU,XF=[TV[used]],[TN[used]],[TU[used]],[mp[TF]]; off=len(used)
for tv_,nn,uv,f_ in bits: XV.append(tv_); XN.append(nn); XU.append(pc+(uv-.5)*.016); XF.append(f_+off); off+=len(tv_)
XV,XN,XU,XF=map(np.concatenate,(XV,XN,XU,XF)); jj=np.zeros((len(XV),4),int); jj[:,0]=ix['head']; ww=np.zeros((len(XV),4)); ww[:,0]=1
g.node('tusks',mesh=g.mesh('tusks',XV,XF,'tusk',XN,XU,J=jj,W=ww),skin=sk)
g.save('mam_live.glb'); json.dump({b[0]:b[2] for b in B},open('mam_rig.json','w')); print(len(FV),len(FF))
