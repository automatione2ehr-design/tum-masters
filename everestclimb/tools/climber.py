# Builds climber.bin from the CC0 MakeHuman base mesh. usage: climber.py MPFB2_DATA OUT
import sys,json,gzip,struct,numpy as np,scipy.sparse as sp,trimesh
D,OUT=sys.argv[1],sys.argv[2]
rng=np.random.default_rng(4)
L=[l.split() for l in open(D+'/3dobjs/base.obj')]
V=np.array([list(map(float,x[1:4])) for x in L if x and x[0]=='v'])
def target(n,w=1):
    for l in gzip.open(f'{D}/targets/{n}.target.gz','rt'):
        q=l.split()
        if q and q[0]!='#':V[int(q[0])]+=w*np.array([float(a) for a in q[1:4]])
target('macrodetails/caucasian-male-young',.8);target('macrodetails/caucasian-male-old',.2)
target('macrodetails/universal-male-young-averagemuscle-averageweight')
lo=V[:13380,1].min();S=1.8/(V[:13380,1].max()-lo)
V=(V-[0,lo,0])*S;V[:,0]*=-1            # game space is left handed, left is -x
F=[];jg={};c=None
for x in L:
    if not x:continue
    if x[0]=='g':c=x[1]
    if x[0]=='f':
        f=[int(a.split('/')[0])-1 for a in x[1:]]
        if c=='body':F.append(f if len(f)==4 else f+[f[2]])
        elif c.startswith('joint'):jg.setdefault(c[6:],set()).update(f)
F=np.array(F)[:,::-1]                 # mirrored, so flip the winding
F=np.where((F[:,:1]==F[:,1:2]),F[:,[1,2,3,3]],F)
J={k:V[list(s)].mean(0) for k,s in jg.items()}
BONES=['pelvis','belly','chest','neck','head','pack']+[s+b for s in 'LR' for b in ('clav','arm','fore','hand','thigh','shin','foot','toe')]+['axeR','axeL']
B={b:i for i,b in enumerate(BONES)}
def owner(n):
    b=n.split('.')[0];s=n[-1] if n[-2:] in('.L','.R') else ''
    for keys,o in ((('root','pelvis','spine05'),'pelvis'),(('spine04','spine03'),'belly'),(('spine02','spine01','breast'),'chest'),(('neck',),'neck')):
        if b.startswith(keys):return o
    for keys,o in ((('clavicle','shoulder01'),'clav'),(('upperarm',),'arm'),(('lowerarm',),'fore'),(('wrist','metacarpal','finger'),'hand'),(('upperleg',),'thigh'),(('lowerleg',),'shin'),(('foot',),'foot'),(('toe',),'toe')):
        if b.startswith(keys):return s+o
    return 'head'
raw=json.load(open(D+'/rigs/standard/weights.default.json'))['weights']
W=np.zeros((len(V),len(BONES)));FW={}
for n,l in raw.items():
    if not l:continue
    a=np.array(l);W[a[:,0].astype(int),B[owner(n)]]+=a[:,1]
    if n.startswith('finger'):FW[n]=(a[:,0].astype(int),a[:,1])
W/=np.maximum(1e-9,W.sum(1,keepdims=True))

# --- close both hands around a shaft by posing the finger chain -------------
def rot(axis,a):
    x,y,z=axis/np.linalg.norm(axis);K=np.array([[0,-z,y],[z,0,-x],[-y,x,0]])
    return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
grips={}
for s,j in (('L','l-'),('R','r-')):
    knuck=J[j+'finger-2-1']-J[j+'finger-5-1'];knuck/=np.linalg.norm(knuck)
    fwd=J[j+'finger-3-1']-J[j+'hand'];fwd/=np.linalg.norm(fwd)
    palm=np.cross(fwd,knuck);palm/=np.linalg.norm(palm)      # out of the palm or the back
    thumb=J[j+'finger-1-3']-J[j+'hand-2']
    if palm@thumb<0:palm=-palm
    X=np.zeros((13380,4,4));w=np.zeros(13380)
    hold=(J[j+'finger-2-1']+J[j+'finger-5-1'])/2+palm*.034-fwd*.012
    # Bend each finger so its bones lie tangent to a circle round the shaft.
    def wrap_(f,r=.0245):
        flat_=lambda q:np.array([q@fwd,q@palm])
        P=[flat_(J[f'{j}finger-{f}-{k}']) for k in(1,2,3,4)];L=[np.linalg.norm(P[k+1]-P[k]) for k in range(3)]
        rest=[np.arctan2(*(P[k+1]-P[k])[::-1]) for k in range(3)]
        c=flat_(hold)-P[0];d=np.linalg.norm(c);q=min(r,d*.97)
        want=[np.arctan2(c[1],c[0])-np.arcsin(q/d)];left=L[0]-np.sqrt(d*d-q*q)
        for k in(1,2):
            turn_=np.clip(2*np.arctan(max(left,0)/r),.35,1.7);want.append(want[-1]+turn_);left=L[k]-max(left,0)
        ang=[want[k]-rest[k] for k in range(3)];return [ang[0],ang[1]-ang[0],ang[2]-ang[1]]
    for f in range(1,6):
        M=np.eye(4)
        for k in range(1,4):
            p=J[f'{j}finger-{f}-{k}']
            if f>1:
                axis=np.cross(fwd,palm);ang=wrap_(f)[k-1]
            else:
                axis=np.cross(J[j+'finger-1-3']-J[j+'finger-1-1'],palm+.9*fwd-.5*knuck);ang=[.42,.62,.55][k-1]
            R=np.eye(4);R[:3,:3]=rot(axis,ang);R[:3,3]=p-R[:3,:3]@p
            M=M@R
            i,a=FW[f'finger{f}-{k}.{s}'];a=a[i<13380];i=i[i<13380];X[i]+=a[:,None,None]*M;w[i]+=a
    i=np.where(w>0)[0]
    X[i]+=(1-w[i])[:,None,None]*np.eye(4)
    V[i]=np.einsum('nij,nj->ni',X[i][:,:3,:3],V[i])+X[i][:,:3,3]
    mid=(J[j+'finger-2-1']+J[j+'finger-5-1'])/2
    grips[s]=dict(point=hold,axis=knuck,fwd=fwd,palm=palm)

# --- mesh helpers -----------------------------------------------------------
parts=[]   # v,f(tri),w,color(rgb 0..1),mat,uv
def tri(q):
    t=np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]]);return t[(t[:,0]!=t[:,1])&(t[:,1]!=t[:,2])&(t[:,0]!=t[:,2])]
