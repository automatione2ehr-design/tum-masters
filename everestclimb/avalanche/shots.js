// The true story of Hillary Dawa Sherpa, May 2026, as twelve shots. Every shot
// is drawn from the time alone: frame(t) places the people, snow and camera.
import {actor,pose,standing,blend,track,walk,crawl,clamp,smooth,mix} from './actor.js?v=1'
import {powder,blocks,random} from './snow.js?v=1'
const B=BABYLON,V=B.Vector3,{sin,cos,min,max,abs,PI,floor,exp,hypot,sqrt}=Math
const burst=(t,at,fade)=>t<at?0:exp(-(t-at)/fade)
const shake=(t,k)=>new V(sin(t*61)+.6*sin(t*97+1),sin(t*73+2)+.6*sin(t*109),sin(t*67+4)).scaleInPlace(.022*k)
// Turn a pose about its own origin.
function face(p,a){
 const c=cos(a),s=sin(a),r=([x,y,z])=>[x*c+z*s,y,z*c-x*s],o={...p}
 for(const k of ['at','HL','HR','FL','FR'])o[k]=r(p[k])
 o.rot=[p.rot[0]+a,p.rot[1],p.rot[2]]
 const twist=(k,w)=>o[k]=[p[k][0]+a*w,p[k][1],p[k][2]]
 twist('bl',p.fw[0]);twist('br',p.fw[1]);twist('tl',1);twist('tr',1)
 return o
}
// Seated on the snow with the back to a wall, facing +z.
const seated=pose({
 at:[0,.17,0],rot:[0,-.30,0],bend:[0,.34,0],neck:[0,.12,0],hl:[-.02,-.36,.30],hr:[.02,-.36,.30],el:[-1,-.4,-.3],er:[1,-.4,-.3],
 FL:[-.16,.11,.56],FR:[.19,.11,.74],fw:[1,1],kl:[-.15,1,.3],kr:[.2,1,.3],bl:[-.15,-.1,0],br:[.3,-.25,0],tool:[-1,-1]})
const crouch=pose({
 at:[0,.52,0],rot:[0,.55,0],bend:[0,.30,0],neck:[0,-.75,0],hl:[-.24,-.30,.22],hr:[.24,-.30,.22],
 FL:[-.2,.11,.18],FR:[.24,.11,-.28],fw:[1,1],kl:[-.3,.2,1],kr:[.3,.2,1],bl:[-.2,.1,0],br:[.2,.6,0],tool:[-1,-1]})
const shield=pose({
 at:[.06,.70,-.12],rot:[.12,.1,-.08],bend:[.1,-.22,0],neck:[0,-.62,.1],hl:[-.10,.34,.22],hr:[.06,.38,.20],el:[-1,-.1,.4],er:[1,-.1,.4],
 FL:[-.26,.11,.22],FR:[.30,.11,-.40],fw:[1,1],kl:[-.3,.2,1],kr:[.4,.2,1],bl:[-.2,0,0],br:[.4,.5,0],tool:[-1,-1]})
const crushed=pose({
 at:[.10,.24,-.30],rot:[.3,-1.05,-.35],bend:[.2,.55,-.2],neck:[.2,.4,0],hl:[-.05,.20,.30],hr:[.02,.24,.28],el:[-1,.2,.3],er:[1,.2,.3],
 FL:[-.30,.16,.42],FR:[.36,.30,.38],fw:[1,1],kl:[-.4,1,.4],kr:[.5,1,.3],bl:[-.4,-.5,0],br:[.5,-.7,0],tool:[-1,-1]})
const lying=pose({
 at:[0,.17,0],rot:[0,-1.40,.10],bend:[0,.18,.06],neck:[.45,.10,0],hl:[-.22,-.34,.16],hr:[.10,-.30,.24],el:[-1,-.2,-.2],er:[1,-.2,-.2],
 FL:[-.18,.11,.62],FR:[.20,.11,.82],fw:[1,1],kl:[-.2,1,.2],kr:[.4,1,.2],bl:[-.4,-.6,0],br:[.6,-.9,0],tool:[-1,-1]})
