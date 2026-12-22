"""Original 30 second score for the Everest reel. python3 score.py out.wav

80 BPM, so one bar is one three second scene. Every scene starts on the bar
and its key word lands on beat two. Written from scratch with numpy."""
import sys,wave
import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve
SR=48000;BEAT=.75;BAR=3.;N=int(30*SR);rng=np.random.default_rng(8848)
T=lambda d:np.arange(int(d*SR))/SR
def band(x,lo=None,hi=None,o=2):
    if lo and hi:s=butter(o,[lo,hi],'band',fs=SR,output='sos')
    elif lo:s=butter(o,lo,'high',fs=SR,output='sos')
    else:s=butter(o,hi,'low',fs=SR,output='sos')
    return sosfilt(s,x)
noise=lambda d:rng.standard_normal(int(d*SR))
bus={k:np.zeros((N,2)) for k in('drums','music','fx','wet')}
def put(b,x,at,gain=1,pan=0,wet=0):
    """Mix in, wrapping past the end so the loop has no seam."""
    i=(int(round(at*SR))+np.arange(len(x)))%N
    y=np.c_[x*np.cos((pan+1)*np.pi/4),x*np.sin((pan+1)*np.pi/4)]*gain*1.414
    np.add.at(bus[b],i,y)
    if wet:np.add.at(bus['wet'],i,y*wet)
def fade(x,a=.002,r=.01):
    a,r=int(a*SR),int(r*SR);x=x.copy();x[:a]*=np.linspace(0,1,a);x[-r:]*=np.linspace(1,0,r);return x
def kick():
    t=T(.42);return fade(np.tanh(2.4*np.sin(2*np.pi*(46*t+22*(1-np.exp(-t*28))/4.4))*np.exp(-t*7))+.25*np.exp(-t*400))
def snare():
    t=T(.34);return fade(np.tanh(1.8*(.55*np.sin(2*np.pi*188*t)*np.exp(-t*24)+band(noise(.34),900,9000)*.8*np.exp(-t*15))))
def hat(d=.05):
    t=T(d);return fade(band(noise(d),7500,o=4)*np.exp(-t*(3/d)),.001,.004)
def sub(f,d,to=None):
    t=T(d);g=f*np.ones_like(t) if to is None else f*(to/f)**np.clip((t-d*.45)/(d*.4),0,1)
    p=2*np.pi*np.cumsum(g+f*1.6*np.exp(-t*40))/SR
    return fade(np.tanh(2.2*np.sin(p))*np.exp(-t*1.1/d),.003,.05)
def impact(d=2.6):
    t=T(d);return fade(np.tanh(2*np.sin(2*np.pi*(34*t+5*(1-np.exp(-t*9))))*np.exp(-t*2.1))+band(noise(d),hi=1400)*.7*np.exp(-t*7),.002,.3)
def swell(d,lo=300,hi=9000):
    t=T(d);u=t/d;x=noise(d);out=np.zeros_like(x);edges=np.geomspace(lo,hi,9)
    for k,(a,b) in enumerate(zip(edges,edges[1:])):out+=band(x,a,b)*np.exp(-((u-(k+.7)/8)**2)/.05)
    return fade(out*u**2,.01,.012)
def bell(f,d=1.5):
    t=T(d);m=np.sin(2*np.pi*f*2.76*t)*np.exp(-t*7)
    return fade(np.sin(2*np.pi*f*t+1.6*m)*np.exp(-t*3.6)+.35*np.sin(2*np.pi*f*2.003*t)*np.exp(-t*6),.002,.1)
def cow(f,d=.3):
    t=T(d);s=np.sign(np.sin(2*np.pi*f*t))+np.sign(np.sin(2*np.pi*f*1.482*t))
    return fade(band(np.tanh(s),f*.9,f*5)*np.exp(-t*11),.002,.02)
def pad(fs,d):
    t=T(d);x=0
    for f in fs:
        for c in(-.006,0,.005):x=x+((f*(1+c)*t+rng.random())%1*2-1)
    return fade(band(x,120,1100),.12,.25)/len(fs)
note=lambda m:440*2**((m-69)/12)
K,S,I=kick(),snare(),impact()
# D minor, dark: Dm, Bb, Gm, A.
roots=[38,38,34,31,33,38,34,31,33,38]
chords={38:[62,65,69],34:[58,62,65],31:[55,58,62],33:[57,61,64]}
hook=[74,None,81,77,None,76,74,73]            # eighths, unresolved on C sharp
quiet={0,7,9}
for b in range(10):
    at=b*BAR;r=roots[b];slam=at+BEAT
    put('music',pad([note(m) for m in chords[r]],BAR+.2),at,.10 if b in quiet else .13,wet=.4)
    if b!=9:put('fx',I,at,.5 if b else .8,wet=.25)
    if b<9:put('fx',swell(.42,500,10000),at+BAR-.42,.42,pan=.4*(-1)**b,wet=.15)
    if b!=9:                                   # the key word
        put('drums',S,slam,.95,wet=.35);put('drums',K,slam,.8);put('fx',impact(1.),slam,.34)
    if b==0:
        for k in range(8):put('drums',hat(.03),k*BEAT/2,.35,pan=.5*(-1)**k,wet=.3)
        for k in(1.5,1.72,2.25,2.42):put('drums',K,k,.55)
        put('fx',swell(1.5),1.5,.55,wet=.2)
    elif b==7:                                 # thin air: only a heartbeat
        for k in(0,.22,1.5,1.72,2.25,2.47):put('drums',band(K,hi=160),at+k,.8)
        for k in(1.05,2.05):
            t=T(.8);put('fx',band(noise(.8),500,2600)*np.sin(np.pi*t/.8)**2,at+k,.22,wet=.3)
        put('fx',swell(.9),at+2.1,.4)
    elif b<9:
        for k in(0,.75,1.25,2.25)if b%2 else(0,.5,1.75,2.5):put('drums',K,at+k*BEAT*(4/3)*.75 if k!=0 else at,.95)
        put('drums',S,at+3*BEAT,.85,wet=.2)
        steps=16
        for k in range(steps):
            put('drums',hat(.11 if k%8==6 else .04),at+k*BAR/steps,.34 if k%2==0 else .2,pan=.25)
        if b%2==0:
            for k in range(6):put('drums',hat(.03),at+BAR-BEAT/2+k*BEAT/12,.16+.03*k,pan=-.3)
        for k,d in((0,.72),(1.25*BEAT,.6),(2.5*BEAT,1.05)):put('music',sub(note(r),d,note(r+(12 if k>1.5 and b%2 else 0))),at+k,.5)
    # The question everyone wants closed: same tune, never landing until the end.
    if b!=9:
        for k,m in enumerate(hook):
            if m and not(b==0 and k==0):
                m2=m+(1 if r==34 and m==73 else 0)
                put('music',bell(note(m2)),at+k*BEAT/2,.17 if b in quiet else .15,pan=.35*(-1)**k,wet=.55)
                if b in(3,4,5,6,8):put('music',cow(note(m2-12)),at+k*BEAT/2,.13 if b<5 else .17,pan=-.15,wet=.15)
