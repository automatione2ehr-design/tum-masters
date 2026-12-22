import {clamp} from './route.js?v=21'
// Settings, records and gamepad input. Storage can be blocked, so every
// access is guarded and falls back to defaults.
function read(key,base){
 try{return {...base,...JSON.parse(localStorage.getItem(key))}}catch{return {...base}}
}
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{}}
export const settings=read('everest-settings',{look:1,volume:.8,level:1})
settings.look=clamp(+settings.look||1,.2,3)
settings.volume=Number.isFinite(+settings.volume)?clamp(+settings.volume):.8
if(![0,1,2].includes(settings.level))settings.level=1
export const keep=()=>write('everest-settings',settings)
// Gold, silver and bronze times in seconds for each stage.
export const medals=[[125,150,210],[245,300,400],[215,260,360],[350,480,660],[185,230,320],[235,290,400],[255,330,460],[165,210,300]]
export const medal=(id,time)=>['Gold','Silver','Bronze'][medals[id].findIndex(t=>time<=t)]||''
const book=read('everest-records',{})
export const best=(id,level)=>book[level+'-'+id]
export function record(id,level,time){
 const key=level+'-'+id,old=book[key]
 if(old&&old<=time)return false
 book[key]=time;write('everest-records',book);return true
}
export const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
// Standard mapping: sticks move and look, triggers assist and careful steps,
// bumpers swing the axes, face buttons brace, clip and drink.
const hold={4:'KeyQ',5:'KeyC',0:'Space',7:'Space',6:'ShiftLeft',1:'KeyF'}
const tap={2:'KeyE',3:'KeyH',8:'KeyV',9:'KeyP',12:'KeyL',13:'KeyT',14:'KeyK',15:'KeyB',10:'KeyR'}
let before=[]
export function gamepad(){
 const pad=[...(navigator.getGamepads?.()||[])].find(p=>p?.connected&&p.mapping==='standard')
 const out={keys:[],taps:[],x:0,y:0,start:false}
 if(!pad){before=[];return out}
 const axis=i=>{const v=pad.axes[i]||0;return Math.abs(v)<.16?0:v}
 if(axis(1)<-.35)out.keys.push('KeyW');if(axis(1)>.35)out.keys.push('KeyS')
 if(axis(0)<-.35)out.keys.push('KeyA');if(axis(0)>.35)out.keys.push('KeyD')
 out.x=axis(2)*Math.abs(axis(2));out.y=axis(3)*Math.abs(axis(3))
 const now=pad.buttons.map(b=>b.pressed||b.value>.4)
 now.forEach((on,i)=>{
  if(on&&hold[i])out.keys.push(hold[i])
  if(on&&!before[i]){if(tap[i])out.taps.push(tap[i]);if(i===0||i===9)out.start=true}
 })
 before=now
 return out
}
