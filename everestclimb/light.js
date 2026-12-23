import {constrained} from './profile.js?v=25'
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
#include<instancesDeclaration>
uniform vec3 center;
uniform float extent;
varying float depth;
${basis}
void main(){
 #include<instancesVertex>
 vec3 s=projectLight((finalWorld*vec4(position,1.)).xyz-center,extent);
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
#ifdef CHASM
attribute float iceDepth;
#endif
varying float depthIce;
#ifdef RELIEF
attribute float sunlit;
attribute vec2 photoUV;
varying vec2 surveyUV;
#endif
varying float visibility;
#include<instancesDeclaration>
uniform mat4 worldViewProjection;
uniform float packX;
uniform sampler2D compaction;
uniform sampler2D snowHR;
uniform sampler2D iceHR;
uniform sampler2D rockHR;
uniform float mode;
uniform float ice;
varying vec3 p;
varying vec3 n;
void main(){
 depthIce=0.;
#ifdef CHASM
 depthIce=iceDepth;
#endif
 visibility=1.;
#ifdef RELIEF
 visibility=sunlit;surveyUV=photoUV;
#endif
 #include<instancesVertex>
 vec3 q=position;
 #ifdef THIN_INSTANCES
 mat3 basisM=mat3(finalWorld);
 vec3 lens=vec3(dot(basisM[0],basisM[0]),dot(basisM[1],basisM[1]),dot(basisM[2],basisM[2]));
 n=normalize(basisM*(normal/lens));
 q=(finalWorld*vec4(position,1.)).xyz;
 #else
 n=normalize(mat3(world)*normal);
 #endif
 if(mode<.5){
  vec2 uv=q.xz+q.y*vec2(.23,.39);
  float h=mix(texture2D(snowHR,uv*.21).r,texture2D(iceHR,uv*.14).r,ice);
  vec2 snowUV=vec2(.5+q.x/16.,(q.z+8.)/256.);
  if(abs(q.x-packX)<7.5)q.y-=textureLod(compaction,snowUV,0.).r*.038;
  q.y+=.085*(mix(texture2D(rockHR,uv*.16).r,h,smoothstep(.44,.84,abs(n.y)))-.5);
 }
 p=(world*vec4(q,1.)).xyz;
 gl_Position=worldViewProjection*vec4(q,1.);
}`
// Integrate the moving cloud deck in angular space. Rotation only changes
// the lookup direction, so cached lighting cannot smear during mouse turns.
const noiseSource=`float noise3(vec3 q){
 vec3 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
 vec2 uv=(i.xy+vec2(37.,17.)*i.z+f.xy+.5)/256.;
 vec2 rg=textureLod(cloudNoise,uv,0.).rg;
 return mix(rg.x,rg.y,f.z);
}
`
B.Effect.ShadersStore.everestCloudDeckPixelShader=`
precision highp float;
varying vec2 vUV;
uniform sampler2D cloudNoise;
uniform vec3 eye;
uniform vec3 sun;
uniform float time;
uniform float storm;
uniform float cinematic;
uniform float cloudLevel;
${noiseSource}
void main(){
 float lon=(vUV.x-.5)*6.283185;
 float y=-vUV.y*vUV.y,rad=sqrt(max(0.,1.-y*y));
 vec3 v=vec3(sin(lon)*rad,y,cos(lon)*rad);
 float start=max(40.,(cloudLevel+270.-eye.y)/y);
 float stop=min(13000.,(cloudLevel-eye.y)/y);
 if(stop<=start){gl_FragColor=vec4(0.);return;}
 float count=mix(8.,16.,cinematic);
 float ds=(stop-start)/count;
 vec4 acc=vec4(0.);
 for(int i=0;i<16;i++){
  if(float(i)>=count)break;
  vec3 at=eye+v*(start+(float(i)+.5)*ds);
  vec3 q=(at+vec3(time*6.,0.,time*1.6))*vec3(.003,.006,.003);
  float k=(at.y-cloudLevel)/270.;
  float f=.62*noise3(q)+.27*noise3(q*2.3)+.11*noise3(q*6.);
  float rho=max(0.,f-.46-.44*abs(k-.5)+.14*storm);
  float opacity=(1.-exp(-rho*ds*.025))*(1.-acc.a);
  float beam=1.;
  if(cinematic>.5&&rho>.001)beam=clamp(.84+2.4*(f-noise3(q+sun*.34)),.26,1.);
  // Forward scattering along the sunlit cloud rim.
  float rim=pow(max(0.,dot(v,sun)),9.)*max(0.,1.-rho*4.)*beam;
  vec3 mist=mix(vec3(.33,.46,.64),mix(vec3(1.18,.68,.41),vec3(1.14,1.11,1.07),smoothstep(.07,.42,sun.y)),k*beam);
  mist+=vec3(.48,.38,.28)*rim*(1.-storm);
  acc+=vec4(mist,1.)*opacity;
  if(acc.a>.96)break;
 }
 gl_FragColor=acc;
}`
const fragmentSource=`precision highp float;
varying vec3 p;
varying vec3 n;
uniform sampler2D snow;
uniform sampler2D rock;
uniform sampler2D glacier;
#ifdef RELIEF
varying vec2 surveyUV;
uniform sampler2D satellite;
uniform float survey;
#endif
uniform sampler2D powder;
uniform vec3 gaze;
uniform float day;
uniform float lamp;
uniform float cover;
uniform float scans;
uniform float cinematic;
uniform sampler2D localDepth;
uniform sampler2D wideDepth;
uniform sampler2D compaction;
uniform float packX;
uniform sampler2D snowHR;
uniform sampler2D iceHR;
uniform sampler2D rockHR;
uniform sampler2D cloudNoise;
uniform sampler2D ambientMap;
uniform sampler2D contactMap;
varying float depthIce;
varying float visibility;
uniform vec3 eye;
uniform vec3 bootL;
uniform vec3 bootR;
uniform vec3 pelvis;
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
 vec3 off=vec3(vec2(.94)/vec2(textureSize(localDepth,0)),0.);
 vec3 x=vec3(off.x,0.,0.),y=vec3(0.,off.y,0.);
 return (.25*localTap(s,bias)
  +.125*(localTap(s+x,bias)+localTap(s-x,bias)+localTap(s+y,bias)+localTap(s-y,bias))
  +.0625*(localTap(s+off,bias)+localTap(s-off,bias)+localTap(s+x-y,bias)+localTap(s-x+y,bias)));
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
// Soft capsule shadows follow the moving climber between static map refreshes.
float limbShade(vec3 a,vec3 b,float radius){
 vec3 start=a-p,endPoint=b-a;
 vec3 planar=start-sun*dot(start,sun);
 vec3 axis=endPoint-sun*dot(endPoint,sun);
 float t=clamp(-dot(planar,axis)/max(.00001,dot(axis,axis)),0.,1.);
 float along=dot(start+endPoint*t,sun);
 float softness=.04+.047*max(0.,along);
 return smoothstep(-.07,.09,along)*(1.-smoothstep(radius*.76,radius+softness,length(planar+t*axis)));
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

${noiseSource}
uniform sampler2D cloudDeck;
vec3 clouds(vec3 col,vec3 v,float dist){
 if(dist<95.||v.y>=-.012)return col;
 float below=eye.y-cloudLevel+dist*v.y;
 if(below>=270.)return col;
 vec2 uv=vec2(.5+atan(v.x,v.z)/6.283185,sqrt(-v.y));
 vec4 deck=textureLod(cloudDeck,uv,0.);
 return col+(deck.rgb-col*deck.a)*(1.-smoothstep(10.,270.,below));
}
vec3 film(vec3 c){
 // Preserve snow detail through the highlight shoulder.
 c=max(c,vec3(.0))*exposure;
 vec3 mapped=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
 return clamp(mapped*1.02-.012,.0,1.);
}
// Use a different projection on each face of the mountain. The weights
// come from the geometric normal so the texture does not swim with the eye.
void main(){
 float dist=length(p-eye);vec3 v=(p-eye)/dist;
 float zenith=smoothstep(-.10,.48,v.y);
 vec3 atmosphere=mix(vec3(.56,.76,.98),vec3(.036,.119,.258),zenith);
 vec3 air=atmosphere;
 float facing=max(0.,dot(v,sun));
 air+=vec3(1.,.77,.51)*(.54*pow(facing,21.)+6.*pow(facing,1400.));
 // High cirrus on a plane overhead. It drifts with the wind and is lit by
 // the live sun, so no glow is baked into a fixed part of the sky.
 if(mode>1.5&&mode<2.5&&v.y>.015){
  vec2 cp=v.xz/(v.y+.17);
  vec3 cq=vec3(cp.x*1.1+time*.006,cp.y*2.7,time*.004);
  float f=.55*noise3(cq)+.29*noise3(cq*2.3+7.)+.16*noise3(cq*5.1);
  float cirrus=smoothstep(.46,.83,f)*smoothstep(.015,.24,v.y);
  air=mix(air,mix(vec3(.72,.82,.94),vec3(1.12,1.04,.95),.35+.65*facing),cirrus*.62);
 }
 air=mix(air,vec3(.55,.68,.81),.93*storm);
 float dusk=1.-smoothstep(.05,.36,sun.y);
 air=mix(air,vec3(1.18,.44,.18),dusk*(1.-zenith)*.62*(1.-storm));
 float gloss=0.;
 vec3 c=air;
#ifdef CHASM
 // A separate material for vertical blue walls avoids evaluating the
 // entire snow, boot, talus and triplanar path beneath the icefall.
 vec2 wall=p.xy*.117+vec2(p.z*.052,0.);
 vec3 slab=texture2D(glacier,wall).rgb;
 vec3 micro=texture2D(iceHR,wall).rgb;
 vec3 G=normalize(n);
 if(dot(G,v)>0.)G=-G;
 vec3 N=normalize(G+vec3(slab.rg-.5,0.)*.69);
 float light=max(0.,dot(N,sun))*(1.-occlusion(G))*(1.-storm);
 float strata=sin(7.6*p.y+p.x*1.5+slab.b*8.+micro.r*4.);
 float rim=1.-smoothstep(.05,.53+.62*micro.r,depthIce);
 vec3 transmission=exp(-depthIce*vec3(.53,.31,.22));
 float seam=abs(fract(.31*p.x+.46*p.z+.08*p.y+.28*micro.b)-.5);
 float edge=1.-smoothstep(.0,.026,seam);
 float grazing=pow(1.-clamp(dot(-v,N),0.,1.),4.);
 c=vec3(.2,.56,.73)*(.35+slab.b*.66+micro.r*.27+light);
 c+=vec3(.27,.47,.52)*edge+air*grazing*.38;
 c=mix(vec3(.009,.034,.085),c+vec3(.024,.035,.042)*strata,transmission);
 c=mix(c,vec3(.55,.69,.85)*(.52+slab.b*.56),rim*.92);
 gloss=(1.-micro.g)*day*(1.-rim)*.72;
 c=mix(c,air,1.-exp(-dist*(.000052+.007*storm*storm)));
#elif defined(SERAC)
 // The fractured ice blocks are frequently several layers deep.
 // Skip all boot, talus, parallax and compaction reads on their sides.
 vec3 G=normalize(n);
 if(dot(G,v)>0.)G=-G;
 vec3 w=pow(abs(G),vec3(5.));
 w/=max(.001,dot(w,vec3(1.)));
 vec3 q=p*.112;
 vec3 surface=texture2D(glacier,q.zy).rgb*w.x+
  texture2D(glacier,q.xz).rgb*w.y+texture2D(glacier,q.xy).rgb*w.z;
 float cap=smoothstep(.30,.70,G.y+(surface.b-.5)*.32+cover*.15);
 vec3 capSnow=texture2D(snow,p.xz*.21).rgb;
 vec2 relief=mix(surface.rg,capSnow.rg,cap)-.5;
 vec3 N=normalize(G+.56*vec3(relief.x,relief.y,relief.y-relief.x));
 float direct=max(0.,dot(N,sun))*(1.-.85*occlusion(G))*(1.-storm*.9);
 float rim=pow(1.-clamp(dot(-v,N),0.,1.),4.);
 float rime=smoothstep(.30,.74,texture2D(snowHR,p.xz*.09+p.y*vec2(.05,.13)).r+.35*(surface.b-.5)+.12*G.y);
 vec3 face=mix(vec3(.27,.47,.60),vec3(.74,.89,.96),surface.b);
 face=mix(face,vec3(.80,.87,.93)*(.74+.4*surface.b),.62*rime);
 face+=vec3(.025,.11,.15)*pow(facing,3.)+rim*air*.34;
 c=mix(face,vec3(.87,.93,1.)*(.76+.44*capSnow.b),cap);
 c*=mix(vec3(.32,.47,.63),vec3(.71,.78,.85),cap)+vec3(1.59,1.36,1.09)*direct;
 c+=vec3(.9,.96,1.)*pow(max(0.,dot(N,normalize(sun-v))),65.)*direct*.57;
 gloss=.49*(1.-cap)*day*(1.-smoothstep(2.,17.,dist));
 c=mix(c,air,1.-exp(-dist*(.000055+.007*storm*storm)));
#elif defined(RELIEF)
 // Distant DEM ridges have no boot tracks, contact atlas or ice tool marks.
 // Project a coarse rock layer and wind streaks down their steepest faces.
 vec3 G=normalize(n);
 if(G.y<0.)G=-G;
 vec3 w=G*G;w*=w;
 w/=max(.001,dot(w,vec3(1.)));
 vec3 q=p*.0021;
 vec3 rockFace=texture2D(rock,q.zy).rgb*w.x+
               texture2D(rock,q.xz).rgb*w.y+
               texture2D(rock,q.xy).rgb*w.z;
 vec2 ridgeUV=(p.xz+vec2(.33,.19)*p.y)*.0027;
 vec3 windSnow=texture2D(snow,ridgeUV).rgb;
 float drift=texture2D(snowHR,ridgeUV*.27).r;
 float ledges=texture2D(rockHR,ridgeUV*.11).r;
 float coverLine=G.y+.19*(ledges-.5)+.24*(drift-.5)+.33*(rockFace.b-.5);
 // Extract coverage and lithology from imagery without baking in a second sun.
 vec3 photo=texture2D(satellite,surveyUV).rgb;
 float snowLine=smoothstep(.52,.81,coverLine+survey*.35*(photo.b-.51));
 float gullies=texture2D(rockHR,vec2(p.x*.009+p.z*.008,p.y*.002)+ledges*.15).r;
 snowLine=smoothstep(.02,.96,snowLine+.26*(gullies-.5));
 vec3 rockTint=vec3(.10,.11,.13)+vec3(.29,.26,.23)*pow(rockFace.b,1.35);
 vec3 powderTint=vec3(.91,.95,1.)*(.80+.32*windSnow.b+.18*(drift-.5));
 rockTint*=mix(1.,.71+.58*photo.r,survey)*(.81+.33*gullies);
 powderTint*=mix(1.,.84+.22*photo.b,survey);
 vec2 relief=mix(rockFace.rg,windSnow.rg,snowLine)-.5;
 vec3 N=normalize(G+vec3(relief.x,0.,relief.y)*.78);
 // The horizon atlas was built in morning light. Let the slope normals
 // take over as the sun travels to the opposite side of the mountain.
 float horizon=mix(1.,visibility,smoothstep(-.15,.72,-sun.x));
 float direct=max(0.,dot(N,sun))*(.13+.87*horizon)*(1.-storm*.92);
 vec3 diffuse=mix(vec3(.20,.28,.41),vec3(.55,.65,.79),snowLine*day);
 vec3 beam=mix(vec3(1.51,1.38,1.2),vec3(1.93,1.16,.77),dusk*day);
 c=mix(rockTint,powderTint,snowLine)*(diffuse*(.76+.24*ledges)+beam*direct);
 float haze=1.-exp(-dist*(.000055+.007*storm*storm));
 c=mix(c,mix(vec3(.48,.653,.90),air,.31),haze);
#else
 if(mode<1.5||mode>2.5){
  vec3 G=normalize(n);if(G.y<0.)G=-G;

  vec3 w=G*G;w=w*w*abs(G);
  w/=max(.001,dot(w,vec3(1.)));
  vec3 q=p;
  vec2 uv=(q.xz+vec2(.23,.39)*q.y)*.21;
  vec2 atlas=vec2(.5+p.x/96.,(p.z+8.)/256.);
  vec2 local=texture2D(ambientMap,atlas).rg;
  float contact=texture2D(contactMap,atlas).r;
  float closeUp=1.-smoothstep(3.,23.,dist);
  vec2 compUV=vec2(.5+p.x/16.,(p.z+8.)/256.);
  float dent=texture2D(compaction,compUV).r*step(abs(p.x-packX),7.5);
  vec2 lip=vec2(0.);
  if(dist<22.&&abs(p.x-packX)<7.5){
   vec2 du=vec2(1./512.,0.),dv=vec2(0.,1./4096.);
   lip=vec2(textureLod(compaction,compUV+du,0.).r-textureLod(compaction,compUV-du,0.).r,
            textureLod(compaction,compUV+dv,0.).r-textureLod(compaction,compUV-dv,0.).r);
  }
  float field=texture2D(rockHR,uv*.102).r;
  float drift=texture2D(snowHR,uv*.27+vec2(.33,.48)).r;
  float track=local.g*(1.-smoothstep(40.,47.,abs(p.x)));
  // Shear the scan along metre-scale wind drifts to break up regular tiles.
  uv+=vec2(.045,-.033)*(drift-.5)+vec2(.027,.056)*(field-.5);
  // A shallow height offset on compacted snow adds grazing-angle relief.
  float top=texture2D(powder,uv).r;
  vec2 slope=v.xz*.013*closeUp/max(.38,abs(dot(G,v)));
  if(cinematic>.5&&scans>.5&&dist<18.&&G.y>.53){
   // Five-layer parallax occlusion with explicit gradients at grazing angles.
   float layer=1.;vec2 offset=.5*slope;
   float mip=clamp(log2(max(1.,dist*1.2)),0.,5.);
   for(int j=0;j<5;j++){
    float sampleH=textureLod(powder,uv+offset,mip).r;
    offset-=clamp((layer-sampleH)*5.,0.,1.)*.2*slope;
    layer-=.2;
   }
   uv+=offset*smoothstep(.53,.82,G.y)*(1.-smoothstep(11.,18.,dist));
  }else uv-=(top-.51)*slope;
  vec3 snowD=texture2D(snow,uv).rgb;
  vec3 snowH=texture2D(snowHR,uv).rgb;
  vec3 grains=texture2D(snow,mat2(4.63,3.49,-3.49,4.63)*uv).rgb;
  vec3 stone,stoneHR;
  vec3 stoneUV=q*.155,rdx=dFdx(stoneUV),rdy=dFdy(stoneUV);
  if(w.y>.982){
   stone=textureGrad(rock,stoneUV.xz,rdx.xz,rdy.xz).rgb;
   stoneHR=textureGrad(rockHR,stoneUV.xz,rdx.xz,rdy.xz).rgb;
  }else{
  stone=textureGrad(rock,stoneUV.zy,rdx.zy,rdy.zy).rgb*w.x+
   textureGrad(rock,stoneUV.xz,rdx.xz,rdy.xz).rgb*w.y+
   textureGrad(rock,stoneUV.xy,rdx.xy,rdy.xy).rgb*w.z;
  stoneHR=textureGrad(rockHR,stoneUV.zy,rdx.zy,rdy.zy).rgb*w.x+
   textureGrad(rockHR,stoneUV.xz,rdx.xz,rdy.xz).rgb*w.y+
   textureGrad(rockHR,stoneUV.xy,rdx.xy,rdy.xy).rgb*w.z;
  }
  // Compute coverage before sampling ice. Explicit gradients keep mip levels
  // stable across neighbouring pixels when only some need a projection.
  float frost=smoothstep(.13,.86,ice+.51*(field-.5)+.43*(drift-.5)-.17*G.y);
  vec3 slab=vec3(.5),slabHR=vec3(.5);
  vec3 iceUV=q*.112,dx=dFdx(iceUV),dy=dFdy(iceUV);
  if(frost>.001||mode>2.5){
   // The dominant ice plane handles flat areas with two texture reads.
   // Blend the other two planes only at steep changes in direction.
   vec2 face=w.x>w.y&&w.x>w.z?iceUV.zy:(w.y>w.z?iceUV.xz:iceUV.xy);
   float level=clamp(log2(max(1.,float(textureSize(glacier,0).x)*max(length(dx),length(dy)))),0.,12.);
   slab=textureLod(glacier,face,level).rgb;
   slabHR=textureLod(iceHR,face,max(0.,level-2.)).rgb;
   if(max(max(w.x,w.y),w.z)<.96){
    slab=textureLod(glacier,iceUV.zy,level).rgb*w.x+
         textureLod(glacier,iceUV.xz,level).rgb*w.y+
         textureLod(glacier,iceUV.xy,level).rgb*w.z;
    float fine=max(0.,level-2.);
    slabHR=textureLod(iceHR,iceUV.zy,fine).rgb*w.x+
           textureLod(iceHR,iceUV.xz,fine).rgb*w.y+
           textureLod(iceHR,iceUV.xy,fine).rgb*w.z;
   }
  }
  if(scans>.5 && dist<30.){
   // The green and blue channels use each material's own projection.
   vec2 face=w.x>w.y&&w.x>w.z?q.zy:(w.y>w.z?q.xz:q.xy);
   float stoneHeight=textureLod(powder,face*.155,clamp(log2(max(1.,dist*.65)),0.,5.)).g;
   float glaze=(frost>.001||mode>2.5)?textureLod(powder,face*.112,clamp(log2(max(2.,dist*.5)),1.,5.)).b:.5;
   stoneHR.r=mix(stoneHR.r,stoneHeight,closeUp);
   slabHR.r=mix(slabHR.r,glaze,closeUp);
   snowH.r=mix(snowH.r,top,closeUp);
   stone.b*=1.+.43*(stoneHeight-.5)*closeUp;
   slab.b*=1.+.35*(glaze-.5)*closeUp;
  }
  float bank=.29*(field-.5)+.17*(drift-.5)+.20*(stone.b-.5)+.10*(top-.5);
  // Snow settles faster downwind of rock and in existing hollows.
  float deposit=cover*clamp(.35+.53*contact+.34*G.x+.26*(1.-local.r),.0,1.);
  float cov=smoothstep(.445,.705,G.y+bank+.28*deposit);
  // Snow lodges on the horizontal strata of the summit rock bands.
  float broken=smoothstep(.36,.66,texture2D(rockHR,p.xz*.061+p.y*.043).r);
  float strata=sin(p.y*3.1+field*15.+6.*drift+p.x*.6);
  cov=max(cov,(1.-smoothstep(.1,.4,ice))*.74*broken*smoothstep(.30,.95,strata+.9*(stone.b-.5))*smoothstep(.20,.46,G.y));
  frost*=1.-.74*deposit*smoothstep(.55,.88,G.y);
  if(mode>2.5)frost=1.-.8*smoothstep(.49,.92,G.y+bank);
  vec2 grainN=(snowD.rg-.5)*.51+(grains.rg-.5)*.36*closeUp;
  vec2 bump=mix(mix((stone.rg-.5)*1.03,grainN,cov),(slab.rg-.5)*.77,frost);
  vec3 T=normalize(cross(G,abs(G.z)>.97?vec3(1.,0.,0.):vec3(0.,0.,1.)));
  vec3 N=normalize(G+T*bump.x+cross(T,G)*bump.y);
  N=normalize(N+vec3(lip.x,0.,lip.y*.5)*.49*closeUp);
  float slopeShade=mix(.84,1.,smoothstep(.0,.68,G.y));
  float trail=1.-track*(.035+.077*(1.-snowH.r));
  // Sastrugi wind streaks aligned with the local fall line. Break up
  // repeating scans without pinning the snow pattern to the camera.
  vec2 grooveUV=vec2(p.x*.087+.075*drift,p.z*.52+p.x*.15+field*.24);
  float groove=texture2D(snowHR,grooveUV).r-.5;
  float scoured=groove*closeUp*(1.-frost)*(1.-dent);
  N=normalize(N+T*.21*scoured*cov);
  float snowTone=(.83+.29*snowD.b+.12*(drift-.5)+.095*(grains.b-.5)*closeUp)*trail;
  snowTone+=.17*scoured;
  vec3 albedo=mix(vec3(.099,.103,.119)+vec3(.31,.28,.255)*pow(stone.b,1.35),vec3(.92,.957,1.)*snowTone,cov);
  vec3 iceColor=mix(vec3(.27,.475,.59),vec3(.75,.91,.965),smoothstep(.035,.86,slab.b*.78+.23*field));
  iceColor+=vec3(.17,.19,.21)*smoothstep(.42,.88,drift);
  albedo=mix(albedo,iceColor,frost);
  vec3 hr=mix(mix(stoneHR,snowH,cov),slabHR,frost);
  float ao=(.64+.28*hr.r+.08*field)*(local.r*(1.-contact*.71));
  ao*=1.-.54*dent*closeUp;
  float shadow=occlusion(G);
  if(dist<12. && distance(p,pelvis)<9.){
   float gap=min(distance(p,bootL),distance(p,bootR));
   ao*=.39+.61*smoothstep(.03,.3,gap);
   vec3 shoulders=pelvis+vec3(0.,.51,0.);
   float suit=limbShade(pelvis,shoulders,.26);
   float legs=max(limbShade(bootL,pelvis,.11),limbShade(bootR,pelvis,.11));
   shadow=max(shadow,.88*max(legs,suit));
  }
  // Separate diffuse snow bounce from direct sun. Preserve deep ice and rock shadows.
  float snowMask=cov*(1.-frost);
  float fill=snowMask*day;
  float light=(1.-shadow*mix(.96,.81,fill))*(1.-storm*.91);
  // Broad, slowly moving patches of cloud shade span rock, snow and ice.
  vec2 windUV=(p.xz+vec2(time*1.7,time*.42))*.000052;
  float shade=smoothstep(.28,.75,textureLod(cloudNoise,windUV,0.).r);
  light*=1.-day*(.09+.18*storm)*shade;
  // Cavity darkening follows the scanned height, at the surface itself.
  // It remains aligned during turns and needs no extra geometry pass.
  float cavity=1.-smoothstep(.15,.62,hr.r);
  ao*=1.-cavity*closeUp*cinematic*.19;
  ao=mix(ao,sqrt(ao),.62*fill);
  float direct=max(0.,dot(N,sun))*light;
  vec3 halfV=normalize(sun-v);
  float rough=clamp(hr.g,.16,.94);
  gloss=frost*(1.-rough)*closeUp*day;
  float fresnel=pow(1.-clamp(abs(dot(v,N)),.0,1.),4.);
  // Dielectric GGX with Smith visibility and Fresnel at the half vector.
  float nh=clamp(dot(N,halfV),0.,1.);
  float nv=max(.01,abs(dot(N,v))),nl=max(.01,dot(N,sun));
  float a2=pow(max(.21,rough),4.);
  float den=nh*nh*(a2-1.)+1.;
  float distribution=a2/(3.14159*den*den);
  float k=(rough+1.)*(rough+1.)*.125;
  float visibilityTerm=.25/(mix(nv,1.,k)*mix(nl,1.,k));
  float reflectance=mix(.04,.019,frost);
  float F=mix(reflectance,1.,pow(1.-clamp(dot(-v,halfV),0.,1.),5.));
  float spec=min(2.1,F*distribution*visibilityTerm);
  // Fixed crystal sites with view-dependent highlights. Fade before subpixel aliasing.
  float alignment=max(0.,dot(halfV,N));
  float crystals=smoothstep(.69,.9,grains.b)*closeUp;
  alignment=clamp(alignment+crystals*.07,0.,1.);
  float facets=smoothstep(.135,.26,length(grains.rg-.5));
  float glitter=facets*pow(alignment,26.)*snowMask*closeUp*(1.-storm)*day;
  // Backscatter through exposed ice, with a grazing sky reflection.
  vec3 reflected=reflect(v,N);
  float skyLight=smoothstep(-.3,.55,reflected.y);
  vec3 scatter=vec3(.036,.145,.19)*pow(max(0.,dot(v,sun)),3.)*light;
  vec3 indirect=vec3(.327,.454,.657)*ao*slopeShade;
  // Diffuse overcast sky replaces lost direct light. Low sun warms only lit facets.
  vec3 bounce=vec3(.66,.746,.845)+vec3(.20,.19,.16)*storm;
  indirect=mix(indirect,bounce*ao*slopeShade,fill);
  // Bounce from the surrounding snow keeps bare rock legible without sun.
  indirect*=1.+(1.-cov)*(1.-frost)*(.55+.95*storm)*day;
  vec3 warmth=mix(vec3(1.63,1.31,1.03),vec3(1.54,1.42,1.28),fill);
  warmth*=mix(vec3(1.),vec3(1.19,.88,.66),dusk*day*(1.-storm));
  float wrap=max(0.,(dot(N,sun)+.36)/1.36);
  float transmissionGlow=fill*wrap*light*(.08+.14*pow(facing,4.));
  c=frost*vec3(.048,.091,.098)+albedo*(indirect+warmth*direct)+direct*(spec+glitter*.64)+fresnel*frost*vec3(.11,.18,.235);
  // Fit a short blue-green transmission path through compact ice.
  float thickness=mix(.18,1.55,clamp(slab.b*.7+hr.r*.3,0.,1.));
  vec3 through=exp(-vec3(2.8,1.05,.56)*thickness);
  float back=pow(max(0.,dot(v,sun)),3.)+.16;
  c+=through*frost*back*light*.24;
  c+=vec3(.077,.135,.184)*fill*(1.-light)*ao;
  c+=vec3(1.,.98,.91)*crystals*glitter*.55;
  c+=vec3(.84,.95,1.)*transmissionGlow*(1.+.65*max(0.,.55-hr.r));
  c+=frost*(scatter+skyLight*fresnel*air*.31);
  // On polished ice reflect the sky gradient in the perturbed normal.
  float sheen=(1.-rough)*closeUp*cinematic*day;
  vec3 horizon=mix(vec3(.66,.79,.93),vec3(.085,.23,.47),smoothstep(.04,.68,reflected.y));
  c+=horizon*skyLight*fresnel*sheen*frost*.58;
  c*=1.+cinematic*closeUp*cov*.105*(snowH.r-.5);
  c+=cov*vec3(.09,.12,.15)*fresnel*skyLight*(1.-rough);
  c*=.77+.34*hr.b;
  // Lift the white point of diffuse powder without flattening the fine relief.
  c*=1.+fill*(.15+.22*(snowH.r-.5)+.09*(grains.b-.5)*closeUp);

  float haze=1.-exp(-dist*(.000052+.007*storm*storm));
  c=mix(c,mix(vec3(.48,.653,.90),air,.31),haze);
 }
#endif
 c=clouds(c,v,dist);
 // Single scattering in wind-blown ice between the camera and the ridgeline.
 if(cinematic>.5&&dist>32.&&day>.05&&facing>.36){
  float lengthM=min(dist,1600.);
  float hazeBeam=0.;
  for(int j=0;j<5;j++){
   vec3 rayP=eye+v*(lengthM*(float(j)+.5)*.2);
   vec3 adv=(rayP+vec3(time*5.,0.,time))*vec3(.0018,.004,.0018);
   float veil=noise3(adv);
   hazeBeam+=veil*smoothstep(.24,.72,noise3(adv+sun*.53));
  }
  c+=vec3(1.,.82,.6)*day*(1.-storm)*pow(facing,10.)*(1.-exp(-lengthM*.0018))*hazeBeam*.072;
 }
 // Local scud crosses the line of ascent even above the distant cloud deck.
 if(storm>.38&&dist>3.){
  vec3 q=(eye+v*min(64.,dist*.6)+vec3(-time*5.,0.,time*.72))*.019;
  float veil=smoothstep(.38,.97,storm)*smoothstep(3.,mix(52.,18.,storm),dist);
  c=mix(c,air,veil*clamp(.95*noise3(q)+.31*noise3(q*3.),0.,1.));
 }
 // Fixed star field. Cells are wider than a pixel so points do not shimmer.
 if(mode>1.5&&mode<2.5&&day<.7&&v.y>0.){
  vec3 q=v*125.,cell=floor(q);
  float h=fract(sin(dot(cell,vec3(12.99,78.23,37.72)))*43758.54);
  float star=step(.972,h)*(1.-smoothstep(.05,.42,length(fract(q)-.5)));
  float band=exp(-pow(dot(v,normalize(vec3(.62,.38,-.68)))*3.6,2.));
  vec3 night=vec3(.85,.91,1.)*star*(5.+60.*fract(h*91.7)*fract(h*37.1));
  night+=vec3(.62,.72,1.)*band*(.35+.9*noise3(v*9.));
  c+=night*(1.-day)*(1.-storm)*smoothstep(0.,.16,v.y);
 }
 // The moon traverses the opposite half of the sky after sunset.
 if(mode>1.5&&mode<2.5&&day<.55){
  vec3 moon=normalize(vec3(-sun.x,.37+.18*cos(time*.006),-.32));
  float disc=length(v-moon);
  c+=vec3(.76,.86,1.)*(1.-day)*(1.-storm)*(16.*(1.-smoothstep(.008,.0095,disc))+1.8*exp(-disc*16.));
 }
 c*=mix(mode>1.5&&mode<2.5?vec3(.021,.041,.092):mix(vec3(.082,.115,.185),vec3(.045,.065,.105),storm),vec3(1.,.96,.91),day);
 float cone=smoothstep(.78,.982,dot(gaze,v))*lamp;
 c+=vec3(.96,.91,.79)*cone/(1.+.047*dist*dist);
 gl_FragColor=vec4(film(c),1.-gloss);
}`
export function lighting(scene,route,assets){
 const stage=route.id,limited=constrained(scene.getEngine())
 const sun=new V(-.73,.48,.26).normalize(),axisX=V.Cross(V.Up(),sun).normalize(),axisY=V.Cross(sun,axisX)
 const nodes=[]
 const center=new V(0,route.height(route.end/2),route.end/2),local=V.Zero()
 function cascade(size,origin){
  const rt=new B.RenderTargetTexture('shadow'+size,limited?1024:2048,scene,false,true,B.Constants.TEXTURETYPE_UNSIGNED_BYTE,false,B.Texture.NEAREST_SAMPLINGMODE)
  rt.clearColor=new B.Color4(1,1,1,1)
  rt.refreshRate=0;rt.renderParticles=false
  rt.wrapU=rt.wrapV=B.Texture.CLAMP_ADDRESSMODE
  const m=new B.ShaderMaterial('depth'+size,scene,{vertexSource:shadowVS,fragmentSource:shadowFS},{attributes:['position'],uniforms:['world','sun','axisX','axisY','center','extent']})
  m.backFaceCulling=false;m.setFloat('extent',size).setVector3('center',origin)
  scene.customRenderTargets.push(rt);nodes.push(m)
  return {rt,m}
 }
 const near=cascade(48,local),wide=cascade(445,center)
 const deck=new B.ProceduralTexture('cloud deck',limited?{width:256,height:72}:{width:1024,height:256},'everestCloudDeck',scene,null,false)
 deck.wrapU=B.Texture.WRAP_ADDRESSMODE;deck.wrapV=B.Texture.CLAMP_ADDRESSMODE
 deck.refreshRate=6;deck.setTexture('cloudNoise',assets.cloudNoise)
 deck.setFloat('cloudLevel',stage<3?-445:-640)
 const maps={...assets,cloudDeck:deck,localDepth:near.rt,wideDepth:wide.rt}
 const mats=[0,1,2,3,4].map(mode=>{
  const m=new B.ShaderMaterial('mountain'+mode,scene,{vertexSource,fragmentSource},{attributes:mode===1?['position','normal','sunlit','photoUV']:mode===4?['position','normal','iceDepth']:['position','normal'],defines:mode===1?['#define RELIEF']:mode===4?['#define CHASM']:mode===3?['#define SERAC']:[],uniforms:['survey','packX','world','worldViewProjection','sun','axisX','axisY','nearCenter','wideCenter','eye','bootL','bootR','pelvis','cinematic','scans','gaze','day','lamp','cover','storm','mode','ice','time','cloudLevel','exposure'],samplers:[...Object.keys(maps),"contactMap",...(mode===1?["satellite"]:[])]})
  for(const [name,map] of Object.entries(maps))m.setTexture(name,map)
  m.setFloat('scans',0).setFloat('mode',mode).setFloat('ice',[.04,.55,.22,.72,.09,.16,.03,.06][stage])
  m.setVector3('wideCenter',center).setVector3('nearCenter',local)
  m.setFloat('cloudLevel',stage<3?-445:-640)
  m.backFaceCulling=false;nodes.push(m);return m
 })
 function setup(casters){
  nearList=casters.map(mesh=>({mesh,bounds:mesh.getBoundingInfo().boundingBox}))
  for(const {rt,m} of [near,wide]){
   rt.renderList=casters
   for(const mesh of casters){
    rt.setMaterialForRendering(mesh,m)
    for(const lod of mesh.getLODLevels())if(lod.mesh)rt.setMaterialForRendering(lod.mesh,m)
   }
  }
 }
 let nearList=[],interval=-1,exposure=1.12
 function update(eye,time,storm,day,angle,cover,lamp,gaze,cinematic=false){
  const target=limited?1024:cinematic?4096:2048
  if(near.rt.getRenderWidth()!==target){near.rt.resize(target);near.rt.resetRefreshCounter()}
  const tick=Math.floor(time/3)
  if(interval!==tick){
   interval=tick;sun.set(-Math.cos(angle),Math.max(.04,Math.abs(Math.sin(angle))),.32).normalize()
   axisX.copyFrom(V.Cross(V.Up(),sun)).normalize();axisY.copyFrom(V.Cross(sun,axisX))
   for(const m of nodes)m.setVector3('sun',sun).setVector3('axisX',axisX).setVector3('axisY',axisY)
   near.rt.resetRefreshCounter();wide.rt.resetRefreshCounter()
  }
  if(V.Distance(eye,local)>6){
   local.copyFrom(eye);near.m.setVector3('center',local)
   // Cull only geometry outside the entire near light volume.
   const margin=new V(86,86,86),lo=local.subtract(margin),hi=local.add(margin)
   near.rt.renderList=nearList.filter(({bounds})=>bounds.intersectsMinMax(lo,hi)).map(o=>o.mesh)
   for(const m of mats)m.setVector3('nearCenter',local)
   near.rt.resetRefreshCounter()
  }
  deck.setVector3('eye',eye);deck.setVector3('sun',sun)
  deck.setFloat('cinematic',cinematic?1:0);deck.setFloat('storm',storm);deck.setFloat('time',time)
  const meter=1.1+.11*day+.06*storm-.13*day*Math.max(0,gaze.y)-.14*Math.max(0,V.Dot(gaze,sun))**8
  exposure+=(meter-exposure)*(1-Math.exp(-Math.min(.12,scene.getEngine().getDeltaTime()*.001)*2.4))
  for(const m of mats)m.setFloat('cinematic',cinematic?1:0).setVector3('eye',eye).setFloat('day',day).setFloat('cover',cover).setFloat('lamp',lamp).setVector3('gaze',gaze).setFloat('time',time).setFloat('storm',storm).setFloat('exposure',exposure)
 }
 return {mats,update,setup,sun,shade:{map:near.rt,sun,axisX,axisY,center:local}}
}