def normals(v,f):
    t=tri(f) if f.shape[1]==4 else f
    n=np.zeros_like(v);c=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]])
    for k in range(3):np.add.at(n,t[:,k],c)
    return n/np.maximum(1e-12,np.linalg.norm(n,axis=1,keepdims=True))
def take(mask):
    f=F[mask];u,inv=np.unique(f,return_inverse=True)
    return V[u].copy(),inv.reshape(f.shape),W[u].copy(),u
def edges(f):
    e=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,3]],f[:,[3,0]]]);e=np.sort(e[e[:,0]!=e[:,1]],1)
    return np.unique(e,axis=0,return_counts=True)
def smooth(x,f,n,lam=.5,pin=None,taubin=False):
    e,_=edges(f);m=len(x);A=sp.coo_matrix((np.ones(2*len(e)),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(m,m)).tocsr()
    A=sp.diags(1/np.maximum(1,np.asarray(A.sum(1)).ravel()))@A
    for i in range(n):
        for l in ((lam,-lam*1.04) if taubin else (lam,)):
            y=x+l*(A@x-x)
            if pin is not None:y[pin]=x[pin]
            x=y
    return x
def refine(v,f,w):                      # one Catmull-Clark step
    e,cnt=edges(f);m=len(v);key={tuple(a):m+i for i,a in enumerate(e)}
    fc=m+len(e)
    x=np.c_[v,w];fp=x[f].mean(1)
    fe=np.zeros((len(e),x.shape[1]));new=[]
    for i,q in enumerate(f):
        ids=[]
        for k in range(4):
            a,b=q[k],q[(k+1)%4]
            ids.append(None if a==b else key[(min(a,b),max(a,b))])
        for d in ids:
            if d is not None:fe[d-m]+=fp[i]
        for k in range(4):
            a=ids[k-1];b=ids[k]
            if b is None:continue
            if a is None:a=ids[k-2]
            new.append((q[k],b,fc+i,a))
    mid=(x[e[:,0]]+x[e[:,1]])/2
    ep=np.where((cnt==2)[:,None],mid/2+fe/4,mid)
    q=np.zeros_like(x);n=np.zeros(m);r=np.zeros_like(x);bq=np.zeros_like(x);bn=np.zeros(m)
    for k in range(4):np.add.at(q,f[:,k],fp);np.add.at(n,f[:,k],1)
    val=np.zeros(m)
    for k in (0,1):
        np.add.at(r,e[:,k],mid);np.add.at(val,e[:,k],1)
        o=cnt==1;np.add.at(bq,e[o,k],mid[o]);np.add.at(bn,e[o,k],1)
    nn=np.maximum(1,n)[:,None]
    vp=(q/nn+2*r/np.maximum(1,val)[:,None]+(nn-3)*x)/nn
    b=bn>0;vp[b]=.5*x[b]+.5*bq[b]/bn[b][:,None]
    y=np.r_[vp,ep,fp];wn=np.maximum(0,y[:,3:]);wn/=wn.sum(1,keepdims=True)
    return y[:,:3],np.array(new),wn
def bones(n,**k):
    w=np.zeros((n,len(BONES)))
    for b,a in k.items():w[:,B[b]]=a
    return w
def add(v,f,w,color,mat,uv=None):
    f=tri(f) if f.shape[1]==4 else f
    color=np.broadcast_to(np.asarray(color,float),(len(v),3)).copy()
    parts.append([v,f,w,color,np.broadcast_to(mat,(len(v),)).astype(float).copy(),np.zeros((len(v),2)) if uv is None else uv])
def hexc(h):return np.array([int(h[i:i+2],16)/255 for i in(0,2,4)])
def grid(rows,closed=True):             # rows m x n x 3
    m,n=rows.shape[:2];f=[]
    for i in range(m-1):
        for k in range(n if closed else n-1):
            a=i*n+k;b=i*n+(k+1)%n;f.append((a,b,b+n,a+n))
    return rows.reshape(-1,3),np.array(f)
def tube(path,r,n=8,cap=True):
    path=np.asarray(path,float);r=np.broadcast_to(r,(len(path),));rows=[]
    t=np.gradient(path,axis=0);t/=np.linalg.norm(t,axis=1,keepdims=True)
    u=np.cross(t[0],[0,1,0] if abs(t[0][1])<.9 else [1,0,0]);u/=np.linalg.norm(u)
    for p,d,q in zip(path,t,r):
        u=u-d*(u@d);u/=np.linalg.norm(u);b=np.cross(d,u);a=np.arange(n)*2*np.pi/n
        rows.append(p+q*(np.cos(a)[:,None]*u+np.sin(a)[:,None]*b))
    v,f=grid(np.array(rows))
    if cap:
        i=len(v);v=np.r_[v,path[:1],path[-1:]];m=(len(path)-1)*n
        f=np.r_[f,[(i,(k+1)%n,k,k) for k in range(n)],[(i+1,m+k,m+(k+1)%n,m+(k+1)%n) for k in range(n)]]
    return v,f
def rod(a,b,r,n=8):return tube([a,b],r,n)
def box(c,size,R=np.eye(3),bevel=.25):
    m=trimesh.creation.box(size);v=np.array(m.vertices)
    # chamfer: superellipsoid style rounded box from a subdivided cube
    m=trimesh.creation.box((2,2,2)).subdivide().subdivide();v=np.array(m.vertices);p=2/bevel
    v/=((np.abs(v)**p).sum(1)**(1/p))[:,None]
    return v*np.array(size)/2@np.asarray(R).T+c,np.array(m.faces)
def fix(v,f,out):                        # orient faces outward from a point
    t=tri(f) if f.shape[1]==4 else f
    c=v[t].mean(1);n=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]])
    return t if ((c-out)*n).sum()>0 else t[:,::-1]
sidepart=lambda s:-1 if s=='L' else 1
Fc=V[F].mean(1);Fw=W[F].mean(1)
arms=Fw[:,[B[s+b] for s in 'LR' for b in('arm','fore')]].sum(1);hands=Fw[:,[B['Lhand'],B['Rhand']]].sum(1)
headw=Fw[:,B['head']]+Fw[:,B['neck']]
legs=Fw[:,[B[s+b] for s in 'LR' for b in('thigh','shin','foot','toe')]].sum(1)
wrist={s:J[('l-' if s=='L' else 'r-')+'hand'] for s in 'LR'};elbow={s:J[('l-' if s=='L' else 'r-')+'elbow'] for s in 'LR'}
shoulder={s:J[('l-' if s=='L' else 'r-')+'shoulder'] for s in 'LR'}
def past(p,s):                           # signed distance past the wrist
    d=wrist[s]-elbow[s];d/=np.linalg.norm(d);return (p-wrist[s])@d
