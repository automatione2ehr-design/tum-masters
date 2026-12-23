// The third-person climber: one skinned mesh for the body, clothing, pack and
// tools. body.js poses it. Vertices carry colour, a material code and baked
// ambient occlusion, so the whole figure is one draw call.
const B=BABYLON,Q=B.Quaternion
const vertexSource=`
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
attribute vec4 color;
uniform mat4 world;
uniform mat4 viewProjection;
#include<bonesDeclaration>
varying vec3 P;
varying vec3 N;
varying vec3 rest;
varying vec3 restN;
varying vec4 dye;
varying vec3 tailor;
void main(){
 mat4 finalWorld=world;
 #include<bonesVertex>
 P=(finalWorld*vec4(position,1.)).xyz;
 N=normalize(mat3(finalWorld)*normal);
 float code=floor(color.a);
 tailor=vec3(uv,color.a-code);
 rest=position;restN=normal;dye=vec4(color.rgb,code);
 gl_Position=viewProjection*vec4(P,1.);
}`
const fragmentSource=`
precision highp float;
varying vec3 P;
varying vec3 N;
varying vec3 rest;
varying vec3 restN;
varying vec4 dye;
varying vec3 tailor;
uniform sampler2D weave;
uniform vec3 eye;
uniform vec3 sun;
uniform float daylight;
uniform float frost;
uniform float storm;
uniform sampler2D localDepth;
uniform vec3 axisX;
uniform vec3 axisY;
uniform vec3 nearCenter;
uniform float shaded;
uniform vec4 wall;
uniform vec3 bounce;
uniform vec3 sunlight;
// The terrain's own shadow map, read the way light.js reads it. The climber
// is not drawn into that map, so nothing here can shade itself.
float shadeTap(vec2 at,float z){
 vec2 depth=textureLod(localDepth,at,0.).rg;
 return smoothstep(.0,.004,z-dot(depth,vec2(1.,.00392157))-.0022);
}
float mountainShade(vec3 n){
 vec3 d=P+n*.05-nearCenter;
 vec3 s=.5+vec3(dot(d,axisX),dot(d,axisY),-dot(d,sun)*.33)/48.;
 float edge=1.-smoothstep(.44,.49,max(abs(s.x-.5),abs(s.y-.5)));
 vec2 o=vec2(1.3)/vec2(textureSize(localDepth,0));
 float t=.25*(shadeTap(s.xy+o*vec2(1.,.4),s.z)+shadeTap(s.xy+o*vec2(-1.,-.4),s.z)+shadeTap(s.xy+o*vec2(-.4,1.),s.z)+shadeTap(s.xy+o*vec2(.4,-1.),s.z));
 return t*edge*shaded;
}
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
 float m=floor(dye.a+.5),ao=clamp(tailor.z*1.04,0.,1.);
 float nearby=clamp(1.6-length(eye-P)*.16,0.,1.);
 vec3 c=pow(dye.rgb,vec3(2.2));
 float rough=.7,metal=0.,sheen=0.,skin=0.,h=0.;
 vec3 q=abs(restN);
 vec2 st=q.z>q.x&&q.z>q.y?rest.xy:q.x>q.y?rest.zy:rest.xz;
 // Take every derivative outside the branches. WebGPU rejects them inside.
 vec3 shell=panel(c,vec3(.0137,.0194,.0273),vec3(.6867,.0648,.0103));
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
 float hidden=mountainShade(n);
 vec3 light=sunlight*2.35*(1.-.86*storm)*(1.-.94*hidden);
 vec3 diffuse=mix(vec3(nl),clamp((raw+vec3(.42,.17,.09))/vec3(1.42,1.17,1.09),0.,1.),skin);
 vec3 hv=normalize(v+sun);
 float nh=max(0.,dot(n,hv)),a2=pow(rough,4.),k=(rough+1.)*(rough+1.)*.125;
 float D=a2/(3.14159*pow(nh*nh*(a2-1.)+1.,2.));
 vec3 F0=mix(vec3(.04),c,metal),F=F0+(1.-F0)*pow(1.-max(dot(hv,v),0.),5.);
 vec3 spec=D*F*.25/(mix(nv,1.,k)*mix(max(nl,.02),1.,k))*nl;
 // Snow below throws back almost as much light as the sky.
 vec3 sky=mix(bounce*(1.-.34*hidden),vec3(.36,.52,.80),n.y*.5+.5)*(1.-.25*storm);
 // Ice beside the climber hides part of the sky and glows blue instead.
 float facing=wall.w*smoothstep(-.25,.9,dot(n,wall.xyz));
 sky=mix(sky,vec3(.15,.40,.56)*(1.-.35*hidden)*(1.-.4*storm),facing*.72);
 vec3 mirror=reflect(-v,n);
 vec3 horizon=mix(vec3(.62,.70,.80),vec3(.10,.24,.52),smoothstep(-.05,.6,mirror.y));
 horizon=mix(vec3(.72,.78,.86)*(1.-.4*hidden),horizon,smoothstep(-.12,.05,mirror.y));
 horizon=mix(horizon,vec3(.20,.48,.64),wall.w*.7*smoothstep(.1,.8,dot(mirror,wall.xyz)));
 vec3 Fr=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.);
 vec3 radiance=c*(1.-metal)*(sky*ao+light*diffuse*mix(.55,1.,ao)/3.14159*1.35);
 radiance+=spec*light*ao+horizon*Fr*(1.-rough*rough*.75)*ao;
 radiance+=sheen*c*pow(1.-nv,3.)*(sky*.8+light*.12*nl)*ao;
 radiance*=mix(.05,1.,daylight);
 if(m>8.5&&m<9.5)radiance+=vec3(1.,.93,.78)*(1.-daylight)*2.;
 radiance=radiance*(2.51*radiance+.03)/(radiance*(2.43*radiance+.59)+.14);
 gl_FragColor=vec4(pow(clamp(radiance,0.,1.),vec3(1./2.2)),1.);
}`
export async function alpine(scene){
 const res=await fetch(new URL('./climber.bin?v=26',import.meta.url))
 if(!res.ok)throw Error('Climber mesh '+res.status)
 const data=await res.arrayBuffer()
 if(scene.isDisposed)return
 const [n,count,size]=new Uint32Array(data,0,3)
 if(data.byteLength!==12+size+26*n+2*count)throw Error('Invalid climber buffer')
 const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(data,12,size)))
 const mesh=new B.Mesh('alpine climber',scene)
 mesh.setEnabled(false);mesh.alwaysSelectAsActiveMesh=true;mesh.isPickable=false
 let at=12+size
 const read=(Type,width,scale)=>{
  const list=new Type(data,at,n*width);at+=list.byteLength
  return Float32Array.from(list,v=>v/scale)
 }
 const positions=read(Int16Array,3,15000),uvs=read(Int16Array,2,1200),normals=read(Int8Array,3,127)
 const shade=read(Uint8Array,1,255),dye=read(Uint8Array,4,1)
 const matricesIndices=read(Uint8Array,4,1),matricesWeights=read(Uint8Array,4,255)
 // The alpha channel holds the material code plus occlusion.
 for(let i=0;i<n;i++){
  for(let k=0;k<3;k++)dye[4*i+k]/=255
  dye[4*i+3]+=shade[i]*.99
 }
 Object.assign(new B.VertexData(),{positions,normals,uvs,colors:dye,matricesIndices,matricesWeights,
  indices:new Uint16Array(data.slice(at))}).applyToMesh(mesh)
 mesh.hasVertexAlpha=false
 const skeleton=mesh.skeleton=new B.Skeleton('expedition','expedition',scene)
 // Avoid untyped mat4x4 arrays in the WebGPU shader translation.
 skeleton.useTextureToStoreBoneMatrices=scene.getEngine().isWebGPU
 const bones=meta.bones.map(name=>new B.Bone(name,skeleton,null,B.Matrix.Identity()))
 const mat=mesh.material=new B.ShaderMaterial('climber',scene,{vertexSource,fragmentSource},{
  attributes:['position','normal','uv','color'],uniforms:['world','viewProjection','eye','sun','frost','daylight','storm','axisX','axisY','nearCenter','shaded','wall','bounce','sunlight'],
  samplers:['weave','localDepth']})
 mat.backFaceCulling=false
 const texture=new B.Texture('twill.webp',scene,false,true,B.Texture.TRILINEAR_SAMPLINGMODE)
 texture.anisotropicFilteringLevel=4;mat.setTexture('weave',texture)
 // Turn bone i by q about its rest anchor and carry the anchor to a target.
 function bind(i,anchor,target,q){
  const bone=bones[i]
  bone.rotationQuaternion=q
  bone.position=target.subtract(anchor.applyRotationQuaternion(q))
 }
 const blank=B.RawTexture.CreateRGBATexture(new Uint8Array([255,255,0,255]),1,1,scene,false,false,B.Texture.NEAREST_SAMPLINGMODE)
 function light(cover,around){
  const by=name=>scene.getLightByName(name)
  mat.setVector3('eye',scene.activeCamera.globalPosition).setVector3('sun',by('sun').direction.scale(-1))
   .setFloat('daylight',Math.min(1,by('sky light').intensity)).setFloat('frost',cover)
   .setFloat('storm',1-Math.min(1,by('sun').intensity))
  const shade=around&&scene.metadata?.shade
  mat.setTexture('localDepth',shade?shade.map:blank).setFloat('shaded',shade?1:0)
   .setVector3('axisX',shade?shade.axisX:B.Vector3.Right()).setVector3('axisY',shade?shade.axisY:B.Vector3.Up()).setVector3('nearCenter',shade?shade.center:B.Vector3.Zero())
   .setVector4('wall',new B.Vector4(...(around?.wall||[0,0,0,0])))
   .setVector3('bounce',B.Vector3.FromArray(around?.bounce||[.50,.56,.64])).setVector3('sunlight',B.Vector3.FromArray(around?.light||[1,.90,.77]))
 }
 return {mesh,meta,bind,light}
}
