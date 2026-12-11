# Hell Creek: a clearing by a slow creek. Everything in the animal's frame (x its left, y up, z ahead), metres.
from worldlib import *
rng=np.random.default_rng(66)
E_=np.array([-.64,-.77])   # from where the visitor stands, past the animal
def creek(x,z): u=x*E_[0]+z*E_[1]; v=-x*E_[1]+z*E_[0]; return u-(14.5+3.2*np.sin(v*.07+.6)+1.2*np.sin(v*.19))
def height(x,z):
    r=np.hypot(x,z); h=ss(11,30,r)*(fbm(x,z,14,4,3)-.42)*2.2+ss(30,130,r)*5*fbm(x,z,60,3,5); h+=(fbm(x,z,2.2,3,8)-.5)*.16*ss(4.5,9,r); d=abs(creek(x,z)); bed=1-ss(2.2,6.5,d); return np.maximum(h,-.16)*(1-bed)-bed*.85
def clear(x,z):  # 1 where plants may grow
    k=np.ones_like(x); k[(abs(x)<2.0)&(z>-17)&(z<5.2)]=0
    for px,pz,r in((5.6,6.6,2.2),(1.9,5.2,1.0),(3.4,2.9,1.0),(5.0,7.4,1.6),(2.9,1.4,.9),(4.2,10.5,2)): k[np.hypot(x-px,z-pz)<r]=0
    k[abs(creek(x,z))<4.3]=0; return k
g=Glb(); inst={}
A=lambda u0,v0,u1,v1:(u0/2048,v0/2048,u1/2048,v1/2048)
# ---- ferns, from Poly Haven's fern_02
j=json.load(open('../raw/dino/ph/fern_02/fern_02.gltf')); bb=open('../raw/dino/ph/fern_02/fern_02.bin','rb').read()
def acc(i): a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]; return np.frombuffer(bb,{5126:'f4',5125:'u4',5123:'u2'}[a['componentType']],a['count']*k,bv.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,k).astype(float)
def fern(mi,name):
    p=j['meshes'][mi]['primitives'][0]; V=acc(p['attributes']['POSITION']); N=acc(p['attributes']['NORMAL']); U=acc(p['attributes']['TEXCOORD_0'])/2; F=acc(p['indices']).astype(int).reshape(-1,3); N=N*.4+[0,.9,0]; N/=np.linalg.norm(N,axis=1)[:,None]; r=np.hypot(V[:,0],V[:,2]); C=np.ones((len(V),4)); C[:,:3]=(.38+.62*ss(0,.4,np.maximum(r,V[:,1])))[:,None]; print(name,V.min(0).round(2),V.max(0).round(2),len(F)); g.node(name,mesh=g.mesh(name,V,F,'plant',N,U,C))
fern(2,'fernB'); fern(0,'fernA')
b=B()
for i in range(15):
    az=i*2.399+rng.normal(0,.2); el=rng.uniform(.5,1.15); L=rng.uniform(.30,.46); o=np.array([np.cos(az),0,np.sin(az)]); sd=np.array([-np.sin(az),0,np.cos(az)]); t=np.linspace(0,1,4)[:,None]; P=o*L*t*np.cos(el*.6)+np.array([0,1,0])*(L*np.sin(el)*t*1.15-L*.55*t*t*(1.4-el)); box=[A(84,112,242,978),A(316,19,466,782),A(726,108,866,922)][i%3]; b.strip(P,sd,.135,box,o*.35+[0,.9,0],(.4,.4,.36,1),(1,1,.95,1))
V,N,U,C,F=b.arr(); g.node('fernC',mesh=g.mesh('fernC',V,F,'plant',N,U,C)); print('fernC',len(F))
# ---- fan palms
b=B(); n=11
for i in range(n):
    az=i*2.399+rng.normal(0,.2); lean=.35+.75*(i/n); L=1.25-.35*(i/n); d=np.array([np.cos(az)*np.sin(lean),np.cos(lean),np.sin(az)*np.sin(lean)]); side=np.array([-np.sin(az),0,np.cos(az)]); top=d*L; st=np.stack([d*L*t+np.array([0,-.10*t*t,0]) for t in(0,.5,1)]); top=st[-1]; b.strip(st,side,[.035,.03,.025],A(1540,1030,1600,1130),[0,1,0],(.5,.55,.4,1),(.8,.85,.7,1))
    out=np.array([np.cos(az),0,np.sin(az)]); dd=out*.92+np.array([0,.32-.5*(i/n),0]); dd/=np.linalg.norm(dd); up=np.cross(side,dd); up*=np.sign(up[1]+1e-6); S=.72
    G=5; U_,V_=np.meshgrid(np.linspace(-1,1,G),np.linspace(-.65,1.35,G)); P=top+(side*U_[...,None]+dd*(V_[...,None]))*S*1.0+up*(-.10*U_**2-.16*np.clip(V_,0,2)**2)[...,None]*S; uv=np.stack([(512+U_*512)/2048,(1024+690-V_*512)/2048],-1); q=[]
    for a in range(G-1):
        for c in range(G-1): k=a*G+c; q+=[(k,k+1,k+G),(k+1,k+G+1,k+G)]
    b.add(P.reshape(-1,3),up*.6+np.array([0,.6,0]),uv.reshape(-1,2),q,(.95,.95,.9,1) if i<7 else (.78,.8,.7,1))
