// Each chapter compresses the approach between two landmarks.
// Metres in the foreground are physical. The altimeter follows the itinerary.
export const legs=[
 ['Base Camp',5364,180,.12,-6900,1470,1.96,'Leave the tents and follow the orange flags.'],
 ['Khumbu Icefall',5540,200,.46,-5650,90,1.83,'Line up with the ladders and cross the crevasses. A slip costs you a fall.'],
 ['Western Cwm',6065,240,.17,-4140,-490,1.81,'Cross the glacier past Camp I. Save your strength for the face.'],
 ['Lhotse Face',6400,200,1.17,-1790,-1380,2.18,'Hold Space to front-point on steep ice. Stop to recover on flatter ice.'],
 ['South Col',7906,180,.42,945,-2180,-.23,'Cross the exposed saddle. Watch your footing in the gusts.'],
 ['The Balcony',8400,200,.66,644,-1110,-.5,'Follow the crest toward the South Summit. Watch your step on the traverse.'],
 ['Hillary Step',8749,140,.84,260,-442,-.5,'Plant your axe and pull up the rock band. Rest between pitches.'],
 ['Summit Ridge',8790,160,.35,105,-166,-.55,'Follow the last flags to the summit.']
]
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
const {sin,cos,abs,max,min,exp}=Math
export function route(id){
 const [name,alt,end,slope,east,north,bearing,brief]=legs[id]
 const spans=id===1?[[33,41],[87,98],[152,160]]:id===2?[[127,135]]:[]
 const gap=z=>spans.find(([a,b])=>z>a&&z<b)
 const base=z=>5.3*sin(.052*z)+1.7*sin(z*.139)+.39*sin(z*.25)
 const line=z=>{
  for(const [a,b] of spans)if(z>=a&&z<=b)return base(a)+(base(b)-base(a))*(z-a)/(b-a)
  return base(z)
 }
 const ramp=(z,a,b)=>clamp(z-a,0,b-a)
 const hard=z=>id===6?1.38*ramp(z,39,57)+.85*ramp(z,86,104):id===3?.56*ramp(z,52,80)+.66*ramp(z,123,154):0
 function raw(z){
  const g=min(end-5,max(6,z))
  const wave=(.65*sin(.21*g)+.16*sin(g*.75)+.9*sin(g*.081))*(id===0?.45:1)
  return (g-6)*slope+hard(g)+wave-(id===7?max(0,z-end)*1.31:0)
 }
 function height(z){
  const s=gap(z)
  return s?raw(s[0])+(raw(s[1])-raw(s[0]))*(z-s[0])/(s[1]-s[0]):raw(z)
 }
 // Half the walkable width. Moraines and ice walls close off the valley
 // stages, and the ridges fall away on both sides.
 const width=[28,17,30,16,22,11,9,10][id],ridge=id>4,wall=[6,8,5,7,3,0,0,0][id]
 const reach=z=>width*(1+.2*sin(z*.13))
 // Flags mark the way and are the places a fall returns to. One also stands
 // at both ends of every ladder, beside the only way across.
 const flags=spans.flatMap(([a,b])=>[{z:a-1.7,side:1.15},{z:b+1.7,side:1.15}])
 for(let z=0;z<=end;z+=20)if((z%40===0||z===end)&&!spans.some(([a,b])=>z>a-6&&z<b+6))flags.push({z,side:0})
 flags.sort((a,b)=>a.z-b.z)
 const solids=[]
 // Something the climber has to walk around: an ellipse with a top height.
 const block=(x,z,a,b,yaw,top)=>solids.push({x,z,a,b,c:cos(yaw),s:sin(yaw),top})
 // Eroded lateral moraines and wind-sculpted flutes. The snow, the boots and
 // the climber all use this one surface.
 function flank(d,z,far){
  const u=abs(d);if(u<3)return 0
  const t=clamp((far-2)/39)
  const fold=sin(.14*z+.21*d+.8*sin(z*.081))+sin(z*.39-d*.14)*.37
  const ribs=abs(sin(.115*z+d*.28+sin(.27*z)))*.36+abs(sin(.71*d-.31*z))*.17
  const rise=clamp((far+.5)/9)
  return clamp((u-3)/7)*ribs*(id===1||id===3?1.7:.62)+t*t*(id===1?9:id===2?2.5:5)*(1.2-abs(fold))+wall*rise*rise*(3-2*rise)
 }
 function ground(x,z){
  const d=x-line(z),u=abs(d),far=u-reach(z),edge=max(0,far)
  const loose=min(1,u*.28)
  const drop=id<3?-.05:id===3?.28:.78
  const ridges=(sin(.24*x+.12*z)+.7*sin(.37*z-.52*x)+.33*cos(.94*x+.62*z)+.16*sin(x*2.1+z*1.7))
  const trail=.039*cos(3*x+z)*sin(z*3)+.022*sin(7*z-2*x)+.065*sin(1.46*z)
  const r=height(z)+trail+loose*(.27+min(1.9,edge*.23))*ridges
  return r-edge*(drop+.12*sin(.071*z+.039*x))-.006*edge*edge-(id===3?.28*clamp(d,-40,40):0)+flank(d,z,far)-(ridge?.011*min(u,width)**2:0)
 }
 const altitude=z=>alt+((legs[id+1]?.[1]??8849)-alt)*clamp(z/(end-1))
 return {id,name,alt,end,east,north,bearing,brief,spans,gap,line,ground,height,altitude,reach,flags,solids,block}
}
