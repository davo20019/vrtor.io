import sys; sys.path.insert(0,'tools')
from n5 import *; import scipy.ndimage as nd, pickle, json, io, os
from scipy.spatial import cKDTree
from skimage.graph import MCP_Geometric
from skimage.measure import find_contours
import fast_simplification as fs
from PIL import Image
import shapely.geometry as sg, shapely.ops as so, mapbox_earcut as ec
src=open('tools/extract.py').read().split('M={}; O3')[0]; exec(src)   # constants, mesh(), scene()
O3=org(L3,3); lo2=[L3[0]*2,CUT*2,L3[2]*2]
_o=nd.binary_erosion(solid,iterations=7); _l,_n=nd.label(_o); _c=np.bincount(_l.ravel()); _c[0]=0; main=nd.binary_dilation(_l==_c.argmax(),iterations=12)&solid
_l,_n=nd.label(main); _c=np.bincount(_l.ravel()); _c[0]=0; main=_l==_c.argmax(); wide=nd.binary_dilation(main,iterations=3); solid=main
D=pickle.load(open('vol/meshes.pkl','rb')); M=D['M']; rng=np.random.default_rng(7)
G=nd.gaussian_filter
occ=np.load('vol/occ.npz')['occ'].astype(np.float32)/255
blur={r:G(occ,[r/2/26.88,r/2/32,r/2/32]) for r in (120,300,700)}
def to_idx(p): # scene -> s3 index (z,y,x)
    nm=-p/S; return np.column_stack([(nm[:,0]+CZ-O3[0])/VX3[0],(nm[:,2]+CY-O3[1])/VX3[1],(nm[:,1]+CX-O3[2])/VX3[2]])
def ao(p,n):
    a=np.ones(len(p))
    for r,k in ((120,.6),(300,.85),(700,1.1)):
        i=to_idx(p+n*(r*S)); v=nd.map_coordinates(blur[r],i.T-.5,order=1,mode='constant'); a*=1-k*np.clip(v,0,1)
    return np.clip(a,0,1)
def normals(p,f):
    n=np.zeros(p.shape); c=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]]).astype(float)
    for k in range(3): np.add.at(n,f[:,k],c)
    l=np.linalg.norm(n,axis=1,keepdims=True); n=n/(l+1e-20)
    # a vertex on a sliver takes its neighbours' side
    q=n.copy()
    for a,b in ((0,1),(1,2),(2,0)): np.add.at(q,f[:,a],.5*n[f[:,b]]); np.add.at(q,f[:,b],.5*n[f[:,a]])
    l=np.linalg.norm(q,axis=1,keepdims=True); q=q/(l+1e-20); q[l[:,0]<1e-6]=(0,0,1)
    return q.astype(np.float32)
def simp(m,t,sm=2):
    p,f=m['p'],m['f'].astype(np.int32)
    i=np.clip(to_idx(p[f].mean(1)).astype(int),0,np.array(solid.shape)-1); f=f[wide[i[:,0],i[:,1],i[:,2]]]; u,iv=np.unique(f,return_inverse=True); p=p[u]; f=iv.reshape(f.shape).astype(np.int32)
    if not len(f): return dict(p=p,f=f,n=p)
    if len(f)>t: p,f=fs.simplify(p,f,target_count=int(t),agg=4); f=np.asarray(f)
    if sm: p=smooth(p,f,sm).astype(np.float32)
    return dict(p=p,f=f,n=normals(p,f))
def join(l):
    o=0; P=[];F=[];N=[]
    for m in l: P.append(m['p']);F.append(m['f']+o);N.append(m['n']);o+=len(m['p'])
    return dict(p=np.concatenate(P),f=np.concatenate(F),n=np.concatenate(N))
blobs=[]; head=dict(meshes={},parts={},points={})
def put(name,m,local=None):
    p,n,f=m['p'],m['n'],m['f']; a=m['a'] if 'a' in m else ao(p,n)
    if local is not None:
        c,R=local; p=(p-c)@R.T; n=n@R.T
    lo=p.min(0); sc=float((p.max(0)-lo).max()) or 1
    q=np.zeros((len(p),8),np.uint16); q[:,:3]=np.round((p-lo)/sc*65535); q[:,3]=np.round(a*65535)
    ni=np.clip(np.round(n*127),-127,127).astype(np.int8); nb=np.zeros((len(p),4),np.int8); nb[:,:3]=ni
    q=q[:,:4].tobytes(); buf=np.concatenate([np.frombuffer(q,np.uint8).reshape(-1,8),nb.view(np.uint8)],1).tobytes()
    head['meshes'][name]=dict(v=len(p),i=int(f.size),lo=[round(float(x),6) for x in lo],s=sc)
    blobs.append((name,buf,np.asarray(f,np.uint32).tobytes()))
