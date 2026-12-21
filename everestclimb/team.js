import {rumble} from './audio.js?v=9'
const B=BABYLON,V=B.Vector3,M=B.MeshBuilder,{sin,cos}=Math
export function expedition(scene,r){
 const materials={}
 function piece(parent,x,y,z,w,h,d,color,box=false){
  const m=box?M.CreateBox('equipment',{size:1},scene):M.CreateSphere('shell',{segments:6},scene)
  m.parent=parent;m.position.set(x,y,z);m.scaling.set(w,h,d)
  if(!materials[color]){
   const mat=materials[color]=new B.StandardMaterial(color,scene)
   mat.diffuseColor=B.Color3.FromHexString('#'+color);mat.specularColor.scaleInPlace(.14)
  }
  m.material=materials[color];return m
 }
 const black='162231',red='dc3c11',gold='f8ad21'
 const group=name=>new B.TransformNode(name,scene)
 for(const z of [12,43,r.end-18]){
  const x=r.line(z)+1.3
  const tank=group('discarded cylinder')
  tank.position.set(x,r.ground(x,z)+.11,z);tank.rotation.y=z
  piece(tank,0,0,0,.18,.18,.71,'899799')
  piece(tank,0,0,.24,.17,.17,.16,gold)
  piece(tank,0,0,.38,.064,.073,.1,black,true)
 }
 const heli=group('rescue flight')
 let rotor
 if(r.id<3){
  piece(heli,0,0,0,2.45,2.55,5,red)
  piece(heli,0,.24,1.19,2.38,1.96,3.14,'243545')
  piece(heli,0,.32,-4,.52,.62,6,red,true)
  piece(heli,0,.85,-6.7,.19,1.9,.66,red,true)
  piece(heli,0,1.43,0,.22,.82,.22,black,true)
  rotor=piece(heli,0,1.81,0,11,.07,.28,black,true)
  for(const side of [-1,1]){
   piece(heli,side,-1.54,0,.096,.099,4,black,true)
   for(const z of [-1,1])piece(heli,side*.94,-1.05,z,.094,1.1,.1,black,true)
  }
 }
 const debris=group('serac collapse')
 for(let i=0;i<46;i++){
  const size=.28+1.8*(i%7)/7
  piece(debris,sin(i*7)*6,i%4,cos(i*3)*9,size,size,size,'c9e6f3',true).rotation.set(i,i*3,i*.7)
 }
 let slide=null,last=-1
 function update(p,t,storm,dt,sim){
  const flight=(t+8)%162
  heli.setEnabled(r.id<3&&flight<28)
  heli.position.set((flight-14)*14,54+sin(t)*2,119+flight*2)
  heli.rotation.y=1.43
  if(rotor)rotor.rotation.y=t*42
  const cycle=Math.floor((t+48)/93)
  if(cycle>0&&cycle!==last&&r.id>0){
   last=cycle;slide={t,z:Math.min(p.z+25,r.end),side:cycle%2?1:-1}
   rumble(slide.side)
  }
  const u=slide?(t-slide.t)/5:2
  debris.setEnabled(u<1)
  if(u<1){
   const z=slide.z-18*u*u,x=r.line(z)+slide.side*(12+16*u)
   debris.position.set(x,r.ground(x,z)+17-28*u*u,z);debris.rotation.x=u*5
   if(u>.69&&u<.71&&!slide.hit){
    slide.hit=true
    const at=r.line(z)+slide.side*3
    sim.scatter(new V(at,r.ground(at,z)+4,z))
   }
  }
 }
 return {update,camp:p=>[0,2,4].includes(r.id)&&p.z<(r.id===0?30:12)}
}
