import numpy as np,json,struct,sys
def pack(path,v,n,uv,ao,f):
    lo=v.min(0);sp=(v.max(0)-lo);P=np.round((v-lo)/sp*65535).astype('<u2')
    P=np.c_[P,np.round(np.clip(ao,0,1)*65535).astype('<u2')]
    N=np.c_[np.round(np.clip(n,-1,1)*127).astype('i1'),np.zeros(len(n),'i1')]
    U=np.round(uv*65535).astype('<u2')
    h=json.dumps(dict(n=len(v),t=len(f),lo=lo.tolist(),span=sp.tolist())).encode();h+=b' '*((4-(len(h)+4)%4)%4)
    open(path,'wb').write(struct.pack('<I',len(h))+h+P.tobytes()+N.astype('i1').tobytes()+U.tobytes()+f.astype('<u4').tobytes())
