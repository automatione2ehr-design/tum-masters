// Everything the mountain is drawn with: shared light, terrain strips that
// recycle as the skier descends, scanned rock and ice, props and the skyline.
import {clamp,smooth,mix,noise,random} from './course.js'
const B=BABYLON,V=B.Vector3,{sin,cos,abs,min,max,floor,PI,hypot}=Math
const EV='../everestclimb/'
// Linear HDR light for each zone. sun is azimuth (0 is straight downhill) and elevation.
export const moods={
 morning:{sun:[-.62,.34],sunCol:[2.75,2.2,1.62],amb:[.27,.40,.66],zenith:[.035,.15,.50],horizon:[.62,.74,.92],fog:.00035,exposure:1,stars:0,aurora:0,snow:.25,deck:[1.0,.96,.95]},
 day:{sun:[.7,.62],sunCol:[2.6,2.35,1.98],amb:[.28,.42,.68],zenith:[.025,.13,.48],horizon:[.50,.70,.98],fog:.0004,exposure:.95,stars:0,aurora:0,snow:.2,deck:[1.0,1.0,1.02]},
 blue:{sun:[-.5,.5],sunCol:[2.1,2.2,2.2],amb:[.25,.46,.72],zenith:[.02,.16,.46],horizon:[.42,.70,.95],fog:.0011,exposure:1,stars:0,aurora:0,snow:.35,deck:[.82,.93,1.05]},
 golden:{sun:[-.34,.17],sunCol:[4.1,2.05,.82],amb:[.30,.33,.56],zenith:[.07,.15,.42],horizon:[1.15,.62,.36],fog:.0007,exposure:1,stars:0,aurora:0,snow:.3,deck:[1.15,.66,.46]},
 storm:{sun:[.4,.5],sunCol:[.62,.66,.72],amb:[.42,.50,.60],zenith:[.34,.42,.52],horizon:[.60,.68,.76],fog:.0062,exposure:1,stars:0,aurora:0,snow:1,deck:[.58,.65,.73]},
 night:{sun:[.45,.55],sunCol:[.52,.72,1.12],amb:[.055,.11,.21],zenith:[.004,.010,.035],horizon:[.025,.075,.14],fog:.0005,exposure:1.25,stars:1,aurora:1,snow:.25,deck:[.09,.15,.26]},
 dawn:{sun:[-.55,.24],sunCol:[3.1,1.62,1.25],amb:[.30,.33,.60],zenith:[.10,.16,.45],horizon:[.95,.60,.68],fog:.0012,exposure:1,stars:.15,aurora:0,snow:.4,deck:[1.0,.68,.74]}
}
export const G={uniforms:['eye','sun','sunCol','amb','zenith','horizon','deckCol','haze','misc','cave','lightX','lightY','lightC'],samplers:['shadowMap','cloudNoise']}
export const LIB=`
uniform vec3 eye;uniform vec3 sun;uniform vec3 sunCol;uniform vec3 amb;uniform vec3 zenith;uniform vec3 horizon;uniform vec3 deckCol;
uniform vec4 haze;   // density, storm, time, exposure
uniform vec4 misc;   // stars, aurora, night, lightning
uniform vec4 cave;   // tunnel z range, light at the end
uniform vec3 lightX;uniform vec3 lightY;uniform vec3 lightC;
uniform sampler2D shadowMap;uniform sampler2D cloudNoise;
float n2(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return textureLod(cloudNoise,(i+f+.5)/256.,0.).r;}
float fbm(vec2 q){return .55*n2(q)+.28*n2(q*2.+17.)+.17*n2(q*4.+5.);}
vec3 skyColor(vec3 v){
 float up=max(v.y,0.),f=max(dot(v,sun),0.);
 vec3 c=mix(horizon,zenith,pow(smoothstep(0.,.62,up),.62));
 c+=sunCol*(.075*pow(f,5.)+.16*pow(f,42.))*(1.-.75*haze.y);
 return c;
}
// Sea of clouds below the horizon. Lit from the side that faces the sun.
vec3 deck(vec3 v){
 float t=420./max(.004,-v.y);
 vec2 q=(eye.xz+v.xz*min(t,26000.))*.0009765625+vec2(haze.z*.012,0.);
 float far=smoothstep(900.,9500.,t);
 float a=fbm(q)*.75+.25*n2(q*9.)*(1.-smoothstep(600.,3000.,t))+.125*smoothstep(600.,3000.,t),b=fbm(q+sun.xz*.3);
 float lit=clamp(.55+(a-b)*4.2,.05,1.5);
 vec3 c=deckCol*(amb*1.05+sunCol*.30*lit)*(.52+.85*a);
 return mix(c,skyColor(vec3(v.x,.015,v.z)),far);
}
vec3 beyond(vec3 v){return v.y<-.006?mix(skyColor(vec3(v.x,0.,v.z)),deck(v),smoothstep(-.006,-.03,v.y)):skyColor(v);}
vec3 air(vec3 c,vec3 v,float dist){
 float f=1.-exp(-dist*haze.x);
 vec3 h=skyColor(normalize(vec3(v.x,max(v.y,.02),v.z)));
 return mix(c,h,f);
}
float shadow(vec3 p,float slope){
 vec3 d=p-lightC;vec3 s=vec3(dot(d,lightX),dot(d,lightY),dot(d,sun))/vec3(96.,96.,260.)+.5;
 vec2 e=abs(s.xy-.5);float fade=smoothstep(.42,.495,max(e.x,e.y));if(fade>=1.)return 1.;
 vec2 size=vec2(textureSize(shadowMap,0)),u=s.xy*size-.5,i=floor(u),w=u-i;
 float bias=.0009+.0022*slope,sum=0.;
 for(int y=0;y<3;y++)for(int x=0;x<3;x++){
  vec3 t=texelFetch(shadowMap,ivec2(i)+ivec2(x,y)-ivec2(0),0).rgb;
  float lit=step(dot(t,vec3(1.,1./255.,1./65025.)),s.z+bias);
  float a=(x==0?1.-w.x:x==1?1.:w.x)*(y==0?1.-w.y:y==1?1.:w.y);
  sum+=lit*a;
 }
 return mix(sum*.25,1.,fade);
}
`
const terrainVS=`precision highp float;
attribute vec3 position;attribute vec3 normal;
#ifndef PLAIN
attribute vec4 aux;
#endif
#include<instancesDeclaration>
uniform mat4 viewProjection;
varying vec3 P;varying vec3 N;varying vec4 A;
void main(){
 #include<instancesVertex>
 vec4 w=finalWorld*vec4(position,1.);P=w.xyz;
 mat3 m=mat3(finalWorld);
 #ifdef PLAIN
 vec3 l=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));N=normalize(m*(normal/l));A=vec4(0.,0.,0.,.5);
 #else
 N=m*normal;A=aux;
 #endif
 gl_Position=viewProjection*w;
}`
const terrainFS=`precision highp float;
varying vec3 P;varying vec3 N;varying vec4 A;
uniform sampler2D snow;uniform sampler2D rock;uniform sampler2D glacier;uniform sampler2D rockHR;
uniform float ice;
${LIB}
void main(){
 vec3 d=P-eye;float dist=length(d);vec3 v=d/dist,g=normalize(N+vec3(0.,1.e-5,0.));
 #ifdef PLAIN
 if(dot(g,v)>0.)g=-g;
 #endif
 vec3 w=g*g;w*=w;w/=w.x+w.y+w.z;
 float near=1.-smoothstep(6.,46.,dist);
 // Texture scales are whole multiples of 1/1024 so the floating origin is seamless.
 vec2 q=P.xz;
 vec3 s1=texture2D(snow,q*.2109375).rgb,s2=texture2D(snow,vec2(q.x*.0390625+q.y*.0087890625,q.y*.029296875-q.x*.0087890625)).rgb;
 vec3 s3=texture2D(snow,q*.8203125).rgb;
 vec3 r1=texture2D(rock,P.zy*.0625).rgb*w.x+texture2D(rock,q*.0625).rgb*w.y+texture2D(rock,P.xy*.0625).rgb*w.z;
 vec3 r2=texture2D(rock,P.zy*.01171875).rgb*w.x+texture2D(rock,q*.01171875).rgb*w.y+texture2D(rock,P.xy*.01171875).rgb*w.z;
 vec3 i1=texture2D(glacier,P.zy*.0703125).rgb*w.x+texture2D(glacier,q*.0703125).rgb*w.y+texture2D(glacier,P.xy*.0703125).rgb*w.z;
 float drift=n2(q*.0625),field=n2(q*.01953125);
 float icy=clamp(ice+A.y,0.,1.);
 float cover=smoothstep(.50,.74,g.y+(r1.b-.5)*.26+(drift-.5)*.16+(r2.b-.5)*.3+.05);
 #ifdef PLAIN
 cover=smoothstep(.52,.80,g.y+(r1.b-.5)*.3);
 #endif
 float deep=A.x;
 float frost=clamp(smoothstep(.25,.85,icy+.5*(field-.5)+.35*(.75-g.y))*(1.-cover*.86)+deep*(1.-cover*.7),0.,1.);
 // Wind-carved ridges run across the fall line and catch a low sun.
 vec2 wq=vec2(q.x*.0859375+drift*1.4,q.y*.3515625+field*2.2);float r0=n2(wq),rx=n2(wq+vec2(.25,0.)),rz=n2(wq+vec2(0.,.25));
 vec2 wind=vec2(r0-rx,r0-rz)*(1.-smoothstep(30.,170.,dist));
 vec2 bs=(s1.rg-.5)*(.45+.6*near)+(s2.rg-.5)*1.1+(s3.rg-.5)*.45*near+wind*1.5;
 vec2 br=(r1.rg-.5)*1.3+(r2.rg-.5)*.9,bi=(i1.rg-.5)*.95;
 vec2 b=mix(mix(br,bs,cover),bi,frost);
 vec3 T=normalize(cross(g,abs(g.z)>.95?vec3(1.,0.,0.):vec3(0.,0.,1.))),U=cross(T,g);
 vec3 n=normalize(g+T*b.x+U*b.y);
 float nl=dot(n,sun),gl=dot(g,sun);
 float sh=shadow(P+g*.05,1.-clamp(gl,0.,1.));
 float inCave=smoothstep(cave.x-2.,cave.x+14.,P.z)*(1.-smoothstep(cave.y-16.,cave.y+2.,P.z));
 sh*=1.-inCave;
 float ao=clamp(A.w*2.,.35,1.15)*(.80+.2*s1.b)*mix(.55,1.,smoothstep(-.3,.7,g.y));
 // Snow: blue shade, warm wrapped light and a glow where the sun shines through.
 vec3 snowC=vec3(.90,.935,.98)*(.86+.24*s2.b+.10*(s1.b-.5));
 float wrap=clamp((nl+.24)/1.24,0.,1.);
 float back=pow(max(dot(v,sun),0.),4.);
 vec3 sun1=sunCol*sh;
 vec3 lightS=amb*ao*(.72+.22*g.y)+sun1*mix(max(nl,0.),wrap,.25)*.60+sun1*back*.07;
 vec3 c=snowC*lightS;
 // Crystals catch the sun one at a time.
 vec3 hv=normalize(sun-v);
 vec2 cell=floor(q*34.);float hh=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
 float twinkle=fract(hh*7.13+dot(v,vec3(9.,5.,7.))*2.2);
 float glint=step(.978,hh)*smoothstep(.72,1.,twinkle)*near*pow(max(dot(n,hv),0.),5.);
 c+=sun1*(glint*5.+.10*pow(max(dot(n,hv),0.),38.));
 vec3 rockC=(vec3(.045,.048,.058)+vec3(.185,.18,.18)*r1.b*(.55+.9*r2.b))*(.8+.5*texture2D(rockHR,P.xy*.03125).b);
 vec3 rc=rockC*(amb*ao*1.25+sun1*max(nl,0.)*.95+sunCol*.05);
 c=mix(rc,c,cover);
 // Ice: absorbs red with depth and carries light from behind.
 float th=clamp(.25+i1.b*1.1+deep*.6,0.,2.);
 vec3 trans=exp(-vec3(2.6,.72,.36)*th);
 vec3 iceC=mix(vec3(.16,.42,.60),vec3(.72,.90,.98),i1.b)*(amb*ao*1.25+sun1*max(nl,0.)*.55);
 iceC+=trans*(amb*.55+sunCol*(.10+.30*back)*(.35+.65*sh));
 float fr=pow(1.-clamp(dot(-v,n),0.,1.),4.);
 vec3 refl=skyColor(reflect(v,n));
 iceC+=refl*fr*.55*(1.-inCave*.6)+sun1*pow(max(dot(n,hv),0.),160.)*3.;
 vec3 glow=vec3(.05,.36,.62)*(.35+1.2*i1.b)*(.30+.9*pow(clamp((P.z-cave.x)/max(1.,cave.y-cave.x),0.,1.),2.))+vec3(.35,.75,1.)*pow(max(.0,1.-abs(fract(P.z*.03125+n2(q*.125)*.4)-.5)*3.2),3.)*.35;
 float dayl=clamp(dot(sunCol,vec3(.33))*.6,.25,1.1);
 iceC=mix(iceC,glow*dayl+refl*fr*.15,inCave*.85);
 iceC*=mix(1.,.16+.84*smoothstep(1.,.25,deep),step(.001,deep));
 c=mix(c,iceC,frost);
 c=mix(c,c*vec3(.42,.62,.85)+glow*.18*dayl,inCave*(1.-frost));
 // Dyed line on the lip, as park crews spray it.
 float dye=A.z*smoothstep(.2,.55,s3.b+.25);
 c=mix(c,vec3(.02,.16,.75)*(amb+sun1*max(nl,0.)*.7),dye*.8);
 // Headlamp for the night runs.
 c+=misc.z*vec3(1.,.9,.72)*snowC*.75*smoothstep(.72,.98,dot(v,normalize(vec3(0.,-.42,1.))))*exp(-dist*.028)*max(.25,dot(n,-v));
 c+=misc.y*vec3(.02,.13,.08)*cover*(.5+.5*n2(vec2(P.x*.01+haze.z*.2,P.z*.004)));
 c=air(c,v,dist);
 c=mix(c,beyond(v),smoothstep(430.,670.,dist));
 if(!(c.x+c.y+c.z<400.))c=amb;
 gl_FragColor=vec4(max(c,0.),1.);
}`
const propFS=`precision highp float;
varying vec3 P;varying vec3 N;varying vec4 C;varying float tone;
${LIB}
void main(){
 vec3 d=P-eye;float dist=length(d);vec3 v=d/dist,n=normalize(N+vec3(0.,1.e-5,0.));if(dot(n,v)>0.)n=-n;
 vec3 c=C.rgb;float code=floor(C.a*8.+.5);
 #ifdef TENT
 if(code<.5)c=tone<.4?vec3(.85,.30,.02):tone<.7?vec3(.78,.55,.02):vec3(.03,.22,.62);
 #endif
 float gl=dot(n,sun),sh=shadow(P+n*.06,1.-clamp(gl,0.,1.));
 // Fresh snow on whatever faces the sky.
 float cap=code>1.5&&code<2.5?smoothstep(.12,.55,n.y+(n2(P.xz*3.)-.5)*.7):code<.5?smoothstep(.72,.95,n.y)*.5:0.;
 c=mix(c,vec3(.88,.92,.98),cap);
 float thin=code>2.5&&code<3.5?.75:0.;
 vec3 l=amb*(.75+.35*n.y)+sunCol*sh*(max(gl,0.)*.8+thin*max(-gl,0.)*.7+.04);
 c*=l;
 if(code>3.5)c+=sunCol*sh*pow(max(dot(n,normalize(sun-v)),0.),60.)*1.6+skyColor(reflect(v,n))*.35*C.rgb;
 if(code<.5)c+=C.rgb*misc.z*.9;
 c+=misc.z*C.rgb*vec3(1.,.9,.72)*.6*exp(-dist*.03);
 c=air(c,v,dist);
 gl_FragColor=vec4(mix(c,beyond(v),smoothstep(430.,670.,dist)),1.);
}`
const propVS=`precision highp float;
attribute vec3 position;attribute vec3 normal;attribute vec4 color;
#include<instancesDeclaration>
uniform mat4 viewProjection;uniform vec4 haze;
varying vec3 P;varying vec3 N;varying vec4 C;varying float tone;
void main(){
 #include<instancesVertex>
 vec4 w=finalWorld*vec4(position,1.);
 #ifdef FLUTTER
 float k=floor(color.a*8.+.5)==3.?1.:0.;
 w.xyz+=k*vec3(.05,.03,.16)*sin(haze.z*9.+position.x*3.+position.y*4.+w.z)*min(1.,length(position.xz));
 #endif
 P=w.xyz;N=mat3(finalWorld)*normal;C=color;tone=fract(finalWorld[3].x*7.31);
 gl_Position=viewProjection*w;
}`
const skyVS=`precision highp float;attribute vec3 position;uniform mat4 viewProjection;uniform vec3 eye;varying vec3 D;
void main(){D=position;gl_Position=viewProjection*vec4(eye+position*400.,1.);gl_Position.z=gl_Position.w*.99999;}`
const skyFS=`precision highp float;varying vec3 D;
${LIB}
void main(){
 vec3 v=normalize(D),c=beyond(v);
 float f=max(dot(v,sun),0.);
 c+=sunCol*(misc.z>.5?4.*smoothstep(.99965,.9998,f)+.12*pow(f,300.):(9.*smoothstep(.99955,.9999,f)+.6*pow(f,900.)))*(1.-haze.y);
 if(v.y>.01){
  vec2 q=v.xz/(v.y+.16);
  float ci=smoothstep(.50,.86,fbm(vec2(q.x*2.2+haze.z*.02,q.y*7.)))*smoothstep(.01,.2,v.y);
  c=mix(c,mix(horizon*1.15,sunCol*.42+horizon*.4,.3+.7*f),ci*.42*(1.-misc.x));
  if(misc.x>.01){
   vec3 s=v*170.,k=floor(s);float h=fract(sin(dot(k,vec3(12.99,78.23,37.72)))*43758.54);
   c+=misc.x*vec3(.8,.9,1.)*step(.982,h)*(1.-smoothstep(.08,.45,length(fract(s)-.5)))*(.6+5.*fract(h*91.7)*fract(h*37.1))*smoothstep(0.,.2,v.y);
  }
  if(misc.y>.01){
   // Curtains: rays rise from a wandering lower edge.
   for(int i=0;i<2;i++){
    float o=float(i),x=atan(v.x,v.z)*(2.2+o);
    float e=.17+.10*o+.11*(n2(vec2(x*1.6+haze.z*.10,o*7.))-.5)*2.;
    float ray=.35+.65*n2(vec2(x*19.+haze.z*(.5-o*.3),o*3.+2.)),up=v.y-e;
    float a=smoothstep(-.02,.03,up)*exp(-max(up,0.)*(5.-o))*ray*smoothstep(.25,.6,n2(vec2(x*.9-haze.z*.05,9.+o))+.12);
    c+=misc.y*a*mix(vec3(.05,1.05,.45),vec3(.42,.16,.95),smoothstep(.04,.34,up))*(1.15-.35*o);
   }
  }
 }
 c+=misc.w*vec3(.6,.7,.9);
 if(!(c.x+c.y+c.z<400.))c=amb;
 gl_FragColor=vec4(max(c,0.),1.);
}`
// The real range around Everest at one tenth scale, always centred on the skier.
const vistaVS=`precision highp float;attribute vec3 position;attribute vec3 normal;uniform mat4 viewProjection;uniform vec3 eye;uniform float level;
varying vec3 P;varying vec3 N;varying float H;
void main(){vec3 p=position;p.y-=level*.1;P=p;N=normal;H=position.y*10.;gl_Position=viewProjection*vec4(eye+p,1.);}`
const vistaFS=`precision highp float;varying vec3 P;varying vec3 N;varying float H;
uniform sampler2D rock;
${LIB}
void main(){
 float dist=length(P);vec3 v=P/dist,n=normalize(N);
 vec3 w=n*n;w/=w.x+w.y+w.z;
 vec3 r=texture2D(rock,P.zy*.012).rgb*w.x+texture2D(rock,P.xz*.012).rgb*w.y+texture2D(rock,P.xy*.012).rgb*w.z;
 vec3 r2=texture2D(rock,P.xy*.05+P.z*.03).rgb;
 float s=smoothstep(.40,.62,n.y+(r.b-.5)*.42+(r2.b-.5)*.22+clamp((H-6200.)/9000.,-.2,.2));
 n=normalize(n+vec3(r.r-.5,0.,r.g-.5)*.9+vec3(r2.r-.5,0.,r2.g-.5)*.5);
 float nl=max(dot(n,sun),0.);
 vec3 c=mix(vec3(.10,.10,.12)*(.5+r.b),vec3(.88,.92,.98),s)*(amb*.95+sunCol*nl*.62);
 float f=1.-exp(-dist*(.00024+haze.x*1.2));
 c=mix(c,skyColor(normalize(vec3(v.x,max(v.y,.02),v.z))),f);
 float edge=P.y+42.+26.*(fbm((eye.xz*.1+P.xz)*.03)-.5);
 c=mix(beyond(v),c,smoothstep(-6.,16.,edge));
 if(!(c.x+c.y+c.z<400.))c=amb;
 gl_FragColor=vec4(max(c,0.),1.);
}`
const trackFS=`precision highp float;varying vec3 P;varying vec3 N;varying vec4 A;
${LIB}
void main(){
 float u=A.x*2.-1.,a=A.y;vec3 v=normalize(P-eye);float dist=length(P-eye);
 float lip=smoothstep(.62,.8,abs(u))*(1.-smoothstep(.86,1.,abs(u))),bed=1.-smoothstep(.5,.75,abs(u));
 float sh=shadow(P,.4);vec3 c=amb*.62+sunCol*sh*(.12+.10*u*sign(sun.x))*.8;
 c=mix(c,amb+sunCol*sh*.7,lip);
 c=air(c,v,dist);
 gl_FragColor=vec4(c,max(bed*.62,lip*.8)*a);
}`
const depthVS=`precision highp float;attribute vec3 position;
#include<instancesDeclaration>
#include<bonesDeclaration>
uniform vec3 sun;uniform vec3 lightX;uniform vec3 lightY;uniform vec3 lightC;varying float D;
void main(){
 mat4 fw;
 #include<instancesVertex>
 fw=finalWorld;
 #if NUM_BONE_INFLUENCERS>0
 {mat4 finalWorld=fw;
 #include<bonesVertex>
 fw=finalWorld;}
 #endif
 vec3 d=(fw*vec4(position,1.)).xyz-lightC;vec3 s=vec3(dot(d,lightX),dot(d,lightY),dot(d,sun))/vec3(48.,48.,130.);
 D=.5+.5*s.z;gl_Position=vec4(s.xy,-s.z,1.);
}`
const depthFS=`precision highp float;varying float D;
void main(){float d=clamp(D,0.,.99999);vec3 e=fract(d*vec3(1.,255.,65025.));e-=e.yzz*vec3(1./255.,1./255.,0.);gl_FragColor=vec4(e,1.);}`

