// Expedition mesh in bind coordinates. Bone palettes use independent absolute
// transforms because both feet and both hands have world-space IK targets.
const B=BABYLON,V=B.Vector3,Q=B.Quaternion
const vertexSource=`
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
uniform mat4 world;
uniform mat4 viewProjection;
#include<bonesDeclaration>
varying vec3 P;
varying vec3 N;
varying vec3 rest;
varying vec2 tex;
void main(){
 mat4 finalWorld=world;
 #include<bonesVertex>
 P=(finalWorld*vec4(position,1.)).xyz;
 N=normalize(mat3(finalWorld)*normal);
 tex=uv;rest=position;
 gl_Position=viewProjection*vec4(P,1.);
}`
const fragmentSource=`
precision highp float;
varying vec3 P;
varying vec3 N;
varying vec3 rest;
varying vec2 tex;
uniform sampler2D fabric;
uniform sampler2D relief;
uniform sampler2D finish;
uniform sampler2D weave;
uniform vec3 eye;
uniform vec3 sun;
uniform float daylight;
uniform float frost;
uniform float tension;
uniform float storm;
void main(){
 vec3 n=normalize(N),v=normalize(eye-P);
 vec3 dx=dFdx(P),dy=dFdy(P);
 vec2 a=dFdx(tex),b=dFdy(tex);
 vec3 u=cross(dy,n),w=cross(n,dx);
 vec3 t=u*a.x+w*b.x,h=u*a.y+w*b.y;
 vec3 d=texture2D(relief,tex).xyz*2.-1.;
 vec3 dye=texture2D(fabric,tex).rgb;
 float cloth=smoothstep(.08,.36,dye.r-dye.b);
 // Match the orange down suit worn in first person. Keep the scan's shading.
 dye=mix(dye,vec3(1.32,.60,.16)*dye.r,cloth);
 vec2 threads=texture2D(weave,tex*2.).xy*2.-1.;
 d.xy+=.41*threads*cloth;
 float fold=rest.y*86.+.57*sin(23.*rest.x+7.*rest.z)+.26*sin(rest.y*37.+14.*rest.z);
 float crease=abs(rest.x)>.235?rest.y-.26:rest.y+.44;
 float joint=exp(-132.*crease*crease);
 fold+=joint*(.83+.52*tension)*sin(116.*crease+28.*rest.z+22.*rest.x);
 float ridge=pow(.5+.5*cos(fold),9.)*cloth;
 n=normalize(n+vec3(0.,.24*sin(fold)*cloth-.67*ridge,0.));
 n=normalize(n+(t*d.x+h*d.y)*inversesqrt(max(1.e-17,max(dot(t,t),dot(h,h)))));
 vec3 c=dye,m=texture2D(finish,tex).rgb;
 float seam=1.-smoothstep(.001,.006,abs(abs(rest.x)-.185+.018*sin(rest.y*18.)));
 c*=1.-.21*ridge-.16*cloth*seam;
 c+=cloth*vec3(.058,.028,.016)*pow(1.-abs(clamp(dot(n,v),-1.,1.)),3.);
 float grain=fract(sin(dot(floor(tex*2048.),vec2(12.99,78.23)))*43758.54);
 float powder=smoothstep(.35,.94,n.y+grain*.32)*min(1.,frost*1.8);
 c=mix(c,vec3(.78,.87,.97),powder);
 float rough=mix(clamp(m.g,.22,.96),.91,powder);
 float metal=m.b*(1.-powder);
 float nl=max(dot(n,sun),0.),nv=max(dot(n,v),.01);
 vec3 halfV=normalize(v+sun);
 float nh=max(0.,dot(n,halfV)),k=(rough+1.)*(rough+1.)*.125;
 float r4=pow(rough,4.);
 float D=r4/(3.14159*pow(nh*nh*(r4-1.)+1.,2.));
 vec3 F=mix(vec3(.042),c*c,metal);
 F+= (1.-F)*pow(1.-clamp(dot(halfV,v),0.,1.),5.);
 vec3 spec=D*F*.25/(mix(nv,1.,k)*mix(nl,1.,k));
 vec3 bounce=mix(vec3(.38,.46,.55),vec3(.51,.65,.88),n.y*.5+.5);
 vec3 radiance=c*c*bounce+vec3(1.,.86,.69)*(c*c*(1.-metal)+spec)*nl*1.42*(1.-.84*storm);
 radiance+=bounce*(F*(1.-rough)*.52+.072*pow(1.-nv,3.));
 radiance*=mix(.085,1.,daylight);
 gl_FragColor=vec4(sqrt(max(vec3(0.),radiance/(.78+.48*radiance))),1.);
}`
export async function alpine(scene,waist){
 const res=await fetch(new URL('./expedition.bin',import.meta.url))
 if(!res.ok)throw Error('Mountaineer mesh '+res.status)
 const data=await res.arrayBuffer()
 if(scene.isDisposed)return
 const [n,count]=new Uint32Array(data,0,2)
 if(data.byteLength!==8+22*n+2*count)throw Error('Invalid climber buffer')
 const mesh=new B.Mesh('alpine climber',scene)
 mesh.parent=waist;mesh.setEnabled(false);mesh.alwaysSelectAsActiveMesh=true
 const floats=(Type,offset,size,scale)=>Float32Array.from(new Type(data,8+n*offset,n*size),v=>v/scale)
 Object.assign(new B.VertexData(),{
  positions:floats(Int16Array,0,3,24000),normals:floats(Int8Array,6,3,127),
  matricesIndices:floats(Uint8Array,9,4,1),matricesWeights:floats(Uint8Array,13,4,255),
  uvs:floats(Uint16Array,18,2,65535),indices:new Uint16Array(data,8+n*22,count)
 }).applyToMesh(mesh)
 const skeleton=mesh.skeleton=new B.Skeleton('expedition','expedition',scene)
 // Avoid untyped mat4x4 arrays in the WebGPU shader translation.
 skeleton.useTextureToStoreBoneMatrices=scene.getEngine().isWebGPU
 const bones=['spine','load','hood',...['left','right'].flatMap(s=>['thigh','shin','boot','arm','elbow','mitt'].map(k=>s+' '+k))]
  .map(name=>new B.Bone(name,skeleton,null,B.Matrix.Identity()))
 const mat=mesh.material=new B.ShaderMaterial('ripstop shell',scene,{vertexSource,fragmentSource},{
  attributes:['position','normal','uv'],uniforms:['world','viewProjection','eye','sun','frost','tension','daylight','storm'],
  samplers:['fabric','relief','finish','weave']})
 mat.backFaceCulling=false
 for(const [slot,file] of [['fabric','shell'],['relief','shell-n'],['finish','shell-mr']]){
  const texture=new B.Texture(file+'.webp',scene,false,true,B.Texture.TRILINEAR_SAMPLINGMODE)
  texture.anisotropicFilteringLevel=4
  mat.setTexture(slot,texture)
  if(slot==='relief')mat.setTexture('weave',texture)
 }
 // Load the 4K fabric layer only when the model first enters the view.
 let requested=false
 const inv=B.Matrix.Identity()
 function bind(id,anchor,target,q){
  const bone=bones[id]
  bone.rotationQuaternion=q
  bone.position=target.subtract(anchor.applyRotationQuaternion(q))
 }
 function link(id,a,b,p,q){
  bind(id,a,p,Q.FromUnitVectorsToRef(b.subtract(a).normalize(),q.subtract(p).normalize(),Q.Identity()))
 }
 function start(head,load,cover){
  if(!requested&&scene.getEngine().getCaps().maxTextureSize>=4096){
   requested=true
   const weave=new B.Texture('twill.webp',scene,false,true,B.Texture.TRILINEAR_SAMPLINGMODE,()=>{
    if(!scene.isDisposed)mat.setTexture('weave',weave)
   })
  }
  waist.getWorldMatrix().invertToRef(inv)
  const hood=new V(0,.54,0),pack=new V(0,.23,-.21)
  bind(1,pack,pack,Q.FromEulerVector(load.rotation))
  bind(2,hood,hood,Q.FromEulerVector(head.rotation))
  mat.setFloat('tension',Math.min(1,Math.abs(waist.rotation.x)*7))
  mat.setVector3('eye',scene.activeCamera.position).setVector3('sun',scene.getLightByName('sun').direction.scale(-1))
   .setFloat('daylight',Math.min(1,scene.getLightByName('sky light').intensity)).setFloat('frost',cover)
   .setFloat('storm',1-Math.min(1,scene.getLightByName('sun').intensity))
 }
 function side(i,hip,knee,ankle,shoulder,elbow,wrist,boot,tool){
  const s=i?1:-1,j=i?9:3
  const [a,b,c,d,e,f]=[hip,knee,ankle,shoulder,elbow,wrist].map(p=>V.TransformCoordinates(p,inv))
  const H=new V(s*.116,0,0),K=new V(s*.15,-.44,.022),A=new V(s*.169,-.82,0)
  const S=new V(s*.212,.505,0),E=new V(s*.30,.257,.064),W=new V(s*.344,.064,.146)
  link(j,H,K,a,b);link(j+1,K,A,b,c)
  const local=node=>Q.FromRotationMatrix(node.getWorldMatrix().multiply(inv).getRotationMatrix())
  bind(j+2,A,c,local(boot))
  link(j+3,S,E,d,e);link(j+4,E,W,e,f)
  bind(j+5,W,f,Q.FromEulerAngles(tool.rotation.x*.86,tool.rotation.y,tool.rotation.z*.4))
 }
 return {mesh,start,side}
}