side=np.where(Fc[:,0]<0,'L','R');beyond=np.where(side=='L',past(Fc,'L'),past(Fc,'R'));isarm=np.abs(Fc[:,0])>.24

# --- skin and hat -----------------------------------------------------------
# drop the mouth cavity and eye sockets: keep faces that point outward
hv=J['head']+[0,.03,0]
n0=normals(V[:13380],F)
front=lambda p,k=0:(p[:,2]>.078-k)&(p[:,1]<1.728+k)
face=(headw>.5)&(Fc[:,1]>1.47)&~isarm
hatf=face&(Fc[:,1]>1.50)&~front(Fc)
skinf=face&front(Fc,.022)|face&(Fc[:,1]<1.52)
v,f,w,u=take(skinf)
def blob(p,c,r):return np.exp(-(((p-c)/r)**2).sum(1))
mouth=np.array([0,1.627,.17])
nose=V[:13380][(np.abs(V[:13380,0])<.004)&(V[:13380,1]>1.63)&(V[:13380,1]<1.69)];nose=nose[nose[:,2].argmax()]
lips=J['jaw']*0+[0,(nose[1]+J['jaw'][1])/2+.003,nose[2]-.02]
col=np.tile(hexc('c98a68'),(len(v),1))
col+=(hexc('c46a52')-hexc('c98a68'))*np.clip(blob(v,nose,[.022,.02,.03])*.9+blob(v,nose+[.045,-.005,-.035],[.03,.024,.04])*.75+blob(v,nose+[-.045,-.005,-.035],[.03,.024,.04])*.75,0,1)[:,None]
add(v,f,w,col,0,np.zeros((len(v),2)))
# A knit mask from the bridge of the nose to the collar. Smoothing the mesh
# under it leaves the shape of the nose and jaw but no mouth.
brim=nose[1]+.012
v,f,w=v.copy(),f[v[f][:,:,1].max(1)<brim+.012],w
u=np.unique(f);re=np.full(len(v),-1);re[u]=np.arange(len(u));v,w,f=v[u],w[u],re[f]
low=v[:,1]<brim-.004;v=smooth(v,f,5);v=smooth(v,f,14,pin=np.exp(-((v-nose)**2).sum(1)/.022**2)>.5)
v=smooth(v+normals(v,f)*.0085,f,2)
add(v,f,w,hexc('20272f'),8,np.c_[v[:,1],v[:,0]])
v,f,w,u=take(hatf);n=normals(v,f);v=smooth(v+n*.007,f,3);add(v,f,w,hexc('2a323d'),8,np.c_[v[:,1],v[:,0]])

# --- clothes ----------------------------------------------------------------
def cloth(mask,thick,it,refinements=1):
    v,f,w,_=take(mask);v=smooth(v,f,it,.5);n=smooth(normals(v,f),f,6);n/=np.linalg.norm(n,axis=1,keepdims=True)
    v=smooth(v+n*thick(v)[:,None],f,4,.5)
    for _ in range(refinements):v,f,w=refine(v,f,w)
    return v,f,smooth(w,f,3)
hem=.868
arm=(arms>.5)
coat=(Fc[:,1]>hem)&~(headw>.62)&(beyond<-.012)&(legs<.98)&(Fc[:,1]<1.6)|(isarm&(beyond<-.012))
v,f,w=cloth(coat,lambda p:np.where(np.abs(p[:,0])>.23,.021,np.where(p[:,1]<1.0,.034,.030)),6)
armw=w[:,[B[s+b] for s in 'LR' for b in('arm','fore')]].sum(1)
isl=v[:,0]<0
along=np.zeros(len(v))
for s in 'LR':
    m=isl if s=='L' else ~isl
    a,b,c=shoulder[s],elbow[s],wrist[s];q=v[m];d1=(b-a)/np.linalg.norm(b-a);d2=(c-b)/np.linalg.norm(c-b);l1=np.linalg.norm(b-a)
    t1=(q-a)@d1;t2=(q-b)@d2;k=np.clip((t1-l1)/.05+.5,0,1);along[m]=t1*(1-k)+(l1+t2)*k
d=armw-.5;seam=np.abs(d)
fa=(armw[f].mean(1)>.5)
def tailor(sel,par,band,amp,phase=0,edge=None):
    u,inv=np.unique(f[sel],return_inverse=True);ff=inv.reshape(-1,4);p=v[u];t=par[u]
    q=np.abs(np.sin(np.pi*(t/band+phase)))**.62*2-.85
    e=np.clip(seam[u]/.16,0,1) if edge is None else edge(p)
    n=nv[u]
    wr=.0022*np.sin(p[:,0]*61+p[:,1]*47+p[:,2]*39)+.0017*np.sin(p[:,0]*113-p[:,1]*71+p[:,2]*97)
    return p+n*((amp*q+wr)*(.25+.75*e))[:,None],ff,w[u],np.c_[t/band+phase,seam[u]]
nv=normals(v,f)
orange,dark=hexc('d8481a'),hexc('20262e')
p,ff,ww,uv=tailor(~fa,v[:,1],.066,.0085)
# contrast yoke across the shoulders and a hem panel
yoke=np.clip((p[:,1]-1.405-.03*np.cos(p[:,0]*9))/.006,0,1)
c=orange+(dark-orange)*yoke[:,None];zipm=np.exp(-(p[:,0]/.0065)**4)*(p[:,2]>0);c=c+(hexc('11151a')-c)*zipm[:,None]
add(p,ff,ww,c,1,uv);torso=(p,tri(ff))
p,ff,ww,uv=tailor(fa,along,.058,.0075)
cap=np.clip((.075-along[np.unique(f[fa])])/.006,0,1);cuff=np.clip((along[np.unique(f[fa])]-.505)/.004,0,1)
c=orange+(dark-orange)*np.maximum(cap,cuff)[:,None];
for s in 'LR':                            # tuck the end of the sleeve into the gauntlet
    d=wrist[s]-elbow[s];d/=np.linalg.norm(d);t=past(p,s);m=((p[:,0]<0)==(s=='L'))&(t>-.10)
    c[m]=dark
    q=p[m]-wrist[s];along_=(q@d)[:,None]*d;q-=along_;rr=np.linalg.norm(q,axis=1);k=np.clip((t[m]+.10)/.022,0,1)
    p[m]=wrist[s]+along_+q*(1+(np.minimum(1,.036/rr)-1)*k)[:,None]
