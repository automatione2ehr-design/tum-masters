import {lighting} from './light.js'
import {clamp} from './route.js'
const B=BABYLON,V=B.Vector3,M=B.MeshBuilder,{sin,cos,abs,min,max}=Math
const cache=new Map()
function data(url){
 if(!cache.has(url))cache.set(url,fetch(url).then(r=>{if(!r.ok)throw Error(url);return r.arrayBuffer()}))
 return cache.get(url)
}
async function relief(){
 const im=new Image();im.src='relief.png';await im.decode()
 const c=document.createElement('canvas');c.width=c.height=1024
 const g=c.getContext('2d');g.drawImage(im,0,0)
 const d=g.getImageData(0,0,1024,1024).data
 return (e,n)=>{
  const p=4*(clamp(Math.round(529-n/33.75),0,1023)*1024+clamp(Math.round(516+e/33.75),0,1023))
  return 256*d[p]+d[p+1]
 }
}
function mesh(scene,name,positions,indices,material){
 const normals=[],m=new B.Mesh(name,scene)
 B.VertexData.ComputeNormals(positions,indices,normals)
 Object.assign(new B.VertexData(),{positions,indices,normals}).applyToMesh(m)
 m.material=material;return m
}
function grid(scene,name,n,m,point,mat,cut){
 const pos=[],idx=[]
 for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
  pos.push(...point(i,j))
  const k=j*(n+1)+i
  if(i&&j&&!cut?.(i,j))idx.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
 }
 return mesh(scene,name,pos,idx,mat)
}
function scan(scene,buffer,name,mat){
 const count=new Uint16Array(buffer,0,1)[0]
 const p=Array.from(new Int16Array(buffer,2,count*3),x=>x/60000)
 const idx=Array.from(new Uint16Array(buffer,2+count*6))
 return mesh(scene,name,p,idx,mat)
}
// Integrate the local horizon in eight directions for a contact-occlusion
// atlas. Use two radii so small wind lips and deep gullies both read.
function ambient(scene,r){
 const w=256,h=1024,buf=new Uint8Array(w*h*4)
 const field=new Float32Array(w*h)
 for(let i=0;i<w*h;i++)field[i]=r.ground((i%w-128)*.25,(i>>8)*.25-8)
 const directions=[1,w,w+1,w-1]
 for(let i=0;i<w*h;i++){
  let ao=0
  if(i%w>8&&i%w<247&&i>9*w&&i<w*(h-9)){
   for(const d of directions){
    const curvature=(stride)=>Math.atan((field[i+stride*d]-field[i])*4/stride)+Math.atan((field[i-stride*d]-field[i])*4/stride)
    ao+=max(0,curvature(2),curvature(8))
   }
  }
  buf[i*4]=255*clamp(1-ao*.135,.48,1);buf[i*4+3]=255
 }
 const atlas=B.RawTexture.CreateRGBATexture(buf,w,h,scene,true,false,B.Texture.TRILINEAR_SAMPLINGMODE)
 atlas.wrapU=atlas.wrapV=B.Texture.CLAMP_ADDRESSMODE
 return atlas
}
function textures(scene,r){
 const result={ambientMap:ambient(scene,r)}
 for(const [id,file] of Object.entries({snow:'firn',rock:'gneiss',glacier:'glacier',snowHR:'firn-hr',rockHR:'gneiss-hr',iceHR:'glacier-hr',sky:'sky'})){
  const t=new B.Texture(file+'.webp',scene,false,true,B.Texture.TRILINEAR_SAMPLINGMODE)
  t.anisotropicFilteringLevel=4;result[id]=t
 }
 const bytes=new Uint8Array(256*256*4)
 for(let i=0;i<65536;i++)bytes[i*4]=Math.floor(Math.random()*256)
 for(let i=0;i<65536;i++)bytes[4*i+1]=bytes[4*(((i+37)&255)+(((i>>8)+17)&255)*256)]
 result.cloudNoise=B.RawTexture.CreateRGBATexture(bytes,256,256,scene,false,false,B.Texture.BILINEAR_SAMPLINGMODE)
 result.cloudNoise.wrapU=result.cloudNoise.wrapV=B.Texture.WRAP_ADDRESSMODE
 return result
}
export async function build(scene,r){
 const {line,ground,height,gap,spans,id,end}=r
 const gfx=lighting(scene,r,textures(scene,r))
 const [dem,rock,wall]=await Promise.all([relief(),data('stone.bin'),data('cliff.bin')])
 const [snow,far,sky,ice]=gfx.mats
 const dome=M.CreateSphere('sky',{diameter:62000,segments:28},scene)
 dome.material=sky;dome.infiniteDistance=true
 // Rotate the DEM into each chapter's walking direction. Carve out the
 // low-resolution centre where the traversable glacier takes its place.
 const co=cos(r.bearing),si=sin(r.bearing)
 const coord=k=>{const a=abs(k);return Math.sign(k)*33.75*(a+max(0,a-100)**2*.025)}
 const land=grid(scene,'Himalaya',404,404,(i,j)=>{
  const x=coord(i-202),z=coord(j-202),d=Math.hypot(x,z-end*.5)
  const elevation=dem(r.east+x*co+z*si,r.north+z*co-x*si)-r.alt
  const blend=clamp((d-168)/610)
  return [x,min(elevation,-105+height(clamp(z,0,end)))* (1-blend)+elevation*blend-160*(1-blend),z]
 },far)
 const casters=[],floor=[]
 let seed=id*110+53
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 for(let k=-20;k<=end;k+=20){
  const strip=grid(scene,'pitch',112,80,(i,j)=>{
   const z=k+j*.25,q=(i-56)/56,d=q*7+q**9*392
   const x=line(z)+d
   const lip=max(0,-z-6,z-end-6)
   const y=ground(x,z)-lip**2*1.64-max(0,abs(d)-145)*1.67
   return [x,y,z]
  },snow,(i,j)=>!!gap(k+(j-.5)*.25))
  casters.push(strip)
  if(k<end)floor.push(strip)
 }
 // Aprons slope away below the near terrain to hide the transition to the DEM.
 for(const dir of [-1,1]){
  const z0=dir<0?-20:end+20
  grid(scene,'apron',80,16,(i,j)=>{
   const x=(i-40)*12,z=z0+dir*j*21
   return [x,height(dir<0?0:end)-210-j*15-abs(x)*.26,z]
  },snow)
 }
 const stone=scan(scene,rock,'boulder',snow),cliff=scan(scene,wall,'outcrop',snow)
 const batches=new Map()
 function place(template,x,y,z,sx,sy,sz,yaw,mat,tilt=0){
  const m=template.clone('scan')
  m.material=mat;m.position.set(x,y,z);m.scaling.set(sx,sy,sz);m.rotation.set(tilt,yaw,rand()*.22-.11)
  if(!batches.has(mat))batches.set(mat,[])
  batches.get(mat).push(m)
 }
 for(let i=0;i<198;i++){
  const z=rand()*(end+16)-6,d=(rand()<.5?-1:1)*(3.85+rand()**2*37)
  if(gap(z)||(id===0&&z<26))continue
  const x=line(z)+d,s=.27+rand()**3*(id===2?1.05:3.8)
  place(stone,x,ground(x,z)-s*.08,z,s*1.35,s*.85,s,rand()*6,id===1||id===3?ice:snow)
 }
 for(let i=0;i<32;i++){
  const z=rand()*end,side=i%2?-1:1
  const x=line(z)+side*((id===1?10:22)+rand()*44)
  const h=(id===1?9:3)+rand()*(id===1?7:8)
  place(cliff,x,ground(x,z)+h*(id<4?.22:-.3),z,14+rand()*28,h,9,1.24+rand()*.65,id===1||id===3?ice:snow)
 }
 for(const [a,b] of spans){
  for(const z of [a,b]){
   const edge=grid(scene,'crevasse',70,16,(i,j)=>{
    const x=line(z)+(i-35)*.9
    return [x,ground(x,z)-j*1.65,z+min(1,j*.28)*(.7*sin(i*.44+j*.2)+.2*sin(i*6+j))]
   },ice)
   casters.push(edge)
  }
  const chasm=M.CreateBox('blue depths',{width:100,height:1,depth:b-a+5},scene)
  chasm.position.set(0,height(a)-25,(a+b)*.5)
  const dark=new B.StandardMaterial('blue',scene);dark.diffuseColor=B.Color3.FromHexString('#092037');chasm.material=dark
 }
 for(const list of batches.values()){
  while(list.length)casters.push(B.Mesh.MergeMeshes(list.splice(0,24),true,true))
 }
 stone.dispose();cliff.dispose()
 return {gfx,casters,floor,land}
}
