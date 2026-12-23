import {course,clamp,smooth,mix} from './course.js'
import {ride,autopilot} from './ride.js'
import {world} from './scene.js'
import {rider} from './rider.js'
import {effects} from './fx.js'
import {studio} from './audio.js?v=6'
const B=BABYLON,V=B.Vector3,{sin,cos,abs,min,max,exp,hypot,round,random,PI,atan2}=Math
const $=id=>document.getElementById(id),query=new URLSearchParams(location.search)
const offline=query.has('offline'),coarse=matchMedia('(pointer:coarse)').matches,low=query.has('low')||coarse
const store={get(k){try{return localStorage.getItem('everest-ski-'+k)}catch{return null}},set(k,v){try{localStorage.setItem('everest-ski-'+k,v)}catch{}}}
const view=$('view'),glass=$('hud'),ink=glass.getContext('2d')
let toastTimer
function toast(text,ms=5000,link){const t=$('toast');t.textContent=text;if(link)t.append(' ',link);t.hidden=false;clearTimeout(toastTimer);if(ms)toastTimer=setTimeout(()=>t.hidden=true,ms)}
const engine=new B.Engine(view,false,{preserveDrawingBuffer:true,stencil:false,powerPreference:'high-performance',audioEngine:false},false)
if(engine.webGLVersion<2)throw Error('WebGL 2 is required')
const scene=new B.Scene(engine);scene.clearColor=new B.Color4(0,0,0,1);scene.skipPointerMovePicking=true;scene.autoClear=true
scene.detachControl?.()
const cam=new B.FreeCamera('eye',new V(0,3,-7),scene);cam.minZ=.12;cam.maxZ=2600;cam.inputs.clear();cam.rotationQuaternion=B.Quaternion.Identity()

// --- State ---------------------------------------------------------------
let seed=+query.get('seed')||1,track=course(seed),run,bot,mode='menu',paused=false,film=query.has('reel'),hookText=query.get('hook')||'SKIING DOWN EVEREST',showText=true,shotMode=0,auto=true
let time=0,clock=0,scale=1,stats={},pops=[],hookAt=-9,cutAt=0,cut=0,flash=0,shake=0,slowUntil=0,slowNow=1,wasSlow=false,crashAt=0,crashPower=0,markX=0,markZ=0,grindAt=0,thudAt=0,lastTap=0,slideFront=0
const world_=await world(scene,track,{low}),skier=await rider(scene,world_),fx=effects(scene,world_,{low})
world_.crowd(skier.crowd());skier.reset()
world_.shift.push((dy,dz)=>{skier.shift(dy,dz);eyeAt.y-=dy;eyeAt.z-=dz;aim.y-=dy;aim.z-=dz})
const eyeAt=new V(),aim=new V()

// --- Lens ------------------------------------------------------------------
const lens=new B.DefaultRenderingPipeline('lens',true,scene,[cam])
lens.samples=low?1:4;lens.fxaaEnabled=low;lens.bloomEnabled=true;lens.bloomThreshold=1.25;lens.bloomWeight=.42;lens.bloomKernel=low?32:72;lens.bloomScale=.5
lens.imageProcessing.toneMappingEnabled=true;lens.imageProcessing.toneMappingType=B.ImageProcessingConfiguration.TONEMAPPING_ACES
lens.imageProcessing.contrast=1.18;lens.imageProcessing.vignetteEnabled=true;lens.imageProcessing.vignetteWeight=1.6;lens.imageProcessing.vignetteColor=new B.Color4(.01,.03,.08,0);lens.imageProcessing.vignetteBlendMode=0
B.Effect.ShadersStore.rushFragmentShader=`precision highp float;varying vec2 vUV;uniform sampler2D textureSampler;uniform vec3 rush;uniform vec2 tint;
void main(){vec2 d=vUV-vec2(.5,.52);float r=length(d*vec2(rush.z,1.));float k=rush.x*smoothstep(.30,.95,r);
 vec3 c=vec3(0.);float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
 for(int i=0;i<7;i++)c+=texture2D(textureSampler,vUV-d*k*(float(i)+j)/7.).rgb;c/=7.;
 if(rush.y>.001){c.r=mix(c.r,texture2D(textureSampler,vUV+d*rush.y).r,.7);c.b=mix(c.b,texture2D(textureSampler,vUV-d*rush.y).b,.7);}
 float g=dot(c,vec3(.3,.59,.11));c=mix(vec3(g),c,1.12+tint.x);c+=tint.y;
 gl_FragColor=vec4(c+(j-.5)*.012,1.);}`
const rushPass=new B.PostProcess('rush','rush',['rush','tint'],null,1,cam,B.Texture.BILINEAR_SAMPLINGMODE,engine)
let blur=0,fringe=0
rushPass.onApply=f=>{f.setFloat3('rush',blur,fringe,engine.getRenderWidth()/engine.getRenderHeight());f.setFloat2('tint',slowNow<.9?.12:0,flash*.12)}

