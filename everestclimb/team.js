import {camp,cacheStage} from './expedition.js?v=20'
const B=BABYLON,M=B.MeshBuilder,{sin}=Math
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
 // Stacked bottles mark the oxygen cache below the Step.
 if(r.id===cacheStage)for(let i=0;i<6;i++){
  const x=r.line(5)-1.5+(i%3)*.21+(i>2?.1:0),z=5,tank=group('oxygen cache')
  tank.position.set(x,r.ground(x,z)+.1+(i>2?.18:0),z)
  piece(tank,0,0,0,.19,.19,.78,'e8861e');piece(tank,0,0,.4,.07,.07,.12,black,true)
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
 function update(t){
  const flight=(t+8)%162
  heli.setEnabled(r.id<3&&flight<28)
  heli.position.set((flight-14)*14,54+sin(t)*2,119+flight*2)
  heli.rotation.y=1.43
  if(rotor)rotor.rotation.y=t*42
 }
 return {update,camp:p=>camp(r.id,p.z),cache:p=>r.id===cacheStage&&p.z<14}
}
