const B=BABYLON,V=B.Vector3
export function jet(scene){
 const root=new B.TransformNode('Sierra',scene)
 const sun=new B.DirectionalLight('sun',new V(-.72,-.74,.55),scene)
 sun.intensity=.78;sun.diffuse=new B.Color3(1,.95,.86)
 const ambient=new B.HemisphericLight('sky',V.Up(),scene)
 ambient.intensity=.87;ambient.groundColor=new B.Color3(.43,.54,.68)
 function paint(hex,gloss=.28){
  const m=new B.StandardMaterial(hex,scene)
  m.diffuseColor=B.Color3.FromHexString(hex);m.specularColor=new B.Color3(gloss,gloss,gloss);m.specularPower=80
  m.backFaceCulling=true;return m
 }
 const white=paint('#dbe2e2'),red=paint('#d33417'),glass=paint('#153146',.98),black=paint('#121c23'),silver=paint('#738493',.7)
 function place(m,mat,x=0,y=0,z=0){
  m.parent=root;m.material=mat;m.position.set(x,y,z);return m
 }
 function oval(mat,x,y,z,w,h,d){
  return place(B.MeshBuilder.CreateSphere('shell',{diameterX:w,diameterY:h,diameterZ:d,segments:24},scene),mat,x,y,z)
 }
 function loft(rows,mat,vertical=false){
  const pathArray=rows.map(([x,y,z,w,h])=>Array.from({length:33},(_,i)=>{
   const a=i*Math.PI/16
   return vertical?new V(x+w*Math.sin(a),y,z+h*Math.cos(a)):new V(x,y+w*Math.sin(a),z+h*Math.cos(a))
  }))
  return place(B.MeshBuilder.CreateRibbon('airfoil',{pathArray,sideOrientation:B.Mesh.DOUBLESIDE},scene),mat)
 }
 const pathArray=[[-5.6,.31,.09],[-4,.12,.38],[-1,0,.69],[1,0,.74],[2.5,0,.65],[3.5,-.09,.46],[4.9,-.23,.04]].map(([z,y,r])=>Array.from({length:41},(_,i)=>new V(r*Math.cos(i*Math.PI/20),y+r*Math.sin(i*Math.PI/20),z)))
 place(B.MeshBuilder.CreateRibbon('fuselage',{pathArray,sideOrientation:B.Mesh.DOUBLESIDE},scene),white)
 oval(glass,0,.47,1.47,1.22,.96,3.34)
 for(const s of [-1,1]){
  loft([[s*.28,-.21,0,.185,1.51],[s*1.8,-.19,-.31,.142,1.16],[s*5.73,.095,-1.34,.048,.53]],white)
  loft([[s*5.73,.095,-1.34,.05,.54],[s*6.26,.14,-1.47,.04,.37],[s*6.39,.71,-1.71,.021,.19]],red)
  loft([[s*.21,.32,-4.15,.09,.85],[s*2.37,.45,-5.12,.034,.364],[s*2.46,.46,-5.15,.015,.3]],white)
  loft([[s*.36,.14,-2.2,.15,.84],[s*1.21,.41,-2.55,.086,.67]],silver)
  oval(white,s*1.08,.42,-2.65,.91,.91,2.96)
  for(const [z,w,d,mat] of [[-3.83,.665,.42,silver],[-4.06,.57,.048,black],[-4.11,.28,.16,silver],[-1.56,.71,.45,black]]){
   const m=place(B.MeshBuilder.CreateCylinder('turbine',{diameter:w,height:d,tessellation:40},scene),mat,s*1.08,.42,z)
   m.rotation.x=Math.PI/2
  }
  oval(red,s*.625,.05,.84,.23,.115,4.1)
  for(let i=0;i<3;i++)oval(glass,s*.689,.19,.42-i*.49,.08,.31,.215)
 }
 loft([[0,.27,-4.1,.135,1.38],[0,1.94,-5.02,.061,.65]],red,true)
 loft([[0,1.94,-5.02,.061,.65],[0,2.13,-5.13,.048,.59]],white,true)
 loft([[0,2.13,-5.13,.048,.59],[0,2.44,-5.33,.024,.49]],red,true)
 return root
}
export const rad=Math.PI/180
export function aircraft(){
 const pos=new V()
 let yaw,bank,pitch,rollRate,throttle,speed,clock,climb,stall
 function reset(x=-6650,z=-9340,heading=60,height=8430){
  pos.set(x,height,z);yaw=heading*rad;bank=pitch=clock=rollRate=climb=0
  throttle=.67;speed=141;stall=false
 }
 reset()
 function step(dt,keys,ground){
  clock+=dt
  const axis=(a,b,c,d)=>Number(keys.has(a)||keys.has(c))-Number(keys.has(b)||keys.has(d))
  const limit=(v,a,b)=>Math.max(a,Math.min(b,v))
  throttle=limit(throttle+axis('ShiftLeft','Space','ShiftRight','KeyX')*.42*dt,0,1)
  const turn=axis('KeyD','KeyA','ArrowRight','ArrowLeft')
  const elevator=axis('KeyW','KeyS','ArrowUp','ArrowDown')
  rollRate+=(turn*1.06-rollRate)*Math.min(1,dt*3.9)
  bank=limit(bank+(rollRate-(turn?0:bank*1.25))*dt,-1.12,1.12)
  const rho=Math.exp(-pos.y/9700)
  const liftMargin=speed*speed*rho*Math.cos(bank)/1820
  stall=liftMargin<1
  const sink=limit((1-liftMargin)*.86,0,.55)
  const target=elevator*.34-sink-.035*(1-Math.cos(bank))-Math.max(0,(pos.y-11300)/1700)
  pitch+=limit(target-pitch,-.25,.25)*dt*1.37
  yaw+=9.81*Math.tan(bank)*dt/Math.max(speed,53)
  const drag=.000124*speed*speed*rho+1.09/Math.max(.36,liftMargin*.39)
  speed=limit(speed+dt*(throttle*3.48-drag-9.81*Math.sin(pitch)),49,232)
  const wind=7+2.2*Math.sin(clock*.13)
  climb=speed*Math.sin(pitch)+.73*Math.sin(clock*1.7)+.42*Math.sin(clock*.57)
  pos.x+=(speed*Math.cos(pitch)*Math.sin(yaw)+wind)*dt
  pos.z+=(speed*Math.cos(pitch)*Math.cos(yaw)+1.7)*dt
  pos.y+=climb*dt
  if(Math.max(Math.abs(pos.x),Math.abs(pos.z))>32000)return 'Chart boundary'
  if(pos.y<ground(pos.x,pos.z)+2.6)return 'Terrain contact'
 }
 return {step,reset,pos,get state(){return {yaw,bank,pitch,throttle,speed,clock,climb,stall}}}
}
