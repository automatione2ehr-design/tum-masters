import {stream,places} from './stream.js'
import {cockpit} from './cockpit.js'
import {valley} from './valley.js'
import {sound} from './audio.js'
import {atmosphere,renderer} from './atmosphere.js'
import {range,peaks} from './range.js?v=3'
import {jet} from './jet.js?v=4'
import {aircraft,rad} from './aircraft.js?v=5'
const B=BABYLON,V=B.Vector3,$=id=>document.getElementById(id)
const button=$('start'),menu=$('menu'),canvas=$('view'),route=$('route')
const streaming=!!$('places'),region=new URLSearchParams(location.search).get('place')
const place=streaming&&Object.hasOwn(places,region)?places[region]:null
if(place){
 const link=document.querySelector('#places a[href="?place='+region+'"]')
 link.classList.add('active');link.setAttribute('aria-current','page')
 button.hidden=false;$('tag').textContent='Connecting to '+place[0]+' · Elevation and satellite imagery'
}
const selected=()=>Number(route.querySelector(':checked').value)
const describe=()=>{
 const name=route.querySelector(':checked').parentElement.textContent.trim()
 $('tag').textContent=name+' · '+(selected()===3?'Assisted rotation':selected()===4?'Assisted approach':'Free flight')
}
if(route)route.onchange=describe
if(!streaming&&location.search.includes('gpu=1')){
 $('gpu').href='./';$('gpu').textContent='Use WebGL 2'
}else if(!streaming&&!navigator.gpu)$('gpu').hidden=true
if(matchMedia('(pointer:coarse)').matches&&innerWidth<1200){
 $('tag').textContent='Use a PC with a keyboard to fly.';button.hidden=true;if(route)route.disabled=true
}else if(!streaming||place)start().catch(err=>{
 console.error(err);button.disabled=false;button.textContent='Retry';button.onclick=()=>location.reload()
 $('tag').textContent=streaming?'Connection failed. Check your network and WebGL 2, or return to Flight Simulator.':'Terrain could not load. Use a current desktop browser with WebGL 2.'
})
async function start(){
 const engine=await renderer(canvas),scene=new B.Scene(engine),cam=new B.FreeCamera('flight',V.Zero(),scene)
 if(!streaming&&location.search.includes('gpu=1')&&!engine.isWebGPU)$('gpu').textContent='Using WebGL 2'
 if(!engine.isWebGPU&&engine.webGLVersion<2)throw Error('WebGL 2 required')
 cam.minZ=.28;cam.maxZ=160000;cam.fov=.86
 let redraw=6
 function resize(){
  redraw=4
  engine.setHardwareScalingLevel(Math.max(1/Math.min(devicePixelRatio,1.5),innerWidth/2880,innerHeight/1620));engine.resize()
 }
 resize();addEventListener('resize',resize)
 const terrain=streaming?await stream(scene,cam,place):await range(scene,cam),plane=await jet(scene),sim=aircraft(streaming),pos=sim.pos,keys=new Set()
 const traffic=streaming?()=>{}:valley(scene,terrain.ground),deck=cockpit(scene,cam),weather=atmosphere(scene,cam,streaming?[]:peaks)
 let running=false,resume=false,view=0,labels=true,hud=true,muted=false,audio,drag=false,pan=0,tilt=0
 const spots=[['Lukla',-16486,-37354],['Namche',-18171,-24255],['Tengboche',-13239,-20942],['Base Camp',-4551,-2567],['Gokyo',-20193,-6083],['Imja',2422,-13762]]
 const marks=streaming?[]:peaks.concat(spots.map(([name,x,z])=>[name,Math.round(terrain.ground(x,z))+12,x,z])).map(([name,h,x,z])=>{
  const el=document.createElement('div')
  el.innerHTML=name+' <span>'+h+' M</span>';$('labels').append(el)
  return {el,p:new V(x,h,z)}
 })
 function reset(){
  const launch=streaming?[0,0,place[3],place[4]]:[[],[8630,-22700,51,8430],[-29800,-2450,32,8260],[0,0,0,0,'departure'],[0,0,0,0,'arrival'],[-15250,-27640,323,5080],[-5920,-5030,29,6070],[-22152,-9620,28,5920],[4540,-15170,305,6680]][selected()]
  sim.reset(...launch);pan=tilt=0;resume=false;keys.clear()
 }
 function visibility(){
  $('readings').hidden=view===1
  $('labels').hidden=!running||!labels||!hud;$('hud').hidden=!running||!hud
 }
 function stop(reason){
  if(!running)return
  redraw=3;running=false;resume=!reason;drag=false;keys.clear();audio?.(sim.state,false)
  menu.hidden=false;visibility()
  $('tag').textContent=reason||'Flight paused'
  button.textContent=resume?'Resume flight':'Fly again'
 }
 if(route)route.onchange=()=>{
  reset();redraw=5;button.textContent='Start flight'
  describe()
 }
 button.onclick=()=>{
  menu.querySelector('details').open=false
  if(!resume&&streaming&&button.textContent==='Fly again'){location.reload();return}
  if(!resume)reset()
  running=true;menu.hidden=true;canvas.focus();visibility()
  if(window.AudioContext)audio??=sound()
 }
 addEventListener('blur',()=>stop())
 addEventListener('keydown',e=>{
  if(!running||e.repeat)return
  if(e.code==='Space')e.preventDefault()
  keys.add(e.code)
  if(e.code==='Escape')stop()
  if(e.code==='KeyC'){view=(view+1)%3;pan=tilt=0}
  if(e.code==='KeyR'){if(streaming)location.reload();else reset()}
  if(e.code==='KeyH')hud=!hud
  if(e.code==='KeyP')labels=!labels
  if(e.code==='KeyM')muted=!muted
  visibility()
 })
 addEventListener('keyup',e=>keys.delete(e.code))
 canvas.onpointerdown=e=>{drag=true;canvas.setPointerCapture(e.pointerId)}
 canvas.onpointerup=canvas.onpointercancel=()=>drag=false
 canvas.onpointermove=e=>{
  if(!drag)return
  pan+=e.movementX*.004;tilt=B.Scalar.Clamp(tilt+e.movementY*.004,-1,1.14)
 }
 function instruments(s){
  const agl=Math.round(pos.y-terrain.ground(pos.x,pos.z))
  $('speed').innerHTML='Airspeed<strong>'+Math.round(s.speed*3.6)+' km/h</strong>Power '+Math.round(s.throttle*100)+'%'
  $('alt').innerHTML='Altitude<strong>'+Math.round(pos.y)+' m</strong>'+agl+' m above ground'
  $('tape').textContent=String(Math.round((s.yaw/rad%360+360)%360)%360).padStart(3,'0')+'°  •  '+(s.climb>=0?'+':'')+Math.round(s.climb)+' m/s'
  let warning=''
  for(let i=1;i<=18;i++)if(pos.y+s.climb*i<terrain.ground(pos.x+i*(s.speed*Math.sin(s.yaw)+7),pos.z+s.speed*i*Math.cos(s.yaw))+85)warning='Terrain · pull up'
  if(s.stall)warning='Low speed · lower nose'
  if(s.assist)warning=s.assist==='arrival'?'Auto approach · 06':s.assist==='rollout'?'Braking':s.assist==='outbound'?'Climbing · steer to take control':'Takeoff assist · 24'
  else if(!streaming&&((Math.abs(pos.x)>34500&&pos.x*Math.sin(s.yaw)>0)||(Math.abs(pos.z)>35700&&pos.z*Math.cos(s.yaw)>0)))warning=pos.z< -35000?'Turn north · map edge':'Map edge · turn back'
  $('warning').textContent=warning
  if(!labels)return
  const taken=[],vp=new B.Viewport(0,0,innerWidth,innerHeight)
  const transform=cam.getViewMatrix().multiply(cam.getProjectionMatrix())
  for(const {el,p} of marks){
   const q=V.Project(p,B.Matrix.IdentityReadOnly,transform,vp)
   el.hidden=true
   if(s.assist&&el.textContent.includes('Lukla'))continue
   if(q.z<0||q.z>=1||q.y<78||q.y>innerHeight||q.x<75||q.x>innerWidth-75)continue
   if(taken.some(a=>Math.abs(a.x-q.x)<146&&Math.abs(a.y-q.y)<42))continue
   let visible=true
   for(let t=.04;t<.99;t+=.035){
    const v=V.Lerp(pos,p,t)
    if(terrain.ground(v.x,v.z)>v.y+30){visible=false;break}
   }
   if(!visible)continue
   el.hidden=false;el.style.left=q.x+'px';el.style.top=q.y-24+'px';taken.push(q)
  }
 }
 function render(dt){
  const s=sim.state
  if(!drag){pan*=Math.exp(-dt*4);tilt*=Math.exp(-dt*4)}
  const turbulence=s.gust*.0016+Math.sin(s.clock*3.4)*.002+Math.sin(s.clock*1.25)*.003
  plane.position.copyFrom(pos);plane.rotation.set(-s.pitch-(s.onGround?0:.028)+turbulence,s.yaw,-s.bank+turbulence)
  plane.setEnabled(view!==1);plane.animate(s,dt)
  const angle=s.yaw+pan+(view===2?.57:0)
  const approach=s.assist==='arrival'||s.onGround
  const down=(view===0?(approach?.109:.212):view===1?.06:.265)+tilt-s.pitch
  cam.rotation.set(down+turbulence*.32,angle,-s.bank*(view===1?1:.25))
  const dist=view===0?(approach?26:30):view===1?0:36
  cam.position.set(pos.x-dist*Math.sin(angle)*Math.cos(down),pos.y+dist*Math.sin(down)+(view===1?.9:1.85),pos.z-dist*Math.cos(angle)*Math.cos(down))
  cam.position.y=Math.max(cam.position.y,terrain.ground(cam.position.x,cam.position.z)+2)
  deck(s,pos,view===1,pan,tilt)
  traffic(s.clock,pos,s.yaw)
  const agl=pos.y-terrain.ground(pos.x,pos.z)
  cam.getViewMatrix(true);weather(s,agl,dt)
  terrain.update(pos,s)
  audio?.(s,running&&!muted,view===1,!s.assist&&(s.stall||agl<135&&s.climb<0))
  if(running&&hud)instruments(s)
  scene.render()
 }
 if(streaming||selected())reset()
 render(0)
 scene.executeWhenReady(()=>{redraw=5;button.disabled=false;button.textContent='Start flight';if(streaming){$('gps').hidden=false;$('tag').textContent=place[0]+' · Ready to fly'}})
 engine.runRenderLoop(()=>{
  if(!running&&redraw<=0)return
  if(!running)redraw--
  const dt=Math.min(.16,engine.getDeltaTime()/1000)
  if(running&&streaming&&!terrain.safe(pos)){
   terrain.update(pos,sim.state)
   $('gps').textContent='Holding for terrain · '+$('gps').textContent
   audio?.(sim.state,false)
   return
  }
  if(running){
   for(let t=dt;t>0;t-=.016){
    const end=sim.step(Math.min(.016,t),keys,terrain.ground)
    if(end){stop(end);break}
   }

  }
  render(dt)
 })
}
