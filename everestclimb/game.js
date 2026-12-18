import {route,legs,clamp} from './route.js'
import {build} from './world.js?v=2'
import {gear} from './gear.js?v=2'
import {physics,havok} from './physics.js'
import {effects} from './effects.js'
import {start,toggle,sound,step} from './audio.js'
const B=BABYLON,V=B.Vector3,$=id=>document.getElementById(id)
const canvas=$('view'),keys=new Set(),select=$('select'),saveKey='everest-expedition-2'
let engine,scene,cam,r,sim,kit,fx,gfx,sun,sky
let busy=true,active=false,paused=false,done=false,paint=true,drag=false,locked=false
let clock=0,yaw=0,pitch=0,eyeY=0,stroke=0,gait=0,notice=0,wind=0,storm=0,carry=0,elapsed=0
let saved
try{saved=JSON.parse(localStorage.getItem(saveKey))}catch{}
if(!Number.isInteger(saved?.id)||!legs[saved.id])saved={id:0,z:0,time:0}
function save(){
 saved={id:r.id,z:sim.state.checkpoint,time:elapsed}
 try{localStorage.setItem(saveKey,JSON.stringify(saved))}catch{}
}
legs.forEach(([name,alt],i)=>select.add(new Option((i+1)+' / 8  ·  '+name+'   ·   '+alt.toLocaleString('en-US')+' m',i)))
select.value=saved.id
function tell(message){notice=2.7;$('notice').innerHTML='<span>'+message+'</span>'}
function resize(){
 engine.setHardwareScalingLevel(Math.max(1,innerWidth/2560,innerHeight/1440))
 engine.resize();paint=true
}
async function renderer(){
 if(navigator.gpu&&await B.WebGPUEngine.IsSupportedAsync.catch(()=>false)){
  const gpu=new B.WebGPUEngine(canvas,{antialias:true})
  try{
   await gpu.initAsync()
   return gpu
  }catch(error){console.warn('WebGPU initialization failed',error);gpu.dispose()}
 }
 return new B.Engine(canvas,true,{preserveDrawingBuffer:true,stencil:true})
}
function face(z){
 yaw=Math.atan((r.line(z+4)-r.line(z))/4)
 pitch=-Math.atan2(r.height(z+5)-r.height(z),5)*.8+.08
 eyeY=sim.p.y+.72;carry=gait=stroke=0
}
async function load(id,z=0){
 busy=true;active=false;keys.clear()
 $('load').hidden=false;$('load').textContent='PREPARING  /  '+legs[id][0].toUpperCase()
 await new Promise(f=>requestAnimationFrame(f))
 scene?.dispose();scene=new B.Scene(engine);r=route(id)
 cam=new B.FreeCamera('eyes',new V(0,0,0),scene)
 cam.minZ=.048;cam.maxZ=40000;cam.fov=1.2
 sky=new B.HemisphericLight('sky light',V.Up(),scene);sky.intensity=.88;sky.groundColor=new B.Color3(.46,.54,.68)
 sun=new B.DirectionalLight('sun',new V(.75,-.52,-.34),scene)
 sun.diffuse=new B.Color3(1,.87,.73)
 const world=await build(scene,r)
 gfx=world.gfx
 kit=gear(scene,cam,r,world.casters)
 gfx.setup(world.casters)
 sim=physics(scene,r,world,await havok)
 fx=effects(scene,cam,r)
 sim.reset(clamp(z,0,r.end-2));face(sim.p.z);notice=0;done=false
 cam.position.set(-6.8,r.ground(-6.8,-3)+3.7,-4.9)
 cam.rotation.set(-.22,.4,0)
 if(id===0){cam.position.set(-2.5,2.45,-3.2);cam.rotation.set(-.12,.32,0)}
 for(const item of [kit.axe,kit.left,...kit.boots])item.setEnabled(false)
 weather();gfx.update(cam.position,clock,storm)
 await scene.whenReadyAsync()
 // The engine submits the first frame inside its render loop.
 busy=false;paint=true;$('load').hidden=true
}
function weather(){
 const t=clock+12*r.id
 storm=clamp(.09+.48*Math.sin(t*.037-1.4)+.28*Math.sin(t*.083)+(r.id===4?.25:0))
 wind=13+storm*54+5*Math.sin(t*.73)+3*Math.cos(t*1.8)+r.id*1.6
 sun.direction.copyFrom(gfx.sun).scaleInPlace(-1)
 sun.intensity=1.08-.83*storm
 fx.update(storm,wind)
}
function pause(){
 if(!active)return
 active=false;paused=true;keys.clear();drag=false;paint=true;document.exitPointerLock?.()
 $('hud').hidden=true;$('menu').hidden=false;$('reset').hidden=false
 select.hidden=false;select.value=done?(r.id+1)%8:r.id
 $('title').innerHTML=done?(r.id===7?'Summit<br>reached':'Stage<br>complete'):'Climb<br>paused'
 $('desc').textContent=done?(r.id===7?'8,849 m · You made it to the summit. Total climbing time '+Math.floor(elapsed/60)+' min '+Math.floor(elapsed%60)+' sec.':legs[r.id+1][7]):'Hold Space on steep ground. Stop to recover. R returns you to the last anchor. Choose a stage to travel there.'
 if(!done)save()
 else if(r.id<7){
  saved={id:r.id+1,z:0,time:elapsed}
  try{localStorage.setItem(saveKey,JSON.stringify(saved))}catch{}
 }
 button()
}
function button(){
 const same=+select.value===r?.id
 const msg=paused&&!done&&same?'Resume':done&&r.id===7&&+select.value===0?'New expedition':done&&+select.value===r.id+1?'Next stage':!paused&&+select.value===saved.id&&(saved.z||saved.id)?'Continue':+select.value===0?'Begin ascent':'Start stage'
 $('go').innerHTML=msg+' <span>→</span>'
}
select.onchange=()=>{button();$('desc').textContent=legs[+select.value][7]}
async function play(restart){
 if(busy)return
 start();const id=restart?r.id:+select.value
 const resume=!restart&&paused&&!done&&id===r.id
 const fromSave=!restart&&!paused&&saved.id===id
 if(!resume){
  if(!paused)elapsed=fromSave?saved.time:0
  if(done&&r.id===7&&id===0)elapsed=0
  const z=fromSave?saved.z:0
  if(id!==r.id)await load(id,z)
  else {sim.reset(z);face(z)}
  save()
 }
 done=paused=false;active=true
 $('menu').hidden=true;$('hud').hidden=false
 canvas.focus()
 try{await canvas.requestPointerLock?.()}catch{tell('Drag or use arrow keys to look around')}
}
function failure(e){
 console.error(e);active=false;busy=true;$('menu').hidden=false;$('load').hidden=true
 $('desc').textContent='The 3D scene could not start. Check hardware acceleration and reload.'
 $('go').textContent='Reload';$('go').disabled=false;$('go').onclick=()=>location.reload()
}
$('go').onclick=()=>play(false).catch(failure)
$('reset').onclick=()=>play(true).catch(failure)
$('sound').onclick=()=>{$('sound').textContent='♫　Music '+(toggle()?'on':'off')}
document.onpointerlockchange=()=>{if(locked&&!document.pointerLockElement)pause();locked=!!document.pointerLockElement}
canvas.onmousedown=()=>{drag=true;if(active&&!locked)canvas.requestPointerLock?.()?.catch(()=>{})}
window.onmouseup=()=>drag=false
document.onmousemove=e=>{if(active&&(locked||drag)){yaw+=e.movementX*.002;pitch=clamp(pitch+e.movementY*.002,-1.46,1.54)}}
window.onblur=()=>pause()
window.onkeydown=e=>{
 if(e.repeat)return
 if(e.code==='KeyM')$('sound').click()
 if(!active)return
 keys.add(e.code)
 if(e.code==='KeyP'||e.code==='Escape')pause()
 const s=sim.state
 if(e.code==='KeyR'){sim.reset(s.checkpoint);face(s.checkpoint);tell('Back at the last marker')}
 if(e.code==='KeyE'){
  if(s.clip)s.clip=false
  else if(Math.abs(sim.p.x-r.line(sim.p.z))<2.1){s.clip=true;s.anchor=sim.p.z}
  else tell('Move closer to the orange rope')
 }
}
window.onkeyup=e=>keys.delete(e.code)
const down=k=>+keys.has(k)
function advance(dt){
 const {p,state:s}=sim
 clock+=dt;elapsed+=dt;notice-=dt;weather()
 yaw+=(down('ArrowRight')-down('ArrowLeft'))*dt*1.7
 pitch=clamp(pitch+(down('ArrowDown')-down('ArrowUp'))*dt*1.25,-1.46,1.54)
 const event=sim.tick(dt,keys,yaw,wind,clock)
 if(event==='anchor'){save();tell('Anchor secured　·　'+Math.round(r.altitude(p.z))+' m')}
 if(event==='fall'){face(p.z);tell('Lost footing · Returned to anchor')}
 if(event==='finish'){
  done=true;yaw=Math.PI+.4;pitch=.24
  cam.rotation.set(pitch,yaw,0);pause();return
 }
 const using=down('Space')&&s.motion>.1
 const prev=stroke
 if(using)stroke+=5*dt
 if(using&&Math.sin(stroke)>0&&Math.sin(prev)<=0){
  step(true)
  const x=p.x+Math.sin(yaw)*.76+.16,z=p.z+Math.cos(yaw)*.76
  if(!r.gap(z)){fx.print(x,z,yaw,true);sim.scatter(new V(x,r.ground(x,z),z))}
 }
 const last=gait;gait+=Math.min(s.motion,3)*dt*5.7
 if(Math.floor(last/Math.PI)!==Math.floor(gait/Math.PI)){
  step(false)
  const side=Math.cos(gait)>.0?.125:-.125
  fx.print(p.x+Math.cos(yaw)*side,p.z-Math.sin(yaw)*side,yaw,false)
 }
 eyeY+=(p.y+.715-eyeY)*(1-Math.exp(-dt*15))
 cam.position.set(p.x,eyeY+.026*Math.sin(gait*2)+.017*Math.sin(clock*3),p.z)
 cam.rotation.set(pitch,yaw,.008*Math.sin(gait)+.012*storm*Math.sin(clock*4))
 const pull=using?Math.sin(stroke):0
 kit.axe.position.set(.333+.011*Math.sin(gait)-.1*pull,-.272+.023*Math.cos(gait)+pull*.125,.505+.127*pull)
 kit.axe.rotation.set(.28+.78*pull,-.15,.2+.11*pull)
 kit.left.position.set(-.34,-.322-.032*Math.cos(gait)-.06*pull,.56-.077*pull)
 kit.left.rotation.set(.4-.34*pull,.17,-.25)
 kit.boots.forEach((boot,i)=>{
  const d=i?1:-1,a=.12*d,b=.15+.14*d*Math.sin(gait)
  const x=p.x+a*Math.cos(yaw)+b*Math.sin(yaw),z=p.z-a*Math.sin(yaw)+b*Math.cos(yaw)
  boot.position.set(x,(r.gap(z)?r.height(z)+.17:r.ground(x,z))+.08*Math.max(0,d*Math.cos(gait)),z)
  boot.rotation.set(-Math.atan2(r.height(z+.2)-r.height(z-.2),.4),yaw,0)
 })
}
function hud(){
 const {state:s,p}=sim
 $('zone').textContent=(r.id+1)+' / 8　'+r.name
 $('alt').textContent=Math.round(r.altitude(p.z)).toLocaleString('en-US')+' m'
 $('route').max=r.end-1;$('route').value=p.z;$('bar').value=s.energy
 $('clip').textContent=s.taut?'● Rope holding':s.clip?'● Clipped in':'○ Free climbing'
 $('weather').textContent=(storm>.6?'Blizzard':storm>.21?'Flurries':'Clear')+'　−'+Math.round(6+(r.altitude(p.z)-5364)*.006+storm*8)+'°C'
 $('wind').textContent=Math.round(wind)+' km/h'
 $('notice').hidden=notice<=0
 const hint=s.energy<4?'Stop to catch your breath':s.taut?'Rope caught · R to reset':s.hard&&!down('Space')?'Hold SPACE + W · Plant ice axe':!s.clip?'E · Clip to rope':s.ladder?'Ladder · Keep to the center':p.z<6?'WASD　Move　 /　 Space　Ice axe　 /　 E　Unclip':''
 $('hint').innerHTML=hint?'<span>'+hint+'</span>':''
}
async function init(){
 engine=await renderer()
 $('engine').textContent=engine.isWebGPU?'WebGPU':'WebGL 2'
 resize();window.onresize=resize
 await load(saved.id,saved.z)
 select.hidden=false
 if(saved.id||saved.z)$('desc').textContent='Resume at '+r.name+' or choose a different stage.'
 $('go').disabled=false;button()
 engine.runRenderLoop(()=>{
  if(busy||(!active&&!paint))return
  paint=false
  if(active){
   carry+=Math.min(.12,engine.getDeltaTime()/1000)
   while(active&&carry>=1/60){carry-=1/60;advance(1/60)}
   hud()
  }
  for(const item of [kit.axe,kit.left,...kit.boots])item.setEnabled(active)
  gfx.update(cam.position,clock,storm);sound(wind);scene.render()
 })
}
init().catch(failure)
