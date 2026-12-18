import {clamp} from './route.js'
const B=BABYLON,V=B.Vector3,{abs,min,max,hypot,exp,cos,sin}=Math
export const havok=HavokPhysics({locateFile:f=>new URL('../racecar/vendor/'+f,document.baseURI).href})
export function physics(scene,r,terrain,hk){
 const plugin=new B.HavokPlugin(true,hk)
 scene.enablePhysics(new V(0,-9.81,0),plugin)
 scene.physicsEnabled=false // use fixed ticks even on low/variable frame rates
 const bodies=[]
 function solid(node,type,mass,friction=.59){
  const obj=new B.PhysicsAggregate(node,type,{mass,friction,restitution:.08},scene)
  bodies.push(obj.body);return obj.body
 }
 for(const mesh of terrain.floor)solid(mesh,B.PhysicsShapeType.MESH,0)
 const {ground,height,gap,line,end}=r
 const uz=z=>new V(line(z),height(z),z)
 for(const [a,b] of r.spans){
  const A=uz(a),D=uz(b),delta=D.subtract(A)
  const bridge=B.MeshBuilder.CreateBox('ladder collision',{width:.75,height:.11,depth:delta.length()+.2},scene)
  bridge.isVisible=false;bridge.position=V.Center(A,D);bridge.position.y+=.083
  bridge.rotationQuaternion=B.Quaternion.FromEulerAngles(-Math.atan2(delta.y,hypot(delta.x,delta.z)),Math.atan2(delta.x,delta.z),0)
  solid(bridge,B.PhysicsShapeType.BOX,0,.83)
 }
 const pelvis=B.MeshBuilder.CreateSphere('harness',{diameter:.38,segments:6},scene)
 pelvis.isVisible=false
 const mass=86,body=solid(pelvis,B.PhysicsShapeType.SPHERE,mass,.38)
 body.setAngularDamping(.89)
 const chips=[]
 const chipMat=new B.StandardMaterial('ice shards',scene)
 chipMat.diffuseColor=B.Color3.FromHexString('#b5e0f1')
 function teleport(node,b,pos){
  node.position.copyFrom(pos);node.computeWorldMatrix(true)
  b.setPrestepType(B.PhysicsPrestepType.TELEPORT)
  plugin.setPhysicsBodyTransformation(b,node);b.setPrestepType(B.PhysicsPrestepType.DISABLED)
  b.setLinearVelocity(V.Zero());b.setAngularVelocity(V.Zero())
 }
 let chipID=0
 function scatter(at){
  for(let i=0;i<4;i++){
   const k=chipID++%16
   if(!chips[k]){
    const mesh=B.MeshBuilder.CreateIcoSphere('spall',{subdivisions:1,radius:.023+.028*Math.random()},scene)
    mesh.material=chipMat
    chips.push({mesh,b:solid(mesh,B.PhysicsShapeType.SPHERE,.048)})
   }
   const {mesh,b}=chips[k]
   teleport(mesh,b,at.add(new V((Math.random()-.5)*.22,.14,0)))
   b.setLinearVelocity(new V(Math.random()*2-1,Math.random()*1.4,-1.8*Math.random()))
  }
 }
 const p=pelvis.position
 const state={clip:true,energy:100,anchor:0,checkpoint:0,sliding:false,taut:false,hard:false,motion:0,ladder:false,fall:0}
 function reset(z=0){
  const x=line(z)-(gap(z)?0:.48)
  teleport(pelvis,body,new V(x,ground(x,z)+.91,z))
  Object.assign(state,{anchor:z,checkpoint:z,energy:100,clip:true,sliding:false,taut:false,fall:0})
 }
 reset()
 function tick(dt,keys,yaw,wind,clock){
  const {x,y,z}=p
  const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
  const f=axis('KeyW','KeyS'),s=axis('KeyD','KeyA'),walk=!!(s||f),plant=keys.has('Space')
  const off=x-line(z),on=gap(z),approach=on||gap(z+1.6)||gap(z-1.6)
  let dx=s*cos(yaw)+f*sin(yaw),dz=f*cos(yaw)-s*sin(yaw)
  const v=body.getLinearVelocity()
  // The ascender guides forward travel along the rope. Side steps are manual.
  if(state.clip&&f>0&&!s&&dz>.25){
   const aim=(line(z+1.55)-x-(approach?0:.53))/1.55
   dx=approach?aim:.14*dx+.86*aim;dz=1
  }
  const l=hypot(dx,dz)||1;dx/=l;dz/=l
  const surface=(x,z)=>gap(z)?height(z)+.14:ground(x,z)
  const h=surface(x,z)
  const gx=(surface(x+.27,z)-surface(x-.27,z))/.54
  const gz=(surface(x,z+.27)-surface(x,z-.27))/.54
  const grade=hypot(gx,gz),rise=dx*gx+dz*gz
  const hard=rise>.97&&!on,thin=clamp((r.altitude(z)-5364)/3485)
  const tired=state.energy<3,miss=on&&abs(off)>.41
  const engaged=walk&&(!hard||plant)&&!tired
  const power=(1-.26*thin)*(.74+.26*state.energy/100)
  const pace=(approach?.94:plant?1.44:2.37)*power/Math.sqrt(1+rise**2)
  const stride=engaged?pace*(plant?.92+.24*sin(clock*5):1):0
  const grip=tired?.55:plant?4.2:1.54-wind*.002
  const slip=grade>grip&&(!state.clip||walk)&&!on
  const pullingBack=state.clip&&(miss||abs(off)>1.56||y<h-.17)
  const foot=!miss&&y>h-.21&&y<h+1.67
  const support=foot||pullingBack
  let tx=dx*stride,tz=dz*stride
  if(slip){
   // Unbalanced gravity along the tangent once static grip breaks.
   const drift=9.81*(grade-grip)/((1+grade*grade)*2)
   tx-=gx*drift;tz-=gz*drift
  }
  if(z<.1&&tz<0)tz=0
  const push=wind*wind*.00035*sin(clock*.84)*(walk?1:.12)
  let ax=support?(tx-v.x)*10+push:push,az=support?(tz-v.z)*10:0
  let ay=support?9.81+clamp(114*(h+.91-y)+19*(gx*tx+gz*tz-v.y),-18,35):0
  // Model a short elastic tether between the harness and sliding ascender.
  if(state.clip){
   if(f<0&&!slip)state.anchor=z
   state.anchor=max(state.anchor,z)
   const rope=uz(state.anchor);rope.y+=.83
   const d=rope.subtract(p),len=d.length(),rest=approach?.32:1.45
   if(len>rest){
    const dir=d.scale(1/len)
    const force=clamp(172*(len-rest)-17*V.Dot(v,dir),0,75)
    ax+=dir.x*force;ay+=dir.y*force;az+=dir.z*force
   }
   if(miss){ax-=off*34;ay+=max(0,h+.85-y)*17}
  }
  body.applyImpulse(new V(ax,ay,az).scale(mass*dt),p)
  plugin.executeStep(dt,bodies)
  state.energy=clamp(state.energy+dt*(walk?-(.81+max(0,rise)*1.21+plant*.55+wind*.009)*(1+thin*.59):9-2.5*thin),0,100)
  Object.assign(state,{motion:hypot(v.x,v.z),hard,sliding:slip,taut:pullingBack||state.clip&&state.anchor-z>1.5,ladder:!!approach})
  if(!state.clip&&(miss||abs(off)>5.4||y<h-.25))state.fall+=dt
  else state.fall=0
  if(state.fall>.42||y<h-2.8||z< -2||abs(off)>8){
   reset(state.checkpoint);return 'fall'
  }
  if(p.z>=end-1&&!state.fall)return 'finish'
  const mark=Math.floor(p.z/40)*40
  if(mark>state.checkpoint&&!gap(mark)&&!state.fall){state.checkpoint=mark;return 'anchor'}
 }
 return {p,state,reset,tick,scatter,body}
}
