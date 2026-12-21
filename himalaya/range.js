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
 const mat=new B.ShaderMaterial('range',scene,{
 vertexSource:`precision highp float;
 attribute vec3 position,normal;
 uniform mat4 worldViewProjection;
 varying vec3 P,N;
 void main(){P=position;N=normal;gl_Position=worldViewProjection*vec4(position,1.);}`,
 fragmentSource:`precision highp float;
 uniform vec3 eye;
 uniform sampler2D sat,rock,sky;
 varying vec3 P,N;
 void main(){
 vec3 ray=normalize(P-eye),sun=normalize(vec3(.72,.74,-.55));
 float d=length(P-eye),shine=max(0.,dot(sun,ray));
 vec3 haze=vec3(.72,.816,.91)+vec3(.23,.14,.065)*pow(shine,6.);
 if(length(P)>65000.){
  float y=max(.0,ray.y);
  vec2 coord=vec2(.5+atan(ray.x,ray.z)/6.283,.5-asin(y)/3.14159);
  vec3 cloud=texture2D(sky,coord).rgb;
  vec3 blue=mix(haze,vec3(.065,.244,.49),1.-exp(-y*4.8));
  blue+=vec3(.18,.18,.17)*smoothstep(.53,.81,cloud.r)*smoothstep(.01,.21,y);
  gl_FragColor=vec4(blue+pow(shine,180.)*.72+pow(shine,4000.),1.);return;
 }
 vec2 uv=vec2(P.x,-P.z)/81920.+.5;
 vec3 n=normalize(N),photo=texture2D(sat,uv).rgb;
 vec2 st=P.xz+vec2(.42,.78)*P.y;
 vec3 fine=texture2D(rock,st/155.).rgb;
 vec3 coarse=texture2D(rock,st/710.).rgb;
 float snow=smoothstep(.39,.92,photo.b*.76+.16*n.y+.19*coarse.r+.09*fine.g);
 vec3 detail=normalize(n+(fine-.5)*.35+(coarse-.5)*.39);
 float diffuse=max(0.,dot(detail,sun));
 vec3 stone=photo*vec3(.79,.82,.87)+vec3(.076,.10,.14);
 vec3 ice=mix(vec3(.48,.63,.8),vec3(1.03,1.01,.97),diffuse);
 vec3 col=mix(stone*(.32+.68*diffuse),ice,snow);
 col*=.74+.27*coarse.r+.2*fine.g;
 col+=vec3(.02,.04,.07)*(1.-diffuse);
 float fog=1.-exp(-d*(.000025+.000014*clamp((7200.-P.y)/3000.,0.,1.)));
 fog=max(fog,smoothstep(30000.,41000.,max(abs(P.x),abs(P.z))));
 gl_FragColor=vec4(mix(col,haze,fog),1.);
 }`},{attributes:['position','normal'],uniforms:['worldViewProjection','eye'],samplers:['sat','rock','sky']})
 mat.backFaceCulling=false
 const photo=new B.Texture('summits.webp',scene,false,false)
 photo.anisotropicFilteringLevel=8
 mat.setTexture('sat',photo)
 mat.setTexture('sky',new B.Texture('../everestclimb/sky.webp',scene,false,false))
 mat.setTexture('rock',new B.Texture('../everestclimb/gneiss-hr.webp',scene))
 const sky=B.MeshBuilder.CreateSphere('sky',{diameter:180000,segments:28},scene)
 sky.material=mat;sky.isPickable=false
 const cells=[]
 function tile(x,y,s){
  const m=new B.Mesh('ridge',scene),p=[],n=[],idx=[],w=128/s+1
  for(let j=y;j<=y+128;j+=s)for(let i=x;i<=x+128;i+=s){
   let k=p.length/3,b=j*N+i
   p.push((i-1024)*40,h[b],(1024-j)*40)
   n.push((h[b-1]||h[b])-(h[b+1]||h[b]),80,(h[b+N]||h[b])-(h[b-N]||h[b]))
   if(i>x&&j>y)idx.push(k,k-1,k-w,k-1,k-1-w,k-w)
  }
  for(let [a,stride] of [[0,1],[w*w-w,1],[0,w],[w-1,w]]){
   for(let i=0;i<w;i++){
    const b=a+stride*i,k=p.length/3
    p.push(p[b*3],p[b*3+1]-600,p[b*3+2]);n.push(0,80,0)
    if(i)idx.push(k,k-1,b,b,k-1,b-stride)
   }
  }
  m.setVerticesData('position',new Float32Array(p));m.setVerticesData('normal',new Float32Array(n));m.setIndices(idx)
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