# --- statics
put('membrane',simp(M['membrane'],70000)); put('membrane-lid',dict(M['membrane-lid'],a=np.ones(len(M['membrane-lid']['p']))))
put('envelope',simp(M['envelope'],34000)); put('nucleolus',M['nucleolus']); put('chromatin',simp(M['chromatin'],50000)); put('golgi',simp(M['golgi'],70000))
# --- ER: rough where ribosomes sit on it, smooth where they don't
er=simp(M['er'],240000,5); pts=np.load('vol/points.npz')
rb=pts['ribo']; rb=rb[rb[:,3]>=3]; rs=scene(np.column_stack([(rb[:,2]+.5)*6.72,(rb[:,1]+.5)*8,(rb[:,0]+.5)*8]))
idx=to_idx(rs).astype(int); okc=np.all((idx>=0)&(idx<np.array(solid.shape)),1); idx=np.clip(idx,0,np.array(solid.shape)-1); rs=rs[okc&solid[idx[:,0],idx[:,1],idx[:,2]]&(rs[:,2]<0)]
ar=np.linalg.norm(np.cross(er['p'][er['f'][:,1]]-er['p'][er['f'][:,0]],er['p'][er['f'][:,2]]-er['p'][er['f'][:,0]]),axis=1)
fi=rng.choice(len(ar),2500000,p=ar/ar.sum()); u=rng.random((len(fi),2)); u=np.where(u.sum(1,keepdims=True)>1,1-u,u); tri=er['p'][er['f'][fi]]; es=tri[:,0]+u[:,:1]*(tri[:,1]-tri[:,0])+u[:,1:]*(tri[:,2]-tri[:,0])
te=cKDTree(es[::12]); de,_=cKDTree(es).query(rs,workers=8); bound=rs[de<.006]; free=rs[de>.011]; print('ribo',len(rs),'bound',len(bound),'free',len(free))
fc=er['p'][er['f']].mean(1); print('dist',np.percentile(de,[5,25,50,75]));dens=cKDTree(bound).query_ball_point(fc,.055,return_length=True,workers=8)/(te.query_ball_point(fc,.055,return_length=True,workers=8)+3)
q=np.quantile(dens,.28); print('dens',np.quantile(dens,[.1,.25,.5,.75])); smf=dens<q; er['a']=ao(er['p'],er['n'])
def sub(m,mask):
    f=m['f'][mask]; u,inv=np.unique(f,return_inverse=True); return dict(p=m['p'][u],n=m['n'][u],a=m['a'][u],f=inv.reshape(f.shape))
put('rough-er',sub(er,~smf)); put('smooth-er',sub(er,smf))
def anchor(m,xy=(0,0)): # a point of m near the cut face, nearest to xy
    p=m['p']; s=np.hypot(p[:,0]-xy[0],p[:,1]-xy[1])-3*p[:,2]; return [round(float(x),4) for x in p[np.argmin(s)]]
head['anchors']={'rough-er':anchor(sub(er,~smf),(-.9,.5)),'smooth-er':anchor(sub(er,smf),(-.6,-.9)),'golgi':anchor(M['golgi'],tuple(np.median(M['golgi']['p'],0)[:2])),'chromatin':anchor(M['chromatin'],(1.0,.0)),'nucleolus':anchor(M['nucleolus'],tuple(M['nucleolus']['p'].mean(0)[:2])),'envelope':anchor(M['envelope'],(.1,.9)),'membrane':anchor(M['membrane'],(-1.6,.9))}
# --- ribosomes nearest the cut face, where they're seen
def samp(a,n,depth): a=a[a[:,2]>-depth]; return a[rng.permutation(len(a))[:n]]
tn=cKDTree(er['p'])
head['points']['ribosomes']=samp(free,2400,.16); head['points']['er-ribosomes']=samp(bound,2600,.22)
# --- pores
npc=pts['np']; ps=scene(np.column_stack([npc[:,2]*6.72,npc[:,1]*8,npc[:,0]*8])); env=M['envelope']; outer=env['n']; tk=cKDTree(env['p']); dd,ii=tk.query(ps); good=dd<.03; P=[];N=[]
cen=env['p'].mean(0)
for k in ii[good]:
    p,n=env['p'][k],env['n'][k]
    if p[2]>-.012: continue
    if any(np.linalg.norm(p-q)<.028 for q in P): continue
    P.append(p);N.append(n)