// --- Sound -------------------------------------------------------------------
let ac,sound,muted=store.get('muted')==='1',tap
const log=[]
let hookHold=2.7
function sfx(name,p=0){if(offline)log.push([clock,name,p]);else if(sound&&mode==='play')sound.play(name,ac.currentTime+.005,p)}
function wake(){
 if(offline)return
 // Play on iPhones even when the ringer switch is set to silent.
 try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
 if(!ac){ac=new AudioContext({latencyHint:'interactive'});sound=studio(ac);tap=ac.createMediaStreamDestination();sound.master.connect(tap);sound.begin(ac.currentTime+.08);sound.master.gain.value=muted?0:.8}
 ac.resume().catch(()=>{})
}
// Phones and browsers can pause sound on their own. The next touch or key brings it back.
for(const k of ['pointerdown','pointerup','touchend','keydown'])addEventListener(k,()=>{if(ac&&mode==='play'&&ac.state!=='running')ac.resume().catch(()=>{})},true)

// --- Run ---------------------------------------------------------------------
function hear(kind,d){
 if(kind==='launch'){if(d.time>.9)sfx('lip');if(d.why==='lip')fx.burst(at(run.s.p),vel(),.22)}
 if(kind==='land'){sfx('land',d.slam);const q=d.air>1?.35+d.slam*.75:.18;fx.burst(at(run.s.p),vel(),q);shake=max(shake,d.slam*(d.air>1?.9:.3));if(d.air>1.2)flash=.35*d.slam}
 if(kind==='score'){
  pops.push({...d,t:clock});if(pops.length>3)pops.shift()
  stats.score=run.s.score
  if(!d.small)sfx(d.hero?'hero':'trick',d.combo)
 }
 if(kind==='near')sfx('near')
 if(kind==='rail')sfx('rail')
 if(kind==='avalanche'){sfx('avalanche');cut=2;cutAt=clock+(auto?3.1:1.7);pops.push({text:'AVALANCHE',t:clock,warn:true});slideFront=0}
 if(kind==='crash'){
  crashAt=clock;crashPower=d.speed;sfx('crash');shake=1.3;flash=1;slowUntil=clock+1.15
  skier.tumble(run.s,(x,z)=>track.at(x,z+world_.origin.z)-world_.origin.y);fx.burst(at(run.s.p),vel(),1.3)
  const m=round(run.s.p.z),best=+store.get('best')||0;stats.best=max(best,run.s.score);stats.record=mode==='play'&&!auto&&run.s.score>best
  if(stats.record)store.set('best',run.s.score)
 }
}
const at=p=>({x:p.x,y:p.y-world_.origin.y,z:p.z-world_.origin.z}),vel=()=>({x:run.s.vx,y:run.s.vy,z:run.s.vz})
function restart(next=seed){
 seed=next;track=course(seed);run=ride(track,hear);bot=autopilot(track,seed+1)
 world_.reset(0,track);skier.reset();fx.clear();pops=[];cut=0;cutAt=clock+3;slowUntil=0;slowNow=1;shake=flash=0;crashAt=0;stats={score:0};hookAt=clock
 $('over').hidden=true
 const p=at(run.s.p);eyeAt.set(p.x+1.2,p.y+2.4,p.z-5.5);aim.set(p.x,p.y+1,p.z+3)
 lead.yaw=0;lead.pitch=0
}
const lead={yaw:0,pitch:0,rise:0}

