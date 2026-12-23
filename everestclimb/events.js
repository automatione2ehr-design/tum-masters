import {constrained} from './profile.js?v=26'
import {powder,blocks,front} from './powder.js?v=26'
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
 // Weaker machines get a thinner cloud with the same shape.
 const weak=constrained(scene.getEngine()),count=weak?90:260
 const cloud=powder(scene,count),run=front(5,count),chunks=blocks(scene,28),out=[],lumps=[]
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
 function avalanche(a,day,cam){
  out.length=lumps.length=0
  if(a){
   // It grows as it comes, rolls over the climber and thins out behind them.
   const near=Math.min(1,a.t/a.warn),fade=1-Math.min(1,Math.max(0,a.t-a.warn-.7)/1.6),x0=r.line(Math.max(0,a.front))
   run(a.t*.55,{at:a.front,speed:0,x0,width:46,height:4+5*near,ground:r.ground,out})
   const eye=cam.position
   for(const p of out){
    // A puff the size of the view costs the most and shows the least.
    const d=Math.hypot(p[0]-eye.x,p[1]-eye.y,p[2]-eye.z)
    p[6]*=fade*Math.min(1,Math.max(0,d/p[3]-.35)/.5)
   }
   for(let i=0;i<28;i++){
    const u=i*.618%1,v=i*.377%1,z=a.front-1+5*v,x=x0+(u-.5)*30,s=.06+.26*(i*.733%1)**3
    if(fade>.6)lumps.push([x,r.ground(x,z)+s*.5+Math.abs(Math.sin(a.t*5+i))*(.5+1.7*v),z,s,a.t*6+i,a.t*5+i*2])
   }
  }
  const c=.10+.90*day,sun=scene.getLightByName('sun').direction.scale(-1)
  cloud.draw(out,cam,{sun,bright:[c,c,c],shade:[.73*c,.79*c,.87*c],clear:[.4,2]})
  chunks.mesh.material.emissiveColor.set(.15*c,.20*c,.28*c);chunks.draw(lumps)
 }
 function update(out,day,cam){
  avalanche(out.slide,day,cam)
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
