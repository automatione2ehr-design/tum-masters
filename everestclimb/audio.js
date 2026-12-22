let ctx,out,level=.8,bus,wind,music=true,next=0,note=0,buffer
export function volume(v){level=v*v;out?.gain.setTargetAtTime(level,ctx.currentTime,.05)}
export function toggle(){music=!music;if(bus)bus.gain.setTargetAtTime(music?.18:0,ctx.currentTime,.16);return music}
function noise(freq){
 const n=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain()
 n.buffer=buffer;n.loop=true;f.type='bandpass';f.frequency.value=freq;f.Q.value=.7
 n.connect(f).connect(g).connect(out);n.start()
 return [n,g]
}
// Five distinct takes for each contact, on a 600 ms grid.
const surfaces=['snow','ice','rock','ladder','axe','skid']
const samples=fetch(new URL('./boots.mp3',import.meta.url))
 .then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer()}).catch(()=>null)
const lastTake=new Map()
let mask,echo,depth=0,loaded=false,crackAt=12,bank,crunch,breath,space,previousClip=true
const recording=fetch(new URL('./crunch.mp3',import.meta.url)).then(r=>r.arrayBuffer()).catch(()=>null)
export function step(type,side=0,weight=1){
 if(!ctx||ctx.state!=='running')return
 const t=ctx.currentTime
 if(!bank){
  const [n,g]=noise(type==='snow'?650:2200)
  g.gain.setValueAtTime(.24*weight,t);g.gain.exponentialRampToValueAtTime(.001,t+.16);n.stop(t+.17)
  return
 }
 const i=surfaces.indexOf(type)
 let take=Math.floor(Math.random()*5)
 if(lastTake.get(type)===take)take=(take+1+Math.floor(Math.random()*4))%5
 lastTake.set(type,take)
 const source=ctx.createBufferSource(),g=ctx.createGain(),pan=ctx.createStereoPanner()
 const field=crunch&&(type==='snow'||type==='ice')
 source.buffer=field?crunch:bank
 if(field&&type==='ice')step('ladder',side,weight*.24)
 source.playbackRate.value=(field&&type==='ice'?1.11:type==='snow'?.99-.14*depth:.947)+Math.random()*.092+side*.012
 pan.pan.value=side*.17
 g.gain.value=(type==='axe'?.64:.51)*weight*(.93+Math.random()*.12)
 source.connect(g).connect(pan).connect(out)
 if(type==='axe'||type==='ladder')pan.connect(echo)
 if(type==='snow'&&depth>.18){
  const [crust,level]=noise(540-250*depth)
  level.gain.setValueAtTime(.085*depth*weight,t)
  level.gain.exponentialRampToValueAtTime(.0001,t+.12+.21*depth)
  crust.stop(t+.4)
 }
 // The field recording has a single five-take bank. Ice layers it with
 // metal and must never seek to the second bank of the longer effects file.
 source.start(t,((field?0:5*i)+take)*.6,.598)
}
export function start(){
 if(ctx)return ctx.resume()
 ctx=new AudioContext({latencyHint:'interactive'})
 out=ctx.createGain();out.gain.value=level;out.connect(ctx.destination)
 recording.then(async bytes=>{if(bytes)crunch=await ctx.decodeAudioData(bytes)}).catch(console.warn)
 samples.then(async bytes=>{if(bytes)bank=await ctx.decodeAudioData(bytes)}).catch(console.warn)
 buffer=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate)
 const a=buffer.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1
 // The late return is filtered and quieter, with no feedback path.
 echo=ctx.createDelay(1);echo.delayTime.value=.27
 const wall=ctx.createBiquadFilter(),wet=ctx.createGain()
 wall.frequency.value=940;wet.gain.value=.13
 echo.connect(wall).connect(wet).connect(out)
 mask=noise(2180)[1];mask.gain.value=0
 breath=noise(1060)[1];breath.gain.value=0
 space=ctx.createPanner();space.panningModel='HRTF';space.rolloffFactor=0
 wind=noise(370)[1];wind.disconnect();wind.connect(space).connect(out);wind.gain.value=.05;bus=ctx.createGain();bus.gain.value=music?.18:0;bus.connect(out)
}
export function sound(speed,yaw,state,active,id,clock,cover){
 if(!ctx)return
 const t=ctx.currentTime
 wind.gain.setTargetAtTime(active?.043+speed*.0022+state.stumble*.032:0,t,.3)
 space.positionX.setTargetAtTime(Math.cos(yaw),t,.08)
 space.positionZ.setTargetAtTime(-Math.sin(yaw),t,.08)
 depth=Math.min(1,.17+cover+.11*Math.sin(clock*.25))
 const strain=1-state.energy/100
 const wall=id===1||id===3||id===6
 echo.delayTime.setTargetAtTime(wall?.138:.31,t,.6)
 const cycle=.5+.5*Math.sin(state.breath)
 breath.gain.setTargetAtTime(active?(.019+.13*strain+id*.004)*cycle**2:0,t,.06)
 const oxygen=state.vitals.oxygen>0&&id>=4
 mask.gain.setTargetAtTime(active&&oxygen?(.027+.043*strain)*(1-cycle)**3:0,t,.047)
 if(state.clip&&state.taut&&!loaded)step('ladder',.65,.37)
 loaded=state.clip&&state.taut
 if(state.clip!==previousClip){step('ladder',-.5,.46);previousClip=state.clip}
 if(!active)return
 if((id===1||id===3)&&t>crackAt){
  crackAt=t+13+Math.random()*15
  const side=Math.random()<.5?-1:1
  step('axe',side,.33)
  const [crack,gain]=noise(175)
  const bearing=ctx.createStereoPanner()
  bearing.pan.value=side*.76;gain.disconnect();gain.connect(bearing).connect(out)
  bearing.connect(echo)
  gain.gain.setValueAtTime(.22,t)
  gain.gain.exponentialRampToValueAtTime(.001,t+1.32);crack.stop(t+1.4)
 }
 if(next>t)return
 next=t+1.16-.17*strain-.025*id
 const root=[50,45,47,43,50,52,43,45][Math.floor(note/8)%8]
 const notes=[root+[12,19,26,28,23,19,14,19][note%8]]
 if(note%8===0)notes.push(root-12,root,root+7)
 if(id>=5&&note%4===0)notes.push(root+7,root+19)
 notes.forEach((m,i)=>{
  const o=ctx.createOscillator(),g=ctx.createGain()
  // Sustain a detuned string section beneath the plucked melody at altitude.
  if(i&&id>=4){
   o.type='triangle'
   const filter=ctx.createBiquadFilter()
   filter.frequency.value=520+id*82+strain*240;filter.connect(g)
   for(const cents of [-7,6]){
    const bow=ctx.createOscillator(),level=ctx.createGain()
    bow.type='sawtooth';bow.frequency.value=440*2**((m-69)/12);bow.detune.value=cents
    level.gain.value=.17;bow.connect(level).connect(filter)
    bow.start();bow.stop(t+12)
   }
  }
  o.frequency.value=440*2**((m-69)/12);g.gain.setValueAtTime(0,t)
  g.gain.linearRampToValueAtTime(i?.14:.21,t+(i?1.9:.07))
  g.gain.exponentialRampToValueAtTime(.0001,t+(i?12:5))
  o.connect(g).connect(bus);o.start();o.stop(t+12)
 });note++
}
export function rumble(side){
 if(!ctx)return
 const t=ctx.currentTime,[n,g]=noise(92)
 const pan=ctx.createStereoPanner()
 pan.pan.value=side*.82;g.disconnect();g.connect(pan).connect(out)
 g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(.76,t+1.4)
 g.gain.exponentialRampToValueAtTime(.001,t+6);n.stop(t+6)
 pan.connect(echo)
 step('axe',side,.68)
}
