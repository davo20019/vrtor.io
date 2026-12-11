import sys; sys.path.insert(0,'tools')
src=open('tools/extract.py').read().split('M={}; O3')[0]; exec(src); import gc
G=nd.gaussian_filter
def big(m,minv):
    lab,n=nd.label(m); c=np.bincount(lab.ravel()); c[0]=0; return (c>=minv)[lab]
D=pickle.load(open('vol/meshes.pkl','rb')); M=D['M']
DEEP=60 # s3 voxels behind the cut (1.9 um): nothing of the ER further back is seen
lo2=[L3[0]*2,CUT*2,L3[2]*2]; hi2=[H3[0]*2,(CUT+DEEP)*2,H3[2]*2]; O2=org(lo2,2)
er=load(ds,'er_seg',2,lo2,hi2)[0]>0; s2=np.repeat(np.repeat(np.repeat(solid[:,CUT:CUT+DEEP],2,0),2,1),2,2); er&=s2[:er.shape[0],:er.shape[1],:er.shape[2]]; er=big(er,3000); log(er.sum())
r=mesh(G(er.astype(np.float32),1.15),VX2,O2,None,level=.36,sm=5); log('raw',len(r['f']))
p,f=r['p'],r['f'].astype(np.int32)
for t in (3000000,900000,250000): p,f=fs.simplify(p,f,target_count=t,agg=3); f=f.astype(np.int32); log(t,len(f))
M['er']=dict(p=p,f=f,n=p)
O3=org(L3,3)
inner=nd.distance_transform_edt(solid,sampling=VX3)>150; sh=solid&~inner; sh[:,:CUT]=False; sh=big(sh,60000)
m=mesh(G(sh.astype(np.float32),.7)*(np.arange(sh.shape[1])>=CUT)[None,:,None],VX3,O3,None,sm=4); p,f=m['p'],m['f'].astype(np.int32)
for t in (400000,80000): p,f=fs.simplify(p,f,target_count=t,agg=3); f=f.astype(np.int32)
M['membrane']=dict(p=p,f=f,n=p); log('membrane',len(f))
pickle.dump(D,open('vol/meshes.pkl','wb'))
