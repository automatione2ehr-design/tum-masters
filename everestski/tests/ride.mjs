// node everestski/tests/ride.mjs : autopilot runs over many seeds.
import {course} from '../course.js'
import {ride,autopilot,GRABS} from '../ride.js'
const crashes={},seen={};let metres=0,seconds=0,gaps=[],airs=[],worst=0
for(let seed=1;seed<=30;seed++){
 const track=course(seed);let idle=0
 const r=ride(track,(k,d)=>{
  if(k==='score'){seen[d.text.replace(/\d+ CL/,'N CL')]=(seen[d.text.replace(/\d+ CL/,'N CL')]||0)+1;gaps.push(idle);idle=0}
  if(k==='launch')airs.push(d.time)
  if(k==='crash'){crashes[d.reason]=(crashes[d.reason]||0)+1;if(process.argv[2])console.log(seed,d.reason,r.s.p,track.zoneAt(r.s.p.z).b.id,'spin',r.s.spin.toFixed(2),'flip',r.s.flip.toFixed(2),track.features.filter(f=>Math.abs(f.z-r.s.p.z)<150).map(f=>f.type+(f.z-r.s.p.z|0)).join())}
 }),bot=autopilot(track,seed)
 while(r.s.time<240&&!r.s.crashed){
  const a=performance.now();r.step(1/60,bot(r.s));worst=Math.max(worst,performance.now()-a);idle+=1/60
  if(!Number.isFinite(r.s.p.x+r.s.p.y+r.s.v))throw Error('state '+seed)
 }
 metres+=r.s.p.z;seconds+=r.s.time;(globalThis.runs??=[]).push(r.s.time|0)
}
gaps.sort((a,b)=>a-b);airs.sort((a,b)=>a-b)
console.log(runs.join(" "));console.log({metres:metres|0,seconds:seconds|0,crashes,worst,scoreGap:{median:gaps[gaps.length>>1],p95:gaps[gaps.length*.95|0],max:gaps.at(-1)},air:{median:airs[airs.length>>1],p90:airs[airs.length*.9|0],max:airs.at(-1)}})
console.log(Object.entries(seen).sort((a,b)=>b[1]-a[1]).slice(0,25))
const median=[...runs].sort((a,b)=>a-b)[runs.length>>1];if(median<120||worst>40)throw Error('The autopilot no longer survives')