add(p,ff,ww,c,1,uv);sleeves=(p,tri(ff))
# collar: a soft tube standing round the neck and chin
a=np.arange(40)*2*np.pi/40;rows=[]
for y,rx,rz,cz in ((1.47,.098,.098,.012),(1.50,.092,.095,.028),(1.525,.088,.096,.038),(1.55,.087,.097,.046),(1.568,.086,.098,.052),(1.574,.081,.092,.052),(1.56,.075,.086,.05),(1.52,.074,.08,.04)):
    rows.append(np.c_[rx*np.sin(a)*(1+.02*np.sin(5*a)),y+.02*np.cos(a)*-1+.006*np.sin(3*a),cz+rz*np.cos(a)])
p,ff=grid(np.array(rows));ff=fix(p,ff,np.array([0,1.52,.03]))
k=np.clip((p[:,1]-1.47)/.08,0,1);ww=bones(len(p),chest=1-.6*k,neck=.6*k)
add(p,ff,ww,orange*.92,1,np.c_[p[:,1]/.05,np.ones(len(p))])
# trousers with knee panels and gaiters
trs=(Fc[:,1]<.99)&(Fc[:,1]>.085)&~isarm&(hands<.2)
v,f,w=cloth(trs,lambda p:np.where(p[:,1]<.24,.034,np.where(p[:,1]<.5,.026,.02)),5)
nv=normals(v,f)
wr=.0035*np.sin(v[:,1]*70+3*np.sin(v[:,2]*30)+np.sign(v[:,0]))*np.exp(-((v[:,1]-.50)/.09)**2)+.003*np.sin(v[:,1]*55+v[:,0]*40)*np.exp(-((v[:,1]-.27)/.09)**2)+.0025*np.sin(v[:,1]*40+v[:,2]*50)
v=v+nv*wr[:,None]
knee=np.exp(-((v[:,1]-.50)/.085)**6)*np.clip((v[:,2]-.055)/.01,0,1);gait=np.clip((.235-v[:,1])/.004,0,1)
c=hexc('2b3440')+(hexc('14181d')-hexc('2b3440'))*np.maximum(knee,gait)[:,None]
add(v,f,w,c,2,np.c_[v[:,1],np.ones(len(v))]);pants=(v,tri(f))
# gloves with a gauntlet over the cuff
gl=isarm&(beyond>-.02)
v,f,w,_=take(gl);n=normals(v,f);v=smooth(v,f,1)+n*.0065
bk=np.zeros(len(v))
for s in 'LR':
    m=(v[:,0]<0)==(s=='L');bk[m]=-(normals(v,f)[m]@grips[s]['palm'])
c=hexc('1a1f26')+(hexc('c96a1c')-hexc('1a1f26'))*(np.clip((bk-.75)/.05,0,1)*.0)[:,None]
c=c+(hexc('39424e')-c)*np.clip((bk-.45)/.1,0,1)[:,None]
add(v,f,w,c,3)
for s in 'LR':
    d=wrist[s]-elbow[s];d/=np.linalg.norm(d);path=[wrist[s]+d*t for t in(-.085,-.07,-.04,-.012,.004)]
    p,ff=tube(path,np.array([.047,.051,.049,.043,.036]),20,False);ff=fix(p,ff,wrist[s]-d*.04)
    k=np.clip((((p-wrist[s])@d)+.07)/.07,0,1);add(p,ff,bones(len(p),**{s+'fore':1-k,s+'hand':k}),hexc('1a1f26'),3)
    p,ff=tube([wrist[s]+d*-.034,wrist[s]+d*-.02],.0495,20,False);add(p,fix(p,ff,wrist[s]-d*.03),bones(len(p),**{s+'fore':.4,s+'hand':.6}),hexc('d97a1e'),6)

# --- boots and crampons, soles at y=-.035 -----------------------------------
SOLE=-.035
for s,j in(('L','l-'),('R','r-')):
    ax,_,az=J[j+'ankle'];sg=sidepart(s);foot,toe,shin=s+'foot',s+'toe',s+'shin'
    a=np.arange(36)*2*np.pi/36;rows=[];cs=[]
    prof=[(-.035,.215,-.088,1),(-.033,.226,-.094,1.03),(-.014,.228,-.095,1.04),(-.010,.222,-.09,1),(.008,.222,-.088,1),(.030,.214,-.087,.99),(.050,.196,-.085,.97),(.068,.165,-.083,.95),(.088,.128,-.080,.94),(.112,.098,-.078,.97),(.142,.084,-.078,1.02),(.185,.080,-.080,1.08),(.215,.080,-.082,1.12)]
    for y,zf,zb,k in prof:
        zc,hz=(zf+zb)/2,(zf-zb)/2;z=zc+hz*np.sign(np.cos(a))*np.abs(np.cos(a))**.86
        t=np.clip((z+.02)/.13,0,1);t=t*t*(3-2*t);hw=(.039+.013*t)*k
        up=np.clip((y-.06)/.06,0,1);hw=hw*(1-up)+(.053*k)*up
        x=hw*np.sign(np.sin(a))*np.abs(np.sin(a))**.8+sg*.004*t
        rise=.014*np.clip((z-.14)/.08,0,1)**2*(y<.03)
        rows.append(np.c_[ax+x,y+rise,az+z])
        cs.append(hexc('0f1216') if y<-.0095 else hexc('d9791c') if y<.029 else hexc('23292f'))
    R2=[];C2=[]
    for k,(q,cc) in enumerate(zip(rows,cs)):
        if k and np.abs(cc-cs[k-1]).sum()>.01:R2.append(rows[k]);C2.append(cs[k-1])
        R2.append(q);C2.append(cc)
    p,ff=grid(np.array(R2));c=np.repeat(np.array(C2),36,0);i=len(p)
    p=np.r_[p,[[ax,SOLE,az+.06]]];ff=np.r_[ff,[(i,k,(k+1)%36,(k+1)%36) for k in range(36)]];c=np.r_[c,[hexc('0f1216')]]
    ff=fix(p,ff,np.array([ax,.05,az+.03]))
    kt=np.clip((p[:,2]-az-.115)/.05,0,1)*(p[:,1]<.09);ks=np.clip((p[:,1]-.10)/.09,0,1)*.75
    ww=bones(len(p));ww[:,B[toe]]=kt;ww[:,B[shin]]=ks*(1-kt);ww[:,B[foot]]=1-ww.sum(1);add(p,ff,ww,c,3)
    for k in range(4):                    # laces
        z=az+.147-.021*k;y=.074+.021*k
        for q in(-1,1):
            p,ff=rod([ax-q*.026,y,z],[ax+q*.026,y+.013,z-.012],.0032,6);add(p,ff,bones(len(p),**{foot:1}),hexc('e4a33a'),6)
    st=hexc('8d99a5')
    def pt(a,b,r,bn,n=6,r2=None):
        p,ff=tube([a,b],[r,r2 or r],n);add(p,ff,bones(len(p),**{bn:1}),st,4)
    y=SOLE-.004
    for q in(-1,1):
        pt([ax+q*.036,y,az-.075],[ax+q*.034,y,az+.03],.0045,foot);pt([ax+q*.034,y,az+.03],[ax+q*.044,y,az+.115],.0045,foot);pt([ax+q*.044,y,az+.115],[ax+q*.034,y+.004,az+.205],.0045,foot)
        for z,x in((-.072,.036),(-.02,.036),(.075,.041),(.125,.046),(.17,.041)):pt([ax+q*x,y,az+z],[ax+q*(x+.004),y-.030,az+z],.0058,foot,4,.0012)
        pt([ax+q*.022,y+.004,az+.2],[ax+q*.024,y-.012,az+.262],.0058,foot,4,.0014)
    for z in(-.05,.1,.19):pt([ax-.036,y,az+z],[ax+.036,y,az+z],.0042,foot)
    for q in(-1,1):                       # binding straps
        p,ff=tube([[ax+q*.052,-.012,az+.12],[ax+q*.046,.035,az+.125],[ax+q*.02,.07,az+.135],[ax,.074,az+.137]],.0045,6);add(p,ff,bones(len(p),**{foot:1}),hexc('d8452a'),6)

