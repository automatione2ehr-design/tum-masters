const B=BABYLON
export function water(scene,cam){
 const vertexSource=`precision highp float;
 attribute vec3 position,normal;
 attribute vec4 color;
 uniform mat4 worldViewProjection;
 varying vec3 P,N;
 varying float kind;
 void main(){P=position;N=normal;kind=color.r;gl_Position=worldViewProjection*vec4(position,1.);}`
 const fragmentSource=`precision highp float;
 varying vec3 P,N;
 varying float kind;
 uniform vec3 eye,look;
 uniform float lamp;
 uniform sampler2D grain;
 vec3 waterColor(vec3 ray){
  return vec3(.014,.078,.125)+vec3(.055,.35,.42)*pow(max(0.,ray.y*.8+.52),1.6);
 }
 void main(){
  vec3 ray=normalize(P-eye);
  float dist=length(P-eye);
  vec3 mist=waterColor(ray);
  if(kind>6.5){gl_FragColor=vec4(mist,1.);return;}
  vec3 normal=normalize(N);
  normal*=dot(normal,ray)>0.?-1.:1.;
  vec2 uv=abs(normal.y)>.7?P.xz:vec2(abs(normal.x)>.6?P.z:P.x,P.y);
  vec3 a=texture2D(grain,uv*.12).rgb;
  vec3 b=texture2D(grain,uv*.73).rgb;
  float rust=smoothstep(.28,.69,a.g*.48+a.r*.32+b.b*.2);
  vec3 metal=mix(vec3(.13,.18,.18),vec3(.62,.31,.135),rust);
  if(kind<.5)metal=vec3(.009);
  else if(kind<1.5){
   vec2 plate=vec2(uv.x+mod(floor(uv.y/1.6),2.)*2.8,uv.y)/vec2(5.6,1.6);
   vec2 edge=abs(fract(plate+.5)-.5)*vec2(5.6,1.6);
   float seam=min(edge.x,edge.y);
   float rivet=length(vec2(seam-.055,mod(edge.x<edge.y?uv.y:uv.x,.165)-.082));
   metal*=.63+.37*smoothstep(.005,.028,seam)+.35*(1.-smoothstep(.012,.029,rivet));
  }
  else if(kind<2.5)metal*=.69;
  else if(kind<3.5)metal*=vec3(1.3,1.04,.78);
  else if(kind<4.5)metal=mix(vec3(.21,.12,.065),vec3(.4,.29,.16),a.g)*(.6+.4*smoothstep(.0,.015,mod(uv.x,.21)));
  else if(kind<5.5)metal=mix(vec3(.68,.68,.55),metal,smoothstep(.26,.57,a.g));
  else metal=vec3(.33,.34,.29)*(.76+.28*sin(P.x*5.+a.b*4.));
  metal*=.23+.87*a.b+.73*b.r;
  vec3 bump=normalize(normal+(b-.5)*.72+(a-.5)*.38);
  float facing=max(.0,dot(-ray,bump));
  float cone=smoothstep(.68,.99,dot(ray,look));
  float beam=lamp*(.21+cone*cone*2.8)/(1.+.024*dist*dist);
  float interior=step(0.,P.z)*step(abs(P.x),-.12+14.*sin(min(56.,P.z)*.02805))*step(P.y,P.z<38.?17.9:P.z<50.?14.9:26.9);
  float ambient=(.15+.85*smoothstep(-.75,1.,dot(bump,normalize(vec3(.64,.68,-.36)))))*mix(1.,.085,interior);
  float flood=exp(-.012*dot(P-vec3(2.,15.,4.),P-vec3(2.,15.,4.)));
  beam*=1.+.45*interior;
  ambient*=.32+.94*smoothstep(2.,20.,P.y);
  ambient+=flood*max(.0,dot(bump,normalize(vec3(1.,.06,-.9))))*1.85;
  if(kind>2.5&&kind<3.5)ambient*=.53;
  vec3 lit=metal*(ambient*vec3(.51,.77,.86)+beam*(.24+.76*facing)*vec3(1.,1.04,.96));
  lit+=beam*.09*pow(facing,22.);
  vec3 trans=exp(-dist*vec3(.062,.03,.026));
  vec3 color=lit*trans+mist*(1.-exp(-dist*.015))*mix(1.,.24,interior);
  color+=vec3(.022,.07,.08)*lamp*cone*(1.-exp(-dist*.08));
  gl_FragColor=vec4(color/(1.+color*.34),1.);
 }`
 const mat=new B.ShaderMaterial('pressure',scene,{vertexSource,fragmentSource},{
  attributes:['position','normal','color'],uniforms:['worldViewProjection','eye','look','lamp'],samplers:['grain']})
 mat.backFaceCulling=false
 mat.setTexture('grain',new B.Texture('./oxide.webp',scene))
 const sky=B.MeshBuilder.CreateSphere('abyss',{diameter:480,segments:16},scene)
 sky.setVerticesData('color',Array(sky.getTotalVertices()).fill([7,0,0,1]).flat())
 sky.material=mat
 const flakes=new B.ParticleSystem('marine snow',5000,scene)
 const tex=new B.DynamicTexture('silt',32,scene),ctx=tex.getContext(),grad=ctx.createRadialGradient(16,16,0,16,16,16)
 grad.addColorStop(0,'white');grad.addColorStop(1,'transparent');ctx.fillStyle=grad;ctx.fillRect(0,0,32,32);tex.update()
 flakes.particleTexture=tex;flakes.emitter=cam.position
 flakes.minEmitBox=new B.Vector3(-13,-9,-13);flakes.maxEmitBox=new B.Vector3(13,10,13)
 flakes.direction1=new B.Vector3(.03,-.05,0);flakes.direction2=new B.Vector3(.16,-.13,.09)
 flakes.minLifeTime=3;flakes.maxLifeTime=6;flakes.emitRate=1050;flakes.minSize=.009;flakes.maxSize=.048
 flakes.color1=new B.Color4(.58,.84,.95,.48);flakes.color2=new B.Color4(.38,.55,.62,.22)
 flakes.colorDead=new B.Color4(.2,.4,.52,0);flakes.preWarmCycles=110;flakes.preWarmStepOffset=5;flakes.start()
 return mat
}
