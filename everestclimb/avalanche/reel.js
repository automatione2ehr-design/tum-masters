import {Muxer,ArrayBufferTarget} from '../render/mp4-muxer.js'
// Another reel names its own shots on the page and keeps the rest of this file.
const {shots,set,options={}}=await import(window.reelShots||'./shots.js?v=2')
const {floor,max,min}=Math,$=id=>document.getElementById(id)
// 2K vertical. Captions are laid out on a 1080 x 1920 page and scaled up.
const W=1440,H=2560,PAGE=1080,TALL=1920,FPS=30,query=new URLSearchParams(location.search)
// ?scale=.4 draws the mountain smaller for a quick check on a slow machine,
// ?scenes=0,8 renders only those shots and ?skip=5 keeps every fifth frame.
const SCALE=max(.15,min(1,+query.get('scale')||1)),SKIP=max(1,+query.get('skip')||1),K=W/PAGE*(SCALE<1?.5:1)
const list=query.get('scenes')?query.get('scenes').split(',').map(k=>shots[+k]):shots
const starts=[];let FRAMES=0;for(const s of list){starts.push(FRAMES);FRAMES+=Math.round(s.d*FPS/SKIP)}
const out=$('preview'),ctx=out.getContext('2d',{alpha:false});out.width=SCALE<1?W/2:W;out.height=SCALE<1?H/2:H
if(SCALE<1)$('quality').checked=false
const status=(text,part)=>{$('status').textContent=text;if(part!==undefined)$('rendered').value=part}
function layer(w,h,draw){const c=new OffscreenCanvas(Math.ceil(w*K),Math.ceil(h*K)),g=c.getContext('2d');g.scale(K,K);draw(g);return c}
function words(text,size,color,limit=960){
 return layer(PAGE,360,g=>{
  g.textBaseline='middle';g.textAlign='center';g.lineJoin='round'
  do g.font=(size-=2)+'px Barlow';while(g.measureText(text).width>limit)
  g.lineWidth=size*.16;g.strokeStyle='#08101c'
  g.shadowColor='#040c1acc';g.shadowBlur=40*K;g.strokeText(text,PAGE/2,180);g.shadowBlur=0
  g.fillStyle=color;g.fillText(text,PAGE/2,180)
 })
}
function caption(s){
 const rows=s.lead.map(t=>({art:words(t,112,'#fff'),h:114}))
 rows.push({art:words(s.punch,s.size,'#ffa434'),h:s.size*.90,punch:true})
 if(s.tail)rows.push({art:words(s.tail,150,'#fff'),h:146,punch:true})
 let y=300;for(const row of rows){row.y=y+row.h/2;y+=row.h}
 return rows
}
let captions,shade,vignette,label
const pop=(u,from,start)=>{const q=max(0,min(1,(u-from)/.17));return {a:min(1,q*2.5),s:start+(1-start)*(1-(1-q)**3)}}
function compose(source,shot,t,look){
 const cut=shot===shots[0]||shot.hit<0&&!shot.first?0:max(0,1-t/.22),slam=t>=shot.hit?max(0,1-(t-shot.hit)/.3):0,z=1+.05*cut*cut+.045*slam*slam
 const sw=source.width/z,sh=source.height/z
 ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(source,(source.width-sw)/2,(source.height-sh)/2,sw,sh,0,0,out.width,out.height)
 ctx.setTransform(K,0,0,K,0,0)
 if(look.grade){ctx.globalCompositeOperation='multiply';ctx.fillStyle='rgb('+look.grade.map(c=>Math.round(c*255)).join()+')';ctx.fillRect(0,0,PAGE,TALL);ctx.globalCompositeOperation='source-over'}
 ctx.drawImage(vignette,0,0,PAGE,TALL)
 if(look.white>.003){ctx.fillStyle=`rgba(238,245,252,${min(1,look.white)})`;ctx.fillRect(0,0,PAGE,TALL)}
 ctx.drawImage(shade,0,0,PAGE,TALL)
 const n=captions.get(shot)
 n.forEach((row,j)=>{
  const {a,s}=row.punch?pop(t,shot.hit-.03,1.6):shot===shots[0]||shot.hit<0?{a:1,s:1}:pop(t,-.08+j*.09,.8)
  if(!a)return
  ctx.globalAlpha=a;ctx.drawImage(row.art,PAGE/2-PAGE*s/2,row.y-180*s,PAGE*s,360*s);ctx.globalAlpha=1
 })
 if(options.label!=='')ctx.drawImage(label,0,1500,PAGE,60)
 if(shot.credit){ctx.globalAlpha=.8*min(1,max(0,(t-shot.hit)*4));ctx.font='44px Barlow';ctx.textAlign='center';ctx.fillStyle='#fff';ctx.shadowColor='#000a';ctx.shadowBlur=14*K;ctx.fillText(shot.credit,PAGE/2,n.at(-1).y+118);ctx.shadowBlur=0;ctx.globalAlpha=1}
}
async function pick(Encoder,configs){
 for(const [name,config] of configs)try{if((await Encoder.isConfigSupported(config)).supported)return [name,config]}catch{}
 return []
}
const pause=ms=>new Promise(r=>setTimeout(r,ms))
const channel=new MessageChannel(),breathe=()=>new Promise(r=>{channel.port1.onmessage=r;channel.port2.postMessage(0)})
// The score is stored as AAC and copied into the video as it is. Browsers that
// cannot encode AAC would save Opus, which phones and many players keep silent.
const RATE=48000
async function load(file){
 const reply=await fetch(new URL(file,import.meta.url))
 if(!reply.ok)throw Error('The soundtrack did not load. Reload the page and try again.')
 return reply
}
function packets(file){
 const found=[]
 for(let at=0;at+7<=file.length;){
  const size=(file[at+3]&3)<<11|file[at+4]<<3|file[at+5]>>5
  if(file[at]!==255||(file[at+1]&0xf6)!==0xf0||size<8)throw Error('The soundtrack is damaged. Reload the page and try again.')
  found.push(file.slice(at+(file[at+1]&1?7:9),at+size));at+=size
 }
 return found
}
let kit,place=null
// Put the game on the right stage, then add the people and the snow.
async function open(g,shot){
 reel.calm=shot.calm;reel.draw=null
 const spot={id:shot.id,z:shot.z??22,time:shot.clock}
 await g.stage(spot)
 const world=()=>{let found;reel.draw=(cam,p,r)=>{found={scene:cam.getScene(),r,cam}};g.frame();reel.draw=null;return found}
 const {scene,r}=world()
 if(kit?.scene!==scene)kit=await set(shot.id,scene,r)
 place={g,shot,hidden:false}
}
function draw(g,shot,t){
 kit.out.length=kit.lumps.length=0;kit.look=undefined;kit.white=0;kit.grade=null
 g.danger.white=shot.white||0
 reel.draw=cam=>{
  // The player's own climber stays out of every shot.
  const own=kit.scene.getMeshByName('alpine climber');if(own)own.isVisible=false
  for(const p of kit.scene.postProcessRenderPipelineManager.supportedPipelines)if(p.name==='Summit AA'||p._name==='Summit AA')p.isEnabled=false
  cam.rotation.setAll(0);kit.out.length=kit.lumps.length=0
  shot.frame(t,cam,kit);cam.getViewMatrix(true)
  g.sim.p.set(cam.position.x,cam.position.y-60,cam.position.z)
  kit.snow.draw(kit.out,cam,kit.look);kit.stone.draw(kit.lumps.filter(b=>Math.hypot(b[0]-cam.position.x,b[1]-cam.position.y,b[2]-cam.position.z)>.7+b[3]*3))
 }
 g.frame()
}
async function settle(g,shot){
 // Wait for the detailed textures before the first frame counts.
 const began=performance.now();let steady=0
 while(steady<10&&performance.now()-began<30000){
  draw(g,shot,min(shot.d*.5,1.2))
  const ready=g.ready()&&[kit.him,kit.a,kit.b].every(a=>!a||a.mesh.isReady(true))&&kit.snow.mesh.isReady(true)&&kit.stone.mesh.isReady(true)
  steady=ready?steady+1:0;await pause(50)
 }
 for(let i=0;i<8;i++){draw(g,shot,0);await breathe()}
}
const label2=()=>layer(PAGE,60,c=>{c.font='38px Barlow';c.textAlign='center';c.textBaseline='middle';c.shadowColor='#000c';c.shadowBlur=12*K;c.fillStyle='#ffffffd9';c.fillText('RECONSTRUCTION OF A TRUE STORY',PAGE/2,30)})
// ?frames lets a script ask for one numbered frame at a time, so a long render
// can stop and carry on later.
function painter(g){
 window.paint=async n=>{
  let i=0,t=n/FPS;while(i<shots.length-1&&t>=shots[i].d-1e-4)t-=shots[i++].d
  const shot=shots[i];if(place?.shot!==shot){await open(g,shot);await settle(g,shot)}
  draw(g,shot,max(0,t));compose(g.canvas,shot,max(0,t),kit);return out.toDataURL('image/jpeg',.96)
 }
 status('Waiting for frames')
}
// ?at=0.2,8.4 draws single moments of the reel, for checking a shot.
async function stills(g){
 window.stills=[]
 for(const at of query.get('at').split(',').map(Number)){
  let i=0,t=at;while(i<shots.length-1&&t>=shots[i].d-1e-6)t-=shots[i++].d
  const shot=shots[i];if(place?.shot!==shot){await open(g,shot);await settle(g,shot)}
  for(let n=0;n<3;n++){draw(g,shot,t);await breathe()}
  compose(g.canvas,shot,t,kit);window.stills.push(out.toDataURL('image/jpeg',.9));status('Still '+at)
 }
 window.done=true
}
async function render(g){
 const base={width:W,height:H,framerate:FPS,bitrate:30e6,latencyMode:'quality'}
 if(SCALE<1)Object.assign(base,{width:W/2,height:H/2,bitrate:6e6})
 const [videoCodec,video]=await pick(VideoEncoder,[
  ...['avc1.640033','avc1.640032','avc1.4d0033','avc1.42e033'].map(codec=>['avc',{...base,codec,avc:{format:'avc'}}]),
  ['vp9',{...base,codec:'vp09.00.51.08'}]])
 if(!videoCodec)throw Error('This browser cannot encode 2K video. Use a current version of Chrome or Edge.')
 const music=packets(new Uint8Array(await (await load(options.score||'score.aac?v=1')).arrayBuffer()))
 const target=new ArrayBufferTarget()
 const muxer=new Muxer({target,fastStart:'in-memory',firstTimestampBehavior:'offset',video:{codec:videoCodec,width:base.width,height:base.height,frameRate:FPS/SKIP},audio:{codec:'aac',numberOfChannels:2,sampleRate:RATE}})
 let failure
 const pictures=new VideoEncoder({output:(c,m)=>muxer.addVideoChunk(c,m),error:e=>failure=e});pictures.configure(video)
 for(const [index,shot] of list.entries()){
  const count=Math.round(shot.d*FPS/SKIP),name='Scene '+(index+1)+' of '+list.length
  status(name+' · Loading',starts[index]/FRAMES)
  await open(g,shot);await settle(g,shot)
  for(let k=0;k<count;k++){
   if(failure)throw failure
   const t=k*SKIP/FPS,n=starts[index]+k
   draw(g,shot,t);compose(g.canvas,shot,t,kit)
   const frame=new VideoFrame(out,{timestamp:Math.round(n*SKIP*1e6/FPS),duration:Math.round(SKIP*1e6/FPS)})
   pictures.encode(frame,{keyFrame:k===0});frame.close()
   while(pictures.encodeQueueSize>4)await pause(4)
   await breathe()
   if(k%5===0)status(name+' · Rendering',(n+1)/FRAMES)
  }
 }
 status('Finishing the video',1)
 await pictures.flush()
 const decoderConfig={codec:'mp4a.40.2',sampleRate:RATE,numberOfChannels:2,description:new Uint8Array([0x11,0x90])}
 for(const [n,packet] of music.entries()){
  if(n*1024/RATE>=FRAMES*SKIP/FPS)break
  muxer.addAudioChunkRaw(packet,'key',n*1024e6/RATE,1024e6/RATE,{decoderConfig})
 }
 if(failure)throw failure
 muxer.finalize()
 return {blob:new Blob([target.buffer],{type:'video/mp4'}),videoCodec}
}
let started=false,lock
const fail=e=>{console.error(e);status(e?.message||String(e));$('start').textContent='Reload';$('start').disabled=false;$('start').onclick=()=>location.reload()}
const reel=window.everestReel={first:list[0].id,width:Math.round(W*SCALE),height:Math.round(H*SCALE),fps:FPS,calm:true,draw:null,
 camera(cam,p,r){this.draw?.(cam,p,r)},
 async ready(g){
  try{
   await document.fonts.load('100px Barlow')
   captions=new Map(shots.map(s=>[s,caption(s)]));label=label2()
   shade=layer(PAGE,TALL,c=>{const s=c.createLinearGradient(0,0,0,1120);s.addColorStop(0,'#05102218');s.addColorStop(.42,'#0510224c');s.addColorStop(1,'#05102200');c.fillStyle=s;c.fillRect(0,0,PAGE,1120)})
   vignette=layer(PAGE,TALL,c=>{const s=c.createRadialGradient(PAGE/2,1060,520,PAGE/2,1000,1250);s.addColorStop(0,'#02081200');s.addColorStop(1,'#020812a8');c.fillStyle=s;c.fillRect(0,0,PAGE,TALL)})
   if(query.get('at'))return await stills(g)
   if(query.has('frames'))return painter(g)
   const {blob,videoCodec}=await render(g)
   const url=URL.createObjectURL(blob),video=$('result')
   video.src=url;video.hidden=false;out.hidden=true;video.play().catch(()=>{})
   $('save').href=url;$('save').hidden=false;$('start').hidden=true
   window.reelResult={size:blob.size,videoCodec}
   status('Done · '+(blob.size/1e6).toFixed(1)+' MB'+(videoCodec==='avc'?'':' · This browser saved '+videoCodec.toUpperCase()+' video. Use Chrome or Edge on Windows or Mac for the format Instagram expects.'))
  }catch(e){fail(e)}finally{lock?.release().catch(()=>{})}
 }}
// The game reports loading through this interface.
window.expeditionLoader={stopped:false,begin(){},done(){},update(n,stage){if(!captions)status(stage)},fail(reason){fail(Error(reason))}}
const script=name=>new Promise((ok,no)=>{const s=document.createElement('script');s.src='../racecar/vendor/'+name+'.js';s.onload=ok;s.onerror=()=>no(Error(name+' failed to load'));document.head.append(s)})
$('start').onclick=async()=>{
 if(started)return
 started=true;$('start').disabled=true;$('start').textContent='Rendering…'
 try{
  if(!window.VideoEncoder)throw Error('This browser cannot export video. Use a current version of Chrome or Edge, over https or localhost.')
  lock=await navigator.wakeLock?.request('screen').catch(()=>null)
  status('Loading 3D engine');await script('HavokPhysics_umd')
  await import('../game.js?v=26')
 }catch(e){fail(e)}
}