# --- ray helper for webbing that hugs the clothes ----------------------------
class Hit:
    def __init__(self,ms):
        o=0;vs=[];fs=[]
        for v,f in ms:vs.append(v);fs.append(f+o);o+=len(v)
        self.m=trimesh.Trimesh(np.concatenate(vs),np.concatenate(fs),process=False)
    def __call__(self,o,d):              # farthest hit, from outside looking in
        o=np.atleast_2d(np.asarray(o,float));d=np.broadcast_to(np.asarray(d,float),o.shape);d=d/np.linalg.norm(d,axis=1,keepdims=True)
        loc,ray,_=self.m.ray.intersects_location(o+d*1.,-d,multiple_hits=True);out=np.full(o.shape,np.nan)
        t=np.full(len(o),-9.)
        for p,r in zip(loc,ray):
            k=(p-o[r])@d[r]
            if k>t[r]:t[r]=k;out[r]=p
        return out
hit=Hit([torso]);hitp=Hit([torso,pants])
from scipy.spatial import cKDTree
def strap(path,nrm,width,color,mat=6,thick=.006,weights=None,skin=None,lift=0):
    path=np.asarray(path);nrm=np.asarray(nrm)/np.linalg.norm(nrm,axis=1,keepdims=True)
    t=np.gradient(path,axis=0);b=np.cross(t,nrm);b/=np.linalg.norm(b,axis=1,keepdims=True)
    path=path+nrm*lift
    rows=np.stack([path-b*width/2-nrm*.018,path-b*width/2+nrm*thick,path-b*width/6+nrm*thick*1.5,path+b*width/6+nrm*thick*1.5,path+b*width/2+nrm*thick,path+b*width/2-nrm*.018],1)
    p,ff=grid(rows,False);ff=fix(p,ff,path.mean(0)-nrm.mean(0)*.3) if False else ff
    n=normals(p,ff);ff=ff if (n.reshape(rows.shape)[:,2]*nrm).sum()>0 else ff[:,::-1]
    w=skin(p) if skin else bones(len(p),**weights);add(p,ff,w,color,mat,np.c_[np.repeat(np.linspace(0,1,len(path)),6),np.ones(len(p))])
allv=np.concatenate([torso[0],pants[0]]);allw=np.concatenate([[q for q in parts if q[0] is torso[0]][0][2],[q for q in parts if q[0] is pants[0]][0][2]])
tree=cKDTree(allv)
def follow(p):
    d,i=tree.query(p,4);k=1/(d+1e-4);return (allw[i]*k[...,None]).sum(1)/k.sum(1)[:,None]
def smoothpath(p,n=5):
    p=p.copy()
    for _ in range(n):p[1:-1]=np.maximum(0,1)*(.5*p[1:-1]+.25*(p[:-2]+p[2:]))
    return p
def smoothring(p,n=4):
    for _ in range(n):p=.5*p+.25*(np.roll(p,1,0)+np.roll(p,-1,0))
    return p
def ring(c,y,n=48,tilt=0,cast=hitp):
    a=np.arange(n+1)*2*np.pi/n;d=np.c_[np.sin(a),0*a,np.cos(a)];o=np.tile(np.array([c[0],y,c[2]]),(n+1,1));o[:,1]+=tilt*np.cos(a)
    return cast(o,d),d
q,d=ring([0,0,.0],1.0,tilt=-.012);q[:-1]=smoothring(q[:-1]);q[-1]=q[0];strap(q,d,.05,hexc('15191f'),skin=follow,lift=.007)
p,ff=box([0,.985,q[0][2]+.012],(.05,.04,.016));add(p,ff,follow(p),hexc('98a3ad'),4)
for q in(-1,1):                           # belay loop, gear loops, screws
    pass
