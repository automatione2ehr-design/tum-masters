const B=BABYLON,V=B.Vector3
// Visuals for the hazard director: powder fronts, falling blocks and the
// shadow that marks where each one will land.
export function events(scene,r){
 // White in every texel, shape in alpha only, so overlapping puffs stay bright.
 const size=64,bytes=new Uint8Array(size*size*4).fill(255)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=(x+.5)/32-1,v=(y+.5)/32-1,a=Math.atan2(v,u)
  const edge=.78+.1*Math.sin(a*3+1)+.07*Math.sin(a*7)
  const lump=.8+.2*Math.sin(u*7+2*Math.sin(v*6))*Math.cos(v*8)
  bytes[4*(y*size+x)+3]=255*Math.max(0,1-Math.hypot(u,v)/edge)**1.3*lump
 }
 const flake=B.RawTexture.CreateRGBATexture(bytes,size,size,scene,true,false,B.Texture.TRILINEAR_SAMPLINGMODE)
 flake.hasAlpha=true
 const powder=new B.ParticleSystem('avalanche',700,scene)
 powder.particleTexture=flake;powder.emitter=V.Zero();powder.blendMode=B.ParticleSystem.BLENDMODE_STANDARD
 powder.minEmitBox=new V(-16,0,-3);powder.maxEmitBox=new V(16,3,4)
 powder.direction1=new V(-2,1,-15);powder.direction2=new V(2,5,-8)
 powder.addSizeGradient(0,4);powder.addSizeGradient(1,13)
 powder.minInitialRotation=0;powder.maxInitialRotation=6.28;powder.minAngularSpeed=-.7;powder.maxAngularSpeed=.7
 powder.minLifeTime=.8;powder.maxLifeTime=2;powder.updateSpeed=.0167
 powder.emitRate=0;powder.start()
 const icy=r.id!==6
 const stone=new B.StandardMaterial('falling block',scene)
 stone.diffuseColor=B.Color3.FromHexString(icy?'#c3dce8':'#54504d');stone.specularColor.scaleInPlace(icy?.5:.08)
 const mark=new B.StandardMaterial('landing shadow',scene)
 mark.diffuseColor=mark.specularColor=B.Color3.Black();mark.disableLighting=true;mark.alpha=.99
 mark.emissiveColor=B.Color3.FromHexString('#0b1522');mark.opacityTexture=flake;mark.backFaceCulling=false;mark.zOffset=-4
 const pool=Array.from({length:3},()=>{
  const block=B.MeshBuilder.CreateIcoSphere('falling block',{subdivisions:2,radius:1,updatable:true},scene)
  const p=block.getVerticesData('position')
  for(let i=0;i<p.length;i+=3){
   const f=.86+.14*Math.sin(p[i]*5.1+p[i+1]*3.7)*Math.cos(p[i+2]*4.3)
   p[i]*=f*1.2;p[i+1]*=f;p[i+2]*=f*.9
  }
  block.updateVerticesData('position',p);block.convertToFlatShadedMesh();block.material=stone
  const shade=B.MeshBuilder.CreateGround('landing shadow',{width:1,height:1},scene);shade.material=mark
  block.setEnabled(false);shade.setEnabled(false)
  return {block,shade}
 })
 function update(out,day){
  const a=out.slide
  powder.emitRate=0
  if(a){
   const z=Math.max(-10,a.front),x=r.line(z)
   powder.emitter.set(x,r.ground(x,z)+1.2,z)
   powder.emitRate=a.t<a.warn+.8?260:0
   const c=.25+.7*day
   powder.color1=new B.Color4(c,c,c*1.04,.8);powder.color2=new B.Color4(c*.86,c*.92,c,.6);powder.colorDead=new B.Color4(c,c,c,0)
  }
  pool.forEach(({block,shade},i)=>{
   const k=out.rocks[i];block.setEnabled(!!k);shade.setEnabled(!!k)
   if(!k)return
   const u=Math.min(1,k.t/k.fall),after=Math.max(0,k.t-k.fall)
   // Accelerate into the impact, then roll away down the fall line.
   block.position.set(k.x+after*.5,k.y+k.size*.6+24*(1-u*u),k.z-after*1.2)
   if(after)block.position.y=r.ground(block.position.x,block.position.z)+k.size*.6
   block.scaling.setAll(k.size);block.rotation.set(k.t*4,k.t*1.7,k.t*2.4)
   const gx=(r.ground(k.x+.3,k.z)-r.ground(k.x-.3,k.z))/.6,gz=(r.ground(k.x,k.z+.3)-r.ground(k.x,k.z-.3))/.6
   shade.position.set(k.x,k.y+.09,k.z);shade.rotation.set(-Math.atan(gz),0,Math.atan(gx))
   shade.scaling.setAll(after?.001:1+1.5*u)
  })
 }
 return {update}
}