// --- Input -------------------------------------------------------------------
const keys=new Set(),touch={x:0,y:0,sx:0,sy:0,on:false,since:0,jump:0}
const down=(...k)=>k.some(c=>keys.has(c))
function human(){
 const s=run.s,pad=[...(navigator.getGamepads?.()||[])].find(Boolean),b=i=>pad?.buttons[i]?.pressed,ax=pad&&abs(pad.axes[0])>.15?pad.axes[0]:0,ay=pad&&abs(pad.axes[1])>.25?pad.axes[1]:0
 const o={steer:(down('KeyD','ArrowRight')?1:0)-(down('KeyA','ArrowLeft')?1:0)+ax,flip:0,grab:0,jump:down('Space')||b(0),tuck:false,brake:false}
 const fwd=down('KeyW','ArrowUp')||b(7)||ay<-.3,bk=down('KeyS','ArrowDown')||b(6)||ay>.3
 if(s.air)o.flip=(fwd?1:0)-(bk?1:0);else{o.tuck=fwd;o.brake=bk}
 o.grab=down('KeyJ')||b(2)?1:down('KeyK')||b(1)?2:down('KeyL')||b(3)?3:down('KeyI')||b(5)?4:0
 if(touch.on){
  const dx=touch.x-touch.sx,dy=touch.y-touch.sy
  if(s.air){
   if(abs(dy)>38&&abs(dy)>abs(dx))o.flip=dy<0?-1:1;else if(abs(dx)>30)o.steer=dx>0?1:-1
   else if(clock-touch.since>.22)o.grab=1+(s.tricks%4)
  }else o.steer=clamp(dx/70,-1,1)
 }
 if(touch.jump>0){touch.jump--;o.jump=touch.jump>1}
 return o
}
addEventListener('keydown',e=>{
 if(e.target.tagName==='INPUT')return
 if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)&&mode==='play')e.preventDefault()
 if(e.repeat)return
 keys.add(e.code)
 if(mode==='play'){
  if(e.code==='Escape')menu()
  if(e.code==='KeyC')nextCamera()
  if(e.code==='KeyH')showText=!showText
  if(e.code==='KeyM')mute()
  if(e.code==='KeyR')recorder?stopClip():startClip()
  if((e.code==='Space'||e.code==='Enter')&&run.s.crashed&&clock-crashAt>.7&&document.activeElement?.tagName!=='BUTTON'){keys.delete('Space');again()}
 }else if(e.code==='Enter'&&document.activeElement===document.body)play(false)
})
addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>keys.clear())
const surface=$('stage')
surface.addEventListener('pointerdown',e=>{touch.on=e.pointerType!=='mouse';touch.x=touch.sx=e.clientX;touch.y=touch.sy=e.clientY;touch.since=clock;touch.wasAir=run?.s.air;if(mode==='play'&&run.s.crashed&&clock-crashAt>.8)again()})
addEventListener('pointermove',e=>{if(!touch.on)return;touch.x=e.clientX;touch.y=e.clientY
 if(!run.s.air&&touch.sy-touch.y>60&&clock-touch.since<.5){touch.jump=6;touch.sy=touch.y;touch.since=clock}
 if(run.s.air!==touch.wasAir){touch.wasAir=run.s.air;touch.sx=touch.x;touch.sy=touch.y;touch.since=clock}})
for(const k of ['pointerup','pointercancel'])addEventListener(k,()=>touch.on=false)
function nextCamera(){shotMode=(shotMode+1)%4;cut=shotMode?[0,1,2,3][shotMode]:0;cutAt=shotMode?Infinity:0;toast(['Chase','Low follow','Selfie stick','Helmet'][shotMode]+' camera',1200)}

