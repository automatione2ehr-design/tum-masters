import {clamp} from './route.js?v=20'
const {abs,hypot,min,max}=Math
// Pure event director. It reads the climber's fixed-step state and reports
// what happened. Rendering, sound and messages live elsewhere.
export function hazards(r,state,rate=1,random=Math.random){
 const id=r.id,has=(...ids)=>ids.includes(id)
 const wait=(a,b)=>(a+random()*(b-a))/rate
 const timer={slide:wait(34,60),rock:wait(14,26),white:wait(28,55)}
 const out={slide:null,rocks:[],white:0,gust:0,shake:0}
 let white=null,crossing=null,broken=false
 // A rope turns a deadly event into an expensive one.
 function hit(cost,events,sweep=true){
  if(sweep&&!state.clip){events.push('fall');return}
  const v=state.vitals
  state.energy=max(0,state.energy-cost)
  v.damage=clamp(v.damage+cost*.45,0,100);v.warmth=clamp(v.warmth-cost*.4,0,100)
  state.down=1.5;state.flow=0;events.push('hit')
 }
 function reset(){
  out.slide=null;out.rocks.length=0;white=null;out.white=out.gust=0;crossing=null
  timer.slide=max(timer.slide,18);timer.rock=max(timer.rock,7);timer.white=max(timer.white,14)
 }
 function update(dt,p){
  const events=[],s=state,clear=!s.ladder&&p.z>14&&p.z<r.end-12
  out.shake*=Math.exp(-dt*2.6)
  // Avalanche: a long rumble, then a powder front from above.
  if(has(1,2,3)){
   if(out.slide){
    const a=out.slide,was=a.t
    a.t+=dt;a.front=p.z+(1-a.t/a.warn)*70
    out.shake=max(out.shake,.25+.75*clamp(a.t/a.warn))
    if(was<a.warn&&a.t>=a.warn){
     if(s.arrest&&s.clip)events.push('braced')
     else if(s.arrest)hit(28,events,false)
     else hit(42,events)
    }
    if(a.t>a.warn+3)out.slide=null
   }else if(clear&&!out.rocks.length&&(timer.slide-=dt)<=0){
    timer.slide=wait(75,125);out.slide={t:0,warn:5.5,front:p.z+70,side:random()<.5?-1:1};events.push('avalanche')
   }
  }
  // Falling ice and rock land ahead of the climber, so stopping is always safe.
  if(has(1,3,6)){
   if(clear&&!out.slide&&(timer.rock-=dt)<=0){
    timer.rock=wait(20,38)
    const lead=1.8,pace=hypot(s.dx,s.dz),far=max(1.25,pace*lead)
    const ux=pace>.1?s.dx/pace:0,uz=pace>.1?s.dz/pace:1,x=p.x+ux*far,z=p.z+uz*far
    out.rocks.push({t:0,fall:max(lead,min(3,far/max(.4,pace))),x,z,y:r.ground(x,z),size:.3+random()*.22});events.push('rock')
   }
   for(const k of out.rocks){
    const was=k.t;k.t+=dt
    if(was<k.fall&&k.t>=k.fall){
     events.push('land');out.shake=max(out.shake,.5)
     if(hypot(p.x-k.x,p.z-k.z)<.85)hit(24,events,false)
    }
   }
   while(out.rocks[0]?.t>3.2)out.rocks.shift()
  }
  // Whiteouts bring gusts. Crouch behind the axe or shorten each step.
  if(has(4,5,6,7)){
   if(white){
    white.t+=dt
    out.white=clamp(min(white.t/3,(26-white.t)/4))
    const beat=white.t-white.next
    out.gust=clamp(1-abs(beat)/1.1)
    if(!white.warned&&beat>-2.4){white.warned=true;events.push('gust')}
    if(beat>=0){
     if(!s.arrest&&!s.careful)hit(20,events)
     white.next+=8;white.warned=false
    }
    if(white.t>26){white=null;out.white=out.gust=0;timer.white=wait(60,100)}
   }else if(clear&&(timer.white-=dt)<=0){white={t:0,next:7,warned:false};events.push('whiteout')}
  }
  // One rung may shift on each crossing. Short steps absorb the lurch.
  const span=r.gap(p.z)
  if(!span)crossing=null
  else if(crossing!==span[0]){crossing=span[0];broken=random()>.7*rate}
  if(span&&!broken&&p.z>(span[0]+span[1])*.5){
   broken=true;out.shake=max(out.shake,.6)
   s.balance=clamp(s.balance+(random()<.5?-1:1)*(s.careful?.25:.9),-1,1);events.push('rung')
  }
  return events
 }
 return {update,reset,out}
}
