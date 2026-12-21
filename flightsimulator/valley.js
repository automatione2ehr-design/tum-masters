import {runway,rad} from './aircraft.js?v=3'
const B=BABYLON,V=B.Vector3
export function valley(scene,ground){
 let seed=481
 const rnd=()=> (seed=16807*seed%2147483647)/2147483647
 const stone='#c8b698',navy='#152638',red='#a13221',gold='#ffc543',chalk='#f4ead6'
 const material=new B.ShaderMaterial('settlements',scene,{
 vertexSource:`precision highp float;
 attribute vec3 position;
 attribute vec3 normal;
 attribute vec4 color;
 varying vec3 P,C,N;
 uniform mat4 worldViewProjection;
 void main(){P=position;N=normal;C=color.rgb;gl_Position=worldViewProjection*vec4(position,1.);}`,
 fragmentSource:`precision highp float;
 varying vec3 P,C,N;
 uniform vec3 eye;
 uniform vec3 jetPos;
 uniform float yaw;
 uniform sampler2D grit;
 void main(){
 vec2 uv=abs(N.y)>.62?P.xz:vec2(P.x+P.z,P.y);
 vec3 rough=texture2D(grit,uv/38.).rgb;
 float light=max(0.,dot(normalize(N),normalize(vec3(-.45,.39,-1.))));
 vec3 albedo=C*(.62+.42*rough.r+.26*rough.b);
 vec3 lit=albedo*(vec3(.42,.49,.64)+light*vec3(.85,.69,.47));
 float height=jetPos.y-P.y;
 if(height>0.&&height<35.){
  vec2 delta=P.xz-jetPos.xz-vec2(.45,1.)*height/.39;
  float u=dot(delta,vec2(cos(yaw),-sin(yaw)));
  float v=dot(delta,vec2(sin(yaw),cos(yaw)));
  float body=length(vec2(u,v*.12))-.81;
  float wing=max(abs(u)-7.8,abs(v+.075*abs(u))-(1.34-.108*abs(u)));
  float tail=max(abs(u)-2.7,abs(v+6.)-.56);
  float shade=1.-smoothstep(-.21,.27+height*.08,min(body,min(wing,tail)));
  lit*=1.-.56*shade*(1.-height/35.);
 }
 float fade=smoothstep(1800.,13600.,length(P-eye));
 gl_FragColor=vec4(mix(lit,vec3(.64,.73,.83),fade),1.);
 }`},{attributes:['position','normal','color'],uniforms:['worldViewProjection','eye','jetPos','yaw'],samplers:['grit']})
 material.setTexture('grit',new B.Texture('../everestclimb/gneiss.webp',scene))
 material.setVector3('eye',scene.activeCamera.position)
 material.backFaceCulling=false
 const batch=new B.VertexData()
 let pts=[],norm=[],colors=[],ids=[]
 const cube=B.VertexData.CreateBox({size:1})
 function block(p,w,h,l,color,angle=0,pitch=0,roll=0,form=cube){
  const transform=B.Matrix.Compose(new V(w,h,l),B.Quaternion.RotationYawPitchRoll(angle,pitch,roll),p)
  const offset=pts.length/3,c=B.Color3.FromHexString(color)
  for(let i=0;i<form.positions.length;i+=3){
   const v=V.TransformCoordinates(V.FromArray(form.positions,i),transform)
   const n=V.TransformNormal(V.FromArray(form.normals,i),transform).normalize()
   pts.push(v.x,v.y,v.z);norm.push(n.x,n.y,n.z);colors.push(c.r,c.g,c.b,1)
  }
  for(const j of form.indices)ids.push(offset+j)
 }
 function bake(name){
  const mesh=new B.Mesh(name,scene)
  batch.positions=pts;batch.normals=norm;batch.colors=colors;batch.indices=ids
  batch.applyToMesh(mesh);mesh.material=material;mesh.isPickable=false;mesh.freezeWorldMatrix()
  pts=[];norm=[];colors=[];ids=[]
 }
 function strip(u,v,y,w,h,l,c){
  const p=runway.point(u,v);p.y+=y;block(p,w,h,l,c,60*rad,-Math.atan(.105))
 }
 strip(0,0,-.35,23,.7,530,'#454950')
 for(let i=0;i<290;i++)strip((rnd()-.5)*450,(rnd()>.5?1:-1)*(1.7+rnd()*.85),.012,.08+rnd()*.19,.017,2+rnd()*16,'#34373e')
 for(let j=-6;j<=6;j++)strip(156+j*11,-36,.025,32,.043,.13,gold)
 for(const u of [-163,195])for(const side of [-1,1])strip(u,side*5.4,.032,1.3,.036,13,chalk)
 for(let i=-240;i<245;i+=24)strip(i,0,.026,.46,.045,11,chalk)
 for(const s of [-1,1]){
  strip(0,s*9.4,.03,.28,.04,522,chalk)
  for(let i=-250;i<=250;i+=25)strip(i,s*10.7,.18,.36,.34,.36,gold)
  for(let i=-4;i<=4;i++)strip(251*s,i*1.91,.046,.92,.036,16,chalk)
 }
 for(let j=0;j<2;j++){
  const d=j*5-2.5
  for(let k of [-1,1])strip(-225,d+1.7*k,.06,.48,.05,8,chalk)
  for(let k of [-4,4])strip(-225+k,d,.06,3.8,.05,.54,chalk)
 }
 strip(-225,2.5,.069,3.8,.05,.52,chalk)
 strip(-223,4.2,.095,.61,.05,3.4,'#414449')
 strip(157,-39,-.35,60,.72,170,'#747981')
 strip(190,-59,3,19,11,56,stone);strip(190,-59,9,20,1,58,'#306475')
 strip(175,-44,8,9,19,9,stone);strip(175,-44,18,12,4,12,navy);strip(175,-44,20.3,13,.63,13,red)
 for(let i=0;i<8;i++)strip(169+i*6,-49,5,1,3,4,navy)
 bake('Lukla 06 / 24')
 const cone=B.VertexData.CreateCylinder({diameterTop:.01,diameterBottom:1,height:1,tessellation:8})
 function town(x,z,count,spread,monastery=false){
  for(let j=0;j<count;j++){
   const a=x+(rnd()-.5)*spread,b=z+(rnd()-.5)*spread
   const [u,v]=runway.local(a,b)
   if(Math.abs(u)<340&&Math.abs(v)<99)continue
   const y=ground(a,b),w=7+10*rnd(),l=8+7*rnd(),h=5+rnd()*7
   block(new V(a,y+h/2-5,b),w,h+10,l,stone)
   block(new V(a,y+h-1.6,b),w+.14,1.5,l+.14,navy)
   for(const s of [-1,1])for(const t of [-.3,0,.3]){
    block(new V(a+w*t,y+h-4,b+s*l*.501),1.42,1.7,.08,navy)
    block(new V(a+s*w*.501,y+h-4,b+l*t),.08,1.7,1.42,navy)
   }
   const roof=['#327793','#925440','#526e61','#326593'][j%4]
   for(const s of [-1,1])block(new V(a+s*w*.25,y+h+1,b),w*.58,.55,l+1.7,roof,0,0,-.23*s)
  }
  if(monastery){
   const y=ground(x,z)
   for(let k=0;k<3;k++){
    block(new V(x,y+7+k*8,z),44-k*9,13,38-k*9,k?red:chalk)
    block(new V(x,y+14+k*8,z),49-k*9,2,42-k*9,gold)
   }
   block(new V(x,y+36,z),6,14,6,gold,0,0,0,cone)
  }
  bake('Khumbu')
 }
 town(-16486,-37354,220,620);town(-18171,-24255,260,560,true);town(-13239,-20942,55,310,true);town(-7716,-14970,66,280)
 for(let i=0;i<135;i++){
  const x=-4551+(rnd()-.5)*225,z=-2567+(rnd()-.5)*175
  block(new V(x,ground(x,z)+1,z),5,5,5,i%3?gold:red,0,0,0,cone)
 }
 bake('Base camp')
 for(const [cx,cz] of [[-16486,-37354],[-18171,-24255],[-13239,-20942]]){
  for(let i=0;i<1950;i++){
   const x=cx+(rnd()-.5)*1660,z=cz+(rnd()-.5)*1660,y=ground(x,z)
   const [u,v]=runway.local(x,z)
   if(y>3940||Math.abs(u)<390&&Math.abs(v)<106||Math.hypot(x-cx,z-cz)<170)continue
   const h=7+rnd()*17
   block(new V(x,y+h*.32,z),h*.43,h,h*.43,i%2?'#233e2a':'#293e33',0,0,0,cone)
  }
  bake('Forest')
 }
 const traffic=[]
 for(let i=0;i<4;i++){
  const body=new B.TransformNode('traffic',scene)
  function part(x,y,z,w,h,l,c,round=false){
   const m=round?B.MeshBuilder.CreateSphere('cabin',{diameter:1,segments:8},scene):B.MeshBuilder.CreateBox('frame',{},scene)
   m.scaling.set(w,h,l);m.position.set(x,y,z);m.parent=body
   const mat=new B.StandardMaterial('paint',scene);mat.diffuseColor=B.Color3.FromHexString(c);m.material=mat
   return m
  }
  const heli=i<2
  part(0,0,0,2,heli?2.3:2,heli?5:14,heli?red:chalk,true)
  part(0,.25,heli?1.25:4,1.94,1.55,2.26,navy,true)
  part(0,.3,-4,.44,.4,6,chalk);part(0,1,-6.4,.21,2,1.2,red)
  const rotor=part(0,heli?1.65:0,0,heli?11:15,.14,heli?.26:1.7,heli?navy:chalk)
  if(heli)part(0,1,0,.22,1.3,.22,navy)
  traffic.push({body,rotor,heli})
 }
 return (t,pos,yaw)=>{
  material.setVector3('jetPos',pos);material.setFloat('yaw',yaw)
  traffic.forEach(({body,rotor,heli},i)=>{
  const a=t*(heli?.04:.024)+i*2,r=heli?900:4300
  const x=[-16486,-4551,2680,-12000][i]+Math.sin(a)*r,z=[-37354,-2567,-4000,-17200][i]+Math.cos(a)*r
  body.position.set(x,Math.max(ground(x,z)+230,[3720,6350,9250,7350][i]),z)
  body.rotation.set(0,a+Math.PI/2,-.23)
  if(heli)rotor.rotation.y=t*34
 })
 }
}