// --- Camera --------------------------------------------------------------------
// 0 chase, 1 low follow, 2 selfie stick ahead of the skier, 3 helmet, 4 side drone.
let lastCut=-1,fov=1
function director(){
 const s=run.s
 if(shotMode)return
 if(clock>cutAt&&cut){cut=0;cutAt=clock+2.6}
 if(!auto||cut||clock<cutAt||s.crashed)return
 // The autopilot frames its own footage. Every cut follows the action.
 const tube=track.features.find(f=>f.type==='tunnel'&&s.p.z>f.from+12&&s.p.z<f.to-60)
 const pick=(k,d)=>{cut=k;cutAt=clock+d}
 if(tube)pick(random()<.5?2:3,2.0)
 else if(s.air&&s.airTime<.12&&s.total>1.9&&random()<.55)pick(random()<.6?4:2,s.total*1.25)
 else if(!s.air&&random()<.0016)pick([1,3,2][random()*3|0],2.2)
}
function shoot(dt){
 const s=run.s,o=world_.origin,dead=s.crashed,p=dead?skier.root:new V(s.p.x,s.p.y-o.y,s.p.z-o.z),portrait=view.width<view.height
 const k=dead?0:cut,quick=k!==lastCut||clock<.05;lastCut=k
 const heading=dead?lead.yaw:atan2(s.vx,s.vz);lead.yaw+=(heading-lead.yaw)*(1-exp(-dt*(s.air?2.2:4.5)))
 const slope=dead?-.45:s.air?clamp(s.vy/max(10,s.vz),-1.2,.1):s.slope;lead.pitch+=(slope-lead.pitch)*(1-exp(-dt*3))
 const sp=clamp((s.v-20)/22),f=new V(sin(lead.yaw),0,cos(lead.yaw)),r=new V(f.z,0,-f.x)
 let want,look,angle,rate=9,up=null
 if(dead){const a=(clock-crashAt)*.35;want=p.add(new V(sin(a)*5.4,3.1,-6.2*cos(a)));look=p.add(new V(0,.3,1.5));angle=portrait?1.0:.85;rate=4}
 else if(k===3){want=skier.headAt.add(f.scale(-.30)).add(new V(0,.34,0));look=want.add(f.scale(6)).add(new V(0,(s.air?-.62:lead.pitch-.17)*6,0));angle=1.75;rate=60}
 else if(k===2){const w=sin(clock*.7)*.9+1.0;want=p.add(f.scale(3.5)).add(r.scale(w)).add(new V(0,.75+lead.pitch*3.3,0));look=p.add(new V(0,.95,0)).subtract(f.scale(1.5));angle=1.35;rate=16}
 else if(k===4){const side=s.p.x>track.line(s.p.z)?-1:1;want=p.add(r.scale(side*7.2)).add(f.scale(2.2-s.airTime*1.3)).add(new V(0,-.3,0));look=p.add(new V(0,.7,0));angle=.95;rate=12}
 else{
  const lowCam=k===1,d=(lowCam?4.1:portrait?4.9:4.7)+sp*.6+(s.air?.9:0),h=(lowCam?.65:1.7)-(s.air?.55:0)
  want=p.subtract(f.scale(d)).add(new V(0,h-lead.pitch*d*(lowCam?1:.86),0)).add(r.scale(-s.lean*.8))
  look=p.add(f.scale(7)).add(new V(0,(portrait?1.4:1.15)+lead.pitch*5.2,0));angle=(portrait?1.08:.92)+sp*.16;rate=11
 }
 const floor=track.at(want.x,want.z+o.z)-o.y+(k===1||k===2?.45:.9);if(want.y<floor&&k!==3)want.y=floor
 const inTube=track.features.find(q=>q.type==='tunnel'&&s.p.z>q.from-4&&s.p.z<q.to+8);if(inTube&&!dead)want.y=min(want.y,p.y+4.6)
 // Follow in the skier's own frame, so speed never outruns the lens.
 const wantR=want.subtract(p),lookR=look.subtract(p)
 if(quick||!shoot.off){shoot.off=wantR.clone();shoot.look=lookR.clone();fov=angle}
 const a=1-exp(-dt*rate);shoot.off=V.Lerp(shoot.off,wantR,a);shoot.look=V.Lerp(shoot.look,lookR,a);fov+=(angle-fov)*(1-exp(-dt*4))
 shake*=exp(-dt*5.2);const rumble=.012*sp*(s.air?.3:1)+shake*.20+(s.slide?.05*clamp(1-s.slide.gap/45):0),n=(q)=>(sin(clock*q)+sin(clock*q*1.73+1))*.5
 eyeAt.copyFrom(p).addInPlace(shoot.off);eyeAt.x+=n(41)*rumble;eyeAt.y+=n(53)*rumble;aim.copyFrom(p).addInPlace(shoot.look)
 const g=track.at(eyeAt.x,eyeAt.z+o.z)-o.y+.35;if(eyeAt.y<g)eyeAt.y=g
 cam.position.copyFrom(eyeAt)
 const dir=aim.subtract(eyeAt).normalize(),bank=k===3?-s.lean*.45:k<2?-s.lean*.13:0
 B.Quaternion.RotationYawPitchRollToRef(atan2(dir.x,dir.z),-Math.asin(clamp(dir.y,-1,1)),bank+n(37)*rumble*.25,cam.rotationQuaternion)
 cam.fov=fov;skier.mesh.setEnabled(k!==3||dead);for(const m of skier.skis)m.setEnabled(true)
 const wantBlur=(dead?.02:.01+.085*sp+(s.boost>1?.05:0))*(k===3?1.2:1)*(slowNow<.9?.4:1);blur+=(wantBlur-blur)*(1-exp(-dt*6));fringe=shake>.25?.004*clamp(shake):0
}

// --- Snow thrown by the skis ----------------------------------------------------
let owed=0,owedSlide=0
function spray(dt){
 const s=run.s,p=at(s.p),v=hypot(s.vx,s.vz),fwdx=s.vx/v,fwdz=s.vz/v,rx=fwdz,rz=-fwdx
 if(!s.crashed&&!s.air&&!s.rail){
  const e=abs(s.lean),side=-Math.sign(s.lean||1);owed+=dt*(30+v*2.2+e*v*34)*(low?.45:1)
  while(owed>1){
   owed--;const i=random()<.5?0:1,b=(random()-.72)*1.5,q=skier.tips[i],push=e*v*(.16+.34*random())*side+(random()-.5)*2.2,lift=.5+random()*(1.0+e*7.5),drag=.55+.25*random()
   fx.emit(q.x+fwdx*b,q.y+.05,q.z+fwdz*b,s.vx*drag+rx*push,s.slope*v*drag+lift,s.vz*drag+rz*push,.10+.34*random()*(0.35+e),.45+.85*random()*(.4+e))
   if(e>.25&&random()<.3)fx.emit(q.x,q.y+.05,q.z,s.vx*.6+rx*push*1.3,s.slope*v*.6+lift*1.3,s.vz*.6+rz*push*1.3,.010+.02*random(),.9,1)
  }
 }
 if(s.rail&&!s.crashed){for(let i=0;i<3;i++)fx.emit(p.x+(random()-.5)*.4,p.y,p.z,(random()-.5)*5+s.vx*.4,1+random()*3+s.vy*0,s.vz*(.35+.3*random()),.03+.03*random(),.5,3);if(clock>grindAt){grindAt=clock+.05;sfx('grind')}}
 const a=s.slide
 if(a){
  owedSlide+=dt*(low?46:88)
  while(owedSlide>1){
   owedSlide--;const q=(random()-.5)*2,z=s.p.z-a.gap-random()*22-abs(q)*7,x=track.line(z)+q*30,y=track.at(x,z)-world_.origin.y
   fx.emit(x,y+1.5+random()*4,z-world_.origin.z,(random()-.5)*6,-s.v*.42+random()*7,s.v*(.74+.2*random()),3.2+4.6*random(),1.5+random(),2)
  }
 }
 const d=hypot(s.p.x-markX,s.p.z-markZ)
 if(d>.55){markX=s.p.x;markZ=s.p.z;if(!s.crashed){const [l,r]=skier.tips,o=world_.origin,w=q=>({x:q.x,y:q.y+o.y,z:q.z+o.z}),c=cos(s.yawBack||0);world_.mark(w(l),w(r),rx,rz,.075+.09*abs(s.lean),s.air||s.rail?0:1)}}
}

