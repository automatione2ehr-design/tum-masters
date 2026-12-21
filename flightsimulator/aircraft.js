const V=BABYLON.Vector3,clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export const rad=Math.PI/180
export const runway={
 point:(u,v=0)=>new V(-16486+.8660254*u+.5*v,2820+.105*u,-37354+.5*u-.8660254*v),
 local:(x,z)=>[(x+16486)*.8660254+(z+37354)*.5,(x+16486)*.5-(z+37354)*.8660254]
}
export const lakes=[[-20193,-6083,320,715], [2422,-13762,820,315]]
export function weather(x,z,t){
 const front=Math.sin(.015*t+x/11800+.7*z/9000)
 return clamp((front-.34)*1.68,0,1)
}
export function aircraft(streaming=false){
 const pos=new V()
 let yaw,bank,pitch,rollRate,throttle,speed,clock,climb,stall,gear,onGround,storm,assist,gust
 function reset(x=-6650,z=-9340,heading=60,height=8430,mode=''){
  pos.set(x,height,z);yaw=heading*rad;bank=pitch=clock=rollRate=climb=gust=0
  throttle=.67;speed=141;stall=false;onGround=false;gear=0;assist=mode
  if(mode==='departure'){
   pos.copyFrom(runway.point(230));pos.y+=1.43
   yaw=240*rad;speed=0;throttle=1;onGround=true;gear=1;pitch=-.105
  }
  if(mode==='arrival'){
   pos.copyFrom(runway.point(-1760));pos.y=2988
   yaw=60*rad;speed=60;throttle=.27;gear=1;pitch=-.117
  }
  storm=weather(pos.x,pos.z,0)*clamp((pos.y-3450)/1200,0,1)
 }
 reset()
 function step(dt,keys,ground){
  clock+=dt
  const axis=(a,b,c,d)=>Number(keys.has(a)||keys.has(c))-Number(keys.has(b)||keys.has(d))
  const turn=axis('KeyD','KeyA','ArrowRight','ArrowLeft'),elevator=axis('KeyW','KeyS','ArrowUp','ArrowDown')
  const power=axis('ShiftLeft','Space','ShiftRight','KeyX')
  throttle=clamp(throttle+power*.42*dt,0,1)
  const [u,v]=runway.local(pos.x,pos.z),agl=pos.y-ground(pos.x,pos.z)
  const near=!streaming&&Math.abs(v)<120&&u>-2500&&u<300
  if(onGround){
   const landing=assist==='rollout'
   speed=Math.max(0,speed+dt*(landing?-5.4:5.35*throttle+1.04))
   const q=runway.point(u+speed*dt*(landing?1:-1),v)
   pos.copyFrom(q);pos.y+=1.43;climb=speed*(landing?.105:-.105)
   pitch=landing?.105:-.105
   if(landing)return speed<=0?'Landed at Lukla':u>260?'Runway overrun':undefined
   if(speed>55){onGround=false;pitch=.065;assist='rotate'}
   else if(u< -260)return 'Runway overrun'
   return
  }
  if(assist==='rotate'&&agl>95)assist='climb'
  if(assist==='climb'&&yaw>344*rad)assist='outbound'
  if((assist==='outbound'||assist==='climb')&&(turn||elevator||power||pos.y>4950))assist=''
  if(assist==='arrival'&&(turn||elevator||power))assist=''
  const landing=near&&Math.cos(yaw-60*rad)>.93&&speed<82
  gear=Number(landing||assist==='rotate'&&agl<50)
  rollRate+=((assist==='climb'&&bank<.76?1:turn)*1.06-rollRate)*Math.min(1,dt*3.9)
  bank=clamp(bank+(rollRate-(turn||assist==='climb'&&yaw<337*rad?0:bank*1.25))*dt,-1.12,1.12)
  storm=weather(pos.x,pos.z,clock)*clamp((pos.y-3450)/1200,0,1)
  const rho=Math.exp(-pos.y/9700)
  const margin=speed*speed*rho*Math.cos(bank)/(gear?1290:1880)
  stall=margin<1
  const sink=clamp((1-margin)*.86,0,.55)
  let target=elevator*.34-sink-.035*(1-Math.cos(bank))-Math.max(0,(pos.y-11300)/1700)
  if(assist==='rotate'&&!elevator)target=.136
  if(assist==='climb'||assist==='outbound')target=.195
  if(assist==='arrival')target=u< -265?-.117:-.045
  pitch+=clamp(target-pitch,-.25,.25)*dt*1.37
  yaw+=9.81*Math.tan(bank)*dt/Math.max(speed,53)
  const drag=.000132*speed*speed*rho+1.22/Math.max(.38,margin*.37)+gear*.32
  const thrust=throttle*5.7*Math.pow(rho,.57)
  speed=clamp(speed+dt*(thrust-drag-9.81*Math.sin(pitch)),42,235)
  if(assist==='arrival')speed=60
  const wind=7+2.2*Math.sin(clock*.13)+storm*7
  const slope=(ground(pos.x+95,pos.z)-ground(pos.x-95,pos.z))/190
  const vertical=clamp(slope,-1,1)*wind*.6*Math.exp(-Math.max(0,agl)/1200)
  gust=(.65*Math.sin(clock*1.7)+.43*Math.sin(clock*.57)+storm*2.3*Math.sin(clock*4.36))
  const drift=near||assist?0:1
  climb=speed*Math.sin(pitch)+(vertical+gust)*drift
  pos.x+=(speed*Math.cos(pitch)*Math.sin(yaw)+wind*drift)*dt
  pos.z+=(speed*Math.cos(pitch)*Math.cos(yaw)+1.7*drift)*dt
  pos.y+=climb*dt
  if(!streaming&&Math.max(Math.abs(pos.x),Math.abs(pos.z))>39600)return 'Chart boundary'
  if(landing&&u>=-263&&u<230&&Math.abs(v)<9&&pos.y<=2821.43+.105*u){
   if(Math.abs(bank)>.17||climb< -9||speed>68)return 'Hard landing'
   assist='rollout';onGround=true;throttle=0;bank=0;yaw=60*rad
   return
  }
  if(pos.y<ground(pos.x,pos.z)+1.1)return 'Terrain contact'
 }
 return {step,reset,pos,get state(){return {yaw,bank,pitch,throttle,speed,clock,climb,stall,gear,onGround,storm,assist,gust}}}
}
