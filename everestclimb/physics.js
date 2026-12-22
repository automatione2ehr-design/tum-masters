import {clamp} from './route.js?v=22'
import {conditions,supplies} from './expedition.js?v=22'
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
const resting=()=>({breath:0,down:0,flow:0,swing:9,lastHand:0,calm:0,breathMark:-1,pressed:false,bite:0,loadRight:.5,stumble:0,accelX:0,accelZ:0,tension:0,balance:0,arrest:false,hand:0,stroke:0,strike:false,motion:0,exhausted:false,plant:false,careful:false,grounded:true,dx:0,dz:0,rise:0,distance:0,strideLength:.7,phase:0,hard:false,ladder:false,sliding:false,taut:false,fall:0,edge:false,roam:false})
 const state={vitals:supplies(),output:1,drain:1,...resting(),clip:true,energy:100,anchor:0,checkpoint:0}
 function reset(z=0,fresh=false){
  if(fresh)state.vitals=supplies()
  const x=line(z)-(gap(z)?0:.48)
  teleport(pelvis,body,new V(x,(gap(z)?height(z)+.14:ground(x,z))+.91,z))
  // Returning to a marker never restores stamina.
  Object.assign(state,{...resting(),anchor:z,checkpoint:z,energy:fresh?100:state.energy,clip:true})
 }
 function fall(){
  const v=state.vitals
  v.gear=max(0,v.gear-12);v.damage=min(100,v.damage+14);v.warmth=max(0,v.warmth-10)
  state.energy=clamp(state.energy,30,70)
  reset(state.checkpoint);return 'fall'
 }
 reset()
 function ropework(off,leaving,grade,approach,engaged){
  if(approach||state.arrest||!state.grounded)return
  if(state.clip&&engaged&&abs(off)>1.25&&leaving>.45&&grade<1){state.clip=false;state.roam=true;return 'unclip'}
  if(state.roam&&!state.clip&&abs(off)<.95&&leaving<.2){state.clip=true;state.roam=false;state.anchor=p.z;return 'clip'}
 }
 function tick(dt,keys,yaw,wind,clock){
  const {x,y,z}=p
  // Consumption is balanced per metre climbed, so it follows the walking pace.
  conditions(r,state,z,wind,dt*.82)
  const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
  const f=axis('KeyW','KeyS'),s=axis('KeyD','KeyA'),walk=!!(s||f),careful=keys.has('ShiftLeft')||keys.has('ShiftRight')
  const off=x-line(z),on=gap(z),approach=on||abs(off)<1.3&&(gap(z+1.6)||gap(z-1.6))
  let dx=s*cos(yaw)+f*sin(yaw),dz=f*cos(yaw)-s*sin(yaw)
  const v=body.getLinearVelocity()
  // The ascender guides forward travel along the rope. Side steps are manual.
  // Turn well away from the rope to walk off it.
  if(state.clip&&f&&!s&&abs(dz)>(approach?.25:.6)&&!on){
   const sign=Math.sign(dz),ahead=approach?1.05:1.65
   const aim=(line(z+sign*ahead)-x-(approach?0:.49))/ahead
   // Allow the player to steer through turns, but follow the narrow ladder rails.
   const assist=approach?1:clamp(.42+abs(off+.49)*.6,.42,.96)
   dx=dx*(1-assist)+aim*assist;dz=dz*(1-assist)+sign*assist
  }
  const l=hypot(dx,dz)||1;dx/=l;dz/=l
  const surface=(x,z)=>gap(z)?height(z)+.14:ground(x,z)
  const h=surface(x,z)
  const gx=(surface(x+.27,z)-surface(x-.27,z))/.54
  const gz=(surface(x,z+.27)-surface(x,z-.27))/.54
  const grade=hypot(gx,gz),rise=dx*gx+dz*gz
  const hard=rise>(state.hard?.94:1.12)&&!approach,thin=clamp((r.altitude(z)-5364)/3485)
  const tired=state.energy<(state.exhausted?19:2.5),miss=on&&abs(off)>.41
  const hand=keys.has('KeyQ')?-1:keys.has('KeyC')?1:0
  // Alternate the picks in tempo to build flow. Repeating a side breaks it.
  state.swing+=dt;state.down=max(0,state.down-dt)
  const swung=!!hand&&state.hand!==hand
  if(swung){
   if(state.lastHand){
    const tempo=hand===-state.lastHand&&state.swing>.32&&state.swing<1.4
    state.flow=clamp(state.flow+(tempo?.2:-.3))
   }
   state.lastHand=hand;state.swing=0
  }else if(state.swing>1.6)state.flow=max(0,state.flow-dt*.4)
  const manual=!!hand||state.swing<1.1
  state.strike=!!hand&&(swung||state.stroke>=.9)
  state.stroke=state.strike||!hand?0:(state.stroke||0)+dt;state.hand=hand
  const arrest=keys.has('KeyF')&&!on
  const plant=(keys.has('Space')||walk&&manual||hand||arrest)&&!approach&&(!tired||arrest)
  const engaged=walk&&!arrest&&(!hard||plant)&&!tired&&!state.down
  const power=state.output*(1-.12*thin)*(.81+.19*state.energy/100)
  // A loaded climber's pace: about two steps a second, slower uphill.
  const speed=approach?.91:plant?(manual?.82+.66*state.flow+(hand?.16*cos(state.stroke*7):0):1.08):1.72/(1+.15*max(0,rise))
  const direction=f<0?.7:s?.81:1
  const downhill=1/(1+.29*max(0,-rise))
  const pace=speed*direction*power*downhill*(careful?.56:1)*(state.clip?1:1.15)/hypot(1,rise)
  // Transfer weight after each axe placement instead of pulsing on a wall clock.
  const stride=engaged?pace*(plant?1-.14*cos(state.phase-.5):1-.045*cos(state.phase*2)):0
  // Transfer the load between crampons over the stride. Sample the grade
  // under each sole separately, with less purchase when edging across ice.
  const ice=r.id===3||r.id===1
  const sway=engaged?.46*sin(state.phase):0
  const crossSlope=gx*cos(yaw)-gz*sin(yaw)
  state.loadRight=clamp(.5+sway-.08*crossSlope+.14*state.balance)
  const gripAt=side=>{
   if(approach)return 1
   const sx=x+side*.115*cos(yaw),sz=z-side*.115*sin(yaw)
   const pitch=(surface(sx+.10*sin(yaw),sz+.10*cos(yaw))-surface(sx-.10*sin(yaw),sz-.10*cos(yaw)))*5
   const edge=clamp(abs(crossSlope)*.38+abs(pitch)*.12)
   return (ice?.90:r.id===6?1.07:1.02)*(1-edge*(ice?.17:.09))
  }
  const traction=(gripAt(-1)*(1-state.loadRight)+gripAt(1)*state.loadRight)*(.71+.0029*state.vitals.gear)
  // Pick engagement builds with penetration. Release is slower under load.
  const seat=plant?(arrest?1:clamp(.78+.22*cos(hand?state.stroke*7:state.phase),.56,1)):0
  state.bite+=(seat-state.bite)*(1-exp(-dt*(arrest?46:plant?19:12)))
  const grip=arrest?6:tired?.73:plant?(2.95+1.7*state.bite)*traction:(1.54-wind*.002+(careful?.22:0))*traction
  state.breath+=dt*(1.74+thin*.85+(1-state.energy/100)*1.32+(engaged?.67:0))
  const slip=grade>grip&&(!state.clip||engaged)&&!on
  state.stumble+=((slip||state.down?1:state.taut?.68:0)-state.stumble)*(1-exp(-dt*9))
  const pullingBack=state.clip&&(miss||abs(off)>1.56||y<h-.17)
  const foot=!miss&&y>h-.21&&y<h+1.67
  const support=foot
  let tx=dx*stride,tz=dz*stride
  if(z<.1&&tz<0)tz=0
  // The sides of the stage get too steep to follow. Ease the climber to a
  // stop there, and walk them around rocks, ice and tents.
  let holdX=0,holdZ=0
  const over=abs(off)-r.reach(z),away=Math.sign(off)
  state.edge=over>-2
  if(over>-1.2&&tx*away>0)tx*=clamp(-over/1.2)
  if(over>0)holdX-=away*(min(over,2)*14+max(0,v.x*away)*8)
  for(const o of r.solids){
   const ex=x-o.x,ez=z-o.z
   if(abs(ex)>o.a+o.b+1||abs(ez)>o.a+o.b+1||y-.75>o.top)continue
   const a=o.a+.27,b=o.b+.27,lx=(ex*o.c-ez*o.s)/a,lz=(ex*o.s+ez*o.c)/b,q=hypot(lx,lz)
   if(q>1.12||q<1e-4)continue
   let nx=lx/a,nz=lz/b;const n=hypot(nx,nz);nx/=n;nz/=n
   const wx=nx*o.c+nz*o.s,wz=nz*o.c-nx*o.s,deep=(1-q)*q/n
   const into=tx*wx+tz*wz,hit=v.x*wx+v.z*wz
   if(into<0&&deep>-.06){tx-=wx*into;tz-=wz*into}
   if(deep>0){const push=min(deep,.5)*60+max(0,-hit)*18;holdX+=wx*push;holdZ+=wz*push}
  }
  state.balance=on?clamp(state.balance+dt*(.7*off+.00026*wind*wind*sin(clock*2.1)+.5*s-state.balance*(careful?4:1.75)),-1,1):0
  if(on)tx+=state.balance*.24
  if(arrest&&foot){tx=0;tz=0}
  const push=wind*wind*.00033*sin(clock*.84)*(engaged?(careful?.28:1):0)
  // Limit the horizontal force a planted boot can transmit. A pivot or
  // downhill stop takes longer on ice. A planted tool adds a third contact.
  const speedNow=hypot(v.x,v.z)
  const descent=max(0,-(gx*v.x+gz*v.z)/max(.1,speedNow))
  const braking=!engaged||tx*v.x+tz*v.z<0
  const purchase=traction*(plant?1+.23*state.bite:careful?1.1:1)/(1+.32*descent)
  const limit=arrest?24:approach?4.8:(braking?8.4:5.6)*purchase
  const gain=min(arrest?32:braking?16:9,limit/max(.001,hypot(tx-v.x,tz-v.z)))
  let ax=push,az=0
  if(support){
   ax+=(tx-v.x)*gain;az+=(tz-v.z)*gain
   if(slip){
    // Only steer across the fall line. Integrate the downslope component
    // of gravity minus kinetic friction as acceleration, not target speed.
    const along=(ax*gx+az*gz)/(grade*grade)
    const slide=9.81*(grade-.89*grip)/(grade*(1+grade*grade))
    ax-=gx*(along+slide);az-=gz*(along+slide)
   }
  }
  ax+=holdX;az+=holdZ
  const vertical=gx*v.x+gz*v.z
  const compression=engaged?.021*clamp(rise,0,1)+.009*(1+cos(2*state.phase)):0
  const ayTarget=121*(h+.91-compression-y)+22*(vertical-v.y)
  let ay=support?9.81+clamp(ayTarget,-18,35):0
  // On easy ground a climber who steps away from the rope unclips, and clips
  // back in on returning to it. Steep ice needs a deliberate E.
  const event=ropework(off,dx*away,grade,approach,engaged)
  // Model a short elastic tether between the harness and sliding ascender.
  state.tension=0
  if(state.clip){
   if(dz<-.1&&engaged&&!slip)state.anchor=z
   if(foot&&!slip)state.anchor=max(state.anchor,z)
   const rope=uz(state.anchor);rope.y+=.83
   const d=rope.subtract(p),len=d.length(),rest=approach?.88:1.45
   if(len>rest){
    const dir=d.scale(1/len)
    const force=clamp((135+60*min(1,len-rest))*(len-rest)-17*V.Dot(v,dir),0,75)
    state.tension=force*mass/1000
    ax+=dir.x*force;ay+=dir.y*force;az+=dir.z*force
   }
   // Hang on the tether until the player pulls back up.
   if((miss||y<h-.17)&&keys.has('Space')&&!tired){
    ax-=off*31+v.x*8;ay+=9.81+max(0,h+.96-y)*22-v.y*8
   }
  }
  body.applyImpulse(new V(ax,ay,az).scale(mass*dt),p)
  plugin.executeStep(dt,bodies)
  const travel=hypot(p.x-x,p.z-z),motion=travel/dt
  const grounded=foot&&!slip&&state.fall===0
  const moving=grounded&&(engaged||state.motion>.09)&&motion>.065
  const actualRise=motion>.065?(gx*(p.x-x)+gz*(p.z-z))/travel:rise
  state.accelX=clamp(((p.x-x)/dt-state.dx)/dt,-10,10)
  state.accelZ=clamp(((p.z-z)/dt-state.dz)/dt,-10,10)
  const distance=moving?travel*hypot(1,actualRise):0
  const stepLength=clamp(.745-.11*abs(rise)-(plant?.06+.07*clamp(rise-.6,0,1.6):0)-(careful?.15:0)-(s||f<0?.09:0),.32,.75)
  // On ladders place a foot every other rung.
  const length=on?V.Distance(uz(on[0]),uz(on[1])):0
  const strideLength=on?length/Math.ceil(length/.26)*(careful?1:2):stepLength
  const drain=(.70+max(0,rise)*.96*(1-.35*state.flow)+(plant?(manual?.55-.5*state.flow:.6):0)+wind*.009)*(1+thin*.59)*(state.clip?1:.88)
  // Resting breaths: press Space near the top of each inhale.
  const press=keys.has('Space')&&!state.pressed;state.pressed=keys.has('Space')
  state.calm*=exp(-dt*2.5)
  if(press&&!walk&&foot&&!approach&&state.energy<99){
   const cycle=Math.floor(state.breath/(2*Math.PI))
   const good=sin(state.breath)>.45&&cycle!==state.breathMark
   state.breathMark=cycle;state.calm=good?1:-1
   if(good){state.energy=min(100,state.energy+10);state.vitals.sickness=max(0,state.vitals.sickness-1.5)}
  }
  const change=(miss&&state.clip&&keys.has("Space"))?-6:tired?6:engaged?-drain*(careful?.45:1):walk?0:(11-2.5*thin)*state.output*(.4+.006*state.vitals.water)
  state.energy=clamp(state.energy+dt*change,0,100)
  Object.assign(state,{arrest,motion,grounded,distance,plant:plant&&moving,exhausted:tired,careful,
   strideLength,phase:state.phase+Math.PI*distance/strideLength,dx:(p.x-x)/dt,dz:(p.z-z)/dt,rise:actualRise,
   hard,sliding:slip,taut:pullingBack||state.clip&&state.anchor-z>1.5,ladder:!!approach&&abs(off)<1.3})
  if(!state.clip&&(miss||y<h-.25))state.fall+=dt
  else state.fall=0
  if(state.fall>.42||y<h-2.8||z< -2||abs(off)>r.reach(z)+7){
   return fall()
  }
  // Recovery runs earlier in the tick, so allow for one step of it.
  if(state.vitals.damage>=99.5||state.vitals.sickness>=99.5)return 'collapse'
  if(p.z>=end-1&&!state.fall)return 'finish'
  const mark=Math.floor(p.z/40)*40
  if(mark>state.checkpoint&&!gap(mark)&&!state.fall){state.checkpoint=mark;return 'anchor'}
  return event
 }
 return {p,state,reset,fall,tick,scatter,body}
}
