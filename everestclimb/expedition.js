import {clamp} from './route.js'
const {sin,cos,PI,max,min}=Math
export function supplies(){
 return {water:100,oxygen:100,warmth:100,gear:100,sickness:0,spare:1,drinks:3,repairs:2,damage:0}
}
// Time and consumption are compressed to the length of each playable leg.
export function conditions(r,s,z,wind,dt){
 const v=s.vitals,thin=clamp((r.altitude(z)-6000)/2700)
 const effort=s.motion>.08?(s.plant?1.6:1):0
 const gas=v.oxygen>0&&thin>.38
 const change=(key,n)=>v[key]=clamp(v[key]+n*dt,0,100)
 change('water',-.075-.18*effort)
 if(gas)change('oxygen',-thin*(.12+.19*effort))
 change('warmth',.16+effort*.115-wind*.0052-thin*.17)
 change('sickness',thin*(gas?.036:.24)*effort+(v.water<20?.18:0)-(effort?0:.68))
 change('gear',-(s.sliding?.8:0)-(s.taut?.44:0)-(s.plant?.042:0))
 change('damage',v.warmth<12?.42:-.18)
 s.output=clamp(1-.19*thin*(gas?.21:1)-.003*v.sickness-.002*v.damage-.002*max(0,50-v.water),.38,1)
}
export function use(v,code){
 if(code==='KeyH'){
  if(!v.drinks)return 'Flask empty · resupply at a camp'
  if(v.water>94)return 'Already hydrated'
  v.drinks--;v.water=min(100,v.water+38);return 'Drank water · '+v.drinks+' left'
 }
 if(code==='KeyK'){
  if(!v.repairs)return 'Repair kit empty'
  if(v.gear>98)return 'Crampons in good condition'
  v.repairs--;v.gear=min(100,v.gear+45);return 'Crampons repaired'
 }
 if(code==='KeyB'){
  if(v.oxygen>=85)return 'Cylinder still full'
  if(!v.spare)return 'No spare cylinder'
  v.spare--;v.oxygen=100;return 'Cylinder changed'
 }
}
export function climate(time,id,z=0){
 const hour=(7+time/36)%24,angle=(hour-6)*PI/12
 const day=clamp(.5+sin(angle)*3)
 const t=time+12*id
 // A moving gust front passes different portions of each ridge.
 const front=max(0,sin(z*.046-time*.088+id*.94))**4
 const storm=clamp(.05+.22*front+.48*sin(t*.037-1.4)+.28*sin(t*.083)+(id===4?.25:0))
 const wind=11+front*8+storm*54+5*sin(t*.73)+3*cos(t*1.8)+id*1.6
 return {day,hour,storm,wind,angle}
}
