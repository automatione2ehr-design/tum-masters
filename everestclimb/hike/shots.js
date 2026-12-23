// "Me before a hike / me after a hike". Twenty seconds of dancing at 144 beats
// a minute, then ten seconds of being carried home. Every shot is drawn from
// the time alone, like the avalanche reel, and uses its actor.
import {actor,pose,blend,walk,clamp,smooth,mix} from '../avalanche/actor.js?v=1'
import {powder,blocks} from '../avalanche/snow.js?v=2'
const B=BABYLON,V=B.Vector3,{sin,cos,min,max,abs,PI,floor,tanh,sqrt}=Math
export const options={label:'',score:'../hike/score.aac?v=1'}
const TEMPO=144/60,STAGE=30
// A swing that snaps from side to side and rests on the beat.
const snap=(b,k=2.2)=>tanh(k*sin(PI*b))/tanh(k),bounce=b=>abs(sin(PI*b)),pulse=b=>Math.exp(-(b%1)*4)
const ground0=[[-.2,.07,.02],[.2,.07,-.02]],stand=(o={})=>pose({at:[0,.90,0],FL:ground0[0],FR:ground0[1],fw:[1,1],bl:[-.25,0,0],br:[.25,0,0],kl:[-.3,.05,1],kr:[.3,.05,1],tool:[-1,-1],...o})
const moves=[
 // The floss, far too hard.
 b=>{const s=snap(b),z=cos(PI*floor(b+.5)/1)*.24
  return stand({at:[-.13*s,.86+.03*bounce(b),0],rot:[.12*s,0,.20*s],bend:[-.25*s,.10,-.34*s],neck:[-.2*s,-.08,.28*s],
   hl:[.04+.40*s,-.38,z],hr:[-.04+.40*s,-.38,-z],el:[-1,.2,-.3],er:[1,.2,-.3]})},
 // Running on the spot, knees to the chest.
 b=>{const s=snap(b,1.4),l=max(0,s),r=max(0,-s),hop=.10*bounce(b)
  return stand({at:[0,.86+hop,-.03],rot:[.18*s,.10,0],bend:[-.45*s,.16,.08*s],neck:[.3*s,-.12,.2*sin(PI*b/2)],
   FL:[-.17,.07+.52*l+hop*l,.02+.32*l-.22*r],FR:[.17,.07+.52*r+hop*r,.02+.32*r-.22*l],bl:[-.1,.5*r+.2*l,0],br:[.1,.5*l+.2*r,0],
   hl:[-.10,-.10-.24*l+.42*r,.16+.26*r-.22*l],hr:[.10,-.10-.24*r+.42*l,.16+.26*l-.22*r],el:[-.7,-1,-.6],er:[.7,-1,-.6]})},
 // An inflatable tube man outside a car dealer.
 b=>{const w=sin(PI*b/1),v=sin(PI*b/2+1),u=sin(PI*b*1.5+2)
  return stand({at:[.10*w,.86+.04*bounce(b),0],rot:[.4*v,.10*u,-.16*w],bend:[.5*v,.10+.42*u,.62*w],neck:[.5*u,.25*v,.5*w],
   hl:[-.22+.26*w,.34+.12*v,.10+.26*u],hr:[.22+.26*sin(PI*b+.9),.36-.12*v,.10-.26*u],el:[-1,.2*u,-.6],er:[1,-.2*u,-.6],
   FL:[-.28,.07,.04],FR:[.28,.07+.16*max(0,w),-.02]})},
 // Squat kicks.
 b=>{const s=snap(b,1.7),l=max(0,s),r=max(0,-s),up=.10*bounce(b)
  return stand({at:[0,.42+up,-.08],rot:[.10*s,.06,.08*s],bend:[-.1*s,.16,-.06*s],neck:[0,-.24+.18*pulse(b),.12*s],
   FL:[-.17-.06*l,.08+.30*l,.10+.60*l],FR:[.17+.06*r,.08+.30*r,.10+.60*r],bl:[-.2,-.75*l+.25*(1-l),0],br:[.2,-.75*r+.25*(1-r),0],kl:[-.55,.3,1],kr:[.55,.3,1],
   hl:[.27,-.13,.27],hr:[-.25,-.19,.31],el:[-1,-.1,.4],er:[1,-.1,.4]})},
 // Disco, with everything from the hips. The second half is a spin.
 b=>{const s=snap(b/1,1.6),k=.5+.5*s,turn=b%8>=4?2*PI*smooth((b%8-4)/3.4):0,h=.5-.5*cos(2*PI*b)
  return stand({at:[.10*s,.84+.03*h,.10*h-.03],rot:[turn,-.28*h+.08,.16*s],bend:[.25*s,.30*h,-.22*s],neck:[-.35*s,-.22*k,-.1*s],
   hl:[-.26,-.30,.02],hr:[mix(-.36,.36,k),mix(-.30,.40,k),mix(.28,.10,k)],el:[-1,-.1,-.6],er:[1,-.3,-.1],
   FL:turn?[-.2*cos(turn),.07+.06*h,.2*sin(turn)]:ground0[0],FR:turn?[.2*cos(turn),.07+.06*(1-h),-.2*sin(turn)]:ground0[1],bl:[turn-.25,0,0],br:[turn+.25,0,0]})},
 // Air guitar, then one jump too many.
 b=>{const s=snap(b),f=sin(2*PI*b),h=pulse(b),k=b%8,j=k>6?k-6:0,air=j?max(0,1.15*sin(PI*min(1,j/1.7))):0
  const rock=stand({at:[0,.76+.03*h,-.04],rot:[.35,-.18,0],bend:[-.12,-.10+.34*h,.12*s],neck:[.1,.75*h-.15,.15*s],
   FL:[-.38,.07,.14],FR:[.36,.07,-.16],hl:[-.34,.02+.05*s,.32],hr:[-.02,-.38+.14*f,.26],el:[-.8,-1,0],er:[1,-.3,-.3]})
  const star=stand({at:[0,.88+.62*air,0],rot:[0,-.05,0],bend:[0,-.12,0],neck:[0,-.3,0],hl:[-.36,.36,.05],hr:[.36,.36,.05],el:[-1,-.4,-.3],er:[1,-.4,-.3],
   FL:[-.2-.38*air,.07+.62*air,0],FR:[.2+.38*air,.07+.62*air,0],bl:[-.3,.4*air,0],br:[.3,.4*air,0]})
  return j?blend(rock,star,smooth(j/.35)):rock}
]
// The first beat of the reel picks up the arm he lifts in the last one.
const alive=stand({at:[0,.88,0],rot:[0,-.05,.05],bend:[0,-.08,-.1],neck:[0,-.25,.1],hl:[-.24,-.30,.10],hr:[.20,.44,.10],er:[1,-.3,-.2]})
function dance(b){
 const i=min(5,floor(b/8)),k=b-i*8;let p=moves[i](b)
 if(i&&k<.5)p=blend(moves[i-1](b),p,smooth(k/.5))
 if(b<.9)p=blend(alive,p,smooth((b-.25)/.65))
 return p
}
const watcher=(k,o)=>stand({at:[0,.955,0],bend:[0,.05+.012*sin(k*2),0],hl:[.25,-.17,.24],hr:[-.23,-.22,.28],el:[-1,-.3,.3],er:[1,-.3,.3],...o})
export async function set(id,scene,r){
 const kit={scene,r,out:[],lumps:[],ground:(x,z)=>r.ground(x,z),snow:powder(scene,500),stone:blocks(scene,60)}
 kit.him=await actor(scene);kit.a=await actor(scene,[.05,.20,.62]);kit.b=await actor(scene,[.62,.42,.03])
 kit.him.mesh.name='him';kit.a.mesh.name='friend';kit.b.mesh.name='other';return kit
}
let land=()=>-1e9
// The camera stays above the snow, however low a shot asks it to go.
const aim=(cam,p,q)=>{cam.updateUpVectorFromRotation=true;p.y=max(p.y,land(p.x,p.z)+.34);cam.position.copyFrom(p);cam.setTarget(q)}
const party=[[1,.965,.94],[.95,.98,1],[1,.95,.985],[.96,1,.975]]
// Eight beats, one move, one camera.
function round(i,camera){
 return {d:20/6,id:0,z:60,clock:30,calm:true,hit:-1,first:i===0,size:230,lead:[],punch:'ME BEFORE',tail:'A HIKE',
  frame(t,cam,k){
   const {r,ground:g}=k;land=g;const b=i*8+t*TEMPO,x=r.line(STAGE)+.2,y=g(x,STAGE),light={day:1,storm:.1,frost:.04}
   k.him.set(dance(b),new V(x,y+.0,STAGE),light)
   // Two friends who did not ask for this.
   const look=(who,dx,dz,o)=>{const X=x+dx,Z=STAGE+dz,turn=Math.atan2(-dx,-dz);who.set(watcher(b/TEMPO+dx,{...o,rot:[turn,0,0],bl:[turn-.2,0,0],br:[turn+.2,0,0],
    FL:[-.17*cos(turn),.07,.17*sin(turn)],FR:[.17*cos(turn),.07,-.17*sin(turn)]}),new V(X,g(X,Z),Z),light)}
   // The one in blue never joins in. The one in yellow does not last.
   const no=i>=1&&i<5?.45*sin(b*PI/2)*smooth(t):0,palm=i===5?smooth(t*2):0
   look(k.a,-1.35,-1.5,{neck:[no,.05+.30*palm,0],hr:[-.23+.02*palm,-.22+.36*palm,.28],er:[1,-.3-.5*palm,.3-.3*palm]})
   if(i<3)look(k.b,1.45,-1.9,{at:[0,.955-(i===2?.05*bounce(b)*smooth(t):0),0],neck:[.05*sin(b),i===2?.16*bounce(b)*smooth(t):.03,.10*sin(b*.4)]})
   else{
    const X=x+1.12,Z=STAGE-1.35,q=i===3?moves[0](b):i===4?moves[2](b):dance(b),warm=i===3?smooth(t/1.2):1
    k.b.set(blend(watcher(b/TEMPO,{}),q,warm),new V(X,g(X,Z),Z),light)
   }
   // Snow kicked up on the beat.
   for(let n=0;n<16;n++){const u=(b%1)/TEMPO,a=n*2.399;k.out.push([x+cos(a)*(.2+1.1*u),y+.05+.5*u*(.5+n%3*.3),STAGE+sin(a)*(.2+1.1*u),.07+.5*u,a,n*.37,.42*(1-(b%1)),1])}
   camera(t,cam,b,x,y,k);cam.fov*=(1-.030*pulse(b))*(b%8>=4&&i<5?.86:1);k.grade=party[floor(b/2)%4]
  }}
}
const S=STAGE
const front=(t,cam,b,x,y)=>{cam.fov=.80;aim(cam,new V(x+.25-.12*t,y+.95,S+4.5-.12*t),new V(x,y+1.50,S))}
export const shots=[
 round(0,front),
 round(1,(t,cam,b,x,y)=>{cam.fov=.92;aim(cam,new V(x-1.7+.45*t,y+.45,S+3.4),new V(x,y+1.55,S))}),
 round(2,(t,cam,b,x,y)=>{cam.fov=.82;aim(cam,new V(x+.5*sin(t*1.2),y+1.0,S+4.7-.2*t),new V(x,y+1.62,S))}),
 round(3,(t,cam,b,x,y)=>{cam.fov=.92;aim(cam,new V(x+1.3-.35*t,y+.40,S+2.9),new V(x,y+1.22,S))}),
 round(4,(t,cam,b,x,y)=>{cam.fov=.82;aim(cam,new V(x-.9+.5*t,y+.9,S+4.2),new V(x,y+1.52,S))}),
 round(5,(t,cam,b,x,y)=>{const j=clamp((t-2.4)/.5);cam.fov=.90;aim(cam,new V(x+.7-.2*t,y+.40,S+3.8+.5*j),new V(x,y+1.55+.25*j,S))}),
 ...[0,1].map(half=>({d:5,id:0,z:60,clock:388,calm:true,hit:-1,size:230,lead:[],punch:'ME AFTER',tail:'A HIKE',
  frame(t,cam,k){
   const {r,ground:g,him,a}=k;land=g;const T=t+half*5,path=d=>[r.line(30+d)-.1,30+d],light={day:.62,storm:.55,frost:.5};k.a.bare||(k.a.unpack(),k.a.bare=true)
   // The other dancer did not make it either.
   const bz=29.2,bx=r.line(bz)-1.0,by=g(bx,bz)
   k.b.set(pose({at:[0,.16,0],rot:[2.5,1.50,0],bend:[0,.04,.05],neck:[.5,.05,0],HL:[-.62,.06,-.25],HR:[.05,.06,-.86],hw:[1,1],el:[-1,.3,0],er:[1,.3,0],
    fl:[-.24,-.86,-.03],fr:[.26,-.80,-.05],kl:[-.4,0,1],kr:[.5,0,1],bl:[-.5,1.1,0],br:[.5,1.1,0],tool:[-1,-1]}),new V(bx,by,bz),light)
   const far=1+T*.52,p=walk({far,stride:.40,path,ground:g,lean:.30,loose:.45,time:T})
   p.hl=[-.11,-.43,.04];p.hr=[.11,-.43,.04];p.el=[-.35,-.2,-1];p.er=[.35,-.2,-1];p.neck=[0,-.10+.05*sin(T*2),0];p.tool=[-1,-1]
   const c=a.set(p,V.Zero(),light),yaw=p.rot[0],F=new V(sin(yaw),0,cos(yaw)),R=new V(cos(yaw),0,-sin(yaw)),at=(o,x,y,z)=>{const q=o.add(R.scale(x)).add(F.scale(z));return [q.x,q.y+y,q.z]}
   // Hanging off his friend like a wet coat. At the very end one arm hears it.
   const sway=sin(2*PI*far/.8),wake=half?smooth((t-3.75)/.45):0,tap=wake*.5*(1-cos(2*PI*max(0,t-3.75)*TEMPO))
   const seat=at(c.pelvis,.02*sway,.27,-.25),low=new V(...seat)
   const rest=at(c.chest,.17,-.02,.30),up=at(c.chest,.34,.52+.07*tap,.02)
   him.set(pose({at:seat,rot:[yaw,.42,.05*sway],bend:[.04,.26-.10*wake,.06+.05*sway],neck:[mix(.35,0,wake),mix(.42,-.10,wake)+.10*tap+.03*sin(T*3),mix(.55,.15,wake)],
    HL:at(c.chest,-.15+.02*sway,-.06,.30),HR:[0,1,2].map(i=>mix(rest[i],up[i],wake)),hw:[1,1],el:[-1,.5,.1],er:[1,mix(.5,-.2,wake),.1],
    FL:at(low,-.30,-.56,.24+.05*sway),FR:at(low,.30,-.56,.24-.05*sway),fw:[1,1],kl:[-.55,.15,1],kr:[.55,.15,1],bl:[yaw-.35,.55,0],br:[yaw+.35,.55,0],tool:[-1,-1]}),V.Zero(),light)
   for(let n=0;n<150;n++){const s=(n*.618)%1,y=3.4-((n*.377)%1*3.4+T*(.35+.3*s))%3.4;k.out.push([c.chest.x-2.6+5.2*((n*.713)%1)+.15*sin(T+n),g(c.chest.x,c.chest.z)+y,c.chest.z-2+4.4*((n*.291)%1),.010+.013*s,n,n,.85,1.1])}
   if(half){cam.fov=.80;aim(cam,new V(c.chest.x-2.0+.10*t,g(c.chest.x-2,c.chest.z+2.1)+1.05,c.chest.z+2.2-.05*t),new V(c.chest.x-.02,c.chest.y+.52,c.chest.z-.10))}
   else{cam.fov=.80;aim(cam,new V(c.chest.x+2.25-.12*t,g(c.chest.x+2.2,c.chest.z+2.7)+1.10,c.chest.z+2.65-.05*t),new V(c.chest.x+.02,c.chest.y+.38,c.chest.z-.16))}
   const warm=half?smooth((t-4.2)/.8)*.25:0;k.grade=[.70+warm,.80+warm*.7,1];k.look={shade:[.55,.63,.75]}
  }}))
]
