import {runway,lakes} from './aircraft.js?v=3'
const B=BABYLON,V=B.Vector3,N=3073,step=80/3
export const peaks=[["Everest",8849,2680,-4000],["Lhotse",8516,3360,-7040],["Makalu",8485,18720,-14800],["Cho Oyu",8188,-23400,7960],["Ama Dablam",6812,-3720,-18080],["Pumori",7161,-6960,-1000],["Nuptse",7861,-1120,-6400]]
export async function elevation(){
 const h=new Float32Array(N*N)
 const chunks=await Promise.all(['north','south'].map(async id=>{
  const response=await fetch(id+'.bin')
  return new Int8Array(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
 }))
 let offset=0
 for(const buf of chunks){
  const len=buf.length/2
  for(let j=0;j<len;j+=N){
   let sum=0
   for(let i=0;i<N;i++){
    const k=offset+j+i
    sum+=2*(buf[j+i]+256*buf[j+i+len])
    h[k]=sum+(k>=N?h[k-N]:0)
   }
  }
  offset+=len
 }
 if(offset!==N*N)throw Error('Incomplete terrain')
 for(const peak of peaks){
  const [,alt,x,z]=peak
  const i=Math.round(x/step),j=Math.round(z/step)
  peak[2]=i*step;peak[3]=j*step
  const center=(1536-j)*N+1536+i,diff=alt-h[center]
  for(let a=-24;a<=24;a++)for(let b=-24;b<=24;b++)h[center+a*N+b]+=diff*Math.exp(-(a*a+b*b)/104)
 }
 function ground(x,z){
  const u=1536+x/step,v=1536-z/step,i=Math.floor(u),j=Math.floor(v),k=j*N+i,a=u-i,b=v-j
  return (h[k]*(1-a)+h[k+1]*a)*(1-b)+(h[k+N]*(1-a)+h[k+N+1]*a)*b
 }
 // Grade the airstrip and soften the joins at the apron.
 for(let j=2900;j<N;j++)for(let i=868;i<968;i++){
  const [u,v]=runway.local((i-1536)*step,(1536-j)*step)
  const blend=B.Scalar.Clamp(Math.min((410-Math.abs(u))/100,(148-Math.abs(v))/65))
  h[j*N+i]+=(2819.35+.105*u-h[j*N+i])*blend
 }
 for(const lake of lakes){
  const [x,z,w,l]=lake,y=ground(x,z)
  lake[4]=y
  for(let j=-42;j<=42;j++)for(let i=-42;i<=42;i++){
   const k=(1536-Math.round(z/step)+j)*N+1536+Math.round(x/step)+i
   h[k]+=(y-3-h[k])*B.Scalar.Clamp((1.27-Math.hypot(i*step/w,j*step/l))*4)
  }
 }
 return {ground,h}
}
export async function range(scene,cam){
 const {h,ground}=await elevation()
 // Sweep from the south toward the north along the low sun's azimuth.
 // Store slope, sun visibility and local ambient occlusion at native DEM resolution.
 const field=new Uint8Array(N*N*4),horizon=new Float32Array(N)
 for(let j=N-1;j>=0;j--){
  for(let i=N-1;i>=0;i--){
   const k=j*N+i,y=h[k],a=4*k
   const ray=i ? horizon[i]*.55+horizon[i-1]*.45-step*.39 : 0
   horizon[i]=Math.max(y,ray)
   field[a+2]=Math.round(255*B.Scalar.Clamp(.78+(y-ray)/52))
   const dx=(h[k-1]||y)-(h[k+1]||y),dz=(h[k+N]||y)-(h[k-N]||y)
   const scale=127/Math.sqrt(dx*dx+dz*dz+4*step*step)
   field[a]=128+dx*scale;field[a+1]=128+dz*scale
   let shade=0
   if(i>=24&&i<N-24&&j>=24&&j<N-24){
    for(const r of [2,7,24]){
     const rise=(h[k-r]+h[k+r]+h[k-r*N]+h[k+r*N]-4*y)/(4*step*r)
     shade+=Math.max(-.11,Math.min(.44,rise))
    }
   }
   field[a+3]=Math.round(255*B.Scalar.Clamp(.91-shade*.43))
  }
 }
 const mat=new B.ShaderMaterial('range',scene,{
 vertexSource:`precision highp float;
 attribute vec3 position;
 uniform mat4 worldViewProjection;
 varying vec3 P;
 void main(){P=position;gl_Position=worldViewProjection*vec4(position,1.);}`,
 fragmentSource:`precision highp float;
 uniform vec3 eye;
 uniform sampler2D sat;
uniform sampler2D rock;
uniform sampler2D sky;
uniform sampler2D relief;
uniform sampler2D alpine;
 uniform float time;
 uniform float storm;
 uniform sampler2D noiseMap;
 float noise3(vec3 q){
  vec3 a=floor(q),b=fract(q);
  b=b*b*(3.-2.*b);
  vec2 uv=(a.xy+vec2(37.,17.)*a.z+b.xy+.5)/256.;
  vec2 r=texture2D(noiseMap,uv).rg;
  return mix(r.x,r.y,b.z);
 }
 float weather(vec3 p){
  p.x-=time*12.;
  vec3 q=p.xzy*vec3(.00037,.00037,.00072);
  return noise3(q)*.57+noise3(q*2.37)*.28+noise3(q*6.51)*.15;
 }
 vec3 atmosphere(vec3 rgb,vec3 ray,float dist,float shine){
  float base=4900.+storm*1740.,top=base+1720.+storm*1150.;
  float dy=abs(ray.y)<.0001?.0001:ray.y;
  float a=(base-eye.y)/dy,b=(top-eye.y)/dy;
  float entry=max(0.,min(a,b)),exitD=min(min(27000.,dist),max(a,b));
  float stride=(exitD-entry)/18.;
  vec3 radiance=vec3(0.);
  float trans=1.;
  if(stride>0.){
   for(int i=0;i<18;i++){
    vec3 p=eye+ray*(entry+(float(i)+.5)*stride);
    float h=(p.y-base)/(top-base);
    float density=weather(p)-.524+.155*storm-.89*(h-.5)*(h-.5);
    if(density>.0){
     float scatter=1.-exp(-density*stride*.008);
     vec3 tint=mix(vec3(.4,.49,.63),vec3(1.07,1.,.96),smoothstep(.06,.87,h));
     tint+=.24*pow(shine,8.);
     radiance+=trans*scatter*tint*(1.-storm*.27);
     trans*=1.-scatter;
     if(trans<.035)break;
    }
   }
  }
  return mix(radiance+rgb*trans,vec3(.56,.63,.72),storm*.62*(1.-exp(-dist*.00026)));
 }

 varying vec3 P;
 vec3 cliff(vec3 p,vec3 w){
  return texture2D(rock,p.zy).rgb*w.x+texture2D(rock,p.xz).rgb*w.y+texture2D(rock,p.xy).rgb*w.z;
 }
 vec3 iceMap(vec3 p,vec3 w){
  return texture2D(alpine,p.zy).rgb*w.x+texture2D(alpine,p.xz).rgb*w.y+texture2D(alpine,p.xy).rgb*w.z;
 }
 void main(){
 vec3 ray=normalize(P-eye),sun=normalize(vec3(-.45,.39,-1.));
 float d=length(P-eye),shine=max(0.,dot(sun,ray));
 vec3 haze=vec3(.84,.855,.9)+vec3(.23,.105,.035)*pow(shine,6.);
 if(length(P)>65000.){
  float y=max(.0,ray.y);
  vec2 coord=vec2(.5+atan(ray.x,ray.z)/6.283,.5-asin(y)/3.14159);
  vec3 cloud=texture2D(sky,coord).rgb;
  vec3 blue=mix(haze,vec3(.035,.219,.441),1.-exp(-y*5.6));
  float vapor=smoothstep(.018,.22,cloud.r-cloud.b*.61)*smoothstep(.04,.35,y);
  blue=mix(blue,vec3(.98,.90,.81),vapor*.38);
  gl_FragColor=vec4(atmosphere(blue+vec3(1.,.78,.47)*(pow(shine,48.)*.38+pow(shine,1300.)*.75+smoothstep(.99991,.99999,shine)),ray,d,shine),1.);return;
 }
 vec2 uv=vec2(P.x,-P.z)/81920.+.5;
 vec4 data=texture2D(relief,(uv*3072.+.5)/3073.);
 vec2 slope=(data.rg*255.-128.)/127.;
 vec3 n=normalize(vec3(slope.x,sqrt(max(.002,1.-dot(slope,slope))),slope.y));
 vec3 w=pow(abs(n),vec3(4.)); w/=dot(w,vec3(1.));
 vec3 photo=texture2D(sat,uv).rgb;
 vec3 coarse=cliff(P/1370.,w);
 vec3 fine=iceMap(P/386.,w);
 vec3 close=iceMap(P/58.,w);
 float fracture=coarse.r*.47+fine.g*.38+close.g*.15;
 float snow=smoothstep(.54,.815,photo.b*.42+n.y*.56+(fracture-.48)*.46+.065*smoothstep(5000.,7600.,P.y));
 float channel=abs(fract((P.x*.73+P.z*.47)/86.+coarse.g*1.75+fine.r*.45)-.5);
 float glacier=smoothstep(4650.,5450.,P.y)*(1.-smoothstep(6050.,6800.,P.y))*smoothstep(.79,.965,n.y)*snow;
 float crack=(1.-smoothstep(.008,.065,channel))*glacier*(1.-smoothstep(2100.,5600.,d));
 vec3 detail=normalize(n+(coarse-.5)*.58+(fine-.5)*.59+(close-.5)*.26);
 float lit=pow(max(0.,dot(detail,sun)),.78)*data.b;
 vec3 stone=mix(vec3(.16,.145,.155),vec3(.48,.44,.42),fracture)*(.58+.78*photo.r);
 vec3 ice=vec3(.96,.985,1.)*(.78+.15*fine.r+.12*close.r+.14*photo.b);
 vec3 color=mix(stone,ice,snow);
 color=mix(color,vec3(.068,.21,.34),crack*.91);
 color=mix(color,photo*.95+vec3(.065,.092,.045),1.-smoothstep(3600.,4900.,P.y));
 float shadow=smoothstep(.52,.69,weather(vec3(P.x,6010.,P.z)-vec3(.45,0.,1.)*max(0.,6010.-P.y)*2.56));
 lit*=(1.-.66*shadow*(1.-smoothstep(5200.,6500.,P.y)))*(1.-.61*storm)*(.93+.07*sin(time*.042));
 float forest=(1.-smoothstep(3100.,4000.,P.y))*(.75+.38*fracture);
 color=mix(color,vec3(.145,.204,.14)*(.48+.88*coarse.r+.62*fine.g),forest*.54);
 vec3 diffuse=vec3(.31,.443,.62)*(.63+.37*n.y)*data.a;
 color*=clamp(.96+.48*(fine.g-.5)+.25*(coarse.r-.5),.55,1.3);
 color*=diffuse+vec3(.97,.65,.37)*lit;
 color+=vec3(.035,.045,.065)*(1.-lit);
 // Shade the graded lake beds in the terrain pass so clouds occlude the water.
 float shore=min(length((P.xz-vec2(-20193.,-6083.))/vec2(320.,715.)),
                 length((P.xz-vec2(2422.,-13762.))/vec2(820.,315.)));
 if(shore<1.15){
  float edge=shore+.17*(coarse.b-.5)+.08*(fine.g-.5);
  vec3 water=mix(vec3(.042,.236,.29),vec3(.22,.53,.55),smoothstep(.15,.99,edge));
  water+=.055*fine.b+pow(1.-abs(ray.y),5.)*vec3(.26,.31,.38);
  color=mix(color,water,1.-smoothstep(.955,1.,edge));
 }
 float fog=1.-exp(-d*(.000018+.000036*clamp((7200.-P.y)/3100.,0.,1.)));
 float edge=max(abs(P.x),abs(P.z));
 fog=max(fog,smoothstep(38600.,40950.,edge));
 fog=max(fog,smoothstep(38000.,40950.,max(abs(P.x-eye.x),abs(P.z-eye.z))));
 vec3 air=mix(vec3(.48,.642,.82),haze,smoothstep(8000.,33000.,d));
 gl_FragColor=vec4(atmosphere(mix(color,mix(air,haze,smoothstep(38500.,40900.,edge)),fog),ray,d,shine),1.);
 }`},{attributes:['position'],uniforms:['worldViewProjection','eye','time','storm'],samplers:['sat','rock','sky','relief','alpine','noiseMap']})
 mat.backFaceCulling=false
 const noise=new Uint8Array(256*256*4)
 let seed=9821
 for(let i=0;i<noise.length;i+=4)noise[i]=(seed=seed*16807%2147483647)%256
 for(let i=0;i<65536;i++)noise[i*4+1]=noise[4*((i+17*256)&65280)+4*((i+37)&255)]
 mat.setTexture('noiseMap',B.RawTexture.CreateRGBATexture(noise,256,256,scene,false,false,B.Texture.BILINEAR_SAMPLINGMODE))
 const light=B.RawTexture.CreateRGBATexture(field,N,N,scene,true,false,B.Texture.TRILINEAR_SAMPLINGMODE)
 light.wrapU=light.wrapV=B.Texture.CLAMP_ADDRESSMODE
 mat.setTexture('relief',light)
 mat.setTexture('alpine',new B.Texture('../everestclimb/alpine.jpg',scene))
 const photo=new B.Texture('summits.webp',scene,false,false)
 photo.anisotropicFilteringLevel=8
 mat.setTexture('sat',photo)
 mat.setTexture('sky',new B.Texture('../everestclimb/sky.webp',scene,false,false))
 mat.setTexture('rock',new B.Texture('../everestclimb/gneiss.webp',scene))
 const sky=B.MeshBuilder.CreateSphere('sky',{diameter:180000,segments:28},scene)
 sky.metadata={order:1};sky.material=mat;sky.isPickable=false
 const cells=[]
 function tile(x,y,s){
  const m=new B.Mesh('ridge',scene),p=[],idx=[],w=192/s+1
  for(let j=y;j<=y+192;j+=s)for(let i=x;i<=x+192;i+=s){
   let k=p.length/3,b=j*N+i
   p.push((i-1536)*step,h[b],(1536-j)*step)
   if(i>x&&j>y)idx.push(k,k-1,k-w,k-1,k-1-w,k-w)
  }
  for(let [a,stride] of [[0,1],[w*w-w,1],[0,w],[w-1,w]]){
   for(let i=0;i<w;i++){
    const b=a+stride*i,k=p.length/3
    p.push(p[b*3],p[b*3+1]-600,p[b*3+2])
    if(i)idx.push(k,k-1,b,b,k-1,b-stride)
   }
  }
  m.setVerticesData('position',new Float32Array(p));m.setIndices(idx)
  m.material=mat;m.isPickable=false;m.freezeWorldMatrix()
  return m
 }
 for(let y=0;y<3072;y+=192)for(let x=0;x<3072;x+=192)cells.push({x,y})
 let last=V.Zero()
 scene.setRenderingOrder(0,(a,b)=>(a.getMesh().metadata?.order||0)-(b.getMesh().metadata?.order||0))
 function update(pos,s){
  mat.setFloat('time',s.clock).setFloat('storm',s.storm)
  mat.setVector3('eye',cam.position)
  if(V.DistanceSquared(pos,last)<250**2)return
  last.copyFrom(pos)
  for(const c of cells){
   const d=Math.hypot((c.x-1440)*step-pos.x,(1440-c.y)*step-pos.z)
   const s=d<7100?1:d<14500?2:d<26000?4:8
   if(c.s===s)continue
   c.mesh?.dispose();c.mesh=tile(c.x,c.y,s);c.s=s
  }
 }
 return {ground,update}
}
