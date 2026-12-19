const B=BABYLON,V=B.Vector3
export function effects(scene,cam,r){
 const flakes=B.GPUParticleSystem.IsSupported?new B.GPUParticleSystem('spindrift',{capacity:14000},scene):new B.ParticleSystem('spindrift',6600,scene)
 const tex=new B.DynamicTexture('flakes',32,scene),ctx=tex.getContext()
 const grad=ctx.createRadialGradient(16,16,1,16,16,16)
 grad.addColorStop(0,'white');grad.addColorStop(1,'transparent');ctx.fillStyle=grad;ctx.fillRect(0,0,32,32);tex.update()
 flakes.particleTexture=tex;flakes.emitter=cam.position;flakes.minEmitBox=new V(-15,1,-13);flakes.maxEmitBox=new V(4,8,14)
 flakes.minLifeTime=.65;flakes.maxLifeTime=2;flakes.minSize=.016;flakes.maxSize=.071;flakes.updateSpeed=.016
 flakes.direction1=new V(4,-4,1);flakes.direction2=new V(11,-2,-2);flakes.start()
 const stamp=(axe)=>{
  const t=new B.DynamicTexture('tread',{width:128,height:256},scene)
  const c=t.getContext()
  c.fillStyle='#293f56'
  if(axe){
   c.beginPath();c.ellipse(64,127,22,47,.12,0,7);c.fill()
   for(let i=0;i<9;i++){
    c.beginPath();c.moveTo(64,127);c.lineTo(64+55*Math.cos(i*5),127+119*Math.sin(i*5));c.lineWidth=4;c.stroke()
   }
  }else{
   for(let j=0;j<8;j++){
    c.fillRect(12,17+29*j,39,19);c.fillRect(78,17+29*j,39,19)
    if(j!==5)c.fillRect(48,20+29*j,31,14)
   }
  }
  t.hasAlpha=true;t.update(false)
  const m=new B.StandardMaterial('imprint',scene);m.diffuseTexture=t;m.useAlphaFromDiffuseTexture=true;m.alpha=.64;m.zOffset=-3;m.backFaceCulling=false;m.specularColor=B.Color3.Black()
  return m
 }
 const tread=stamp(false),pick=stamp(true)
 const marks=[];let cursor=0
 function print(x,z,yaw,axe){
  if(r.gap(z))return
  const i=cursor++%88
  if(!marks[i])marks.push(B.MeshBuilder.CreateGround('track',{width:1,height:1,subdivisions:3},scene))
  const m=marks[i];m.material=axe?pick:tread
  const dx=(r.ground(x+.12,z)-r.ground(x-.12,z))/.24,dz=(r.ground(x,z+.12)-r.ground(x,z-.12))/.24
  const normal=new V(-dx,1,-dz).normalize(),right=new V(Math.cos(yaw),0,-Math.sin(yaw)),forward=V.Cross(right,normal).normalize()
  m.rotationQuaternion=B.Quaternion.RotationQuaternionFromAxis(V.Cross(normal,forward),normal,forward)
  m.scaling.set(axe?.105:.145,1,axe?.175:.32)
  m.position.set(x,r.ground(x,z)+.035,z)
 }
 return {print,update(storm,wind){
  flakes.emitRate=55+storm*3480
  flakes.direction1.x=wind*.148;flakes.direction2.x=wind*.25
 }}
}
