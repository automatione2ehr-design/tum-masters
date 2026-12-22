const B=BABYLON,V=B.Vector3
export function effects(scene,cam,r,pack){
 const flakes=B.GPUParticleSystem.IsSupported?new B.GPUParticleSystem('spindrift',{capacity:14000},scene):new B.ParticleSystem('spindrift',6600,scene)
 const tex=new B.DynamicTexture('flakes',32,scene),ctx=tex.getContext()
 const grad=ctx.createRadialGradient(16,16,1,16,16,16)
 grad.addColorStop(0,'white');grad.addColorStop(1,'transparent');ctx.fillStyle=grad;ctx.fillRect(0,0,32,32);tex.update()
 flakes.particleTexture=tex;flakes.emitter=cam.position;flakes.minEmitBox=new V(-15,1,-13);flakes.maxEmitBox=new V(4,8,14)
 flakes.minLifeTime=.65;flakes.maxLifeTime=2;flakes.minSize=.014;flakes.maxSize=.045;
 // Stretch along the velocity so wind strength reads at a glance.
 flakes.billboardMode=B.ParticleSystem.BILLBOARDMODE_STRETCHED
 flakes.updateSpeed=.016
 flakes.direction1=new V(4,-4,1);flakes.direction2=new V(11,-2,-2);flakes.start()
 // Keep breath in world space so the plume trails behind a turn.
 const fog=new B.ParticleSystem('condensation',90,scene)
 fog.particleTexture=tex;fog.emitter=V.Zero()
 fog.minEmitBox=new V(-.025,-.012,0);fog.maxEmitBox=new V(.025,.012,.01)
 fog.color1=new B.Color4(.78,.88,1,.056);fog.color2=new B.Color4(.94,.96,1,.036)
 fog.colorDead=new B.Color4(.68,.82,1,0);fog.blendMode=B.ParticleSystem.BLENDMODE_STANDARD
 fog.addSizeGradient(0,.06);fog.addSizeGradient(1,.53)
 fog.minLifeTime=.44;fog.maxLifeTime=.86;fog.updateSpeed=.0167
 fog.minAngularSpeed=-1;fog.maxAngularSpeed=1;fog.emitRate=0;fog.start()
 const drift=new B.ParticleSystem('wind crust',470,scene)
 drift.particleTexture=tex;drift.emitter=V.Zero()
 drift.minEmitBox=drift.maxEmitBox=V.Zero()
 drift.startPositionFunction=(_,out)=>{
  const x=cam.position.x+Math.random()*14-10,z=cam.position.z+Math.random()*18-5
  out.set(x,r.gap(z)?-100:r.ground(x,z)+.08,z)
 }
 drift.color1=new B.Color4(.74,.87,1,.11);drift.color2=new B.Color4(.97,.97,1,.08)
 drift.colorDead=new B.Color4(.8,.85,.95,0);drift.blendMode=B.ParticleSystem.BLENDMODE_STANDARD
 drift.addSizeGradient(0,.1);drift.addSizeGradient(1,.73)
 drift.minLifeTime=.38;drift.maxLifeTime=1.35;drift.updateSpeed=.0167;drift.start()
 return {print:pack.stamp,update(storm,wind,t,day,active,s,p,yaw,third){
  fog.emitRate=active?Math.max(0,Math.sin(s.breath))**4*(26+r.id*3):0
  const v=third?new V(Math.sin(yaw),0,Math.cos(yaw)):cam.getForwardRay().direction
  fog.emitter.copyFrom(cam.position).addInPlace(v.scale(.23));fog.emitter.y-=.128
  if(third){fog.emitter.copyFrom(p).addInPlace(v.scale(.29));fog.emitter.y+=.639}
  fog.direction1.set(v.x*.44+wind*.004,v.y*.4+.05,v.z*.44)
  fog.direction2.set(v.x*.65+wind*.008,v.y*.64+.19,v.z*.65)
  drift.emitRate=active?Math.max(0,wind-14)*3.4:0
  drift.direction1.set(wind*.061,.28,-.31);drift.direction2.set(wind*.139,.78,.39)
  drift.color1.a=.11*(.31+.69*day);drift.color2.a=.08*(.31+.69*day)
  flakes.emitRate=55+storm*3480
  const streak=1+Math.min(9,Math.max(0,wind-14)*.17)
  flakes.minScaleX=flakes.maxScaleX=1;flakes.minScaleY=streak*.7;flakes.maxScaleY=streak
  flakes.direction1.x=wind*.148;flakes.direction2.x=wind*.25
 }}
}