V,N,U,C,F=b.arr(); V[:,1]+=.0; g.node('palm',mesh=g.mesh('palm',V,F,'plant',N,U,C)); print('palm',len(F))
# ---- horsetails
b=B()
for i in range(11):
    a=rng.uniform(0,6.28); r=.34*np.sqrt(rng.random()); H=rng.uniform(.7,1.5); p0=np.array([r*np.cos(a),0,r*np.sin(a)]); ln=np.array([rng.normal(0,.10),1,rng.normal(0,.10)])*H; b.tube(np.stack([p0,p0+ln*.55,p0+ln]),[.017,.014,.004],4,A(1536,1030,1640,2040),c0=(.6,.65,.55,1),c1=(1,1.0,.9,1))
V,N,U,C,F=b.arr(); g.node('horsetail',mesh=g.mesh('horsetail',V,F,'plant',N,U,C)); print('horsetail',len(F))
# ---- broadleaf bush
b=B()
for i in range(58):
    a=rng.uniform(0,6.28); e=np.arccos(rng.uniform(-.35,1)); o=np.array([np.sin(e)*np.cos(a),np.cos(e)*.85,np.sin(e)*np.sin(a)]); rr=rng.uniform(.5,.86); c=o*[rr*.95,rr*.85,rr*.95]+[0,.72,0]; d=o*.8+rng.normal(0,.35,3)+[0,.25,0]; d/=np.linalg.norm(d); sd=np.cross(d,o+rng.normal(0,.3,3)); sd/=np.linalg.norm(sd); S=.72; sh=.34+.66*ss(.45,.9,rr)*ss(-.1,.9,c[1]); b.strip(np.stack([c-d*S*.25,c+d*S*.45+[0,-.0,0],c+d*S+[0,-.08,0]]),sd,S*.6,A(1026,1030,1534,2044),o*.7+[0,.5,0],(sh*.7,sh*.72,sh*.7,1),(sh,sh,sh*.95,1))
b.tube([[0,-.1,0],[.04,.8,.02]],[.07,.04],5,A(1792,1024,2047,1400),c0=(.5,.5,.5,1),c1=(.4,.4,.4,1))
V,N,U,C,F=b.arr(); g.node('bush',mesh=g.mesh('bush',V,F,'plant',N,U,C)); print('bush',len(F))
# ---- dawn redwoods: near and far
def redwood(name,nb,two,sides,rings,seed):
    rg=np.random.default_rng(seed); b=B(); H=20.; ys=np.linspace(0,1,rings)**1.4*H; lob=lambda t,a:1+.20*np.exp(-t*9)*np.sin(a*5+1)+.06*np.sin(a*9); b.tube(np.stack([.12*np.sin(ys*.3),ys-.3,.1*np.cos(ys*.27)],1),.46*(1-ys/H*.94)+.42*np.exp(-ys/.9),sides,A(1794,1026,2046,2046),2,(.55,.5,.48,1),(.8,.75,.7,1),lob)
    for i in range(nb):
        t=(i+.5)/nb; y=2.6+t**.9*17.2; az=i*2.399+rg.normal(0,.3); L=(5.0*(1-t)**.75+.8)*rg.uniform(.75,1.1); el=.12+.55*t+rg.normal(0,.08); out=np.array([np.cos(az),0,np.sin(az)]); sd=np.array([-np.sin(az),0,np.cos(az)]); o=np.array([.12*np.sin(y*.3),y,.1*np.cos(y*.27)]); P=np.stack([o+out*.12,o+out*L*.5+[0,L*.5*np.tan(el)*.9,0],o+out*L+[0,L*np.tan(el)*.55-.12*L,0]]); u=1026+512*(i%2); box=A(u,4,u+508,1020); sh=.5+.5*t; n=np.array([0,.8,0])+out*.5; w=L*(.62 if two else .95); c0=(sh*.45,sh*.45,sh*.45,1); c1=(sh*1.05,sh*1.05,sh,1)
        ph=rg.uniform(.45,.8); up_=np.cross(sd,out); up_*=np.sign(up_[1]+1e-9); P[2]-=[0,.10*L,0]
        for sg in((-1,1) if two else (1 if i%2 else -1,)): b.strip(P+[0,0,0],sd*np.cos(ph)+np.array([0,sg*np.sin(ph),0]),w,box,n,c0,c1)
        if two and t<.8: P2=(P+P[0])/2+sd*L*.22*(1 if i%2 else -1); b.strip(P2+[0,-.12,0],sd*.7+np.array([0,-.7,0]),w*.75,box,n,c0,c1)
    V,N,U,C,F=b.arr(); g.node(name,mesh=g.mesh(name,V,F,'plant',N,U,C)); print(name,len(F))
