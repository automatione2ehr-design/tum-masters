// The game's climber as a free actor. A pose is a plain object of numbers, so
// two poses can be blended and any moment of a shot can be drawn on its own.
import {alpine} from '../alpine.js?v=26'
const B=BABYLON,V=B.Vector3,Q=B.Quaternion,{sin,cos,sqrt,min,max,abs,PI,floor,atan2,hypot}=Math
const X=V.Right(),Y=V.Up(),Z=V.Forward()
export const clamp=(x,a=0,b=1)=>max(a,min(b,x)),smooth=t=>{t=clamp(t);return t*t*(3-2*t)},mix=(a,b,k)=>a+(b-a)*k
const spin=(v,q)=>v.applyRotationQuaternion(q),vec=a=>new V(a[0],a[1],a[2]),turn=(axis,a)=>Q.RotationAxis(axis,a)
const euler=a=>Q.RotationYawPitchRoll(a[0],a[1],a[2])
const flat=(a,b)=>a.subtract(b.scale(V.Dot(a,b))).normalize()
function frame(dir,side){
 const y=dir.normalizeToNew(),z=flat(side,y)
 return Q.RotationQuaternionFromAxis(V.Cross(y,z),y,z)
}
// Rotations are [yaw, pitch, roll]. Arms and legs have a free target, given
// from the shoulder or hip in body space, and a fixed one in the world. The
// weights hw and fw move between them.
export const standing={
 at:[0,.97,0],rot:[0,0,0],bend:[0,.08,0],neck:[0,0,0],
 hl:[-.12,-.46,.06],hr:[.12,-.46,.06],HL:[0,0,0],HR:[0,0,0],hw:[0,0],el:[-.5,-.3,-1],er:[.5,-.3,-1],
 fl:[-.03,-.87,0],fr:[.03,-.87,0],FL:[0,0,0],FR:[0,0,0],fw:[0,0],kl:[-.12,.05,1],kr:[.12,.05,1],
 bl:[-.12,0,0],br:[.12,0,0],tl:[0,0,0],tr:[0,0,0],tool:[0,0]
}
export const pose=(changes,from=standing)=>({...from,...changes})
export function blend(a,b,k){
 const out={};for(const key in a)out[key]=a[key].map((v,i)=>mix(v,b[key][i],k));return out
}
// Keyframes as [time, pose] pairs, eased between neighbours.
export function track(t,keys,ease=smooth){
 if(t<=keys[0][0])return keys[0][1]
 for(let i=1;i<keys.length;i++)if(t<keys[i][0]){
  const [a,p]=keys[i-1],[b,q]=keys[i];return blend(p,q,ease((t-a)/(b-a)))
 }
 return keys.at(-1)[1]
}
export async function actor(scene,colour){
 const rig=await alpine(scene),{mesh,meta}=rig,{rest,grip,bones}=meta,mat=mesh.material
 // Other people on the mountain wear their own colour.
 if(colour){
  const path=mat.shaderPath
  mat.shaderPath={vertexSource:path.vertexSource,fragmentSource:path.fragmentSource.replace('vec3(.6867,.0648,.0103)','vec3('+colour.map(c=>c.toFixed(4)).join()+')')}
 }
 const joint=Object.fromEntries(Object.entries(rest).map(([k,v])=>[k,vec(v)])),id=k=>bones.indexOf(k)
 const sides=['L','R'].map((s,i)=>{
  const j=k=>joint[s+k],S=j('arm'),E=j('fore'),W=j('hand'),H=j('thigh'),K=j('shin'),A=j('foot')
  const reach=W.subtract(S).normalize(),leg=A.subtract(H).normalize()
  const bend=V.Cross(reach,flat(E.subtract(S),reach)),hinge=V.Cross(leg,flat(Z,leg)),g=grip[s]
  return {s,i,sign:i?1:-1,S,E,W,H,K,A,T:j('toe'),C:j('clav'),id:k=>id(s+k),axe:id('axe'+s),
   upper:V.Distance(S,E),lower:V.Distance(E,W),thigh:V.Distance(H,K),shin:V.Distance(K,A),
   qUpper:Q.Inverse(frame(E.subtract(S),bend)),qLower:Q.Inverse(frame(W.subtract(E),bend)),
   qThigh:Q.Inverse(frame(K.subtract(H),hinge)),qShin:Q.Inverse(frame(A.subtract(K),hinge)),
   qHand:Q.Inverse(frame(vec(g.axis),vec(g.fwd))),grip:vec(g.point).subtract(W)}
 })
 function solve(a,b,l1,l2,hint){
  const d=b.subtract(a),len=clamp(d.length(),abs(l1-l2)+.02,(l1+l2)*.997);d.normalize()
  const along=(len*len+l1*l1-l2*l2)/(2*len);let out=hint.subtract(d.scale(V.Dot(hint,d)))
  out=out.lengthSquared()>1e-6?out.normalize():flat(new V(.01,.02,.03),d)
  return {mid:a.add(d.scale(along)).add(out.scale(sqrt(max(0,l1*l1-along*along)))),end:a.add(d.scale(len)),plane:V.Cross(d,out)}
 }
 // Draw a pose with its origin at a point in the world.
 function set(p,origin,look={}){
  const O=mesh.position.copyFrom(origin),put=(k,anchor,target,q)=>rig.bind(k,anchor,target,q)
  const hips=euler(p.rot),chest=hips.multiply(euler(p.bend)),belly=Q.Slerp(hips,chest,.45),skull=chest.multiply(euler(p.neck)),neck=Q.Slerp(chest,skull,.5)
  const J={pelvis:vec(p.at)},link=(k,from,q)=>J[k]=J[from].add(spin(joint[k].subtract(joint[from]),q))
  link('belly','pelvis',hips);link('chest','belly',belly);link('neck','chest',chest);link('head','neck',neck)
  for(const [k,q] of [['pelvis',hips],['belly',belly],['chest',chest],['neck',neck],['head',skull]])put(id(k),joint[k],J[k],q)
  put(id('pack'),joint.chest,J.chest,chest)
  for(const a of sides){
   const l=a.i?'r':'l',U=a.i?'R':'L'
   const hip=J.pelvis.add(spin(a.H.subtract(joint.pelvis),hips))
   const foot=V.Lerp(hip.add(spin(vec(p['f'+l]),hips)),vec(p['F'+U]),p.fw[a.i])
   const boot=Q.Slerp(hips.multiply(euler(p['b'+l])),euler(p['b'+l]),p.fw[a.i])
   const g=solve(hip,foot,a.thigh,a.shin,spin(vec(p['k'+l]),Q.Slerp(hips,Q.Identity(),0)))
   put(a.id('thigh'),a.H,hip,frame(g.mid.subtract(hip),g.plane).multiply(a.qThigh))
   put(a.id('shin'),a.K,g.mid,frame(g.end.subtract(g.mid),g.plane).multiply(a.qShin))
   put(a.id('foot'),a.A,g.end,boot);put(a.id('toe'),a.T,g.end.add(spin(a.T.subtract(a.A),boot)),boot)
   // Arms. A raised arm lifts the shoulder with it.
   const free=vec(p['h'+l]),lift=clamp(free.y/.5)*.32*(1-p.hw[a.i])
   const collar=chest.multiply(turn(Z,a.sign*lift))
   const C=J.chest.add(spin(a.C.subtract(joint.chest),chest)),S=C.add(spin(a.S.subtract(a.C),collar))
   put(a.id('clav'),a.C,C,collar)
   const tool=euler(p['t'+l]),held=p.tool[a.i],own=V.Lerp(S.add(spin(free,chest)),vec(p['H'+U]),p.hw[a.i])
   const palm=frame(spin(Y,tool),spin(Z,tool).add(spin(Y,tool).scale(.15))).multiply(a.qHand)
   const wrist=held>.5?own.subtract(spin(a.grip,palm)):own
   const h=solve(S,wrist,a.upper,a.lower,spin(vec(p['e'+l]),chest)),lower=frame(h.end.subtract(h.mid),h.plane).multiply(a.qLower)
   put(a.id('arm'),a.S,S,frame(h.mid.subtract(S),h.plane).multiply(a.qUpper));put(a.id('fore'),a.E,h.mid,lower)
   const hand=held>.5?Q.Slerp(lower,palm,.85):lower;put(a.id('hand'),a.W,h.end,hand)
   a.fist=h.end.add(spin(a.grip,hand)).add(O)
   const stow=chest.multiply(turn(Z,a.sign*.10)).multiply(turn(X,PI))
   if(held>.5)put(a.axe,V.Zero(),h.end.add(spin(a.grip,hand)),tool)
   else if(held<0)put(a.axe,V.Zero(),new V(0,-900,0),stow)          // lost on the way down
   else put(a.axe,V.Zero(),J.chest.add(spin(new V(a.sign*.13,.20,-.28),chest)),stow)
  }
  rig.light(look.frost||0)
  mat.setFloat('daylight',look.day??1).setFloat('storm',look.storm??0)
  if(look.sun)mat.setVector3('sun',look.sun)
  mesh.setEnabled(true)
  return {head:J.head.add(O),chest:J.chest.add(O),pelvis:J.pelvis.add(O),fists:sides.map(a=>a.fist)}
 }
 // Take off everything that hangs on the pack alone.
 function unpack(){
  const bone=mesh.getVerticesData('matricesIndices'),weight=mesh.getVerticesData('matricesWeights'),pack=id('pack'),all=mesh.getIndices(),kept=[]
  const worn=v=>[0,1,2,3].some(k=>bone[4*v+k]===pack&&weight[4*v+k]>.95)
  for(let i=0;i<all.length;i+=3)if(!worn(all[i])&&!worn(all[i+1])&&!worn(all[i+2]))kept.push(all[i],all[i+1],all[i+2])
  mesh.setIndices(kept)
 }
 return {set,mesh,unpack,hide(){mesh.setEnabled(false)}}
}
// The snow gives a little under a boot.
const SOLE=.070
// Walking along a path given as a function of distance. Each boot stays where
// it lands. `loose` adds the sway and short steps of someone near collapse.
export function walk({far,phase=0,stride=.55,path,ground,loose=0,lean=.12,time=0}){
 const at=d=>path(d),[x,z]=at(far),[x2,z2]=at(far+.2),yaw=atan2(x2-x,z2-z),fx=sin(yaw),fz=cos(yaw),rx=cos(yaw),rz=-sin(yaw)
 const feet=[0,1].map(i=>{
  const u=far/(2*stride)+phase+i*.5,n=floor(u),f=u-n,place=k=>{
   const d=(k-phase-i*.5)*2*stride+stride*.5,[px,pz]=at(d),w=(i?1:-1)*(.12+.05*loose*sin(k*7.3+i))
   return [px+rx*w,pz+rz*w]}
  // Down for the first 62 % of the cycle, then swinging to the next print.
  const s=clamp((f-.62)/.38),e=smooth(s),a=place(n),b=place(n+1),X=mix(a[0],b[0],e),Z=mix(a[1],b[1],e)
  const h=max(ground(X,Z),mix(ground(a[0],a[1]),ground(b[0],b[1]),e))
  return {p:[X,h+SOLE+(.13-.05*loose)*sin(PI*s),Z],pitch:s?mix(.55,-.25,s)*sin(PI*min(1,s*1.2)):0,s}
 })
 const c=2*PI*(far/(2*stride)+phase),sway=loose*(.07*sin(time*2.1)+.05*sin(time*3.7+1)),low=min(feet[0].p[1],feet[1].p[1])-SOLE
 const y=min(ground(x,z)+.90,low+.965)-.06*loose+.018*cos(2*c)
 const swing=(.30-.14*loose)*cos(c)
 return pose({
  at:[x+rx*sway*.6,y,z+rz*sway*.6],rot:[yaw+.08*sin(c),lean*.5,sway*.7],bend:[-.14*sin(c),lean+.35*loose+.05*loose*sin(time*2.6),-sway],neck:[0,.1+.28*loose,-sway*.5],
  hl:[-.13-.05*loose,-.45+.03*abs(swing),.05+swing],hr:[.13+.05*loose,-.45+.03*abs(swing),.05-swing],
  FL:feet[0].p,FR:feet[1].p,fw:[1,1],bl:[yaw-.1,feet[0].pitch,0],br:[yaw+.1,feet[1].pitch,0]
 })
}
// Hands and knees, one leg dragging behind.
export function crawl({far,path,ground,time=0}){
 const [x,z]=path(far),[x2,z2]=path(far+.2),yaw=atan2(x2-x,z2-z),fx=sin(yaw),fz=cos(yaw),rx=cos(yaw),rz=-sin(yaw),L=.34
 const limb=(offset,ahead,wide)=>{
  const u=far/L+offset,n=floor(u),f=u-n,s=smooth((f-.55)/.45),d=(n+s-offset)*L+L*.3+ahead,X=x+fx*(d-far)+rx*wide,Z=z+fz*(d-far)+rz*wide
  return [X,ground(X,Z)+.04+.10*sin(PI*s),Z]
 }
 const c=2*PI*far/L,y=ground(x,z)
 const drag=[x-fx*.80+rx*.16,0,z-fz*.80+rz*.16];drag[1]=ground(drag[0],drag[2])+.10
 const knee=limb(.5,-.46,-.13);knee[1]+=.03
 return pose({
  at:[x+rx*.03*sin(c),y+.45+.02*cos(2*c),z+rz*.03*sin(c)],rot:[yaw+.07*sin(c),1.32,.06*sin(c)],bend:[-.06*sin(c),.12,-.05*sin(c)],neck:[.12*sin(time*1.7),-.78+.16*sin(time*2.3),0],
  HL:limb(0,.62,-.21),HR:limb(.5,.62,.21),hw:[1,1],el:[-1,.1,-.4],er:[1,.1,-.4],
  FL:knee,FR:drag,fw:[1,1],kl:[-.1,.1,1],kr:[.3,-.1,1],bl:[yaw,1.45,0],br:[yaw+.35,1.5,0],tool:[-1,-1]
 })
}
