# A small GLB writer: nodes with a name, place and parent; meshes with plain arrays; skins; names only for materials.
import numpy as np, json, struct
class Glb:
    def __init__(s): s.b=bytearray(); s.j=dict(asset=dict(version='2.0',generator='vrtor dino'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],accessors=[],bufferViews=[],materials=[],skins=[]); s.mats={}
    def acc(s,a,target=None,norm=False,mm=False):
        a=np.ascontiguousarray(a); ct={'f':5126,'H':5123,'I':5125,'B':5121,'h':5122,'b':5120}[a.dtype.char if a.dtype.char!='L' else 'I']
        while len(s.b)%4: s.b.append(0)
        o=len(s.b); s.b+=a.tobytes(); bv=dict(buffer=0,byteOffset=o,byteLength=a.nbytes)
        if target: bv['target']=target
        s.j['bufferViews'].append(bv); k=1 if a.ndim==1 else a.shape[1]; ty='MAT4' if k==16 else {1:'SCALAR',2:'VEC2',3:'VEC3',4:'VEC4'}[k]
        x=dict(bufferView=len(s.j['bufferViews'])-1,componentType=ct,count=len(a),type=ty)
        if norm: x['normalized']=True
        if mm: x['min']=a.min(0).tolist(); x['max']=a.max(0).tolist()
        s.j['accessors'].append(x); return len(s.j['accessors'])-1
    def mat(s,n):
        if n not in s.mats: s.j['materials'].append(dict(name=n,doubleSided=False)); s.mats[n]=len(s.j['materials'])-1
        return s.mats[n]
    def node(s,name,parent=None,t=None,**k):
        x=dict(name=name,**k)
        if t is not None: x['translation']=[float(q) for q in t]
        s.j['nodes'].append(x); i=len(s.j['nodes'])-1
        (s.j['scenes'][0]['nodes'] if parent is None else s.j['nodes'][parent].setdefault('children',[])).append(i); return i
    def mesh(s,name,V,F,mat,N=None,U=None,C=None,J=None,W=None):
        at=dict(POSITION=s.acc(V.astype('f4'),34962,mm=True))
        if N is not None: at['NORMAL']=s.acc(N.astype('f4'),34962)
        if U is not None: at['TEXCOORD_0']=s.acc(U.astype('f4'),34962)
        if C is not None: at['COLOR_0']=s.acc(np.clip(np.round(C*255),0,255).astype('u1'),34962,norm=True)
        if J is not None: at['JOINTS_0']=s.acc(J.astype('u1'),34962); at['WEIGHTS_0']=s.acc(W.astype('f4'),34962)
        idx=s.acc(F.astype('u4' if len(V)>65535 else 'u2').ravel(),34963); s.j['meshes'].append(dict(name=name,primitives=[dict(attributes=at,indices=idx,material=s.mat(mat))])); return len(s.j['meshes'])-1
    def skin(s,joints,pos):
        m=np.tile(np.eye(4,dtype='f4'),(len(pos),1,1)); m[:,3,:3]=-np.array(pos,'f4'); s.j['skins'].append(dict(joints=joints,inverseBindMatrices=s.acc(m.reshape(-1,16)),skeleton=joints[0])); return len(s.j['skins'])-1
    def save(s,p):
        s.j['buffers']=[dict(byteLength=len(s.b))]
        for k in('meshes','materials','skins'):
            if not s.j[k]: del s.j[k]
        js=json.dumps(s.j).encode(); js+=b' '*(-len(js)%4)
        while len(s.b)%4: s.b.append(0)
        open(p,'wb').write(struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(s.b))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(s.b),0x4E4942)+bytes(s.b))
def diffuse(V,F,label,nb,it):
    """Hard region labels to smooth bone weights: spread over the mesh surface. Returns the four strongest."""
    from scipy.sparse import coo_matrix, diags
    q,inv=np.unique(np.round(V*2e4).astype(int),axis=0,return_inverse=True); inv=inv.ravel(); T=inv[F]; n=len(q); lw=np.zeros(n,int); lw[inv]=label
    e=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); A=coo_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(n,n)).tocsr(); A.data[:]=1; A=diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
    W=np.eye(nb)[lw]; its=np.atleast_1d(it)
    for k in range(int(its.max())): W2=.5*W+.5*(A@W); W=W2
    W=W[inv]; o=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,o,1); w/=w.sum(1,keepdims=True); o[w<1e-4]=0; return o,w
