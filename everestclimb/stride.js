import {capture} from './capture.js?v=17'
import {clamp} from './route.js?v=17'
import {step} from './audio.js?v=17'
const {sin,cos,atan,hypot,abs,PI,floor,exp}=Math
// The support boot stays in world space. Only the swing boot moves to
// the next contact. The exact same contact drives sound and the imprint.
export function stride(r,kit,fx,sim){
 const {p,state:s}=sim
 let phase=0,weight=0,axeBlend=0,skid=0
 // Visual channels only. Follow the fixed-step gait without feeding any
 // animated pose back into Havok, route progress or grip calculations.
 const motion={}
 function neutral(){
  Object.assign(motion,{transfer:0,flex:0,grade:0,lean:0,twist:0,brace:0,right:0,left:0})
 }
 neutral()
 function animate(dt,yaw,sample){
  const follow=(key,value,rate)=>motion[key]+=(value-motion[key])*(1-exp(-rate*dt))
  const [lateralHip,heave,pelvis,shoulders,leftArm,rightArm]=sample
  const swing=weight*sin(phase),lift=swing*sin(phase)
  const slope=clamp(s.rise*.62,0,1),effort=1-s.energy/100
  const vertical=clamp((s.rise-.75)*1.4)
  const brace=follow('brace',s.arrest||s.taut?1:0,12)
  const pull=axeBlend*cos(phase-1.2)
  const surge=s.accelX*sin(yaw)+s.accelZ*cos(yaw)
  const lateral=s.accelX*cos(yaw)-s.accelZ*sin(yaw)
  follow('transfer',.003*lateral+.022*(s.loadRight-.5)+weight*lateralHip*(s.ladder?.016:.032)+s.balance*.031,17)
  follow('flex',.067*s.stumble+.017*weight+.045*slope+.09*brace+.013*effort-.018*heave*weight,13)
  follow('lean',.075*s.stumble+.009*sin(s.breath)+.013*surge+.044+.15*slope+.12*brace+.035*s.bite+.05*effort+.028*pull,10)
  follow('twist',weight*(.036*pelvis+.075*shoulders)+.048*pull,15)
  const stroke=cos(s.stroke*7)
  const right=follow('right',s.hand===1?stroke:s.hand?0:pull,23)
  const left=follow('left',s.hand===-1?stroke:0,23)
  const bob=weight*cos(phase),spread=weight*(s.ladder?.047:0)
  function reach(tool,side,drive){
   const arc=Math.max(0,drive)
   const extension=weight*(side>0?rightArm:leftArm)
   const lock=s.bite*arc*(1-brace)
   // Hold a high pick nearer the centreline and carry the shoulders
   // through the contact. Manual strokes still control tool placement.
   tool.position.set(side*(.333+spread-.095*drive-.044*brace-.043*lock)+.02*swing,
    -.272+.021*side*bob+.106*drive+.04*arc*arc-.05*brace+.085*vertical*extension+.055*lock,
    .505+.096*(1-vertical)*extension+.106*drive+.045*brace-.059*lock)
   tool.rotation.set(.28+.76*drive+.31*brace+.052*side*bob,
    -.15*side+.065*swing,side*(.2+.1*drive)+.05*swing)
  }
  reach(kit.axe,1,right)
  reach(kit.second,-1,left)
  kit.left.position.set(-.34-spread+.015*swing,-.322-.025*bob-.06*pull-.04*brace+.115*vertical*weight*leftArm,.56-.077*pull+.09*weight*leftArm)
  kit.left.rotation.set(.4-.34*pull-.06*bob,.17-.04*swing,-.25+.08*swing)
  return {swing,lift,pull}
 }
 function sole(x,z){
  return r.gap(z)?r.height(z)+.17:r.ground(x,z)+.022
 }
 function reset(){
  neutral()
  phase=s.phase;weight=axeBlend=skid=0
  for(const boot of kit.boots){boot.contact=null;boot.settling=false;boot.oriented=false}
 }
 function update(dt,yaw){
  const was=phase;phase=s.phase
  motion.grade+=(s.rise-motion.grade)*(1-exp(-dt*9))
  const sample=capture(phase,motion.grade)
  const walking=s.distance>0
  weight+=((walking?1:0)-weight)*(1-exp(-dt*12))
  axeBlend+=((s.plant?1:0)-axeBlend)*(1-exp(-dt*11))
  const actual=hypot(s.dx,s.dz)||1
  const ux=s.dx/actual,uz=s.dz/actual
  const effort=(s.careful?.6:1)*clamp(.83+s.motion*.1-s.rise*.12,.7,1.2)
  const cycle=floor(phase/PI),land=cycle>floor(was/PI)&&walking
  const progress=phase/PI-cycle
  for(const [index,boot] of kit.boots.entries()){
   const side=index?1:-1
   const swing=index===cycle%2
   const strike=land&&!swing
   let x=p.x+cos(yaw)*side*.115,z=p.z-sin(yaw)*side*.115
   if(!boot.contact||!walking||strike||swing){
    const ahead=walking?.48*s.strideLength/hypot(1,s.rise):.105
    x+=walking?ux*ahead:sin(yaw)*ahead;z+=walking?uz*ahead:cos(yaw)*ahead
    const span=r.gap(z)
    if(span&&s.grounded){
     const [a,b]=span,len=hypot(b-a,r.line(b)-r.line(a),r.height(b)-r.height(a))
     const n=Math.ceil(len/.26)
     z=a+Math.round((z-a)*n/(b-a))*(b-a)/n
     x=r.line(z)+side*.11
    }
    const y=sole(x,z)
    if(!boot.contact||strike){
     boot.contact={x,y,z};boot.settling=false
     if(strike){
      const type=span?'ladder':r.id===6?'rock':r.id===1||r.id===3?'ice':'snow'
      step(type,side,effort)
      if(type==='snow'||type==='ice')fx.print(x,z,yaw,false)
     }
    }else if(!walking){
     // Finish lowering the raised boot from its last visible position.
     // Leave the weighted foot planted unless the hips turn out of reach.
     const c=boot.contact,q=boot.position
     if(swing&&!boot.settling){
      c.x=q.x;c.y=q.y;c.z=q.z;boot.settling=true
     }
     if(swing||hypot(c.x-x,c.z-z)>.27||!s.grounded){
      const d=1-exp(-dt*12)
      c.x+=(x-c.x)*d;c.z+=(z-c.z)*d
      c.y+=(sole(c.x,c.z)-c.y)*(1-exp(-dt*21))
     }
    }
    if(walking&&swing){
     const c=boot.contact,u=progress*progress*(3-2*progress)
     boot.settling=false
     x=c.x+(x-c.x)*u;z=c.z+(z-c.z)*u
     const knee=sample[6+index]
     const lift=(s.careful?.05:.082)+.054*abs(s.rise)+.024*knee
     const clearance=lift*sin(progress*PI)*weight
     const targetY=Math.max(sole(x,z),c.y+(y-c.y)*u)+clearance
     const ease=clamp(.16+weight)
     boot.position.set(boot.position.x+(x-boot.position.x)*ease,
      boot.position.y+(targetY-boot.position.y)*ease,boot.position.z+(z-boot.position.z)*ease)
    }
   }
   if(!walking||!swing){
    const c=boot.contact
    // Keep the support sole fixed through a turn. Pivot during swing.
    boot.position.set(c.x,c.y,c.z)
   }
   const target=yaw+side*(s.ladder?.015:.085)
   const delta=target-boot.rotation.y
   if(!boot.oriented||strike)boot.rotation.y=target
   else if(swing||!walking)boot.rotation.y+=Math.atan2(sin(delta),cos(delta))*(1-exp(-dt*17))
   boot.oriented=true
   const q=boot.position,dx=sin(boot.rotation.y)*.16,dz=cos(boot.rotation.y)*.16
   const angle=-atan((sole(q.x+dx,q.z+dz)-sole(q.x-dx,q.z-dz))/.32)
   const roll=swing?weight*sin(progress*PI):0
   boot.rotation.x+=(angle+.22*roll*cos(progress*PI)-boot.rotation.x)*(1-exp(-dt*25))
   boot.rotation.z=side*.08*roll
  }
  skid-=dt
  if(s.sliding&&s.motion>.22&&skid<=0){step('skid',0,.66);skid=.36}
  // One strike per pair of climbing steps, just before weight transfer.
  const manual=s.hand!==0
  if(s.plant&&(manual?s.strike:floor((phase-1.2)/(2*PI))>floor((was-1.2)/(2*PI)))){
   const side=s.hand||1
   const x=p.x+ux*.68+cos(yaw)*.17*side,z=p.z+uz*.68-sin(yaw)*.17*side
   if(!r.gap(z)){
    step('axe',side)
    fx.print(x,z,yaw,true)
    sim.scatter(new BABYLON.Vector3(x,r.ground(x,z),z))
   }
  }
  return animate(dt,yaw,sample)
 }
 return {reset,update,motion}
}
