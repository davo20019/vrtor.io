import numpy as np, fast_simplification as fs
d=np.load('raw_mm.npz');X=d['v'].astype(float);F=d['f']
up=np.array([-.1975,-.2053,.958]);up/=np.linalg.norm(up)
bk=np.array([-0.0942,-0.9674,-0.2351]);fr=-(bk-up*(bk@up));fr/=np.linalg.norm(fr)
# app frame of the statue: +z = the way it faces, +y up, +x = LEFT-handed right (x = y cross z in LH => right of someone facing +z)
# in right-handed source, right of someone facing fr with up: fr x up
rt=np.cross(fr,up)
Y=np.stack([X@rt,X@up,X@fr],1)/1000
print(Y.min(0),Y.max(0))
# components: drop small loose bits
F=F.copy()
Y[:,0]-=np.median(Y[(Y[:,1]>Y[:,1].min()+3),0]); 
Y[:,1]-=Y[:,1].min(); 
np.savez('statue_hi.npz',v=Y.astype(np.float32),f=F[:,::-1].astype(np.int32))
v,f=fs.simplify(Y.astype(np.float32),F[:,::-1].astype(np.int32),target_count=400000,agg=3)
np.savez('statue_400k.npz',v=v,f=f);print(v.shape,f.shape,v.min(0),v.max(0))