p,ff=tube([[0,1.005,.0+hitp([[0,1.0,0]],[0,0,1])[0][2]+.012],[0,.975,hitp([[0,.99,0]],[0,0,1])[0][2]+.03],[0,.94,hitp([[0,.96,0]],[0,0,1])[0][2]+.02]],.007,8);add(p,ff,bones(len(p),pelvis=1),hexc('d8452a'),6)
for sg,s in((-1,'L'),(1,'R')):
    c=np.array([sg*.118,0,.0]);a=np.arange(41)*2*np.pi/40;dd=np.c_[np.sin(a),0*a,np.cos(a)];o=np.c_[c[0]+0*a,.80+.045*sg*np.sin(a),c[2]+0*a]
    h=Hit([(pants[0],pants[1][(pants[0][pants[1]].mean(1)[:,0]*sg)>0])])(o,dd);ok=~np.isnan(h[:,0])
    if ok.all():h[:-1]=smoothring(h[:-1]);h[-1]=h[0];strap(h,dd,.045,hexc('15191f'),skin=follow,lift=.004)
    for k,zz in enumerate((.05,-.0)):     # ice screws and carabiners on the belt
        b=hitp([[0,.985,zz]],[sg,0,0])[0]+[sg*.018,0,0]
        p,ff=rod(b,b+[sg*.012,-.13+.02*k,-.01],.0085,10);add(p,ff,bones(len(p),pelvis=.75,**{s+'thigh':.25}),hexc('b9c3cc'),4)
        a=np.linspace(0,2*np.pi,15);p,ff=tube(np.c_[b[0]+0*a,b[1]-.028+.034*np.cos(a),b[2]-.045+.019*np.sin(a)],.0042,6,False);add(p,ff,bones(len(p),pelvis=1),hexc(('e0a020','2f86c8')[k]),4)

# --- rucksack ----------------------------------------------------------------
back=hit([[0,1.25,0]],[0,0,-1])[0][2]
def pbag(c,size,color,mat=2,bevel=.42,R=np.eye(3),lump=0,sub=1):
    m=trimesh.creation.box((2,2,2))
    for _ in range(2+sub):m=m.subdivide()
    v=np.array(m.vertices);p=2/bevel;v/=((np.abs(v)**p).sum(1)**(1/p))[:,None]
    v=v*np.array(size)/2;n=normals(v,np.array(m.faces))
    v+=n*(lump*(np.sin(v[:,1]*38+v[:,0]*17)+.7*np.sin(v[:,0]*41+v[:,2]*33+2)))[:,None]
    v=v@np.asarray(R).T+c;add(v,np.array(m.faces),bones(len(v),pack=1),color,mat,np.c_[v[:,1],np.ones(len(v))]);return v
zc=back-.115
navy=hexc('2b4a66')
main=pbag([0,1.235,zc],(.315,.50,.215),navy,10,lump=.003)
m=main[:,1]<1.07;parts[-1][3][m]=hexc('1b222b')
pbag([0,1.515,zc+.005],(.30,.115,.235),hexc('1b222b'),10,lump=.0025)
pbag([0,1.17,zc-.118],(.215,.26,.06),navy*1.12,10,lump=.002)
pbag([0,.985,zc-.02],(.30,.11,.17),hexc('c9731d'),10,lump=.002)   # rolled mat
for sg in(-1,1):
    x=sg*.187
    p=[[x,1.0,zc],[x,1.015,zc],[x,1.30,zc],[x,1.33,zc],[x,1.35,zc]];v,f=tube(p,[.03,.043,.043,.03,.014],18);add(v,f,bones(len(v),pack=1),hexc('d9dfe3') if sg<0 else hexc('e2a72e'),4)
    v,f=rod([x,1.35,zc],[x,1.385,zc],.013,10);add(v,f,bones(len(v),pack=1),hexc('3a4048'),4)
    for y in(1.06,1.26):
        a=np.linspace(0,2*np.pi,25);v,f=tube(np.c_[x+.0465*np.cos(a),y+0*a,zc+.0465*np.sin(a)],.005,6,False);add(v,f,bones(len(v),pack=1),hexc('14181d'),6)
    # compression straps on the back
    for y in(1.11,1.36):
        a=np.linspace(-.5,.5,9);strap(np.c_[a*.30,y+.004*np.cos(a*6),np.full(9,zc-(.112 if y>1.3 else .152))-0*a],np.tile([0,0,-1.],(9,1)),.018,hexc('14181d'),weights={'pack':1})
        if y<1.2:break
    # shoulder straps over the jacket
    P=[];N=[]
    for t in np.linspace(0,1,22):
        ang=-1.15+t*3.05                  # from behind the shoulder to the ribs
        x0=sg*(.098+.028*np.clip((t-.45)/.55,0,1)**1.5)
        if t<.62:
            d=np.array([0,np.cos(ang*.8),np.sin(ang*.8)]);o=[x0,1.36,.01]
        else:
            d=np.array([0,0.,1.]);o=[x0,1.36-(t-.62)*.62,.0]
        h=hit([o],[d[0],d[1],d[2]])[0];P.append(h);N.append(d)
    P=np.array(P);ok=~np.isnan(P[:,0]);P=P[ok];N=np.array(N)[ok]
    for _ in range(3):P[1:-1]=.5*P[1:-1]+.25*(P[:-2]+P[2:]);N[1:-1]=.5*N[1:-1]+.25*(N[:-2]+N[2:])
    P=smoothpath(P)
    if sg>0:lane=(P.copy(),np.asarray(N)/np.linalg.norm(N,axis=1,keepdims=True))
    strap(P,N,.055,hexc('1b222b'),thick=.012,skin=follow,lift=.009)
    e=P[-1];b=hit([[0,1.10,-.0]],[sg,0,-.25])[0];pp=np.array([e+(b-e)*t for t in np.linspace(0,1,8)]);pp=np.array([hit([[0,q[1],0]],[q[0],0,q[2]])[0] for q in pp]);strap(pp,pp*[1,0,1],.02,hexc('14181d'),skin=follow,lift=.008)
a=np.linspace(-.115,.115,12);h=hit(np.c_[a,np.full(12,1.335),np.zeros(12)],[0,0,1]);strap(smoothpath(h),np.tile([0,0,1.],(12,1)),.02,hexc('14181d'),skin=follow,lift=.014)
p,ff=box([0,1.335,h[5][2]+.022],(.036,.026,.012));add(p,ff,follow(p),hexc('d8452a'),7)
# coiled rope on top of the pack
for k in range(4):
    a=np.linspace(0,2*np.pi,33);v,f=tube(np.c_[(.105-.004*k)*np.cos(a),1.583+.012*k+.004*np.sin(3*a+k),zc+.01+(.075-.003*k)*np.sin(a)],.0085,8,False);add(v,f,bones(len(v),pack=1),hexc(('3b8fc4','4aa3d6')[k%2]),6)

# --- helmet, goggles, lamp ----------------------------------------------------
hc=np.array([0,1.708,.052]);n=48;a=np.arange(n)*2*np.pi/n;rows=[]
R3=np.array([.103,.128,.127])
for t in np.linspace(.02,1,15):
    lim=1.52+.10*np.cos(a*2)*0-.10*np.maximum(0,np.cos(a))+.24*np.maximum(0,-np.cos(a))  # lower at the nape
    th=t*lim;r=np.sin(th);ridge=1+.018*np.cos(3*np.arcsin(np.clip(np.sin(a)*r,-1,1))*2.2)*np.clip(1-t*.6,0,1)
    rows.append(hc+np.c_[R3[0]*r*np.sin(a),R3[1]*np.cos(th),R3[2]*r*np.cos(a)]*ridge[:,None])
