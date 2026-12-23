// Full-body pose for the third-person climber. Feet come from stride.js as
// fixed contacts in the world. The hips ride over the loaded leg, the spine
// counter-rotates, and each hand has a job: swing, lean on the axe, slide
// along a ladder rope or hang from a planted pick. Nothing here feeds back
// into the physics.
import {clamp} from './route.js?v=26'
import {ambience} from './ambience.js?v=26'
const B=BABYLON,V=B.Vector3,Q=B.Quaternion,{sin,cos,atan,atan2,exp,hypot,sqrt,min,max,abs,PI,floor}=Math
const X=V.Right(),Y=V.Up(),Z=V.Forward()
const turn=(axis,a)=>Q.RotationAxis(axis,a)
const spin=(v,q)=>v.applyRotationQuaternion(q)
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)}
const flat=(a,b)=>a.subtract(b.scale(V.Dot(a,b))).normalize()
// Rotation whose y axis is the given direction and z axis is nearest to side.
function frame(dir,side){
 const y=dir.normalizeToNew(),z=flat(side,y)
 return Q.RotationQuaternionFromAxis(V.Cross(y,z),y,z)
}
// Shaft grip and pick tip of the axe in its own space.
const HEAD=.445,SPIKE=-.255,TIP=[.34,.205]
export function body(rig,r){
 const {rest,grip,bones,sole}=rig.meta
 const at=k=>V.FromArray(rest[k]),id=k=>bones.indexOf(k)
 const joint=Object.fromEntries(Object.keys(rest).map(k=>[k,at(k)]))
 const surface=(x,z)=>r.gap(z)?r.height(z)+.14:r.ground(x,z)
 const sides=['L','R'].map((s,i)=>{
  const j=k=>joint[s+k],S=j('arm'),E=j('fore'),W=j('hand'),H=j('thigh'),K=j('shin'),A=j('foot')
  const reach=W.subtract(S).normalize(),leg=A.subtract(H).normalize()
  const bend=V.Cross(reach,flat(E.subtract(S),reach)),hinge=V.Cross(leg,flat(Z,leg))
  const g=grip[s],G=V.FromArray(g.point)
  return {s,i,sign:i?1:-1,ids:Object.fromEntries(['clav','arm','fore','hand','thigh','shin','foot','toe'].map(k=>[k,id(s+k)])),axe:id('axe'+s),
   S,E,W,H,K,A,T:j('toe'),C:j('clav'),
   upper:V.Distance(S,E),lower:V.Distance(E,W),thigh:V.Distance(H,K),shin:V.Distance(K,A),
   qUpper:Q.Inverse(frame(E.subtract(S),bend)),qLower:Q.Inverse(frame(W.subtract(E),bend)),
   qThigh:Q.Inverse(frame(K.subtract(H),hinge)),qShin:Q.Inverse(frame(A.subtract(K),hinge)),
   along:W.subtract(E).normalize(),qHand:Q.Inverse(frame(V.FromArray(g.axis),V.FromArray(g.fwd))),grip:G.subtract(W),
   ankle:new V(0,A.y-sole,-.06),knee:null,
   // A planted pick, and the swing that moves it to the next hold.
   hold:null,from:null,goal:null,swing:1,pace:.4,struck:false}
 })
 // The reels keep the light they were graded with.
 const around=globalThis.everestReel?null:ambience(r)
 const ease={}
 const follow=(key,value,rate,dt)=>ease[key]=key in ease?ease[key]+(value-ease[key])*(1-exp(-rate*dt)):value
 function reset(){for(const k in ease)delete ease[k];for(const a of sides){a.hold=a.from=a.goal=null;a.swing=1;a.struck=false;a.cane=a.kneeOut=a.elbowOut=null;a.line=null;a.peel=a.kick=0}}
 // Two-link limb in the plane of a hint. Returns the joint and the end reached.
 // The bend direction carries over between frames, so an elbow swings round
 // instead of flipping when the hand passes in line with the hint.
 function solve(a,b,l1,l2,hint,part,key,face,rate){
  const d=b.subtract(a),full=(l1+l2)*.997,len=clamp(d.length(),abs(l1-l2)+.02,full)
  if(d.lengthSquared()<1e-8)d.set(0,-1,0)
  d.normalize()
  const along=(len*len+l1*l1-l2*l2)/(2*len),want=hint.normalizeToNew()
  want.subtractInPlace(d.scale(V.Dot(want,d)))
  const back=Q.Inverse(face),was=part[key]
  let out=want
  if(was){const k=1-exp(-rate);out=spin(was,face).scale(1-k).add(want.scale(k))}
  out=out.lengthSquared()>1e-6?flat(out,d):flat(hint.add(new V(.01,.02,.03)),d)
  part[key]=spin(out,back)
  return {mid:a.add(d.scale(along)).add(out.scale(sqrt(max(0,l1*l1-along*along)))),end:a.add(d.scale(len)),plane:V.Cross(d,out)}
 }
 // Muscle and padding stop a limb folding flat. Ease a target that is too
 // close to the joint back out to `least`, along a direction of `away`.
 function fold(joint,target,least,away){
  const d=target.subtract(joint),len=d.length(),soft=least*1.3
  if(len>=soft)return target
  const k=len/soft,out=d.scale(1/least).add(away.scale(.9*(1-k*k))).normalize()
  return joint.add(out.scale(least+(soft-least)*k*k))
 }
 // Hip to ankle with the knee bent by this many degrees.
 const span=(a,deg)=>sqrt(a.thigh*a.thigh+a.shin*a.shin+2*a.thigh*a.shin*cos(deg*PI/180))
 // Where each foot is in its own cycle: down from 0 to .6, swinging to 1.
 const cycle=(ph,i)=>((ph/(2*PI)+(i?0:.5))%1+1)%1
 // Hand rotation for a grip axis (toward the thumb) and knuckle direction.
 const hand=(a,axis,fwd)=>frame(axis,fwd).multiply(a.qHand)
 let lastX,lastZ,lastPhase=0,rate=4
 function pose({p,s,yaw,look,pitch,dt,boots,motion,cover,cheer=0}){
  rate+=((abs(motion.phase-lastPhase)<1?(motion.phase-lastPhase)/dt:rate)-rate)*(1-exp(-dt*5));lastPhase=motion.phase
  if(lastX===undefined||hypot(p.x-lastX,p.z-lastZ)>2)reset()
  lastX=p.x;lastZ=p.z
  const go=motion.weight,ph=motion.phase,flow=(k,v,rate)=>follow(k,v,rate,dt)
  const head=new V(sin(yaw),0,cos(yaw)),right=new V(cos(yaw),0,-sin(yaw)),face=turn(Y,yaw)
  // Terrain in front of the climber, along the direction they face.
  const here=surface(p.x,p.z)
  const ahead=(surface(p.x+head.x*.45,p.z+head.z*.45)-surface(p.x-head.x*.35,p.z-head.z*.35))/.8
  const grade=flow('grade',clamp(ahead,-2.2,2.2),7)
  const steep=max(smooth((grade-.72)/.24),s.plant?smooth((grade-.4)/.2):0,s.arrest?1:0)
  const climb=flow('climb',s.ladder?0:steep,7),ladder=flow('ladder',s.ladder?1:0,6)
  const brace=flow('brace',s.arrest?1:0,9),stumble=flow('stumble',s.stumble,9)
  const idle=1-go,tired=flow('tired',idle*clamp((38-s.energy)/22)*(1-climb)*(1-ladder)*(s.motion<.1?1:0),2.2)
  const uphill=clamp(grade,0,1),down=clamp(-grade,0,1),walk=go*(1-climb)
  const surge=flow('surge',clamp(s.accelX*head.x+s.accelZ*head.z,-6,6),6)
  const bank=flow('bank',clamp(s.accelX*right.x+s.accelZ*right.z,-5,5),5)
  const breath=sin(s.breath),effort=1-s.energy/100,c=cos(ph),w=sin(ph)
  const vigor=clamp(s.motion/1.6,.35,1.1)
  // Weight drifts from leg to leg while standing.
  const drift=idle*(1-climb)*(1-tired)*sin(s.breath*.19+1)
  const lean=.06+.05*walk*vigor+.34*uphill*(1-climb)-.10*down+(.62-.42*smooth((grade-1.5)/.7))*atan(1/max(grade,.6))*climb+.012*surge*(1-climb)+.05*effort+.62*tired+.34*brace+.18*stumble+.05*ladder
  const shift=.026*w*go+.030*drift+.03*s.balance
  // On a climb the body rests while a foot and the opposite axe move, then the
  // legs stand up on the new hold. This takes the glide out of each step.
  const tilt=1/hypot(1,grade),heave=.13*s.strideLength*sin(2*ph-.75)*climb*go
  // Hips stay above the loaded foot and as high as that leg allows.
  const root=p.add(right.scale(shift)).add(head.scale(-.015-.07*climb*smooth((grade-1.2)/.8)+.02*uphill*(1-climb)-.10*tired-.06*down+heave*tilt))
  // Walking hips travel in a smooth line with a small rise over each planted
  // foot. The line is as high as the loaded leg allows at every point of the
  // step, so the knee gives after the heel lands and straightens under load.
  const g=clamp(grade,-.9,2.2),near=s.strideLength/hypot(1,g),ahead0=(motion.reach||.5)*near
  const forth=(root.x-p.x)*head.x+(root.z-p.z)*head.z,bob=(.019+.13*down)*walk,least=6+6*uphill+12*climb+2*down
  let line=Infinity
  for(let k=0;k<8;k++){
   const u=.05+k*(.31+.12*climb+min(.11,.35*uphill)*(1-climb))/7
   const x=ahead0-2*near*u,d=x-.05-forth,L=span(sides[0],least)
   line=min(line,g*x+sides[0].ankle.y+sqrt(max(.04,L*L-d*d))-bob*cos(4*PI*(u-.27)))
  }
  line+=p.y-.91+.022+.010*walk+bob*cos(2*ph-.27*4*PI)
  let high=Infinity,cap=Infinity
  for(const [i,a] of sides.entries()){
   const boot=boots[i]
   a.boot=Q.RotationYawPitchRoll(boot.rotation.y,boot.rotation.x,boot.rotation.z)
   a.foot=boot.position.add(spin(a.ankle,a.boot))
   const hx=root.x+right.x*a.sign*.113,hz=root.z+right.z*a.sign*.113
   const length=span(a,10+10*down+16*climb),gap=hypot(a.foot.x-hx,a.foot.z-hz)
   high=min(high,a.foot.y+sqrt(max(.09,length*length-gap*gap))+(boot.free||0)*.5)
   const u=a.u=cycle(ph,i),L=span(a,3),loaded=smooth(u/.08)*smooth((.5-u)/.1)
   cap=min(cap,a.foot.y+sqrt(max(.04,L*L-gap*gap))+(1-loaded)*.6)
  }
  high+=(min(line,cap)-high)*go
  high-=.10*stumble+.20*brace+.05*tired
  const ride=flow('ride',clamp(s.grounded||s.arrest?high-p.y:.03,-.46,.14),26)
  root.y=p.y+ride+joint.pelvis.y-joint.Lthigh.y+heave*grade*tilt-.02*climb*go
  // Spine: the pelvis follows the legs and the shoulders oppose it.
  const hips=face.multiply(turn(Y,-.10*c*walk-.05*c*climb*go)).multiply(turn(Z,.055*w*go+.05*drift-.02*bank-.05*s.balance)).multiply(turn(X,lean*.34))
  const belly=face.multiply(turn(Y,.02*c*walk)).multiply(turn(Z,-.01*w*go-.02*drift-.03*bank-.12*s.balance)).multiply(turn(X,lean*.66+.008*breath))
  const chest=face.multiply(turn(Y,(.13*c*walk+.10*(ease.reachR||0)-.10*(ease.reachL||0)))).multiply(turn(Z,-.032*w*go-.035*drift-.04*bank-.20*s.balance)).multiply(turn(X,lean-.022*breath*(1+effort)))
  const J={pelvis:root}
  J.belly=J.pelvis.add(spin(joint.belly.subtract(joint.pelvis),hips))
  J.chest=J.belly.add(spin(joint.chest.subtract(joint.belly),belly))
  J.neck=J.chest.add(spin(joint.neck.subtract(joint.chest),chest))
  // Eyes stay level and look where the camera looks, within a human range.
  const glance=flow('glance',clamp(atan2(sin(look-yaw),cos(look-yaw)),-.95,.95),6)
  const gaze=flow('gaze',clamp(.38*pitch-.24*grade*(1-climb)-.32*climb+.34*tired+.06*walk,-.75,.7),6)
  const neck=Q.Slerp(chest,face.multiply(turn(Y,glance*.45)).multiply(turn(X,gaze*.5+lean*.3)),.62)
  const skull=face.multiply(turn(Y,glance)).multiply(turn(Z,-.05*s.balance+.02*drift)).multiply(turn(X,gaze+.08*lean))
  J.head=J.neck.add(spin(joint.head.subtract(joint.neck),neck))
  // The load lags the shoulders a little on its straps.
  const sway=flow('sway',-.03*w*go-.02*bank,5),nod=flow('nod',lean-.012*surge,7)
  const pack=face.multiply(turn(Y,.05*c*walk)).multiply(turn(Z,sway-.1*s.balance)).multiply(turn(X,nod))
  const o=rig.mesh.position.copyFrom(p),put=(k,anchor,target,q)=>rig.bind(k,anchor,target.subtract(o),q)
  for(const [k,q] of [['pelvis',hips],['belly',belly],['chest',chest],['neck',neck],['head',skull]])put(id(k),joint[k],J[k],q)
  put(id('pack'),joint.chest,J.chest,pack)
  for(const [i,a] of sides.entries())leg(i,a)
  function leg(i,a){
   const hip=root.add(spin(a.H.subtract(joint.pelvis),hips))
   const out=.10+.03*climb+.05*(boots[i].free||0)+.10*brace
   const toes=new V(sin(boots[i].rotation.y),.12,cos(boots[i].rotation.y))
   // The trailing heel peels up off the ball of the foot as the hip passes,
   // which bends the knee into the swing. The rest of it fades in the air.
   const pivot=new V(0,0,.085+.075*climb),late=a.u>.3&&a.u<.6
   let peel=0
   if(go>.2&&!s.ladder&&boots[i].free<1&&late){
    const L=span(a,least+(32-10*climb)*smooth((a.u-.40)/.20))
    const ball=boots[i].position.add(spin(pivot,a.boot)),arm=a.ankle.subtract(pivot)
    const at=r=>ball.add(spin(arm,a.boot.multiply(turn(X,r))))
    if(V.Distance(at(0),hip)>L){
     let lo=0,hi=1.05
     for(let n=0;n<9;n++){const m=(lo+hi)/2;if(V.Distance(at(m),hip)>L)lo=m;else hi=m}
     peel=hi
    }
    a.peel=(a.peel||0)+(peel-(a.peel||0))*(1-exp(-dt*30));a.kick=a.peel
   }else a.peel=boots[i].free===1?(a.kick||0)*(1-smooth((a.u-.6)/.26))*go:(a.peel||0)*exp(-dt*16)
   if(a.peel>.002){
    const ball=boots[i].position.add(spin(pivot,a.boot))
    a.boot=a.boot.multiply(turn(X,a.peel));a.foot=ball.add(spin(a.ankle.subtract(pivot),a.boot))
   }
   a.foot=fold(hip,a.foot,.36,Y.scale(-1).add(head.scale(-.25)))
   const {mid,end,plane}=solve(hip,a.foot,a.thigh,a.shin,head.add(toes).add(right.scale(a.sign*out*2)).add(Y.scale(1.5*climb)),a,'kneeOut',face,dt*20)
   a.knee=mid
   put(a.ids.thigh,a.H,hip,frame(mid.subtract(hip),plane).multiply(a.qThigh))
   put(a.ids.shin,a.K,mid,frame(end.subtract(mid),plane).multiply(a.qShin))
   put(a.ids.foot,a.A,end,a.boot)
   put(a.ids.toe,a.T,end.add(spin(a.T.subtract(a.A),a.boot)),a.boot.multiply(turn(X,max(-.55,(boots[i].toe||0)-a.peel*.8*(1-climb)))))
  }
  // Slope basis for tools: along the fall line and out of the snow.
  const rise=clamp(ahead,-1.9,1.9),slopeUp=new V(head.x,rise,head.z).normalize(),out=V.Cross(slopeUp,right).normalize()
  if(out.y<0)out.scaleInPlace(-1)
  // On steep ice the shaft hangs close to the wall. On snow it stands off it.
  const stand=.47-.45*smooth((rise-.9)/.6)
  const pickPose=()=>frame(slopeUp.scale(.95).subtract(out.scale(stand)),out.scale(-1))
  function nextHold(a,shoulder,far){
   // The farthest placement the arm can still reach, slightly outside the shoulder.
   const q=pickPose(),tip=spin(new V(0,TIP[0],TIP[1]),q)
   let best,least=9
   for(let t=1.35;t>.15;t-=.05){
    const x=p.x+head.x*t+right.x*a.sign*.21,z=p.z+head.z*t+right.z*a.sign*.21
    const point=new V(x,surface(x,z)-.03,z)
    const grip=point.subtract(tip),span=V.Distance(grip,shoulder)
    if(span<least){least=span;best={point,grip,q}}
    if(span<(a.upper+a.lower)*far)break
   }
   return best
  }
  for(const a of sides){
   const {sign,i}=a,opposite=-sign*c           // this arm leads with the other leg
   const shrug=.03*breath*effort+.10*climb*(a.up||0)+.05*tired
   const collar=chest.multiply(turn(Z,sign*(shrug+.03)))
   const C=J.chest.add(spin(a.C.subtract(joint.chest),chest)),S=C.add(spin(a.S.subtract(a.C),collar))
   put(a.ids.clav,a.C,C,collar)
   // Free arm: hangs, swings from the shoulder and flexes on the way forward.
   const drive=walk*vigor*opposite,wide=.17+.05*effort+.25*abs(s.balance)*ladder+.35*stumble
   // The hand with the axe swings less, and a pack keeps both arms close.
   const upper=-.05+(i?.20:.27)*drive+lean*.35,fore=upper+.30+.20*max(0,drive)+.08*walk+.06*idle
   const swing=angle=>head.scale(sin(angle)).add(Y.scale(-cos(angle))).add(right.scale(sign*wide*cos(angle))).normalize()
   const low=swing(fore)
   let wrist=S.add(swing(upper).scale(a.upper)).add(low.scale(a.lower)).subtractInPlace(right.scale(sign*.035))
   let palm=hand(a,head.add(low.scale(-V.Dot(head,low))),low.subtract(right.scale(sign*.10)))
   let hint=head.scale(-1).add(right.scale(sign*.55)).add(Y.scale(-.25))
   const use=(k,W,q,pole)=>{if(k<.001)return;wrist=V.Lerp(wrist,W,k);palm=Q.Slerp(palm,q,k);if(pole)hint=V.Lerp(hint,pole,k)}
   let shaft=null
   if(i){
    // The axe is a walking cane whenever the slope brings the snow in reach.
    const cane=flow('cane',max(smooth((grade-.10)/.16),tired)*(1-climb)*(1-ladder),6)
    if(cane>.01){
     const u=((ph/(2*PI)+.5)%1+1)%1             // planted with the left foot
     const land=()=>{const e=go*.15*s.strideLength/.7+.14+.30*tired,x=p.x+head.x*e+right.x*.30,z=p.z+head.z*e+right.z*.30;return new V(x,surface(x,z)-.03,z)}
     if(!a.cane||V.Distance(a.cane,p)>1.6)a.cane=land()
     const lifting=go>.4&&u>.52
     if(lifting){
      if(!a.lift)a.lift=a.cane.clone()
      const t=smooth((u-.52)/.48)
      a.cane=V.Lerp(a.lift,land().add(head.scale((1-u)*2*s.strideLength/hypot(1,grade))),t);a.cane.y+=.10*sin(PI*t)
     }else{if(a.lift)a.cane.y=surface(a.cane.x,a.cane.z)-.03;a.lift=null}
     // The hand sits on the head of the axe, at the shaft's length from the spike.
     const rough=wrist.add(new V(0,-.05,0)).add(head.scale(.10)).add(right.scale(.04)),d=rough.subtract(a.cane)
     d.y=max(d.y,.45);d.normalize()
     const top=a.cane.add(d.scale(HEAD-SPIKE)),q=hand(a,head.add(Y.scale(.1)),new V(-.05*right.x,-1,-.05*right.z).add(head.scale(.35)))
     use(cane,top.subtract(spin(a.grip,q)),q,head.scale(-1).add(right.scale(.7)))
     shaft={q:frame(d,head.scale(-1)),cane}
    }else a.cane=a.lift=null
   }
   if(tired>.01&&!i&&a.knee){
    // Out of breath: one hand on the knee, the other on the axe.
    const q=hand(a,right.scale(-sign).add(head.scale(.4)),head.scale(.6).add(Y.scale(-.8)))
    use(smooth(tired*1.4-.2),a.knee.add(Y.scale(.10)).add(head.scale(-.04)),q,right.scale(sign).add(head.scale(-.3)))
   }
   if(ladder>.01){
    // Slide one hand while the other holds the side rope.
    const u=((ph/(2*PI)+(i?.5:0))%1+1)%1,L=s.strideLength,t=u<.6?u/.6:1-smooth((u-.6)/.4)
    const reachZ=.40-(u<.6?1.2*L*.8*t:1.2*L*.8*t),z=p.z+reachZ*(head.z<0?-1:1)*(.35+.65*go)
    const G=new V(r.line(z)+sign*.36*(head.z<0?-1:1),r.height(z)+.89+(u>.6?.05*sin((u-.6)/.4*PI)*go:0),z)
    const q=hand(a,head.add(Y.scale(.15)),Y.scale(-1).add(right.scale(sign*.35)).add(head.scale(.3)))
    // Let go gradually when a rope drifts out of reach.
    const near=flow('rail'+i,smooth(4-2.6*V.Distance(G,S)/(a.upper+a.lower)),8)
    use(ladder*near,G.subtract(spin(a.grip,q)),q,right.scale(sign).add(head.scale(-.8)))
   }
   if(climb>.01){
    // One arm hangs from its pick while the other swings. The player's strokes
    // choose the arm. Assisted climbing moves whichever hand is lowest.
    const speed=new V(s.dx,(s.dx*head.x+s.dz*head.z)*rise,s.dz),far=s.arrest?.72:.985
    const other=sides[1-i],low=a.hold?V.Dot(S.subtract(a.hold.grip),slopeUp):0
    const high=other.hold?V.Dot(S.subtract(other.hold.grip),slopeUp):0
    const turnAt=((ph/(2*PI)-(i?.05:.55))%1+1)%1,due=turnAt<(a.turnAt??0)-.5;a.turnAt=turnAt
    const cue=motion.hit===sign&&motion.hits!==a.seen&&s.hand
    if(!a.hold||V.Distance(a.hold.point,p)>1.9){a.hold=nextHold(a,S,far);a.swing=1}
    else if(a.swing>=1&&!s.arrest&&(cue||(s.hand||go<.4?other.swing>=1&&low>=high&&(low>-.02||low<-.75):due))){
     // Unhurried on assisted climbs: a third of the cycle, with the other foot.
     a.from=a.hold;a.goal=null;a.swing=0;a.pace=cue?.40:s.hand?.36:clamp(.36*2*PI/max(1,rate),.34,.70)
    }
    a.seen=motion.hits
    let now=a.hold,cock=0,reach=0
    if(a.swing<1){
     a.swing=min(1,a.swing+dt/a.pace)
     const t=a.swing,left=(1-t)*a.pace
     // Settle on a hold as the arm comes forward, where the shoulder will be.
     if(!a.goal||t<.52)a.goal=nextHold(a,S.add(speed.scale(left)),far)
     // Free the pick, draw the fist up past the ear with the head of the axe
     // behind it, then throw from the elbow and snap the wrist at the end.
     const ear=S.add(slopeUp.scale(.30)).add(out.scale(-.08)).add(right.scale(sign*.07))
     const arc=(a,b,c,k)=>a.scale((1-k)*(1-k)).add(b.scale(2*k*(1-k))).add(c.scale(k*k))
     const back=smooth(t/.52),throwing=clamp((t-.52)/.38)**1.7
     const from=a.from.grip,to=a.goal.grip
     const grip=t<.52?arc(from,V.Lerp(from,ear,.35).add(out.scale(.02)),ear,back)
      :arc(ear,V.Lerp(ear,to,.55).add(out.scale(.07)).add(slopeUp.scale(.05)),to,throwing)
     cock=t<.52?1.12*back:1.12*(1-throwing**1.8)
     reach=t<.52?back:1-throwing
     now={grip,q:Q.Slerp(a.from.q,a.goal.q,back)}
     if(t>=.9&&!a.struck){a.struck=true;if(climb>.5)motion.landed={side:sign,x:a.goal.point.x,z:a.goal.point.z}}
     if(t>=1)a.hold=a.goal
    }else a.struck=false
    a.up=flow('up'+i,clamp(V.Dot(now.grip.subtract(S),Y)*2+.5),9)
    flow('reach'+a.s,climb*clamp(V.Dot(now.grip.subtract(J.chest),slopeUp)),7)
    const tool=now.q.multiply(turn(X,-cock))
    const q=hand(a,spin(Y,tool),spin(Z,tool).add(spin(Y,tool).scale(.15)))
    // The elbow hangs below a planted pick and leads the fist into a swing.
    // Reaching up, it points down the slope. Pulling past the pick, it drops
    // down and back beside the ribs, and it never wings out.
    const over=smooth((now.grip.y-S.y+.12)/.36)
    const tuck=head.scale(-.75+1.75*over).subtract(Y.scale(.9)).add(right.scale(sign*(.17-.07*over)))
    use(climb,now.grip.subtract(spin(a.grip,q)),q,tuck)
    a.tool=tool
   }else{a.hold=null;a.seen=motion.hits;flow('reach'+a.s,0,7)}
   if(cheer>.01&&i){
    const q=hand(a,Y.add(right.scale(.25)),head.add(Y.scale(.3)))
    use(cheer,S.add(new V(0,.47,0)).add(right.scale(.15)).add(head.scale(.06)),q,right.add(head.scale(.2)))
   }
   // A wrist only cocks so far. Past that the shaft lies across the palm, as
   // it does in a real fist, and the hand turns to follow the forearm.
   if(climb>.01&&a.line){
    const own=spin(a.along,palm),line=spin(a.line,face),bend=Math.acos(clamp(V.Dot(own,line),-1,1)),axis=V.Cross(own,line)
    const give=clamp(bend-.55,0,1.1+.3*smooth(sin(PI*min(1,a.swing))*2))*smooth(climb)
    if(give>.001&&axis.lengthSquared()>1e-6){
     const fist=wrist.add(spin(a.grip,palm))
     palm=turn(axis.normalize(),give).multiply(palm);wrist=fist.subtract(spin(a.grip,palm))
    }
   }
   if(climb>.01)wrist=V.Lerp(wrist,fold(S,wrist,.21,head.subtract(Y.scale(.7)).add(right.scale(sign*.2))),climb)
   const {mid,end,plane}=solve(S,wrist,a.upper,a.lower,hint,a,'elbowOut',face,dt*(10+8*climb))
   put(a.ids.arm,a.S,S,frame(mid.subtract(S),plane).multiply(a.qUpper))
   const lower=frame(end.subtract(mid),plane).multiply(a.qLower),away=Q.Inverse(lower).multiply(palm)
   a.line=spin(end.subtract(mid).normalize(),Q.Inverse(face))
   // The forearm rolls with the hand, so the sleeve does not wring at the cuff.
   let roll=2*Math.atan2(V.Dot(new V(away.x,away.y,away.z),a.along),away.w)
   roll-=2*PI*Math.round(roll/(2*PI))
   put(a.ids.fore,a.E,mid,lower.multiply(turn(a.along,roll*.75*climb)))
   put(a.ids.hand,a.W,end,palm)
   // Tools ride in the fist. The spare hangs on the pack until it is needed.
   const fist=end.add(spin(a.grip,palm)),axis=spin(V.FromArray(grip[a.s].axis),palm),knuckles=spin(V.FromArray(grip[a.s].fwd),palm)
   const stow=pack.multiply(turn(Z,sign*.10)).multiply(turn(X,PI)),stowed=J.chest.add(spin(new V(sign*.13,.20,-.28),pack))
   let q,place
   if(i){
    // Carried by the head, shaft hanging beside the leg with the pick behind.
    let held=frame(Y.add(head.scale(-.22-.30*drive)).add(right.scale(-.10)),head.scale(-1))
    if(shaft)held=Q.Slerp(held,shaft.q,shaft.cane)
    q=climb>.01?Q.Slerp(held,a.tool,climb):cheer>.01?Q.Slerp(held,frame(Y.add(right.scale(.12)),head),cheer):held
    place=fist.subtract(spin(new V(0,HEAD*(1-smooth(climb))-.06*cheer,0),q))
    if(ladder>.01){q=Q.Slerp(q,stow,ladder);place=V.Lerp(place,stowed,smooth(ladder))}
   }else{
    q=a.tool?Q.Slerp(stow,a.tool,climb):stow;place=V.Lerp(stowed,fist,smooth(climb))
   }
   put(a.axe,V.Zero(),place,q)
  }
  rig.light(cover,around?.(p,rig.mesh.getScene().metadata?.shade?.sun.y??.5))
  return root.add(spin(new V(0,.02,.16),hips))
 }
 return {pose,reset,sides}
}
