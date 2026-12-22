import {Muxer,ArrayBufferTarget} from './mp4-muxer.js'
const {sin,cos,floor,max,min,abs,atan}=Math,$=id=>document.getElementById(id)
const W=1080,H=1920,FPS=30,query=new URLSearchParams(location.search)
// ?frames=6 renders a short check of every scene, ?scale=.5 draws the game
// at half size on slow machines and turns off the cinematic pass.
const LENGTH=Math.max(1,Math.min(90,+query.get('frames')||90))
// Each shot is three seconds, one bar of the score. t runs from `from`, so the
// last shot pushes into the exact frame the first one opens on.
const ease=t=>{t=max(0,min(1,t));return t*t*(3-2*t)},mix=(a,b,t)=>a+(b-a)*t
// Camera at angle a from the way the climber faces, kept out of the snow.
const around=(c,p,r,a,d,y,floor=.3)=>{const x=p.x+sin(a)*d,z=p.z+cos(a)*d;c.position.set(x,max(p.y+y,(r.gap(z)?r.height(z):r.ground(x,z))+floor),z)}
const summit={id:7,z:158.2,summit:true,calm:true,fov:.95,
 look(c,p,r,t){
  const near=t<3?ease(t/2.9):1-ease((t-3.62)/.55),slow=t<3?0:(t-3)*.03,late=max(0,t-3.7)
  const a=t<3?mix(-2.5,.42,near):mix(-.55-late*.12,.42,near)
  around(c,p,r,a,mix(4.5+late*.35,1.12-slow,near),mix(1.0+late*.1,.80,near))
  return [p.x,p.y+mix(.72,.93,near),p.z]}}