# between them, at the density measured in cells (about 10 a square micrometre is true; about 3 are drawn)
cand=rng.permutation(len(env['p']))
for k in cand:
    if len(P)>=520: break
    p,n=env['p'][k],env['n'][k]
    if p[2]>-.014 or any(np.linalg.norm(p-q)<.042 for q in P): continue
    P.append(p);N.append(n)
head['points']['pores']=np.column_stack([P,N]); print('pores real',good.sum(),len(P))
# --- centrosome
c=pts['cent']; cs=scene(np.column_stack([c[:,2]*6.72,c[:,1]*8,c[:,0]*8])); t=cKDTree(cs); cnt=t.query_ball_point(cs,.12,return_length=True); k=cnt.argmax(); near=cs[np.linalg.norm(cs-cs[k],axis=1)<.12]; cc=near.mean(0); print('centrosome',cc,len(near),len(cs)); head['centrosome']=cc.tolist()
gl=nd.label
vi=np.round((c[:,:3]-c[:,:3].min(0))).astype(int); bx=np.zeros(vi.max(0)+3,bool); bx[vi[:,0]+1,vi[:,1]+1,vi[:,2]+1]=True; lb,n=nd.label(bx,np.ones((3,3,3))); cl=lb[vi[:,0]+1,vi[:,1]+1,vi[:,2]+1]; cnt=np.bincount(cl)
C=[]
for j in np.argsort(-cnt)[:6]:
    q=cs[cl==j]; w,vv=np.linalg.eigh(np.cov(q.T)); print('cent comp',cnt[j],q.mean(0).round(3),'sd',np.sqrt(w).round(4),vv[:,2].round(2),vv[:,0].round(2)); C.append((q.mean(0).tolist(),vv[:,2].tolist()))
head['cent']=C
# --- microtubules the scan traced
mt=pts['mt']; ms=scene(np.column_stack([mt[:,2]*6.72,mt[:,1]*8,mt[:,0]*8])); L=[]
for j in np.unique(mt[:,3]):
    q=ms[mt[:,3]==j]; q=q[q[:,2]<-.004]
    if len(q)<60: continue
    w,vv=np.linalg.eigh(np.cov(q.T)); t=(q-q.mean(0))@vv[:,2]; ln=np.ptp(t)
    if ln<.12 or np.sqrt(w[1])>.02+ln*.1: continue
    nb_=max(3,int(ln/.03)); b=np.clip(((t-t.min())/ln*nb_).astype(int),0,nb_-1); L.append(np.round([q[b==k].mean(0) for k in range(nb_) if (b==k).any()],4).tolist())
head['mt']=L; print('mt',len(L),sum(len(x) for x in L))
# --- organelles one by one
def frame(p):
    c=p.mean(0); w,v=np.linalg.eigh(np.cov((p-c).T)); ez=v[:,2]; y=np.array([0,0,1.])-ez[2]*ez
    if np.linalg.norm(y)<.35: y=v[:,0]*np.sign(v[2,0] or 1); y-=y@ez*ez
    y/=np.linalg.norm(y); x=np.cross(y,ez); return c,np.stack([x,y,ez])
def noise(shape,sig):
    n=G(rng.standard_normal(shape),sig); return n/(n.std()+1e-9)
