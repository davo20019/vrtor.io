import numpy as np, heapq
from scipy.sparse import coo_matrix, csr_matrix
from scipy.sparse.csgraph import dijkstra
from wrender import *
V,d=load_tri(); F=d['T']; lab=d['lab']
# weld
q,inv=np.unique(np.round(V*1e5).astype(int),axis=0,return_inverse=True); inv=inv.ravel(); W=np.zeros((len(q),3)); W[inv]=V; T=inv[F]
wl=np.zeros(len(q),int); wl[inv]=lab
# concavity per edge
n=np.cross(W[T[:,1]]-W[T[:,0]],W[T[:,2]]-W[T[:,0]]); n/=np.linalg.norm(n,axis=1)[:,None]+1e-12; c=W[T].mean(1)
E=np.sort(np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1); ef=np.tile(np.arange(len(T)),3)
key=E[:,0]*len(q)+E[:,1]; o=np.argsort(key); key=key[o]; ef=ef[o]; E=E[o]
same=key[1:]==key[:-1]; a=ef[:-1][same]; b=ef[1:][same]; e=E[:-1][same]
conc=np.einsum('ij,ij->i',c[b]-c[a],n[a]); ang=np.arccos(np.clip((n[a]*n[b]).sum(1),-1,1)); conc=np.where(conc>0,ang,0)
L=np.linalg.norm(W[e[:,0]]-W[e[:,1]],axis=1)
w=L*(1+40*conc**2)   # crossing a crease costs
# vertex concavity too (edges that cross a crease perpendicular)
vc=np.zeros(len(q)); np.maximum.at(vc,e[:,0],conc); np.maximum.at(vc,e[:,1],conc)
w=w+L*25*((vc[e[:,0]]+vc[e[:,1]])/2)**1.5
G=coo_matrix((w,(e[:,0],e[:,1])),shape=(len(q),)*2).tocsr(); G=G+G.T
NAMES=['axial','scapR','scapL','humR','humL','foreR','foreL','handR','handL','femR','femL','shinR','shinL','footR','footL','skull','jaw','sternum']
SEEDS={  # capsules a,b,r
'axial':[((.2,-.5,1.45),(.16,0,.97),.09),((.16,0,.97),(.04,.48,.39),.1),((.04,.48,.39),(.02,.9,-.5),.12),((.02,.9,-.5),(.05,.95,-1.55),.15),((.05,.95,-1.55),(.23,.70,-2.09),.1),((.23,.7,-2.09),(.58,.3,-2.31),.12),((.58,.3,-2.31),(.7,-.35,-2.9),.15),
  ((.3,.85,-.2),(.35,.9,-1.3),.12),((-.4,1.1,-.2),(-.4,1.0,-1.5),.1),((.3,.4,-1.7),(.3,.8,-1.2),.05),((-.1,.4,-1.75),(-.2,.75,-1.3),.05),((.25,.85,-.35),(.3,.8,-.7),.06),((-.5,.8,-.3),(-.4,.85,-.6),.06)],
}
P={'scapR':[((-.40,.55,.42),(-.34,.1,.6),.07),((-.3,0,.62),(-.15,-.35,.6),.06)],'scapL':[((.43,.55,.42),(.5,.15,.62),.08),((.5,.0,.66),(.5,-.35,.62),.06)],
 'humR':[((.04,-.64,-.02),(.25,-.55,0),.08),((-.2,-.28,.38),(.12,-.45,.05),.07)],'humL':[((.7,-.1,.4),(.68,-.45,.02),.07)],
 'foreR':[((.2,-.5,-.2),(.45,-.85,-.2),.06),((.2,-.65,-.05),(.4,-.85,-.08),.05)],'foreL':[((.55,-.5,-.18),(.66,-.85,.1),.05)],
 'handR':[((.55,-1.05,-.05),(.6,-1.1,-.25),.07)],'handL':[((.68,-1.08,.35),(.68,-1.1,.1),.06),((.6,-1.3,.2),(.62,-1.2,.2),.05)],
 'femR':[((-.5,.9,-.9),(-.4,.92,-.9),.06),((-.58,.8,-.88),(0,.05,-.92),.08)],'femL':[((.5,.87,-.88),(.6,.87,-.88),.05),((.66,.8,-.9),(.6,.2,-.95),.07),((.6,.1,-1.05),(.55,.0,-1.05),.1)],
 'shinR':[((.1,-.2,-1.12),(.28,-.4,-1.35),.06)],'shinL':[((.58,-.05,-1.3),(.6,.1,-1.75),.08)],
 'footR':[((.42,-.55,-1.6),(.45,-.7,-1.75),.06)],'footL':[((.4,.13,-2.1),(.65,.13,-2.1),.06)]}
