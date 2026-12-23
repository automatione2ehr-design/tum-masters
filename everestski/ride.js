// Skiing physics, tricks, scoring and the autopilot. No rendering in here.
import {clamp,smooth,mix} from './course.js'
const {sin,cos,abs,min,max,PI,atan,exp,hypot,round,sign}=Math,TAU=2*PI
export const GRABS=['','MUTE','TAIL GRAB','SPREAD EAGLE','DAFFY']
const G=11.6
export function ride(track,emit=()=>{}){
 const p={x:track.line(0),y:0,z:0},s={
  p,v:9,vx:0,vy:0,vz:9,yaw:0,lean:0,air:false,airTime:0,left:0,spin:0,spinV:0,flip:0,flipV:0,grab:0,grabTime:0,grabs:new Set(),
  charge:0,crouch:.2,land:0,rail:null,railTime:0,railYaw:0,crashed:false,reason:'',time:0,score:0,combo:1,comboTime:0,best:0,
  boost:0,drop:0,slide:null,near:0,pitch:0,roll:0,grounded:0,slope:-.4,top:0,tricks:0,launchY:0,wobble:0,big:false}
 p.y=track.at(p.x,p.z)
 let held=false
 const say=(kind,data={})=>emit(kind,data)
 function points(n,text,o={}){
  const gain=round(n*s.combo/10)*10
  s.score+=gain;say('score',{text,gain,combo:s.combo,...o})
  s.combo=min(12,s.combo+(o.step??1));s.comboTime=6.5
 }
 function crash(reason){
  if(s.crashed)return
  s.crashed=true;s.reason=reason;s.combo=1;say('crash',{reason,speed:hypot(s.vx,s.vy,s.vz)})
 }
 // Seconds until touchdown on the current arc.
 function flight(vy=s.vy){
  let y=p.y,x=p.x,z=p.z
  for(let t=0;t<6;t+=.08){
   vy-=G*.08;y+=vy*.08;x+=s.vx*.08;z+=s.vz*.08
   if(y<=track.at(x,z)&&t>.1)return t
  }
  return 6
 }
 function launch(vy,why,clear=0){
  // The big set pieces always carry a skier who hits the ramp.
  if(clear)while(flight(vy)*s.vz<clear&&vy<22)vy+=.4
  s.air=true;s.airTime=0;s.vy=vy;s.spin=s.flip=s.spinV=s.flipV=0;s.grab=0;s.grabTime=0;s.grabs.clear();s.launchY=p.y;s.rail=null
  s.left=s.total=flight();s.big=s.total>1.9
  if(s.total>.55)say('launch',{time:s.total,why})
 }
 function touchdown(h){
  const flipErr=abs(s.flip-TAU*round(s.flip/TAU)),spinErr=abs(s.spin-PI*round(s.spin/PI)),fall=p.y-h
  const flips=abs(round(s.flip/TAU)),half=abs(round(s.spin/PI)),front=s.flip>0
  const slam=s.slope*hypot(s.vx,s.vz)-s.vy
  p.y=h;s.air=false;s.land=clamp(slam/16,.15,1)
  if(s.airTime<.35){s.spin=s.flip=0;return}
  if(flipErr>1.05||spinErr>.95)return crash(flips||flipErr>1.05?'OVER-ROTATED':'CAUGHT AN EDGE')
  // Riding away backwards eases round to forwards over the next moment.
  s.yawBack=half%2?PI*sign(s.spin):0;s.spin=s.flip=0
  const clean=flipErr<.3&&spinErr<.3,parts=[]
  if(flips)parts.push((flips>1?['','','DOUBLE ','TRIPLE ','QUAD '][min(4,flips)]:'')+(front?'FRONTFLIP':'BACKFLIP'))
  if(half)parts.push(String(half*180))
  for(const g of s.grabs)parts.push(GRABS[g])
  const air=s.airTime,style=flips*900+half*260+s.grabs.size*250+s.grabTime*220
  if(parts.length||air>1.1){
   const text=parts.length?parts.join(' '):air>2?'HUGE AIR':'AIR'
   points((air*180+style)*(clean?1.35:1),text,{perfect:clean&&parts.length>0,air})
   if(parts.length){s.tricks++;s.boost=min(8,s.boost+(clean?6:3))}
  }
  if(!clean)s.wobble=1
  say('land',{slam:s.land,clean,air})
 }
 function step(dt,input){
  if(s.crashed)return
  s.time+=dt
  const curve=atan((track.line(p.z+6)-track.line(p.z-2))/8)
  const steer=clamp(input.steer||0,-1,1)
  s.boost=max(0,s.boost-dt*2.2);s.wobble=max(0,s.wobble-dt*1.8);s.land=max(0,s.land-dt*2.6)
  if(s.yawBack)s.yawBack=abs(s.yawBack)<.02?0:s.yawBack*exp(-dt*5)
  if((s.comboTime-=dt)<0&&s.combo>1){s.combo=1;say('combo')}
  // Momentum never dies: the hill always pulls back up to pace.
  const pace=28+min(9,p.z/900)+(input.tuck?7:0)+s.boost-(input.brake?14:0)-abs(steer)*3.5
  const k=1-exp(-dt*(s.v<pace?.95:.55))
  if(!s.air){
   s.v+=(pace-s.v)*k
   const want=curve+steer*.78
   const old=s.yaw;s.yaw+=(want-s.yaw)*(1-exp(-dt*4.4))
   const turn=(s.yaw-old)/max(dt,1e-4)
   s.lean+=(clamp(turn*s.v*.034+steer*.34,-.95,.95)-s.lean)*(1-exp(-dt*9))
   s.vx=s.v*sin(s.yaw);s.vz=s.v*cos(s.yaw)
  }else{
   // A light pull toward the line keeps big airs over the landing.
   const lx=track.lane(p.z+s.vz*max(.2,s.left))
   s.vx+=(clamp((lx-p.x)/max(.4,s.left),-14,14)-s.vx)*(1-exp(-dt*2.2))
   s.lean*=exp(-dt*3)
  }
  const x0=p.x,z0=p.z
  p.x+=s.vx*dt;p.z+=s.vz*dt
  const r=track.row(p.z),h=track.height(p.x,r),u=p.x-r.c,edge=abs(u)-r.w
  const cliffSide=(u<0?r.left:r.right)<0
  // Ease back from the edge. Holding the key can still take you over.
  if(edge>-3&&!s.air){const push=clamp((edge+3)/5)*(cliffSide?13:16);p.x-=sign(u)*push*dt*(edge>4?2.2:1)}
  s.top=max(s.top,s.v)
  if(s.rail){
   const q=s.rail,t=(p.z-q.z0)/(q.z1-q.z0)
   p.x+=(q.x-p.x)*(1-exp(-dt*16));p.y=mix(q.y0,q.y1,t);s.railTime+=dt;s.vx*=exp(-dt*8)
   s.railYaw+=((steer?sign(steer):1)*1.25-s.railYaw)*(1-exp(-dt*9))
   s.score+=round(dt*600);s.comboTime=max(s.comboTime,3)
   if(p.z>=q.z1){
    points(300+s.railTime*500,'LADDER GRIND');const y=p.y
    s.railYaw=0;launch(4.4+(q.y1-q.y0)/(q.z1-q.z0)*s.vz*.6,'rail');p.y=y
   }
  }else if(s.air){
   s.airTime+=dt;s.vy-=G*dt;p.y+=s.vy*dt;s.left=flight()
   // Release the keys and the skier squares up for the landing.
   const flipIn=input.flip||0,late=s.left<.34
   const spinGoal=steer*7.6,flipGoal=flipIn*6.1
   if(abs(steer)>.15)s.spinV+=(spinGoal-s.spinV)*(1-exp(-dt*7))
   else{const to=PI*round((s.spin+(late?0:s.spinV*.16))/PI),pull=late?20:9;s.spinV+=(clamp((to-s.spin)*pull,-9,9)-s.spinV)*(1-exp(-dt*13))}
   if(abs(flipIn)>.15)s.flipV+=(flipGoal-s.flipV)*(1-exp(-dt*7))
   else{const to=TAU*round((s.flip+s.flipV*.3)/TAU);s.flipV+=(clamp((to-s.flip)*(late?16:7),-9,9)-s.flipV)*(1-exp(-dt*12))}
   s.spin+=s.spinV*dt;s.flip+=s.flipV*dt
   s.grab=!late&&input.grab?input.grab:0
   if(s.grab){s.grabTime+=dt;if(s.grabTime>.18)s.grabs.add(s.grab)}
   for(const q of track.rails){
    const t=(p.z-q.z0)/(q.z1-q.z0);if(t<-.05||t>.9||abs(p.x-q.x)>1.15)continue
    const y=mix(q.y0,q.y1,t)
    if(s.vy<3&&p.y<y+.35&&p.y>y-1.1&&(s.airTime>.05)){s.rail=q;s.air=false;s.railTime=0;s.spin=s.flip=0;say('rail')}
   }
   if(!s.rail&&s.air&&p.y<=h&&r.hole<.4)touchdown(h)
  }else{
   // Compare the ground with a free fall that hugs small bumps.
   const slope=(h-p.y)/max(1e-3,hypot(p.x-x0,p.z-z0)),v=hypot(s.vx,s.vz),free=p.y+(s.slope*v-G*2.1*dt)*dt
   const lipDrop=free-h,calm=track.features.some(f=>(f.type==='slalom'||f.type==='lip')&&p.z>f.from-48&&p.z<f.to)
   const kick=r.list.some(f=>(f.type==='lip'||f.type==='cliff')&&p.z>f.from&&p.z<f.to+4)
   if(kick&&(lipDrop>.42||(lipDrop>.05&&slope<s.slope-.16))||!calm&&slope<s.slope-.2&&s.slope>-.36){
    p.y=p.y+s.slope*v*dt
    launch(s.slope*v+(s.charge>.1?1+2.2*s.charge:0),'lip',r.list.find(f=>f.clear&&p.z>f.z-2&&p.z<f.z+3&&abs(p.x-f.x)<f.w+.8)?.clear);s.charge=0
   }else{p.y=h;s.slope+=(slope-s.slope)*(1-exp(-dt*26))}
   if(!s.air){
    if(input.jump)s.charge=min(1,s.charge+dt*2.4)
    else if(held){launch(s.slope*v+4.4+3.2*s.charge,'ollie');s.charge=0}
   }
  }
  held=!!input.jump&&!s.air
  s.crouch+=((s.air?(s.grab?.85:abs(s.flipV)>2?.75:.3):max(input.tuck?.72:.24,s.charge*.85,s.land*.95))-s.crouch)*(1-exp(-dt*11))
  if(r.hole>.5&&p.y<r.ref-5)crash('INTO THE CREVASSE')
  if(cliffSide&&edge>17&&!s.air)crash('OFF THE RIDGE')
  s.over=cliffSide&&edge>3
  // Obstacles and close calls.
  for(const o of track.near(p.z,3,4)){
   if(!o.r||o.hit)continue
   const d=hypot(p.x-o.x,p.z-o.z)-o.r,dy=p.y-(o.y??(o.y=track.at(o.x,o.z)))
   if(d<.34&&dy<o.h*.85){o.hit=true;if(o.kind==='flag')continue;return crash(({tree:'HUGGED A TREE',tent:'CRASHED THE CAMP',climber:'JOINED THE QUEUE',serac:'ATE A SERAC'})[o.kind]||'FOUND A ROCK')}
   if(!o.seen&&!o.quiet&&o.z<p.z&&d<1.75&&dy<o.h){o.seen=true;s.near++;points(150+50*max(0,1.7-d),'CLOSE CALL',{step:.5,small:true});say('near',{side:sign(o.x-p.x)})}
  }
  if(s.air)for(const o of track.near(p.z,2,2))if(o.quiet&&!o.seen){o.seen=true;s.over_=(s.over_||0)+1}
  if(!s.air&&s.over_){if(s.over_>5)points(s.over_*90,s.lastJump==='camp'?'JUMPED THE CAMP':'JUMPED '+s.over_+' CLIMBERS',{hero:true});s.over_=0}
  // Avalanche: holds its distance at full pace and gains on anyone who brakes.
  for(const f of r.list){
   if(f.type==='avalanche'&&!f.done&&p.z>=f.z){f.done=true;s.slide={gap:75,t:0};say('avalanche')}
   if(f.type==='lip'&&p.z>f.from)s.lastJump=f.queue?'queue':f.camp?'camp':''
  }
  const a=s.slide
  if(a){
   a.t+=dt
   const press=a.t<8?clamp((a.gap-13)*.55,-8,30):-16
   a.gap-=(press+clamp(27-s.v,0,20)*1.15)*dt
   if(a.gap<=0)crash('BURIED')
   else if(a.t>8&&a.gap>95){s.slide=null;points(1500,'OUTRAN THE AVALANCHE',{hero:true})}
  }
  s.drop=-p.y
  track.extend(p.z+900);if(p.z%200<s.vz*dt)track.forget(p.z-260)
 }
 return {s,step,crash,flight}
}
// The autopilot rides the generated line and picks tricks that fit the air.
export function autopilot(track,seed=3){
 let plan=null,n=seed,grabAt=0
 return s=>{
  const {p}=s,o={steer:0,tuck:false,jump:false,flip:0,grab:0}
  if(!s.air||s.rail){
   plan=null
   const list=track.features.filter(f=>f.to>p.z-10&&f.from<p.z+75&&f.type!=='roll'),busy=list.length||track.near(p.z,0,60).some(q=>q.r>.3&&abs(q.x-p.x)<14)
   const calm=list.some(f=>f.type==='slalom'&&f.from<p.z+20),ahead=calm?4+s.v*.32:7+s.v*.42,z=p.z+ahead,weave=busy||p.z<20?0:5.5*sin(p.z/13.5)
   // Look down the current heading and shift the aim off anything in the way.
   let shift=0,close=1e9
   for(const q of track.near(p.z,0,46)){
    if(!q.r||q.kind==='flag'||q.quiet)continue
    const dz=q.z-p.z,path=mix(p.x+s.vx/s.vz*dz,track.lane(q.z),smooth(dz/40)),gap=path-q.x
    if(dz>.5&&dz<close&&abs(gap)<q.r+1.7){close=dz;shift=(gap<0?-1:1)*(q.r+2.3-abs(gap))*ahead/max(dz,8)}
   }
   const want=atan((track.lane(z)+weave+shift-p.x)/ahead),curve=atan((track.line(p.z+6)-track.line(p.z-2))/8)
   o.steer=clamp((want-curve)/.78,-1,1)*(s.rail?0:1)
   const lip=track.features.find(f=>f.type==='lip'&&f.z>p.z&&f.z<p.z+16)
   o.jump=!!lip;o.tuck=!busy&&!weave||!!s.slide
   return o
  }
  if(!plan){
   if(s.airTime<.12)return o
   const t=s.left;n++
   const room=t-.55,kind=n%4
   plan={flips:0,spin:0,grab:0,dir:n%2?1:-1,way:n%3?-1:1}
   if(room>.95)plan.flips=room>2.15?2:1
   if(room>.5&&(kind===1||room<=.95))plan.spin=min(3,Math.floor((room-.05)*7/PI)),plan.flips=0
   if(kind===3&&room>1.5)plan.spin=2,plan.flips=1
   if(room>.6)plan.grab=1+n%4
  }
  if(plan.flips&&abs(s.flip)<plan.flips*TAU-2.2)o.flip=plan.way
  if(plan.spin&&abs(s.spin)<plan.spin*PI-1.25)o.steer=plan.dir
  if(plan.grab&&s.airTime>.3&&s.left>.5&&(!plan.flips||plan.grab<3))o.grab=plan.grab
  return o
 }
}
