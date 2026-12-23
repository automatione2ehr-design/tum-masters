// The skier: the Everest climber's body on skis. A pose is built in the ski
// frame each tick, or taken from a loose rope model after a crash.
import {clamp,smooth,mix} from './course.js'
import {LIB,load} from './scene.js'
const B=BABYLON,V=B.Vector3,Q=B.Quaternion,{sin,cos,sqrt,abs,max,min,PI,exp}=Math
const vertexSource=`precision highp float;
attribute vec3 position;attribute vec3 normal;attribute vec2 uv;attribute vec4 color;
uniform mat4 viewProjection;
#include<instancesDeclaration>
#include<bonesDeclaration>
varying vec3 P;varying vec3 N;varying vec3 rest;varying vec3 restN;varying vec4 dye;varying vec3 tailor;varying float suit;
void main(){
 #include<instancesVertex>
 mat4 fw=finalWorld;
 #if NUM_BONE_INFLUENCERS>0
 {mat4 finalWorld=fw;
 #include<bonesVertex>
 fw=finalWorld;}
 #endif
 P=(fw*vec4(position,1.)).xyz;N=normalize(mat3(fw)*normal);
 float code=floor(color.a);tailor=vec3(uv,color.a-code);suit=fract(fw[3].x*17.31);
 rest=position;restN=normal;dye=vec4(color.rgb,code);
 gl_Position=viewProjection*vec4(P,1.);
}`
const fragmentSource=`precision highp float;
varying vec3 P;
varying vec3 N;
varying vec3 rest;
varying vec3 restN;
varying vec4 dye;
varying vec3 tailor;
uniform sampler2D weave;
varying float suit;
uniform float frost;
${LIB}
float hash(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.54);}
float noise(vec3 p){
 vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1.,0.,0.)),f.x),mix(hash(i+vec3(0.,1.,0.)),hash(i+vec3(1.,1.,0.)),f.x),f.y),
  mix(mix(hash(i+vec3(0.,0.,1.)),hash(i+vec3(1.,0.,1.)),f.x),mix(hash(i+vec3(0.,1.,1.)),hash(i+vec3(1.)),f.x),f.y),f.z);
}
// Tilt a normal by the screen-space slope of a height field, in metres.
vec3 bump(vec3 n,float h){
 vec3 dx=dFdx(P),dy=dFdy(P),r1=cross(dy,n),r2=cross(n,dx);
 float det=dot(dx,r1);
 return normalize((abs(det)+1.e-14)*n-sign(det)*(dFdx(h)*r1+dFdy(h)*r2));
}
vec3 panel(vec3 c,vec3 a,vec3 b){
 float t=dot(c-a,b-a)/dot(b-a,b-a),w=max(.02,fwidth(t)*.7);
 return mix(a,b,smoothstep(.5-w,.5+w,t));
}
void main(){
 vec3 n=normalize(N),v=normalize(eye-P);
 float storm=haze.y,daylight=1.-misc.z*.8;
 float m=floor(dye.a+.5),ao=clamp(tailor.z*1.04,0.,1.);
 float nearby=clamp(1.6-length(eye-P)*.16,0.,1.);
 vec3 c=pow(dye.rgb,vec3(2.2));
 float rough=.7,metal=0.,sheen=0.,skin=0.,h=0.;
 vec3 q=abs(restN);
 vec2 st=q.z>q.x&&q.z>q.y?rest.xy:q.x>q.y?rest.zy:rest.xz;
 // Take every derivative outside the branches. WebGPU rejects them inside.
 vec3 bright=vec3(.86,.085,.008);
 #ifdef CROWD
 bright=suit<.25?vec3(.72,.42,.01):suit<.5?vec3(.02,.16,.62):suit<.7?vec3(.62,.02,.03):suit<.85?vec3(.03,.36,.16):bright;
 #endif
 vec3 shell=panel(c,vec3(.0137,.0194,.0273),bright);
 vec3 trouser=panel(c,vec3(.0070,.0091,.0123),vec3(.0242,.0343,.0513));
 vec3 cloth=texture2D(weave,st*3.2).xyz*2.-1.;
 if(m<.5){
  // Skin: pores, uneven colour and light scattering at the terminator.
  float beard=clamp(tailor.x,0.,1.);
  skin=1.-.8*beard;rough=mix(.52,.95,beard);
  float blotch=noise(rest*95.);
  c*=.9+.2*blotch;c.r*=1.+.06*noise(rest*42.);
  h=.00022*noise(rest*720.)+.00035*noise(rest*260.)+.0009*beard*noise(rest*vec3(900.,260.,900.));
  c*=1.+beard*(noise(rest*vec3(1100.,240.,1100.))-.5);
 }else if(m<1.5){
  // Down shell: stitched baffles with puckers running off each seam.
  // Panel edges are crisp seams, not a fade between two vertices.
  c=shell;
  float seam=abs(sin(3.14159*tailor.x)),line=1.-smoothstep(.0,.16,seam);
  float pucker=sin(noise(rest*vec3(38.,9.,38.))*19.+rest.x*90.+rest.z*70.);
  h=.0017*pucker*(1.-smoothstep(.1,.85,seam))+.0024*noise(rest*vec3(34.,26.,34.))-.0016*line;
  c*=1.-.45*line;rough=.46;sheen=.5;
 }else if(m<2.5){
  c=trouser;
  h=.0021*noise(rest*vec3(27.,16.,27.))+.0008*noise(rest*90.);rough=.8;sheen=.25;
 }else if(m<3.5){
  h=.0005*noise(rest*190.);rough=.56;c*=.85+.3*noise(rest*60.);
 }else if(m<4.5){
  metal=1.;rough=.34+.22*noise(rest*vec3(55.,210.,55.));c*=.72+.4*noise(rest*85.);
 }else if(m<5.5){
  rough=.07;metal=.85;
 }else if(m<6.5){
  h=.0004*sin(rest.y*900.+rest.x*700.);rough=.85;
 }else if(m<7.5){
  rough=.3;c*=1.-.16*smoothstep(.55,.8,noise(rest*vec3(70.,18.,70.)));
 }else if(m>9.5){
  // Ripstop pack cloth.
  h=.0016*noise(rest*vec3(24.,19.,24.))+.0006*noise(rest*80.);rough=.74;sheen=.2;
 }else if(m<8.5){
  h=.0009*noise(rest*vec3(420.,300.,420.));rough=.96;
  c*=.72+.55*noise(rest*vec3(520.,260.,520.));
 }
 // Cloth that folds up at a raised shoulder must not steepen its creases.
 float squash=clamp(length(fwidth(P))/max(1.e-7,length(fwidth(rest))),.1,1.);
 n=bump(n,h*nearby*squash*squash);
 if(m>.5&&m<2.5)n=normalize(n+.13*nearby*(cloth.x*cross(n,vec3(.3,.9,.1))+cloth.y*vec3(0.,1.,0.)));
 if(dot(n,v)<0.)n=normalize(n-v*dot(n,v)*1.02);
 // Snow settles on upward faces and rime builds up at high cover.
 float powder=smoothstep(.42,.95,n.y+.35*noise(rest*60.)-.1)*min(1.,frost*1.7)*ao*(1.-.8*skin);
 c=mix(c,vec3(.72,.82,.93),powder);rough=mix(rough,.9,powder);metal*=1.-powder;
 float raw=dot(n,sun),nl=max(raw,0.),nv=max(dot(n,v),.02);
 float sh=shadow(P+n*.05,1.-clamp(raw,0.,1.));
 vec3 light=sunCol*1.05*sh;
 vec3 diffuse=mix(vec3(nl),clamp((raw+vec3(.42,.17,.09))/vec3(1.42,1.17,1.09),0.,1.),skin);
 vec3 hv=normalize(v+sun);
 float nh=max(0.,dot(n,hv)),a2=pow(rough,4.),k=(rough+1.)*(rough+1.)*.125;
 float D=a2/(3.14159*pow(nh*nh*(a2-1.)+1.,2.));
 vec3 F0=mix(vec3(.04),c,metal),F=F0+(1.-F0)*pow(1.-max(dot(hv,v),0.),5.);
 vec3 spec=D*F*.25/(mix(nv,1.,k)*mix(max(nl,.02),1.,k))*nl;
 // Snow below throws back almost as much light as the sky.
 vec3 sky=mix(amb*.8+sunCol*.13,amb*1.15,n.y*.5+.5);
 vec3 mirror=reflect(-v,n);
 vec3 env=mirror.y<0.?mix(skyColor(mirror),amb*1.1+sunCol*.35,smoothstep(0.,-.15,mirror.y)):skyColor(mirror);
 vec3 Fr=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.);
 vec3 radiance=c*(1.-metal)*(sky*ao+light*diffuse*mix(.55,1.,ao)/3.14159*1.35);
 radiance+=spec*light*ao+env*Fr*(1.-rough*rough*.75)*ao;
 radiance+=sheen*c*pow(1.-nv,3.)*(sky*.8+light*.12*nl)*ao;
 radiance+=misc.z*c*vec3(.5,.42,.32);
 if(m>8.5&&m<9.5)radiance+=vec3(1.,.93,.78)*(1.-daylight)*2.;
 radiance=air(radiance,-v,length(eye-P));
 gl_FragColor=vec4(radiance,1.);
}`
const X=V.Right(),Y=V.Up(),Z=V.Forward(),v3=(x,y,z)=>new V(x,y,z)
const turn=(axis,a)=>Q.RotationAxis(axis,a),spin=(v,q)=>v.applyRotationQuaternion(q)
const flat=(a,b)=>a.subtract(b.scale(V.Dot(a,b))).normalize()
function frame(dir,side){const y=dir.normalizeToNew(),z=flat(side,y);return Q.RotationQuaternionFromAxis(V.Cross(y,z),y,z)}
const COM=.92
// Grabs: ski offsets [x,y,z,pitch,yaw,roll] left and right, hands left and right, tuck.
const holds={
 1:{ski:[[.02,.30,.10,-.25,.42,.1],[-.02,.36,.02,-.2,-.38,-.1]],hand:[[-.62,1.25,.05],[-.22,.42,.42]],crouch:.92},
 2:{ski:[[0,.30,-.12,.55,.05,0],[0,.38,-.16,.62,-.05,0]],hand:[[-.7,1.35,.2],[.30,.44,-.42]],crouch:.85},
 3:{ski:[[-.52,.22,.1,-.1,-.5,.35],[.52,.22,.1,-.1,.5,-.35]],hand:[[-.82,1.62,.05],[.82,1.62,.05]],crouch:.12},
 4:{ski:[[0,.24,.48,-.95,0,0],[0,.22,-.48,.75,0,0]],hand:[[-.78,1.3,-.1],[.78,1.3,.15]],crouch:.12}
}
export async function rider(scene,view){
 const data=await load('../everestclimb/climber.bin')
 const [n,count,size]=new Uint32Array(data,0,3)
 if(data.byteLength!==12+size+26*n+2*count)throw Error('Invalid climber buffer')
 const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(data,12,size)))
 let at=12+size
 const read=(T,w,s)=>{const l=new T(data,at,n*w);at+=l.byteLength;return Float32Array.from(l,v=>v/s)}
 const positions=read(Int16Array,3,15000),uvs=read(Int16Array,2,1200),normals=read(Int8Array,3,127),shade=read(Uint8Array,1,255),colors=read(Uint8Array,4,1)
 const matricesIndices=read(Uint8Array,4,1),matricesWeights=read(Uint8Array,4,255),indices=new Uint16Array(data.slice(at))
 for(let i=0;i<n;i++){for(let k=0;k<3;k++)colors[4*i+k]/=255;colors[4*i+3]+=shade[i]*.99}
 const weave=new B.Texture('../everestclimb/twill.webp',scene,false,true,B.Texture.TRILINEAR_SAMPLINGMODE);weave.anisotropicFilteringLevel=4
 const cloth=(name,defines)=>view.material(name,vertexSource,fragmentSource,{attributes:['position','normal','uv','color'],uniforms:['frost'],samplers:['weave'],defines}).setTexture('weave',weave).setFloat('frost',.12)
 const mesh=view.show(new B.Mesh('skier',scene))
 Object.assign(new B.VertexData(),{positions,normals,uvs,colors,matricesIndices,matricesWeights,indices}).applyToMesh(mesh);mesh.hasVertexAlpha=false
 const skeleton=mesh.skeleton=new B.Skeleton('skier','skier',scene)
 const bones=meta.bones.map(name=>new B.Bone(name,skeleton,null,B.Matrix.Identity()))
 mesh.material=cloth('skier cloth',[]);view.caster(mesh)
 for(const k of ['axeL','axeR'])bones[meta.bones.indexOf(k)].scaling=v3(1e-4,1e-4,1e-4)
 mesh.rotationQuaternion=Q.Identity()
 const {rest,grip}=meta,joint=Object.fromEntries(Object.keys(rest).map(k=>[k,V.FromArray(rest[k])])),id=k=>meta.bones.indexOf(k)
 const put=(k,anchor,target,q)=>{const b=bones[k];b.rotationQuaternion=q;b.position=target.subtract(spin(anchor,q))}
 const sides=['L','R'].map((s,i)=>{
  const j=k=>joint[s+k],S=j('arm'),E=j('fore'),W=j('hand'),H=j('thigh'),K=j('shin'),A=j('foot')
  const reach=W.subtract(S).normalize(),leg=A.subtract(H).normalize(),bend=V.Cross(reach,flat(E.subtract(S),reach)),hinge=V.Cross(leg,flat(Z,leg)),g=grip[s]
  return {s,i,sign:i?1:-1,ids:Object.fromEntries(['clav','arm','fore','hand','thigh','shin','foot','toe'].map(k=>[k,id(s+k)])),S,E,W,H,K,A,T:j('toe'),C:j('clav'),
   upper:V.Distance(S,E),lower:V.Distance(E,W),thigh:V.Distance(H,K),shin:V.Distance(K,A),
   qUpper:Q.Inverse(frame(E.subtract(S),bend)),qLower:Q.Inverse(frame(W.subtract(E),bend)),qThigh:Q.Inverse(frame(K.subtract(H),hinge)),qShin:Q.Inverse(frame(A.subtract(K),hinge)),
   qHand:Q.Inverse(frame(V.FromArray(g.axis),V.FromArray(g.fwd))),axis:V.FromArray(g.axis),fwd:V.FromArray(g.fwd),grip:V.FromArray(g.point).subtract(W)}
 })
 function solve(a,b,l1,l2,hint){
  const d=b.subtract(a),len=clamp(d.length(),abs(l1-l2)+.02,(l1+l2)*.997);d.normalize()
  const out=flat(hint,d),along=(len*len+l1*l1-l2*l2)/(2*len)
  return {mid:a.add(d.scale(along)).add(out.scale(sqrt(max(0,l1*l1-along*along)))),end:a.add(d.scale(len)),plane:V.Cross(d,out)}
 }
 const hand=(a,axis,fwd)=>frame(axis,fwd).multiply(a.qHand)

 // --- Equipment -------------------------------------------------------------
 const gearMat=view.propMat('equipment'),lin=h=>{const c=B.Color3.FromHexString(h).toLinearSpace();return [c.r,c.g,c.b]}
 const deck=[...lin('#ff5a14'),4/8],base=[...lin('#10131a'),1/8],edge=[...lin('#e9eef2'),4/8],black=[.015,.017,.02,4/8]
 const ski=side=>view.build('ski'+side,gearMat,add=>{
  const L=22,rows=[],bow=t=>.0+(t>.80?.16*((t-.80)/.2)**2:0)+(t<.09?.05*((.09-t)/.09)**2:0),wide=t=>(.047+.018*(2*t-1)**2)*(t>.93?sqrt(max(.02,1-((t-.93)/.072)**2)):t<.03?.75:1)
  for(let i=0;i<=L;i++){const t=i/L,z=-.84+t*1.78,w=wide(t),y=bow(t);rows.push([[-w,y+.016,z],[w,y+.016,z],[w,y,z],[-w,y,z]])}
  const strip=(a,b,c,f=()=>1)=>{for(let i=0;i<L;i++)if(f(i))add([rows[i][a],rows[i][b],rows[i+1][a],rows[i+1][b]],[[0,1,2],[1,3,2]],c)}
  strip(0,1,deck,i=>i%7!==3);strip(0,1,[...lin('#ffffff'),4/8],i=>i%7===3);strip(2,3,base);strip(1,2,edge);strip(3,0,edge)
  for(const z of [-.13,.19])for(const x of [-.035,.035])add(...view.tube([x,.0,z],[x*.8,.075,z],.022,5),black)
  add(...view.tube([0,.045,-.19],[0,.045,.24],.03,6),black);add(...view.tube([0,.05,.24],[0,.085,.20],.034,6),edge)
 })
 const pole=side=>view.build('pole'+side,gearMat,add=>{
  add(...view.tube([0,-1.0,0],[0,.02,0],.009,6),deck);add(...view.tube([0,-.08,0],[0,.09,0],.017,6),black)
  const p=[[0,-.9,0]],f=[];for(let i=0;i<10;i++){const a=i/10*2*PI;p.push([cos(a)*.05,-.915,sin(a)*.05]);f.push([0,1+i,1+(i+1)%10])}add(p,f,black)
 })
 const skis=[ski(0),ski(1)],poles=[pole(0),pole(1)];for(const m of [...skis,...poles])m.rotationQuaternion=Q.Identity()
 const loose=[]

 // --- Riding pose -------------------------------------------------------------
 const e={};const ease=(k,v,r,dt)=>e[k]=k in e?e[k]+(v-e[k])*(1-exp(-r*dt)):v
 const body=Q.Identity(),root=v3(0,0,0),headAt=v3(0,0,0),tips=[v3(0,0,0),v3(0,0,0)]
 let doll=null,first=false,time=0
 function chain(pelvis,hips,belly,chest,neck,head){
  const J={pelvis};J.belly=pelvis.add(spin(joint.belly.subtract(joint.pelvis),hips));J.chest=J.belly.add(spin(joint.chest.subtract(joint.belly),belly))
  J.neck=J.chest.add(spin(joint.neck.subtract(joint.chest),chest));J.head=J.neck.add(spin(joint.head.subtract(joint.neck),neck))
  for(const [k,q] of [['pelvis',hips],['belly',belly],['chest',chest],['neck',neck],['head',head]])put(id(k),joint[k],J[k],q)
  put(id('pack'),joint.chest,J.chest,chest);return J
 }
 function legs(a,hip,foot,qFoot,hint){
  const {mid,end,plane}=solve(hip,foot,a.thigh,a.shin,hint)
  put(a.ids.thigh,a.H,hip,frame(mid.subtract(hip),plane).multiply(a.qThigh));put(a.ids.shin,a.K,mid,frame(end.subtract(mid),plane).multiply(a.qShin))
  put(a.ids.foot,a.A,end,qFoot);put(a.ids.toe,a.T,end.add(spin(a.T.subtract(a.A),qFoot)),qFoot);return end
 }
 function arm(a,J,chest,wrist,palm,hint){
  const C=J.chest.add(spin(a.C.subtract(joint.chest),chest)),S=C.add(spin(a.S.subtract(a.C),chest));put(a.ids.clav,a.C,C,chest)
  const {mid,end,plane}=solve(S,wrist,a.upper,a.lower,hint)
  put(a.ids.arm,a.S,S,frame(mid.subtract(S),plane).multiply(a.qUpper));put(a.ids.fore,a.E,mid,frame(end.subtract(mid),plane).multiply(a.qLower));put(a.ids.hand,a.W,end,palm)
  const p=poles[a.i],ax=spin(a.axis,palm);p.rotationQuaternion.copyFrom(frame(ax,spin(a.fwd,palm)));V.TransformCoordinatesToRef(end.add(spin(a.grip,palm)),e.M,p.position);p.rotationQuaternion=body.multiply(p.rotationQuaternion)
 }
 function pose(s,dt,o){
  time+=dt
  const g=s.air&&s.grab?s.grab:0,h=holds[g],flipping=clamp(abs(s.flipV)/5),spinning=clamp(abs(s.spinV)/7)
  const w=[0,1,2,3,4].map(k=>ease('g'+k,g===k?1:0,11,dt)),tuck=ease('tuck',!s.air&&s.v>31?.8:0,5,dt),air=ease('air',s.air?1:0,8,dt)
  const lean=ease('lean',s.lean,10,dt),crouch=ease('crouch',h?h.crouch:s.crouch,12,dt),ball=ease('ball',s.air&&!h?max(flipping,spinning*.45):0,9,dt),wob=s.wobble*sin(time*23)*.22
  const chop=s.air?0:sin(time*31)*.012*clamp(s.v/30)
  // Frame of the skis: heading, hill, edge angle, then the trick about the hips.
  const pitch=ease('pitch',s.air?-Math.atan(clamp(s.vy/max(8,s.vz),-1.1,.6))*.62-.10:-Math.atan(s.slope),s.air?3.2:16,dt)
  const heading=s.yaw+(s.yawBack||0)+(s.rail?s.railYaw:0)
  const ground=Q.RotationAxis(Y,heading).multiply(turn(X,pitch)).multiply(turn(Z,-lean*.95+wob))
  body.copyFrom(Q.RotationAxis(Y,s.yaw).multiply(turn(X,pitch)).multiply(turn(Y,heading-s.yaw)).multiply(turn(Z,-lean*.95+wob)))
  if(s.air)body.copyFrom(Q.RotationAxis(Y,s.yaw).multiply(turn(X,pitch)).multiply(turn(X,s.flip)).multiply(turn(Y,s.spin+(s.yawBack||0))).multiply(turn(Z,wob)))
  const up=spin(Y,ground),mid=v3(s.p.x,s.p.y-view.origin.y,s.p.z-view.origin.z).add(up.scale(COM))
  root.copyFrom(mid.subtract(spin(v3(0,COM,0),body)))
  if(!s.air)root.y-=.03
  mesh.position.copyFrom(root);mesh.rotationQuaternion.copyFrom(body);e.M=B.Matrix.Compose(V.OneReadOnly,body,root)
  const c=max(crouch,tuck*.95,ball*.95),in_=lean
  const bend=.30+.62*c+.35*tuck+.25*ball-.22*w[3]-.15*w[4]
  const pelvis=v3(-in_*.13,.965-.40*c-.05*abs(lean)+chop,-.06-.23*c+.05*air)
  // The upper body stays quiet: it leans out over the turning ski and faces the hill.
  const roll=lean*.55,twist=-lean*.28
  const hips=turn(Y,twist*.3).multiply(turn(Z,roll*.35)).multiply(turn(X,bend*.45)),belly=turn(Y,twist*.6).multiply(turn(Z,roll*.7)).multiply(turn(X,bend*.8)),chest=turn(Y,twist).multiply(turn(Z,roll)).multiply(turn(X,bend+.04*sin(time*3)))
  const look=clamp(-s.spinV*.0+(s.spinV>0?.7:s.spinV<0?-.7:0)*spinning,-.8,.8),nod=ease('nod',flipping*sign(s.flipV)*.4,8,dt)
  const head=turn(Y,look-lean*.25).multiply(turn(Z,lean*.55)).multiply(turn(X,.10+.2*tuck+nod)),neck=Q.Slerp(chest,head,.55)
  const J=chain(pelvis,hips,belly,chest,neck,head)
  V.TransformCoordinatesToRef(J.head.add(spin(v3(0,.09,.12),head)),e.M,headAt)
  for(const a of sides){
   const {sign:sg,i}=a
   // Inside ski lifts and leads in a carve; both tuck up in the air.
   const inside=max(0,sg*lean),lead=-sg*lean*.0+inside*.13
   const f=[sg*(.155+.03*air-.02*abs(lean)),.055+inside*.20+air*(.06+.16*ball),.03+lead-air*.04,.05*air*sin(time*7+i*2)-.06*air,sg*-.02,0]
   for(let k=1;k<5;k++)for(let m=0;m<6;m++)f[m]+=holds[k].ski[i][m]*w[k]
   const q=turn(Y,f[4]).multiply(turn(X,f[3])).multiply(turn(Z,f[5]))
   const skiAt=v3(f[0],f[1],f[2]),foot=skiAt.add(spin(v3(0,a.A.y+.062,-.02),q)),hip=pelvis.add(spin(a.H.subtract(joint.pelvis),hips))
   const end=legs(a,hip,foot,q,v3(sg*.10-lean*.2,.12,1)),real=end.subtract(spin(v3(0,a.A.y+.062,-.02),q))
   const M=e.M;skis[i].rotationQuaternion.copyFrom(body.multiply(q));V.TransformCoordinatesToRef(real.add(spin(v3(0,-.012,0),q)),M,skis[i].position)
   V.TransformCoordinatesToRef(real,M,tips[i])
   // Hands: forward and wide on snow, tucked in for speed, spread for balance.
   const swing=sin(time*2.6+i*PI)*.03,plant=clamp(sg*lean*1.4)
   let W=v3(sg*(.43-.04*c)+roll*-.1,1.12-.36*c-.20*plant+swing,.40+.10*c+.16*plant)
   const mixTo=(k,x,y,z)=>{if(k>.001)W=V.Lerp(W,v3(x,y,z),k)}
   mixTo(tuck,sg*.13,.90,.60);mixTo(air*(1-ball)*.85,sg*(.72+.06*sin(time*8+i)),1.30+.16*sin(time*7.3+i*2.4)-.3*c,.10)
   mixTo(ball*.9,sg*.30,.62,.36);if(s.rail)mixTo(1,sg*.78,1.12+sg*.12*sin(time*6),.02)
   for(let k=1;k<5;k++)mixTo(w[k],...holds[k].hand[i])
   const back=mix(-.35,-1.0,tuck),free=air*(1-w[1])*.5
   const axis=v3(sg*(.12+.55*free),.9-.75*tuck,-back*.62).normalize(),fwd=v3(-sg*.35,-.25,1)
   arm(a,J,chest,W,hand(a,axis,fwd),v3(sg*.85,-.55-.2*c,-.55))
  }
  mesh.setEnabled(!first||s.air&&false)
 }
 const sign=Math.sign

 // --- Crash -------------------------------------------------------------------
 // Verlet points: hips, neck, head, elbows, hands, knees and feet.
 function tumble(s,ground){
  const M=e.M,w=v=>V.TransformCoordinates(v,M),b=k=>{const i=id(k),q=bones[i].rotationQuaternion;return w(bones[i].position.add(spin(joint[k],q)))}
  const names=['Lthigh','Rthigh','neck','head','Lfore','Rfore','Lhand','Rhand','Lshin','Rshin','Lfoot','Rfoot']
  const v=v3(s.vx*.8,max(s.vy,1)+4.5,s.vz*.86),mid=b('chest'),wv=v3(5.5,s.vx*.2,(Math.random()-.5)*7)
  const pts=names.map(k=>{const p=b(k),r=p.subtract(mid);const u=v.add(V.Cross(wv,r));return {p,v:u,r:k==='head'?.16:k.includes('thigh')?.15:.08}})
  const L=(a,b,k=1,min)=>({a,b,k,min,d:V.Distance(pts[a].p,pts[b].p)}),S=sides[0]
  const links=[L(0,1),L(0,2),L(1,2),L(2,3),{a:0,b:3,k:.5,d:V.Distance(joint.Lthigh,joint.head)*.98},{a:1,b:3,k:.5,d:V.Distance(joint.Rthigh,joint.head)*.98}]
  for(const i of [0,1])links.push({a:2,b:4+i,k:1,d:.33},{a:4+i,b:6+i,k:1,d:S.lower},{a:i,b:8+i,k:1,d:S.thigh},{a:8+i,b:10+i,k:1,d:S.shin},{a:i,b:10+i,k:.6,d:.45,min:true},{a:2,b:6+i,k:.6,d:.2,min:true},{a:10+i,b:11-i,k:.3,d:.25,min:true})
  doll={pts,links,ground,t:0,q:Q.Identity(),front:spin(Z,body)}
  loose.length=0
  for(const m of [...skis,...poles])loose.push({m,v:v.scale(.75+.4*Math.random()).add(v3((Math.random()-.5)*9,3+5*Math.random(),(Math.random()-.5)*6)),w:v3(Math.random()*9-4,Math.random()*9-4,Math.random()*9-4)})
  mesh.setEnabled(true);first=false
 }
 function fall(dt){
  const {pts,links,ground}=doll;doll.t+=dt;let hit=0
  const steps=max(1,Math.ceil(dt/.009)),h=dt/steps
  for(let n=0;n<steps;n++){
   for(const o of pts){o.v.y-=11.6*h;o.o=o.p.clone();o.p.addInPlace(o.v.scale(h))}
   for(let k=0;k<7;k++)for(const l of links){
    const a=pts[l.a].p,b=pts[l.b].p,d=b.subtract(a),len=d.length()||1e-4;if(l.min&&len>l.d)continue
    d.scaleInPlace((len-l.d)/len*.5*l.k);a.addInPlace(d);b.subtractInPlace(d)
   }
   for(const o of pts){
    o.v=o.p.subtract(o.o).scale(1/h);const g=ground(o.p.x,o.p.z)+o.r
    if(o.p.y<g){o.p.y=g;const down=-o.v.y;if(down>3)hit=max(hit,down);const f=exp(-h*2.0);o.v.x*=f;o.v.z*=f;if(o.v.y<0)o.v.y=down>4?down*.28:0}
    const sp=o.v.length();if(sp>46)o.v.scaleInPlace(46/sp)
   }
  }
  for(const o of loose){
   o.v.y-=11.6*dt;o.m.position.addInPlace(o.v.scale(dt));const g=ground(o.m.position.x,o.m.position.z)+.06
   if(o.m.position.y<g){o.m.position.y=g;o.v.y=abs(o.v.y)*.35;const f=exp(-dt*1.1);o.v.x*=f;o.v.z*=f;o.w.scaleInPlace(exp(-dt*2))}
   const a=o.w.length();if(a>.01)o.m.rotationQuaternion=turn(o.w.scale(1/a),a*dt).multiply(o.m.rotationQuaternion)
  }
  const P=i=>pts[i].p,mid=P(0).add(P(1)).scale(.5),up=P(2).subtract(mid).normalize(),side=P(1).subtract(P(0)),front=V.Cross(flat(side,up),up)
  root.copyFrom(mid);mesh.position.copyFrom(root);mesh.rotationQuaternion.copyFromFloats(0,0,0,1)
  const o=v=>v.subtract(root),q=frame(up,front),toHead=P(3).subtract(P(2)).normalize(),hq=frame(V.Lerp(up,toHead,.7),front)
  const J=chain(o(mid).add(spin(joint.pelvis.subtract(joint.Lthigh.add(joint.Rthigh).scale(.5)),q)),q,q,q,Q.Slerp(q,hq,.5),hq)
  headAt.copyFrom(P(3));body.copyFrom(q);e.M=B.Matrix.Translation(root.x,root.y,root.z)
  const keep=poles.map(p=>[p.position.clone(),p.rotationQuaternion.clone()])
  for(const a of sides){
   const i=a.i,knee=P(8+i),foot=P(10+i),hip=J.pelvis.add(spin(a.H.subtract(joint.pelvis),q)),shin=foot.subtract(knee).normalize()
   legs(a,hip,o(foot),frame(shin.scale(-1),front.add(up.scale(.1))),o(knee).subtract(hip).add(front.scale(.15)))
   const S=J.chest.add(spin(a.S.subtract(joint.chest),q)),fore=P(6+i).subtract(P(4+i)).normalize()
   arm(a,J,q,o(P(6+i)),frame(flat(up,fore),fore).multiply(a.qHand),o(P(4+i)).subtract(S).add(front.scale(-.1)))
  }
  poles.forEach((p,i)=>{p.position.copyFrom(keep[i][0]);p.rotationQuaternion.copyFrom(keep[i][1])})
  return {hit,speed:pts[0].v.length()}
 }
 function shift(dy,dz){const f=p=>{p.y-=dy;p.z-=dz};f(root);if(doll){for(const o of doll.pts)f(o.p);for(const o of loose)f(o.m.position)}}
 // A lighter standing copy of the same body for the queue on the ridge.
 function crowd(){
  pose({air:false,grab:0,flipV:0,spinV:0,v:0,lean:0,crouch:.05,wobble:0,vy:0,vz:1,slope:0,yaw:0,p:{x:0,y:view.origin.y,z:view.origin.z}},1,{})
  const mats=bones.map(b=>B.Matrix.Compose(b.scaling,b.rotationQuaternion,b.position)),cell=.034,map=new Map(),pos=[],nor=[],uv=[],col=[],out=[],to=new Int32Array(n)
  for(let i=0;i<n;i++){
   let p=v3(0,0,0),m=v3(0,0,0);const a=V.FromArray(positions,3*i),b=V.FromArray(normals,3*i)
   for(let k=0;k<4;k++){const w=matricesWeights[4*i+k];if(!w)continue;const M=mats[matricesIndices[4*i+k]];p.addInPlace(V.TransformCoordinates(a,M).scale(w));m.addInPlace(V.TransformNormal(b,M).scale(w))}
   const key=[p.x,p.y,p.z].map(v=>Math.round(v/cell)).join()+(m.z>0)+Math.floor(colors[4*i+3])
   if(!map.has(key)){map.set(key,pos.length/3);pos.push(p.x,p.y-.06,p.z);nor.push(m.x,m.y,m.z);uv.push(uvs[2*i],uvs[2*i+1]);col.push(...colors.slice(4*i,4*i+4))}
   to[i]=map.get(key)
  }
  for(let i=0;i<indices.length;i+=3){const a=to[indices[i]],b=to[indices[i+1]],c=to[indices[i+2]];if(a!==b&&b!==c&&a!==c)out.push(a,b,c)}
  const m=new B.Mesh('climber',scene),d=new B.VertexData();d.positions=pos;d.normals=nor;d.uvs=uv;d.colors=col;d.indices=out;d.applyToMesh(m);m.hasVertexAlpha=false
  m.material=cloth('crowd cloth',['#define CROWD']);for(const k in e)delete e[k];return m
 }
 return {pose,tumble,fall,shift,crowd,root,body,headAt,tips,skis,mesh,
  reset(){doll=null;for(const k in e)delete e[k];mesh.setEnabled(true)},
  set first(v){first=v},get down(){return !!doll}}
}
