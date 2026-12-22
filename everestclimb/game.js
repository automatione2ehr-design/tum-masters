import {resolution} from './detail.js?v=16'
import {use,climate} from './expedition.js?v=14'
import {expedition} from './team.js?v=12'
let team,day=1,angle=0,hour=7,cover=0,lamp=true,beam,quality=false
import {route,legs,clamp} from './route.js?v=5'
import {build} from './world.js?v=16'
import {gear} from './gear.js?v=16'
import {physics,havok} from './physics.js?v=14'
import {effects} from './effects.js?v=14'
import {start,toggle,sound} from './audio.js?v=14'
import {stride} from './stride.js?v=16'
const B=BABYLON,V=B.Vector3,$=id=>document.getElementById(id)
const canvas=$('view'),keys=new Set(),select=$('select'),saveKey='everest-expedition-2'
let frameCost=16,lightBudget=1,temporal,depth,engine,scene,cam,r,sim,kit,fx,gfx,sun,sky
let busy=true,active=false,paused=false,done=false,paint=true,drag=false,locked=false
let clock=0,yaw=0,pitch=0,eyeY=0,feet,notice=0,wind=0,storm=0,carry=0,elapsed=0
let third=false,heading=0,orbit=0,clean=false
const eye=V.Zero(),hiddenPose=new V(0,-5000,0)
let saved
try{saved=JSON.parse(localStorage.getItem(saveKey))}catch{}
if(!Number.isInteger(saved?.id)||!legs[saved.id])saved={id:0,z:0,time:0}
function save(){
 saved={id:r.id,z:sim.state.checkpoint,time:elapsed,vitals:sim.state.vitals,clock,cover}
 try{localStorage.setItem(saveKey,JSON.stringify(saved))}catch{}
}
legs.forEach(([name,alt],i)=>select.add(new Option((i+1)+' / 8  ·  '+name+'   ·   '+alt.toLocaleString('en-US')+' m',i)))
select.value=saved.id
function tell(message){notice=2.7;$('notice').innerHTML='<span>'+message+'</span>'}
let pixelScale=1,adapt
function resize(){
 engine.setHardwareScalingLevel(Math.max(1/Math.min(devicePixelRatio||1,quality?1.5:1),innerWidth/(quality?3840:2560),innerHeight/(quality?2160:1440))/pixelScale)
 engine.resize();paint=true
}
const webglOnly=new URLSearchParams(location.search).get('renderer')==='webgl'
const loader=window.expeditionLoader
let startupTimer,failed=false,loading=false
function recover(error){
 if(failed)return
 failed=true
 clearTimeout(startupTimer)
 engine?.stopRenderLoop()
 if(!webglOnly && (engine?.isWebGPU || (!engine && navigator.gpu))){
  // A WebGPU canvas cannot switch contexts. Restart once with the same save.
  console.warn('Switching to WebGL 2',error)
  const url=new URL(location.href)
  url.searchParams.set('renderer','webgl')
  location.replace(url.href)
  return
 }
 failure(error)
}
// Babylon loads shader translators lazily, after engine creation.
window.addEventListener('error',event=>{
 if(engine?.isWebGPU && event.target?.src?.startsWith('https://cdn.babylonjs.com/'))recover(event)
},true)
async function renderer(){
 if(!webglOnly&&navigator.gpu&&await B.WebGPUEngine.IsSupportedAsync.catch(()=>false)){
  const gpu=new B.WebGPUEngine(canvas,{antialias:false})
  try{
   await gpu.initAsync()
   return gpu
  }catch(error){console.warn('WebGPU initialization failed',error);gpu.dispose()}
 }
 return new B.Engine(canvas,false,{preserveDrawingBuffer:false,stencil:false})
}
function face(z){
 yaw=Math.atan((r.line(z+4)-r.line(z))/4)
 pitch=-Math.atan2(r.height(z+5)-r.height(z),5)*.8+.08
 heading=yaw;eye.copyFrom(sim.p);eyeY=eye.y=sim.p.y+.72;carry=0;feet.reset()
}
async function load(id,z=0){
 busy=true;active=false;keys.clear()
 loading=true
 if(scene)loader.begin(legs[id][0])
 loader.update(34,'Preparing '+legs[id][0])
 await new Promise(f=>requestAnimationFrame(f))
 scene?.dispose();scene=new B.Scene(engine);scene.skipPointerMovePicking=true;r=route(id)
 // Opaque objects hide expensive distant pixels. Draw the sky last.
 scene.setRenderingOrder(0,(a,b)=>(a.getMesh().metadata?.layer||0)-(b.getMesh().metadata?.layer||0))
 cam=new B.FreeCamera('eyes',new V(0,0,0),scene)
 cam.minZ=.048;cam.maxZ=40000;cam.fov=1.2
 sky=new B.HemisphericLight('sky light',V.Up(),scene);sky.intensity=.88;sky.groundColor=new B.Color3(.46,.54,.68)
 sun=new B.DirectionalLight('sun',new V(.75,-.52,-.34),scene)
 sun.diffuse=new B.Color3(1,.87,.73)
 const world=await build(scene,r,loader.update,()=>paint=true)
 loader.update(66,"Fitting ropes and equipment")
 await new Promise(f=>requestAnimationFrame(f))
 gfx=world.gfx
 kit=gear(scene,cam,r,world.casters,world.contact)
 world.finish()
 gfx.setup(world.casters)
 loader.update(74,"Starting climbing physics")
 sim=physics(scene,r,world,await havok)
 team=expedition(scene,r)
 beam=new B.SpotLight('head torch',V.Zero(),V.Forward(),1.06,4,scene)
 beam.parent=cam;beam.range=14
 quality=$('quality').checked
 installResolve()
 resize()
 fx=effects(scene,cam,r,world.pack)
 feet=stride(r,kit,fx,sim)
 sim.reset(clamp(z,0,r.end-2));face(sim.p.z);notice=0;done=false
 cam.position.set(-6.8,r.ground(-6.8,-3)+3.7,-4.9)
 cam.rotation.set(-.22,.4,0)
 if(id===0){cam.position.set(-2.5,2.45,-3.2);cam.rotation.set(-.12,.32,0)}
 for(const item of [kit.axe,kit.left,kit.second,kit.body,...kit.boots])item.setEnabled(false)
 team.update(0)
 weather();lighting()
 loader.update(82,"Preparing lighting and shaders")
 await scene.whenReadyAsync()
 // The engine submits the first frame inside its render loop.
 loader.update(96,'Drawing the mountain')
 busy=false;paint=true
}
// The spatial resolve stays active during motion. The centre is always from the current frame, including
// during mouse turns, camera bob, tool swings and checkpoint teleports.
B.Effect.ShadersStore.everestResolveFragmentShader=`
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform vec2 pixel;
uniform float strength;
uniform float screenLight;
uniform float budget;
uniform vec2 frustum;
uniform highp sampler2D depthMap;
vec3 cameraPoint(vec2 uv){
 float z=clamp(textureLod(depthMap,uv,0.).r,0.,48.);
 return vec3((uv-.5)*frustum,1.)*z;
}
// Single-frame visibility, diffuse bleed and short ice reflections.
// Depth is in view-space metres, independent of viewport resolution.
vec3 bounceLight(vec3 color,float ice){
 vec3 p=cameraPoint(vUV);
 vec3 rawN=cross(dFdy(p),dFdx(p));
 vec3 N=rawN*inversesqrt(max(1.e-20,dot(rawN,rawN)));
 if(p.z<=.08||p.z>32.||abs(N.z)<.001)return color;
 if(dot(N,p)>0.)N=-N;
 vec2 stepUV=vec2(.045,.023)/frustum/clamp(p.z,.88,14.);
 float occ=0.;vec3 bleed=vec3(0.);
 for(int i=0;i<8;i++){
  if(budget<.75&&i>=5)break;
  vec2 uv=vUV+stepUV*(1.+float(i)*.82);
  vec3 d=cameraPoint(uv)-p;
  float range=length(d);
  float w=max(0.,dot(N,d)/max(.001,range)-.1)*(1.-smoothstep(.06,.74,range));
  occ+=w;
  vec3 sampleC=textureLod(textureSampler,uv,0.).rgb;
  bleed+=w*sampleC*sampleC;
  stepUV=mat2(-.737,.676,-.676,-.737)*stepUV;
 }
 color=color*(1.-min(.34,.083*occ))+.031*bleed;
 if(ice>.09){
  vec3 ray=reflect(normalize(p),N);
  for(int i=1;i<=10;i++){
   if(budget<.75&&i>6)break;
   vec3 q=p+N*.055+ray*(float(i*i)*.042);
   if(q.z<.1)break;
   vec2 uv=.5+q.xy/(frustum*q.z);
   float edge=min(.5-abs(uv.x-.5),.5-abs(uv.y-.5));
   if(edge<=0.)break;
   float dz=q.z-cameraPoint(uv).z;
   if(dz>0.&&dz<.16+.033*float(i)){
    color=mix(color,textureLod(textureSampler,uv,0.).rgb,.36*ice*smoothstep(0.,.1,edge));
    break;
   }
  }
 }
 return color;
}
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
void main(){
 vec2 x=vec2(pixel.x,0.),y=vec2(0.,pixel.y);
 vec4 source=texture2D(textureSampler,vUV);vec3 c=source.rgb;
 vec3 a=texture2D(textureSampler,vUV-x).rgb;
 vec3 b=texture2D(textureSampler,vUV+x).rgb;
 vec3 d=texture2D(textureSampler,vUV-y).rgb;
 vec3 e=texture2D(textureSampler,vUV+y).rgb;
 vec3 lo=min(c,min(min(a,b),min(d,e))),hi=max(c,max(max(a,b),max(d,e)));
 float contrast=luma(hi-lo);
 // Limit sharpening to the local colour range to avoid ringing against the sky.
 vec3 detail=clamp(c+strength*(c-.25*(a+b+d+e)),lo,hi);
 vec2 gradient=vec2(luma(b-a),luma(e-d));
 vec2 tangent=vec2(-gradient.y,gradient.x)/max(.001,length(gradient));
 vec2 offset=pixel*tangent*.74;
 vec3 edge=.5*(texture2D(textureSampler,vUV+offset).rgb+texture2D(textureSampler,vUV-offset).rgb);
 // Blend across high-contrast stair steps without smearing flat textures.
 vec3 resolve=mix(edge,.25*(a+b+d+e),.22);
 vec3 color=mix(detail,resolve,smoothstep(.14,.42,contrast)*.56);
 if(screenLight>.5)color=bounceLight(color,1.-source.a);
 gl_FragColor=vec4(color,1.);
}`
// Accumulate subpixel samples while stationary. Reject history on camera
// movement and avoid carrying samples between loads or view changes.
function temporalMode(){
 if(!quality){
  if(temporal)temporal.isEnabled=false
  return
 }
 if(!engine.getCaps().texelFetch||!B.TAARenderingPipeline)return
 if(!temporal){
  temporal=new B.TAARenderingPipeline('Summit AA',scene,[cam])
  temporal.samples=8;temporal.disableOnCameraMove=true
 }
 temporal.isEnabled=true
}
function configureDepth(){
 const caps=engine.getCaps()
 if(quality&&(caps.textureFloatRender||caps.textureHalfFloatRender)){
  depth=scene.enableDepthRenderer(cam,false,false,B.Texture.NEAREST_SAMPLINGMODE,true).getDepthMap()
  // Screen-space lighting only reads depths inside 32 m. Exclude the
  // mountain panorama, sky and distant objects from this second draw.
  depth.getCustomRenderList=(_,list,count)=>{
   const near=[]
   for(let i=0;i<count;i++){
    const m=list[i]
    if(m===undefined||m.metadata?.layer>=2||m.name==='apron')continue
    const b=m.getBoundingInfo().boundingSphere
    if(V.DistanceSquared(cam.position,b.centerWorld)<(b.radiusWorld+38)**2)near.push(m)
   }
   return near
  }
  depth.clearColor=new B.Color4(48,0,0,1)
 }else if(depth){scene.disableDepthRenderer(cam);depth=null}
}
function installResolve(){
 frameCost=16;lightBudget=1;temporal=null;depth=null;configureDepth()
 // One full-resolution pass for both modes. Switching quality never destroys
 // or rebuilds a camera pipeline, and the scene owns its lifetime.
 // WebGPU validates every declared binding, including disabled shader paths.
 // Always bind a real texture on startup and after disabling cinematic mode.
 const neutralDepth=B.RawTexture.CreateRGBATexture(new Uint8Array([255,255,255,255]),1,1,scene,false,false,B.Texture.NEAREST_SAMPLINGMODE)
 const resolve=new B.PostProcess('Screen detail','everestResolve',['pixel','strength','frustum','screenLight','budget'],['depthMap'],1,cam,B.Texture.BILINEAR_SAMPLINGMODE,engine)
 resolve.onApply=effect=>{
  effect.setFloat('budget',lightBudget)
  effect.setFloat('screenLight',depth?1:0)
  effect.setTexture('depthMap',depth||neutralDepth)
  const y=2*Math.tan(cam.fov*.5)
  effect.setFloat2('frustum',y*resolve.width/resolve.height,y)
  effect.setFloat2('pixel',1/resolve.width,1/resolve.height)
  effect.setFloat('strength',quality ? .32 : .11)
 }
 temporalMode()
}
$('quality').onchange=()=>{
 if(!scene||busy)return
 quality=$('quality').checked
 configureDepth();resize();temporalMode()
}
function lighting(){
 const power=lamp?1-day:0
 beam.intensity=power*4;sky.intensity=.14+(.81+.14*storm)*day
 gfx.update(cam.position,clock,storm,day,angle,cover,power,cam.getForwardRay().direction,quality)
 for(const m of gfx.mats)m.setVector3('pelvis',active?sim.p:hiddenPose)
  .setVector3('bootL',kit.boots[0].position).setVector3('bootR',kit.boots[1].position)
 sun.direction.copyFrom(gfx.sun).scaleInPlace(-1)
 kit.flutter(clock,wind)
}
function weather(){
 ;({storm,wind,day,angle,hour}=climate(clock,r.id,sim.p.z))
 sun.intensity=day*(1.08-.83*storm)

}
function pause(){
 if(!active)return
 active=false;paused=true;keys.clear();drag=false;paint=true;document.exitPointerLock?.()
 $('hud').hidden=true;$('menu').hidden=false;$('reset').hidden=false
 select.hidden=false;select.value=done?(r.id+1)%8:r.id
 $('title').innerHTML=done?(r.id===7?'Summit<br>reached':'Stage<br>complete'):'Climb<br>paused'
 $('desc').textContent=done?(r.id===7?'8,849 m · You made it to the summit. Total climbing time '+Math.floor(elapsed/60)+' min '+Math.floor(elapsed%60)+' sec.':legs[r.id+1][7]):'V view · Alt + mouse orbit · J hide HUD · Mouse or arrows to look · Q / C left and right axes · Space assisted climb · F arrest · E clip · R reset · H drink · B oxygen · K repair · L headlamp · T resupply at camp.'
 $('strain').style.opacity=0
 if(!done)save()
 else if(r.id<7){
  saved={id:r.id+1,z:0,time:elapsed,vitals:sim.state.vitals,clock,cover}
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
  const next=done&&id===r.id+1
  const z=fromSave?saved.z:0
  if(id!==r.id)await load(id,z)
  else {sim.reset(z,true);face(z)}
  if(fromSave||next){
   if(saved.vitals)Object.assign(sim.state.vitals,saved.vitals)
   clock=saved.clock||0;cover=saved.cover||0
  }else if(restart||id===0){clock=0;cover=0}
  save()
 }
 done=paused=false;active=true;hudAt=-1
 $('menu').hidden=true;$('hud').hidden=clean
 canvas.focus()
 requestLook()
}
function failure(e){
 loader.fail('Could not start the 3D scene. Check hardware acceleration and try again.')
 console.error(e);$('hud').hidden=true;$('reset').hidden=true;active=false;busy=true;$('menu').hidden=false
 $('desc').textContent='The 3D scene could not start. Check hardware acceleration and reload.'
 $('go').textContent='Reload';$('go').disabled=false;$('go').onclick=()=>location.reload()
}
$('go').onclick=()=>play(false).catch(failure)
$('reset').onclick=()=>play(true).catch(failure)
$('sound').onclick=()=>{$('sound').textContent='♫　Music '+(toggle()?'on':'off')}
function requestLook(){
 // Free mouse movement still works when browser policy blocks pointer lock.
 try{canvas.requestPointerLock?.()?.catch(()=>{})}catch{}
}
document.onpointerlockchange=()=>{
 const wasLocked=locked
 locked=document.pointerLockElement===canvas
 if(wasLocked&&!locked)pause()
}
canvas.onmousedown=e=>{
 if(!active||e.button!==0)return
 drag=true
 if(!locked)requestLook()
}
window.onmouseup=()=>drag=false
document.onmousemove=e=>{
 if(!active||(!locked&&!drag&&e.target!==canvas))return
 if(third&&e.altKey)orbit+=e.movementX*.003
 else yaw+=e.movementX*.002
 pitch=clamp(pitch+e.movementY*.002,-1.46,1.54)
}
window.onblur=()=>pause()
window.onkeydown=e=>{
 if(active&&e.code.startsWith('Arrow'))e.preventDefault()
 if(e.repeat)return
 if(e.code==='KeyM')$('sound').click()
 if(!active)return
 keys.add(e.code)
 if(e.code==='KeyP'||e.code==='Escape')pause()
 const s=sim.state
 if(e.code==='KeyJ'){clean=!clean;$('hud').hidden=clean}
 if(e.code==='KeyV'){orbit=0;third=!third;tell(third?'View · Third person':'View · First person')}
 if(e.code==='KeyL'){lamp=!lamp;tell(lamp?'Headlamp auto':'Headlamp off')}
 const message=use(s.vitals,e.code)
 if(message)tell(message)
 if(e.code==='KeyT'&&team.camp(sim.p)){
  Object.assign(s.vitals,{gear:100,oxygen:100,water:100,warmth:100,drinks:3,spare:1,repairs:2,sickness:0,damage:0})
  s.energy=100;tell('Camp · Warmed up and resupplied')
 }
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
 cover=clamp(cover+dt*(storm*.009-.0016*day))
 const event=sim.tick(dt,keys,yaw,wind,clock)
 if(event==='anchor'){save();tell('Anchor secured　·　'+Math.round(r.altitude(p.z))+' m')}
 if(event==='fall'){face(p.z);tell('Lost footing · Returned to anchor')}
 if(event==='finish'){
  done=true;yaw=Math.PI+.4;pitch=.24
  cam.rotation.set(pitch,yaw,0);pause();return
 }
 team.update(clock)
 const turn=yaw-heading
 heading+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt*14))
 const {swing,lift,pull}=feet.update(dt,heading)
 const breath=.004+.009*(1-s.energy/100)+r.id*.00055
 const shift=.017*swing+.009*s.balance+.006*pull
 eyeY+=(p.y+.715-eyeY)*(1-Math.exp(-dt*13))
 eye.set(p.x+Math.cos(yaw)*shift,eyeY+.023*lift+breath*Math.sin(s.breath),p.z-Math.sin(yaw)*shift)
 cam.rotation.set(pitch,yaw,.007*swing+.006*storm*Math.sin(clock*4)+s.balance*.095+s.vitals.sickness*.0006*Math.sin(clock))
}
function hud(){
 const {state:s,p}=sim
 $('zone').textContent=(r.id+1)+' / 8　'+r.name
 $('alt').textContent=Math.round(r.altitude(p.z)).toLocaleString('en-US')+' m'
 $('route').max=r.end-1;$('route').value=p.z;$('bar').value=s.energy
 $('clip').textContent=s.taut?'● Tether '+s.tension.toFixed(1)+' kN':s.clip?'● Clipped in':'○ Free climbing'
 $('weather').textContent=(storm>.6?'Blizzard':storm>.21?'Flurries':'Clear')+'　−'+Math.round(6+(r.altitude(p.z)-5364)*.006+storm*8)+'°C'
 $('wind').textContent=Math.round(wind)+' km/h'
 $('notice').hidden=notice<=0
 const v=s.vitals
 $('balance').hidden=!s.ladder
 $('balance').value=clamp(.5+(p.x-r.line(p.z))/.82)
 $('stats').textContent='O₂ '+Math.round(v.oxygen)+'%  ·  Water '+Math.round(v.water)+'%  ·  Heat '+Math.round(v.warmth)+'%  ·  Gear '+Math.round(v.gear)+'%'
 $('time').textContent=String(Math.floor(hour)).padStart(2,'0')+' : '+String(Math.floor(hour%1*60)).padStart(2,'0')+(day<.5&&lamp?' · Lamp':'')
 $('frost').style.opacity=clamp(cover*.54+(100-v.warmth)*.008+v.damage*.005)
 $('strain').style.opacity=clamp((v.sickness-25)*.009)
 const hint=s.taut?'Tether loaded · Hold Space to recover or R to reset':s.sliding?'F · Arrest slide':s.arrest?'Bracing':v.warmth<12?'Frostbite · Reach camp':v.sickness>25?'Altitude sickness · Stop and rest':v.water<25&&v.drinks?'H · Drink':v.oxygen<20&&v.spare?'B · Change oxygen':v.gear<60&&v.repairs?'K · Repair':team.camp(p)?'T · Rest and resupply':s.exhausted?'Stop to catch your breath':s.hard&&!s.plant?'Hold SPACE + W · Plant ice axe':!s.clip?'E · Clip to rope':s.ladder?'Ladder · Steer A / D · Shift for balance':s.careful?'Careful footing':p.z<6?'V　View　 /　 WASD　Move　 /　 Shift　Careful steps　 /　 Space　Ice axe':''
 if($('hint').textContent!==hint)$('hint').innerHTML=hint?'<span>'+hint+'</span>':''
}
let hudAt=-1
async function init(){
 startupTimer=setTimeout(()=>recover(new Error('Graphics initialization timed out')),60000)
 loader.update(28,'Starting graphics')
 engine=await renderer()
 if(failed)return
 $('engine').textContent=engine.isWebGPU?'WebGPU':'WebGL 2'
 adapt=resolution(engine,s=>{pixelScale=s;resize()})
 resize();window.onresize=resize
 await load(saved.id,saved.z)
 if(failed)return
 // Only offer the ascent after the menu scene has actually drawn.
 engine.runRenderLoop(()=>{
  try{renderFrame()}catch(error){recover(error)}
 })
}
// Keep the chase camera above the terrain, including when looking uphill.
// The view never drives the harness or changes movement input.
function view(){
 cam.fov=third?1.02:1.2
 if(!third){
  cam.position.copyFrom(eye)
  cam.rotation.x=pitch;cam.rotation.y=yaw
  return
 }
 const p=sim.p,a=clamp(.23+pitch*.65,-.48,1.16)
 const orbitAngle=yaw+orbit
 const dx=Math.sin(orbitAngle),dz=Math.cos(orbitAngle),range=2.92*Math.cos(a)
 const x=p.x+.41*dz,z=p.z-.41*dx,y=p.y-.06+.55*(eyeY-p.y-.715)
 let lift=2.92*Math.sin(a)
 for(let i=1;i<=10;i++){
  const t=i/10,u=x-dx*range*t,v=z-dz*range*t
  const floor=r.gap(v)?r.height(v)+.14:r.ground(u,v)
  lift=Math.max(lift,(floor+.32-y)/t)
 }
 cam.position.set(x-dx*range,y+lift,z-dz*range)
 cam.rotation.set(Math.atan2(lift,range),orbitAngle,0)
}
let firstFrame=true
function renderFrame(){
 if(busy||(!active&&!paint)||failed||loader.stopped)return
 paint=false
 if(active){
  // Hysteresis prevents oscillation between budgets on 60 Hz displays.
  // Reduce secondary rays first, keeping the native pixel grid and physics.
  const ms=engine.getDeltaTime()
  adapt(ms,quality)
  if(ms>0&&ms<250)frameCost+=(ms-frameCost)*.035
  lightBudget=frameCost>21?.6:frameCost<17.5?1:lightBudget
  carry+=Math.min(.12,ms/1000)
  while(active&&carry>=1/60){carry-=1/60;advance(1/60)}
  // Apply mouse input even on display frames between two physics ticks.
  view()
  if(temporal?.isEnabled)temporal.factor=sim.state.motion>.04||sim.state.hand||sim.state.stumble>.08?1:.48
  cam.getViewMatrix(true)
  kit.second.setEnabled(sim.state.hand===-1)
  kit.pose(sim.p,sim.state,third?heading:yaw,cover,Math.min(.05,engine.getDeltaTime()*.001),wind,clock,feet.motion,third,pitch)
  if(clock>=hudAt||clock<hudAt-.09){hud();hudAt=clock+.08}
 }
 for(const item of [kit.axe,kit.left,kit.second,kit.body,...kit.boots])item.setEnabled(active&&(item===kit.second?sim.state.hand===-1:item!==kit.left||sim.state.hand!==-1))
 fx.update(storm,wind,clock,day,active,sim.state,sim.p,heading,third)
 lighting();sound(wind,yaw,sim.state,active,r.id,clock,cover);scene.render()
 if(loading){loading=false;loader.done()}
 if(firstFrame){
  firstFrame=false
  clearTimeout(startupTimer)
  select.hidden=false
  if(saved.id||saved.z)$('desc').textContent='Resume at '+r.name+' or choose a different stage.'
  $('go').disabled=false;button()
 }
}
init().catch(recover)