if __name__=='__main__':
    SEEDS.update(P)
    main=wl==np.bincount(wl).argmax()
    SEEDS['axial']+=[((-0.34,0.2,0.3),(-0.34,0.2,0.301),0.04),((-0.3,0,0.3),(-0.3,0,0.301),0.04),((-0.25,-0.1,0.2),(-0.25,-0.1,0.201),0.04),((-0.16,-0.2,0.1),(-0.16,-0.2,0.101),0.04),((-0.05,-0.35,0),(-0.05,-0.35,0.001),0.06),((-0.28,0.5,0.5),(-0.28,0.5,0.501),0.04),((-0.25,0.4,0.75),(-0.25,0.4,0.751),0.03),((0.56,0.4,0.2),(0.56,0.4,0.201),0.03),((0.56,0.1,0),(0.56,0.1,0.001),0.04),((0.49,0,0.1),(0.49,0,0.101),0.03),((0.53,0,0.3),(0.53,0,0.301),0.03),((0.53,-0.1,0.2),(0.53,-0.1,0.201),0.03),((0.52,-0.2,0.1),(0.52,-0.2,0.101),0.04),((0.36,0.2,0.8),(0.36,0.2,0.801),0.04),((0.33,0.3,0.7),(0.33,0.3,0.701),0.03),((0.2,0.6,0.65),(0.2,0.6,0.651),0.05),((0.1,0.5,0.6),(0.1,0.5,0.601),0.1),((0.27,0.4,0.75),(0.27,0.4,0.751),0.03),((0.45,-0.2,-0.15),(0.45,-0.2,-0.149),0.06),((0.2,0.15,0.8),(0.2,0.15,0.801),0.1),((0,0.4,0.75),(0,0.4,0.751),0.1),((-0.15,0.5,0.5),(-0.15,0.5,0.501),0.1)]
    lbl=np.full(len(q),-1); best=np.full(len(q),np.inf)
    for i,nm in enumerate(NAMES):
        if nm not in SEEDS: continue
        sd=[]
        for A,B,r in SEEDS[nm]:
            A,B=np.array(A,float),np.array(B,float); t=np.clip((W-A)@(B-A)/((B-A)@(B-A)),0,1); D=np.linalg.norm(W-A-t[:,None]*(B-A),axis=1); s=np.where((D<r)&main)[0]; print(nm,len(s)); sd.append(s)
        sd=np.concatenate(sd)
        D=dijkstra(G,directed=False,indices=sd,min_only=True); m=D<best; best[m]=D[m]; lbl[m]=i
    for nm,i in(('skull',15),('jaw',16),('sternum',17)):pass
    X,Y,Z=W.T; i=NAMES.index; ax=np.zeros(len(q),bool)
    ax|=(lbl==i('scapL'))&(((Y>0)&((Z<.37)|(X<.405)|(Z>.74)))|((Y>-.3)&(X<.36)))
    ax|=(lbl==i('humL'))&(((Z<.36)&(Y>1.1*(Z-.38)+.02))|((Y>.03)))
    ax|=(lbl==i('scapR'))&(((Y>0)&(Z<.28+(.55-Y)*.25))|((Y>.08)&(Z>.57+(.55-Y)*.33))|((Y>.1)&(X>-.2)))
    ax|=(lbl==i('humR'))&(Z<.36)&(Y>-.18+(Z-.35)*.6)
    ax|=(lbl==i('foreL'))&(X<.45)&(Y>-.42)
    ax|=(lbl==i('humL'))&(((X<.56)&(Y>-.12)&(Z<.4))|(X<.45))
    ax|=(lbl==i('scapL'))&(Z<.43)&(Y<.28)&(Y>-.3)&(X<.54)
    ax|=(lbl==i('scapL'))&(Z<.5)&(Y<.15)&(Y>-.1)&(X<.5)&(Y<(Z-.35)*1.2)
    lbl[ax]=0
    # crumbs: pieces of a label that aren't joined to its main mass go to the axial part
    same=lbl[e[:,0]]==lbl[e[:,1]]
    from scipy.sparse.csgraph import connected_components
    nc,cc=connected_components(coo_matrix((np.ones(same.sum()),(e[same,0],e[same,1])),shape=(len(q),)*2),directed=False); sz=np.bincount(cc)
    for k in range(1,15):
        for c0 in np.unique(cc[lbl==k]):
            if sz[c0]<.12*(lbl==k).sum():
                m=cc==c0; nb=lbl[e[m[e[:,0]]^m[e[:,1]]].ravel()]; nb=nb[nb!=k]; lbl[m]=np.bincount(nb[nb>=0]).argmax() if len(nb) else 0
    print('ribs',ax.sum())
    cs=np.bincount(wl); order=np.argsort(-cs); lbl[wl==order[1]]=15; lbl[wl==order[2]]=16; lbl[wl==order[3]]=0
    lbl[(lbl==NAMES.index('handR'))&(W[:,2]>-.02)&(W[:,1]<-1.0)]=NAMES.index('handL')
    np.savez('tri_seg.npz',lbl=lbl[inv])
    rng=np.random.default_rng(3); import colorsys
    pal=np.array([[c*255 for c in colorsys.hsv_to_rgb(i*.618%1,.65,.95)] for i in range(len(NAMES))]); pal[0]=(190,190,185)
    fl=lbl[T[:,0]]
    for nm,c,s in(('L',(0,-.2,-.4),3.6),('R',(0,-.2,-.4),3.6),('B',(0,-.2,-.4),3.6),('K',(0,0,-.4),2.6)): render(W,T,*VIEWS[nm],c,s,out=f'w-{nm}3.png',color=pal[fl],grid=.2)
