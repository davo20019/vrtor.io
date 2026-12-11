import numpy as np, fast_simplification as fs
from npts import local
rng=np.random.default_rng(4)
d=np.load('statue_400k.npz');v=d['v'].astype(float);f=d['f']
def vnoise(p,s,seed):
    # value noise, trilinear
    q=p/s;i=np.floor(q).astype(int);t=q-i;t=t*t*(3-2*t)
    def h(a): 
        n=(a[:,0]*73856093)^(a[:,1]*19349663)^(a[:,2]*83492791)^(seed*2654435)
        n=(n^(n>>13))*1274126177 & 0xffffffff
        return ((n^(n>>16))&0xffff)/32768-1
    o=0
    for a in (0,1):
        for b in (0,1):
            for c in (0,1):
                w=(t[:,0] if a else 1-t[:,0])*(t[:,1] if b else 1-t[:,1])*(t[:,2] if c else 1-t[:,2]);o=o+w*h(i+[a,b,c])
    return o
def fbm(p,s,seed): return sum(vnoise(p,s/2**k,seed+k)/2**k for k in range(4))
def block(x0,x1,y0,y1,z0,z1,seed,round_=.10,amp=.06,res=.12,fr=None):
    S=np.array([x1-x0,y1-y0,z1-z0]);n=np.maximum(4,np.round(S/res)).astype(int);V=[];F=[];k=0
    for ax in range(3):
        for sg in (0,1):
            a,b=(ax+1)%3,(ax+2)%3
            g=np.stack(np.meshgrid(np.linspace(0,1,n[a]+1),np.linspace(0,1,n[b]+1),indexing='ij'),-1).reshape(-1,2)
            p=np.zeros((len(g),3));p[:,a]=g[:,0];p[:,b]=g[:,1];p[:,ax]=sg
            V.append(p);w=n[b]+1
            i,j=np.meshgrid(np.arange(n[a]),np.arange(n[b]),indexing='ij');q=(i*w+j).ravel()+k
            T=np.concatenate([np.stack([q,q+w,q+w+1],1),np.stack([q,q+w+1,q+1],1)])
            F.append(T if sg else T[:,::-1]);k+=len(p)
    V=np.concatenate(V);F=np.concatenate(F)
    u,inv=np.unique(np.round(V*1e5).astype(int),axis=0,return_inverse=True);U=u/1e5;F=inv.ravel()[F]
    h=S/2;c=(U-.5)*S;r=round_
    inner=np.clip(c,-(h-r),h-r);dv=c-inner;l=np.linalg.norm(dv,axis=1);
    out=np.where(l[:,None]>1e-6,inner+dv/np.maximum(l,1e-6)[:,None]*np.minimum(l,r)[:,None],c)
    nrm=dv/np.maximum(l,1e-6)[:,None]
    P=out+np.array([(x0+x1)/2,(y0+y1)/2,(z0+z1)/2])
    P+=nrm*(fbm(P+seed*7.3,.9,seed)*amp*1.3+fbm(P,.25,seed+50)*amp*.4)[:,None]
    # front face hewn away in places
    k=np.clip((c[:,2]/h[2]-.6)/.4,0,1);P[:,2]-=k*np.maximum(0,fbm(P*[1,1,.3]+seed*3.1,.8,seed+9))*(fr if fr is not None else .25)
    return P,F
def X(px): return local(px,400,1.1)[0]
rows=[(11.50,12.86,[(1730,1986,1.0),(1986,2050,1.15),(2052,2166,.95)]),
(10.30,11.48,[(1738,1827,.85),(1829,1924,1.25),(1927,2017,1.3),(2019,2166,1.1)]),
(9.10,10.28,[(1738,1853,.85),(1855,1979,1.3),(1985,2168,1.2)]),
(8.45,9.08,[(1862,1936,1.4),(1955,2166,1.35)]),
(7.80,9.08,[(1741,1860,1.1)])]
VV=[];FF=[];n=0;seed=1
for y0,y1,bs in rows:
    for a,b,z in bs:
        xa,xb=sorted((X(a),X(b)))
        for z0,z1 in ((-1.5,-.12),(-.1,z)):
            P,T=block(xa+.015,xb-.015,y0,y1,z0,z1,seed,fr=.3 if z1>0 else .05);seed+=1
            P[:,2]+=rng.normal(0,.05);VV.append(P);FF.append(T+n);n+=len(P)
# the scan, without its body
c=v[f].mean(1)
body=(c[:,1]>8.7)&(c[:,1]<12.80)&(c[:,2]<1.62)
arm=(c[:,1]>7.9)&(c[:,1]<12.80)&(c[:,2]<.9)&(c[:,0]<-1.8)
keep=~(body|arm)
fk=f[keep];used=np.unique(fk);m=np.full(len(v),-1);m[used]=np.arange(len(used));vk=v[used];fk=m[fk]
# head: the northern one's is a single block, less broken; moved to sit on its shoulders
# wider plinth, as photographed
lo=np.clip((2.25-vk[:,1])/.15,0,1);vk[:,0]+=lo*(vk[:,0]*.10+.30)
hd=vk[:,1]>12.7;vk[hd,0]+=.35;vk[hd,1]+=.08;vk[hd,0]=(vk[hd,0]-.45)*1.0+.45
# whole legs over the broken ones
def leg(cx,y0,y1,cz,rx,rz,seed):
    th=np.linspace(0,2*np.pi,33)[:-1];ys=np.linspace(y0,y1,40);P=[]
    for y in ys:
        t=(y-y0)/(y1-y0);w=.78+.22*np.sin(np.clip((t-.15)/.75,0,1)*np.pi*.75)+.08*t
        P.append(np.stack([cx+rx*w*np.cos(th),np.full(32,y),cz+rz*w*np.sin(th)],1))
    P=np.concatenate(P);F=[]
    for i in range(39):
        for j in range(32):
            a=i*32+j;b=i*32+(j+1)%32;F+=[[a,a+32,b],[b,a+32,b+32]]
    nr=np.stack([np.cos(np.tile(th,40)),np.zeros(len(P)),np.sin(np.tile(th,40))],1)
    P+=nr*(fbm(P,.7,seed)*.04)[:,None];return P,np.array(F)
for L in (leg(1.15,2.2,7.9,3.95,.95,1.05,81),leg(-1.0,2.2,7.7,3.95,.95,1.05,82)):
    VV.append(L[0]);FF.append(L[1]+n);n+=len(L[0])
for cx,s in ((1.0,91),(-1.05,92)):
    P,T=block(cx-.6,cx+.6,2.0,3.0,3.8,6.0,s,round_=.3,amp=.06,fr=.1);P[:,1]-=np.clip((P[:,2]-4.6)/1.4,0,1)*(P[:,1]-2.0)*.6;VV.append(P);FF.append(T+n);n+=len(P)
bv=np.concatenate(VV);bf=np.concatenate(FF)
a,b=fs.simplify(vk.astype(np.float32),fk.astype(np.int32),target_count=85000,agg=4)
V=np.concatenate([a,bv]);F=np.concatenate([b,bf+len(a)]);np.savez('N_geo.npz',v=V.astype(np.float32),f=F.astype(np.int32));print(len(V),len(F),len(bf))
a,b=fs.simplify(v.astype(np.float32),f.astype(np.int32),target_count=105000,agg=4);np.savez('S_geo.npz',v=a,f=b);print(len(a),len(b))
