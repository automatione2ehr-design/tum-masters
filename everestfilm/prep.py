"""Real 30 m relief + erosion detail at 5 m; snow and rock colour from Sentinel-2."""
import numpy as np,time,sys
from numba import njit,prange
from scipy.ndimage import map_coordinates,gaussian_filter as G,zoom
from common import *
T0=time.time();log=lambda *a:print(f'{time.time()-T0:5.0f}s',*a,flush=True)
NAME=sys.argv[1]
RES,X0,X1,Y0,Y1,SRC,HALF,SR={'hero':(5,-7600,4400,-6200,4000,'hero',10000,10),'everest':(9,-7600,4400,-6200,4000,'hero',10000,10),'ama':(10,-17400,-1000,-21300,-7400,'khumbu',21500,10),'gokyo':(18,-29000,-12400,-3500,15000,'ring',34000,20),'ring':(30,-33000,26000,-32000,26000,'ring',34000,20),'mid':(15,4000,21400,-17000,5000,'mid',22000,20)}[NAME]
q=lambda metres:metres/RES
W,H=int((X1-X0)/RES)+1,int((Y1-Y0)/RES)+1
x=X0+np.arange(W)*RES;y=Y1-np.arange(H)*RES
dem,pk=fix(load(SRC+'_dem'),HALF,SR)
XX,YY=np.meshgrid(x,y)
def samp(a,order=3):
    r=(HALF-YY)/SR-.5;c=(XX+HALF)/SR-.5;return map_coordinates(a,[r,c],order=order,mode='nearest').astype('f4')
h0=G(samp(dem),q(9))
# The 30 m survey rounds every ridge; put back the edge it averaged away.
for w_,k_ in((45,.9),(110,.45)):
    e=h0-G(h0,q(w_));h0=h0+k_*np.clip(e,-22,40)
h0=h0*(1);log('dem',h0.shape,h0.max())
@njit(parallel=True,fastmath=True)
def fbm(X,Y,f,oct,seed,ridge,rough):
    out=np.empty(X.shape,np.float32)
    def _(a):return a
    for i in prange(X.shape[0]):
        for j in range(X.shape[1]):
            s=0.;a=1.;n=0.;px=X[i,j]*f;py=Y[i,j]*f;w=1.
            for o in range(oct):
                ix=int(np.floor(px));iy=int(np.floor(py));fx=px-ix;fy=py-iy
                ux=fx*fx*fx*(fx*(fx*6-15)+10);uy=fy*fy*fy*(fy*(fy*6-15)+10);v=[0.,0.,0.,0.]
                for k in range(4):
                    cx=ix+(k&1);cy=iy+(k>>1);q=(cx*374761393+cy*668265263+(seed+o)*974634777)&0xffffffff
                    q=((q^(q>>13))*1274126177)&0xffffffff;q=q^(q>>16);an=q*1.4629180792671596e-09
                    v[k]=np.cos(an)*(fx-(k&1))+np.sin(an)*(fy-(k>>1))
                g=1.5*((v[0]*(1-ux)+v[1]*ux)*(1-uy)+(v[2]*(1-ux)+v[3]*ux)*uy)
                if ridge:
                    g=1-abs(g)*2;g=g*g*w;w=min(1.,max(0.,g*1.6));g=g*2-1
                s+=a*g;n+=a;a*=rough;qx=px*1.62-py*1.18+17.3;py=px*1.18+py*1.62+5.1;px=qx
            out[i,j]=s/n
    return out
@njit(parallel=True,fastmath=True)
def facet(X,Y,f,seed):
    """Broken blocks: every cell is a tilted plane, with a sharp step at its edge."""
    out=np.empty(X.shape,np.float32)
    for i in prange(X.shape[0]):
        for j in range(X.shape[1]):
            px=X[i,j]*f;py=Y[i,j]*f;ix=int(np.floor(px));iy=int(np.floor(py));b=9.;v=0.
            for a in range(-1,2):
                for c in range(-1,2):
                    q=((ix+a)*374761393+(iy+c)*668265263+seed*974634777)&0xffffffff;q=((q^(q>>13))*1274126177)&0xffffffff;q=q^(q>>16)
                    h1=(q&1023)/1023.;h2=((q>>10)&1023)/1023.;h3=((q>>20)&1023)/1023.
                    dx=px-(ix+a+h1);dy=py-(iy+c+h2);d=dx*dx+dy*dy
                    if d<b:b=d;t=h3*6.2832*7;v=1.1*(dx*np.cos(t)+dy*np.sin(t))+(h1+h2-1)*.55
            out[i,j]=v
    return out