// --- One tick ---------------------------------------------------------------------
function tick(real){
 clock+=real
 const s=run.s
 let rateGoal=1
 if(s.crashed)rateGoal=clock<slowUntil?.32:1
 else if(s.air&&s.total>2&&s.airTime>.4&&s.airTime<1.05&&s.left>.5&&!s.rail)rateGoal=.45
 slowNow+=(rateGoal-slowNow)*(1-exp(-real*(rateGoal<slowNow?12:7)))
 const slow=slowNow<.75;if(slow!==wasSlow){wasSlow=slow;if(!s.crashed)sfx('slow',slow?1:0)}
 let left=real*slowNow
 while(left>1e-5){
  const dt=min(left,1/90);left-=dt;time+=dt
  if(s.crashed){
   const q=skier.fall(dt);s.p.z=skier.root.z+world_.origin.z;s.p.x=skier.root.x;s.p.y=skier.root.y+world_.origin.y
   if(q.hit>5&&clock>thudAt){thudAt=clock+.16;sfx('thud',clamp(q.hit/16));fx.burst(skier.root,{x:0,y:0,z:q.speed},.12+.3*clamp(q.hit/18));shake=max(shake,.35*clamp(q.hit/16))}
   if(s.slide)s.slide.gap-=dt*24;track.extend(s.p.z+900)
  }else{run.step(dt,auto?bot(s):human());if(!s.crashed)skier.pose(s,dt)}
  spray(dt)
 }
 director();shoot(real);flash*=exp(-real*7)
 const env=world_.update(s.p,cam,time,flash*.2)
 lens.imageProcessing.exposure=env.exposure*.86
 // Drifting snow plume off the ridge, always between the lens and the sun.
 fx.update(real*slowNow,cam,s.crashed?V.Zero():new V(s.vx,s.air?s.vy:s.slope*s.v,s.vz),env.snow)
 if(!offline&&sound&&mode==='play'){sound.fill(ac.currentTime+.18);sound.bed(ac.currentTime,s.crashed?.1:clamp((s.v-12)/34),s.crashed?0:abs(s.lean),s.air,s.slide?clamp(1-s.slide.gap/80):0)}
 else if(offline)log.push([clock,'bed',[s.crashed?.1:clamp((s.v-12)/34),s.crashed?0:abs(s.lean),s.air,s.slide?clamp(1-s.slide.gap/80):0]])
 if(s.crashed){
  if(mode==='play'&&!auto&&clock-crashAt>1&&!recorder)$('over').hidden=false
  if(recorder&&clock-crashAt>2.6)stopClip()
  if(auto&&clock-crashAt>3.2&&!offline)restart(1+(random()*1e6|0))
 }
 if(recorder&&clock-recordFrom>90)stopClip()
}

