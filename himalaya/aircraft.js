const B=BABYLON,V=B.Vector3
export function jet(scene){
 const root=new B.TransformNode('Sierra',scene)
 const sun=new B.DirectionalLight('sun',new V(.45,-.39,1),scene)
 sun.intensity=1.04;sun.diffuse=new B.Color3(1,.846,.68)
 const ambient=new B.HemisphericLight('sky',V.Up(),scene)
 ambient.intensity=.67;ambient.diffuse=new B.Color3(.73,.846,1);ambient.groundColor=new B.Color3(.37,.44,.59)
 function paint(hex,gloss=.22,reflection=0){
  const m=new B.StandardMaterial(hex,scene)
  m.diffuseColor=B.Color3.FromHexString(hex);m.specularColor=new B.Color3(gloss,gloss,gloss);m.specularPower=96
  if(reflection){
   const map=new B.Texture('../everestclimb/sky.webp',scene)
   map.coordinatesMode=B.Texture.EQUIRECTANGULAR_MODE;map.level=reflection;m.reflectionTexture=map
  }
  return m
 }
 const white=paint('#d2d7da'),red=paint('#bb2810'),navy=paint('#0a1a2b'),glass=paint('#06101c',.85,.32),black=paint('#07090c',.03),alloy=paint('#4f5d6a',.88,.21),seam=paint('#57616b',.1)
 function place(m,mat,x=0,y=0,z=0){
  m.parent=root;m.material=mat;m.position.set(x,y,z);m.isPickable=false;return m
 }
 function oval(mat,x,y,z,w,h,d){
  return place(B.MeshBuilder.CreateSphere('fairing',{diameterX:w,diameterY:h,diameterZ:d,segments:16},scene),mat,x,y,z)
 }
 function skin(rows,mat){
  return place(B.MeshBuilder.CreateRibbon('skin',{pathArray:rows,sideOrientation:B.Mesh.DOUBLESIDE},scene),mat)
 }
 function curve(mat,path,r){
  return place(B.MeshBuilder.CreateTube('trim',{path,radius:r,tessellation:6},scene),mat)
 }
 function ring(mat,x,y,z,r,t){
  const m=place(B.MeshBuilder.CreateTorus('rim',{diameter:r*2,thickness:t,tessellation:42},scene),mat,x,y,z)
  m.rotation.x=Math.PI/2
 }
 function radial(rows,mat,x=0,from=0,to=Math.PI*2){
  return skin(rows.map(([z,y,r])=>Array.from({length:49},(_,i)=>{
   let a=from+(to-from)*i/48
   return new V(x+r*Math.cos(a),y+r*Math.sin(a),z)
  })),mat)
 }
 // Continuous pressure hull, tapered tail cone and lower paint stripe.
 const hull=[[-6.62,.44,.066],[-6.21,.4,.18],[-5.3,.28,.355],[-4,.15,.524],[-2.2,.03,.74],[-1.4,0,.809],[1.97,0,.809],[2.58,-.018,.76],[3.22,-.088,.66],[3.8,-.158,.535],[4.44,-.209,.376],[4.98,-.248,.18],[5.16,-.26,.014]]
 radial(hull,white)
 radial(hull.map(([z,y,r])=>[z,y,r+.009]),navy,0,Math.PI+.17,2*Math.PI-.17)
 radial(hull.map(([z,y,r])=>[z,y,r+.012]),red,0,Math.PI+.05,Math.PI+.13)
 radial(hull.map(([z,y,r])=>[z,y,r+.012]),red,0,-.13,-.05)
 ring(alloy,0,.44,-6.62,.066,.03)
 const wing=(rows,mat,vertical=false)=>skin(rows.map(([x,y,z,w,h])=>Array.from({length:41},(_,i)=>{
  const a=i*Math.PI/20,c=Math.cos(a),t=w*Math.sin(a)*(.9+.36*c)
  return vertical?new V(x+t,y,z+h*c):new V(x,y+t,z+h*c)
 })),mat)
 const controls=[],beacons=[]
 function light(color,x,y,z,size){
  const mat=paint('#000000',0);mat.emissiveColor=B.Color3.FromHexString(color)
  return oval(mat,x,y,z,size,size,size)
 }
 for(const s of [-1,1]){
  // Windscreen follows the cross sections of the nose.
  const wind=[[2.19,-.003,.812,.04,.72],[2.64,-.026,.774,.04,1.2],[3.15,-.078,.699,.23,1.5],[3.55,-.127,.61,.45,1.51]]
  const panes=wind.map(([z,y,r,a,b])=>Array.from({length:15},(_,i)=>new V(s*r*Math.cos(a+(b-a)*i/14),y+r*Math.sin(a+(b-a)*i/14),z)))
  skin(panes,glass);curve(alloy,panes[1],.019);curve(navy,panes.map(p=>p[14]),.016)
  for(let j=0;j<5;j++){
   const z=1.49-j*.627
   oval(alloy,.775*s,.183,z,.078,.385,.286)
   oval(glass,.789*s,.183,z,.067,.337,.244)
  }
  // Swept wing, separate trailing-edge surfaces and upturned winglet.
  wing([[s*.42,-.36,.14,.198,1.51],[s*2,-.267,-.26,.145,1.17],[s*6.61,.105,-1.76,.048,.42]],white)
  wing([[s*6.6,.105,-1.76,.05,.424],[s*6.96,.178,-1.87,.043,.377],[s*7.21,.87,-2.21,.026,.196],[s*7.25,.96,-2.26,.009,.143]],red)
  wing([[s*6.93,.18,-1.89,.045,.38],[s*7.07,.51,-2.04,.031,.29]],navy)
  curve(alloy,[new V(s*.56,-.35,1.62),new V(s*2,-.26,.91),new V(s*6.61,.105,-1.34)],.024)
  curve(seam,[new V(s*.86,-.224,-.78),new V(s*2,-.17,-.907),new V(s*6.57,.135,-1.98)],.012)
  const flap=wing([[0,0,0,.039,.182],[s*2.3,.184,-.422,.018,.131]],alloy)
  flap.position.set(s*4.14,-.09,-1.66);controls.push([flap,s])
  for(const t of [.12,.44,.77]){
   const x=2+4.6*t,y=-.267+.372*t,z=-.26-1.5*t
   oval(white,x*s,y-.107,z-.85+.63*t,.098,.13,.93)
   curve(seam,[new V(x*s,y+.103-.068*t,z-.65+.43*t),new V(x*s,y+.008,z-1.17+.75*t)],.009)
  }
  // Pylon, twin-spool nacelle, polished lip, compressor and exhaust.
  wing([[s*.36,.13,-2.31,.145,.93],[s*1.28,.45,-2.82,.086,.67]],alloy)
  const x=s*1.348,y=.465
  radial([[-4.01,y,.455],[-3.67,y,.533],[-2.86,y,.581],[-1.92,y,.577],[-1.62,y,.55]],white,x)
  radial([[-4.38,y,.35],[-4.12,y,.413],[-4.01,y,.46]],alloy,x)
  radial([[-4.395,y,.35],[-4.15,y,.016]],black,x)
  radial([[-4.46,y,.022],[-4.25,y,.15]],alloy,x)
  radial([[-1.62,y,.55],[-1.55,y,.54],[-1.52,y,.496],[-1.59,y,.466]],alloy,x)
  radial([[-1.59,y,.468],[-1.76,y,.45],[-1.76,y,.01]],black,x)
  oval(alloy,x,y,-1.7,.22,.22,.245)
  for(let i=0;i<16;i++){
   const a=i*Math.PI/8
   const blade=oval(alloy,x+.27*Math.sin(a),y+.27*Math.cos(a),-1.742,.045,.33,.048)
   blade.rotation.z=-a+.19
  }
  for(const [z,r,m,t] of [[-4.37,.35,alloy,.027],[-4,.454,navy,.045],[-3.78,.51,red,.059],[-3.68,.534,navy,.077],[-2.34,.581,seam,.015],[-1.93,.58,seam,.015]])ring(m,x,y,z,r,t)
  wing([[0,2.9,-5.92,.096,.82],[s*2.5,3.02,-6.87,.035,.36]],white)
  wing([[s*2.49,3.02,-6.87,.036,.36],[s*2.73,3.04,-6.98,.016,.254]],red)
  curve(seam,[new V(0,2.96,-6.35),new V(s*2.5,3.04,-7.06)],.011)
  light(s<0?'#ff1912':'#10ff9e',s*6.925,.196,-1.49,.099)
  beacons.push(light('#f4ffff',s*7.24,.94,-2.36,.087))
 }
 wing([[0,.25,-4.55,.172,1.65],[0,1.08,-5.02,.107,1.13],[0,2.99,-5.94,.055,.639]],navy,true)
 wing([[0,1.93,-5.44,.092,.922],[0,2.13,-5.53,.085,.865]],red,true)
 wing([[0,2.13,-5.53,.09,.866],[0,2.21,-5.57,.085,.845]],white,true)
 oval(white,0,2.924,-5.95,.184,.198,1.77)
 beacons.push(light('#ff1600',0,.826,-.52,.108))
 // Batch static components by material to keep the cost independent of trim count.
 for(const mat of [white,red,navy,alloy,seam,black,glass]){
  const meshes=root.getChildMeshes().filter(m=>m.material===mat&&!controls.some(([f])=>m===f))
  if(meshes.length>1)B.Mesh.MergeMeshes(meshes,true,true).parent=root
 }
 root.animate=s=>{
  for(const [m,side] of controls)m.rotation.x=.17*side*s.bank
  for(const m of beacons)m.setEnabled(s.clock%1.37<.11)
 }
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
