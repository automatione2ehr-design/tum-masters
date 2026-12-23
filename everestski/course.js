// The endless mountain. Everything here is a pure function of a seed and a
// distance, so the mesh, the physics, the autopilot and the tests agree.
// z runs downhill, x to the skier's right, y up. The summit is at the origin.
const {sin,cos,abs,min,max,floor,exp,sqrt,PI}=Math
export const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v
export const smooth=t=>{t=clamp(t);return t*t*(3-2*t)}
export const mix=(a,b,t)=>a+(b-a)*t
export function random(seed){
 let a=seed>>>0
 return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
}
function hash(x,y){let h=Math.imul(x,374761393)+Math.imul(y,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296}
export function noise(x,y){
 const i=floor(x),j=floor(y);let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v)
 return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v)
}
// left/right: 1 is a rock wall, -1 is a drop into the clouds.
export const zones=[
 {id:'ridge',name:'Summit Ridge',w:14,left:-1,right:-1,rough:.2,ice:0,mood:'morning',level:7000,pool:{queue:2,kicker:3,cliff:2,rollers:1}},
 {id:'face',name:'Lhotse Face',w:19,left:1,right:-.7,rough:.3,ice:.25,mood:'day',level:6500,pool:{kicker:4,cliff:3,rollers:1,rail:2,rocks:2}},
 {id:'icefall',name:'Khumbu Icefall',w:19,left:.55,right:.6,rough:.3,ice:.6,mood:'blue',level:6200,pool:{crevasse:4,seracs:3,tunnel:3,rail:2,kicker:1}},
 {id:'couloir',name:'Golden Couloir',w:13,left:1.15,right:1.15,rough:.3,ice:.05,mood:'golden',level:6300,pool:{cliff:4,kicker:3,rocks:2,rollers:1,avalanche:1}},
 {id:'storm',name:'Whiteout',w:20,left:.4,right:.5,rough:.4,ice:.1,mood:'storm',level:6500,pool:{avalanche:3,camp:3,crevasse:2,kicker:1}},
 {id:'night',name:'Aurora Bowl',w:23,left:.6,right:.45,rough:.3,ice:.12,mood:'night',level:6000,pool:{kicker:4,rail:3,cliff:2,crevasse:2}},
 {id:'forest',name:'Pine Line',w:21,left:.35,right:.35,rough:.35,ice:0,mood:'dawn',level:5900,pool:{trees:5,kicker:3,rail:2,camp:1,rollers:1}}
]
const GRADE=.5,DEEP=38
export function course(seed=1){
 const rnd=random(seed),spans=[],features=[],drops=[],lanes=[[-50,0],[20,0]],props=[],rails=[]
 const buckets=new Map(),propCells=new Map()
 const phase=[rnd()*6,rnd()*6,rnd()*6]
 const bucket=(m,z)=>{const k=floor(z/64);if(!m.has(k))m.set(k,[]);return m.get(k)}
 // Each feature is listed in every 64 m cell it shapes.
 function add(f){
  features.push(f)
  for(let k=floor((f.from-5)/64);k<=floor((f.to+5)/64);k++)bucket(buckets,k*64+1).push(f)
  return f
 }
 const line=z=>{const s=smooth((z-90)/320);return s*(24*sin(z/178+phase[0])+11*sin(z/79+phase[1]))}
 function lane(z){
  let i=lanes.length-1;while(i>0&&lanes[i][0]>z)i--
  const a=lanes[i],b=lanes[i+1]||a
  return line(z)+(b===a?a[1]:mix(a[1],b[1],smooth((z-a[0])/(b[0]-a[0]))))
 }
 function zoneAt(z){
  let i=spans.length-1;while(i>0&&spans[i].from>z)i--
  const s=spans[i]||{zone:zones[0],from:0},prev=spans[i-1]
  return {a:prev?prev.zone:s.zone,b:s.zone,t:prev?smooth((z-s.from)/130):1,index:i,from:s.from}
 }
 function base(z){
  const u=(z-13)/5,run=u>30?z-13:5*Math.log1p(exp(u))
  let y=-GRADE*run-.09*max(0,run-0)*exp(-run/60)-(z<-4?(z+4)**2*.05:0)
  const s=smooth((z-140)/200)
  y+=s*(3.4*sin(z/83+phase[2])+.8*sin(z/31))
  let lo=0,hi=drops.length
  while(lo<hi){const m=lo+hi>>1;if(drops[m].z<z-9)lo=m+1;else hi=m}
  return y-(lo?drops[lo-1].sum:0)
 }
 // Everything that is constant along a row of the terrain grid.
 function row(z){
  const m=zoneAt(z),{a,b,t}=m,f=k=>mix(a[k],b[k],t)
  const list=buckets.get(floor(z/64))||[]
  let w=f('w')
  for(const q of list)if(q.type==='tunnel'){const s=smooth((z-q.from)/30)*smooth((q.to-z)/30);w=mix(w,8.5,s)}
  return {z,c:line(z),w,left:f('left'),right:f('right'),rough:f('rough'),ice:f('ice'),base:base(z),list,hole:0,ref:0}
 }
 function side(d,k,x,z){
  if(d<=0)return 0
  if(k<0)return k*(d<20?.35*d+.032*d*d:19.8+1.63*(d-20))-(k<-.3?noise(x*.11,z*.09)*min(6,d*.4):0)
  const crag=noise(x*.052+7,z*.045)*.62+noise(x*.13,z*.12+3)*.27+noise(x*.31,z*.29)*.11
  const top=62+30*noise(z*.012,3),e=smooth(d/11)
  return k*(46*(1-exp(-d/21))*(.55+.8*crag)+e*7*abs(noise(x*.09+9,z*.07)-.5)*2)-max(0,d-top)*1.15*k
 }
 // Height at x on a prepared row. r.ref is the surface without a crevasse.
 function height(x,r){
  const u=x-r.c,a=abs(u),k=u<0?r.left:r.right,z=r.z
  let y=r.base+min(2.2,1.1*(a/r.w)**2)*(k>0?1:.55)+side(a-r.w,k,x,z)
  if(k<0)y+=.9*exp(-(((a-r.w+1)/1.8)**2))*min(1,-k)
  const calm=smooth((z-24)/60)
  y+=calm*r.rough*(1.5*(noise(x*.09,z*.075)-.5)+.55*(noise(x*.27,z*.22)-.5))
  if(z<30)y+=.35*(noise(x*.3,z*.3)-.5)*smooth((a-1.5)/4)
  let hole=0
  for(const f of r.list){
   if(f.type==='roll'){
    const s=(z-f.from)/(f.to-f.from);if(s>0&&s<1)y+=f.h*(.5-.5*cos(s*PI*2*f.n))
   }else if(f.type==='lip'){
    const s=(z-f.from)/(f.z-f.from)
    if(s>0&&s<=1.0001){const q=abs(x-f.x);y+=f.h*s*s*smooth((f.w+1.3-q)/1.3)*(1+.03*sin(x*2))}
   }else if(f.type==='cliff'){
    const e=f.z+(noise(x*.17,f.z)-.5)*3.2*smooth((abs(x-f.x)-4)/6),s=(z-e)/2.6
    y-=f.drop*(z>f.z+9?0:smooth(s))
   }else if(f.type==='gap'&&z>f.from&&z<f.to){
    const j=(noise(x*.23,f.z)-.5)*3*smooth((abs(x-f.x)-3)/8)
    hole=max(hole,smooth((z-f.z-j)/1.6)*smooth((f.z+f.len+j*.7-z)/1.8))
   }
  }
  r.ref=y;r.hole=hole
  return y-hole*(DEEP+6*noise(x*.2,z*.2))
 }
 const at=(x,z)=>height(x,row(z))
 const prop=(kind,x,z,o={})=>{const p={kind,x,z,r:0,h:1,s:1,yaw:rnd()*6.28,seen:false,...o};props.push(p);bucket(propCells,z).push(p);return p}
 const near=(z,back=20,ahead=40)=>{const out=[];for(let k=floor((z-back)/64);k<=floor((z+ahead)/64);k++)for(const p of propCells.get(k)||[])if(p.z>z-back&&p.z<z+ahead)out.push(p);return out}

 // --- Generator ---------------------------------------------------------
 let cursor=0,last='',lastTwo='',count=0
 const lip=(z,x,h,len,w,extra={})=>add({type:'lip',z,x,h,w,from:z-len,to:z,...extra})
 const flags=(z,x,w)=>{for(const s of [-1,1])prop('flag',x+s*(w+1.6),z,{r:.05,h:0})}
 const make={
  kicker(z,big=rnd()){
   const o=(rnd()-.5)*8,L=z+30,x=line(L)+o,h=1.7+big*1.5
   lanes.push([z-10,lanes.at(-1)[1]],[L-16,o],[L+20,o]);lip(L,x,h,10+h*1.7,3.6,{big:h>2.7});flags(L,x,3.6)
   return L+58+h*24
  },
  cliff(z,drop=9+rnd()*13){
   const L=z+34,x=line(L)
   lanes.push([z-10,lanes.at(-1)[1]],[L-20,0],[L+30,0])
   lip(L,x,.9,9,60,{cliff:true})
   const f=add({type:'cliff',z:L,x,drop,from:L-6,to:L+9.01})
   drops.push({z:f.z,sum:(drops.at(-1)?.sum||0)+drop})
   return L+78+drop*2.6
  },
  crevasse(z,len=13+rnd()*9){
   const L=z+32,x=line(L)
   lanes.push([z-10,lanes.at(-1)[1]],[L-18,0],[L+20,0])
   lip(L,x,2.3,14,5.5,{gap:true,clear:len+5});flags(L,x,5.5)
   add({type:'gap',z:L,x,len,from:L-3,to:L+len+3})
   return L+108
  },
  queue(z,n=21){
   const L=z+34,x=line(L)
   lanes.push([z-10,lanes.at(-1)[1]],[L-18,0],[L+20,0])
   lip(L,x,2.6,14,4.4,{queue:true,clear:n*1.75+11});flags(L,x,4.4)
   for(let i=0;i<n;i++){const q=L+7+i*1.75;prop('climber',line(q)+(rnd()-.5)*.9,q,{r:.4,h:1.9,yaw:PI+(rnd()-.5)*.7,quiet:true})}
   return L+118
  },
  camp(z){
   const L=z+34,x=line(L)
   lanes.push([z-10,lanes.at(-1)[1]],[L-18,0],[L+20,0])
   lip(L,x,2.5,14,4.6,{camp:true,clear:44});flags(L,x,4.6)
   for(let i=0;i<15;i++){const q=L+9+floor(i/3)*7+rnd()*2;prop('tent',line(q)+(i%3-1)*6+(rnd()-.5)*2,q,{r:1.5,h:1.6,quiet:true,tone:floor(rnd()*3)})}
   return L+116
  },
  rail(z){
   const o=(rnd()-.5)*7,L=z+34,x=line(L)+o,len=24+rnd()*14
   lanes.push([z-10,lanes.at(-1)[1]],[L-18,o],[L+len+16,line(L)+o-line(L+len+16)])
   lip(L,x,.75,8,2.2,{rail:true})
   const r={z0:L+4,z1:L+4+len,x,y0:0,y1:0};r.y0=at(x,r.z0)+1.05;r.y1=at(x,r.z1)+1.05;rails.push(r)
   prop('ladder',x,L+4,{h:0,rail:r});return L+len+70
  },
  rollers(z){
   const n=3+floor(rnd()*2),len=26*n
   add({type:'roll',from:z+16,to:z+16+len,h:1.7+rnd()*.7,n});return z+len+40
  },
  slalom(z,kind,n,len){
   z+=16;add({type:'slalom',from:z-6,to:z+len+16,z})
   let o=lanes.at(-1)[1],step=36
   lanes.push([z,o])
   for(let q=z+step;q<z+len;q+=step){o=(o>0?-1:1)*(1.5+rnd()*3.6);lanes.push([q,o])}
   lanes.push([z+len+12,0])
   for(let i=0;i<n;i++){
    const q=z+14+rnd()*len,tight=i%3===0,w=row(q).w
    let x=lane(q)+(rnd()<.5?-1:1)*(tight?3+rnd()*1.2:5+rnd()*w*1.3)
    const s=kind==='tree'?.75+rnd()*.7:kind==='serac'?.8+rnd()*1.1:.7+rnd()*1.3
    const r=kind==='tree'?.42:kind==='serac'?1.5*s:1.05*s
    if(abs(x-lane(q))<r+1.8)x=lane(q)+Math.sign(x-lane(q))*(r+1.8)
    prop(kind,x,q,{s,r,h:kind==='tree'?9*s:kind==='serac'?5*s:1.6*s})
   }
   return z+len+34
  },
  rocks:z=>make.slalom(z,'rock',24,95),
  seracs:z=>make.slalom(z,'serac',26,115),
  trees:z=>make.slalom(z,'tree',64,150),
  tunnel(z){
   const from=z+24,to=from+125
   lanes.push([z,lanes.at(-1)[1]],[from+10,0],[to+20,0])
   add({type:'tunnel',from,to,z:from})
   lip(from+66,line(from+66),1.1,9,3)
   return to+34
  },
  avalanche(z){
   add({type:'avalanche',from:z+6,to:z+7,z:z+6})
   const o=make.kicker(z+70,.25);return max(o,z+260)
  }
 }
 function extend(z){
  while(cursor<z){
   if(!spans.length){
    // The opening is scripted: a clip has to land its first jump in seconds.
    spans.push({zone:zones[0],from:0})
    prop('summit',-3.2,2,{h:0})
    let q=make.queue(28);q=make.cliff(q-14,17);q=make.crevasse(q-20,20);q=make.avalanche(q-8);cursor=make.kicker(q-20,1)
    spans[0].end=cursor;last='kicker';continue
   }
   const s=spans.at(-1)
   if(cursor>=s.end){
    count++
    const zone=zones[count%zones.length]
    spans.push({zone,from:cursor,end:cursor+720+rnd()*260});scatter(cursor);continue
   }
   const pool=Object.entries(s.zone.pool).filter(([k])=>k!==last&&k!==lastTwo),sum=pool.reduce((n,[,w])=>n+w,0)
   let pick=rnd()*sum,kind=pool[0][0]
   for(const [k,w] of pool)if((pick-=w)<=0){kind=k;break}
   lastTwo=last;last=kind
   // Features are packed closer together the further the run goes.
   const before=cursor
   cursor=make[kind](cursor);if(cursor-before>120)cursor-=min(14,before*.002)
  }
 }
 // Scenery outside the line, so every zone reads at a glance.
 function scatter(from){
  const {zone,end}=spans.at(-1),kind={forest:'tree',icefall:'serac'}[zone.id]||'rock',n=kind==='tree'?230:kind==='serac'?70:46
  for(let i=0;i<n;i++){
   const z=from+50+rnd()*(end-from-20),d=zone.w+3+rnd()**1.5*(kind==='tree'?50:26),s=kind==='tree'?.8+rnd()*.8:1+rnd()*2.2,sgn=rnd()<.5?-1:1
   if((sgn<0?zone.left:zone.right)<0)continue
   prop(kind,line(z)+sgn*d,z,{s,r:kind==='tree'?.45:1.05*s,h:kind==='tree'?9*s:1.8*s})
  }
 }
 function forget(z){
  const k=floor(z/64)
  for(const m of [buckets,propCells])for(const key of m.keys())if(key<k)m.delete(key)
  while(features.length&&features[0].to<z-300)features.shift()
  while(props.length&&props[0].z<z-300)props.shift()
  while(rails.length&&rails[0].z1<z-100)rails.shift()
  while(lanes.length>4&&lanes[2][0]<z-100)lanes.shift()
 }
 extend(900)
 return {seed,line,lane,row,height,at,near,extend,forget,zoneAt,features,rails,props,buckets,get length(){return cursor}}
}