redwood('tree',96,True,10,9,1); redwood('treeFar',64,False,5,4,2)
# ---- ground
V,N,F=polar(height,150,58,120,2.0); g.node('ground',mesh=g.mesh('ground',V,F,'ground',N,V[:,[0,2]]/50)); print('ground',len(F))
# ---- where things grow
def put(name,x,z,s,dy=0): inst.setdefault(name,[]).extend(rows(x,height(x,z)+dy,z,rng.uniform(0,6.28,len(x)),s,rng.uniform(.72,1.1,len(x))))
open_=lambda x,z:1-((x>0)&(abs(z-.07*x)<9.5+.02*x)&(x<72)).astype(float)
patch=lambda x,z:ss(.42,.6,fbm(x,z,5,3,21))
x,z=scatter(rng,2600,disc(rng,2.2,13),lambda x,z:clear(x,z)*patch(x,z)*.9,.62); 
o=np.argsort(np.minimum(np.hypot(x-5.6,z-6.6),np.hypot(x-2.4,z-3.4))); x,z=x[o],z[o]; put('fernB',x[:38],z[:38],rng.uniform(.8,1.6,38)); put('fernC',x[38:],z[38:],rng.uniform(.85,1.7,len(x)-38)); print('fern',len(x))
x,z=scatter(rng,900,disc(rng,12,28),lambda x,z:clear(x,z)*patch(x,z),1.3); put('fernC',x,z,rng.uniform(1.3,2.4,len(x))); print('+',len(x))
x,z=scatter(rng,120,disc(rng,3.5,12),lambda x,z:clear(x,z)*patch(x,z)*.5,2.0); put('fernA',x[:16],z[:16],rng.uniform(1.0,1.7,len(x[:16])))
x,z=scatter(rng,300,disc(rng,8.5,30),lambda x,z:clear(x,z)*ss(.45,.65,fbm(x,z,9,2,31))*(1-.8*((x>2)&(z>2)&(np.hypot(x,z)<14))),1.9); put('palm',x,z,rng.uniform(.8,1.5,len(x))); print('palm',len(x))
x,z=scatter(rng,5000,disc(rng,8,40),lambda x,z:((abs(creek(x,z))>3.6)&(abs(creek(x,z))<5.6)).astype(float)*ss(.4,.55,fbm(x,z,6,2,41)),.55); put('horsetail',x[:150],z[:150],rng.uniform(.8,1.5,len(x[:150])),-.05); print('horsetail',len(x))
x,z=scatter(rng,900,disc(rng,13,62),lambda x,z:clear(x,z)*open_(x,z)*(.25+.75*ss(14,30,np.hypot(x,z))),2.6); x,z=x[:260],z[:260]; put('bush',x,z,rng.uniform(1.0,3.2,len(x)),-.1); print('bush',len(x))
x,z=scatter(rng,60,disc(rng,17,40),lambda x,z:clear(x,z)*open_(x,z),6.5); put('tree',x[:17],z[:17],rng.uniform(.75,1.2,len(x[:17])),-.1); tx,tz=x[:17],z[:17]
x,z=scatter(rng,700,disc(rng,34,125),lambda x,z:clear(x,z)*open_(x,z),4.6); put('treeFar',x[:190],z[:190],rng.uniform(.75,1.35,len(x[:190])),-.2); print('far',len(x))
g.save('creek.glb'); json.dump(inst,open('creek.json','w'),separators=(',',':')); print({k:len(v) for k,v in inst.items()})
xs=np.linspace(-24,24,193); X,Z=np.meshgrid(xs,xs); json.dump(height(X,Z).round(3).tolist(),open('creek_h.json','w'))