// --- Text in the picture --------------------------------------------------------------
const commas=n=>round(n).toLocaleString('en-US')
function words(g,text,x,y,size,color,align='center',limit=1e9,stroke=.13){
 g.textAlign=align;g.textBaseline='middle';g.lineJoin='round'
 do g.font=size+'px Barlow,Impact,sans-serif';while(g.measureText(text).width>limit&&(size-=3)>12)
 if(stroke){g.lineWidth=size*stroke;g.strokeStyle='#07101ee0';g.strokeText(text,x,y)}
 g.fillStyle=color;g.fillText(text,x,y);return size
}
function draw(){
 const g=ink,W=glass.width,H=glass.height,portrait=H>W,u=(portrait?W:H)/1080;g.clearRect(0,0,W,H)
 if(mode!=='play'||!showText)return
 const s=run.s,mx=W/2,edge=portrait?58*u:54*u,top=portrait?H*.105:64*u,recording=film||recorder
 const alt=8849+s.p.y
 words(g,commas(alt)+' m',edge,top,84*u,'#fff','left');words(g,round(s.crashed?0:hypot(s.vx,s.vz,s.air?s.vy:s.slope*s.v)*3.6)+' km/h',edge,top+72*u,52*u,'#fff','left')
 words(g,commas(stats.score||0),W-edge,top,84*u,'#fff','right')
 if(s.combo>1){
  words(g,'×'+(s.combo%1?s.combo.toFixed(1):s.combo),W-edge,top+72*u,60*u,'#ff8a3c','right')
  const w=150*u,k=clamp(s.comboTime/6.5);g.fillStyle='#07101e90';g.fillRect(W-edge-w,top+112*u,w,9*u);g.fillStyle='#ff8a3c';g.fillRect(W-edge-w*k,top+112*u,w*k,9*u)
 }
 const hookT=clock-hookAt,hook=hookText.trim().toUpperCase()
 const cy=portrait?H*.27:H*.21
 let hooking=recording&&hook&&hookT<hookHold
 if(hooking){
  // Set on two lines when it is long, readable from the very first frame.
  const w=hook.split(' '),rows=[''];for(const q of w){if(rows.at(-1)&&(rows.at(-1)+' '+q).length>14)rows.push(q);else rows[rows.length-1]=(rows.at(-1)+' '+q).trim()}
  const a=1-smooth((hookT-hookHold+.35)/.35);g.globalAlpha=a;rows.forEach((r,i)=>words(g,r,mx,cy+(i-(rows.length-1)/2)*142*u,156*u,'#fff','center',W-100*u));g.globalAlpha=1
 }
 if(!s.crashed&&!hooking){
  const p=[...pops].reverse().find(q=>!q.small&&clock-q.t<1.7),n=[...pops].reverse().find(q=>q.small&&clock-q.t<.8)
  if(p){
   const t=clock-p.t,q=1+.55*max(0,1-t/.13)**2,a=1-smooth((t-1.35)/.35);g.save();g.globalAlpha=a;g.translate(mx,cy);g.scale(q,q)
   const size=words(g,p.text,0,0,(p.text.length>18?104:132)*u,p.warn?'#ff4a34':'#fff','center',W/q-90*u)
   if(p.gain)words(g,(p.perfect?'PERFECT  ':'')+'+'+commas(p.gain),0,size*.92,70*u,'#ff8a3c');g.restore()
  }else if(s.air&&s.airTime>.8&&s.total>1.5)words(g,s.airTime.toFixed(1)+' s',mx,cy,92*u,'#fff')
  if(n){const t=clock-n.t;g.globalAlpha=1-t/.8;words(g,'CLOSE CALL',mx,cy+(p?190*u:0),74*u,'#ffd23c');g.globalAlpha=1}
  if(s.slide){const w=portrait?430*u:470*u,y=portrait?H*.74:H*.86,k=clamp(1-s.slide.gap/75);words(g,'AVALANCHE '+round(s.slide.gap)+' m',mx,y,64*u,k>.72?'#ff4a34':'#fff');g.fillStyle='#07101e90';g.fillRect(mx-w/2,y+42*u,w,12*u);g.fillStyle=k>.72?'#ff4a34':'#fff';g.fillRect(mx-w/2,y+42*u,w*k,12*u)}
 }
 if(s.crashed){
  const t=clock-crashAt,q=1+.6*max(0,1-t/.15)**2;g.save();g.translate(mx,cy);g.scale(q,q);words(g,s.reason,0,0,150*u,'#ff4a34','center',W/q-90*u);g.restore()
  if(t>.7){words(g,commas(stats.score||0)+' points',mx,cy+140*u,82*u,'#fff');words(g,commas(-s.p.y)+' m descended · '+s.tricks+' tricks',mx,cy+214*u,48*u,'#fff');if(stats.record)words(g,'NEW BEST',mx,cy+284*u,60*u,'#ff8a3c')}
 }
 if(recording)words(g,'arpitkarwasara.in/everestski',mx,portrait?H*.815:H-40*u,40*u,'#ffffffd8')
 if(!recording&&!auto&&hookT<7&&hookT>1&&!coarse){const tip=s.air?'A D spin   ·   W S flip   ·   J K L I grab':'A D to carve. Ramps launch you.';words(g,tip,mx,H*.78,42*u,'#fff')}
}

