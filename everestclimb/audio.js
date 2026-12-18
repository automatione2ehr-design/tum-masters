let ctx,bus,wind,music=true,next=0,note=0,buffer
export function toggle(){music=!music;if(bus)bus.gain.setTargetAtTime(music?.18:0,ctx.currentTime,.16);return music}
function noise(freq){
 const n=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain()
 n.buffer=buffer;n.loop=true;f.type='bandpass';f.frequency.value=freq;f.Q.value=.7
 n.connect(f).connect(g).connect(ctx.destination);n.start()
 return [n,g]
}
export function step(ice){
 if(!ctx)return
 const [n,g]=noise(ice?3400:730),t=ctx.currentTime
 g.gain.setValueAtTime(ice?.42:.57,t);g.gain.exponentialRampToValueAtTime(.001,t+.23);n.stop(t+.24)
}
export function start(){
 if(ctx)return ctx.resume()
 ctx=new AudioContext();buffer=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate)
 const a=buffer.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1
 wind=noise(370)[1];bus=ctx.createGain();bus.gain.value=music?.18:0;bus.connect(ctx.destination)
}
export function sound(speed){
 if(!ctx)return
 const t=ctx.currentTime;wind.gain.setTargetAtTime(.065+speed*.004,t,.3)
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