@njit(fastmath=True)
def erode(h,K,m,dx,steps,maxs,U):
    """Implicit stream-power carving (Braun & Willett), then slope limiting."""
    R,C=h.shape;N=R*C;rec=np.empty(N,np.int32);dist=np.empty(N,np.float32);A=np.empty(N,np.float32)
    dn=np.array([-1,-1,-1,0,0,1,1,1]);de=np.array([-1,0,1,-1,1,-1,0,1])
    for s in range(steps):
        f=h.ravel()
        for i in range(R):
            for j in range(C):
                p=i*C+j;b=0.;rec[p]=p;dist[p]=1
                for k in range(8):
                    a=i+dn[k];c=j+de[k]
                    if 0<=a<R and 0<=c<C:
                        d=dx*(1.41421356 if dn[k]*de[k]!=0 else 1.);g=(h[i,j]-h[a,c])/d
                        if g>0:g*=.45+1.1*np.random.random()   # wander, or gullies run dead straight
                        if g>b:b=g;rec[p]=a*C+c;dist[p]=d
        order=np.argsort(f);A[:]=dx*dx
        for q in range(N-1,-1,-1):
            p=order[q]
            if rec[p]!=p:A[rec[p]]+=A[p]
        for q in range(N):
            p=order[q];r=rec[p]
            if r!=p:
                F=K*A[p]**m/dist[p]
                v=(f[p]+F*f[r])/(1+F);lim=f[r]+maxs*dist[p];f[p]=min(v,lim)
        h=f.reshape(R,C).copy()
        h+=U
    return h,A.copy().reshape(R,C)
gy,gx=np.gradient(h0,RES);slope=np.hypot(gx,gy);steep=np.clip((slope-.45)/.7,0,1);hill=np.clip((slope-.12)/.35,0,1)
# Broken rock at 20-300 m scale, only where the real mountain is steep.
n1=fbm(XX,YY,1/260,6,3,False,.58);n2=fbm(XX,YY,1/90,5,11,False,.55);log('noise')
h=h0+steep*(15*n1+9*n2)+(1-steep)*(1.5*n2+hill*7*n1)
# Beds of the Everest series dip about 12 degrees to the north-north-east.
dip=np.tan(np.radians(12));bed=lambda z:z+dip*(YY*np.cos(np.radians(20))+XX*np.sin(np.radians(20)))
rng=np.random.default_rng(4);tab=np.arange(3000,12000,2.);hard=np.zeros_like(tab)
for wl,a in((190,1.),(75,.8),(31,.6),(13,.4)):hard+=a*np.interp(tab,np.arange(3000,12100,wl),rng.normal(size=len(np.arange(3000,12100,wl))))
hard/=hard.std()
fine=np.zeros_like(tab)
for wl,a in((44,1.),(21,.8),(11,.5)):fine+=a*np.interp(tab,np.arange(3000,12100,wl),rng.normal(size=len(np.arange(3000,12100,wl))))
fine/=fine.std()
B=bed(h)+14*n2;ledge=np.interp(B,tab,hard).astype('f4');h=h+steep*5*ledge
h,A=erode(h.astype('f4'),.020,.45,RES,18,3.4,0.);log('eroded',float(np.abs(h-h0).max()))
# Keep the surveyed mountain at large scale and only the new detail below it.
h=G(h,.85);lo=G(h-h0,q(130));d=h-h0-lo;d=np.clip(d,-60,70);rock=h0+d*np.maximum(.25+.75*steep,.95*hill)
rock+=steep*(1.4*fbm(XX,YY,1/60,4,33,False,.55)+1.6*fbm(XX,YY,1/34,4,21,True,.6)+3.2*np.interp(bed(rock)+5*n2,tab,fine))
log('detail rms on faces',float(d[steep>.6].std()))
# ---- satellite ----
b2,b3,b4,sw=[samp(load(SRC+'_'+k)/1e4,1) for k in('B02','B03','B04','B11')]
az,el=np.radians(160),np.radians(41);s=np.array([np.sin(az)*np.cos(el),np.cos(az)*np.cos(el),np.sin(el)])
g0y,g0x=np.gradient(h0,RES);nz=1/np.sqrt(1+g0x**2+g0y**2);cosi=np.clip((-g0x*s[0]+g0y*s[1]+s[2])*nz,0,1)
@njit(parallel=True,fastmath=True)
def shade(h,sx,sy,sz,dx):
    R,C=h.shape;o=np.ones((R,C),np.float32);l=np.sqrt(sx*sx+sy*sy);ux=sx/l;uy=-sy/l;t=sz/l
    for i in prange(R):
        for j in range(C):
            m=1e9
            for k in range(3,700,3):
                a=int(i+uy*k);c=int(j+ux*k)
                if a<0 or c<0 or a>=R or c>=C:break
                z=h[i,j]+t*k*dx;m=min(m,(z-h[a,c])/(k*dx*.02+4))
                if m<-1:break
            o[i,j]=min(1,max(0,.5+.5*m))
    return o
