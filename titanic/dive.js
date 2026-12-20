import {hunt} from './hunt.js'
import {build,width} from './wreck.js?v=2'
import {water} from './water.js'
const $=id=>document.getElementById(id),canvas=$('view'),button=$('start'),B=BABYLON,V=B.Vector3
if(matchMedia('(pointer:coarse)').matches&&innerWidth<1200){
 $('controls').textContent='Use a PC with a keyboard and mouse to dive.'
 button.hidden=$('explore').hidden=true
}else{
 try{init()}catch(e){console.error(e);button.textContent='Enable WebGL and reload'}
}
function init(){
 const engine=new B.Engine(canvas,true),scene=new B.Scene(engine)
 const cam=new B.FreeCamera('diver',new V(0,0,0),scene)
 cam.minZ=.065;cam.maxZ=420;cam.fov=.97
 const resize=()=>{engine.setHardwareScalingLevel(Math.max(innerWidth/2560,innerHeight/1440,1/Math.min(devicePixelRatio,1.5)));engine.resize()}
 resize();addEventListener('resize',resize)
 const mat=water(scene,cam),collide=build(scene,mat)
 const pos=cam.position,velocity=V.Zero(),keys=new Set()
 let yaw,pitch,time=0,phase=0,active=false,guide=true,hud=true,lamp=true,audio,drag=false
 const game=hunt(scene,cam,collide,()=>audio),input={fire:false,aim:false,click:false}
 let started=false
 function reset(){
  pos.set(18,10,-22);velocity.setAll(0);yaw=-.64;pitch=-.103
 }
 reset()
 function sound(){
  const a=new AudioContext(),buf=a.createBuffer(1,a.sampleRate*6,a.sampleRate),d=buf.getChannelData(0)
  for(let i=0;i<d.length;i++)d[i]=(Math.random()-.5)*2
  const src=a.createBufferSource(),filter=a.createBiquadFilter(),gain=a.createGain(),lfo=a.createOscillator(),depth=a.createGain()
  src.buffer=buf;src.loop=true;filter.frequency.value=360;gain.gain.value=.13
  lfo.frequency.value=.195;depth.gain.value=.096;lfo.connect(depth).connect(gain.gain)
  src.connect(filter).connect(gain).connect(a.destination);src.start();lfo.start()
  for(const f of [46,46.18,69.15]){
   let tone=a.createOscillator(),level=a.createGain();tone.frequency.value=f;level.gain.value=.022
   tone.connect(level).connect(a.destination);tone.start()
  }
  return a
 }
 function pause(){
  if(!active)return
  active=false;drag=input.fire=input.aim=input.click=false;keys.clear();audio?.suspend();$('menu').hidden=false;$('hud').hidden=true
  button.textContent='Resume dive   →';document.exitPointerLock?.()
 }
 function begin(combat){
  if(!started||game.ended||combat!==game.enabled){
   reset();game.reset(combat);cam.fov=.97;hud=guide=lamp=true;started=true
   $('note').textContent=combat?'Eliminate the infected. Aim for the head and let the rifle cool between bursts.':'Free dive · The wreck is quiet.'
  }
  $('explore').textContent=combat?'Free dive':'Start hunt'
  $('menu').querySelector('h2').textContent='Into the Deep'
  active=true;$('menu').hidden=true;$('hud').hidden=!hud;canvas.focus()
  canvas.requestPointerLock?.()?.catch(()=>{$('note').textContent='Drag the mouse to look around.'})
  if(window.AudioContext){audio??=sound();audio.resume()}
 }
 button.onclick=()=>begin(!started||game.ended||game.enabled)
 $('explore').onclick=()=>begin(started&&!game.ended?!game.enabled:false)
 document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement)pause()})
 addEventListener('blur',pause)
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onmousedown=e=>{
  if(!active)return
  drag=true
  if(e.button===0)input.fire=input.click=true
  if(e.button===2)input.aim=true
 }
 addEventListener('mouseup',e=>{
  drag=false
  if(e.button===0)input.fire=false
  if(e.button===2)input.aim=false
 })
 addEventListener('mousemove',e=>{
  if(active&&(drag||document.pointerLockElement)){
   yaw+=e.movementX*(input.aim?.0012:.002);pitch=B.Scalar.Clamp(pitch+e.movementY*(input.aim?.0012:.002),-1.545,1.545)
  }
 })
 addEventListener('keydown',e=>{
  if(!active||e.repeat)return
  keys.add(e.code)
  if(e.code==='Escape')pause()
  if(e.code==='KeyR')reset()
  if(e.code==='KeyF')lamp=!lamp
  if(e.code==='KeyG')guide=!guide
  if(e.code==='KeyH'){$('hud').hidden=hud;hud=!hud}
 })
 addEventListener('keyup',e=>keys.delete(e.code))
 function swim(dt,forward){
  const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
  const kick=keys.has('ShiftLeft')||keys.has('ShiftRight')
  const drive=forward.scale(axis('KeyW','KeyS')).add(new V(Math.cos(yaw),0,-Math.sin(yaw)).scale(axis('KeyD','KeyA')*.78))
  drive.y+=.78*(+keys.has('Space')-Number(keys.has('KeyQ')||keys.has('KeyC')))
  if(drive.length()>1)drive.normalize()
  phase+=dt*(kick?8:5)
  const thrust=(kick?5.6:2.65)*(1+.34*Math.sin(phase))
  velocity.addInPlace(drive.scale(thrust*dt))
  velocity.y+=dt*.048*Math.sin(time*1.23)
  velocity.x+=dt*.033*Math.cos(time*.37)
  velocity.scaleInPlace(1/(1+dt*(.82+.62*velocity.length())))
  pos.addInPlace(velocity.scale(dt))
  pos.y=B.Scalar.Clamp(pos.y,1,48);pos.x=B.Scalar.Clamp(pos.x,-65,65);pos.z=B.Scalar.Clamp(pos.z,-62,145)
  collide(pos,velocity)
 }
 function instruments(){
  const {x,y,z}=pos,inside=Math.abs(x)<width(z)&&z>0&&z<104&&y<(z<38?18:z<50?15:27)
  const location=inside?(y<12?(z<40?'Cargo hold':Math.abs(x)<3?'Cabin passage':'Cabins'):z<50?'Tween deck':z>63&&z<73?'Grand staircase':y<18?'Dining room':'Promenade'):z<0?'North Atlantic':z>99?'Fracture zone':y<18?'Outer hull':z<38?'Forecastle':'Boat deck'
  $('status').innerHTML=location+'<br>'+ (3800-y).toFixed(1)+' m &nbsp; '+velocity.length().toFixed(1)+' m/s'
  $('info').innerHTML='F · Light '+(lamp?'on':'off')+'<br>G · Guide &nbsp; Esc · Pause'
  const side=x<0?-1:1
  let [name,X,Y,Z]=inside?(y<12&&z<40?['Cabin passage',0,9,44]:z>=40&&y<12?['Stairwell',0,10,68]:y<15&&z<40?['Cargo hatch',1,14,31]:['Stairwell',0,23,68]):y>18&&z>42?['Stairwell',0,28,68]:y>17?['Cargo hatch',1,19,31]:['Hull opening',side*width(31),9.6,31]
  if(inside&&z>=64&&z<=72&&Math.abs(x)<2&&y<16)[name,X,Y,Z]=['Dining room',0,16.5,68]
  if(!inside&&z<27&&y<17)[name,X,Y,Z]=['Hull opening',side*13,9.6,31]
  if(game.enabled&&inside){
   const next=game.target()
   if(next)[name,X,Y,Z]=next
  }
  const delta=new V(X-x,Y-y,Z-z),angle=Math.atan2(delta.x,delta.z)-yaw
  const arrow=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(angle*4/Math.PI)%8+8)%8]
  $('guide').textContent=guide?arrow+'  '+name+'  ·  '+Math.round(delta.length())+' m'+(Math.abs(delta.y)>2?(delta.y>0?'  / ascend':'  / descend'):''):''
 }
 scene.executeWhenReady(()=>{button.disabled=false;$('explore').disabled=false;button.textContent='Start hunt   →'})
 engine.runRenderLoop(()=>{
  const dt=Math.min(.1,engine.getDeltaTime()*.001)
  time+=dt
  const forward=new V(Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
  cam.rotation.set(pitch+.003*Math.sin(time*1.23)-game.recoil*.29,yaw,.005*Math.cos(time*.78)+.009*velocity.length()*Math.sin(phase*.5))
  if(active){
   for(let t=dt;t>0;t-=.016)swim(Math.min(.016,t),forward)
   cam.getViewMatrix(true)
   const result=game.tick(dt,cam.getForwardRay().direction,{aim:input.aim,fire:input.fire||input.click},lamp,velocity.length())
   input.click=false
   if(hud)instruments()
   if(result){
    pause()
    $('menu').querySelector('h2').textContent=result.win?'Wreck secured':'Diver lost'
    $('note').textContent=(result.total-result.left)+' eliminated · '+result.left+' zombies remaining'
    button.textContent='Restart hunt   →'
   }
  }

  mat.setVector3('eye',pos).setVector3('look',forward).setFloat('lamp',lamp?1:0)
  scene.render()
 })
}
