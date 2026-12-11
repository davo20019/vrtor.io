import sys, gzip, struct, json, itertools, concurrent.futures as cf, requests, numpy as np
B='https://janelia-cosem-datasets.s3.amazonaws.com'
S=requests.Session()
S.mount('https://',requests.adapters.HTTPAdapter(pool_maxsize=32,max_retries=4))
def attrs(p): return S.get(f'{B}/{p}/attributes.json',timeout=30).json()
def load(ds,label,s,lo=None,hi=None):
    """array [z,y,x] of label at scale s, box lo..hi in (x,y,z) voxels of that scale; and voxel nm (x,y,z)"""
    p=f'{ds}/{ds}.n5/labels/{label}/s{s}'; a=attrs(p)
    dim=a['dimensions']; bs=a['blockSize']; dt=np.dtype(a['dataType']).newbyteorder('>')
    lo=[0,0,0] if lo is None else [max(0,int(v)) for v in lo]; hi=dim if hi is None else [min(d,int(v)) for d,v in zip(dim,hi)]
    out=np.zeros([hi[2]-lo[2],hi[1]-lo[1],hi[0]-lo[0]],dtype=a['dataType'])
    def get(b):
        r=S.get(f'{B}/{p}/'+'/'.join(map(str,b)),timeout=120)
        if r.status_code in (403,404): return
        r.raise_for_status(); d=r.content
        mode,nd=struct.unpack('>HH',d[:4]); sz=struct.unpack('>'+'I'*nd,d[4:4+4*nd]); off=4+4*nd+(4 if mode==1 else 0)
        c=a['compression']; raw=gzip.decompress(d[off:]) if c['type']=='gzip' else d[off:]
        v=np.frombuffer(raw,dt).reshape(sz[::-1])
        o=[b[i]*bs[i] for i in range(3)]
        sl=[];sv=[]
        for i in range(3):
            s0=max(lo[i],o[i]);s1=min(hi[i],o[i]+sz[i])
            if s1<=s0: return
            sl.append(slice(s0-lo[i],s1-lo[i])); sv.append(slice(s0-o[i],s1-o[i]))
        out[sl[2],sl[1],sl[0]]=v[sv[2],sv[1],sv[0]]
    rng=[range(lo[i]//bs[i],(hi[i]-1)//bs[i]+1) for i in range(3)]
    with cf.ThreadPoolExecutor(24) as ex: list(ex.map(get,itertools.product(*rng)))
    return out,np.array(a['pixelResolution']['dimensions'])