def insides(k,c,R):
    w=np.unpackbits(k['mask'])[:np.prod(k['ms'])].reshape(k['ms']).astype(bool); w=np.pad(w,2); o=k['o']-2*VX2
    w=G(w.astype(float),1)>.45
    d=nd.distance_transform_edt(w,sampling=VX2); z,y,x=np.nonzero(w); pos=scene(np.column_stack([z+.5,y+.5,x+.5])*VX2+o); loc=(pos-c)@R.T
    tip=np.argmin(loc[:,2]); cost=np.where(w,1/(np.maximum(d,1)/100+.25),np.inf); cost=np.where(w,1.,-1)
    mc=MCP_Geometric(cost,sampling=tuple(float(q) for q in VX2)); cum,_=mc.find_costs([(z[tip],y[tip],x[tip])]); s=np.where(np.isfinite(cum),cum,0)
    wt=G(w.astype(float),2.5); s=G(np.where(w,s,0),2.5)/np.maximum(wt,1e-3)
    ly=np.full(w.shape,9.); ly[z,y,x]=loc[:,1]; keep=ly<0.004
    lam=118.; fld=np.cos(2*np.pi*(s+20*noise(w.shape,4))/lam)
    lat=noise(w.shape,(3,3,3)); cr=G(((fld>.35)&(d>34)&(lat>-1.0)&w).astype(float),.6)*keep
    a=mesh(cr,VX2,o,2000,level=.4,sm=2,agg=4)
    rim=((d>34)&(d<62)&w)*keep; inn=mesh(G(rim.astype(float),.5),VX2,o,900,level=.45,sm=2,agg=4)
    if a and inn: a=join([a,inn])
    sh=((d<40)&w)*keep; b=mesh(G(sh.astype(float),.5),VX2,o,800,level=.4,sm=2,agg=4)
    return a,b
def cls(key,n,tri,rest_tri,inside=False):
    L=M[key]; L=[k for k in L if len(k['f'])>20 and main[tuple(np.clip(to_idx(k['p'].mean(0)[None])[0].astype(int),0,np.array(solid.shape)-1))]]
    # in the hand: the ones near the cut face, big ones first
    sc=[k['vox']**.5*(1.0 if k['p'][:,2].max()>-.2 else .25) for k in L]; order=np.argsort(sc)[::-1]; out=[]
    for i in order[:n]:
        k=L[i]; c,R=frame(k['p']); nm=f'{key}-{len(out)}'
        if inside:
            a,b=insides(k,c,R)
            if not a or not b: continue
            put(nm+'-in',dict(a,a=np.clip(.55+.45*((a['p']-c)@R.T)[:,1]/.03+.45,.35,1)),(c,R)); put(nm+'-open',dict(b,a=np.ones(len(b['p']))),(c,R))
        put(nm,simp(k,tri),(c,R)); out.append(dict(c=[round(float(x),5) for x in c],R=[[round(float(x),5) for x in r] for r in R]))
    rest=[q for q in (simp(L[i],rest_tri) for i in order[n:]) if len(q['f'])]
    if rest: put(key+'-rest',join(rest))
    head['parts'][key]=out; print(key,len(out),len(rest))
cls('mito',44,900,300,True); cls('lyso',14,160,110); cls('endo',0,0,130); cls('ld',10,160,110)
# --- small vesicles
lo=lo2; v=load(ds,'vesicle_seg',2,lo2,[H3[0]*2,330,H3[2]*2])[0]; l,n=nd.label(v>0); c=np.bincount(l.ravel()); c[0]=0; ids=np.nonzero(c>=14)[0]; com=np.array(nd.center_of_mass(v>0,l,ids)); rad=(c[ids]*np.prod(VX2)*.75/np.pi)**(1/3)
ps=scene((com+.5)*VX2+org(lo2,2)); ix=np.clip(to_idx(ps).astype(int),0,np.array(solid.shape)-1); ok=solid[ix[:,0],ix[:,1],ix[:,2]]; ps=ps[ok]; rad=rad[ok]*S; o=rng.permutation(len(ps))[:500]; print('vesicles',len(ps),rad.mean()/S)
head['points']['vesicles']=np.column_stack([ps[o],np.maximum(rad[o],.006)])
# --- chromatin's loose strands (drawn): wander through what's neither dense chromatin nor nucleolus
z=np.load('vol/nuc_in.npz'); ins=np.unpackbits(z['ins'])[:np.prod(z['shape'])].reshape(z['shape']).astype(bool); cutn=int(z['cutn']); ins[:,:cutn]=False
dn=nd.distance_transform_edt(ins); zz2,yy2,xx2=np.nonzero(dn>2); near=yy2<cutn+34; zz2,yy2,xx2=zz2[near],yy2[near],xx2[near]
strands=[]
for _ in range(190):
    j=rng.integers(len(zz2)); p=np.array([zz2[j],yy2[j],xx2[j]],float); d=rng.standard_normal(3); d/=np.linalg.norm(d); run=[p.copy()]
    for _ in range(34):
        for _t in range(8):
            e=d*.75+rng.standard_normal(3)*.6; e/=np.linalg.norm(e); q=p+e*3.4; i=q.astype(int)
            if np.all(i>=0) and np.all(i<ins.shape) and dn[tuple(i)]>1.2: break
        else: break
        p=q; d=e; run.append(p.copy())
    if len(run)>6: strands.append(np.round(scene((np.array(run)+.5)*VX3+z['ON']),4).tolist())
