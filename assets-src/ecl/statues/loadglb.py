import struct,json,numpy as np
def load(p):
    d=open(p,'rb').read(); n=struct.unpack('<I',d[12:16])[0]; j=json.loads(d[20:20+n]); b=d[28+n:]
    def acc(i):
        a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];o=v.get('byteOffset',0)+a.get('byteOffset',0)
        c={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']];t={5125:'<u4',5123:'<u2',5126:'<f4'}[a['componentType']]
        return np.frombuffer(b,t,a['count']*c,o).reshape(-1,c)
    V=[];F=[];k=0
    def walk(i,M):
        global_=M
        nd=j['nodes'][i]
        L=np.array(nd['matrix']).reshape(4,4).T if 'matrix' in nd else np.eye(4)
        M=M@L
        nonlocal k
        if 'mesh' in nd:
            for p in j['meshes'][nd['mesh']]['primitives']:
                v=acc(p['attributes']['POSITION']).astype(np.float64); f=acc(p['indices']).reshape(-1,3).astype(np.int64)
                V.append(v@M[:3,:3].T+M[:3,3]);F.append(f+k);k+=len(v)
        for c in nd.get('children',[]):walk(c,M)
    walk(0,np.eye(4))
    return np.concatenate(V),np.concatenate(F),j
