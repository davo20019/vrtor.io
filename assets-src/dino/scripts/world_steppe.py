# The mammoth steppe: dry grass to the horizon, dwarf shrubs, low hills with snow. The animal's frame, metres.
from worldlib import *
from PIL import Image, ImageFilter
rng=np.random.default_rng(20)
R='../raw/dino/ph/'
d=np.asarray(Image.open(R+'wild_rooibos_bush/textures/wild_rooibos_bush_diff_1k.jpg').convert('RGB')).astype(float); a=np.asarray(Image.open(R+'rooibos_alpha.png').resize((1024,1024))).astype(float); a=a/(257 if a.max()>300 else 1); a=a[...,0] if a.ndim>2 else a
d=d*[1.25,1.0,.75]; d[236:304,36:104]=255; a[236:304,36:104]=255; al=a[...,None]/255; out=d.copy(); done=al[...,0]>.6
for r in(2,5,12,30):
    p=np.asarray(Image.fromarray((d*al).clip(0,255).astype('u1')).filter(ImageFilter.GaussianBlur(r))).astype(float); q=np.asarray(Image.fromarray(a.clip(0,255).astype('u1')).filter(ImageFilter.GaussianBlur(r))).astype(float)/255; k=(~done)&(q>.03); out[k]=p[k]/q[k][:,None]; done|=k
out[~done]=(80,64,40); Image.fromarray(np.dstack([out,a]).clip(0,255).astype('u1')).save('steppe_plants.png')
def height(x,z):
    r=np.hypot(x,z); h=ss(10,40,r)*(fbm(x,z,22,4,3)-.5)*1.6; h+=ss(70,900,r)*(fbm(x,z,420,4,7)-.36)*95; th=np.arctan2(z,x); h+=ss(700,2600,r)*(150*np.clip(fbm(x,z,900,5,11)-.30,0,1)**1.2*2.2+ss(1800,3400,r)*70); h+=(fbm(x,z,1.6,3,8)-.5)*.10*ss(3,8,r); return h
def clear(x,z):
    k=np.ones_like(x); k[(abs(x)<1.1)&(z>-3)&(z<2.6)]=.35
    for px,pz,r in((5.6,6.2,1.1),(1.7,4.4,.9),(4.9,6.4,1.1),(2.9,3.6,.9),(4.6,6.6,.8)): k[np.hypot(x-px,z-pz)<r]=.12
    return k
g=Glb(); inst={}; wu=(70/1024,270/1024)
def tuft(name,n,wd,h0,h1,spread,seed):
    rg=np.random.default_rng(seed); b=B()
    for i in range(n):
        az=rg.uniform(0,6.28); r=spread*np.sqrt(rg.random()); o=np.array([np.cos(az),0,np.sin(az)]); H=rg.uniform(h0,h1); ln=rg.uniform(.12,.55)*H; p=o*r; mid=p+o*ln*.35+[0,H*.62,0]; tip=p+o*ln+[0,H*(1-.25*ln/H),0]; a2=az+rg.uniform(-1.2,1.2); sd=np.array([-np.sin(a2),0,np.cos(a2)]); w=wd*rg.uniform(.7,1.2); V=[p-sd*w/2,p+sd*w/2,mid-sd*w*.42,mid+sd*w*.42,tip]; t=rg.uniform(.75,1.1); c0=np.array([.17,.11,.045])*t; c1=np.array([.50,.335,.13])*t; c2=np.array([.82,.60,.27])*t; C=np.ones((5,4)); C[:2,:3]=c0; C[2:4,:3]=c1; C[4,:3]=c2; b.add(V,np.array([0,.9,0])+o*.35,[wu]*5,[(0,1,2),(1,3,2),(2,3,4)],C)
    V,N,U,C,F=b.arr(); g.node(name,mesh=g.mesh(name,V,F,'plant',N,U,C)); print(name,len(F))