sun=G(shade(h0,s[0],s[1],s[2],RES),q(15))*np.clip(cosi*4,0,1);ndsi=(b3-sw)/(b3+sw+1e-4)
lum=.3*b2+.4*b3+.3*b4;lit=lum/(.16+1.05*cosi*sun)
bright=np.clip((lit-.20)/(.62-.20),0,1);inshade=np.clip((ndsi-.35)/.4,0,1)*np.clip((lum-.05)/.10,0,1)
snow=np.clip(bright*sun+inshade*(1-sun),0,1)*np.clip((ndsi-.05)/.3,0,1)
log('snow cover',snow.mean(),'faces',snow[steep>.6].mean())
tex=np.log(lum+.02)-G(np.log(lum+.02),q(40));tex=np.clip(tex,-.6,.6)          # crevasses and runnels, real ones
rockrgb=np.stack([b4,b3,b2],-1);w=(1-snow)**3+1e-4;rc=np.stack([G(rockrgb[...,k]*w,q(70))/G(w,q(70)) for k in range(3)],-1);rc/=rc.mean(-1,keepdims=True)
wx=XX+22*n1+9*n2;wy=YY+22*n2-9*n1
crag=13*facet(wx,wy*.8,1/85,1)+8*facet(wx+31,wy,1/38,2)+4.5*facet(wx,wy+17,1/18,3)
rock+=steep*crag*(1.7 if NAME=='ama' else 1.)*np.clip(1.25-snow*.85,.3,1)
rough=hill*(1-steep)*(1-np.clip(snow*1.5,0,1));rock+=rough*(2.6*facet(wx,wy,1/70,8)+1.5*facet(wx,wy+9,1/28,9)+2.2*fbm(XX,YY,1/110,5,61,False,.6))
# ---- lay the snow ----
# It fills hollows and buries gentle ground; ribs and ledges stand out of it.
gy,gx=np.gradient(G(rock,q(6)),RES);sl=np.hypot(gx,gy)
hollow=np.clip((G(rock,q(28))-rock)/8,-1,1)*steep*.6+np.clip((G(rock,q(11))-rock)/2.5,-1.2,1.2)*steep*.65                    # gullies hold snow, ribs shed it
shelf=np.interp(bed(rock)+5*n2,tab,fine)*steep                       # so do ledges between beds
m=snow+(.36*hollow-.10*np.clip(sl-1.35,-1,1.5)-.07*shelf)*np.clip(1.6*snow+.25,0,1)*(1-.75*np.clip((snow-.8)/.2,0,1)*(1-steep))
hard_m=np.clip((m-.35)/.3,0,1)
top=rock+hard_m*steep*(.70*(G(rock,q(8))-rock)+1.0);flat=(1-steep)*hard_m
top+=flat*(G(rock,q(12))-rock)+flat*tex*7+flat*.8*fbm(XX,YY,1/70,4,5,False,.5)
log('covered',float((m>.5).mean()),'faces',float((m>.5)[steep>.6].mean()))
# Flutes: narrow runnels that avalanches cut straight down steep snow.
gsy,gsx=np.gradient(G(h0,q(60)),RES);an=np.arctan2(-gsy,gsx);across=np.zeros_like(h0)
for t in range(12):
    a=t*np.pi/12;u=XX*-np.sin(a)+YY*np.cos(a);v=XX*np.cos(a)+YY*np.sin(a);d_=np.abs((an-a+np.pi/2)%np.pi-np.pi/2);w_=np.clip(1-d_/(np.pi/12),0,1)
    if w_.any():across+=w_*fbm((u/24).astype('f4'),(v/210).astype('f4'),1.,3,71+0,True,.5)
top+=hard_m*steep*2.6*across;m=m+.10*steep*np.clip(1-abs(m-.5)*2,0,1)*across
log('covered',float(m.mean()),'faces',float(m[steep>.6].mean()))
top-=(XX**2+YY**2)/(2*R)
lit3=np.stack([b4,b3,b2],-1)/(.20+1.0*(cosi*sun))[...,None];w=np.clip(1-5*snow,0,1)*np.clip(cosi*sun*3,.05,1)*np.clip((.28-lit3.mean(-1))/.08,0,1)+1e-5
fill=np.stack([G(lit3[...,k]*w,q(200))/G(w,q(200)) for k in range(3)],-1);lit3=np.clip(lit3*w[...,None]+fill*(1-w[...,None]),.012,.24)
np.savez(NAME+'.npz',rgb=lit3.astype('f4'),z=top.astype('f4'),snow=m.astype('f4'),rc=rc.astype('f4'),bed=(bed(rock)+10*n2).astype('f4'),alt=rock.astype('f4'),steep=steep.astype('f4'),x=x,y=y,A=A);log('saved')
if __name__=='__main__':
    from PIL import Image
    a=slice(300,1700);gy,gx=np.gradient(top,RES);q=1/np.sqrt(1+gx**2+gy**2);S_=np.clip((gx*.8-gy*-.45*-1+.45)*q,0,1.2)
    al=.12+.73*hard_m;Image.fromarray((np.clip((.15+S_)*al,0,1)**(1/2.2)*255).astype('u1')[a,300:2200]).save(NAME+'.png')