last=rows[-1];rows.append(last+[0,-.006,0]);rows.append(hc+(last-hc)*.93+[0,-.004,0])
p,ff=grid(np.array(rows));i=len(p);p=np.r_[p,[hc+[0,R3[1]*1.018,0]]];ff=np.r_[ff,[(i,(k+1)%n,k,k) for k in range(n)]];ff=fix(p,ff,hc)
c=np.tile(hexc('e9ecee'),(len(p),1));q=p-hc
c[-n-1:-1]=hexc('12161b');add(p,ff,bones(len(p),head=1),c,7)
for sg in(-1,1):
    for z0,z1,x0 in((-.075,-.02,.045),(.02,.07,.04),(-.05,.03,.074)):
        zz=np.linspace(z0,z1,6);x=np.full(6,sg*x0);y=np.sqrt(np.maximum(.01,1-(x/R3[0])**2-(zz/R3[2])**2))*R3[1]
        p0=hc+np.c_[x,y,zz]*1.0;nn=np.c_[x/R3[0]**2,y/R3[1]**2,zz/R3[2]**2];nn/=np.linalg.norm(nn,axis=1)[:,None]
        strap(p0,nn,.014,hexc('12161b'),7,.0008,{'head':1},lift=.0016)
eye=(J['l-eye']+J['r-eye'])/2
def wrap(y0,y1,out,rng_,n=33,m=7,notch=0,curve=0):
    a=np.linspace(-rng_,rng_,n);rows=[]
    for t in np.linspace(0,1,m):
        y=y0+(y1-y0)*t+notch*np.exp(-(a/.26)**2)*(1-t)
        b=out-curve*(2*t-1)**2
        rows.append(np.c_[(.083+b)*np.sin(a),y,.068+(.112+b)*np.cos(a)])
    return grid(np.array(rows),False)
ey=eye[1]
v,f=wrap(ey-.034,ey+.036,.012,1.22,notch=.016,curve=.008);f=fix(v,f,hc-[0,0,.05]);add(v,f,bones(len(v),head=1),hexc('e8862a'),5)
for y,nt in((ey-.036,.016),(ey+.038,0)):
    a=np.linspace(-1.25,1.25,33);v,f=tube(np.c_[.090*np.sin(a),y+nt*np.exp(-(a/.26)**2),.068+.119*np.cos(a)],.0068,8);add(v,f,bones(len(v),head=1),hexc('14181d'),7)
for sg in(-1,1):
    v,f=tube([[sg*.0855,ey-.036,.106],[sg*.089,ey,.100],[sg*.0855,ey+.038,.106]],.0085,8);add(v,f,bones(len(v),head=1),hexc('14181d'),7)
a=np.linspace(1.25,2*np.pi-1.25,40);k=np.sin((a-1.25)/(2*np.pi-2.5)*np.pi);path=np.c_[(.089+.021*np.minimum(1,k*3))*np.sin(a),ey+.004+.028*k,.062+(.119+.017*np.minimum(1,k*2))*np.cos(a)]
strap(path,np.c_[np.sin(a),0*a,np.cos(a)],.03,hexc('c43d1c'),weights={'head':1},thick=.003,lift=.002)
v,f=box([0,1.782,.168],(.05,.034,.026));add(v,f,bones(len(v),head=1),hexc('14181d'),7)
v,f=rod([0,1.782,.178],[0,1.781,.188],.012,12);add(v,f,bones(len(v),head=1),hexc('f5f1dc'),9)
for sg in(-1,1):                          # chin strap
    v,f=tube([[sg*.093,1.668,.06],[sg*.079,1.615,.075],[sg*.052,1.568,.105],[sg*.012,1.553,.13]],.0042,6);add(v,f,bones(len(v),head=1),hexc('14181d'),6)

# --- oxygen mask: a moulded cup, valve, straps and a hose to the cylinder ----
cup=nose+[0,-.017,0];a=np.arange(28)*2*np.pi/28;rows=[];cs=[]
rub,edge,trim=hexc('46525f'),hexc('1b2229'),hexc('d9791c')
for z,k,c in((-.052,1.10,edge),(-.040,1.14,edge),(-.030,1.10,edge),(-.029,1.02,rub),(-.012,.98,rub),(.006,.86,rub),(.018,.66,rub),(.024,.44,rub),(.025,.02,rub)):
    y=np.cos(a);x=np.sin(a)*(1-.26*np.maximum(0,y))
    rows.append(np.c_[cup[0]+.041*k*x,cup[1]+.046*k*y-.12*(z+.05),cup[2]+z-.020*np.abs(x)**2-.010*np.maximum(0,y)]);cs.append(c)
p,ff=grid(np.array(rows));add(p,fix(p,ff,cup-[0,0,.03]),bones(len(p),head=1),np.repeat(np.array(cs),28,0),3)
o=cup+[0,-.012,.018]
v,f=rod(o,o+[0,-.004,.020],.0165,18);add(v,f,bones(len(v),head=1),edge,7)
v,f=rod(o+[0,-.0036,.018],o+[0,-.0046,.0235],.0125,18);add(v,f,bones(len(v),head=1),trim,7)
for sg in(-1,1):
    v,f=rod(cup+[sg*.030,-.010,-.004],cup+[sg*.046,-.012,.004],.0095,12);add(v,f,bones(len(v),head=1),edge,7)
    for dy,back in((.012,1.655),(-.026,1.600)):
        v,f=tube([cup+[sg*.036,dy,-.022],cup+[sg*.062,dy*.9,-.050],[sg*.083,(cup[1]+dy+back)/2,.085],[sg*.090,back,.03]],.0042,6);add(v,f,bones(len(v),head=1),edge,6)
P,N=lane;P=P+N*.026                       # up the right shoulder strap
P=P[::-1];front_=P[P[:,1]>1.34]
start=cup+[.012,-.045,-.004];valve=np.array([.187,1.39,zc])
chain=np.r_[[start,start+[.008,-.022,.010],start+[.022,-.075,.020],[.050,1.44,front_[0][2]+.045]],front_[::2],[valve+[0,.022,.035],valve]]
for _ in range(2):                        # round the corners
    q=chain[:-1]*.75+chain[1:]*.25;r=chain[:-1]*.25+chain[1:]*.75;chain=np.r_[chain[:1],np.stack([q,r],1).reshape(-1,3),chain[-1:]]