tuft('grassA',17,.014,.20,.46,.16,1); tuft('grassB',17,.013,.16,.38,.19,2); tuft('grassC',10,.034,.24,.46,.34,3)
j=json.load(open(R+'wild_rooibos_bush/wild_rooibos_bush.gltf')); bb=open(R+'wild_rooibos_bush/wild_rooibos_bush.bin','rb').read()
def acc(i): a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]; return np.frombuffer(bb,{5126:'f4',5125:'u4',5123:'u2'}[a['componentType']],a['count']*k,bv.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,k).astype(float)
for mi,name in((4,'shrubA'),):
    b=B()
    for p in j['meshes'][mi]['primitives']: V=acc(p['attributes']['POSITION']); N=acc(p['attributes']['NORMAL'])*.5+[0,.7,0]; b.add(V,N,acc(p['attributes']['TEXCOORD_0'])%1.0001,acc(p['indices']).astype(int).reshape(-1,3),np.concatenate([np.repeat((.45+.55*ss(0,.5,V[:,1]))[:,None],3,1),np.ones((len(V),1))],1))
    V,N,U,C,F=b.arr(); g.node(name,mesh=g.mesh(name,V,F,'plant',N,U,C)); print(name,len(F),V.min(0).round(2),V.max(0).round(2))
V,N,F=polar(height,170,56,120,2.0); g.node('ground',mesh=g.mesh('ground',V,F,'ground',N,V[:,[0,2]]/50))
# ---- hills, out to 4 km: straw, scree and snow painted on
r=np.concatenate([[120,145],170*np.exp(np.linspace(0,np.log(4200/170),70))]); sg=200; A_=np.linspace(0,2*np.pi,sg,endpoint=False); X=(r[:,None]*np.cos(A_)).ravel(); Z=(r[:,None]*np.sin(A_)).ravel(); Y=height(X,Z); Y[:2*sg]-=1.2; V=np.stack([X,Y,Z],1); F=[]
for i in range(len(r)-1):
    for q in range(sg): a0=i*sg+q; b0=i*sg+(q+1)%sg; F+=[(a0,b0,a0+sg),(b0,b0+sg,a0+sg)]
F=np.array(F); n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); 
if n[:,1].mean()<0: F=F[:,::-1]; n=-n
N=np.zeros_like(V); [np.add.at(N,F[:,k],n) for k in range(3)]; N/=np.linalg.norm(N,axis=1)[:,None]
sn=ss(.48,.64,fbm(X,Z,260,5,31)+.0032*(Y-30)-.35*(1-N[:,1])*6*0); st=np.array([.40,.31,.17]); st2=np.array([.30,.25,.16]); m=fbm(X,Z,120,3,5)[:,None]; col=st*(1-m)+st2*m; col=col*(1-sn[:,None])+np.array([.80,.83,.87])*sn[:,None]; C=np.ones((len(V),4)); C[:,:3]=col; g.node('hills',mesh=g.mesh('hills',V,F,'hills',N,V[:,[0,2]]/60,C)); print('hills',len(F),Y.min(),Y.max())
def put(name,x,z,s,dy=0): inst.setdefault(name,[]).extend(rows(x,height(x,z)+dy,z,rng.uniform(0,6.28,len(x)),s,rng.uniform(.72,1.15,len(x))))
pt=lambda x,z:.25+.75*ss(.38,.56,fbm(x,z,3.2,3,21))
def size(x,z): return rng.uniform(.7,1.15,len(x))*np.where((abs(x)<1.1)&(z>-3)&(z<2.4),.55,1)
x,z=scatter(rng,14000,disc(rng,0,12),lambda x,z:clear(x,z)*pt(x,z),.215); h=len(x)//2; put('grassA',x[:h],z[:h],size(x[:h],z[:h])); put('grassB',x[h:],z[h:],size(x[h:],z[h:])); print('near',len(x))
x,z=scatter(rng,9000,disc(rng,11.5,46),lambda x,z:pt(x,z)*np.clip(1.25-np.hypot(x,z)/60,.2,1),.5); put('grassC',x,z,rng.uniform(.8,1.3,len(x))); print('far',len(x))
x,z=scatter(rng,500,disc(rng,4.5,60),lambda x,z:(clear(x,z)>.9)*ss(.5,.62,fbm(x,z,11,2,9))*(~((abs(x)<2)&(z<6))),1.6); o=np.argsort(np.hypot(x,z))[:38]; x,z=x[o],z[o]; put('shrubA',x,z,rng.uniform(.8,1.6,len(x))); print('shrubs',len(x))
g.save('steppe.glb'); json.dump(inst,open('steppe.json','w'),separators=(',',':')); xs=np.linspace(-24,24,193); X,Z=np.meshgrid(xs,xs); json.dump(height(X,Z).round(3).tolist(),open('steppe_h.json','w')); print({k:len(v) for k,v in inst.items()})
