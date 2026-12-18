let ctx,bus,wind,music=true,next=0,note=0,buffer
export function toggle(){music=!music;if(bus)bus.gain.setTargetAtTime(music?.18:0,ctx.currentTime,.16);return music}
function noise(freq){
 const n=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain()
 n.buffer=buffer;n.loop=true;f.type='bandpass';f.frequency.value=freq;f.Q.value=.7
 n.connect(f).connect(g).connect(ctx.destination);n.start()
 return [n,g]
}
// Five distinct takes for each contact, on a 600 ms grid.
const surfaces=['snow','ice','rock','ladder','axe','skid']
const samples=fetch(new URL('./boots.mp3',import.meta.url))
 .then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer()}).catch(()=>null)
const lastTake=new Map()
let bank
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
 source.buffer=bank
 source.playbackRate.value=.947+Math.random()*.092+side*.012
 pan.pan.value=side*.17
 g.gain.value=(type==='axe'?.64:.51)*weight*(.93+Math.random()*.12)
 source.connect(g).connect(pan).connect(ctx.destination)
 source.start(t,(5*i+take)*.6,.598)
}
export function start(){
 if(ctx)return ctx.resume()
 ctx=new AudioContext({latencyHint:'interactive'})
 samples.then(async bytes=>{if(bytes)bank=await ctx.decodeAudioData(bytes)}).catch(console.warn)
 buffer=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate)
 const a=buffer.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1
 wind=noise(370)[1];wind.gain.value=.05;bus=ctx.createGain();bus.gain.value=music?.18:0;bus.connect(ctx.destination)
}
export function sound(speed){
 if(!ctx)return
 const t=ctx.currentTime;wind.gain.setTargetAtTime(.055+speed*.0024,t,.3)
 if(next>t)return
 next=t+1.16
 const root=[50,45,47,43,50,52,43,45][Math.floor(note/8)%8]
 const notes=[root+[12,19,26,28,23,19,14,19][note%8]]
 if(note%8===0)notes.push(root-12,root,root+7)
 notes.forEach((m,i)=>{
  const o=ctx.createOscillator(),g=ctx.createGain()
  o.frequency.value=440*2**((m-69)/12);g.gain.setValueAtTime(0,t)
  g.gain.linearRampToValueAtTime(i?.14:.21,t+(i?1.9:.07))
  g.gain.exponentialRampToValueAtTime(.0001,t+(i?12:5))
  o.connect(g).connect(bus);o.start();o.stop(t+12)
 });note++
}