s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(chain,axis=0),axis=1))];n=int(s[-1]/.0085);m=np.linspace(0,s[-1],n)
path=np.stack([np.interp(m,s,chain[:,k]) for k in range(3)],1)
v,f=tube(path,.0078+.0013*(np.arange(n)%2),8)
k=np.clip((v[:,1]-1.40)/(start[1]-1.40),0,1)*(v[:,2]>.02);k=k*k*(3-2*k);b=np.clip((.0-v[:,2])/.08,0,1)*(1-k)
add(v,f,bones(len(v),head=k,chest=(1-k)*(1-b),pack=b),hexc('2b343d'),3)

# --- ice axe: origin at the grip, +y toward the head, pick toward +z ----------
def axe(bone,color):
    st=hexc('9aa6b1');w1=lambda n:bones(n,**{bone:1})
    t=np.linspace(0,1,14);y=-.19+.65*t;z=-.0+.035*np.sin(np.clip((t-.52)/.48,0,1)*np.pi/2)**2
    v,f=tube(np.c_[0*t,y,z],.0135,10);v[:,0]*=.72;cc=np.where((v[:,1]<.09)[:,None],hexc('14181d'),color);add(v,f,w1(len(v)),cc,3)
    v,f=tube([[0,-.19,0],[0,-.255,0]],[.009,.0015],8);add(v,f,w1(len(v)),st,4)
    out=np.array([(-.02,.455),(.03,.452),(.075,.437),(.12,.408),(.158,.368),(.170,.340),(.150,.362),(.112,.390),(.07,.412),(.03,.424),(-.02,.428)])   # z,y
    for q in(-1,1):pass
    n=len(out);v=np.r_[np.c_[np.full(n,-.0032),out[:,1],out[:,0]+.035],np.c_[np.full(n,.0032),out[:,1],out[:,0]+.035]]
    f=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]+[(a,b,n-1-b,n-1-a) for a,b in((i,i+1) for i in range(5))]+[(n+n-1-a,n+n-1-b,n+b,n+a) for a,b in((i,i+1) for i in range(5))]
    add(np.repeat(v,1,0),fix(v,np.array(f),np.array([0,.42,.08])),w1(len(v)),st,4)
    v,f=box([0,.445,-.03],(.045,.007,.075),rot(np.array([1,0,0]),.25));add(v,f,w1(len(v)),st,4)
    v,f=box([0,.442,.018],(.022,.03,.04));add(v,f,w1(len(v)),st,4)
axe('axeR',hexc('d9791c'));axe('axeL',hexc('2f86c8'))

# --- ambient occlusion ---------------------------------------------------------
va=[];fa_=[];o=0
for i,q in enumerate(parts):va.append(q[0]);fa_.append(q[1]+o);o+=len(q[0])
P=np.concatenate(va);T=np.concatenate(fa_);Wt=np.concatenate([q[2] for q in parts]);C=np.concatenate([q[3] for q in parts]);M=np.concatenate([q[4] for q in parts]);U=np.concatenate([q[5] for q in parts])
# weld by position inside each part for smooth seams
N=normals(P,T)
key={}
soft=np.isin(M,(1,2,0,8))
r=np.round(P*20000).astype(int)
for i in np.where(soft)[0]:key.setdefault(tuple(r[i]),[]).append(i)
for l in key.values():
    if len(l)>1:n=N[l].sum(0);N[l]=n/max(1e-9,np.linalg.norm(n))
body=~((Wt[:,B['axeR']]>0)|(Wt[:,B['axeL']]>0))
bt=T[body[T[:,0]]];scene=trimesh.Trimesh(P,bt,process=False)
from trimesh.ray.ray_pyembree import RayMeshIntersector
ray=RayMeshIntersector(scene)
ao=np.zeros(len(P));K=64
for k in range(K):
    d=rng.normal(size=(len(P),3));d/=np.linalg.norm(d,axis=1,keepdims=True);d=d+N*1.0;d/=np.linalg.norm(d,axis=1,keepdims=True)
    org=P+N*.004
    tr,rr,loc=ray.intersects_id(org,d,multiple_hits=False,return_locations=True)
    h=np.ones(len(P));dist=np.linalg.norm(loc-org[rr],axis=1);h[rr]=np.clip(dist/.28,0,1)**.8;ao+=h/K
ao[~body]=1
print([ (len(q[0]),int(q[4][0])) for q in parts if len(q[0])>900]);print('verts',len(P),'tris',len(T))
# --- write ----------------------------------------------------------------------
idx=np.argsort(-Wt,1)[:,:4];wt=np.take_along_axis(Wt,idx,1);wt/=wt.sum(1,keepdims=True);wq=np.floor(wt*255).astype(int);wq[:,0]+=255-wq.sum(1)
idx[wq==0]=0
assert len(P)<65536
anch={k:[round(float(x),4) for x in J[a]] for k,a in {'pelvis':'pelvis','belly':'spine-3','chest':'spine-2','neck':'neck','head':'head',**{s+b:j+c for s,j in(('L','l-'),('R','r-')) for b,c in(('clav','clavicle'),('arm','shoulder'),('fore','elbow'),('hand','hand'),('thigh','upper-leg'),('shin','knee'),('foot','ankle'),('toe','foot-1'))}}.items()}
meta=dict(bones=BONES,rest=anch,grip={s:{k:[round(float(x),4) for x in g] for k,g in d.items()} for s,d in grips.items()},sole=SOLE)
js=json.dumps(meta,separators=(',',':')).encode();js+=b' '*((4-len(js)%4)%4)
n=len(P)
with open(OUT,'wb') as o:
    o.write(struct.pack('<III',n,T.size,len(js)));o.write(js)
    o.write(np.round(P*15000).astype('<i2').tobytes());o.write(np.clip(np.round(U*1200),-32767,32767).astype('<i2').tobytes())
    o.write(np.round(N*127).astype('i1').tobytes())
    o.write(np.round(ao*255).astype('u1').tobytes())
    o.write(np.c_[np.round(np.clip(C,0,1)*255),M].astype('u1').tobytes())
    o.write(idx.astype('u1').tobytes());o.write(wq.astype('u1').tobytes());o.write(T.astype('<u2').tobytes())
print('bytes',o.tell() if not o.closed else __import__('os').path.getsize(OUT));print(json.dumps(meta['grip']))
