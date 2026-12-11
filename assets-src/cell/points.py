import sys; sys.path.insert(0,'tools')
import n5
from n5 import *; import concurrent.futures as cf, itertools, scipy.ndimage as nd
ds='jrc_macrophage-2'
# s1 voxels (8,8,6.72 nm); the kept half of the cell
LO=(1000,320,560); HI=(4240,860,5040)
def blocks(label,s,f,lo=LO,hi=HI):
    p=f'{ds}/{ds}.n5/labels/{label}/s{s}'; a=attrs(p); bs=a['blockSize']; dt=np.dtype(a['dataType']).newbyteorder('>')
    def get(b):
        r=S.get(f'{B}/{p}/'+'/'.join(map(str,b)),timeout=180)
        if r.status_code in(403,404): return None
        d=r.content; mode,n=struct.unpack('>HH',d[:4]); sz=struct.unpack('>III',d[4:16]); raw=gzip.decompress(d[16+(4 if mode==1 else 0):])
        return f(np.frombuffer(raw,dt).reshape(sz[::-1]),[b[i]*bs[i] for i in range(3)])
    rng=[range(lo[i]//bs[i],(hi[i]-1)//bs[i]+1) for i in range(3)]
    with cf.ThreadPoolExecutor(10) as ex: return [x for x in ex.map(get,itertools.product(*rng)) if x is not None and len(x)]
def pts(v,o):
    z,y,x=np.nonzero(v)
    if not len(z): return []
    return np.column_stack([x+o[0],y+o[1],z+o[2],v[z,y,x].astype(np.int64)]).astype(np.int64)
def cents(v,o):
    z,y,x=np.nonzero(v)
    if not len(z): return []
    idv=v[z,y,x].astype(np.int64); u,inv=np.unique(idv,return_inverse=True); n=np.bincount(inv)
    return np.column_stack([np.bincount(inv,x)/n+o[0],np.bincount(inv,y)/n+o[1],np.bincount(inv,z)/n+o[2],n])
out={}
out['mt']=np.concatenate(blocks('mt-out_seg',1,pts)); print('mt',out['mt'].shape,len(np.unique(out['mt'][:,3])))
out['cent']=np.concatenate(blocks('cent_seg',1,pts)); print('cent',out['cent'].shape)
out['np']=np.concatenate(blocks('np_seg',1,cents)); print('np',out['np'].shape)
out['ribo']=np.concatenate(blocks('ribo_seg',1,cents)).astype(np.float32); print('ribo',out['ribo'].shape)
np.savez_compressed('vol/points.npz',**out)
