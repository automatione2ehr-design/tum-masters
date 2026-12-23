// Snow in the air. Particles are written once into a ring buffer and flown by
// the vertex shader, so thousands of them cost the processor almost nothing.
import {LIB} from './scene.js'
const B=BABYLON,{random,max,min,floor,sin,cos,PI}=Math
const quad=(scene,name)=>{const m=new B.Mesh(name,scene);m.setVerticesData('position',[-1,-1,0,1,-1,0,1,1,0,-1,1,0]);m.setIndices([0,1,2,0,2,3]);m.alwaysSelectAsActiveMesh=true;m.isPickable=false;m.renderingGroupId=1;return m}
const sprayVS=`precision highp float;
attribute vec3 position;attribute vec4 a;attribute vec4 b;attribute vec4 c;
uniform mat4 viewProjection;uniform mat4 view;uniform vec3 eye;uniform float now;
varying vec2 U;varying vec4 K;varying vec3 P;
void main(){
 float t=now-a.w,life=c.x,u=t/life;
 if(t<0.||u>=1.){gl_Position=vec4(0.,0.,-9.,1.);return;}
 float kind=c.y,drag=kind<.5?2.4:kind<1.5?.9:kind<2.5?.7:.6,g=kind<.5?3.6:kind<1.5?7.:kind<2.5?-.5:9.8;
 vec3 p=a.xyz+b.xyz*(1.-exp(-drag*t))/drag;p.y-=.5*g*t*t*(kind<.5?exp(-t*.6):1.);
 float size=b.w*(kind<.5?.35+2.6*sqrt(u):kind<1.5?1.:kind<2.5?.6+.8*u:1.);
 vec3 X=vec3(view[0][0],view[1][0],view[2][0]),Y=vec3(view[0][1],view[1][1],view[2][1]);
 float r=c.z*6.28+(c.w-.5)*t*2.,s=sin(r),co=cos(r);vec2 q=position.xy;
 if(kind>2.5){vec3 d=b.xyz-vec3(0.,g*t,0.);Y=normalize(d);X=normalize(cross(Y,eye-p));q*=vec2(.18,2.2);s=0.;co=1.;}
 q=vec2(q.x*co-q.y*s,q.x*s+q.y*co);
 P=p+(X*q.x+Y*q.y)*size;U=position.xy;
 float fade=kind<.5?pow(1.-u,1.6)*min(1.,t*26.):kind<2.5&&kind>1.5?smoothstep(0.,.12,u)*(1.-smoothstep(.55,1.,u)):1.-u*u;
 K=vec4(fade*smoothstep(.5,2.6,length(p-eye)),kind,c.z,u);
 gl_Position=viewProjection*vec4(P,1.);
}`
const sprayFS=`precision highp float;varying vec2 U;varying vec4 K;varying vec3 P;
${LIB}
void main(){
 float r=length(U);if(r>1.)discard;
 vec3 v=normalize(P-eye);float f=max(dot(v,sun),0.),back=.10+.55*pow(f,3.)+.9*pow(f,14.);
 if(K.y>2.5){gl_FragColor=vec4(mix(vec3(6.,2.2,.4),vec3(9.,7.,4.),1.-K.w)*(1.-r),K.x);return;}
 float t=fbm(U*(K.y>1.5?5.:2.6)+K.z*90.+K.w*.9);
 float a=smoothstep(1.,.15,r+.65*(t-.42));
 vec3 c;float alpha;
 if(K.y>1.5){
  float up=U.y*.5+.5+(t-.5)*.9;
  c=amb*(1.0+.4*up)+sunCol*(.16+.38*clamp(up,0.,1.)+back*.25);alpha=a*.92;
 }else if(K.y>.5){c=(amb+sunCol*(.45+back))*1.3;alpha=smoothstep(1.,.2,r);}
 else{c=amb*1.05+sunCol*(.30+back)*(.75+.5*t);alpha=a*.44;}
 c+=misc.z*vec3(1.,.9,.72)*.16;
 gl_FragColor=vec4(air(c,v,length(P-eye)),alpha*K.x);
}`
// Falling snow wraps around the lens and stretches with speed.
const flakeVS=`precision highp float;attribute vec3 position;attribute vec4 a;
uniform mat4 viewProjection;uniform vec3 eye;uniform vec3 drift;uniform vec3 rush;uniform float amount;varying vec2 U;varying float K;varying vec3 P;
void main(){
 vec3 box=vec3(34.,22.,40.),p=eye+(fract(a.xyz+drift/box)-.5)*box;
 vec3 d=p-eye;float dist=length(d);vec3 s=rush*.016,X=normalize(cross(s+vec3(0.,.0001,0.),d));
 float w=.011+.014*a.w;P=p+X*position.x*w+s*position.y*.5+normalize(s+vec3(0.,.001,0.))*position.y*w;
 U=position.xy;K=step(fract(a.w*7.7),amount)*smoothstep(.9,3.,dist)*(1.-smoothstep(13.,19.,dist));
 gl_Position=viewProjection*vec4(P,1.);
}`
const flakeFS=`precision highp float;varying vec2 U;varying float K;varying vec3 P;
${LIB}
void main(){float r=length(U);if(r>1.||K<.01)discard;vec3 v=normalize(P-eye);
 gl_FragColor=vec4(amb*1.4+sunCol*(.35+.9*pow(max(dot(v,sun),0.),4.))+misc.z*.35,(1.-r*r)*.62*K);}`
