// Moving snow: lit powder puffs and tumbling blocks. Every position is a
// function of time, so frames can be drawn in any order.
const B=BABYLON,V=B.Vector3,{sin,cos,sqrt,min,max,abs,PI,floor,exp,hypot}=Math
export const random=seed=>()=>((seed=Math.imul(seed^seed>>>15,1|seed)+0x6D2B79F5|0)>>>0)/4294967296
const vertexSource=`precision highp float;
attribute vec3 position;
attribute vec4 spot;
attribute vec4 look;
uniform mat4 view;uniform mat4 projection;uniform vec3 eye;
varying vec2 q;varying vec4 l;varying float dist;varying vec3 right;varying vec3 up;
void main(){
 vec4 c=view*vec4(spot.xyz,1.);
 float s=sin(look.x),k=cos(look.x);
 vec2 o=vec2(position.x*k-position.y*s,position.x*s+position.y*k);
 q=position.xy;l=look;dist=c.z;
 right=vec3(k,s,0.);up=vec3(-s,k,0.);
 c.xy+=o*spot.w;
 gl_Position=projection*c;
}`
const fragmentSource=`precision highp float;
varying vec2 q;varying vec4 l;varying float dist;varying vec3 right;varying vec3 up;
uniform sampler2D cloud;uniform vec3 sun;uniform vec3 bright;uniform vec3 shade;uniform vec2 clear;
void main(){
 float r=length(q);
 vec2 uv=q*.20+vec2(l.y*7.31,l.y*3.17);
 vec4 a=texture2D(cloud,uv),b=texture2D(cloud,uv*2.3+.37),d=texture2D(cloud,uv*5.9+.71);
 if(r>1.)discard;
 float n=a.r*.56+b.r*.29+d.r*.15;
 // Ragged rim, solid heart: billows of dry powder instead of round fog.
 float body=1.-r*1.02-(1.-n)*.92+.30;
 float alpha=smoothstep(.02,.24,body)*l.z*smoothstep(clear.x,clear.y,dist);
 if(alpha<.004)discard;
 vec2 slope=(a.gb-.5)*1.35+(b.gb-.5)*1.1+(d.gb-.5)*.7;
 vec3 m=normalize(vec3(q*1.15+slope,.50));
 vec3 w=right*m.x+up*m.y+vec3(0.,0.,m.z);
 float light=clamp(dot(w,sun)*.80+.30,0.,1.);
 float hollow=smoothstep(.22,.66,n);
 light=light*(.45+.75*hollow)*l.w*1.25;
 vec3 c=mix(shade,bright,clamp(light,0.,1.));
 gl_FragColor=vec4(c,alpha);
}`
function clouds(scene){
 // Tileable value noise with its slope in the other channels.
 const N=256,h=new Float32Array(N*N),next=random(77)
 for(let o=0,f=4,g=.5;o<6;o++,f*=2,g*=.52){
  const lattice=Float32Array.from({length:f*f},next)
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const u=x*f/N,v=y*f/N,i=floor(u),j=floor(v);let a=u-i,b=v-j;a=a*a*(3-2*a);b=b*b*(3-2*b)
   const at=(p,q)=>lattice[(q%f)*f+p%f]
   h[y*N+x]+=g*((at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b)
  }
 }
 let lo=9,hi=-9;for(const v of h){lo=min(lo,v);hi=max(hi,v)}
 const data=new Uint8Array(N*N*4),at=(x,y)=>(h[((y+N)%N)*N+(x+N)%N]-lo)/(hi-lo)
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const k=4*(y*N+x),c=v=>max(0,min(255,v*255))
  data[k]=c(at(x,y));data[k+1]=c(.5-(at(x+2,y)-at(x-2,y))*3.2);data[k+2]=c(.5-(at(x,y+2)-at(x,y-2))*3.2);data[k+3]=255
 }
 const map=B.RawTexture.CreateRGBATexture(data,N,N,scene,true,false,B.Texture.TRILINEAR_SAMPLINGMODE)
 map.wrapU=map.wrapV=B.Texture.WRAP_ADDRESSMODE;return map
}
export function powder(scene,capacity=1800){
 const mesh=new B.Mesh('powder',scene)
 Object.assign(new B.VertexData(),{positions:[-1,-1,0,1,-1,0,1,1,0,-1,1,0],indices:[0,1,2,0,2,3]}).applyToMesh(mesh)
 const mat=mesh.material=new B.ShaderMaterial('powder',scene,{vertexSource,fragmentSource},{attributes:['position','spot','look'],uniforms:['view','projection','eye','sun','bright','shade','clear'],samplers:['cloud'],needAlphaBlending:true})
 mat.backFaceCulling=false;mat.disableDepthWrite=true;mat.setTexture('cloud',clouds(scene))
 mesh.metadata={layer:2};mesh.alwaysSelectAsActiveMesh=true;mesh.alphaIndex=10
 const spot=new Float32Array(capacity*4),look=new Float32Array(capacity*4)
 mesh.thinInstanceRegisterAttribute('spot',4);mesh.thinInstanceRegisterAttribute('look',4)
 mesh.thinInstanceSetBuffer('matrix',new Float32Array(capacity*16).map((_,i)=>i%16%5===0?1:0),16,true)
 mesh.thinInstanceSetBuffer('spot',spot,4,false);mesh.thinInstanceSetBuffer('look',look,4,false)
 // Puffs are [x, y, z, size, turn, seed, alpha, light].
 return {mesh,draw(list,cam,{sun=new V(-.4,.8,.3),bright=[.97,.985,1],shade=[.42,.53,.68],clear=[.2,1.3]}={}){
  const e=cam.position,f=cam.getDirection(V.Forward())
  for(const p of list)p.d=(p[0]-e.x)*f.x+(p[1]-e.y)*f.y+(p[2]-e.z)*f.z
  list=list.filter(p=>p.d>.1&&p[6]>.004).sort((a,b)=>b.d-a.d).slice(-capacity)
  list.forEach((p,i)=>{spot.set([p[0],p[1],p[2],p[3]],i*4);look.set([p[4],p[5],p[6],p[7]],i*4)})
  mesh.setEnabled(list.length>0);mesh.thinInstanceCount=list.length
  mesh.thinInstanceBufferUpdated('spot');mesh.thinInstanceBufferUpdated('look')
  const s=V.TransformNormal(sun.normalizeToNew(),cam.getViewMatrix(true));s.z*=-1
  mat.setVector3('sun',s).setVector3('bright',V.FromArray(bright)).setVector3('shade',V.FromArray(shade)).setVector2('clear',new B.Vector2(...clear))
 }}
}
export function blocks(scene,capacity=260){
 const mesh=B.MeshBuilder.CreateIcoSphere('snow block',{subdivisions:5,radius:1,updatable:true,flat:false},scene),p=mesh.getVerticesData('position')
 for(let i=0;i<p.length;i+=3){
  const [x,y,z]=[p[i],p[i+1],p[i+2]],f=.74+.20*sin(x*3.1+y*2.7)*cos(z*3.3+1)+.12*sin(y*6+x*5)*sin(z*7)+.06*sin(x*13+z*11)*sin(y*12)
  p[i]=x*f*1.15;p[i+1]=y*f*.85;p[i+2]=z*f
 }
 mesh.updateVerticesData('position',p)
 const normals=mesh.getVerticesData('normal');B.VertexData.ComputeNormals(p,mesh.getIndices(),normals);mesh.updateVerticesData('normal',normals)
 const mat=mesh.material=new B.StandardMaterial('packed snow',scene)
 mat.diffuseColor=new B.Color3(.80,.86,.93);mat.emissiveColor=new B.Color3(.15,.20,.28);mat.specularColor=new B.Color3(.05,.05,.06)
 mesh.alwaysSelectAsActiveMesh=true
 const data=new Float32Array(capacity*16),m=new B.Matrix()
 mesh.thinInstanceSetBuffer('matrix',data,16,false)
 // Blocks are [x, y, z, size, turn a, turn b].
 return {mesh,draw(list){
  list=list.slice(0,capacity)
  list.forEach((b,i)=>{B.Matrix.ComposeToRef(new V(b[3],b[3],b[3]),B.Quaternion.RotationYawPitchRoll(b[4],b[5],b[4]*.7),new V(b[0],b[1],b[2]),m);m.copyToArray(data,i*16)})
  mesh.setEnabled(list.length>0);mesh.thinInstanceCount=list.length;mesh.thinInstanceBufferUpdated('matrix')
 }}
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
