import {world,ground,line,end,clamp} from './world.js'
import {gear} from './gear.js'
import {start,toggle,sound,step} from './audio.js'
const B=BABYLON,V=B.Vector3,$=id=>document.getElementById(id)
const canvas=$('view'),engine=new B.Engine(canvas,true,{preserveDrawingBuffer:true}),scene=new B.Scene(engine)
const cam=new B.FreeCamera('eyes',new V(0,0,0),scene)
cam.minZ=.065;cam.maxZ=35000;cam.fov=1.19;cam.inertia=0
const light=new B.HemisphericLight('blue sky',V.Up(),scene);light.intensity=.84
light.groundColor=new B.Color3(.43,.5,.61)
const sun=new B.DirectionalLight('sun',new V(-.64,-.39,-.68),scene)
sun.diffuse=new B.Color3(1,.88,.72)
const resize=()=>{engine.setHardwareScalingLevel(Math.max(1,innerWidth/2300));engine.resize()}
resize();onresize=resize
const keys=new Set()
let active=false,won=false,ready=false,locked=false,drag=false
let x,z,vx,vz,yaw,pitch,energy,clip,checkpoint,clock,gait,stroke,slip,belay,notice,storm,wind,eyeY
function reset(at=0){
 checkpoint=z=at;x=line(z)-.87;vx=vz=0;energy=100;clip=true;slip=0;belay=z
 yaw=Math.atan((line(z+3)-line(z))/3);pitch=-.041;gait=stroke=0;eyeY=ground(x,z)+1.6
 if(!at){clock=storm=notice=0;won=false}
}
reset()
function tell(msg){notice=3;$('notice').innerHTML='<span>'+msg+'</span>'}
function pause(){
 if(!active)return
 active=false;keys.clear();document.exitPointerLock?.()
 $('hud').hidden=true;$('menu').hidden=false;$('reset').hidden=false
 $('title').innerHTML=won?'Summit<br>reached':'Climb<br>paused'
 $('desc').textContent=won?'8,849 m · You reached the roof of the world in '+Math.floor(clock/60)+' min '+Math.floor(clock%60)+' sec. Enjoy the view.':'Hold Space to plant your axe on steep ice. Stop moving to recover. Press R to return to the last marker.'
 $('go').innerHTML=won?'Explore summit <span>→</span>':'Resume <span>→</span>'
}
function play(){
 if(!ready)return
 start();active=true;$('hud').hidden=false;$('menu').hidden=true
 canvas.focus();canvas.requestPointerLock?.()?.catch(()=>tell('Drag to look around'))
}
$('go').onclick=play;$('reset').onclick=()=>{reset();play()}
$('sound').onclick=()=>{$('sound').textContent='♫　Music '+(toggle()?'on':'off')}
document.onpointerlockchange=()=>{if(locked&&!document.pointerLockElement)pause();locked=!!document.pointerLockElement}
canvas.onmousedown=()=>drag=true;window.onmouseup=()=>drag=false
document.onmousemove=e=>{if(active&&(locked||drag)){yaw+=e.movementX*.002;pitch=clamp(pitch+e.movementY*.002,-1.43,1.43)}}
window.onblur=()=>{keys.clear();if(active)pause()}
window.onkeydown=e=>{
 if(e.repeat)return
 if(e.code==='KeyM')$('sound').click()
 if(!active)return
 keys.add(e.code)
 if(e.code==='KeyP'||e.code==='Escape')pause()
 if(e.code==='KeyR'){reset(checkpoint);tell('Back at the last marker')}
 if(e.code==='KeyE'){
  if(clip)clip=false
  else if(Math.abs(x-line(z))<2.35){clip=true;belay=z}
  else tell('Move closer to the orange rope')
 }
}
window.onkeyup=e=>keys.delete(e.code)
const down=k=>+keys.has(k)
let axe,shade
function weather(){
 storm=clamp(.12+.61*Math.sin(clock*.037-1.4)+.35*Math.sin(clock*.083))*(.8+.2*z/end)
 wind=14+storm*48+5*Math.sin(clock*.73)+3*Math.cos(clock*1.8)
}
function advance(dt){
 clock+=dt;notice-=dt;weather()
 yaw+=(down('ArrowRight')-down('ArrowLeft'))*dt*1.7
 pitch=clamp(pitch+(down('ArrowDown')-down('ArrowUp'))*dt*1.25,-1.43,1.43)
 const f=down('KeyW')-down('KeyS'),s=down('KeyD')-down('KeyA'),len=Math.hypot(f,s)||1
 let dx=(f*Math.sin(yaw)+s*Math.cos(yaw))/len,dz=(f*Math.cos(yaw)-s*Math.sin(yaw))/len
 if(clip&&f>0&&!s&&dz>.5){
  const guide=clamp((line(z+2)-x-.78)/2,-.89,.89)
  dx=.24*dx+.76*guide;dz=Math.sqrt(1-dx*dx)
 }
 const h=ground(x,z),gx=(ground(x+.32,z)-ground(x-.32,z))/.64,gz=(ground(x,z+.32)-ground(x,z-.32))/.64
 const rise=gx*dx+gz*dz,grade=Math.hypot(gx,gz)
 const plant=down('Space'),moving=f||s,hard=rise>1.16
 const pace=(plant?1.26:1.95)*(1-.2*z/end)*(.64+.36*energy/100)/Math.sqrt(1+rise*rise)
 const tired=energy<4
 let target=moving&&!tired&&(!hard||plant)?pace:0
 if(plant&&moving&&target){
  stroke+=dt*4.9
  target*=.92+.42*Math.sin(stroke)
  if(Math.sin(stroke)>0&&Math.sin(stroke-dt*4.9)<=0)step(true)
 }
 energy=clamp(energy+dt*(moving?-(1.21+Math.max(0,rise)*1.34+.58*plant+storm)*(1+.45*z/end):8.6-2*z/end),0,100)
 const lean=wind*.0018*Math.sin(.7*clock)
 vx+=((dx*target+lean*!!moving)-vx)*(1-Math.exp(-dt*8))
 vz+=(dz*target-vz)*(1-Math.exp(-dt*8))
 // Project gravity onto the local slope when crampon friction gives way.
 const friction=plant&&!tired?5.5:(tired?.5:1.95-.25*storm)
 const downhill=9.81*Math.max(0,grade-friction)/(1+grade*grade)
 if(downhill&&!(!moving&&clip)){vx-=gx*downhill*dt;vz-=gz*downhill*dt}
 x+=vx*dt;z=clamp(z+vz*dt,0,end+1)
 if(clip){
  belay=Math.max(belay,z)
  if(belay-z>1.8&&f>=0){z=belay-1.8;vz=0;if(notice<=0)tell('Rope caught · Hold Space to regain grip')}
  if(f<0)belay=z
  const offset=x-line(z)
  if(Math.abs(offset)>1.85){
   x=line(z)+Math.sign(offset)*1.85;vx=0
  }
 }else if(Math.abs(x-line(z))>5.2){
  slip+=dt;vz-=3*dt
  if(slip>.8||Math.abs(x-line(z))>7){reset(checkpoint);tell('Lost footing · Returned to the last marker');return}
 }else slip=0
 if(z>=checkpoint+40&&z<615){checkpoint=Math.floor(z/40)*40;tell('Anchor secured　·　'+Math.round(8400+ground(line(checkpoint),checkpoint))+' m')}
 const last=gait;gait+=Math.hypot(vx,vz)*dt*8
 if(Math.floor(last/Math.PI)!==Math.floor(gait/Math.PI))step(false)
 eyeY+=(ground(x,z)+1.61-eyeY)*(1-Math.exp(-dt*13))
 cam.position.set(x,eyeY+.045*Math.sin(gait*2)+.018*Math.sin(clock*3),z)
 cam.rotation.set(pitch,yaw,.009*Math.sin(gait)+.009*storm*Math.sin(clock*4))
 const pull=plant&&moving?Math.sin(stroke):0
 axe.position.set(.363+.011*Math.sin(gait),-.30+.021*Math.cos(gait)+pull*.088,.49+.06*pull)
 axe.rotation.set(.25+.48*pull,-.15,.22+.14*pull)
 $('hint').innerHTML=(tired?'Stop to catch your breath':hard&&!plant?'Hold SPACE + W　·　Plant ice axe':slip?'Return to the ridge!':!clip?'E　·　Clip to rope':clock<10?'WASD　Move　 /　 Hold SPACE on steep ice　 /　 E　Unclip':'').replace(/(.+)/,'<span>$1</span>')
 if(z>=619.6&&!won){won=true;yaw=Math.PI+.32;pitch=.23;cam.rotation.set(pitch,yaw,0);pause()}
}
function hud(){
 $('zone').textContent=z>613?'Summit':z>520?'Summit ridge':z>480?'Hillary Step':z>380?'South Summit':z>120?'Southeast ridge':'The Balcony'
 $('alt').textContent=Math.min(8849,Math.round(8400+ground(line(z),z))).toLocaleString('en-US')+' m'
 $('route').value=z;$('bar').value=energy;$('clip').textContent=clip?'● Clipped in':'○ Free climbing'
 $('weather').textContent=(storm>.51?'Blowing snow':storm>.18?'Flurries':'Clear')+'　−'+Math.round(21+z*.009+storm*7)+'°C'
 $('wind').textContent=Math.round(wind)+' km/h'
 $('notice').hidden=notice<=0
}
async function init(){
 axe=gear(scene,cam);shade=await world(scene)
 const flakes=new B.ParticleSystem('spindrift',3600,scene)
 const dot=new B.DynamicTexture('snow',32,scene),ctx=dot.getContext()
 ctx.fillStyle='white';ctx.beginPath();ctx.arc(16,16,12,0,7);ctx.fill();dot.update()
 flakes.particleTexture=dot;flakes.emitter=cam.position;flakes.minEmitBox=new V(-16,1,-10);flakes.maxEmitBox=new V(4,8,13)
 flakes.minLifeTime=.65;flakes.maxLifeTime=2;flakes.minSize=.014;flakes.maxSize=.052;flakes.updateSpeed=.016
 flakes.direction1=new V(4,-4,1);flakes.direction2=new V(11,-2,-2);flakes.start()
 cam.position.set(-6,ground(-6,0)+4,-8);cam.rotation.set(-.18,-.20,0)
 axe.setEnabled(false);weather();shade(cam.position,storm)
 await scene.whenReadyAsync()
 let painted=false;window.addEventListener("resize",()=>painted=false)
 engine.runRenderLoop(()=>{
  if(!active&&painted)return
  painted=!active
  const dt=Math.min(.15,engine.getDeltaTime()/1000)
  if(active){
   for(let t=0;t<dt&&active;t+=1/90)advance(Math.min(1/90,dt-t))
   hud()
  }
  axe.setEnabled(active);shade(cam.position,storm);sound(wind)
  flakes.emitRate=55+storm*1850;sun.intensity=1.12-storm*.88
  scene.render()
  if(!ready){ready=true;$('go').disabled=false;$('go').innerHTML='Begin ascent <span>→</span>'}
 })
}
init().catch(e=>{console.error(e);$('desc').textContent='The mountain could not load. Reload with WebGL enabled.'})