export function effects(scene,view,{low=false}={}){
 const N=low?2200:5200,data=new Float32Array(N*12),engine=scene.getEngine(),mesh=quad(scene,'spray')
 const buffer=new B.Buffer(engine,data,true,12,false,true)
 mesh.setVerticesBuffer(buffer.createVertexBuffer('a',0,4));mesh.setVerticesBuffer(buffer.createVertexBuffer('b',4,4));mesh.setVerticesBuffer(buffer.createVertexBuffer('c',8,4))
 mesh.forcedInstanceCount=N
 const blend=m=>{m.needAlphaBlending=()=>true;m.alphaMode=B.Constants.ALPHA_COMBINE;m.disableDepthWrite=true;return m}
 const mat=mesh.material=blend(view.material('spray',sprayVS,sprayFS,{attributes:['position','a','b','c'],uniforms:['view','now']}))
 mesh.alphaIndex=10
 const M=1500,seeds=new Float32Array(M*4);for(let i=0;i<seeds.length;i++)seeds[i]=random()
 const flakes=quad(scene,'flakes');flakes.setVerticesBuffer(new B.Buffer(engine,seeds,false,4,false,true).createVertexBuffer('a',0,4));flakes.forcedInstanceCount=M
 const fm=flakes.material=blend(view.material('flakes',flakeVS,flakeFS,{attributes:['position','a'],uniforms:['drift','rush','amount']}));flakes.alphaIndex=11
 let head=0,now=0,dirty=false;const drift=new B.Vector3(),rush=new B.Vector3()
 function emit(x,y,z,vx,vy,vz,size,life,kind=0){
  const o=12*head;head=(head+1)%N
  data[o]=x;data[o+1]=y;data[o+2]=z;data[o+3]=now-random()*.012;data[o+4]=vx;data[o+5]=vy;data[o+6]=vz;data[o+7]=size
  data[o+8]=life*(.7+.6*random());data[o+9]=kind;data[o+10]=random();data[o+11]=random();dirty=true
 }
 const r=()=>random()*2-1
 function burst(p,v,power){
  const n=floor((low?60:150)*power)
  for(let i=0;i<n;i++){const a=random()*2*PI,q=(2+7*random())*power;emit(p.x+r()*.5,p.y+.1,p.z+r()*.7,v.x*.45+cos(a)*q,1.5+random()*6.5*power,v.z*.55+sin(a)*q,.25+.5*random()*power,.9+random()*.8)}
  for(let i=0;i<n;i++){const a=random()*2*PI,q=3+9*random();emit(p.x,p.y+.1,p.z,v.x*.6+cos(a)*q*power,2+random()*8*power,v.z*.7+sin(a)*q*power,.012+.022*random(),1.1,1)}
 }
 function update(dt,cam,vel,snow){
  now+=dt
  // Precision holds up for hours when the clock wraps with the buffer.
  if(now>2000){for(let i=0;i<N;i++)data[12*i+3]-=now;now=0;dirty=true}
  if(dirty){buffer.update(data);dirty=false}
  mat.setFloat('now',now)
  drift.x+=(-1.4)*dt;drift.y-=1.5*dt;drift.z-=0
  const e=cam.globalPosition;rush.copyFrom(vel);rush.y+=1.5
  // The seeds stay fixed in the world, so they stream past with the camera.
  fm.setVector3('drift',new B.Vector3(drift.x-e.x,drift.y-e.y,drift.z-e.z)).setVector3('rush',rush).setFloat('amount',snow)
 }
 view.shift.push((dy,dz)=>{for(let i=0;i<N;i++){data[12*i+1]-=dy;data[12*i+2]-=dz}dirty=true;drift.y-=dy;drift.z-=dz})
 return {emit,burst,update,clear(){data.fill(0);for(let i=0;i<N;i++)data[12*i+3]=-99;dirty=true}}
}
