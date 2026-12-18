const B=BABYLON,V=B.Vector3,{abs,sin,cos,max,min,exp,pow}=Math
export const clamp=(x,a=0,b=1)=>min(b,max(a,x))
export const end=620, line=z=>14*sin(z*.028)+3*sin(z*.071)+.48*sin(z*.19)
const ramp=(z,a,b)=>clamp((z-a)/(b-a))*(b-a)
// Vertical gain along the ridge. Steeper bands require front-pointing with the axe.
function profile(z){
 return .54*z+1.08*ramp(z,68,88)+.78*ramp(z,186,216)+.9*ramp(z,316,348)+1.42*ramp(z,492,518)+.54*ramp(z,548,570)-.54*ramp(z,612,620)-max(0,z-620)*1.9
}
const scale=449/profile(end)
export function ground(x,z){
 const d=x-line(z),u=abs(d),w=2.7+1.3*cos(z*.05)+4*exp(-z*z/160)+4*exp(-((z-end)**2)/160)
 const edge=max(0,u-w)
 return scale*profile(z)+.45*sin(z*.55)+.12*sin(z*1.6)+.075*cos(3*x+z)*sin(z*3)+.04*cos(7*z-2*x)
 -edge*(.83+.2*sin(z*.034)+.3*cos(.013*x+.021*z))-.052*u*u/(1+.11*u)
 +min(1,u*.27)*(.42*sin(x*1.6+z*.63)+.22*cos(2*x-z*1.4)+.1*sin(x*5+z*3))
}
function grid(scene,name,n,m,point,mat){
 const positions=[],indices=[],normals=[],mesh=new B.Mesh(name,scene)
 for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
  positions.push(...point(i,j))
  const k=j*(n+1)+i
  if(i&&j)indices.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
 }
 B.VertexData.ComputeNormals(positions,indices,normals)
 Object.assign(new B.VertexData(),{positions,indices,normals}).applyToMesh(mesh)
 mesh.material=mat;mesh.freezeWorldMatrix()
}
const vertexSource=`precision highp float;
attribute vec3 position,normal;
uniform mat4 worldViewProjection;
varying vec3 p,n;
void main(){p=position;n=normal;gl_Position=worldViewProjection*vec4(p,1.);}`
const fragmentSource=`precision highp float;
varying vec3 p,n;
uniform sampler2D snow,rock,sky;
uniform vec3 eye;
uniform float storm,mode;
void main(){
 vec3 v=p-eye;float dist=length(v);v/=dist;
 vec2 st=vec2(.5+atan(v.x,v.z)/6.283185,.5+asin(v.y)/3.14159);
 st.y=max(.504,st.y);
 vec3 air=mix(vec3(.68,.79,.90),texture2D(sky,st).rgb,smoothstep(-.15,.08,v.y));
 vec3 sun=normalize(vec3(-.81,.48,-.35));
 float glare=pow(max(0.,dot(v,normalize(vec3(.64,.39,.68)))),28.);
 air=mix(air*vec3(.8,.94,1.09),vec3(.65,.76,.87),storm*.82)+glare*vec3(.54,.35,.16)*(1.-storm);
 if(mode>1.5){gl_FragColor=vec4(air,1.);return;}
 vec3 N=normalize(n);if(N.y<0.)N=-N;
 float far=mode;
 vec2 uv=p.xz+vec2(.23,.47)*p.y;
 vec3 a=texture2D(snow,uv*mix(.43,.008,far)).rgb;
 vec3 b=texture2D(rock,vec2(p.x+.35*p.z,p.y-.24*p.z)*mix(.27,.008,far)).rgb;
 float field=texture2D(rock,uv*mix(.044,.0012,far)).b;
 float cover=smoothstep(.39,.59,N.y+.33*(field-.5)+.2*(b.b-.5)+.12*(a.b-.5)-far*.19);
 vec3 bump=mix(b,a,cover);
 vec2 tilt=(bump.rg-.5)*mix(1.25,.53,cover);
 N=normalize(N+vec3(tilt.x,0.,tilt.y));
 float light=max(0.,dot(N,sun));
 vec3 albedo=mix(vec3(.075,.078,.09)+b.b*.31,vec3(.76,.84,.96)*(.77+.32*a.b),cover);
 vec3 col=albedo*(vec3(.45,.59,.78)*(.72+.28*field)+vec3(1.06,.88,.63)*light*(1.-storm*.8));
 col+=cover*.22*pow(max(0.,dot(N,normalize(sun-v))),18.);
 float haze=1.-exp(-dist*(.000091+.005*storm*storm));
 col=mix(col,mix(vec3(.62,.76,.91),air,.54),haze);
 gl_FragColor=vec4(col,1.);}`
export async function world(scene){
 const tex=name=>new B.Texture(name+'.webp',scene,false,true,B.Texture.TRILINEAR_SAMPLINGMODE)
 const maps=[tex('snow_02'),tex('dark_rock'),tex('sky')]
 maps.forEach(t=>t.anisotropicFilteringLevel=2)
 const materials=[0,1,2].map(mode=>{
 const s=new B.ShaderMaterial('terrain'+mode,scene,{vertexSource,fragmentSource},{attributes:['position','normal'],uniforms:['worldViewProjection','eye','storm','mode'],samplers:['snow','rock','sky']})
 s.backFaceCulling=false;s.setFloat('mode',mode)
 ;['snow','rock','sky'].forEach((k,i)=>s.setTexture(k,maps[i]))
 return s})
 B.MeshBuilder.CreateSphere('sky',{diameter:62000,segments:32},scene).material=materials[2]
 const im=new Image();im.src='everest.png';await im.decode()
 const c=document.createElement('canvas');c.width=512;c.height=503
 const ctx=c.getContext('2d');ctx.drawImage(im,0,0)
 const data=ctx.getImageData(0,0,512,503).data
 grid(scene,'Khumbu',255,251,(i,j)=>{
  i*=2;j*=2
  const k=((502-j)*512+i)*4,x=(i-256)*67.5,z=(j-246)*67.5+620
  const r=Math.hypot(x,z-620)
  const h=data[k]*256+data[k+1]-32768-8400
  return [x,h-1000*exp(-r*r/1400000),z]
 },materials[1])
 for(let k=-1;k<17;k++)grid(scene,'ridge',96,120,(i,j)=>{
  const z=40*k+j/3,d=(i-48)/48,x=line(z)+d*8+d**11*480
  return [x,ground(x,z)-max(0,-z-5)**2*.83-max(0,z-628)**2*.74-max(0,abs(d)-.945)*26000,z]
 },materials[0])
 for(const m of scene.meshes)if(m.material?.name==="41424a"||m.material?.name==="939eb3")m.material=materials[0]
 return (pos,storm)=>materials.forEach(m=>m.setVector3('eye',pos).setFloat('storm',storm))
}