// --- Clips -----------------------------------------------------------------------------
let recorder,recordFrom=0,mixer
function startClip(){
 if(recorder||mode!=='play')return
 const type=['video/mp4;codecs=avc1.640033,mp4a.40.2','video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4;codecs=avc1.640033,opus','video/mp4;codecs=avc1.42E01E,opus','video/mp4','video/webm;codecs=vp9,opus','video/webm'].find(t=>window.MediaRecorder?.isTypeSupported(t))
 if(!type||!view.captureStream)return toast('This browser cannot record. Use Chrome, Edge or Safari.')
 const portrait=view.width<view.height,c=mixer=document.createElement('canvas');c.width=portrait?1080:1920;c.height=portrait?1920:1080;c.g=c.getContext('2d',{alpha:false});compose()
 const stream=c.captureStream(60);if(tap)for(const t of tap.stream.getAudioTracks())stream.addTrack(t)
 const parts=[],r=recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:18e6,audioBitsPerSecond:192e3});recordFrom=clock;hookAt=clock
 r.ondataavailable=e=>e.data.size&&parts.push(e.data)
 r.onstop=async()=>{
  for(const t of stream.getVideoTracks())t.stop()
  const ext=type.includes('mp4')?'mp4':'webm',a=document.createElement('a'),kind=r.mimeType||type;let blob=new Blob(parts,{type:type.split(';')[0]}),aac=/mp4a/.test(kind)
  // Opus sound is silent on many phones, so swap it for AAC before saving.
  if(ext==='mp4'&&!aac)try{toast('Finishing the sound…',0);blob=await (await import('./render/sound.js')).toAAC(blob);aac=true}catch(e){console.warn(e)}
  a.href=URL.createObjectURL(blob);a.download='everest-ski-'+Date.now()+'.'+ext;a.textContent='Save it again';a.click()
  toast('Clip saved, '+(blob.size/1e6).toFixed(0)+' MB.'+(aac&&/avc1/.test(kind)?'':' This browser cannot save H.264 video with AAC sound, so some players will be silent. For Instagram, record in Chrome or Edge on Windows or Mac.'),12000,a);setTimeout(()=>URL.revokeObjectURL(a.href),6e4)
 }
 r.start(1000);$('rec').classList.add('on');$('rec').textContent='Stop'
}
function stopClip(){const r=recorder;if(!r)return;recorder=null;r.stop();$('rec').classList.remove('on');$('rec').textContent='Record';if(run.s.crashed&&!auto)$('over').hidden=false}
function compose(){const c=mixer,g=c.g;g.drawImage(view,0,0,c.width,c.height);g.drawImage(glass,0,0,c.width,c.height)}

// --- Screens -----------------------------------------------------------------------------
function layout(){
 const w=innerWidth,h=innerHeight,tallNow=film&&mode==='play',st=$('stage').style
 let cw=w,ch=h;if(tallNow){ch=min(h,w*16/9);cw=ch*9/16}
 st.width=cw+'px';st.height=ch+'px'
 const cap=low?900:1920,d=min(devicePixelRatio||1,2)*scale,k=min(1,cap/max(cw*d,ch*d))
 const W=max(2,round(cw*d*k)),H=max(2,round(ch*d*k));if(view.width!==W||view.height!==H)engine.setSize(W,H)
 glass.width=round(cw*min(devicePixelRatio||1,2));glass.height=round(ch*min(devicePixelRatio||1,2))
}
addEventListener('resize',()=>offline||layout())
function play(pilot){
 wake();auto=pilot;mode='play';shotMode=0;$('menu').hidden=true;$('tools').hidden=false;$('toast').hidden=true;document.activeElement?.blur();layout()
 sound?.play('drop',ac.currentTime);restart(1+(random()*1e6|0));if(film)startClip()
 if(muted)toast(coarse?'Sound is off. Tap “Sound off” to turn it on.':'Sound is off. Press M to turn it on.',6000)
}
function again(){sound?.play('drop',ac.currentTime);const f=film;restart(1+(random()*1e6|0));document.activeElement?.blur();if(f)startClip()}
function menu(){stopClip();mode='menu';auto=true;$('menu').hidden=false;$('tools').hidden=true;$('over').hidden=true;keys.clear();ac?.suspend();layout();restart(1+(random()*1e6|0));best()}
function best(){const b=+store.get('best');$('record').textContent=b?'Best '+commas(b):''}
function mute(){muted=!muted;store.set('muted',muted?1:0);if(sound)sound.master.gain.setTargetAtTime(muted?0:.8,ac.currentTime,.03);$('mute').textContent=muted?'Sound off':'Sound on'}
$('go').onclick=()=>play(false);$('auto').onclick=()=>play(true);$('again').onclick=again;$('home').onclick=$('pause').onclick=menu;$('mute').onclick=mute;$('cam').onclick=()=>{nextCamera();$('cam').blur()}
$('rec').onclick=()=>{recorder?stopClip():startClip();$('rec').blur()}
$('mute').textContent=muted?'Sound off':'Sound on'
document.addEventListener('visibilitychange',()=>{if(document.hidden){keys.clear();ac?.suspend()}else if(mode==='play')ac?.resume()})

