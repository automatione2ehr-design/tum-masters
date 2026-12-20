import {finish,infected,rifle} from './models.js'
const B=BABYLON,V=B.Vector3,$=id=>document.getElementById(id)
const spawns=[[-5,9.45,30],[3,9.5,34],[0,9,24],[-1,9.2,43],[1,9.6,52],[-1,9,61],[0,9.5,77],[1,16.6,58],[-2,16.6,63],[1,16.5,75],[-2,16.5,84],[1,16.5,94]]
export function hunt(scene,cam,wall,sound){
 const mat=finish(scene),gun=rifle(scene,mat,cam),pos=cam.position
 const enemies=spawns.map((a,i)=>({...infected(scene,mat,i),home:new V(...a),i}))
 let hp,left,cool,heat,lock,hit,hurt,aim,kick,elapsed,flash,dead,mark,active,finished,noise,regen
 const beam=B.MeshBuilder.CreateCylinder('laser',{height:1,diameter:.013},scene)
 beam.material=new B.StandardMaterial('laser',scene)
 beam.material.disableLighting=true;beam.material.emissiveColor=new B.Color3(.35,1,1)
 beam.isPickable=false;beam.setEnabled(false)
 const tex=new B.DynamicTexture('plume',128,scene),ctx=tex.getContext()
 for(let i=0;i<160;i++){
  const r=Math.random()*43,a=Math.random()*6.28,x=64+Math.cos(a)*r,y=64+Math.sin(a)*r
  const g=ctx.createRadialGradient(x,y,0,x,y,20)
  g.addColorStop(0,'rgba(255,255,255,.35)');g.addColorStop(1,'rgba(255,255,255,0)')
  ctx.fillStyle=g;ctx.fillRect(x-20,y-20,40,40)
 }
 tex.update()
 const clouds=[]
 function spray(point,dir,blood,fatal){
  const ps=new B.ParticleSystem('impact',64,scene)
  ps.particleTexture=tex;ps.emitter=point;ps.manualEmitCount=fatal?59:22
  ps.emitRate=0;ps.minEmitBox=new V(-.03,-.03,-.03);ps.maxEmitBox=new V(.03,.03,.03)
  ps.direction1=dir.scale(.55).add(new V(-.41,-.24,-.43));ps.direction2=dir.scale(.2).add(new V(.39,.37,.42))
  ps.minLifeTime=blood?.8:.1;ps.maxLifeTime=blood?3:.48;ps.updateSpeed=.015
  ps.minSize=.03;ps.maxSize=blood?.25:.09
  ps.minAngularSpeed=-1;ps.maxAngularSpeed=1
  if(blood){
   ps.blendMode=B.ParticleSystem.BLENDMODE_STANDARD
   ps.color1=new B.Color4(.47,.017,.032,.91);ps.color2=new B.Color4(.16,.004,.012,.94)
   ps.colorDead=new B.Color4(.16,.005,.018,0)
   ps.addSizeGradient(0,.055,.17);ps.addSizeGradient(.6,.28,.65);ps.addSizeGradient(1,.75,1.05)
  }
  ps.start();clouds.push({ps,end:elapsed+3.4})
 }
 function tone(from,to,duration,volume,type='sine'){
  const a=sound();if(!a)return
  const t=a.currentTime,o=a.createOscillator(),g=a.createGain()
  o.type=type;o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+duration)
  g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.0001,t+duration)
  o.connect(g).connect(a.destination);o.start(t);o.stop(t+duration)
 }
 function reset(enabled){
  active=enabled;finished=false;hp=100;left=enemies.length
  cool=heat=lock=hit=hurt=aim=kick=elapsed=flash=dead=noise=regen=0;mark=''
  gun.setEnabled(active);beam.setEnabled(false)
  for(const c of clouds)c.ps.dispose(false);clouds.length=0
  for(const z of enemies){
   z.root.setEnabled(active);z.root.position.copyFrom(z.home);z.root.rotation.set(0,Math.PI,0)
   z.health=100;z.stun=z.timer=z.fall=z.windup=0;z.vel=V.Zero();z.head.setEnabled(true);z.wound.setEnabled(false)
  }
  $('combat').hidden=!active;$('wounds').style.opacity=0
 }
 reset(false)
 function fire(dir){
  cool=.172;heat=Math.min(1,heat+.19);flash=.086;kick=.055
  if(heat>=.99)lock=1.65
  tone(1280,68,.19,.16,'triangle');tone(176,36,.31,.24)
  let distance=wall.trace(pos,dir,46),victim,part
  const ray=new B.Ray(pos,dir,distance)
  for(const z of enemies){
   if(!z.health||V.Distance(pos,z.root.position)>distance+1.5)continue
   for(const m of z.parts){
    const local=B.Ray.Transform(ray,B.Matrix.Invert(m.computeWorldMatrix(true)))
    const h=m.intersects(local)
    if(h.hit&&h.distance<distance){distance=h.distance;victim=z;part=m}
   }
  }
  const point=pos.add(dir.scale(distance))
  const start=V.TransformCoordinates(new V(0,0,.405),gun.computeWorldMatrix(true))
  const line=point.subtract(start)
  beam.position.copyFrom(V.Lerp(start,point,.5));beam.scaling.y=line.length()
  beam.rotationQuaternion=B.Quaternion.FromUnitVectorsToRef(V.Up(),line.normalize(),new B.Quaternion())
  beam.setEnabled(true)
  if(!victim){if(distance<46)spray(point,dir.scale(-1),false);return}
  const z=victim,head=part===z.head
  z.health=Math.max(0,z.health-(head?120:part===z.body?38:22))
  z.stun=.25;z.windup=0;z.vel.addInPlace(dir.scale(z.health?.56:1.7))
  hit=.21;mark=head?'HEADSHOT':z.health?'HIT':'KILL'
  spray(point,dir,true,!z.health)
  tone(135,31,.32,.22,'triangle')
  if(!z.health){
   left--;if(head){z.head.setEnabled(false);z.wound.setEnabled(true)}
   if(!left)dead=2.2
  }
 }
 function move(z,dt){
  const p=z.root.position,delta=pos.subtract(p),d=delta.length(),dir=delta.normalize()
  const seen=d<13&&wall.trace(p,dir,d)>=d-.02
  const t=elapsed*2.6+z.i*1.7
  z.timer-=dt;z.stun=Math.max(0,z.stun-dt)
  if(z.health){
   const target=seen?pos:z.home
   const desired=target.subtract(p)
   if(seen){
    desired.y-=.08
    z.root.rotation.y=Math.atan2(dir.x,dir.z)
    if(d<1.42&&z.timer<=0&&!z.stun){
     z.windup+=dt
     if(z.windup>.48){
      if(hurt<=0){hp=Math.max(0,hp-20);hurt=.72;regen=6;tone(98,27,.6,.27,'sawtooth')}
      z.timer=1.55;z.windup=0
     }
    }else z.windup=0
    if(noise<=0){tone(76,43,.96,.055,'triangle');noise=2.9}
   }else z.windup=0
   if(desired.length()>1)desired.normalize()
   if(seen&&d<.96||z.stun)desired.setAll(0)
   desired.scaleInPlace(seen?1.08+z.i%3*.16:.6)
   desired.y+=Math.sin(t)*.14
   z.vel=V.Lerp(z.vel,desired,1-Math.exp(-dt*3))
   z.root.rotation.x=.09*Math.cos(t)-z.stun*1.5+z.windup*.65
   z.root.rotation.z=.08*Math.sin(t)
   z.head.rotation.set(.11*Math.sin(t),.17*Math.sin(t*.83),.16*Math.cos(t))
  }else{
   z.fall=Math.min(1,z.fall+dt*.72)
   z.root.rotation.x=(-1.49+.28*Math.sin(z.i)*Math.sin(z.fall*Math.PI))*z.fall;z.root.rotation.z=.34*Math.sin(z.i+1)*z.fall
   z.vel.scaleInPlace(Math.exp(-dt*1.65));z.vel.y-=dt*.66
   z.head.rotation.z=.4*z.fall
  }
  for(let i=0;i<2;i++){
   const s=i?1:-1
   z.arms[i].rotation.set(z.health?.24+.24*s*Math.sin(t)-z.windup:(1.37+.35*Math.sin(z.i+s))*z.fall,s*(.15+.13*Math.cos(t)+z.fall*.43),s*.2)
   z.legs[i].rotation.x=s*.29*Math.cos(t)*(1-z.fall)+z.fall*(.18+.19*Math.cos(z.i+s))
  }
  for(let h=dt;h>0;h-=.025){
   p.addInPlace(z.vel.scale(Math.min(.025,h)));wall(p,z.vel)
  }
  if(z.health)p.y=Math.max(z.home.y>14?16.2:8.24,Math.min(z.home.y>14?17.21:10.77,p.y))
 }
 function tick(dt,dir,input,lamp,speed){
  if(!active||finished)return
  elapsed+=dt;cool-=dt;hit-=dt;hurt-=dt;flash-=dt;noise-=dt;regen-=dt
  if(regen<=0)hp=Math.min(100,hp+dt*4)
  heat=Math.max(0,heat-dt*(lock>0?.65:.24));lock-=dt
  kick*=Math.exp(-dt*18)
  aim+=((input.aim?1:0)-aim)*(1-Math.exp(-dt*13))
  cam.fov=.97-aim*.32
  gun.position.set(.183-.183*aim+.004*Math.sin(elapsed*2),-.159+.026*aim+.004*Math.cos(elapsed*3)*(1+speed),.449-kick)
  gun.rotation.set(-.056-kick*1.6,-.088+.079*aim,.025*Math.sin(elapsed*2))
  if(input.fire&&cool<=0&&lock<=0&&left)fire(dir)
  if(flash<=0)beam.setEnabled(false)
  mat.setVector3('eye',pos).setVector3('look',dir).setFloat('light',lamp?1:0).setFloat('pulse',Math.max(0,flash*10))
  for(const z of enemies)move(z,dt)
  // Keep swimmers from occupying the same space during a rush.
  for(const a of enemies)for(const b of enemies){
   if(!a.health||!b.health||a.i>=b.i)continue
   const diff=a.root.position.subtract(b.root.position),r=diff.length()
   if(r<.77){
    const push=diff.normalize().scale((.77-r)*Math.min(.45,dt*6))
    a.root.position.addInPlace(push);b.root.position.subtractInPlace(push)
   }
  }
  while(clouds.length&&clouds[0].end<elapsed)clouds.shift().ps.dispose(false)
  $('count').textContent=left+' / '+enemies.length+' ZOMBIES LEFT'
  $('health').textContent=Math.ceil(hp)+' HP'
  $('heat').style.width=(heat*100)+'%'
  $('heat').style.background=lock>0?'#ff664a':'#7df6f7'
  $('weapon').textContent=lock>0?'COOLING':'PULSE LASER'
  $('marker').textContent=hit>0?mark:''
  $('reticle').classList.toggle('hit',hit>0)
  $('wounds').style.opacity=Math.max(0,hurt,1-hp/35)
  if(!hp||!left&&(dead-=dt)<=0){
   finished=true;return {win:!left,left,total:enemies.length}
  }
 }
 function target(){
  let best,dist=Infinity
  for(const z of enemies)if(z.health){
   const p=z.root.position,d=V.Distance(p,pos)
   if(d<dist){dist=d;best=p}
  }
  if(!best)return null
  if((best.y>14)!==(pos.y>14)){
   const atShaft=Math.abs(pos.z-68)<3&&Math.abs(pos.x)<1.7
   return ['Stairwell',0,(atShaft?best.y:pos.y)>14?16.5:9,68]
  }
  return ['Zombie',best.x,best.y,best.z]
 }
 return {tick,reset,target,get enabled(){return active},get ended(){return finished},get recoil(){return kick}}
}