export async function load(url,type='arrayBuffer'){const r=await fetch(url);if(!r.ok)throw Error(url+' '+r.status);return r[type]()}
export async function world(scene,track,{low=false}={}){
 const mats=[],origin={y:0,z:0}
 const tex=(url,o={})=>{const t=new B.Texture(url,scene,false,true,B.Texture.TRILINEAR_SAMPLINGMODE);t.anisotropicFilteringLevel=low?2:8;return t}
 const rnd=random(5),bytes=new Uint8Array(65536*4);for(let i=0;i<65536;i++)bytes[i*4]=bytes[i*4+1]=rnd()*256
 const cloudNoise=B.RawTexture.CreateRGBATexture(bytes,256,256,scene,false,false,B.Texture.BILINEAR_SAMPLINGMODE)
 cloudNoise.wrapU=cloudNoise.wrapV=B.Texture.WRAP_ADDRESSMODE
 const maps={snow:tex(EV+'firn-start.webp'),rock:tex(EV+'gneiss-start.webp'),glacier:tex(EV+'glacier-start.webp'),rockHR:tex(EV+'gneiss-hr.webp')}
 const size=low?1024:2048
 const depth=new B.RenderTargetTexture('shadow',size,scene,false,true,B.Constants.TEXTURETYPE_UNSIGNED_BYTE,false,B.Texture.NEAREST_SAMPLINGMODE)
 depth.clearColor=new B.Color4(0,0,0,1);depth.renderList=[];depth.renderParticles=false
 depth.wrapU=depth.wrapV=B.Texture.CLAMP_ADDRESSMODE;scene.customRenderTargets.push(depth)
 function material(name,vertexSource,fragmentSource,{attributes=['position','normal'],uniforms=[],samplers=[],defines=[]}={}){
  const m=new B.ShaderMaterial(name,scene,{vertexSource,fragmentSource},{attributes,uniforms:['world','viewProjection',...G.uniforms,...uniforms],samplers:[...G.samplers,...samplers],defines})
  m.backFaceCulling=false;m.setTexture('shadowMap',depth).setTexture('cloudNoise',cloudNoise)
  for(const s of samplers)if(maps[s])m.setTexture(s,maps[s])
  mats.push(m);return m
 }
 const caster=mesh=>{
  const m=new B.ShaderMaterial('depth '+mesh.name,scene,{vertexSource:depthVS,fragmentSource:depthFS},{attributes:['position'],uniforms:['world','sun','lightX','lightY','lightC']})
  m.backFaceCulling=false;mats.push(m);depth.setMaterialForRendering(mesh,m);depth.renderList.push(mesh);return mesh
 }
 const surf=['snow','rock','glacier','rockHR']
 const ground=material('ground',terrainVS,terrainFS,{attributes:['position','normal','aux'],uniforms:['ice'],samplers:surf}).setFloat('ice',0)
 const stoneMat=material('stone',terrainVS,terrainFS,{uniforms:['ice'],samplers:surf,defines:['#define PLAIN']}).setFloat('ice',0)
 const iceMat=material('ice',terrainVS,terrainFS,{uniforms:['ice'],samplers:surf,defines:['#define PLAIN']}).setFloat('ice',1)
 const propMat=(name,defines=[])=>material(name,propVS,propFS,{attributes:['position','normal','color'],defines})
 const show=m=>{m.alwaysSelectAsActiveMesh=true;m.isPickable=false;m.renderingGroupId=1;return m}

 // --- Terrain ----------------------------------------------------------
 const ROWS=64,xs=[]
 for(let x=0,d=.8;x<165;x+=d){xs.push(x);if(x)xs.unshift(-x);d=x<17?.8:min(7,d*1.13)}
 const W=xs.length,AHEAD=low?8:10,chunks=[],grid=new Float32Array(W*(ROWS+3)),refs=new Float32Array(W*(ROWS+3)),rows=[]
 const index=[];for(let j=0;j<ROWS;j++)for(let i=0;i<W-1;i++){const a=j*W+i;index.push(a,a+1,a+W,a+1,a+W+1,a+W)}
 for(let i=0;i<AHEAD+3;i++){
  const m=show(new B.Mesh('strip',scene)),n=W*(ROWS+1),d={pos:new Float32Array(n*3),nor:new Float32Array(n*3),aux:new Float32Array(n*4)}
  m.setVerticesData('position',d.pos,true);m.setVerticesData('normal',d.nor,true);m.setVerticesData('aux',d.aux,true,4)
  m.setIndices(index);m.material=ground;caster(m);chunks.push({m,...d,k:null,y:0})
 }
 let job=null
 function begin(c,k){c.k=k;c.ready=false;job={c,k,j:0};c.m.setEnabled(false)}
 // Rows are spread over several frames, so a new strip never costs a hitch.
 function work(budget){
  const {c,k}=job,z0=k*ROWS
  while(job.j<ROWS+3&&budget-->0){
   const j=job.j++,r=rows[j]=track.row(z0+j-1),o=j*W
   for(let i=0;i<W;i++){grid[o+i]=track.height(r.c+xs[i],r);refs[o+i]=r.hole}
  }
  if(job.j<ROWS+3)return
  const {pos,nor,aux}=c,by=c.y=rows[1].base
  for(let j=1;j<=ROWS+1;j++){
   const r=rows[j],dz=2,skew=(rows[j+1].c-rows[j-1].c)/dz
   for(let i=0;i<W;i++){
    const o=j*W+i,n=(j-1)*W+i,h=grid[o],a=grid[i?o-1:o],b=grid[i<W-1?o+1:o],gx=(b-a)/((xs[min(W-1,i+1)]-xs[max(0,i-1)])),p=grid[o-W],q=grid[o+W]
    const gz=(q-p)/dz-gx*skew,l=1/Math.sqrt(gx*gx+gz*gz+1)
    pos[3*n]=r.c+xs[i];pos[3*n+1]=h-by;pos[3*n+2]=j-1
    nor[3*n]=-gx*l;nor[3*n+1]=l;nor[3*n+2]=-gz*l
    aux[4*n]=refs[o];aux[4*n+1]=r.ice*.62
    aux[4*n+3]=clamp(.5-.09*(a+b+p+q-4*h),.12,.62)
    let dye=0;const x=r.c+xs[i]
    for(const f of r.list)if(f.type==='lip'&&!f.cliff&&r.z>f.z-2.5&&r.z<=f.z-1&&abs(x-f.x)<f.w+.4)dye=1
    aux[4*n+2]=dye
   }
  }
  c.m.updateVerticesData('position',pos);c.m.updateVerticesData('normal',nor);c.m.updateVerticesData('aux',aux)
  c.m.setEnabled(true);c.ready=true;job=null
 }
 function strips(z,budget){
  const k0=floor(z/ROWS)-2
  if(!job){
   const have=new Set(chunks.map(c=>c.k))
   for(let k=k0;k<k0+chunks.length;k++)if(!have.has(k)){
    const c=chunks.find(c=>c.k===null||c.k<k0||c.k>=k0+chunks.length);if(c){begin(c,k);break}
   }
  }
  if(job)work(budget);return !!job
 }

 // --- Props -------------------------------------------------------------
 function build(name,mat,add,cast=true){
  const pos=[],idx=[],col=[]
  add((points,faces,c)=>{const o=pos.length/3;for(const p of points){pos.push(...p);col.push(...c)}for(const f of faces)idx.push(...f.map(i=>i+o))})
  const m=show(new B.Mesh(name,scene)),normals=[]
  B.VertexData.ComputeNormals(pos,idx,normals)
  const d=new B.VertexData();d.positions=pos;d.indices=idx;d.normals=normals;d.colors=col;d.applyToMesh(m,false)
  m.material=mat;m.hasVertexAlpha=false;if(cast)caster(m);return m
 }
 const tube=(a,b,r,n=5)=>{
  const d=new V(...b).subtract(new V(...a)).normalize(),u=V.Cross(d,abs(d.y)>.9?V.Right():V.Up()).normalize(),v=V.Cross(d,u),p=[],f=[]
  for(let i=0;i<=n;i++){const t=i/n*2*PI,o=u.scale(cos(t)*r).add(v.scale(sin(t)*r));p.push([a[0]+o.x,a[1]+o.y,a[2]+o.z],[b[0]+o.x,b[1]+o.y,b[2]+o.z]);if(i)f.push([2*i-2,2*i-1,2*i],[2*i-1,2*i+1,2*i])}
  return [p,f]
 }
 const cloth=['#1f58c8','#f2efe6','#d2281e','#1d9a55','#f2b51d'].map(h=>{const c=B.Color3.FromHexString(h).toLinearSpace();return [c.r,c.g,c.b,3/8]})
 const metal=[.62,.66,.70,4/8],pole=[.35,.03,.02,1/8]
 function garland(add,a,b,n,sag=.7){
  for(let i=0;i<n;i++){
   const P=t=>[mix(a[0],b[0],t),mix(a[1],b[1],t)-sag*4*t*(1-t),mix(a[2],b[2],t)],p=P((i+.08)/n),q=P((i+.92)/n),h=.34
   const s=[],f=[];for(let k=0;k<=3;k++){const t=k/3;s.push([mix(p[0],q[0],t),mix(p[1],q[1],t),mix(p[2],q[2],t)],[mix(p[0],q[0],t),mix(p[1],q[1],t)-h,mix(p[2],q[2],t)+.05*sin(k*2+i)]);if(k)f.push([2*k-2,2*k-1,2*k],[2*k-1,2*k+1,2*k])}
   add(s,f,cloth[i%5])
  }
 }
 const flagMat=propMat('flags',['#define FLUTTER'])
 const kinds={}
 kinds.flag=build('flag',flagMat,add=>{
  add(...tube([0,-.6,0],[0,3.3,0],.035),pole);garland(add,[0,3.25,0],[4.6,.25,-1.2],9,.35)
  const s=[],f=[];for(let k=0;k<=5;k++){const t=k/5;s.push([-t*1.2,3.25-t*.32,.12*sin(k*1.7)],[-t*1.2,2.55+t*.32,.12*sin(k*1.7+.4)]);if(k)f.push([2*k-2,2*k-1,2*k],[2*k-1,2*k+1,2*k])}
  add(s,f,[1,.09,.01,3/8])
 })
 kinds.summit=build('summit',flagMat,add=>{
  for(const a of [0,2.1,4.2])add(...tube([cos(a)*.7,-.3,sin(a)*.7],[0,2.7,0],.03),metal)
  for(let i=0;i<7;i++){const a=i*.9+.3;garland(add,[0,2.5-.12*i,0],[cos(a)*4.2,.1,sin(a)*4.2],9,.25)}
 })
 kinds.tree=build('tree',propMat('tree'),add=>{
  add(...tube([0,-1,0],[0,2.6,0],.2,6),[.09,.055,.035,1/8])
  const r=random(9)
  for(let k=0;k<8;k++){
   const y=1.1+k*.98,R=2.15*(1-k/8.6)+.12,n=10,p=[[0,y+1.5,0]],f=[],g=.045+.012*k
   for(let i=0;i<n;i++){const a=i/n*2*PI+k*.4,q=R*(i%2?.72:1.05)*(.86+r()*.3);p.push([cos(a)*q,y-.18*q-(i%2?0:.22),sin(a)*q])}
   for(let i=0;i<n;i++)f.push([0,1+i,1+(i+1)%n]);p.push([0,y+.35,0]);for(let i=0;i<n;i++)f.push([n+1,1+(i+1)%n,1+i])
   // Split vertices give each bough its own facet.
   for(const t of f)add(t.map(i=>p[i]),[[0,1,2]],[.022+g*.3,g+.02,.032,2/8])
  }
 })
 kinds.tent=build('tent',propMat('tent',['#define TENT']),add=>{
  const p=[],f=[],n=16,m=7
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){const a=i/n*2*PI,b=j/m*PI/2,k=1+.05*Math.cos(a*4);p.push([cos(a)*cos(b)*1.75*k,sin(b)**.85*1.5-.05,sin(a)*cos(b)*1.4*k]);if(i&&j){const o=j*(n+1)+i;f.push([o-n-2,o-n-1,o],[o-n-2,o,o-1])}}
  add(p,f,[.8,.3,.05,0]);for(const s of [-1,1]){const arc=[];for(let i=0;i<=10;i++){const a=i/10*PI;arc.push([cos(a)*1.8*.78,sin(a)**.85*1.56,s*cos(a)*1.4*.78])}for(let i=0;i<10;i++)add(...tube(arc[i],arc[i+1],.03,4),[.02,.02,.03,1/8])}
 })
 kinds.ladder=build('ladder',propMat('ladder'),add=>{
  for(const s of [-.3,.3])add(...tube([s,0,0],[s,0,2.02],.045,6),metal)
  for(let i=0;i<6;i++)add(...tube([-.3,0,.17+i/3],[.3,0,.17+i/3],.026,5),metal)
 })
 kinds.post=build('post',propMat('post'),add=>add(...tube([0,-2.2,0],[0,0,0],.05,5),metal))
 async function scan(file,mat){
  const b=await load(EV+file),n=new Uint16Array(b,0,1)[0],pos=Array.from(new Int16Array(b,2,n*3),x=>x/60000),idx=Array.from(new Uint16Array(b,2+n*6)),normals=[]
  B.VertexData.ComputeNormals(pos,idx,normals)
  const m=show(new B.Mesh(file,scene)),d=new B.VertexData();d.positions=pos;d.indices=idx;d.normals=normals;d.applyToMesh(m);m.material=mat;return caster(m)
 }
 ;[kinds.rock,kinds.rock2,kinds.serac,kinds.serac2]=await Promise.all([scan('stone.bin',stoneMat),scan('rock_09.bin',stoneMat),scan('cliff.bin',iceMat),scan('stone.bin',iceMat)])
 const pools={}
 const pool=(k,m,n)=>{pools[k]={m,data:new Float32Array(16*n),n,count:0};m.thinInstanceSetBuffer('matrix',pools[k].data,16,false);m.thinInstanceCount=0;m.setEnabled(false)}
 for(const [k,m] of Object.entries(kinds))pool(k,m,{tree:640,ladder:90,post:40,flag:40,summit:2,tent:60}[k]||320)
 const tmp=new B.Matrix(),q=new B.Quaternion(),S=new V(),T=new V()
 function put(k,x,y,z,sx,sy,sz,yaw,pitch=0,roll=0){
  const p=pools[k];if(!p||p.count>=p.n)return
  B.Quaternion.RotationYawPitchRollToRef(yaw,pitch,roll,q);B.Matrix.ComposeToRef(S.set(sx,sy,sz),q,T.set(x,y-origin.y,z-origin.z),tmp);tmp.copyToArray(p.data,16*p.count++)
 }
 let placed=1e9
 function props(z){
  placed=z;for(const p of Object.values(pools))p.count=0
  for(const o of track.props){
   if(o.z<z-60||o.z>z+640||o.hit&&o.kind!=='flag')continue
   const y=o.y??=track.at(o.x,o.z),s=o.s
   if(o.kind==='rock'){const k=(o.yaw*10|0)%2?'rock':'rock2';put(k,o.x,y+.32*s,o.z,2.5*s,1.9*s,2.3*s,o.yaw,.1)}
   else if(o.kind==='serac'){const k=(o.yaw*10|0)%3?'serac':'serac2',f=k==='serac'?1:.8;put(k,o.x,y+2*s,o.z,3.2*s*f,6.6*s,3*s*f,o.yaw,.07,.1*sin(o.yaw*5))}
   else if(o.kind==='tree')put('tree',o.x,y-.2,o.z,s,s,s,o.yaw,0,.03*sin(o.yaw))
   else if(o.kind==='ladder'){
    const r=o.rail,n=Math.ceil((r.z1-r.z0)/2),pitch=Math.atan2(r.y0-r.y1,r.z1-r.z0),l=hypot(r.y0-r.y1,r.z1-r.z0)/n/2
    for(let i=0;i<n;i++){const t=i/n;put('ladder',r.x,mix(r.y0,r.y1,t)-.05,mix(r.z0,r.z1,t),1,1,l,0,pitch);if(i%2===0)for(const s of [-.3,.3])put('post',r.x+s,mix(r.y0,r.y1,t)-.05,mix(r.z0,r.z1,t),1,1,1,0)}
   }else if(o.kind==='flag'){const l=track.line(o.z);put('flag',o.x,y,o.z,o.x<l?-1:1,1,1,0)}
   else put(o.kind,o.x,y-(o.kind==='tent'?.1:0),o.z,1,1,1,o.yaw)
  }
  for(const p of Object.values(pools)){p.m.setEnabled(p.count>0);p.m.thinInstanceCount=p.count;if(p.count)p.m.thinInstanceBufferUpdated('matrix')}
 }
 // Ice tunnels: a ragged tube with a wall of ice around its mouth.
 const tubes=[]
 function tunnel(f){
  const N=34,pos=[],idx=[],cz=[];for(let k=5;k>0;k--)cz.push([f.from-(k<3?0:0),1+k*k*.17]);for(let z=f.from;z<=f.to;z+=2.5)cz.push([z,1])
  const y0=track.at(track.line(f.from),f.from)
  cz.forEach(([z,s],j)=>{
   const c=track.line(z),r=track.row(z),y=r.base
   for(let i=0;i<=N;i++){
    const a=-.18+i/N*(PI+.36),g=1+.30*(noise(i*.42+3,z*.11)-.5)+.12*(noise(i*1.3,z*.35)-.5)+(s>1?.35*(noise(i*.6,j*1.7)-.5):0),R=11.2*g*s
    pos.push(c+cos(a)*R*1.05,y+sin(a)*R*.92-y0,z-f.from+(s>1?(s-1)*3.4+2*noise(i*.8,j):0))
    if(i&&j){const o=j*(N+1)+i;idx.push(o-N-2,o-N-1,o,o-N-2,o,o-1)}
   }
  })
  const normals=[];B.VertexData.ComputeNormals(pos,idx,normals)
  const m=show(new B.Mesh('tunnel',scene)),d=new B.VertexData();d.positions=pos;d.indices=idx;d.normals=normals;d.applyToMesh(m);m.material=iceMat
  tubes.push({m,f,y:y0})
 }

 // --- Sky and skyline ---------------------------------------------------
 const dome=B.MeshBuilder.CreateSphere('sky',{diameter:2,segments:12},scene);dome.material=material('sky',skyVS,skyFS,{attributes:['position']})
 dome.alwaysSelectAsActiveMesh=true;dome.isPickable=false
 const vistaMat=material('vista',vistaVS,vistaFS,{uniforms:['level'],samplers:['rock']})
 {
  const bmp=await createImageBitmap(await load(EV+'himalaya.png','blob'),{colorSpaceConversion:'none',premultiplyAlpha:'none'})
  const cv=document.createElement('canvas');cv.width=bmp.width;cv.height=bmp.height
  const cx=cv.getContext('2d',{willReadFrequently:true});cx.drawImage(bmp,0,0);const px=cx.getImageData(0,0,cv.width,cv.height).data
  const dem=(e,n)=>{const x=clamp(640+e/27.32,0,1278),y=clamp(576-n/30.78,0,1150),i=4*((y|0)*1280+(x|0)),tx=x%1,ty=y%1,h=p=>256*px[p]+px[p+1];return mix(mix(h(i),h(i+4),tx),mix(h(i+5120),h(i+5124),tx),ty)}
  const N=low?170:250,pos=[],idx=[],turn=2.45,c=cos(turn),s=sin(turn)
  const k=i=>{const u=i/N*2-1;return Math.sign(u)*(abs(u)*6200+abs(u)**2.2*10800)}
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
   const x=k(i),z=k(j),d=hypot(x,z),e=x*c+z*s,n=z*c-x*s
   let h=dem(e,n);h+=max(0,h-5600)*.45;h=mix(min(h,4700),h,smooth((d-3400)/2600));h=mix(h,4300,smooth((d-14500)/3500))
   pos.push(x*.1,h*.1,z*.1);if(i&&j){const o=j*(N+1)+i;idx.push(o-N-2,o-N-1,o,o-N-2,o,o-1)}
  }
  const normals=[];B.VertexData.ComputeNormals(pos,idx,normals);if(normals[1]<0)for(let i=0;i<normals.length;i++)normals[i]*=-1
  const m=new B.Mesh('vista',scene),d=new B.VertexData();d.positions=pos;d.indices=idx;d.normals=normals;d.applyToMesh(m);m.material=vistaMat;m.alwaysSelectAsActiveMesh=true;m.isPickable=false
 }

 // --- Ski tracks ----------------------------------------------------------
 const TN=420,tv=new Float32Array(TN*2*2*3),ta=new Float32Array(TN*2*2*4),ti=[],tw=new Float64Array(TN*2*2*3)
 for(let s=0;s<2;s++)for(let i=0;i<TN;i++){const a=(s*TN+i)*2,b=(s*TN+(i+1)%TN)*2;ti.push(a,a+1,b,a+1,b+1,b)}
 const trail=show(new B.Mesh('tracks',scene));trail.setVerticesData('position',tv,true);trail.setVerticesData('normal',tv,true);trail.setVerticesData('aux',ta,true,4);trail.setIndices(ti)
 const trailMat=trail.material=material('tracks',terrainVS,trackFS,{attributes:['position','normal','aux']});trailMat.alphaMode=B.Constants.ALPHA_COMBINE;trailMat.needAlphaBlending=()=>true;trailMat.zOffset=-3;trailMat.disableDepthWrite=true
 let head=0
 function mark(left,right,rx,rz,wide,on){
  for(const [s,p] of [[0,left],[1,right]])for(const e of [0,1]){
   const i=(s*TN+head)*2+e,x=p.x+(e?1:-1)*rx*wide,z=p.z+(e?1:-1)*rz*wide
   tw[3*i]=x;tw[3*i+1]=on?track.at(x,z)+.035:p.y;tw[3*i+2]=z;ta[4*i]=e;ta[4*i+1]=on
   const n=(s*TN+(head+1)%TN)*2+e;ta[4*n+1]=0;tw[3*n]=x;tw[3*n+1]=tw[3*i+1];tw[3*n+2]=z
  }
  head=(head+1)%TN;relay()
 }
 function relay(){for(let i=0;i<tw.length;i+=3){tv[i]=tw[i];tv[i+1]=tw[i+1]-origin.y;tv[i+2]=tw[i+2]-origin.z}trail.updateVerticesData('position',tv);trail.updateVerticesData('aux',ta)}

 // --- Per frame -----------------------------------------------------------
 const L={sun:new V(),sunCol:new V(),amb:new V(),zenith:new V(),horizon:new V(),deck:new V()},X=new V(),Y=new V(),center=new V()
 const now={fog:0,exposure:1,stars:0,aurora:0,snow:0,night:0,storm:0,level:7500,sunCol:L.sunCol,sun:L.sun}
 function light(z){
  const m=track.zoneAt(z),a=moods[m.a.mood],b=moods[m.b.mood],t=m.t
  const v=(o,k)=>o.set(mix(a[k][0],b[k][0],t),mix(a[k][1],b[k][1],t),mix(a[k][2],b[k][2],t))
  const az=mix(a.sun[0],b.sun[0],t),el=mix(a.sun[1],b.sun[1],t)
  L.sun.set(sin(az)*cos(el),sin(el),cos(az)*cos(el))
  v(L.sunCol,'sunCol');v(L.amb,'amb');v(L.zenith,'zenith');v(L.horizon,'horizon');v(L.deck,'deck')
  for(const k of ['fog','exposure','stars','aurora','snow'])now[k]=mix(a[k],b[k],t)
  const w=id=>(m.a.mood===id?1-t:0)+(m.b.mood===id?t:0)
  now.night=w('night');now.storm=w('storm');now.level=mix(m.a.level,m.b.level,t)
  return now
 }
 const shift=[]
 function update(p,cam,time,flash=0,budget=9){
  // Keep the skier near the origin. Whole kilometres keep textures in register.
  const oz=floor(p.z/1024+.25)*1024,oy=floor(p.y/1024+.5)*1024
  if(oz!==origin.z||oy!==origin.y){const d=[oy-origin.y,oz-origin.z];origin.y=oy;origin.z=oz;placed=1e9;relay();for(const f of shift)f(...d);cam.position.y-=d[0];cam.position.z-=d[1]}
  strips(p.z,budget)
  for(const c of chunks)if(c.k!==null){c.m.position.set(0,c.y-origin.y,c.k*ROWS-origin.z)}
  if(abs(p.z-placed)>24)props(p.z)
  for(const f of track.features)if(f.type==='tunnel'&&!f.built&&f.from<p.z+620){f.built=true;tunnel(f)}
  let cx=1e6,cy=1e6+1
  for(let i=tubes.length-1;i>=0;i--){
   const t=tubes[i];t.m.position.set(0,t.y-origin.y,t.f.from-origin.z)
   if(t.f.to<p.z-150){t.m.dispose();tubes.splice(i,1)}
  }
  const t=tubes.find(t=>t.f.to>p.z-40);if(t){cx=t.f.from-origin.z;cy=t.f.to-origin.z}
  const f=light(p.z),e=cam.globalPosition
  V.CrossToRef(V.UpReadOnly,L.sun,X);X.normalize();V.CrossToRef(L.sun,X,Y)
  center.set(p.x,p.y-origin.y-10,p.z-origin.z+24)
  // Snap to whole texels so shadow edges do not crawl.
  const px=96/size,sx=V.Dot(center,X),sy=V.Dot(center,Y);center.addInPlace(X.scale(Math.round(sx/px)*px-sx)).addInPlace(Y.scale(Math.round(sy/px)*px-sy))
  const haze=new B.Vector4(f.fog,f.storm,time%4096,f.exposure),misc=new B.Vector4(f.stars,f.aurora,f.night,flash),cave=new B.Vector4(cx,cy,0,0)
  for(const m of mats)m.setVector3('eye',e).setVector3('sun',L.sun).setVector3('sunCol',L.sunCol).setVector3('amb',L.amb).setVector3('zenith',L.zenith).setVector3('horizon',L.horizon).setVector3('deckCol',L.deck).setVector4('haze',haze).setVector4('misc',misc).setVector4('cave',cave).setVector3('lightX',X).setVector3('lightY',Y).setVector3('lightC',center)
  vistaMat.setFloat('level',f.level)
  return f
 }
 function reset(z=0,next){if(next)track=next;job=null;placed=1e9;for(const c of chunks){c.k=null;c.m.setEnabled(false)}for(const t of tubes.splice(0))t.m.dispose();tw.fill(0);ta.fill(0);for(let i=0;i<=chunks.length;i++)while(strips(z,999));}
 function crowd(m){m.name='climber';show(m);caster(m);pool('climber',m,64)}
 reset()
 return {origin,update,mark,material,caster,show,reset,crowd,now,shift,depth,maps,build,tube,propMat,metal,refresh(){placed=1e9}}
}
