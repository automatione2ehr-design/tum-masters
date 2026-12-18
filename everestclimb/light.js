const B=BABYLON,V=B.Vector3
// Both shadow passes share a light basis. The local cascade follows the
// climber in snapped increments. The coarse one covers the entire pitch.
const basis=`
uniform vec3 sun;
uniform vec3 axisX;
uniform vec3 axisY;
vec3 projectLight(vec3 d,float size){
 return .5+vec3(dot(d,axisX),dot(d,axisY),-dot(d,sun)*.33)/size;
}`
const shadowVS=`precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform vec3 center;
uniform float extent;
varying float depth;
${basis}
void main(){
 vec3 s=projectLight((world*vec4(position,1.)).xyz-center,extent);
 depth=s.z;
 gl_Position=vec4(2.*s-1.,1.);
}`
const shadowFS=`precision highp float;
varying float depth;
void main(){
 float u=clamp(depth,.0,.99998)*255.;
 gl_FragColor=vec4(floor(u)/255.,fract(u),0.,1.);
}`
const vertexSource=`precision highp float;
attribute vec3 position;
attribute vec3 normal;
uniform mat4 world;
uniform mat4 worldViewProjection;
uniform sampler2D snowHR;
uniform sampler2D iceHR;
uniform sampler2D rockHR;
uniform float mode;
uniform float ice;
varying vec3 p;
varying vec3 n;
void main(){
 vec3 q=position;
 n=normalize(mat3(world)*normal);
 if(mode<.5){
  vec2 uv=q.xz+q.y*vec2(.23,.39);
  float h=mix(texture2D(snowHR,uv*.21).r,texture2D(iceHR,uv*.14).r,ice);
  q.y+=.085*(mix(texture2D(rockHR,uv*.16).r,h,smoothstep(.44,.84,abs(n.y)))-.5);
 }
 p=(world*vec4(q,1.)).xyz;
 gl_Position=worldViewProjection*vec4(q,1.);
}`
const fragmentSource=`precision highp float;
varying vec3 p;
varying vec3 n;
uniform sampler2D snow;
uniform sampler2D rock;
uniform sampler2D glacier;
uniform sampler2D sky;
uniform sampler2D localDepth;
uniform sampler2D wideDepth;
uniform sampler2D snowHR;
uniform sampler2D iceHR;
uniform sampler2D rockHR;
uniform sampler2D cloudNoise;
uniform sampler2D ambientMap;
uniform vec3 eye;
uniform vec3 nearCenter;
uniform vec3 wideCenter;
uniform float storm;
uniform float mode;
uniform float ice;
uniform float time;
uniform float cloudLevel;
uniform float exposure;
${basis}
float localTap(vec3 s,float bias){
 vec2 depth=textureLod(localDepth,s.xy,0.).rg;
 return smoothstep(.0,bias,s.z-dot(depth,vec2(1.,.00392157))-bias);
}
float localShadow(vec3 s,float bias){
 if(max(abs(s.x-.5),abs(s.y-.5))>.499)return 0.;
 vec3 off=vec3(.00031,.00031,0.);
 return .25*(localTap(s+off,bias)+localTap(s-off,bias)+localTap(s+vec3(off.x,-off.y,0.),bias)+localTap(s+vec3(-off.x,off.y,0.),bias));
}
float wideTap(vec3 s,float bias){
 vec2 depth=textureLod(wideDepth,s.xy,0.).rg;
 return smoothstep(.0,bias,s.z-dot(depth,vec2(1.,.00392157))-bias);
}
float wideShadow(vec3 s,float bias){
 if(max(abs(s.x-.5),abs(s.y-.5))>.499)return 0.;
 vec3 off=vec3(.00031,.00031,0.);
 return .25*(wideTap(s+off,bias)+wideTap(s-off,bias)+wideTap(s+vec3(off.x,-off.y,0.),bias)+wideTap(s+vec3(-off.x,off.y,0.),bias));
}
float occlusion(vec3 N){
 vec3 s=projectLight(p-nearCenter,48.);
 float edge=smoothstep(.385,.49,max(abs(s.x-.5),abs(s.y-.5)));
 float b=.00035+.0007*(1.-max(0.,dot(N,sun)));
 float a=0.,c=0.;
 if(edge<1.)a=localShadow(s,b);
 if(edge>0.)c=wideShadow(projectLight(p-wideCenter,445.),b);
 return mix(a,c,edge);
}
float noise3(vec3 q){
 vec3 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
 vec2 uv=(i.xy+vec2(37.,17.)*i.z+f.xy+.5)/256.;
 vec2 rg=textureLod(cloudNoise,uv,0.).rg;
 return mix(rg.x,rg.y,f.z);
}
vec3 clouds(vec3 col,vec3 v,float dist){
 if(dist<95.||abs(v.y)<.012)return col;
 float a=(cloudLevel-eye.y)/v.y,b=(cloudLevel+270.-eye.y)/v.y;
 float start=max(40.,min(a,b)),stop=min(min(13000.,dist),max(a,b));
 if(stop<=start)return col;
 float ds=(stop-start)/12.;
 vec4 acc=vec4(0.);
 for(int i=0;i<12;i++){
  vec3 at=eye+v*(start+(float(i)+.5)*ds);
  vec3 q=(at+vec3(time*6.,0.,time*1.6))*vec3(.003,.006,.003);
  float k=(at.y-cloudLevel)/270.;
  float f=.62*noise3(q)+.27*noise3(q*2.3)+.11*noise3(q*6.);
  float rho=max(0.,f-.46-.44*abs(k-.5)+.14*storm);
  float opacity=(1.-exp(-rho*ds*.025))*(1.-acc.a);
  acc+=vec4(mix(vec3(.39,.55,.74),vec3(1.,.965,.9),k),1.)*opacity;
  if(acc.a>.96)break;
 }
 return col*(1.-acc.a)+acc.rgb;
}
vec3 film(vec3 c){
 c=max(c,vec3(.0))*exposure;
 return clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),.0,1.);
}
void main(){
 float dist=length(p-eye);vec3 v=(p-eye)/dist;
 vec2 st=vec2(.5+atan(v.x,v.z)/6.283185,max(.504,.5+asin(v.y)/3.14159));
 vec3 air=textureLod(sky,st,0.).rgb*vec3(.59,.84,1.06);
 float facing=max(0.,dot(v,sun));
 air+=vec3(1.,.71,.41)*(.54*pow(facing,21.)+6.*pow(facing,1400.));
 air=mix(air,vec3(.66,.77,.87),.86*storm);
 vec3 c=air;
 if(mode<1.5||mode>2.5){
  vec3 N=normalize(n);if(N.y<0.)N=-N;
  bool farfield=mode>.5&&mode<1.5;
  float sz=farfield?.022:1.;
  vec2 uv=(p.xz+vec2(.23,.39)*p.y)*sz;
  vec2 wall=vec2(p.x+.43*p.z,p.y-.24*p.z)*sz;
  vec3 a=texture2D(snow,uv*.21).rgb;
  vec3 b=texture2D(rock,wall*.16).rgb;
  vec3 h=texture2D(snowHR,uv*.21).rgb;
  vec3 r=texture2D(rockHR,wall*.16).rgb;
  float field=texture2D(rockHR,uv*.024).r;
  float cov=smoothstep(.46,.71,N.y+.32*(field-.5)+.26*(b.b-.5)+.14*(h.r-.5)-(farfield?.115:.0));
  float frost=farfield?0.:clamp(ice*(1.28-.66*field),0.,1.);
  if(mode>2.5)frost=1.;
  vec2 iu=mix(wall,uv,smoothstep(.43,.74,N.y))*.14;
  vec3 ii=texture2D(glacier,iu).rgb,ih=texture2D(iceHR,iu).rgb;
  vec3 detail=mix(mix(b,a,cov),ii,frost);
  vec3 hr=mix(mix(r,h,cov),ih,frost);
  vec2 bump=(detail.rg-.5)*mix(1.12,.63,cov);
  N=normalize(N+vec3(bump.x,.1*bump.y,bump.y));
  vec3 albedo=mix(vec3(.075,.086,.104)+vec3(.34,.30,.27)*b.b,vec3(.76,.86,1.)*(.70+.38*a.b),cov);
  albedo=mix(albedo,mix(vec3(.12,.41,.55),vec3(.89,.97,1.),ii.b),frost);
  float ao=(.66+.24*hr.r+.1*field)*texture2D(ambientMap,vec2(.5+p.x/64.,(p.z+8.)/256.)).r;
  float shadow=farfield?0.:occlusion(N);
  float direct=max(0.,dot(N,sun))*(1.-shadow*.91)*(1.-storm*.89);
  vec3 halfV=normalize(sun-v);
  float rough=clamp(hr.g,.14,.94);
  float spec=pow(max(0.,dot(N,halfV)),mix(132.,9.,rough))*(.09+.69*frost+.2*(1.-rough));
  float fresnel=pow(1.-abs(dot(v,N)),4.);
  c=albedo*(vec3(.37,.51,.72)*ao+vec3(1.33,1.07,.83)*direct)+direct*spec+fresnel*frost*.17;
  c*=.72+.37*hr.b;
  float haze=1.-exp(-dist*(.000067+.009*storm*storm));
  c=mix(c,mix(vec3(.57,.72,.92),air,.49),haze);
 }
 c=clouds(c,v,dist);
 gl_FragColor=vec4(film(c),1.);
}`
export function lighting(scene,route,assets){
 const stage=route.id
 const sun=new V(-.73,.48,.26).normalize(),axisX=V.Cross(V.Up(),sun).normalize(),axisY=V.Cross(sun,axisX)
 const nodes=[]
 const center=new V(0,route.height(route.end/2),route.end/2),local=V.Zero()
 function cascade(size,origin){
  const rt=new B.RenderTargetTexture('shadow'+size,2048,scene,false,true,B.Constants.TEXTURETYPE_UNSIGNED_BYTE,false,B.Texture.NEAREST_SAMPLINGMODE)
  rt.clearColor=new B.Color4(1,1,1,1)
  rt.refreshRate=0;rt.renderParticles=false
  rt.wrapU=rt.wrapV=B.Texture.CLAMP_ADDRESSMODE
  const m=new B.ShaderMaterial('depth'+size,scene,{vertexSource:shadowVS,fragmentSource:shadowFS},{attributes:['position'],uniforms:['world','sun','axisX','axisY','center','extent']})
  m.backFaceCulling=false;m.setFloat('extent',size).setVector3('center',origin)
  scene.customRenderTargets.push(rt);nodes.push(m)
  return {rt,m}
 }
 const near=cascade(48,local),wide=cascade(445,center)
 const maps={...assets,localDepth:near.rt,wideDepth:wide.rt}
 const mats=[0,1,2,3].map(mode=>{
  const m=new B.ShaderMaterial('mountain'+mode,scene,{vertexSource,fragmentSource},{attributes:['position','normal'],uniforms:['world','worldViewProjection','sun','axisX','axisY','nearCenter','wideCenter','eye','storm','mode','ice','time','cloudLevel','exposure'],samplers:Object.keys(maps)})
  for(const [name,map] of Object.entries(maps))m.setTexture(name,map)
  m.setFloat('mode',mode).setFloat('ice',[.04,.55,.22,.72,.09,.16,.03,.06][stage])
  m.setVector3('wideCenter',center).setVector3('nearCenter',local)
  m.setFloat('cloudLevel',stage<3?-445:-640)
  m.backFaceCulling=false;nodes.push(m);return m
 })
 function setup(casters){
  for(const {rt,m} of [near,wide]){
   rt.renderList=casters
   for(const mesh of casters)rt.setMaterialForRendering(mesh,m)
  }
 }
 let interval=-1
 function update(eye,time,storm){
  const tick=Math.floor(time/12)
  if(interval!==tick){
   interval=tick;sun.set(-.73,.43+.17*Math.sin(tick*.09+stage*.32),.26+.14*Math.sin(.06*tick)).normalize()
   axisX.copyFrom(V.Cross(V.Up(),sun)).normalize();axisY.copyFrom(V.Cross(sun,axisX))
   for(const m of nodes)m.setVector3('sun',sun).setVector3('axisX',axisX).setVector3('axisY',axisY)
   near.rt.resetRefreshCounter();wide.rt.resetRefreshCounter()
  }
  if(V.Distance(eye,local)>6){
   local.copyFrom(eye);near.m.setVector3('center',local)
   for(const m of mats)m.setVector3('nearCenter',local)
   near.rt.resetRefreshCounter()
  }
  for(const m of mats)m.setVector3('eye',eye).setFloat('time',time).setFloat('storm',storm).setFloat('exposure',1.18-.11*storm)
 }
 return {mats,update,setup,sun}
}
