import {resolution} from './detail.js?v=25'
import {constrained} from './profile.js?v=25'
import {use,climate,levels,supplies,evacuate,lastCamp} from './expedition.js?v=25'
import {hazards} from './hazards.js?v=25'
import {events} from './events.js?v=25'
import {settings,keep,medal,medals,best,record,clock as mmss,gamepad} from './play.js?v=25'
import {expedition} from './team.js?v=25'
let team,day=1,angle=0,hour=7,cover=0,lamp=true,beam,quality=false
import {route,legs,clamp} from './route.js?v=25'
import {build} from './world.js?v=25'
import {gear} from './gear.js?v=25'
import {physics,havok} from './physics.js?v=25'
import {effects} from './effects.js?v=25'
import {start,toggle,sound,volume,rumble,step} from './audio.js?v=25'
import {stride} from './stride.js?v=25'
const B=BABYLON,V=B.Vector3,$=id=>document.getElementById(id)
const canvas=$('view'),keys=new Set(),select=$('select')
// The render page drives this module frame by frame with its own camera. It
// never touches the player's save.
const reel=window.everestReel,saveKey=reel?'everest-reel':'everest-expedition-2'
let frameCost=16,lightBudget=1,temporal,depth,engine,scene,cam,r,sim,kit,fx,gfx,sun,sky
let busy=true,active=false,paused=false,done=false,paint=true,drag=false,locked=false
let clock=0,yaw=0,pitch=0,eyeY=0,feet,notice=0,wind=0,storm=0,carry=0,elapsed=0
let danger,show,entry,lost=false,finale=0,rescues=2,stageTime=0,timed=true,clean0=true,padKeys=[],result='',level=settings.level
let third=true,heading=0,orbit=0,clean=false
const eye=V.Zero(),hiddenPose=new V(0,-5000,0)
let saved
try{saved=JSON.parse(localStorage.getItem(saveKey))}catch{}
if(reel)saved={id:reel.first,z:0,time:0}
if(!Number.isInteger(saved?.id)||!legs[saved.id])saved={id:0,z:0,time:0}
function save(){
 saved={id:r.id,z:sim.state.checkpoint,time:elapsed,vitals:sim.state.vitals,clock,cover,rescues,stageTime:timed?stageTime:undefined,entry,level,clean:clean0}
 try{localStorage.setItem(saveKey,JSON.stringify(saved))}catch{}
}
legs.forEach(([name,alt],i)=>select.add(new Option((i+1)+' / 8  ·  '+name+'   ·   '+alt.toLocaleString('en-US')+' m',i)))
select.value=saved.id
function tell(message,time=2.7){notice=time;$('notice').innerHTML='<span>'+message+'</span>'}
let pixelScale=1,adapt
function resize(){
 if(reel){engine.setSize(reel.width,reel.height);paint=true;return}
 engine.setHardwareScalingLevel(Math.max(1/Math.min(devicePixelRatio||1,quality?1.5:1),innerWidth/(quality?3840:2560),innerHeight/(quality?2160:1440))/pixelScale)
 engine.resize();paint=true
}
const webglOnly=!!reel||new URLSearchParams(location.search).get('renderer')==='webgl'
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
 loader.update(66,"Fitting flags and equipment")
 await new Promise(f=>requestAnimationFrame(f))
 gfx=world.gfx
 scene.metadata={...scene.metadata,shade:gfx.shade}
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
 show=events(scene,r)
 sim.reset(clamp(z,0,r.end-2));face(sim.p.z);difficulty();notice=0;done=false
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
uniform vec4 lens;
uniform vec4 glare;
// How a camera sees it: light spills a little from the brightest snow and the
// sun, the corners fall off, and the sensor leaves a fine grain.
float bright(vec3 c){return smoothstep(.80,1.,dot(c,vec3(.2126,.7152,.0722)));}
vec3 photograph(vec3 c){
 vec2 wide=vec2(pixel.x/pixel.y,1.);
 float n=fract(52.9829189*fract(dot(floor(vUV/pixel),vec2(.06711056,.00583715))));
 if(lens.y>.001){
  float spill=0.;
  for(int i=0;i<8;i++){
   float a=(float(i)+n)*2.399963,r=.004+.030*(float(i)+n)*.125;
   spill+=bright(textureLod(textureSampler,vUV+vec2(cos(a),sin(a))*r*wide,0.).rgb);
  }
  c+=(1.-c)*vec3(1.,.97,.93)*spill*.125*lens.y*(1.-bright(c));
 }
 if(glare.z>.001){
  // Five looks at the sun decide whether a ridge covers it.
  float seen=0.;
  for(int i=0;i<5;i++){
   float a=float(i)*2.399963,r=.0035*sqrt(float(i));
   seen+=bright(textureLod(textureSampler,clamp(glare.xy+vec2(cos(a),sin(a))*r*wide,0.,1.),0.).rgb);
  }
  float d=length((vUV-glare.xy)/wide);
  c+=(1.-c)*vec3(1.,.86,.66)*glare.z*seen*.2*(.30*exp(-d*5.)+.22*exp(-d*18.));
 }
 // Film contrast, with sunlight a touch warm and shade a touch blue.
 if(lens.x>.001){
  c=clamp(c,0.,1.);c=mix(c,c*c*(3.-2.*c),.34);
  c*=mix(vec3(.96,.995,1.055),vec3(1.012,1.002,.988),smoothstep(.12,.85,dot(c,vec3(.2126,.7152,.0722))));
 }
 c*=1.-lens.x*smoothstep(.35,1.05,length((vUV-.5)*vec2(1.25,1.15))*1.25);
 // Grain is strongest in the middle tones, as on a real sensor.
 vec2 cell=floor(vUV/pixel);
 float g=fract(sin(dot(cell,vec2(12.9898,78.233))+lens.w)*43758.5453)+fract(sin(dot(cell,vec2(39.346,11.135))+lens.w*1.7)*24634.6345)-1.;
 float l=dot(c,vec3(.2126,.7152,.0722));
 return c+g*lens.z*(.35+2.6*l*(1.-l));
}
vec3 cameraPoint(vec2 uv){
 float z=clamp(textureLod(depthMap,uv,0.).r,0.,48.);
 return vec3((uv-.5)*frustum,1.)*z;
}
// Single-frame visibility, diffuse bleed and short ice reflections.
// Depth is in view-space metres, independent of viewport resolution.
vec3 bounceLight(vec3 color,float ice){
 vec3 p=cameraPoint(vUV);
 // Difference across two texels on the nearer side of any depth edge.
 vec2 ex=vec2(2.*pixel.x,0.),ey=vec2(0.,2.*pixel.y);
 vec3 xl=p-cameraPoint(vUV-ex),xr=cameraPoint(vUV+ex)-p;
 vec3 yl=p-cameraPoint(vUV-ey),yr=cameraPoint(vUV+ey)-p;
 vec3 rawN=cross(abs(yl.z)<abs(yr.z)?yl:yr,abs(xl.z)<abs(xr.z)?xl:xr);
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
   vec3 surface=cameraPoint(uv);
   float dz=q.z-surface.z,reach=.16+.033*float(i);
   if(dz>0.&&dz<reach){
    // Bisect back to the contact so coarse steps do not leave gaps.
    vec3 lo=p+N*.055+ray*(float((i-1)*(i-1))*.042),hi=q;
    for(int k=0;k<4;k++){
     vec3 m=.5*(lo+hi);
     if(m.z>cameraPoint(.5+m.xy/(frustum*m.z)).z)hi=m;else lo=m;
    }
    uv=.5+hi.xy/(frustum*hi.z);surface=cameraPoint(uv);
    // The reflecting plane itself is not a hit. Rounding there showed up
    // as rings of dots across smooth ice.
    float clear=smoothstep(.10+.012*p.z,.24+.02*p.z,dot(N,surface-p));
    float contact=1.-smoothstep(.03,.14,abs(hi.z-surface.z));
    color=mix(color,textureLod(textureSampler,uv,0.).rgb,.36*ice*clear*contact*smoothstep(0.,.1,edge));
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
 gl_FragColor=vec4(clamp(photograph(color),0.,1.),1.);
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
 const weak=constrained(engine)
 // One full-resolution pass for both modes. Switching quality never destroys
 // or rebuilds a camera pipeline, and the scene owns its lifetime.
 // WebGPU validates every declared binding, including disabled shader paths.
 // Always bind a real texture on startup and after disabling cinematic mode.
 const neutralDepth=B.RawTexture.CreateRGBATexture(new Uint8Array([255,255,255,255]),1,1,scene,false,false,B.Texture.NEAREST_SAMPLINGMODE)
 const resolve=new B.PostProcess('Screen detail','everestResolve',['pixel','strength','frustum','screenLight','budget','lens','glare'],['depthMap'],1,cam,B.Texture.BILINEAR_SAMPLINGMODE,engine)
 resolve.onApply=effect=>{
  effect.setFloat('budget',lightBudget)
  effect.setFloat('screenLight',depth?1:0)
  // The reels have their own finish. Weak machines skip the light spill.
  const on=reel?0:1,spill=weak||lightBudget<.75?0:.55
  effect.setFloat4('lens',.26*on,spill*on,.024*on,clock*7%61)
  const s=gfx.sun,m=scene.getTransformMatrix().m,w=s.x*m[3]+s.y*m[7]+s.z*m[11]
  const u=.5+.5*(s.x*m[0]+s.y*m[4]+s.z*m[8])/w,v=.5+.5*(s.x*m[1]+s.y*m[5]+s.z*m[9])/w
  const inside=w>0?clamp(1.15-Math.max(Math.abs(u-.5),Math.abs(v-.5))*2,0,.15)/.15:0
  effect.setFloat4('glare',u,v,inside*day*(1-storm)*on,0)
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
function difficulty(){
 sim.state.drain=levels[level].drain
 danger=hazards(r,sim.state,levels[level].hazard)
}
function lighting(){
 const power=lamp?1-day:0
 beam.intensity=power*4;sky.intensity=.25+(.70+.14*storm)*day
 gfx.update(cam.position,clock,storm,day,angle,cover,power,cam.getForwardRay().direction,quality)
 for(const m of gfx.mats)m.setVector3('pelvis',active?sim.p:hiddenPose)
  .setVector3('bootL',kit.boots[0].position).setVector3('bootR',kit.boots[1].position)
 sun.direction.copyFrom(gfx.sun).scaleInPlace(-1)
 kit.flutter(clock,wind)
}
function weather(){
 ;({storm,wind,day,angle,hour}=climate(clock,r.id,sim.p.z))
 if(finale){storm=.03;wind=17}
 else if(danger){storm=Math.max(storm,.97*danger.out.white);wind+=28*danger.out.white+24*danger.out.gust}
 if(reel?.calm){storm=.03;wind=15}
 sun.intensity=day*(1.08-.83*storm)

}
function pause(){
 if(!active||reel)return
 active=false;paused=true;keys.clear();drag=false;paint=true;document.exitPointerLock?.()
 $('hud').hidden=true;$('menu').hidden=false;$('reset').hidden=false
 select.hidden=false;select.value=lost?lastCamp(r.id):done?(r.id+1)%8:r.id
 $('level').disabled=!(lost||done&&r.id===7)
 $('title').innerHTML=lost?'Climb<br>over':done?(r.id===7?'Summit<br>reached':'Stage<br>complete'):'Climb<br>paused'
 $('desc').textContent=lost?'No rescues left. Recover at '+legs[lastCamp(r.id)][0]+' and try again with full supplies.':done?result+(r.id===7?'8,849 m · Total climbing time '+mmss(elapsed)+'.':legs[r.id+1][7]):'V first or third person · Alt + mouse orbit · J hide HUD · Mouse or arrows to look · Alternate Q / C to climb · Space assisted climb, or breathe in time at rest · F brace · R reset · H drink · B oxygen · K repair · L headlamp · T resupply at camp. Falling, exposure and altitude injure you: '+rescues+' rescues left.'
 $('strain').style.opacity=0
 if(!done&&!lost)save()
 else{
  // A finished or failed expedition must not resume beside the finish line.
  saved=lost?{id:lastCamp(r.id),z:0,time:elapsed}:r.id<7?{id:r.id+1,z:0,time:elapsed,vitals:sim.state.vitals,clock,cover,rescues,level}:{id:0,z:0,time:0}
  try{localStorage.setItem(saveKey,JSON.stringify(saved))}catch{}
 }
 button()
}
function button(){
 const same=+select.value===r?.id
 const msg=lost&&+select.value===lastCamp(r.id)?'Return to camp':paused&&!done&&!lost&&same?'Resume':done&&r.id===7&&+select.value===0?'New expedition':done&&+select.value===r.id+1?'Next stage':!paused&&+select.value===saved.id&&(saved.z||saved.id)&&(saved.level??level)===level?'Continue':+select.value===0?'Begin ascent':'Start stage'
 $('go').innerHTML=msg+' <span>→</span>'
}
select.onchange=()=>{button();$('desc').textContent=legs[+select.value][7];records()}
function records(){
 const id=+select.value,t=best(id,level)
 $('record').textContent=(t?'Best '+mmss(t)+(medal(id,t)?' · '+medal(id,t):''):'No time set')+' · Gold '+mmss(medals[id][0])
}
$('level').value=level;$('look').value=settings.look;$('volume').value=settings.volume;volume(settings.volume)
$('level').onchange=()=>{settings.level=level=+$('level').value;keep();button();records()}
$('look').oninput=()=>{settings.look=+$('look').value;keep()}
$('volume').oninput=()=>{settings.volume=+$('volume').value;volume(settings.volume);keep()}
async function play(restart){
 if(busy)return
 start();const id=restart?r.id:+select.value
 const resume=!restart&&paused&&!done&&!lost&&id===r.id
 const fromSave=!restart&&!paused&&saved.id===id&&(saved.level===undefined||saved.level===level)
 const again=restart&&!lost&&entry
 if(!resume){
  if(!paused)elapsed=fromSave?saved.time:0
  if(done&&r.id===7&&id===0)elapsed=0
  const next=done&&!lost&&id===r.id+1
  const z=fromSave?saved.z:0
  if(id!==r.id)await load(id,z)
  else {sim.reset(z,true);face(z)}
  if(fromSave||next){
   if(saved.vitals)Object.assign(sim.state.vitals,saved.vitals)
   clock=saved.clock||0;cover=saved.cover||0;rescues=saved.rescues??levels[level].rescues
  }else if(again){
   // Restarting returns the supplies you arrived with, not a full pack.
   Object.assign(sim.state.vitals,entry.vitals);clock=entry.clock;cover=entry.cover;rescues=entry.rescues
  }else{
   Object.assign(sim.state.vitals,supplies());rescues=levels[level].rescues
   if(restart||id===0){clock=0;cover=0}
  }
  difficulty();sim.state.energy=100
  // Saves from before stage timing resume untimed and set no record.
  timed=!(fromSave&&saved.z&&!Number.isFinite(saved.stageTime))
  stageTime=fromSave&&saved.stageTime||0;clean0=fromSave&&saved.z?saved.clean===true:true
  entry=fromSave&&saved.entry||{vitals:{...sim.state.vitals},clock,cover,rescues}
  save()
 }
 lost=done=paused=false;finale=0;active=true;hudAt=-1;$('level').disabled=true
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
 if(third&&e.altKey)orbit+=e.movementX*.003*settings.look
 else yaw+=e.movementX*.002*settings.look
 pitch=clamp(pitch+e.movementY*.002*settings.look,-1.46,1.54)
}
window.onblur=()=>pause()
window.onkeydown=e=>{
 if(reel)return
 if(active&&e.code.startsWith('Arrow'))e.preventDefault()
 if(e.repeat)return
 if(e.code==='KeyM')$('sound').click()
 if(!active)return
 keys.add(e.code)
 press(e)
}
function press(e){
 if(finale){if(finale>1.2)endFinale();return}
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
 }else if(e.code==='KeyT'&&team.cache(sim.p)){
  if(s.vitals.cached)tell('Cache already used')
  else{s.vitals.cached=true;s.vitals.spare=1;s.vitals.drinks=Math.max(2,s.vitals.drinks);tell('Cache · Took a cylinder and a flask')}
 }
 if(e.code==='KeyR'){s.vitals.warmth=Math.max(0,s.vitals.warmth-5);sim.reset(s.checkpoint);face(s.checkpoint);tell('Back at the last flag · Lost heat')}
}
window.onkeyup=e=>keys.delete(e.code)
const down=k=>+keys.has(k)
const alerts={avalanche:'AVALANCHE · Stop and hold F',braced:'Held on · The slide has passed',rock:'FALLING DEBRIS · Stop',whiteout:'Whiteout · Hold F when a gust comes',gust:'GUST · Hold F',rung:'A rung slipped · Steer back to centre',hit:'Knocked down · Get back up',fall:'Swept away · Back at the last flag'}
function hazard(dt){
 for(const event of danger.update(dt,sim.p)){
  if(alerts[event])tell(alerts[event],event==='avalanche'?5:2.4)
  if(event==='avalanche')rumble(danger.out.slide.side)
  if(event==='land')step('axe',0,1.4)
  if(event==='rung')step('ladder',0,1.5)
  if(event==='hit'){clean0=false;step('skid',0,1.2)}
  if(event==='fall'){clean0=false;sim.fall();danger.reset();face(sim.p.z)}
 }
}
function collapse(){
 clean0=false
 if(rescues<=0){lost=true;pause();return}
 rescues--;evacuate(sim.state.vitals);sim.state.energy=60
 sim.reset(sim.state.checkpoint);danger.reset();face(sim.p.z);save()
 tell('You collapsed · Rescued · '+rescues+' left',5)
}
function finish(){
 done=true
 const t=stageTime,fresh=timed&&record(r.id,level,t),m=medal(r.id,t)
 result=!timed?'':'Stage time '+mmss(t)+(m?' · '+m+' medal':'')+(fresh?' · New best':'')+(clean0?' · Clean climb':'')+'. '
 if(r.id<7){yaw=Math.PI+.4;pitch=.24;cam.rotation.set(pitch,yaw,0);pause();return}
 // Clear the weather and circle the summit in low morning light.
 finale=.001;keys.clear();clock=13;danger.reset();$('hud').hidden=true;$('finale').hidden=false
}
function endFinale(){finale=0;$('finale').hidden=true;pause()}
function summit(dt){
 if(reel){clock+=dt*.4;weather();feet.update(dt,heading);return}
 finale+=dt;clock+=dt*.25;weather()
 heading+=dt*.05;feet.update(dt,heading)
 const a=heading+Math.PI*.8+finale*.24,d=4.6+finale*.22,x=sim.p.x+Math.sin(a)*d,z=sim.p.z+Math.cos(a)*d
 cam.position.set(x,Math.max(sim.p.y+.9+finale*.06,r.ground(x,z)+.6),z)
 cam.setTarget(sim.p.add(new V(0,.35,0)))
 if(finale>17)endFinale()
}
function advance(dt){
 const {p,state:s}=sim
 if(finale){summit(dt);return}
 clock+=dt;elapsed+=dt;stageTime+=dt;notice-=dt;if(!reel)hazard(dt);weather()
 yaw+=(down('ArrowRight')-down('ArrowLeft'))*dt*1.7
 pitch=clamp(pitch+(down('ArrowDown')-down('ArrowUp'))*dt*1.25,-1.46,1.54)
 cover=clamp(cover+dt*(storm*.009-.0016*day))
 const event=sim.tick(dt,padKeys.length?new Set([...keys,...padKeys]):keys,yaw,wind,clock)
 if(event==='flag'){save();tell('Flag reached　·　'+Math.round(r.altitude(p.z))+' m')}
 if(event==='collapse'){collapse();if(lost)return}
 if(event==='fall'){clean0=false;danger.reset();face(p.z);tell('You fell · Back at the last flag')}
 if(event==='finish'){finish();return}
 team.update(clock)
 // From outside, the climber turns to walk where they are going. Backing up,
 // ladders and ice work keep them facing the way the camera looks.
 const drift=Math.atan2(s.dx,s.dz)-yaw,side=Math.atan2(Math.sin(drift),Math.cos(drift))
 const strafe=third&&s.motion>.25&&!s.plant&&!s.ladder&&Math.abs(side)<2.1?clamp(side,-1.25,1.25)*Number(Math.abs(side)>.35):0
 const turn=yaw+strafe-heading
 heading+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt*(third?8:14)))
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
 $('weather').textContent=(storm>.6?'Blizzard':storm>.21?'Flurries':'Clear')+'　−'+Math.round(6+(r.altitude(p.z)-5364)*.006+storm*8)+'°C'
 $('wind').textContent=Math.round(wind)+' km/h'
 $('notice').hidden=notice<=0
 const v=s.vitals
 $('balance').hidden=!s.ladder
 $('balance').value=clamp(.5+(p.x-r.line(p.z))/.82)
 for(const [key,amount] of [['oxygen',v.oxygen],['water',v.water],['warmth',v.warmth],['gear',v.gear],['health',100-Math.max(v.damage,v.sickness)]]){
  const el=$('v-'+key),low=amount<(key==='health'?60:30)
  el.style.setProperty('--n',Math.round(amount));el.classList.toggle('low',low);el.classList.toggle('mid',!low&&amount<60)
  el.lastElementChild.textContent=Math.round(amount)
 }
 // One ring serves both rhythms: pick swings on steep ground, breaths at rest.
 const resting=s.motion<.08&&s.energy<99&&!s.ladder&&!s.arrest,climbing=s.swing<1.6
 $('rhythm').hidden=!(resting||climbing)
 if(resting||climbing){
  $('beat').style.transform='scale('+(climbing?.35+.65*s.flow:.55+.45*Math.sin(s.breath)).toFixed(2)+')'
  $('rhythm').className=climbing?(s.flow>.55?'good':''):s.calm>.25?'good':s.calm<-.25?'bad':Math.sin(s.breath)>.45?'ready':''
  $('rhythmText').textContent=climbing?'Flow '+Math.round(s.flow*100)+'%':'Breathe · Space on the inhale'
 }
 $('time').textContent=String(Math.floor(hour)).padStart(2,'0')+' : '+String(Math.floor(hour%1*60)).padStart(2,'0')+(day<.5&&lamp?' · Lamp':'')
 $('frost').style.opacity=clamp(cover*.54+(100-v.warmth)*.008+v.damage*.005)
 $('strain').style.opacity=clamp((v.sickness-25)*.009)
 const hint=danger.out.slide&&!s.arrest&&danger.out.slide.t<danger.out.slide.warn?'Hold F · Brace':!s.ladder&&Math.abs(p.x-r.line(p.z))>1.3&&(r.gap(p.z+3)||r.gap(p.z-3))?'Crevasse · Cross on the ladder':s.edge?'Too steep beyond here · Turn back toward the flags':s.sliding?'F · Arrest slide':s.arrest?'Bracing':v.warmth<12?'Frostbite · Keep moving to stay warm':v.sickness>25?'Altitude sickness · Stop and rest':v.water<25&&v.drinks?'H · Drink':v.oxygen<20&&v.spare?'B · Change oxygen':v.gear<60&&v.repairs?'K · Repair':p.z<6&&r.id===0?'WASD · Move　 /　 Mouse · Look　 /　 Shift · Careful steps　 /　 V · View':needs(v)&&team.camp(p)?'T · Rest and resupply':team.cache(p)&&!v.cached?'T · Take oxygen from the cache':s.exhausted?'Stop to catch your breath':s.hard&&!s.plant?'Hold W and alternate Q / C to climb · Space assists':s.ladder?'Ladder · Steer A / D · Shift for balance':s.careful?'Careful footing':p.z<6?'Q / C　Climb　 /　 F　Brace　 /　 Shift　Careful steps　 /　 V　View':''
 if($('hint').textContent!==hint)$('hint').innerHTML=hint?'<span>'+hint+'</span>':''
}
const needs=v=>Math.min(v.oxygen,v.water,v.warmth,v.gear)<92||v.drinks<3||v.spare<1||v.repairs<2||v.damage>3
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
 if(reel){clearTimeout(startupTimer);reel.ready(studio);return}
 engine.runRenderLoop(()=>{
  try{renderFrame()}catch(error){recover(error)}
 })
}
// Keep the chase camera above the terrain, including when looking uphill.
// The view never drives the climber or changes movement input.
let boom=1
function view(){
 if(reel){reel.camera?.(cam,sim.p,r);return}
 if(finale)return
 cam.fov=third?1.02:1.2
 const shake=danger.out.shake*.012
 if(!third){
  cam.position.copyFrom(eye)
  cam.rotation.x=pitch+shake*Math.sin(clock*47);cam.rotation.y=yaw
  return
 }
 const p=sim.p,a=clamp(.23+pitch*.65,-.48,1.16)
 const orbitAngle=yaw+orbit
 const dx=Math.sin(orbitAngle),dz=Math.cos(orbitAngle),range=2.92*Math.cos(a)
 const x=p.x+.41*dz,z=p.z-.41*dx,y=p.y-.06+.55*(eyeY-p.y-.715)
 let lift=2.92*Math.sin(a)
 for(let i=1;i<=10;i++){
  const t=i/10,u=x-dx*range*t,v=z-dz*range*t
  const floor=r.gap(v)&&Math.abs(u-r.line(v))<1?r.height(v)+.14:r.ground(u,v)
  lift=Math.max(lift,(floor+.32-y)/t)
 }
 // Move in front of rocks, ice and tents instead of through them.
 let clear=1
 for(const o of r.solids){
  const span=o.a+o.b+3.5
  if(Math.abs(o.x-x)>span||Math.abs(o.z-z)>span)continue
  for(let t=.2;t<clear;t+=.05){
   const ex=x-dx*range*t-o.x,ez=z-dz*range*t-o.z
   if(y+lift*t<o.top+.25&&Math.hypot((ex*o.c-ez*o.s)/(o.a+.25),(ex*o.s+ez*o.c)/(o.b+.25))<1){clear=Math.max(.22,t-.05);break}
  }
 }
 boom+=(clear-boom)*(clear<boom?.5:.08)
 cam.position.set(x-dx*range*boom,y+lift*boom,z-dz*range*boom)
 cam.rotation.set(Math.atan2(lift,range)+shake*Math.sin(clock*47),orbitAngle,0)
}
let firstFrame=true
function pollPad(){
 const pad=gamepad(),dt=Math.min(.05,engine.getDeltaTime()*.001)
 if(!active){
  padKeys=[]
  if(pad.start&&!$('go').disabled&&!busy&&!failed)$('go').click()
  return
 }
 padKeys=pad.keys
 yaw+=pad.x*dt*2.6*settings.look;pitch=clamp(pitch+pad.y*dt*1.9*settings.look,-1.46,1.54)
 for(const code of pad.taps){if(!active)break;press({code})}
}
function renderFrame(){
 if(!reel)pollPad()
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
  const outside=third||finale>0
  kit.pose(sim.p,sim.state,outside?heading:yaw,cover,Math.min(.05,engine.getDeltaTime()*.001),wind,clock,feet.motion,outside,finale?0:pitch,finale?heading:yaw+orbit,reel?0:clamp((finale-1.2)*1.4))
  if(!reel&&(clock>=hudAt||clock<hudAt-.09)){hud();hudAt=clock+.04}
 }
 for(const item of [kit.axe,kit.left,kit.second,kit.body,...kit.boots])item.setEnabled(active&&(item===kit.second?sim.state.hand===-1:item!==kit.left||sim.state.hand!==-1))
 fx.update(storm,wind,clock,day,active,sim.state,sim.p,heading,third||finale>0)
 show.update(danger.out,day,cam)
 lighting();sound(wind,yaw,sim.state,active,r.id,clock,cover);scene.render()
 if(loading){loading=false;loader.done()}
 if(firstFrame){
  firstFrame=false
  clearTimeout(startupTimer)
  select.hidden=false
  if(saved.id||saved.z)$('desc').textContent='Resume at '+r.name+' or choose a different stage.'
  $('go').disabled=false;button();records()
 }
}
const studio={
 keys,canvas,get sim(){return sim},get danger(){return danger.out},
 // Put the climber on a stage, ready for the first frame of a shot.
 async stage({id,z,time,summit}){
  if(r.id!==id)await load(id,z)
  engine.getDeltaTime=()=>1000/reel.fps
  keys.clear();third=true;active=true;done=false;carry=0;finale=summit?.001:0
  Object.assign(sim.state.vitals,supplies());clock=time;cover=0;danger.reset()
  sim.reset(z,true);face(z);weather()
  Object.assign(danger.out,{slide:null,white:0,gust:0,shake:0})
 },
 aim(value){yaw=value},
 frame(){engine.beginFrame();renderFrame();engine.endFrame()},
 ready(){const m=scene.getMeshByName('alpine climber');return !!m?.isReady(true)&&scene.textures.every(t=>t.isReady()||t.loadingError)}
}
init().catch(recover)
