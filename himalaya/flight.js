import {range,peaks} from './range.js?v=2'
import {aircraft,rad,jet} from './aircraft.js?v=2'
const B=BABYLON,V=B.Vector3,$=id=>document.getElementById(id)
const button=$('start'),menu=$('menu'),canvas=$('view'),route=$('route')
if(matchMedia('(pointer:coarse)').matches&&innerWidth<1200){
 $('help').textContent='Use a PC with a keyboard to fly.';route.hidden=button.hidden=true
}else start().catch(err=>{console.error(err);button.textContent='Reload to retry';$('help').textContent='Terrain could not load. Use a current desktop browser with WebGL 2.'})
function sound(){
 const ctx=new AudioContext(),out=ctx.createGain(),filter=ctx.createBiquadFilter(),src=ctx.createBufferSource()
 const buf=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate),data=buf.getChannelData(0)
 for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
 src.buffer=buf;src.loop=true;filter.frequency.value=500;out.gain.value=0;src.connect(filter).connect(out).connect(ctx.destination);src.start()
 const tones=[53,112,472,865].map((f,i)=>{
  const o=ctx.createOscillator(),g=ctx.createGain();g.gain.value=[.12,.045,.019,.009][i]
  o.connect(g).connect(out);o.start();return [o,f]
 })
 return (s,enabled)=>{
  out.gain.setTargetAtTime(enabled?.21:0,ctx.currentTime,.1)
  filter.frequency.value=250+s.speed*3
  for(const [o,f] of tones)o.frequency.value=f*(.59+s.throttle*.7)+Math.sin(s.clock)*.8
 }
}
async function start(){
 const engine=new B.Engine(canvas,true),scene=new B.Scene(engine),cam=new B.FreeCamera('flight',V.Zero(),scene)
 if(engine.webGLVersion<2)throw Error('WebGL 2 required')
 cam.minZ=1;cam.maxZ=160000;cam.fov=.86
 function resize(){
  engine.setHardwareScalingLevel(Math.max(1/Math.min(devicePixelRatio,1.5),innerWidth/2880,innerHeight/1620));engine.resize()
 }
 resize();addEventListener('resize',resize)
 const terrain=await range(scene,cam),plane=jet(scene),sim=aircraft(),pos=sim.pos,keys=new Set()
 let running=false,resume=false,view=0,labels=true,hud=true,muted=false,audio,drag=false,pan=0,tilt=0
 const marks=peaks.map(([name,h,x,z])=>{
  const el=document.createElement('div')
  el.innerHTML=name+' <span>'+h+' M</span>';$('labels').append(el)
  return {el,p:new V(x,h,z)}
 })
 function reset(){
  const launch=[[],[8630,-22700,51,8430],[-29800,-2450,32,8260]][route.selectedIndex]
  sim.reset(...launch);pan=tilt=0;resume=false;keys.clear()
 }
 function visibility(){
  $('labels').hidden=!running||!labels||!hud;$('hud').hidden=!running||!hud
 }
 function stop(reason){
  if(!running)return
  running=false;resume=!reason;drag=false;keys.clear();audio?.(sim.state,false)
  menu.hidden=false;visibility()
  $('tag').textContent=reason||'Flight paused'
  button.textContent=resume?'Resume flight':'Fly again'
 }
 route.onchange=()=>{reset();button.textContent='Start flight';$('tag').textContent='Flight simulator / Everest region'}
 button.onclick=()=>{
  if(!resume)reset()
  running=true;menu.hidden=true;canvas.focus();visibility()
  if(window.AudioContext)audio??=sound()
 }
 addEventListener('blur',()=>stop())
 addEventListener('keydown',e=>{
  if(!running||e.repeat)return
  keys.add(e.code)
  if(e.code==='Escape')stop()
  if(e.code==='KeyC'){view=(view+1)%3;pan=tilt=0}
  if(e.code==='KeyR')reset()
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
  if((Math.abs(pos.x)>26500&&pos.x*Math.sin(s.yaw)>0)||(Math.abs(pos.z)>26500&&pos.z*Math.cos(s.yaw)>0))warning='Map edge · turn back'
  $('warning').textContent=warning
  if(!labels)return
  const taken=[],vp=new B.Viewport(0,0,innerWidth,innerHeight)
  const transform=cam.getViewMatrix().multiply(cam.getProjectionMatrix())
  for(const {el,p} of marks){
   const q=V.Project(p,B.Matrix.IdentityReadOnly,transform,vp)
   el.hidden=true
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
  const turbulence=Math.sin(s.clock*3.4)*.002+Math.sin(s.clock*1.25)*.003
  plane.position.copyFrom(pos);plane.rotation.set(-s.pitch-.028+turbulence,s.yaw,-s.bank+turbulence)
  plane.setEnabled(view!==1);plane.animate(s)
  const angle=s.yaw+pan+(view===2?.57:0),down=(view===0?.212:view===1?.06:.265)+tilt-s.pitch
  cam.rotation.set(down+turbulence*.32,angle,-s.bank*(view===1?1:.25))
  const dist=view===0?25:view===1?0:40
  cam.position.set(pos.x-dist*Math.sin(angle)*Math.cos(down),pos.y+dist*Math.sin(down)+(view===1?.9:1.85),pos.z-dist*Math.cos(angle)*Math.cos(down))
  cam.position.y=Math.max(cam.position.y,terrain.ground(cam.position.x,cam.position.z)+2)
  terrain.update(pos)
  if(running&&hud)instruments(s)
  scene.render()
 }
 render(0)
 scene.executeWhenReady(()=>{button.disabled=false;button.textContent='Start flight'})
 engine.runRenderLoop(()=>{
  const dt=Math.min(.16,engine.getDeltaTime()/1000)
  if(running){
   for(let t=dt;t>0;t-=.016){
    const end=sim.step(Math.min(.016,t),keys,terrain.ground)
    if(end){stop(end);break}
   }
   audio?.(sim.state,running&&!muted)
  }
  render(dt)
 })
}
