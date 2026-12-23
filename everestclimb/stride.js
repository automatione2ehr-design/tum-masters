import {capture} from './capture.js?v=26'
import {clamp} from './route.js?v=26'
import {step} from './audio.js?v=26'
const {sin,cos,atan,hypot,abs,PI,floor,exp,min,max}=Math
// The support boot stays in world space. Only the swing boot moves to
// the next contact. The exact same contact drives sound and the imprint.
export function stride(r,kit,fx,sim){
 const {p,state:s}=sim
 let phase=0,weight=0,axeBlend=0,skid=0,front=0,facing=0
 // Visual channels only. Follow the fixed-step gait without feeding any
 // animated pose back into Havok, route progress or grip calculations.
 const motion={hits:0}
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
  const brace=follow('brace',s.arrest?1:0,12)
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
 const STANCE=.6,feet=kit.boots.map((boot,i)=>({boot,side:i?1:-1,contact:null}))
 const smooth=t=>{t=clamp(t);return t*t*(3-2*t)}
 function sole(x,z){
  return r.gap(z)?r.height(z)+.17:r.ground(x,z)+.022
 }
 function reset(){
  neutral()
  phase=s.phase;weight=axeBlend=skid=0
  Object.assign(motion,{weight:0,phase,hit:0,hits:motion.hits||0})
  for(const f of feet){f.contact=null;f.air=f.skip=false;f.step=1;Object.assign(f.boot,{free:0,toe:0})}
 }
 // Place a boot from the spot under its sole. The heel, ball or front points
 // stay on that spot while the rest of the boot rolls around it.
 function place(f,c,yaw,point,roll,free){
  const q=f.boot,fx=sin(yaw),fz=cos(yaw)
  const grade=(sole(c.x+fx*.16,c.z+fz*.16)-sole(c.x-fx*.14,c.z-fz*.14))/.30
  const lay=-atan(clamp(grade,-1.6,1.9)),base=lay*(1-point)-.12*point,angle=base+roll
  const pivot=roll>0?.08:-.13
  // Along the boot: horizontal cosine, vertical minus sine.
  const h=.165*point*(cos(lay)-cos(base))*1+pivot*(cos(base)-cos(angle))
  const v=.165*point*(sin(base)-sin(lay))+pivot*(sin(angle)-sin(base))
  q.position.set(c.x+fx*h,c.y+v,c.z+fz*h)
  q.rotation.set(angle,yaw,0)
  q.toe=roll>0?-min(.42,roll*.62):0;q.free=free
 }
 // Swing: knee drives the boot up early, the toes clear, the heel reaches.
 function fly(f,goal,t,travel,height,along){
  const a=f.from,x=a.x+(goal.x-a.x)*travel,z=a.z+(goal.z-a.z)*travel
  // Rise ahead of any ledge or rung on the way instead of popping over it.
  let over=max(0,sole(x,z)-a.y-(goal.y-a.y)*travel)
  for(let k=1;k<8;k++){
   const w=k/8,near=smooth(1-abs(travel-w)/.6)
   if(near>0)over=max(over,near*(sole(a.x+(goal.x-a.x)*w,a.z+(goal.z-a.z)*w)-a.y-(goal.y-a.y)*w))
  }
  const base=a.y+(goal.y-a.y)*travel+over
  // Clear the slope square to its face, so the boot swings out and not up.
  const lift=height*sin(PI*Math.pow(t,.78)),steep=front*s.rise/hypot(1,s.rise)
  const y=base+lift*(1-.5*steep)
  const heading=a.yaw+Math.atan2(sin(goal.yaw-a.yaw),cos(goal.yaw-a.yaw))*smooth(t*1.2)
  f.roll=a.roll*(1-smooth(t/.55))+along*(1-front)*(.30*(1-.8*clamp(-1.6*s.rise))*sin(PI*min(1,t/.6))*(t<.6?1:0)-.13*smooth((t-.55)/.45))
  f.now={x:x-sin(heading)*lift*steep,y,z:z-cos(heading)*lift*steep,yaw:heading}
  place(f,f.now,heading,front,f.roll,1)
  f.contact={x,y:sole(x,z),z,yaw:heading}
 }
 function bite(side,x,z){
  if(r.gap(z))return
  step('axe',side);fx.print(x,z,facing,true)
  sim.scatter(new BABYLON.Vector3(x,r.ground(x,z),z))
 }
 function update(dt,yaw){
  const was=phase;phase=s.phase;facing=yaw
  motion.grade+=(s.rise-motion.grade)*(1-exp(-dt*9))
  const sample=capture(phase,motion.grade)
  const walking=s.distance>0
  weight+=((walking?1:0)-weight)*(1-exp(-dt*(walking?9:7)))
  axeBlend+=((s.plant?1:0)-axeBlend)*(1-exp(-dt*11))
  const actual=hypot(s.dx,s.dz)||1
  const ux=s.dx/actual,uz=s.dz/actual,flat=1/hypot(1,s.rise),along=ux*sin(yaw)+uz*cos(yaw)
  const effort=(s.careful?.6:1)*clamp(.83+s.motion*.1-s.rise*.12,.7,1.2)
  // Kick the front points in once the ground is too steep to stand flat.
  const wall=s.rise*Math.sign(along||1)
  front+=(smooth((wall-(s.plant?.55:.85))/.3)*(s.ladder?0:1)-front)*(1-exp(-dt*(walking?6:0)))
  for(const [i,f] of feet.entries()){
   const {side}=f,width=(s.ladder?.11:.10+.03*front)*side
   const out=side*(s.ladder?.02:.11-.07*front)
   // Fraction of the two-step cycle since this foot last landed.
   const u=((phase/(2*PI)+(i?0:.5))%1+1)%1
   const spot=ahead=>{
    let x=p.x+ux*ahead+cos(yaw)*width,z=p.z+uz*ahead-sin(yaw)*width
    const span=r.gap(z)
    if(span&&s.grounded){
     const [a,b]=span,len=hypot(b-a,r.line(b)-r.line(a),r.height(b)-r.height(a))
     const n=Math.ceil(len/.26)
     z=a+Math.round((z-a)*n/(b-a))*(b-a)/n
     x=r.line(z)+side*.11
    }
    return {x,y:sole(x,z),z,yaw:yaw+out}
   }
   const stand=()=>{
    const fore=(i?-.06:.08)*(s.ladder?0:1)
    const x=p.x+cos(yaw)*width*1.12+sin(yaw)*fore,z=p.z-sin(yaw)*width*1.12+cos(yaw)*fore
    return {x,y:sole(x,z),z,yaw:yaw+out*1.6}
   }
   const land=(c,force)=>{
    f.contact=c;f.air=false;f.step=1;f.roll=force>.5?-.13*along*(1-front):0
    const type=r.gap(c.z)?'ladder':r.id===6?'rock':r.id===1||r.id===3?'ice':'snow'
    step(type,side,effort*force)
    if(type==='snow'||type==='ice')fx.print(c.x,c.z,c.yaw,false)
   }
   const lift=()=>{f.from={...f.contact,roll:f.roll||0};f.air=true}
   if(!f.contact)f.contact=stand()
   const reach=motion.reach=.50+(.14*clamp(s.rise)-.30*clamp(-s.rise))*(1-front)-.24*front
   const s0=(u-STANCE)/(1-STANCE),stepping=f.air&&f.step<1
   // Too late in the swing to start one cleanly: stay planted this cycle.
   if(s0<=0)f.skip=false
   else if(walking&&s0>.55&&!f.air)f.skip=true
   if(walking&&!(stepping&&(s0<=0||s0>.55))){
    if(s0>0&&!f.skip){
     if(!f.air||f.step<1){
      if(!f.air)lift()
      else f.from={...f.now,roll:f.roll}
      f.start=s0;f.step=1;f.goal=null
     }
     const t=clamp((s0-f.start)/max(.05,1-f.start)),done=min(1,t/.94),travel=.3*done+.7*smooth(done)
     // Commit to a foothold on the way down, never switch in the air.
     const goal=f.goal=f.goal&&t>(s.ladder?.35:.6)?f.goal:spot(((1-u)*2*s.strideLength+reach*s.strideLength)*flat)
     fly(f,goal,t,travel,(s.careful?.045:.06)+(s.rise>0?.06*min(1,s.rise)*(1-.6*front):.02*-s.rise)+(s.ladder?.02:0),along)
     continue
    }
    if(f.air)land(f.goal||spot(reach*s.strideLength*flat),1)
    // Roll from a heel strike to flat, then up onto the toes to push off.
    const strike=-.13*(1-smooth(u/.10)),push=.66*smooth((u-.36)/(STANCE-.36))**1.4
    const want=(strike+push*(1-.8*clamp(-1.6*s.rise)))*along*(1-front)*(s.ladder?.4:1)*weight
    f.roll=(f.roll||0)+(want-(f.roll||0))*(1-exp(-dt*28))
    place(f,f.contact,f.contact.yaw,front,f.roll,smooth((u-.44)/(STANCE-.44)))
   }else{
    // Standing: finish the step in progress, then shuffle one foot at a time
    // whenever the hips have turned or drifted off it.
    const goal=walking?spot(.25*s.strideLength*flat):stand(),c=f.contact,other=feet[1-i]
    if(f.air&&f.step>=1){f.from={...f.now,roll:f.roll};f.step=0}
    const turnBy=Math.atan2(sin(goal.yaw-c.yaw),cos(goal.yaw-c.yaw))
    if(!f.air&&!other.air&&(hypot(goal.x-c.x,goal.z-c.z)>(s.grounded?.17:.4)||abs(turnBy)>.42)){lift();f.step=0}
    if(f.air){
     f.step=min(1,f.step+dt/.34);f.goal=goal
     if(f.step>=1){land(goal,.42);place(f,goal,goal.yaw,front,0,0)}
     else fly(f,goal,f.step,smooth(f.step),.05+.04*abs(s.rise),0)
    }else{
     f.roll=(f.roll||0)*exp(-dt*14)
     place(f,c,c.yaw,front,f.roll,0)
    }
   }
  }
  Object.assign(motion,{weight,phase})
  skid-=dt
  if(s.sliding&&s.motion>.22&&skid<=0){step('skid',0,.66);skid=.36}
  const manual=s.hand!==0
  // Assisted climbing alternates tools, each with the opposite foot.
  const beat=floor((phase-1.2)/PI)
  if(s.plant&&(manual?s.strike:beat>floor((was-1.2)/PI))){
   const side=s.hand||(beat%2?-1:1)
   motion.hit=side;motion.hits++
   if(!motion.seen)bite(side,p.x+ux*.68+cos(yaw)*.17*side,p.z+uz*.68-sin(yaw)*.17*side)
  }
  // The drawn climber reports when a pick reaches the snow, so the sound and
  // the chips arrive with it.
  if(motion.landed){const {side,x,z}=motion.landed;motion.landed=null;bite(side,x,z)}
  return animate(dt,yaw,sample)
 }
 return {reset,update,motion}
}
