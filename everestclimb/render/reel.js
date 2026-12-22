import {Muxer,ArrayBufferTarget} from './mp4-muxer.js'
const {sin,cos,floor,max,min,abs,atan}=Math,$=id=>document.getElementById(id)
const W=1080,H=1920,FPS=30,query=new URLSearchParams(location.search)
// ?frames=6 renders a short check of every scene, ?scale=.5 draws the game
// at half size on slow machines and turns off the cinematic pass.
const LENGTH=Math.max(1,Math.min(90,+query.get('frames')||90))
// Each shot is three seconds. t runs from `from`, so the last shot leads
// straight into the first when the video loops.
const summit={id:7,z:158.2,summit:true,calm:true,fov:.95,
 look(c,p,r,t){const a=2.2+t*.36,d=3.6+t*.55;c.position.set(p.x+sin(a)*d,p.y+.75+t*.16,p.z+cos(a)*d);return [p.x,p.y+.55,p.z]}}
const shots=[
 {...summit,time:14.2,from:3,text:['THERE ARE','*SEA FOSSILS*','ON TOP OF EVEREST']},
 {id:6,z:46,time:16,calm:true,fov:.95,text:['470 MILLION','YEARS AGO THE SUMMIT','WAS A *SEAFLOOR*'],
  act(g,i){g.keys.add('KeyW');g.keys.delete('KeyQ');g.keys.delete('KeyC');if(i%15<9)g.keys.add(floor(i/15)%2?'KeyQ':'KeyC')},
  look(c,p,r,t){const a=2.5-t*.18,x=p.x+sin(a)*3.1,z=p.z+cos(a)*3.1;c.position.set(x,max(p.y+.4+t*.1,r.ground(x,z)+.35),z);return [p.x,p.y+.8,p.z+.5]}},
 {id:1,z:22,time:40,calm:true,fov:1.05,text:['THIS ICE MOVES','ABOUT *1 METRE*','EVERY DAY'],
  act(g){g.keys.add('KeyW')},
  look(c,p,r,t){c.position.set(p.x-1.6-t*.25,p.y+1.7+t*.5,p.z-4.2-t*.3);return [p.x+.5,p.y+.5,p.z+4]}},
 {id:1,z:34.6,time:40,calm:true,fov:1,text:['CLIMBERS CROSS IT','ON *LADDERS*','IN SPIKED BOOTS'],
  act(g,i,t,r){g.keys.add('KeyW');g.keys.add('ShiftLeft');const p=g.sim.p;g.aim(atan((r.line(41)-r.line(33))/8+(r.line(p.z)-p.x)*2))},
  look(c,p,r,t){c.position.set(p.x+2.6-t*.5,p.y+1.5-t*.2,p.z+3.4-t*.25);return [p.x,p.y+.62,p.z]}},
 {id:2,z:52,time:40,calm:true,fov:1.05,text:['PARTS OF THE ROUTE','CAN *BREAK*','OVERNIGHT'],
  act(g,i,t){g.danger.slide={t:1+t,warn:5.5,front:94-t*15,side:1};if(t>1.2)g.keys.add('KeyF')},
  look(c,p,r,t,i){const s=.02*t;c.position.set(p.x-.9+sin(i*2.1)*s,p.y+.75+sin(i*2.9)*s,p.z-3.1);return [p.x+.2,p.y+1.1,p.z+6]}},
 {id:0,z:6,time:6,calm:true,fov:1,text:['AT THE SUMMIT','WATER BOILS AT','JUST *72°C*'],
  act(g){g.keys.add('KeyW')},
  look(c,p,r,t){c.position.set(p.x+1.5-t*.35,p.y+.35,p.z+3.1);return [p.x-.2,p.y+.55,p.z]}},
 {id:4,z:40,time:572,calm:true,fov:1.1,text:['IT MAY GET','AS COLD AS','*-49°C* UP THERE'],
  act(g){g.keys.add('KeyW')},
  look(c,p,r,t){c.position.set(p.x-1.3+t*.3,p.y-.25,p.z-3);return [p.x+.2,p.y+1.25,p.z+1.5]}},
 {id:7,z:84,time:90,fov:.95,text:['WINDS HAVE HIT','AN ESTIMATED','*280 KM/H*'],
  act(g){g.keys.add('KeyW');g.keys.add('ShiftLeft');g.danger.white=1;g.danger.gust=.5},
  look(c,p,r,t,i){const s=.018;c.position.set(p.x+2.6+sin(i*2.3)*s,p.y+.45+sin(i*3.1)*s,p.z+2.5-t*.5);return [p.x,p.y+.65,p.z]}},
 {id:5,z:60,time:20,calm:true,fov:1.05,text:['EACH BREATH HOLDS','*1/3 THE OXYGEN*','OF SEA LEVEL'],
  act(g){g.keys.add('KeyW')},
  look(c,p,r,t){c.position.set(p.x-3.4-t*.5,p.y+1.7+t*.4,p.z-3.6-t*.4);return [p.x+.3,p.y+.5,p.z+2]}},
 {...summit,time:13,from:0,text:['BUT THE','*WEIRDEST*','PART?']}
]
const SCALE=max(.2,min(1,+query.get('scale')||1))
if(SCALE<1)$('quality').checked=false
const FRAMES=shots.length*LENGTH
const out=$('preview'),ctx=out.getContext('2d',{alpha:false});out.width=W;out.height=H
const status=(text,part)=>{$('status').textContent=text;if(part!==undefined)$('rendered').value=part}
function layer(w,h,draw){const c=new OffscreenCanvas(w,h);draw(c.getContext('2d'));return c}
function caption(lines){
 return layer(W,900,g=>{
  g.textBaseline='top';g.lineJoin='round';g.lineWidth=18;g.strokeStyle='#08101c'
  let y=30
  for(const line of lines){
   let size=line.includes('*')?176:112
   const plain=line.replaceAll('*','')
   do g.font=(size-=2)+'px Barlow';while(g.measureText(plain).width>930)
   const place=paint=>{let x=(W-g.measureText(plain).width)/2;line.split('*').forEach((part,k)=>{paint(part,x,k%2);x+=g.measureText(part).width})}
   g.shadowColor='#040c1acc';g.shadowBlur=42;place((s,x)=>g.strokeText(s,x,y))
   g.shadowBlur=0;place((s,x,hot)=>{g.fillStyle=hot?'#ffa434':'#fff';g.fillText(s,x,y)})
   y+=size*1.06
  }
 })
}
let captions,shade
function compose(source,index,k){
 const first=index===0,last=index===shots.length-1
 const u=k*90/LENGTH,cut=first?0:max(0,1-u/7),zoom=1+.07*cut*cut
 const sw=source.width/zoom,sh=source.height/zoom
 ctx.drawImage(source,(source.width-sw)/2,(source.height-sh)/2,sw,sh,0,0,W,H)
 ctx.drawImage(shade,0,0)
 if(!first&&u>0&&u<3){ctx.fillStyle=`rgba(255,255,255,${.22*(3-u)/3})`;ctx.fillRect(0,0,W,H)}
 const e=min(1,(u+2)/6),q=.86+.14*(1-(1-e)**3)+.05*max(0,1-abs(u-5)/4)
 ctx.drawImage(captions[index],(W-W*q)/2,300+(900-900*q)/4,W*q,900*q)
 if(last)invite(u)
 if(!first&&!last){
  ctx.font='58px Barlow';ctx.textAlign='center';ctx.textBaseline='middle'
  const label='FACT '+index+'/8',w=ctx.measureText(label).width
  ctx.fillStyle='#ffa434';ctx.beginPath();ctx.roundRect(W/2-w/2-26,222,w+52,80,14);ctx.fill()
  ctx.fillStyle='#0c1624';ctx.fillText(label,W/2,265)
 }
}
// Sits above the area that reel apps cover with their own buttons.
function invite(u){
 const e=1-(1-min(1,max(0,u-6)/9))**3
 if(!e)return
 ctx.save();ctx.globalAlpha=e;ctx.translate(0,60*(1-e))
 ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.shadowColor='#040c1acc';ctx.shadowBlur=40
 ctx.fillStyle='#08182bf2';ctx.beginPath();ctx.roundRect(70,1225,W-140,270,26);ctx.fill()
 ctx.shadowBlur=0
 ctx.fillStyle='#ffa434';ctx.beginPath();ctx.roundRect(70,1225,W-140,122,[26,26,0,0]);ctx.fill()
 ctx.fillStyle='#0c1624';ctx.font='84px Barlow';ctx.fillText('PLAY IT FREE ON PC',W/2,1290)
 let size=90;const link='arpitkarwasara.in/everestclimb'
 do ctx.font=(size-=2)+'px Barlow';while(ctx.measureText(link).width>W-220)
 ctx.fillStyle='#fff';ctx.fillText(link,W/2,1422);ctx.restore()
}
async function pick(Encoder,configs){
 for(const [name,config] of configs)try{if((await Encoder.isConfigSupported(config)).supported)return [name,config]}catch{}
 return []
}
const pause=ms=>new Promise(r=>setTimeout(r,ms))
// A message task keeps the page responsive without the clamping that
// background tabs apply to timers.
const channel=new MessageChannel(),breathe=()=>new Promise(r=>{channel.port1.onmessage=r;channel.port2.postMessage(0)})
async function render(g){
 const base={width:W,height:H,framerate:FPS,bitrate:14e6,latencyMode:'quality'}
 const [videoCodec,video]=await pick(VideoEncoder,[
  ...['avc1.640028','avc1.4d0028','avc1.42e028'].map(codec=>['avc',{...base,codec,avc:{format:'avc'}}]),
  ['vp9',{...base,codec:'vp09.00.41.08'}]])
 if(!videoCodec)throw Error('This browser cannot encode video. Use a current version of Chrome or Edge.')
 const sound=await new OfflineAudioContext(2,48000,48000).decodeAudioData(await (await fetch(new URL('score.mp3',import.meta.url))).arrayBuffer())
 const tone={sampleRate:48000,numberOfChannels:2,bitrate:192000}
 const [audioCodec,audio]=await pick(AudioEncoder,[['aac',{...tone,codec:'mp4a.40.2'}],['opus',{...tone,codec:'opus'}]])
 const target=new ArrayBufferTarget()
 const muxer=new Muxer({target,fastStart:'in-memory',firstTimestampBehavior:'offset',video:{codec:videoCodec,width:W,height:H,frameRate:FPS},...(audioCodec&&{audio:{codec:audioCodec,numberOfChannels:2,sampleRate:48000}})})
 let failure
 const error=e=>failure=e
 const pictures=new VideoEncoder({output:(c,m)=>muxer.addVideoChunk(c,m),error});pictures.configure(video)
 for(const [index,shot] of shots.entries()){
  status('Scene '+(index+1)+' of '+shots.length+' · Loading',index*LENGTH/FRAMES)
  reel.calm=shot.calm;reel.route=null
  await g.stage(shot)
  let i=0,t=shot.from||0
  reel.camera=(cam,p,r)=>{reel.route=r;cam.fov=shot.fov;const [x,y,z]=shot.look(cam,p,r,t,i);cam.setTarget(new BABYLON.Vector3(x,y,z))}
  const step=()=>{if(reel.route)shot.act?.(g,i,t,reel.route);g.frame()}
  // Hold the opening pose until detail textures arrive, then settle again.
  const began=performance.now();let steady=0
  while(steady<12&&performance.now()-began<25000){step();steady=g.ready()?steady+1:0;await pause(60)}
  await g.stage(shot)
  for(let k=0;k<10;k++){step();await breathe()}
  for(let k=0;k<LENGTH;k++){
   if(failure)throw failure
   i=floor(k*90/LENGTH);t=(shot.from||0)+i/FPS
   step()
   compose(g.canvas,index,k)
   const n=index*LENGTH+k,frame=new VideoFrame(out,{timestamp:Math.round(n*1e6/FPS),duration:Math.round(1e6/FPS)})
   pictures.encode(frame,{keyFrame:k===0});frame.close()
   while(pictures.encodeQueueSize>6)await pause(4)
   await breathe()
   if(k%5===0)status('Scene '+(index+1)+' of '+shots.length+' · Rendering',(n+1)/FRAMES)
  }
 }
 status('Finishing the video',1)
 await pictures.flush()
 if(audioCodec){
  const voice=new AudioEncoder({output:(c,m)=>muxer.addAudioChunk(c,m),error});voice.configure(audio)
  const total=min(sound.length,Math.round(FRAMES/FPS*48000)),left=sound.getChannelData(0),right=sound.getChannelData(min(1,sound.numberOfChannels-1))
  for(let at=0;at<total;at+=4800){
   const count=min(4800,total-at),data=new Float32Array(count*2)
   data.set(left.subarray(at,at+count));data.set(right.subarray(at,at+count),count)
   const chunk=new AudioData({format:'f32-planar',sampleRate:48000,numberOfFrames:count,numberOfChannels:2,timestamp:Math.round(at/48000*1e6),data})
   voice.encode(chunk);chunk.close()
  }
  await voice.flush()
 }
 if(failure)throw failure
 muxer.finalize()
 return {blob:new Blob([target.buffer],{type:'video/mp4'}),videoCodec,audioCodec}
}
let started=false,lock
const fail=e=>{console.error(e);status(e?.message||String(e));$('start').textContent='Reload';$('start').disabled=false;$('start').onclick=()=>location.reload()}
const reel=window.everestReel={first:shots[0].id,width:Math.round(W*SCALE),height:Math.round(H*SCALE),fps:FPS,calm:true,
 async ready(g){
  try{
   await document.fonts.load('100px Barlow')
   captions=shots.map(s=>caption(s.text))
   shade=layer(W,H,c=>{const s=c.createLinearGradient(0,0,0,1120);s.addColorStop(0,'#05102200');s.addColorStop(.5,'#05102290');s.addColorStop(1,'#05102200');c.fillStyle=s;c.fillRect(0,0,W,1120)})
   const {blob,videoCodec,audioCodec}=await render(g)
   const url=URL.createObjectURL(blob),video=$('result')
   video.src=url;video.hidden=false;out.hidden=true;video.play().catch(()=>{})
   $('save').href=url;$('save').hidden=false;$('start').hidden=true
   window.reelResult={size:blob.size,videoCodec,audioCodec}
   status('Done · '+(blob.size/1e6).toFixed(1)+' MB'+(videoCodec==='avc'&&audioCodec==='aac'?'':' · This browser saved '+[videoCodec,audioCodec||'no sound'].join(' + ').toUpperCase()+'. Use Chrome or Edge on Windows or Mac for the format Instagram expects.'))
  }catch(e){fail(e)}finally{lock?.release().catch(()=>{})}
 }}
// The game reports loading through this interface.
window.expeditionLoader={stopped:false,begin(){},done(){},update(n,stage){if(!captions)status(stage)},fail(reason){fail(Error(reason))}}
const script=name=>new Promise((ok,no)=>{const s=document.createElement('script');s.src='../racecar/vendor/'+name+'.js';s.onload=ok;s.onerror=()=>no(Error(name+' failed to load'));document.head.append(s)})
$('start').onclick=async()=>{
 if(started)return
 started=true;$('start').disabled=true;$('start').textContent='Rendering…'
 try{
  if(!window.VideoEncoder||!window.AudioEncoder)throw Error('This browser cannot export video. Use a current version of Chrome or Edge, over https or localhost.')
  lock=await navigator.wakeLock?.request('screen').catch(()=>null)
  status('Loading 3D engine');await Promise.all(['babylon','HavokPhysics_umd'].map(script))
  await import('../game.js?v=19')
 }catch(e){fail(e)}
}
