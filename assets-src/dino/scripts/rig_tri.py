import numpy as np, json
from glb import *
from scipy.spatial import cKDTree
J=json.load(open('tri_j.json')); m=np.load('tri_lowmesh.npz'); V,N,U,F=m['V'],m['N'],m['U'],m['F']; fl=np.load('tri_flesh.npz'); tr=cKDTree(fl['V']); _,ii=tr.query(V); head=fl['head'][ii]
B=[('root',None,(0,0,0)),('hips',0,(0,2.1,.1)),('chest',1,(0,1.85,1.2)),('belly',1,(0,1.5,.7)),('neck',2,(0,1.72,2.2)),('head',4,(0,1.68,3.0)),('tail1',1,(0,2.1,-.75)),('tail2',6,(0,1.95,-1.3)),('tail3',7,(0,1.72,-1.9))]
for s,k in(('L',1),('R',-1)):
    p=lambda n:(J[n][0]*k,J[n][1],J[n][2]); i=len(B); B+=[('thigh'+s,1,p('hip')),('shank'+s,i,p('knee')),('foot'+s,i+1,p('ank')),('arm'+s,2,p('sho')),('fore'+s,i+3,p('elb')),('hand'+s,i+4,p('wri'))]
ix={b[0]:i for i,b in enumerate(B)}
x,y,z=V.T; l=np.full(len(V),ix['hips']); l[z>.75]=ix['chest']; l[(y<1.95)&(z>.15)&(z<1.25)&(abs(x)>.12)]=ix['belly']; l[(y<1.5)&(z>.2)&(z<1.3)]=ix['belly']
l[z<-.65]=ix['tail1']; l[z<-1.25]=ix['tail2']; l[z<-1.85]=ix['tail3']; l[z>2.15]=ix['neck']; l[(head>.4)&(z>2.2)]=ix['head']; l[z>3.0]=ix['head']
for s,k in(('L',1),('R',-1)):
    sd=x*k>.0
    h=sd&(z<.95)&(z>-.6); l[h&(x*k>.28)&(y<1.75)]=ix['thigh'+s]; l[h&(y<1.12)&(x*k>.2)&(z<.75)]=ix['shank'+s]; l[h&(y<.36)]=ix['foot'+s]
    f=sd&(z>1.0)&(z<2.1); l[f&(x*k>.3)&(y<1.3)]=ix['arm'+s]; l[f&(y<.8)]=ix['fore'+s]; l[f&(y<.25)]=ix['hand'+s]
o,w=diffuse(V,F,l,len(B),26)
# head stays stiff
hh=(head>.9)&(z>2.75); o[hh]=[ix['head'],0,0,0]; w[hh]=[1,0,0,0]
g=Glb(); idx=[]
for n,p,t in B: idx.append(g.node(n,None if p is None else idx[p],np.array(t)-(np.array(B[p][2]) if p is not None else 0)))
sk=g.skin(idx,[b[2] for b in B]); U2=U.copy(); U2[:,1]=1-U2[:,1]
g.node('skin',mesh=g.mesh('skin',V,F,'skin',N,U2,J=o,W=w),skin=sk); g.save('tri_live.glb'); json.dump({b[0]:b[2] for b in B},open('tri_rig.json','w')); print(len(V),len(F))