const shots=[
 {...summit,time:14.2,from:3,lead:['SOMETHING ON TOP','OF EVEREST'],punch:'SHOULD NOT',tail:'BE THERE'},
 {n:8,id:1,z:22,time:40,calm:true,fov:.95,lead:['THIS ICE MOVES'],punch:'1 METRE',tail:'EVERY DAY',
  act(g){g.keys.add('KeyW')},
  look(c,p,r,t){around(c,p,r,2.75-t*.12,3.3-t*.15,.9+t*.12);return [p.x+.1,p.y+.75,p.z+.6]}},
 {n:7,id:1,z:34.6,time:40,calm:true,fov:1,lead:['CLIMBERS CROSS IT ON'],punch:'LADDERS',tail:'IN SPIKED BOOTS',
  act(g,i,t,r){g.keys.add('KeyW');g.keys.add('ShiftLeft');const p=g.sim.p;g.aim(atan((r.line(41)-r.line(33))/8+(r.line(p.z)-p.x)*2))},
  look(c,p,r,t){c.position.set(p.x+2.4-t*.55,p.y+1.2-t*.2,p.z+3.0-t*.3);return [p.x,p.y+.62,p.z]}},
 {n:6,id:2,z:52,time:40,calm:true,fov:1.05,lead:['OVERNIGHT','THE ROUTE CAN'],punch:'BREAK',
  act(g,i,t){g.danger.slide={t:1+t,warn:5.5,front:76-t*9,side:1};if(t>1)g.keys.add('KeyF')},
  look(c,p,r,t,i){const s=.02*t;c.position.set(p.x-.75+sin(i*2.1)*s,p.y+.75+sin(i*2.9)*s,p.z-2.9);return [p.x+.1,p.y+1.1,p.z+6]}},
 {n:5,id:0,z:6,time:6,calm:true,fov:.95,lead:['AT THE SUMMIT','WATER BOILS AT'],punch:'72°C',
  act(g){g.keys.add('KeyW')},
  look(c,p,r,t){around(c,p,r,.55-t*.12,2.5,.45);return [p.x,p.y+.72,p.z]}},
 {n:4,id:4,z:44,time:572,calm:true,fov:1.05,lead:['IT MAY GET','AS COLD AS'],punch:'-49°C',
  act(g){g.keys.add('KeyW')},
  look(c,p,r,t){around(c,p,r,2.65-t*.1,2.8,.45);return [p.x,p.y+.95,p.z+.5]}},
 {n:3,id:7,z:84,time:90,fov:.95,lead:['WINDS HAVE HIT','AN ESTIMATED'],punch:'280 KM/H',
  act(g){g.keys.add('KeyW');g.keys.add('ShiftLeft');g.danger.white=1;g.danger.gust=.5},
  look(c,p,r,t,i){const s=.022;around(c,p,r,.8-t*.08,2.9-t*.2,.5+sin(i*3.1)*s);return [p.x+sin(i*2.3)*s,p.y+.72,p.z]}},
 {n:2,id:5,z:6,time:20,calm:true,fov:.95,lead:['EACH BREATH HOLDS'],punch:'1/3',tail:'OF THE OXYGEN',
  act(g){g.sim.state.energy=6},warm:75,
  look(c,p,r,t){around(c,p,r,.75-t*.1,2.5-t*.12,.35);return [p.x,p.y+.62,p.z]}},
 {n:1,id:6,z:46,time:16,calm:true,fov:.95,lead:['THE ROCK AT THE TOP','IS HIDING'],punch:'SEA FOSSILS',
  act(g,i){g.keys.add('KeyW');g.keys.delete('KeyQ');g.keys.delete('KeyC');if(i%22<13)g.keys.add(floor(i/22)%2?'KeyQ':'KeyC')},
  look(c,p,r,t){around(c,p,r,2.35-t*.16,2.9-t*.12,.75+t*.08);return [p.x,p.y+1.0,p.z+.5]}},
 {...summit,time:13,from:0,lead:['470 MILLION YEARS AGO','IT WAS THE BOTTOM'],punch:'OF THE SEA',link:true}
]
// ?scenes=0,4 renders only those shots.
if(query.get('scenes'))shots.splice(0,99,...query.get('scenes').split(',').map(k=>shots[+k]))
const SCALE=max(.2,min(1,+query.get('scale')||1))
if(SCALE<1)$('quality').checked=false
const FRAMES=shots.length*LENGTH
const out=$('preview'),ctx=out.getContext('2d',{alpha:false});out.width=W;out.height=H
const status=(text,part)=>{$('status').textContent=text;if(part!==undefined)$('rendered').value=part}
function layer(w,h,draw){const c=new OffscreenCanvas(w,h);draw(c.getContext('2d'));return c}
const PUNCH=22                                // second beat of the bar
function words(text,size,color,limit=950){
 return layer(W,300,g=>{
  g.textBaseline='middle';g.textAlign='center';g.lineJoin='round'
  do g.font=(size-=2)+'px Barlow';while(g.measureText(text).width>limit)
  g.lineWidth=size*.16;g.strokeStyle='#08101c'
  g.shadowColor='#040c1acc';g.shadowBlur=40;g.strokeText(text,W/2,150);g.shadowBlur=0
  g.fillStyle=color;g.fillText(text,W/2,150)
 })
}
function caption(s){
 const rows=s.lead.map(t=>({art:words(t,108,'#fff'),h:112}))
 rows.push({art:words(s.punch,s.link?190:240,'#ffa434'),h:s.punch.length>9?190:222,punch:true})
 if(s.tail)rows.push({art:words(s.tail,118,'#fff'),h:122,punch:true})
 let y=s.n?345:270;for(const row of rows){row.y=y+row.h/2;y+=row.h}
 return rows
}
let captions,shade
const pop=(u,from,start)=>{const q=max(0,min(1,(u-from)/5));return {a:min(1,q*2.5),s:start+(1-start)*(1-(1-q)**3)}}
function compose(source,index,k){
 const s=shots[index],u=k*90/LENGTH,opening=s.from===3
 const cut=opening?0:max(0,1-u/7),slam=u>=PUNCH?max(0,1-(u-PUNCH)/9):0,zoom=1+.08*cut*cut+.06*slam*slam
 const jolt=slam*slam*14,dx=sin(u*2.6)*jolt,dy=cos(u*3.3)*jolt
 const z=zoom+.02*slam,sw=source.width/z,sh=source.height/z
 ctx.drawImage(source,(source.width-sw)/2+dx*source.width/W,(source.height-sh)/2+dy*source.height/H,sw,sh,0,0,W,H)
 ctx.drawImage(shade,0,0)
 const flash=opening?0:u<3?.3*(3-u)/3:0,hit=u>=PUNCH&&u<PUNCH+3?.22*(PUNCH+3-u)/3:0
 if(flash+hit){ctx.fillStyle=`rgba(255,255,255,${flash+hit})`;ctx.fillRect(0,0,W,H)}
 // The set-up is readable at once. The answer lands on the beat.
 captions[index].forEach((row,j)=>{
  const {a,s:q}=row.punch?pop(u,PUNCH-1,1.7):opening?{a:1,s:1}:pop(u,-3+j*3,.8)
  if(!a)return
  ctx.globalAlpha=a;ctx.drawImage(row.art,W/2-W*q/2,row.y-150*q,W*q,300*q);ctx.globalAlpha=1
 })
 if(s.n){
  const q=1+.35*max(0,1-u/6)
  ctx.save();ctx.translate(W/2,262);ctx.scale(q,q);ctx.fillStyle='#ffa434';ctx.beginPath();ctx.roundRect(-78,-58,156,116,20);ctx.fill()
  ctx.font='100px Barlow';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#0c1624';ctx.fillText('#'+s.n,0,6);ctx.restore()
 }
 if(s.link)invite(u)
}
// Sits above the area that reel apps cover with their own buttons.
function invite(u){
 const e=1-(1-min(1,max(0,u-36)/9))**3
 if(!e)return
 ctx.save();ctx.globalAlpha=e;ctx.translate(0,60*(1-e))
 ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.shadowColor='#040c1acc';ctx.shadowBlur=40
 ctx.fillStyle='#08182bf2';ctx.beginPath();ctx.roundRect(70,1330,W-140,270,26);ctx.fill()
 ctx.shadowBlur=0
 ctx.fillStyle='#ffa434';ctx.beginPath();ctx.roundRect(70,1330,W-140,122,[26,26,0,0]);ctx.fill()
 ctx.fillStyle='#0c1624';ctx.font='84px Barlow';ctx.fillText('PLAY IT FREE ON PC',W/2,1395)
 let size=90;const link='arpitkarwasara.in/everestclimb'
 do ctx.font=(size-=2)+'px Barlow';while(ctx.measureText(link).width>W-220)
 ctx.fillStyle='#fff';ctx.fillText(link,W/2,1527);ctx.restore()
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
 const sound=await new OfflineAudioContext(2,48000,48000).decodeAudioData(await (await fetch(new URL('score.mp3?v=2',import.meta.url))).arrayBuffer())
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
  for(let k=0;k<(shot.warm||10);k++){step();await breathe()}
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
   captions=shots.map(caption)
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
  await import('../game.js?v=24')
 }catch(e){fail(e)}
}