# Scene sounds.
def crack(d=.5):
    x=np.zeros(int(d*SR))
    for _ in range(16):
        i=int(rng.random()**2*d*.8*SR);c=band(noise(.04),1500,9000)*np.exp(-T(.04)*110);x[i:i+len(c)]+=c[:len(x)-i]*rng.uniform(.3,1)
    return x
put('fx',crack(.9),3.05,.5,wet=.6);put('fx',crack(.6),3.8,.6,wet=.6)
for k,f in((0,510),(.75,470),(1.5,530),(2.25,490)):
    t=T(.5);put('fx',fade(sum(np.sin(2*np.pi*f*q*t)*np.exp(-t*(9+q*3)) for q in(1,2.71,5.2))),6+k,.13,wet=.5)
t=T(3.);put('fx',fade(band(noise(3.),hi=170)*(t/3)**1.2,.05,.1),9,.8)
for k in range(26):
    q=T(.07);f=rng.uniform(350,900);put('fx',fade(np.sin(2*np.pi*(f*q+f*5*q*q))*np.sin(np.pi*q/.07)),12+rng.random()*2.8,.10,pan=rng.uniform(-.6,.6),wet=.2)
for at,d,g in((15,3,.5),(18,3,.85)):
    t=T(d);c=noise(d);w=sum(band(c,f,f*1.25)*(.5+.5*np.sin(2*np.pi*r*t+p)) for f,r,p in((420,.5,0),(640,.8,2),(980,1.1,4)));put('fx',fade(w,.1,.15),at,g,wet=.2)
for k in(.36,1.1,1.83,2.56):put('fx',crack(.12),24+k,.45,wet=.3)
put('fx',swell(1.5,200,12000),25.5,.7,wet=.1)
# Reveal: everything stops, one tick, then the tune finally lands on D.
put('drums',hat(.03),27.375,.5,wet=.8)
at=27+BEAT
put('fx',I,at,1.15,wet=.4);put('drums',S,at,1.,wet=.5);put('drums',K,at,1.)
put('music',pad([note(m) for m in(50,57,62,65,69,74)],2.1),at,.42,wet=.5)
put('music',sub(note(26),2.1),at,.6)
for k,m in enumerate((86,81,77,74,81,86)):put('music',bell(note(m)),at+k*BEAT/2,.24,pan=.3*(-1)**k,wet=.6)
put('fx',swell(.9),29.1,.75)                   # pulls into the first frame again
n=int(2.4*SR);t=np.arange(n)/SR
ir=np.c_[rng.standard_normal(n),rng.standard_normal(n)]*np.exp(-t*2.8)[:,None];ir/=np.sqrt((ir**2).sum(0))
for c in(0,1):
    w=fftconvolve(band(bus['wet'][:,c],220),ir[:,c]);np.add.at(bus['fx'][:,c],np.arange(len(w))%N,w*.55)
# Duck the music under kicks, leave a true gap before the reveal.
env=np.abs(bus['drums']).max(1);env=band(np.minimum(env,1),hi=9,o=1);bus['music']*=(1-.5*np.clip(env*3,0,1))[:,None]
mix=bus['drums']*.8+bus['music']*1.05+bus['fx']*.62
g=np.ones(N);a,b_=int(27.02*SR),int(27.72*SR);g[a:b_]=.16;r=int(.03*SR);g=np.convolve(np.r_[np.ones(r),g,np.ones(r)],np.ones(r)/r,'same')[r:-r];mix*=g[:,None]
mix=np.c_[band(mix[:,0],28),band(mix[:,1],28)]
# Most people hear this on a phone: tame the sub and add harmonics above it.
low=np.c_[band(mix[:,0],hi=130),band(mix[:,1],hi=130)]
grit=np.tanh(low*3);grit=np.c_[band(grit[:,0],180,900),band(grit[:,1],180,900)]
mix=(mix-low*.55)+grit*.5
mix=np.tanh(mix*1.1)*.66
with wave.open(sys.argv[1],'wb') as f:f.setnchannels(2);f.setsampwidth(2);f.setframerate(SR);f.writeframes((mix*32767).astype('<i2').tobytes())
for b in range(10):x=mix[int(b*3*SR):int((b*3+3)*SR)];print(b,'rms %.1f dB'%(20*np.log10(np.sqrt((x**2).mean()))),'gap',end=' ')
