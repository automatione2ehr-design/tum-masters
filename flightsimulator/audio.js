export function sound(){
 const ctx=new AudioContext(),master=ctx.createGain(),filter=ctx.createBiquadFilter()
 filter.frequency.value=8000;master.gain.value=0;filter.connect(master).connect(ctx.destination)
 const loops=['turbojet_fan','exhaust_loop','wind'].map(name=>{
  const src=ctx.createBufferSource(),g=ctx.createGain()
  src.connect(g).connect(filter);g.gain.value=0;src.loop=true
  fetch('citation/'+name+'.wav').then(res=>res.arrayBuffer()).then(buf=>ctx.decodeAudioData(buf)).then(b=>{src.buffer=b;src.start()}).catch(console.warn)
  return {src,g}
 })
 let next=1,warningTime=0,last=0,disabled=true
 function say(message){
  if(!window.speechSynthesis||speechSynthesis.speaking)return
  const call=new SpeechSynthesisUtterance(message)
  call.lang='en-US';call.rate=1.06;call.volume=.52;speechSynthesis.speak(call)
 }
 return (s,enabled,inside,warning)=>{
  const now=ctx.currentTime
  if(!enabled&&!disabled)window.speechSynthesis?.cancel()
  disabled=!enabled
  master.gain.setTargetAtTime(enabled?.39:0,now,.1)
  if(!enabled)return
  filter.frequency.setTargetAtTime(inside?1100:7000,now,.18)
  loops.forEach(({src,g},i)=>{
   src.playbackRate.setTargetAtTime(i===2?.58+s.speed*.004:.53+s.throttle*.77,now,.24)
   g.gain.setTargetAtTime([.08+.21*s.throttle,.13+.25*s.throttle,.1+s.speed*.002+s.storm*.32][i],now,.22)
  })
  if(last>s.clock){next=2;warningTime=0}
  last=s.clock
  if(warning&&s.clock>warningTime){
   const o=ctx.createOscillator(),g=ctx.createGain()
   o.frequency.value=570;o.connect(g).connect(master);g.gain.setValueAtTime(.26,now)
   g.gain.exponentialRampToValueAtTime(.001,now+.52);o.start();o.stop(now+.56)
   say(s.stall?'Stall. Lower nose.':'Terrain. Pull up.');warningTime=s.clock+4
  }else if(s.clock>next){
   say(s.assist==='departure'?'Citation two, Lukla radio, runway two four, cleared for departure.':s.assist==='arrival'?'Citation two, runway zero six in sight, cleared to land.':s.storm>.5?'Citation two, expect turbulence over the ridge.':'Citation two, Khumbu traffic, maintain visual separation.')
   next=s.clock+85
  }
 }
}