// Cartwheeling through the air.
function tumble(t,seed=0){
 const k=(a,b)=>sin(t*a+b+seed)
 return pose({
  at:[0,0,0],rot:[.5+t*1.1,-.5-t*1.9,.4*k(5,0)],bend:[.35*k(7,1),.25+.3*k(9,2),.2*k(6,0)],neck:[.3*k(8,0),-.35+.2*k(7,3),0],
  hl:[-.38-.08*k(11,0),.12+.30*k(12,1),.16+.2*k(10,2)],hr:[.38+.08*k(10,4),.16+.30*k(13,3),.10+.2*k(9,1)],el:[-.6,-1,-.4],er:[.6,-1,-.4],
  fl:[-.16,-.62+.12*k(10,2),.30+.26*k(9,0)],fr:[.18,-.66+.12*k(11,0),-.08+.28*k(9,3)],bl:[-.1,.4,0],br:[.1,.5,0],tool:[-1,-1]})
}
// --- the crevasse ------------------------------------------------------------
const LOW=35.75,HIGH=38.15,DEEP=13,FULL=3.0
function chasm(scene,r){
 const mat=i=>scene.getMaterialByName('mountain'+i),x0=r.line(37)+11,top=r.ground(x0,LOW),roof=r.ground(x0,HIGH),bed=top-DEEP
 function sheet(name,n,m,point,material,depth){
  const positions=[],indices=[],normals=[],deep=[]
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
   const p=point(i/n,j/m);positions.push(p[0],p[1],p[2]);deep.push(p[3]||0)
   const k=j*(n+1)+i;if(i&&j)indices.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
  }
  B.VertexData.ComputeNormals(positions,indices,normals)
  const s=new B.Mesh(name,scene);Object.assign(new B.VertexData(),{positions,indices,normals}).applyToMesh(s)
  if(depth)s.setVerticesData('iceDepth',new Float32Array(deep),false,1)
  s.material=material;s.freezeWorldMatrix();return s
 }
 const rough=(x,y)=>.17*sin(x*1.3+y*.5)+.10*sin(x*2.9-y*1.4+1)+.07*sin(y*2.3+x*.7)+.035*sin(x*7.1+y*4.7)+.02*sin(x*15-y*11)
 // Walls lean and pinch with depth, so the slot reads as a crack in the ice.
 const wall=(x,d,side)=>{const e=min(1,d*2.2);return side*(1.2-e*.10+.16*sin(d*.42+1)*e-.012*d)+e*rough(x+side*3,d+side)*.9}
 for(const side of [-1,1])sheet('slot',220,130,(u,v)=>{
  const x=x0-17+34*u,d=17*v**1.35,z=37+wall(x,d,side)-.05,edge=r.ground(x,side<0?LOW:HIGH)
  return [x,edge+.03-d,z,d*1.15+.25]},mat(4),true)
 // Snow between the old rims and the new ones.
 for(const [a,b,side] of [[32.6,LOW,-1],[HIGH,41.4,1]])sheet('shelf',170,30,(u,v)=>{
  const x=x0-17+34*u,inner=37+wall(x,0,side)-.05,z=side<0?mix(a,inner,v):mix(inner,b,v),near=side<0?v:1-v
  return [x,r.ground(x,z)+.04+.05*smooth((near-.8)/.2)-.5*smooth((abs(u-.5)-.42)/.08),z]},mat(0))
 const heap=(x,z)=>.10*sin(x*1.1)+.07*sin(x*2.7+z*2)+.05*sin(z*4+x*5)+.16*(((z-36.95)/1.2)**2)
 const layer=(name,y,rise=1)=>sheet(name,150,18,(u,v)=>{const x=x0-17+34*u,z=35.4+3.2*v;return [x,y+rise*heap(x,z),z]},mat(0))
 const floor0=layer('bed',bed),fill=layer('fill',top-FULL,1.3),lid=layer('lid',top+.18,.5)
 return {x0,top,roof,bed,floor0,fill,lid,heap,wall,
  state(which){floor0.setEnabled(which!=='full');fill.setEnabled(which==='full');lid.setEnabled(which==='closed')}}
}
// A powder avalanche running down the slope toward -z.
export function front(seed,count){
 const next=random(seed),list=Array.from({length:count},()=>[next(),next(),next(),next(),next(),next()])
 return (t,{at,speed,x0,width,height,ground,out})=>{
  const z0=at-speed*t
  for(const [a,b,c,d,e,f] of list){
   // Most of the snow sits in the rolling nose, where it can be seen.
   const lag=-Math.log(1-a*.97)*4.2,grow=min(1,.34+lag/6),roll=t*(6+5*f)+e*6.28
   const size=(.7+2.3*c*c+.8*e)*(.6+.7*grow)*height/9
   const lobe=1+.55*sin(b*21+1)+.3*sin(b*47),x=x0+(b-.5)*width+.9*sin(roll*.6+d*9)
   const z=z0+lag-lobe*1.6+(.5+1.1*grow)*cos(roll)*(.4+c),up=d**1.1*height*grow*(.70+.22*lobe)
   out.push([x,ground(x,z)+size*.3+up+(.4+.7*grow)*sin(roll),z,size,roll*.2+f*6,e+f,.97,.42+.62*(up/height)])
  }
 }
}
const debris=(seed,count)=>{const next=random(seed);return Array.from({length:count},()=>[next(),next(),next(),next(),next(),next()])}
const SKY={sun:new V(-.35,.8,-.55),shade:[.50,.62,.78],bright:[1,1,1]},PIT={sun:new V(.1,1,.12),bright:[.93,.965,1],shade:[.30,.43,.62],clear:[.9,2.4]}
export async function set(id,scene,r){
 const snow=powder(scene),stone=blocks(scene),him=await actor(scene),out=[],lumps=[]
 him.mesh.name='him'
 const kit={scene,r,him,snow,stone,out,lumps,ground:(x,z)=>r.ground(x,z)}
 if(id===1)kit.pit=chasm(scene,r)
 if(id===1)for(const m of scene.meshes)if(/shaft|form|marker/.test(m.name)&&!m.parent)m.isVisible=false
 if(id!==1){kit.a=await actor(scene,id===4?[.05,.22,.62]:[.62,.05,.05]);kit.b=await actor(scene,id===4?[.62,.45,.03]:[.05,.30,.55]);kit.a.mesh.name='second';kit.b.mesh.name='third'}
 return kit
}
const aim=(cam,p,q,k=0,t=0)=>{cam.updateUpVectorFromRotation=true;cam.position.copyFrom(p);if(k)cam.position.addInPlace(shake(t,k));cam.setTarget(k?q.add(shake(t+3,k*.7)):q)}
const surge=front(5,520)
// Snow pouring over the upper rim and down the slot.
const pour1=debris(21,420),chunks1=debris(33,90)
function pour(k,t,floorY,{x=k.pit.x0,wide=2.6,rate=1}={}){
 const {pit,out,lumps}=k
 for(const [a,b,c,d,e,f] of pour1){
  const u=t-a*1.5*rate;if(u<0||u>2.4)continue
  // A column that falls along the upper wall and splashes out at the bottom.
  const y0=pit.roof+.4+1.6*c*c,v=3+3.5*d,px=x+(b-.5)*wide+.3*sin(e*20+u*4)
  let y=y0-v*u-4.9*u*u,z=mix(38.1,37.35,min(1,u*2))+.35*sin(e*30+u*3)*min(1,u*3),s=.24+.42*e+u*.22,alpha=.95,X=px
  if(y<floorY+.25){
   const over=min(3,(floorY+.25-y)/9),way=e*6.28;y=floorY+.25+(.3+1.5*f)*(1-exp(-over*3));s+=over*.55
   X+=cos(way)*(1-exp(-over*4))*.6;z=36.95+(z-36.95)*exp(-over*2)+sin(way)*(1-exp(-over*4))*.7;alpha*=exp(-over*.5)
  }
  out.push([X,y,z,s,e*6+u*2,f+d,alpha,.62+.5*clamp((y-floorY)/11)])
 }
 for(const [a,b,c,d,e,f] of chunks1){
  const u=t-a*1.3*rate;if(u<0)continue
  const y=pit.roof+.4-(2.5+3*d)*u-4.9*u*u
  if(y>floorY+.1)lumps.push([x+(b-.5)*(wide+.8),y,mix(38,37.1+(f-.5)*1.1,min(1,u*1.8)),.05+.20*c*c*c,u*5+e*6,u*4+f*6])
 }
}
// --- the shots ---------------------------------------------------------------
export const shots=[
 {d:3,id:1,clock:40,calm:true,lead:['THIS AVALANCHE'],punch:'SAVED',tail:'HIS LIFE',hit:1.0,size:300,
  frame(t,cam,k){
   const {pit,him,out}=k,{x0,top,bed}=pit;pit.state('open')
   if(t<.85){
    // The front fills the slope and swallows the camera.
    him.hide();cam.fov=1.02
    surge(t,{at:49.5,speed:14.5,x0,width:36,height:8,ground:k.ground,out})
    for(const [a,b,c,d,e,f] of chunks1){
     const z=49.5-14.5*t-6*a+.5,x=x0+(b-.5)*22,h=abs(sin(t*7+e*9))*(1+3.4*d)
     k.lumps.push([x,k.ground(x,z)+h,z,.05+.30*c*c*c,t*9+e*6,t*7+f*6])
    }
    aim(cam,new V(x0-1.2+.6*t,top+.70+.2*t,33.0-1.6*t),new V(x0+.4,top+7.6-.4*t,50),1.6+3.4*t,t)
    k.look=SKY;k.white=smooth((t-.75)/.1)*.75
   }else if(t<1.55){
    // Over the edge with the snow, down toward him.
    const u=(t-.85)*1.12,fall=smooth(u/.8)
    pour(k,u*.9+.28,bed,{rate:.6,wide:1.6,x:x0-1.75})
    him.set(face(track(u,[[0,seated],[.35,crouch],[.8,shield]]),PI/2),new V(x0,bed+.12,36.95),{day:.62,storm:.75,sun:new V(0,1,.1)})
    cam.fov=1.15;aim(cam,new V(x0-.25+.35*u,mix(top+2.6,bed+6.2,fall**1.3),37.35-.35*u),new V(x0+.12,bed+.7,36.93),1+2.2*u,t)
    cam.rotation.z=.35*u;k.look=PIT;k.white=.75*(1-smooth(u/.13));k.grade=[.88,.95,1]
   }else{
    // It lands.
    const u=t-1.55,hit=.50,flung=1-exp(-max(0,u-hit)*4.5)
    pour(k,u+.86,bed,{rate:.7,wide:1.5,x:x0-.95})
    him.set(face(track(u,[[0,crouch],[.24,shield],[hit,shield],[hit+.28,crushed],[1.5,crushed]]),PI/2-.2),new V(x0+.75*flung,bed+.12+.30*sin(PI*clamp((u-hit)/.45)),36.95),{day:.72,storm:.7,sun:new V(.1,1,.1),frost:.15+.5*clamp(u-hit)})
    for(let i=0;i<70;i++){
     const v=u-hit+.05-(i%7)*.03;if(v<0)continue
     const a=i*2.399,s=(1-exp(-v*2.6))*(1.2+1.2*((i*.37)%1))
     out.push([x0-1.0+cos(a)*s*1.3,bed+.25+s*(.35+.6*((i*.71)%1)),36.95+sin(a)*min(.9,s*.6),.5+1.3*v+.4*((i*.53)%1),a+v,i*.29,.95,.7])
    }
    cam.fov=1.12-.1*smooth((u-hit)/.2);aim(cam,new V(x0+3.1-.35*u,bed+.50,36.50),new V(x0-.1,bed+1.75-.25*smooth(u/.5),37),1.2+7*burst(u,hit,.35),t)
    k.look=PIT;k.grade=[.82,.92,1];k.white=max(.35*burst(u,hit,.06),smooth((u-1.0)/.42))
   }
  }},
 {d:3,id:4,clock:52,white:.42,z:120,lead:['EVEREST'],punch:'MAY 2026',hit:.7,size:230,
  frame(t,cam,k){
   // Three climbers coming down in the wind.
   const {r,him,a,b}=k,path=o=>d=>[r.line(124-d)+o*sin(d*.3),124-d],g=k.ground
   const go=(who,start,o,ph,loose)=>who.set(walk({far:start+t*.95,phase:ph,stride:.5,path:path(o),ground:g,lean:.05,loose,time:t+ph*5}),V.Zero(),{day:.95,storm:.55,frost:.35})
   go(a,6.6,.35,.1,0);go(b,4.5,-.3,.45,.05);go(him,2.0,.1,.7,.55)
   const z=124-10.6-t*.75,x=r.line(z)+1.5-.25*t
   cam.fov=.86;aim(cam,new V(x,g(x,z)+.55+.08*t,z),new V(r.line(121)+.1,g(r.line(121),121)+.75,121-t*.8),.25,t);k.grade=[.92,.96,1]
  }},
 {d:4,id:4,clock:70,white:.55,z:104,lead:['HIS OXYGEN'],punch:'RAN OUT',hit:1.4,size:250,
  frame(t,cam,k){
   // He sinks down. The other two walk on into the snow.
   const {r,him,a,b,ground:g}=k,z=106,x=r.line(z)+.55,y=g(x,z)
   const drop=track(t,[[0,pose({at:[0,.90,0],rot:[0,.32,0],bend:[0,.45,0],neck:[0,.35,0],hl:[-.06,-.42,.2],hr:[.06,-.42,.2],FL:[-.15,.11,.12],FR:[.17,.11,.30],fw:[1,1]})],
    [.9,pose({at:[0,.58,-.16],rot:[0,.15,0],bend:[0,.62,0],neck:[0,.4,0],hl:[-.04,-.38,.28],hr:[.04,-.38,.28],FL:[-.17,.11,.26],FR:[.19,.11,.44],fw:[1,1]})],
    [1.25,pose({at:[0,.50,-.20],rot:[0,.05,0],bend:[0,.66,0],neck:[0,.5,0],hl:[-.04,-.36,.30],hr:[.04,-.36,.30],FL:[-.17,.11,.30],FR:[.19,.11,.48],fw:[1,1]})],
    [2.3,pose({at:[0,.50,-.20],rot:[0,.05,0],bend:[0,.60,0],neck:[0,.35,0],hl:[-.04,-.36,.30],hr:[.04,-.36,.30],FL:[-.17,.11,.30],FR:[.19,.11,.48],fw:[1,1]})],
    [3.0,pose({at:[0,.50,-.20],rot:[0,.05,0],bend:[0,.36,0],neck:[0,-.18,0],hl:[-.04,-.36,.30],hr:[.12,-.10,.44],FL:[-.17,.11,.30],FR:[.19,.11,.48],fw:[1,1]})]])
   him.set(face({...drop,bend:[0,drop.bend[1]+.035*sin(t*5),0]},PI-.12),new V(x,y,z),{day:.95,storm:.6,frost:.45})
   k.lumps.push([x+.02,y+.10,z+.30,.40,.7,.2],[x-.42,y-.02,z+.45,.28,2,.4],[x+.46,y-.02,z+.2,.22,1,.9])
   const path=o=>d=>[r.line(103-d)+o,103-d]
   for(const [who,s,o,ph] of [[a,1.5,-.55,.1],[b,.1,-1.0,.5]])who.set(walk({far:s+t*1.15,phase:ph,stride:.52,path:path(o),ground:g,lean:.05}),V.Zero(),{day:.95,storm:.75,frost:.4})
   const cx=x+1.05-.12*t,cz=z+2.35-.12*t;cam.fov=.95
   aim(cam,new V(cx,g(cx,cz)+1.05,cz),new V(x-.35,y+.62,z-1.2),.22,t);k.grade=[.86,.92,1]
  }},
 {d:3,id:4,clock:421,white:.62,z:84,lead:['HE WAS'],punch:'LEFT BEHIND',hit:.75,size:210,
  frame(t,cam,k){
   // Alone in the last light, barely on his feet.
   const {r,him,a,b,ground:g}=k;a.hide();b.hide()
   const path=d=>[r.line(88-d)+.25*sin(d*1.1),88-d],trip=burst(t,1.55,.35)*smooth((t-1.55)/.12)
   const p=walk({far:1+t*.62,stride:.40,path,ground:g,lean:.12,loose:1,time:t*1.3}),far=[r.line(87-t*.62),87-t*.62]
   p.at=[p.at[0],p.at[1]-.24*trip,p.at[2]-.1*trip];p.bend=[p.bend[0],p.bend[1]+.4*trip,p.bend[2]];p.hl=[-.24,-.40+.25*trip,.12+.2*trip];p.hr=[.26,-.38+.2*trip,.10+.24*trip]
   him.set(p,V.Zero(),{day:.62,storm:.8,frost:.5})
   const cz=far[1]-2.7,cx=far[0]+1.15-.2*t;cam.fov=.92
   aim(cam,new V(cx,g(cx,cz)+.50,cz),new V(far[0],g(...far)+1.18,far[1]),.35+1.4*trip,t);k.grade=[.86,.94,1]
  }},
 {d:3,id:1,clock:40,calm:true,lead:['THEN'],punch:'HE FELL',hit:1.0,size:280,
  frame(t,cam,k){
   const {pit,him,out,lumps,ground:g}=k,{x0,top,bed}=pit,x=x0-6
   if(t<.85){
    // A thin roof of snow gives way under him.
    pit.state('closed')
    const u=max(0,t-.38),y=-4.9*u*u*1.5,s=smooth(t/.38)
    const step=pose({at:[0,.93-.1*s,0],rot:[0,.12+.3*s,0],bend:[0,.25,0],neck:[0,.25,0],hl:[-.2,-.42,.12],hr:[.2,-.42,-.05],FL:[-.14,.11,.30],FR:[.14,.11+.0*s,-.34],fw:[1,1],br:[.1,.6,0],bl:[-.1,0,0]})
    const drop=pose({at:[0,.55,0],rot:[0,-.1,.12],bend:[0,.1,-.1],neck:[0,-.5,0],hl:[-.42,.28,.1],hr:[.44,.22,.06],el:[-.6,-1,-.2],er:[.6,-1,-.2],fl:[-.16,-.62,.4],fr:[.16,-.75,-.12],kl:[-.2,.1,1],kr:[.2,.1,1]})
    him.set(face(track(t,[[.1,step],[.38,step],[.56,{...drop,fw:[0,0]}]]),PI),new V(x,top+.17+y,36.95),{day:1,storm:.35,frost:.35})
    for(let i=0;i<60;i++){
     const v=t-.36-(i%5)*.018;if(v<0)continue
     const a=i*2.399,q=sqrt((i+.5)/60)*1.25
     lumps.push([x+cos(a)*q*1.3,top+.16-4.9*v*v*1.3+(.7+.6*((i*.37)%1))*v,36.95+sin(a)*q*.85,.10+.17*((i*.61)%1),v*6+a,v*4+i])
     out.push([x+cos(a)*q*(1.2+v*2),top+.2+v*(.8+((i*.7)%1)),36.95+sin(a)*q*(1+v*1.2),.35+v*1.5,a,i*.3,.75*(1-v),1])
    }
    if(t>.36)pit.state('open')
    cam.fov=.98;const cx=x+1.3,cz=34.1;aim(cam,new V(cx,top+2.0,cz),new V(x,top+1.05-1.3*smooth((t-.4)/.35),36.95),.3+4*burst(t,.38,.3),t);k.look=SKY
   }else{
    // From below: light, snow, and him falling past the ice.
    pit.state('open')
    const u=t-.85,fall=min(u,1.42),y=max(bed+.45,top+.3-1.2*fall-4.9*fall*fall*1.16),landed=u>1.40
    const p=landed?track(u,[[1.40,face(crushed,PI/2)],[1.62,face(lying,PI/2)]]):tumble(u*1.25)
    him.set(p,new V(x+.1,landed?bed+.12:y,36.95),{day:landed?.5:.85,storm:.7,sun:new V(0,1,.1),frost:.18})
    for(let i=0;i<64;i++){
     const a=i*2.399,v=u-.02*(i%9)+.12,yy=top+.4-(.4+1.6*((i*.37)%1))*v-4.9*v*v*(.82+.4*((i*.23)%1)),q=sqrt((i+.5)/64)
     if(yy>bed)lumps.push([x+cos(a)*q*1.7,yy,36.95+sin(a)*q*.9,.05+.17*((i*.61)%1)**2,v*6+a,v*5+i])
     if(i%2)out.push([x+cos(a)*q*1.6,max(bed+.3,yy+.8*v),36.95+sin(a)*q*.8,.3+.7*v,a+v,i*.3,.42,.95])
    }
    for(let i=0;i<50;i++){const v=u-1.42;if(v<0)continue;const a=i*2.399,s=(1-exp(-v*4))*(1+((i*.37)%1));out.push([x+cos(a)*s*1.5,bed+.2+s*.55*((i*.7)%1),36.95+sin(a)*min(.9,s*.5),.35+.9*v,a,i*.3,.8*exp(-v*.9),.6])}
    cam.fov=1.2;aim(cam,new V(x+1.65,bed+.55,36.5),new V(x+.12,mix(y+.3,bed+.5,smooth((u-1.1)/.35)),36.97),.35+6*burst(u,1.42,.3),t)
    k.look=PIT;k.grade=[.72,.86,1]
   }
  }},
 {d:4,id:1,clock:40,calm:true,lead:['TRAPPED'],punch:'FOR DAYS',hit:.9,size:250,
  frame(t,cam,k){
   // From his side up to the sky, until he is a speck.
   const {pit,him}=k,{x0,top,bed}=pit,x=x0-6;pit.state('open')
   const p={...lying,neck:[.45-.5*smooth(t/1.2),.1-.25*smooth(t/1.2),0],bend:[0,.18+.02*sin(t*4),.06]}
   him.set(face(p,PI/2),new V(x,bed+.12,36.95),{day:.55,storm:.8,sun:new V(0,1,.1),frost:.14})
   const u=smooth(t/3.9);cam.fov=1.0
   aim(cam,new V(x-.35+.5*u,mix(bed+2.1,top+4.6,u**1.15),36.9),new V(x-.32+.3*u,bed,36.96),.06,t);cam.rotation.z=.25-.55*u
   k.look=PIT;k.grade=[mix(.66,.9,u),mix(.80,.96,u),1]
  }},
 {d:4,id:1,clock:40,calm:true,lead:['BISCUITS.','CHOCOLATE.'],punch:'ICE.',hit:1.6,size:330,
  frame(t,cam,k){
   // Two days and nights pass across the ice while he makes a lump of it last.
   const {pit,him,lumps}=k,{x0,bed}=pit,x=x0+4;pit.state('open')
   const lift=smooth((sin(t*1.9-1.2)+.25)/1.1),q={...seated,neck:[.1*sin(t*.9),.32-.28*lift,.05*sin(t*1.3)],bend:[0,.40+.02*sin(t*4.2),0],hl:[.06,-.30+.10*lift,.30],hr:[.02,-.32+.24*lift,.33-.03*lift]}
   const f=him.set(face(q,PI),new V(x,bed+.18,37.62),{day:.55,storm:.75,sun:new V(.2,1,-.3),frost:.22}).fists[1]
   lumps.push([f.x-.01,f.y+.035,f.z-.03,.055,1,2])
   const night=.5+.5*cos(t*PI);k.grade=[mix(.20,.78,night),mix(.30,.90,night),mix(.52,1,night)];k.look=PIT
   const cx=x+1.55-.10*t;cam.fov=.90;aim(cam,new V(cx,bed+1.0,36.3),new V(x+.10,bed+1.12,37.3),.05,t)
  }},
 {d:3,id:1,clock:40,calm:true,lead:['EVERYONE THOUGHT'],punch:'HE WAS DEAD',hit:1.0,size:205,
  frame(t,cam,k){
   // Still, with snow settling on him.
   const {pit,him,out}=k,{x0,bed}=pit,x=x0+4;pit.state('open')
   him.set(face({...seated,neck:[.22,.62,.16],bend:[.05,.44+.006*sin(t*3),.05],hl:[-.10,-.44,.16],hr:[.10,-.44,.16]},PI),new V(x,bed+.18,37.62),{day:.62,storm:.85,sun:new V(.1,1,-.35),frost:.34+.05*t})
   for(let i=0;i<110;i++){const s=(i*.618)%1,y=2.4-((i*.37)%1*2.4+t*(.20+.15*s))%2.4;out.push([x-1.1+2.2*((i*.71)%1)+.08*sin(t+i),bed+y,36.35+1.2*((i*.29)%1),.006+.008*s,i,i,.8,1.2])}
   cam.fov=.74;const u=t/3;aim(cam,new V(x+.42-.10*u,bed+.58,36.12+.10*u),new V(x+.02,bed+1.06,37.3),.03,t)
   k.look=PIT;k.look={...PIT,clear:[.1,.3]};k.grade=[.62,.73,.94]
  }},
 {d:5,id:1,clock:40,calm:true,lead:['“NO ONE CAME…','INSTEAD,'],punch:'AN AVALANCHE',tail:'DID”',hit:1.35,size:205,credit:'His words to AFP',
  frame(t,cam,k){
   const {pit,him,out}=k,{x0,top,bed}=pit,x=x0
   if(t<2.35){
    // The rumble. He looks up, and the light goes out.
    pit.state('open')
    const u=t-1.05,hit=.62
    him.set(face(track(t,[[0,{...seated,neck:[0,.35,0]}],[.45,{...seated,neck:[0,-.55,0],bend:[0,.1,0]}],[1.05,{...seated,neck:[0,-.62,0],bend:[0,.05,0]}],[1.35,crouch],[1.6,shield],[1.05+hit,shield],[1.05+hit+.2,crushed]]),-PI/2+.25),new V(x,bed+.12,36.95),{day:.62,storm:.75,sun:new V(0,1,.1),frost:.2})
    if(u>-.35)pour(k,u+.74,bed,{rate:.7,wide:1.7})
    for(let i=0;i<40;i++){const s=(i*.618)%1,y=9-((i*.37)%1*3+t*(3+3*s))%9;out.push([x-1.5+3*((i*.71)%1),bed+y,36.3+1.3*((i*.29)%1),.010+.022*s,i,i,.6*smooth(t/.3),1])}
    cam.fov=1.16;aim(cam,new V(x+1.55-.1*t,bed+.30,36.45),new V(x-.02,bed+mix(.75,1.55,smooth(t/1)),36.99),.3+1.1*smooth(t)+5*burst(u,hit,.3),t)
    k.look=PIT;k.grade=[.78,.89,1];k.white=smooth((t-1.95)/.35)
   }else{
    // White, then quiet. The snow has lifted him most of the way out.
    pit.state('full')
    const u=t-2.35,y=top-FULL,rise=track(u,[[0,pose({at:[0,-.28,0],rot:[0,.9,0],bend:[0,.3,0],neck:[0,-.2,0],hl:[-.2,.2,.4],hr:[.2,.2,.4],kl:[-.2,-.3,1],kr:[.2,-.3,1],tool:[-1,-1]})],
     [.75,pose({at:[0,-.20,0],rot:[0,.8,0],bend:[0,.3,0],neck:[0,-.3,0],hl:[-.24,.12,.4],hr:[.2,.22,.42],kl:[-.2,-.3,1],kr:[.2,-.3,1],tool:[-1,-1]})],
     [1.45,pose({at:[0,.42,0],rot:[0,.55,0],bend:[0,.2,0],neck:[0,-.3,0],hl:[-.26,-.36,.3],hr:[.24,-.36,.3],FL:[-.2,.05,.1],FR:[.2,.08,-.24],fw:[1,1],tool:[-1,-1]})],
     [2.05,pose({at:[0,.86,0],rot:[0,.05,0],bend:[0,-.08,0],neck:[0,-.62,0],hl:[-.2,-.43,.12],hr:[.2,-.43,.12],FL:[-.18,.05,.1],FR:[.18,.08,-.08],fw:[1,1],tool:[-1,-1]})],
     [2.65,pose({at:[0,.90,0],rot:[0,.0,0],bend:[0,-.14,0],neck:[0,-.70,0],hl:[-.24,-.42,.08],hr:[.24,-.42,.08],FL:[-.18,.05,.1],FR:[.18,.08,-.08],fw:[1,1],tool:[-1,-1]})]])
    him.set(face(rise,PI/2-.45),new V(x,y+pit.heap(x,36.95)*1.3,36.95),{day:mix(.6,1,smooth(u/2)),storm:.45,sun:new V(-.2,1,.2),frost:.45})
    for(let i=0;i<130;i++){const s=(i*.618)%1,a=i*2.399;out.push([x+cos(a)*3.2*s,y+.2+2.6*((i*.37)%1)+.25*u,36.95+sin(a)*.95,1.0+.8*s+.5*u,a+u*.3,i*.31,.95*(1-smooth((u-.05-.5*s)/.75)),.85])}
    for(let i=0;i<46;i++){const v=u-.70-((i*.29)%1)*.5;if(v<0)continue;const a=i*2.399,q=.5+((i*.37)%1);k.lumps.push([x+cos(a)*(.2+1.0*v*q),max(y+.02,y+.25+2.1*v*q-4.9*v*v),36.95+sin(a)*(.15+.7*v*q),.012+.045*((i*.61)%1)**2,v*6+a,v*4+i])}
    cam.fov=.98;aim(cam,new V(x+3.3-.12*u,y+.85,36.45),new V(x,y+.95+.85*smooth(u/2),37),.12,t)
    k.look=PIT;k.grade=[.90,.96,1];k.white=1-smooth(u/.55)
   }
  }},
 {d:3,id:1,clock:40,calm:true,lead:['HE'],punch:'CLIMBED',tail:'OUT',hit:.7,size:260,
  frame(t,cam,k){
   // Two axes, one edge.
   const {pit,him,ground:g,lumps}=k,{x0,top}=pit,x=x0-3;pit.state('full')
   const edge=g(x,LOW),wallZ=37+pit.wall(x,.5,-1),q=[PI,.22,0]
   // Axe tips bite the snow beyond the rim. The fists follow from the shaft.
   const hold=(dx,dz,dy=0)=>[dx,edge+dy-top+.02,LOW-dz-37+.0]
   const base=(y,z,lean,o)=>pose({at:[0,y,z],rot:[PI,lean,0],bend:[0,.12,0],neck:[0,-.35,0],tool:[1,1],tl:q,tr:q,hw:[1,1],el:[-.7,-.8,-.2],er:[.7,-.8,-.2],kl:[-.35,.1,1],kr:[.35,.1,1],bl:[PI-.1,-.35,0],br:[PI+.1,-.35,0],fw:[1,1],...o})
   const near=wallZ-37+.42,sw=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2+.22,(a[2]+b[2])/2+.12]
   const HL0=hold(.24,-.30,-.62),HL1=hold(.24,.16,.10),HR0=hold(-.24,-.30,-.35),HR1=hold(-.24,.22,.10),HR2=hold(-.26,.62,.12),HL2=hold(.26,.80,.12)
   const foot=(dx,dy,dz=-.13)=>[dx,edge-top+dy,near-.42-dz+.02]
   const keys=[[0,base(edge-top-1.45,near,.05,{HL:HL0,HR:HR0,FL:foot(.17,-2.05),FR:foot(-.17,-2.25)})],
    [.22,base(edge-top-1.38,near,.05,{HL:HL0,HR:sw(HR0,HR1),FL:foot(.17,-2.05),FR:foot(-.17,-2.25)})],
    [.38,base(edge-top-1.32,near,.05,{HL:HL0,HR:HR1,FL:foot(.17,-2.05),FR:foot(-.17,-2.25)})],
    [.85,base(edge-top-1.0,near,.08,{HL:sw(HL0,HL1),HR:HR1,FL:foot(.17,-1.55),FR:foot(-.17,-2.0)})],
    [1.02,base(edge-top-.95,near,.08,{HL:HL1,HR:HR1,FL:foot(.17,-1.55),FR:foot(-.17,-1.9)})],
    [1.65,base(edge-top-.30,near-.10,.35,{HL:HL1,HR:HR1,FL:foot(.17,-1.05),FR:foot(-.17,-.95)})],
    [2.0,base(edge-top+.12,near-.55,.80,{HL:HL1,HR:HR2,FL:foot(.17,-.55),FR:foot(-.17,-.6),neck:[0,-.6,0]})],
    [3.0,base(edge-top+.40,near-1.05,.95,{HL:HL2,HR:HR2,FL:foot(.17,-.20),FR:[-.18,edge-top+.12,near-.95],neck:[0,-.8,0]})]]
   him.set(track(t+.42,keys),new V(x,top,37),{day:1,storm:.2,sun:new V(-.45,.75,-.45),frost:.75})
   for(const [at,dx,dz] of [[.38,-.24,.22],[1.02,.24,.16],[2.0,-.26,.62],[2.5,.26,.8]])for(let i=0;i<14;i++){
    const v=t+.42-at;if(v<0||v>.9)continue;const a=i*2.399
    lumps.push([x+dx+cos(a)*.5*v,edge+.08+(1.1+.8*((i*.37)%1))*v-4.9*v*v,LOW-dz+sin(a)*.5*v,.012+.028*((i*.61)%1),v*9+a,v*7])
    k.out.push([x+dx+cos(a)*.35*v,edge+.1+.35*v,LOW-dz+sin(a)*.35*v,.08+.4*v,a,i*.3,.5*(1-v/.9),1])
   }
   const cx=x+1.15-.10*t,cz=32.75-.25*t;cam.fov=.80;aim(cam,new V(cx,g(cx,cz)+.55+.12*t,cz),new V(x+.02,edge+mix(.30,1.30,smooth((t-.6)/1.9)),LOW),.2+1.3*burst(t,.38,.12)+1.3*burst(t,1.02,.12),t);k.look=SKY
  }},
 {d:2.6,id:0,clock:26,calm:true,z:44,lead:['DAY 6'],punch:'FOUND ALIVE',hit:.8,size:215,
  frame(t,cam,k){
   const {r,him,a,b,ground:g}=k,path=d=>[r.line(52-d)+1.2,52-d];b.hide();a.hide()
   him.set(crawl({far:1+t*.42,path,ground:g,time:t*1.4}),V.Zero(),{day:1,storm:.15,frost:.4})
   const z=51-t*.42,x=r.line(z)+1.2,cz=z-2.05,cx=x+.85-.1*t;cam.fov=.82
   aim(cam,new V(cx,g(cx,cz)+.36,cz),new V(x,g(x,z)+.52,z-.25),.16,t);k.look=SKY
  }},
 {d:2.4,id:0,clock:26,calm:true,z:44,lead:['HE IS ALIVE'],punch:'BECAUSE…',hit:.75,size:225,
  frame(t,cam,k){
   // Help reaches him from below. He looks back up as the rumble returns.
   const {r,him,a,b,ground:g}=k,z=49.6,x=r.line(z)+1.2,y=g(x,z)
   const up=smooth((t-.9)/.7),p=crawl({far:.2+.12*smooth(t),path:d=>[r.line(50-d)+1.2,50-d],ground:g,time:t*1.4})
   p.neck=[.9*up,-.80-.1*up,0];p.at=[p.at[0],p.at[1]-.05*up,p.at[2]]
   him.set(p,V.Zero(),{day:1,storm:.15,frost:.4})
   for(const [who,o,s,ph] of [[a,-1.0,0,.1],[b,.95,1.5,.6]]){
    const stop=6.6-s*.55,far=min(stop,t*3.3+.4),path=d=>[mix(r.line(41)+1.2+o*1.6,x+o,clamp(d/7)),41.6-s+d],run=1-smooth((t*3.3+.4-stop+.5)/.7)
    const q=walk({far,phase:ph,stride:.74,path,ground:g,lean:.22*run+.05}),[px,pz]=path(far),kneel=pose({at:[px,g(px,pz)+.50,pz],rot:[-.35*Math.sign(o),.35,0],bend:[0,.35,0],neck:[0,.2,0],hl:[-.1,-.22,.44],hr:[.1,-.22,.44],FL:[px-.15,g(px-.15,pz+.25)+.11,pz+.28],FR:[px+.17,g(px+.17,pz-.4)+.16,pz-.42],fw:[1,1],br:[.1,1.1,0],kr:[.2,-.8,.6]})
    who.set(blend(kneel,q,run),V.Zero(),{day:1,storm:.15})
   }
   const cz=z+2.3-.15*t,cx=x+1.15-.1*t;cam.fov=.92
   aim(cam,new V(cx,g(cx,cz)+.95,cz),new V(x-.1,y+1.0,z-1.1),.12+1.6*smooth((t-1.2)/1.2),t);k.look=SKY
  }}
]
