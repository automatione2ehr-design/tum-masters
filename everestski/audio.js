// An original drift-phonk loop and all effects, synthesized. Every sound takes
// a time, so a finished clip can be rendered offline from its list of events.
const {sin,PI,random,tanh,min,max,pow}=Math
export function studio(ctx,out=ctx.destination){
 const master=ctx.createGain(),comp=ctx.createDynamicsCompressor(),tone=ctx.createBiquadFilter(),music=ctx.createGain(),fx=ctx.createGain()
 comp.threshold.value=-13;comp.ratio.value=5;comp.attack.value=.004;comp.release.value=.16
 tone.type='lowpass';tone.frequency.value=19000;music.gain.value=.62;fx.gain.value=.9
 music.connect(tone).connect(master);fx.connect(master);master.connect(comp).connect(out)
 const noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=random()*2-1
 const curve=new Float32Array(1024);for(let i=0;i<1024;i++)curve[i]=tanh((i/512-1)*3.2)
 const duck=ctx.createGain();duck.connect(music)
 const echo=ctx.createDelay(1),wet=ctx.createGain(),back=ctx.createGain();echo.delayTime.value=60/142*.75;wet.gain.value=.24;back.gain.value=.36
 echo.connect(back).connect(echo);echo.connect(wet).connect(duck)
 const hiss=(dest,f,q,type='bandpass')=>{const s=ctx.createBufferSource(),b=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=noise;s.loop=true;b.type=type;b.frequency.value=f;b.Q.value=q;g.gain.value=0;s.connect(b).connect(g).connect(dest);s.start(0);return {g:g.gain,f:b.frequency}}
 const wind=hiss(fx,480,.6),carve=hiss(fx,2600,.7),rumble=hiss(fx,95,.8,'lowpass')
 function shot(dest,t,f,q,vol,len,type='bandpass',to){
  const s=ctx.createBufferSource(),b=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=noise;s.loop=true;b.type=type;b.Q.value=q;b.frequency.setValueAtTime(f,t);if(to)b.frequency.exponentialRampToValueAtTime(to,t+len)
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0008,t+len);s.connect(b).connect(g).connect(dest);s.start(t,random()*2);s.stop(t+len+.02)
 }
 function note(dest,t,type,f0,f1,vol,len,glide=.05,attack=.002){
  const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);if(f1!==f0)o.frequency.exponentialRampToValueAtTime(f1,t+glide)
  g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol,t+attack);g.gain.exponentialRampToValueAtTime(.0008,t+len);o.connect(g).connect(dest);o.start(t);o.stop(t+len+.02);return o
 }
 // --- Music: 142 bpm in F minor, sixteen steps a bar ----------------------
 const BEAT=60/142,STEP=BEAT/4,hz=n=>440*pow(2,(n-69)/12)
 const drive=ctx.createWaveShaper(),dg=ctx.createGain();drive.curve=curve;dg.gain.value=.34;drive.connect(dg).connect(duck)
 const bell=ctx.createBiquadFilter();bell.type='bandpass';bell.frequency.value=1750;bell.Q.value=.8;const bg=ctx.createGain();bg.gain.value=.30;bell.connect(bg);bg.connect(duck);bg.connect(echo)
 const A=[65,0,0,65,0,0,68,0,65,0,0,63,0,60,0,0],C=[65,0,0,65,0,0,72,0,70,0,68,0,65,0,63,0],D=[61,0,0,61,0,0,68,0,65,0,0,63,0,61,0,0],E=[60,0,0,60,0,64,0,67,0,0,70,0,67,0,64,0]
 const riff=[A,C,A,C,D,D,E,E],root=[29,29,29,32,25,25,24,24]
 let at=0,step=0
 function begin(t){at=t;step=0}
 function bar(t,i,n){
  const s=n%16,b=(n/16|0),part=b%16,phrase=b%8,r=root[phrase],m=riff[phrase][s],quiet=part>=14&&part<15
  if(!quiet&&(s===0||s===6||s===10||(phrase%2&&s===13))){
   note(duck,t,'sine',150,43,1.0,.34,.09);shot(duck,t,3500,.6,.22,.02)
   duck.gain.cancelScheduledValues(t);duck.gain.setValueAtTime(1,t)
   note(drive,t+.01,'sine',hz(r+(s===13?12:0))*1.5,hz(r+(s===10?3:0)),1.05,s===6?.36:.55,.05,.006)
  }
  if(s===4||s===12){shot(duck,t,1900,.8,.75,.17);shot(duck,t+.012,1300,.7,.38,.11);note(duck,t,'triangle',220,150,.24,.09)}
  if(!quiet){if(s%2===0)shot(duck,t,9500,.8,s%4===2?.24:.14,s%8===6?.15:.045,'highpass');if(part%4===3&&s>11)for(let k=0;k<2;k++)shot(duck,t+k*STEP/2,8800+s*160,.8,.15,.03,'highpass')}
  if(m&&(b>0||s<16)){const f=hz(m+12),len=.19;for(const [k,v] of [[1,.62],[1.482,.45]]){note(bell,t,'square',f*k,f*k,v,len);}}
  if(m&&part>7){const o=note(echo,t,'sawtooth',hz(m-12),hz(m-12),.10,.22)}
  if(s===0&&phrase%4===0)for(const k of [0,3,7])note(duck,t,'sawtooth',hz(r+24+k),hz(r+24+k),.030,BEAT*15,.05,.5)
  if(n%256===240)shot(duck,t,400,1.4,.28,STEP*16,'bandpass',7000)
 }
 function fill(until){while(at<until){bar(at,0,step++);at+=STEP}}
 // --- Effects ----------------------------------------------------------------
 const play={
  lip:(t,p)=>{shot(fx,t,700,.9,.30,.5,'bandpass',2600)},
  land:(t,p)=>{note(fx,t,'sine',95+20*p,36,.55+.5*p,.26,.12);shot(fx,t,900,.5,.45+.4*p,.35,'lowpass',220);shot(fx,t,4200,.5,.24,.28)},
  trick:(t,p)=>{const b=[0,3,7,10,12,15,19,22][min(7,p|0)];for(const [i,k] of [0,7,12].entries())note(fx,t+i*.055,'triangle',hz(77+b+k-12),hz(77+b+k-12),.15,.4)},
  near:(t,p)=>{shot(fx,t,2600,1.6,.62,.30,'bandpass',420)},
  rail:(t)=>{note(fx,t,'square',1870,1810,.10,.22);note(fx,t,'triangle',3120,3000,.14,.4);shot(fx,t,5200,2.5,.35,.12)},
  grind:(t)=>{shot(fx,t,3900+random()*1600,4,.13,.09)},
  crash:(t,p)=>{note(fx,t,'sine',130,28,1.2,.6,.3);shot(fx,t,2200,.4,1.0,.9,'lowpass',160);shot(fx,t+.12,900,.5,.55,.5);tone.frequency.cancelScheduledValues(t);tone.frequency.setTargetAtTime(420,t,.08)},
  avalanche:(t)=>{note(fx,t,'sine',62,30,1.1,2.4,2);shot(fx,t,240,.6,.9,2.6,'lowpass',90);shot(fx,t,1500,.8,.35,.5)},
  hero:(t)=>{for(const [i,k] of [0,4,7,12,16].entries())note(fx,t+i*.05,'square',hz(72+k),hz(72+k),.07,.6);shot(fx,t,3000,.5,.4,.9,'highpass',9000)},
  thud:(t,p)=>{note(fx,t,'sine',110,40,.6*p,.18,.1);shot(fx,t,700,.5,.5*p,.2,'lowpass',200)},
  slow:(t,p)=>{tone.frequency.cancelScheduledValues(t);tone.frequency.setTargetAtTime(p?900:19000,t,p?.05:.09);if(p)note(fx,t,'sine',70,38,.7,.7,.5)},
  drop:(t)=>{tone.frequency.cancelScheduledValues(t);tone.frequency.setTargetAtTime(19000,t,.05)}
 }
 const set=(p,v,t,k=.07)=>p.setTargetAtTime(v,t,k)
 return {master,music,fx,begin,fill,
  play(name,t,p=0){play[name]?.(t,p)},
  // speed 0..1, carve 0..1, avalanche 0..1
  // No constant hiss: soft air only in flight, a low brush only in hard turns.
  bed(t,speed,edge,air,slide){set(wind.g,air?.035*speed:0,t,.15);set(wind.f,260+200*speed,t,.15);set(carve.g,air||edge<.35?0:.05*(edge-.35)/.65,t,.06);set(carve.f,900,t);set(rumble.g,.7*slide,t,.25)}}
}
