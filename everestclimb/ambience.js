// What the climber's surroundings do to the light on them: blue bounce from
// ice close by, and the colour of the sun and the snow at this hour.
const {max,min,hypot}=Math
const step=(a,b,x)=>{const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
const mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k)
export function ambience(r){
 const icy=r.id===1||r.id===3,base=[.04,.55,.22,.72,.09,.16,.03,.06][r.id]
 // Tall blocks only. Low stones do not light anyone.
 const walls=icy?r.solids.filter(o=>o.a+o.b>2):[]
 const out={wall:[0,0,0,0],bounce:[0,0,0],light:[0,0,0]}
 return function sample(p,sunY){
  let x=0,z=0,weight=0
  for(const o of walls){
   const dx=o.x-p.x,dz=o.z-p.z,d=hypot(dx,dz),size=(o.a+o.b)*.5,gap=max(0,d-size)
   if(gap>5||d<.01||o.top<p.y)continue
   const w=(1-gap/5)**2*min(1,size/2);x+=dx/d*w;z+=dz/d*w;weight+=w
  }
  const l=hypot(x,z)
  let ice=min(1,weight),nx=l>.001?x/l:0,nz=l>.001?z/l:0,ny=0
  // On a ladder the light comes up out of the crevasse.
  if(r.gap(p.z)){ny=-1;const n=hypot(nx*ice,1);nx*=ice/n;nz*=ice/n;ny/=n;ice=1}
  const low=1-step(.05,.36,sunY)
  out.wall=[nx,ny,nz,ice]
  out.bounce=mix([.52,.56,.62],[.34,.54,.68],base).map((v,i)=>v*mix([1,1,1],[1.10,.94,.84],low)[i])
  out.light=mix([1,.90,.77],[1.16,.76,.50],low)
  return out
 }
}
