import {clamp} from './route.js?v=21'
const {sin,cos,PI,max,min}=Math
// Drain scales consumption, rescues are evacuations before the climb ends.
export const levels=[
 {name:'Trekker',drain:.65,hazard:.6,rescues:4},
 {name:'Climber',drain:1,hazard:1,rescues:2},
 {name:'Alpinist',drain:1.25,hazard:1.5,rescues:0}
]
// Camps restock everything. The cache below the Hillary Step holds one bottle.
export const camps=[0,2,4,5],cacheStage=6
export const camp=(id,z)=>camps.includes(id)&&z<(id===0?30:12)
export const lastCamp=id=>Math.max(...camps.filter(c=>c<=id))
export function evacuate(v){
 for(const [k,n] of [['oxygen',55],['water',50],['warmth',65],['gear',40]])v[k]=Math.max(v[k],n)
 v.sickness=Math.min(v.sickness,25);v.damage=Math.min(v.damage,30)
}
export function supplies(){
 return {water:100,oxygen:100,warmth:100,gear:100,sickness:0,spare:1,drinks:3,repairs:2,damage:0,cached:false}
}
// Time and consumption are compressed to the length of each playable leg.
export function conditions(r,s,z,wind,dt){
 const v=s.vitals,k=s.drain||1,thin=clamp((r.altitude(z)-6000)/2700)
 const effort=s.motion>.08?(s.plant?1.6:1):0
 const gas=v.oxygen>0&&thin>.38
 const change=(key,n)=>v[key]=clamp(v[key]+n*dt,0,100)
 change('water',(-.075-.18*effort)*k)
 if(gas)change('oxygen',-thin*(.12+.19*effort)*k)
 const heat=.16+effort*.115-wind*.0052-thin*.17-(gas||thin<.38?0:.08)
 change('warmth',heat<0?heat*k:heat)
 change('sickness',thin*(gas?.036:.24)*effort+(v.water<20?.18:0)-(effort?0:gas||thin<.38?.68:-.1*thin))
 change('gear',-(s.sliding?.8:0)-(s.taut?.44:0)-(s.plant?.042:0))
 change('damage',v.warmth<12?.62*k:v.water<=0?.3*k:-.18)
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
