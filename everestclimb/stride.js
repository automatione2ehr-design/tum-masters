import {clamp} from './route.js?v=5'
import {step} from './audio.js?v=5'
const {sin,cos,atan,hypot,abs,PI,floor,exp}=Math
// The support boot stays in world space. Only the swing boot moves to
// the next contact. The exact same contact drives sound and the imprint.
export function stride(r,kit,fx,sim){
 const {p,state:s}=sim
 let phase=0,weight=0,axeBlend=0,skid=0
 function sole(x,z){
  return r.gap(z)?r.height(z)+.17:r.ground(x,z)+.022
 }
 function reset(){
  phase=s.phase;weight=axeBlend=skid=0
  for(const boot of kit.boots)boot.contact=null
 }
 function update(dt,yaw){
  const was=phase;phase=s.phase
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
     boot.contact={x,y,z}
     if(strike){
      const type=span?'ladder':r.id===6?'rock':r.id===1||r.id===3?'ice':'snow'
      step(type,side,effort)
      if(type==='snow'||type==='ice')fx.print(x,z,yaw,false)
     }
    }else if(!walking){
     const c=boot.contact,d=1-exp(-dt*14)
     c.x+=(x-c.x)*d;c.y+=(y-c.y)*d;c.z+=(z-c.z)*d
    }
    if(walking&&swing){
     const c=boot.contact,u=progress*progress*(3-2*progress)
     x=c.x+(x-c.x)*u;z=c.z+(z-c.z)*u
     const lift=(s.careful?.055:.10)+.035*abs(s.rise)
     boot.position.set(x,Math.max(sole(x,z),c.y+(y-c.y)*u)+lift*sin(progress*PI),z)
    }
   }
   if(!walking||!swing){
    const c=boot.contact
    boot.position.set(c.x,c.y,c.z)
   }
   const q=boot.position,dx=sin(yaw)*.16,dz=cos(yaw)*.16
   const angle=-atan((sole(q.x+dx,q.z+dz)-sole(q.x-dx,q.z-dz))/.32)
   boot.rotation.set(angle+(swing?.13*weight*sin(progress*PI):0),yaw,0)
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
  return {swing:weight*sin(phase),lift:weight*sin(phase)**2,pull:axeBlend*cos(phase-1.2),weight}
 }
 return {reset,update}
}
