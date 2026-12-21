const B=BABYLON,V=B.Vector3,N=2049
export const peaks=[["Everest",8849,2680,-4000],["Lhotse",8516,3360,-7040],["Makalu",8485,18720,-14800],["Cho Oyu",8188,-23400,7960],["Ama Dablam",6812,-3720,-18080],["Pumori",7161,-6960,-1000],["Nuptse",7861,-1120,-6400]]
export async function range(scene,cam){
 const resp=await fetch('height.bin')
 const buf=new Int8Array(await new Response(resp.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
 if(buf.length!==N*N*2)throw Error('Elevation data incomplete')
 const h=new Float32Array(N*N)
 for(let j=0;j<N;j++){
  let sum=0
  for(let i=0;i<N;i++){
   const k=j*N+i
   sum+=(buf[k]+256*buf[k+N*N])*2
   h[k]=sum+(j?h[k-N]:0)
  }
 }
 for(const [,alt,x,z] of peaks){
  const center=(1024-z/40)*N+1024+x/40,diff=alt-h[center]
  for(let a=-17;a<=17;a++)for(let b=-17;b<=17;b++)h[center+a*N+b]+=diff*Math.exp(-(a*a+b*b)/46)
 }
 function ground(x,z){
  const u=1024+x/40,v=1024-z/40,i=Math.floor(u),j=Math.floor(v),k=j*N+i,a=u-i,b=v-j
  return (h[k]*(1-a)+h[k+1]*a)*(1-b)+(h[k+N]*(1-a)+h[k+N+1]*a)*b
 }
 // Sweep from the south toward the north along the low sun's azimuth.
 // Store slope, sun visibility and local ambient occlusion at native DEM resolution.
 const field=new Uint8Array(N*N*4),horizon=new Float32Array(N)
 for(let j=N-1;j>=0;j--){
  for(let i=N-1;i>=0;i--){
   const k=j*N+i,y=h[k],a=4*k
   const ray=i ? horizon[i]*.55+horizon[i-1]*.45-40*.39 : 0
   horizon[i]=Math.max(y,ray)
   field[a+2]=Math.round(255*B.Scalar.Clamp(.78+(y-ray)/52))
   const dx=(h[k-1]||y)-(h[k+1]||y),dz=(h[k+N]||y)-(h[k-N]||y)
   const scale=127/Math.sqrt(dx*dx+dz*dz+6400)
   field[a]=128+dx*scale;field[a+1]=128+dz*scale
   let shade=0
   if(i>=24&&i<N-24&&j>=24&&j<N-24){
    for(const r of [2,7,24]){
     const rise=(h[k-r]+h[k+r]+h[k-r*N]+h[k+r*N]-4*y)/(160*r)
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
 uniform sampler2D sat,rock,sky,relief,alpine;
 varying vec3 P;
 vec3 triplanar(sampler2D tex,vec3 p,vec3 w){
  return texture2D(tex,p.zy).rgb*w.x+texture2D(tex,p.xz).rgb*w.y+texture2D(tex,p.xy).rgb*w.z;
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
  gl_FragColor=vec4(blue+vec3(1.,.78,.47)*(pow(shine,48.)*.38+pow(shine,1300.)*.75+smoothstep(.99991,.99999,shine)),1.);return;
 }
 vec2 uv=vec2(P.x,-P.z)/81920.+.5;
 vec4 data=texture2D(relief,(uv*2048.+.5)/2049.);
 vec2 slope=(data.rg*255.-128.)/127.;
 vec3 n=normalize(vec3(slope.x,sqrt(max(.002,1.-dot(slope,slope))),slope.y));
 vec3 w=pow(abs(n),vec3(4.)); w/=dot(w,vec3(1.));
 vec3 photo=texture2D(sat,uv).rgb;
 vec3 coarse=triplanar(rock,P/1370.,w);
 vec3 fine=triplanar(alpine,P/386.,w);
 vec3 close=triplanar(alpine,P/58.,w);
 float fracture=coarse.r*.47+fine.g*.38+close.g*.15;
 float snow=smoothstep(.54,.815,photo.b*.42+n.y*.56+(fracture-.48)*.46+.065*smoothstep(5000.,7600.,P.y));
 vec3 detail=normalize(n+(coarse-.5)*.58+(fine-.5)*.59+(close-.5)*.26);
 float lit=pow(max(0.,dot(detail,sun)),.78)*data.b;
 vec3 stone=mix(vec3(.16,.145,.155),vec3(.48,.44,.42),fracture)*(.58+.78*photo.r);
 vec3 ice=vec3(.96,.985,1.)*(.78+.15*fine.r+.12*close.r+.14*photo.b);
 vec3 color=mix(stone,ice,snow);
 vec3 diffuse=vec3(.31,.443,.62)*(.63+.37*n.y)*data.a;
 color*=clamp(.96+.48*(fine.g-.5)+.25*(coarse.r-.5),.55,1.3);
 color*=diffuse+vec3(.97,.65,.37)*lit;
 color+=vec3(.035,.045,.065)*(1.-lit);
 float fog=1.-exp(-d*(.000018+.000036*clamp((7200.-P.y)/3100.,0.,1.)));
 fog=max(fog,smoothstep(30000.,41000.,max(abs(P.x),abs(P.z))));
 vec3 air=mix(vec3(.48,.642,.82),haze,smoothstep(8000.,33000.,d));
 gl_FragColor=vec4(mix(color,mix(air,haze,smoothstep(30000.,40500.,max(abs(P.x),abs(P.z)))),fog),1.);
 }`},{attributes:['position'],uniforms:['worldViewProjection','eye'],samplers:['sat','rock','sky','relief','alpine']})
 mat.backFaceCulling=false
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
 sky.material=mat;sky.isPickable=false
 const cells=[]
 function tile(x,y,s){
  const m=new B.Mesh('ridge',scene),p=[],idx=[],w=128/s+1
  for(let j=y;j<=y+128;j+=s)for(let i=x;i<=x+128;i+=s){
   let k=p.length/3,b=j*N+i
   p.push((i-1024)*40,h[b],(1024-j)*40)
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
 for(let y=0;y<2048;y+=128)for(let x=0;x<2048;x+=128)cells.push({x,y})
 let last=V.Zero()
 function update(pos){
  mat.setVector3('eye',cam.position)
  if(V.DistanceSquared(pos,last)<250**2)return
  last.copyFrom(pos)
  for(const c of cells){
   const d=Math.hypot((c.x-960)*40-pos.x,(960-c.y)*40-pos.z)
   const s=d<9000?1:d<17000?2:d<29000?4:8
   if(c.s===s)continue
   c.mesh?.dispose();c.mesh=tile(c.x,c.y,s);c.s=s
  }
 }
 return {ground,update}
}