head['strands']=strands; print('strands',len(strands))
# --- the cut faces
nb=np.load('vol/nucbox.npz'); o=nb['o']; nm=np.zeros_like(solid); s=nb['m']; nm[o[0]:o[0]+s.shape[0],o[1]:o[1]+s.shape[1],o[2]:o[2]+s.shape[2]]=s
def polys(mask,minarea,tol):
    out=[]
    for c in find_contours(np.pad(G(mask.astype(float),1),1),.5):
        sc=scene(np.column_stack([(c[:,0]-1+.5)*VX3[0]+O3[0],np.full(len(c),CY),(c[:,1]-1+.5)*VX3[2]+O3[2]]))[:,:2]
        if len(sc)<4: continue
        g=sg.Polygon(sc).buffer(0).simplify(tol)
        if g.area>minarea: out.append(g)
    out.sort(key=lambda g:-g.area); out=[g for g in out if g is out[0] or out[0].contains(g.representative_point())]; r=sg.Polygon()
    for g in out: r=r.symmetric_difference(g)
    return r
cellp=polys(solid[:,CUT+1],.02,.004); nucp=polys(nd.binary_opening(nd.binary_fill_holes(nm[:,CUT+1]),iterations=3),.02,.004)
def cap(name,g):
    P=[];F=[];b=0
    for q in (g.geoms if hasattr(g,'geoms') else [g]):
        if q.geom_type!='Polygon' or q.area<1e-4: continue
        rings=[np.array(r.coords)[:-1] for r in [q.exterior,*q.interiors]]; v=np.concatenate(rings); e=np.cumsum([len(r) for r in rings]).astype(np.uint32)
        t=ec.triangulate_float64(v,e).reshape(-1,3); P.append(v); F.append(t+b); b+=len(v)
    v=np.concatenate(P); p=np.column_stack([v,np.full(len(v),-.002)]).astype(np.float32); put(name,dict(p=p,f=np.concatenate(F).astype(np.int64),n=np.tile([0,0,1.],(len(p),1)),a=np.ones(len(p))))
cap('cap-cytoplasm',cellp.difference(nucp)); cap('cap-nucleoplasm',nucp); cap('cap-cell',cellp.buffer(.06))
# --- the microscope's own picture of the cut face
e,_=load(ds,'../em/fibsem-uint16',2,[L3[0]*2,CUT*2,L3[2]*2],[H3[0]*2,CUT*2+2,H3[2]*2]); e=e.astype(np.float32).mean(1); p1,p2=np.percentile(e,[.4,99.6]); im=255-np.clip((e-p1)/(p2-p1)*255,0,255)
H,W=im.shape # rows z, cols x -> picture: right = +z, down = +x
Image.fromarray(im.astype(np.uint8).T).save('out/em-cut.webp',quality=82,method=6); corners=scene(np.array([[O3[0],CY,O3[2]],[O3[0]+H*VX2[0],CY,O3[2]+W*VX2[2]]]))
head['em']=dict(x=[float(corners[0,0]),float(corners[1,0])],y=[float(corners[0,1]),float(corners[1,1])]); print('em',im.T.shape,head['em'])
head['strip']=None
for k,v in head['points'].items(): head['points'][k]=np.round(np.asarray(v,float),4).tolist()
b=cellp.bounds; head['bounds']=[float(x) for x in b]; head['depth']=float(-M['membrane']['p'][:,2].min()); print(b,head['depth'])
os.makedirs('out/raw',exist_ok=True)
with open('out/raw/v.bin','wb') as fv, open('out/raw/i.bin','wb') as fi:
    for n,v,i in blobs: fv.write(v); fi.write(i)
head['order']=[n for n,_,_ in blobs]; json.dump(head,open('out/raw/head.json','w'),separators=(',',':'))
print('tris',sum(m['i'] for m in head['meshes'].values())//3, {k:m['i']//3 for k,m in head['meshes'].items() if m['i']>9000})