// --- Loop ------------------------------------------------------------------------------------
restart(seed);skier.pose(run.s,.016)
if(!offline)layout();best()
await document.fonts.load('80px Barlow').catch(()=>{})
await scene.whenReadyAsync()
let slowFrames=0,frames=0,last=performance.now(),spent=0
function frame(dt){tick(dt);scene.render();draw();if(recorder)compose()}
if(offline)window.ski={
 begin(w,h,{seed:n=1,hook='',text=true,hold=2.7}={}){hookHold=hold;engine.setSize(w,h);glass.width=w;glass.height=h;mode='play';auto=true;film=!!hook;showText=text;hookText=hook;$('menu').hidden=true;$('stage').style.width=w+'px';$('stage').style.height=h+'px';clock=0;log.length=0;restart(n)},
 step(n,dt,render=true){for(let i=0;i<n;i++)tick(dt);if(render){scene.render();draw()}return this.state()},
 state(){const s=run.s;return {z:s.p.z,y:s.p.y,v:s.v,air:s.air,crashed:s.crashed,reason:s.reason,score:s.score,cut,clock,zone:track.zoneAt(s.p.z).b.id,slide:s.slide?.gap,err:engine._gl?.getError()}},
 blend(){const c=mixer??=document.createElement('canvas');if(c.width!==view.width||c.height!==view.height||!c.g){c.width=view.width;c.height=view.height;c.g=c.getContext('2d')}compose();return c},
 shot(q=.9){return this.blend().toDataURL('image/jpeg',q)},
 // Skip to a point on the mountain, for screenshots and tests.
 jump(z){while(run.s.p.z<z&&!run.s.crashed){run.step(1/60,bot(run.s))}for(let i=0;i<40;i++)world_.update(run.s.p,cam,time,0,999)},
 set cut(v){cut=v;cutAt=Infinity;shotMode=v?1:0},get run(){return run},get log(){return log},crash(r){run.crash(r)},
 // Ride ahead to a zone and start the clip clean from there.
 skip(id){
  for(let n=0;n<40;n++){
   while(!run.s.crashed&&run.s.p.z<9000){const k=track.zoneAt(run.s.p.z);if(k.b.id===id&&k.t>=1&&!run.s.air&&!run.s.slide)break;run.step(1/60,bot(run.s))}
   if(!run.s.crashed&&run.s.p.z<9000)break
   restart(seed+1)
  }
  for(let i=0;i<40;i++)world_.update(run.s.p,cam,time,0,999)
  const s=run.s;s.score=0;s.combo=1;s.tricks=0;pops=[];stats={score:0};log.length=0;flash=shake=0;cut=0;cutAt=clock+3;hookAt=clock;skier.reset();fx.clear();lead.yaw=s.yaw;lead.pitch=s.slope;shoot.off=null
 },
 async mix(seconds,voice){
  const ctx=new OfflineAudioContext(2,Math.ceil(seconds*48000),48000),a=studio(ctx);a.begin(0);a.fill(seconds);a.master.gain.value=.8
  for(const [t,name,p] of log)if(t<seconds)name==='bed'?a.bed(t,...p):a.play(name,t,p)
  if(voice){
   // Speech sits on top: the music steps back until the line is over.
   const b=ctx.createBuffer(1,voice.data.length,voice.rate),s=ctx.createBufferSource(),v=ctx.createGain(),lift=ctx.createBiquadFilter(),t=.2,end=t+voice.seconds
   b.getChannelData(0).set(voice.data);s.buffer=b;lift.type='peaking';lift.frequency.value=3000;lift.gain.value=3;v.gain.value=.95;s.connect(lift).connect(v).connect(ctx.destination);s.start(t)
   for(const [g,full,low] of [[a.music.gain,.62,.16],[a.fx.gain,.9,.35]]){g.setValueAtTime(low,0);g.setValueAtTime(low,end);g.linearRampToValueAtTime(full,end+.35)}
  }
  const b=await ctx.startRendering(),L=b.getChannelData(0),R=b.getChannelData(1);let peak=.01
  for(let i=0;i<L.length;i++)peak=max(peak,abs(L[i]),abs(R[i]))
  const k=min(1.4,.95/peak);for(let i=0;i<L.length;i++){L[i]*=k;R[i]*=k}return [L,R]
 },
 async audio(seconds){
  const [L,R]=await this.mix(seconds),o=new Int16Array(L.length*2);for(let i=0;i<L.length;i++){o[2*i]=L[i]*32767;o[2*i+1]=R[i]*32767}
  const u=new Uint8Array(o.buffer);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)
 }
}
else engine.runRenderLoop(()=>{
 const t=performance.now(),dt=min(.05,(t-last)/1000);spent+=t-last;last=t
 if(document.hidden)return
 frame(dt)
 // Trade resolution for frame rate until the hill runs smoothly.
 if(++frames===45){
  const ms=spent/45;frames=0;spent=0
  if(ms>21&&scale>.5){if(++slowFrames>1){scale=max(.5,scale*.85);slowFrames=0;layout()}}else slowFrames=0
 }
})
$('go').disabled=$('auto').disabled=false;$('go').textContent='Drop in'
window.skiReady=true
