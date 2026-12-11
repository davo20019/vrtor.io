import sys; sys.path.insert(0,'tools')
src=open('tools/extract.py').read().split('M={}; O3')[0]; exec(src)
G=nd.gaussian_filter
D=pickle.load(open('vol/meshes.pkl','rb')); M=D['M']
p=M['golgi']['p']; print(p.min(0),p.max(0)); lo_,hi_=np.percentile(p,[1,99],axis=0)
# scene box -> s1 voxels
def s1(q): nm=-np.asarray(q)/S; return [(nm[1]+CX)/8,(nm[2]+CY)/8,(nm[0]+CZ)/6.72]
a,b=s1(lo_),s1(hi_); lo=[int(min(x,y))-40 for x,y in zip(a,b)]; hi=[int(max(x,y))+40 for x,y in zip(a,b)]; lo[1]=CUT*4; print(lo,hi)
v=load(ds,'golgi_seg',1,lo,hi)[0]>0; log(v.shape,v.sum())
d=nd.zoom(v[::2,::2,::2].astype(np.uint8),1,order=0)>0; l,n=nd.label(d); c=np.bincount(l.ravel()); c[0]=0; keep=(c>2500)[l]; keep=np.repeat(np.repeat(np.repeat(keep,2,0),2,1),2,2)[:v.shape[0],:v.shape[1],:v.shape[2]]; k=np.zeros_like(v); k[:keep.shape[0],:keep.shape[1],:keep.shape[2]]=keep; v&=k
V1=VX3/4; m=mesh(G(v.astype(np.float32),.9),V1,np.array([lo[2],lo[1],lo[0]])*V1,None,level=.5,sm=3); p,f=m['p'],m['f'].astype(np.int32); log(len(f))
for t in (1000000,300000,90000): p,f=fs.simplify(p,f,target_count=t,agg=3); f=f.astype(np.int32)
M['golgi']=dict(p=p,f=f,n=p); log(len(f)); pickle.dump(D,open('vol/meshes.pkl','wb'))
