import {streamMaps,simplify,tileRelief} from './detail.js?v=24'
import {constrained} from './profile.js?v=24'
import {snowpack} from './snow.js?v=24'
import {lighting} from './light.js?v=24'
import {clamp} from './route.js?v=24'
const B=BABYLON,V=B.Vector3,M=B.MeshBuilder,{sin,cos,abs,min,max,floor}=Math
const cache=new Map()
function data(url){
 if(!cache.has(url))cache.set(url,fetch(url).then(r=>{if(!r.ok)throw Error(url);return r.arrayBuffer()}))
 return cache.get(url)
}
let cachedDEM
async function relief(){
 if(cachedDEM)return cachedDEM
 const im=new Image()
 im.src='himalaya.png'
 try{await im.decode()}catch{im.src='relief.png';await im.decode()}
 const w=im.width,rows=im.height,legacy=w===1024
 const c=document.createElement('canvas');c.width=w;c.height=rows
 const g=c.getContext('2d');g.drawImage(im,0,0)
 const d=g.getImageData(0,0,w,rows).data
 return cachedDEM=(e,n)=>{
  const x=clamp(legacy?516+e/33.75:640+e/27.32,0,w-1.01),y=clamp(legacy?529-n/33.75:576-n/30.78,0,rows-1.01)
  const i=4*((y|0)*w+(x|0)),tx=x%1,ty=y%1
  const h=p=>256*d[p]+d[p+1]
  return (1-ty)*((1-tx)*h(i)+tx*h(i+4))+ty*((1-tx)*h(i+4*w)+tx*h(i+4*w+4))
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
function scan(buffer){
 const count=new Uint16Array(buffer,0,1)[0]
 const p=Array.from(new Int16Array(buffer,2,count*3),x=>x/60000)
 const idx=Array.from(new Uint16Array(buffer,2+count*6))
 return {vertices:p,indices:idx}
}
// Integrate the local horizon in eight directions for a contact-occlusion
// atlas. Use two radii so small wind lips and deep gullies both read.
function ambient(scene,r){
 const w=384,h=1024,buf=new Uint8Array(w*h*4)
 const field=new Float32Array(w*h)
 for(let i=0;i<w*h;i++)field[i]=r.ground((i%w-w/2)*.25,floor(i/w)*.25-8)
 const directions=[1,w,w+1,w-1]
 for(let i=0;i<w*h;i++){
  let ao=0
  if(i%w>8&&i%w<w-9&&i>9*w&&i<w*(h-9)){
   for(const d of directions){
    const curvature=(stride)=>Math.atan((field[i+stride*d]-field[i])*4/stride)+Math.atan((field[i-stride*d]-field[i])*4/stride)
    ao+=max(0,curvature(2),curvature(8))
   }
  }
  buf[i*4]=255*clamp(1-ao*.135,.48,1);buf[i*4+3]=255
  // Compacted trail, in world space, independent of mesh UV seams.
  const dist=abs((i%w-w/2)*.25-r.line(floor(i/w)*.25-8)+.47)
  buf[i*4+1]=255*clamp((1.12-dist)/.79)
 }
 const atlas=B.RawTexture.CreateRGBATexture(buf,w,h,scene,true,false,B.Texture.TRILINEAR_SAMPLINGMODE)
 atlas.wrapU=atlas.wrapV=B.Texture.CLAMP_ADDRESSMODE
 return atlas
}
function textures(scene,r){
 const result={ambientMap:ambient(scene,r)}
 for(const [id,file] of Object.entries({snow:'firn',rock:'gneiss',glacier:'glacier',snowHR:'firn-hr',rockHR:'gneiss-hr',iceHR:'glacier-hr'})){
  const preview=['snow','rock','glacier'].includes(id)
  const t=new B.Texture(file+(preview?'-start':'')+'.webp',scene,false,true,B.Texture.TRILINEAR_SAMPLINGMODE)
  t.anisotropicFilteringLevel=constrained(scene.getEngine())?1:id.endsWith("HR")?4:8;result[id]=t
 }
 let seed=997
 const bytes=new Uint8Array(256*256*4)
 for(let i=0;i<65536;i++)bytes[i*4]=(seed=Math.imul(seed,1664525)+1013904223>>>0)>>>24
 for(let i=0;i<65536;i++)bytes[4*i+1]=bytes[4*(((i+37)&255)+(((i>>8)+17)&255)*256)]
 result.cloudNoise=B.RawTexture.CreateRGBATexture(bytes,256,256,scene,false,false,B.Texture.BILINEAR_SAMPLINGMODE)
 result.cloudNoise.wrapU=result.cloudNoise.wrapV=B.Texture.WRAP_ADDRESSMODE
 return result
}
export async function build(scene,r,progress=()=>{},repaint=()=>{}){
 progress(38,"Loading elevation and rock scans")
 const {line,ground,height,gap,spans,id,end}=r
 const pack=snowpack(scene,r),maps=textures(scene,r)
 const gfx=lighting(scene,r,{...maps,powder:maps.snowHR,compaction:pack.map})
 // Once terrain is visible, stream the shared 20 m Sentinel mosaic.
 // Start with a valid sampler even when the optional photo is unavailable.
 const ridge=gfx.mats[1]
 ridge.setTexture('satellite',maps.snow).setFloat('survey',0)
 scene.onAfterRenderObservable.addOnce(()=>{
  // Replace the small startup maps in place without holding the first
  // frame for 4K downloads. A failed upgrade leaves the preview intact.
  streamMaps(scene,gfx.mats,maps,repaint)
  const sat=new B.Texture('../flightsimulator/summits.webp',scene,false,false,B.Texture.TRILINEAR_SAMPLINGMODE,()=>{
   if(!scene.isDisposed)ridge.setTexture('satellite',sat).setFloat('survey',1)
  },()=>console.warn('Using elevation-only ridge shading'))
 })
 let loaded=0
 const [dem,rock,wall,small,slab,outcrop]=await Promise.all([relief(),data('stone.bin'),data('cliff.bin'),data('shale.bin'),data('rock_09.bin').catch(()=>data('stone.bin')),data('rock_face_02.bin').catch(()=>data('cliff.bin'))].map(async task=>{
  const result=await task
  progress(38+2*(++loaded),'Loading mountain data · '+loaded+' / 6')
  return result
 }))
 progress(52,'Building the Himalayan skyline')
 await new Promise(requestAnimationFrame)
 const [snow,far,sky,ice,blue]=gfx.mats
 const dome=M.CreateSphere('sky',{diameter:62000,segments:28},scene)
 dome.metadata={layer:3};dome.material=sky;dome.infiniteDistance=true
 // Rotate the DEM into each chapter's walking direction. Carve out the
 // low-resolution centre where the traversable glacier takes its place.
 // Stream high-frequency displacement after the first visible frame.
 if(!constrained(scene.getEngine())){
  scene.onAfterRenderObservable.addOnce(()=>{
   const high=new B.Texture('alpine.jpg',scene,false,true,B.Texture.TRILINEAR_SAMPLINGMODE,()=>{
    if(!scene.isDisposed)for(const m of gfx.mats)m.setTexture('powder',high).setFloat('scans',1)
   })
   high.anisotropicFilteringLevel=8
  })
 }
 const co=cos(r.bearing),si=sin(r.bearing)
 const coord=k=>{const a=abs(k);return Math.sign(k)*27.4*(a+max(0,a-94)**2*.033)}
 // The distant landscape is outside the two live shadow cascades. Trace
 // the DEM toward the sun to recover the relief of distant spurs and bowls.
 // Preserve surveyed elevations at the large scale and break up smooth
 // interpolated faces with smaller wind gullies on steep gradients.
 const photoUV=new Float32Array(405*405*2)
 const reliefLight=new Float32Array(405*405)
 const sunDir=new V(-.73,.43+.17*sin(id*.32),.26).normalize()
 const eastDir=sunDir.x*co+sunDir.z*si,northDir=sunDir.z*co-sunDir.x*si
 const land=grid(scene,'Himalaya',404,404,(i,j)=>{
  const x=coord(i-202),z=coord(j-202),d=Math.hypot(x,z-end*.5)
  const e=r.east+x*co+z*si,north=r.north+z*co-x*si
  // Flight scene origin is 2680 m west, 4000 m north of Everest.
  const index=2*(i+405*j)
  photoUV[index]=.5+(e+2680)/81920
  photoUV[index+1]=.5+(4000-north)/81920
  const base=dem(e,north)-r.alt
  const de=dem(e+34,north)-dem(e-34,north)
  const dn=dem(e,north+34)-dem(e,north-34)
  const steep=clamp(Math.hypot(de,dn)/80)
  const folds=sin(e*.029+north*.017+1.3*sin(north*.013))+.54*sin(north*.047-e*.037)
  const elevation=base-steep*steep*abs(folds)*14
  let horizon=0
  for(let t=56;t<4400;t*=1.46){
   const obstruction=dem(e+t*eastDir,north+t*northDir)-r.alt-base-t*sunDir.y
   horizon=max(horizon,obstruction/(t*.12+12))
   if(horizon>=1)break
  }
  reliefLight[i+405*j]=1-clamp(horizon)
  const blend=clamp((d-168)/610)
  return [x,min(elevation,-105+height(clamp(z,0,end)))* (1-blend)+elevation*blend-160*(1-blend),z]
 },far)
 land.setVerticesData('photoUV',photoUV,false,2)
 land.metadata={layer:2}
 tileRelief(land,404)
 land.setVerticesData("sunlit",reliefLight,false,1)
 progress(59,"Shaping the climbing route")
 await new Promise(requestAnimationFrame)
 const casters=[],floor=[]
 let seed=id*110+53
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 // Columns are dense along the route, half a metre apart across the walkable
 // width and long beyond it.
 const COLS=192,column=i=>{
  const k=abs(i-96),d=k<22?.05*k+.0085*k*k:5.21+(k-22)*.52
  return Math.sign(i-96)*(d+max(0,k-80)**3*.087)
 }
 for(let k=-20;k<=end;k+=20){
  // Tighten the grid around the route to resolve individual crampon dents.
  const strip=grid(scene,'pitch',COLS,160,(i,j)=>{
   const z=k+j*.125,d=column(i)
   const x=line(z)+d
   const lip=max(0,-z-6,z-end-6)
   const y=ground(x,z)-lip**2*1.64-max(0,abs(d)-145)*1.67
   return [x,y,z]
  },snow,(i,j)=>!!gap(k+(j-.5)*.125))
  // Keep the full contact mesh in Havok and simplify distant pitches for rendering.
  strip.metadata={layer:-1}
  const mid=simplify(scene,strip,2,gap,k,COLS),low=simplify(scene,strip,8,gap,k,COLS)
  strip.addLODLevel(20,mid);strip.addLODLevel(54,low)
  // The bounds include cliffs hundreds of metres below the trail. Measure
  // camera distance to the route centre instead of that bounding sphere.
  // The camera may be far to the side of it, so compare along the route.
  const ref={centerWorld:new V(0,0,k+10)},rise=z=>height(clamp(z,0,end))
  const pick=strip.getLOD.bind(strip)
  strip.getLOD=camera=>{const {x,y,z}=camera.globalPosition;ref.centerWorld.set(x,y+rise(k+10)-rise(z),k+10);return pick(camera,ref)}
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
 // Bake short-range occlusion below props without darkening their tops.
 const contacts=new Uint8Array(768*1024*4)
 function contact(x,z,rx,rz,strength){
  const cx=384+x*8,cz=(z+8)*4
  const w=rx*10,h=rz*5
  for(let y=max(0,Math.floor(cz-h));y<=min(1023,cz+h);y++)
   for(let i=max(0,Math.floor(cx-w));i<=min(767,cx+w);i++){
    const k=4*(y*768+i),q=((i-cx)/w)**2+((y-cz)/h)**2
    contacts[k]=max(contacts[k],strength*255*clamp(1-q)**1.4)
   }
 }
 const stone=scan(rock),cliff=scan(wall)
 const chip=scan(small),block=scan(slab),crag=scan(outcrop)
 const batches=new Map(),rubble=new Map()
 function place(template,x,y,z,sx,sy,sz,yaw,mat,tilt=0){
  const rotation=B.Quaternion.RotationYawPitchRoll(yaw,tilt,rand()*.22-.11)
  const matrix=B.Matrix.Compose(new V(sx,sy,sz),rotation,new V(x,y,z))
  if(template===chip){
   const cell=Math.floor(z/32)
   if(!rubble.has(cell))rubble.set(cell,{mat,transforms:[]})
   rubble.get(cell).transforms.push(...matrix.m)
   return
  }
  const m={template,matrix,z}
  if(!batches.has(mat))batches.set(mat,[])
  batches.get(mat).push(m)
 }
 // Height for a scan whose whole footprint has to sit in the snow. On a slope
 // that is set by the lowest corner. Returns nothing if it would be buried.
 function seat(x,z,sx,h,sz,yaw,show){
  const c=cos(yaw),q=sin(yaw);let low=Infinity
  for(const i of [-.5,0,.5])for(const j of [-.5,0,.5]){
   const a=i*sx,b=j*sz;low=min(low,ground(x+a*c+b*q,z-a*q+b*c))
  }
  const y=min(low+h*.5-h*.12,ground(x,z)+h*show)
  return y+h*.32>ground(x,z)?y:undefined
 }
 for(let i=0;i<198;i++){
  const z=rand()*(end+16)-6,d=(rand()<.5?-1:1)*(3.85+rand()**2*37)
  if(gap(z)||(id===0&&z<26))continue
  if(id===7&&z>end-24)continue
  const x=line(z)+d,s=.27+rand()**3*(id===2?1.05:3.8)
  contact(x,z,s*.87,s*.72,.9)
  const spin=rand()*6,y=seat(x,z,s*1.35,s*.85,s,spin,-.09)
  if(abs(d)-s*.76<1.75||y===undefined)continue
  place(i%3?stone:block,x,y,z,s*1.35,s*.85,s,spin,id===1||id===3?ice:snow)
  if(s>.45)r.block(x,z,s*.66,s*.49,spin,y+s*.42)
 }
 // Broken talus clusters along the edge of the route.
 for(let i=0;i<50;i++){
  const z0=rand()*end,x0=(rand()<.5?-1:1)*(1.55+rand()*7)
  for(let j=0;j<5;j++){
   const z=z0+rand()*1.6,x=line(z)+x0+rand()-.5,s=.055+.31*rand()**2
   if(gap(z)||abs(x-line(z))<1.24)continue
   const y=ground(x,z)
   place(chip,x,y-.045*s,z,s*1.6,s*.68,s,rand()*6,id===1||id===3?ice:snow)
   contact(x,z,s,s*.8,.84)
  }
 }
 for(let i=0;i<32;i++){
  const z=rand()*end,side=i%2?-1:1
  const x=line(z)+side*(r.reach(z)+8+rand()*40)
  if(id===7&&z>end-46)continue
  const h=(id===1?5:3)+rand()*(id===1?4:8)
  const long=9+rand()*(id>4?7:20),spin=1.24+rand()*.65,y=seat(x,z,long,h,9,spin,id<4?.06:-.3)
  if(y===undefined)continue
  place(i%3?cliff:crag,x,y,z,long,h,9,spin,id===1||id===3?ice:snow)
 }
 // Broken fins of ice flank the crossings. Keep the ladder approaches free.
 if(id===1)for(let j=0;j<62;j++){
  const z=rand()*end,d=(j%2?1:-1)*(6.2+16*rand())
  if(gap(z)||gap(z-2)||gap(z+2))continue
  const x=line(z)+d,h=2+rand()**2*13,y=ground(x,z)
  const sx=3+rand()*4,sz=3+rand()*3,spin=rand()*.8
  const base=seat(x,z,sx,h,sz,spin,.18)
  if(abs(d)-sx*.55<2.2||base===undefined)continue
  place(cliff,x,base,z,sx,h,sz,spin,ice,.24*(rand()-.5))
  r.block(x,z,sx*.5,sz*.5,spin,y+h*.6)
  contact(x,z,3,2,.94)
 }
 for(const [a,b] of spans){
  for(const z of [a,b]){
   const depths=[]
   const edge=grid(scene,'crevasse',180,36,(i,j)=>{
    const x=line(z)+(i-90)*.36*(1+(max(0,abs(i-90)-60)/30)**2*3.6),t=j/36
    const depth=26*t**1.72
    const offset=.36*sin(x*2.2+depth*.24)+.14*sin(x*4.8-depth*.61)+.06*sin(x*14+depth)
    const notch=.5+.5*sin(x*1.8-depth*.6+sin(x*3.4))
    const lip=min(1,depth*3.6)
    depths.push(depth)
    return [x,ground(x,z)-depth+.05*lip*sin(i*3+j),z+(a===z?1:-1)*lip*(offset+.5*notch-.28)]
   },blue)
   edge.setVerticesData('iceDepth',new Float32Array(depths),false,1)
   casters.push(edge)
  }
  const chasm=M.CreateBox('blue depths',{width:300,height:1,depth:b-a+5},scene)
  chasm.position.set(0,height(a)-25,(a+b)*.5)
  const dark=new B.StandardMaterial('blue',scene);dark.diffuseColor=B.Color3.FromHexString('#092037');dark.specularColor=B.Color3.Black();chasm.material=dark
 }
 // Share one vertex buffer per spatial cell and submit per-rock matrices.
 for(const {mat,transforms} of rubble.values()){
  const stones=mesh(scene,'scree',chip.vertices,chip.indices,mat)
  stones.thinInstanceSetBuffer('matrix',new Float32Array(transforms),16,true)
  stones.addLODLevel(54,null)
  casters.push(stones)
 }
 for(const [material,list] of batches){
  list.sort((a,b)=>a.z-b.z)
  while(list.length){
   // Never let a merge offset the shared indices of another scan instance.
   const positions=[],indices=[],v=V.Zero()
   for(const {template,matrix} of list.splice(0,16)){
    const base=positions.length/3,p=template.vertices
    for(let i=0;i<p.length;i+=3){
     V.TransformCoordinatesFromFloatsToRef(p[i],p[i+1],p[i+2],matrix,v)
     positions.push(v.x,v.y,v.z)
    }
    for(const index of template.indices)indices.push(base+index)
   }
   const batch=mesh(scene,'scan_merged',positions,indices,material)
   // Distant rubble and ice blocks cost far more fragments than the glacier.
   batch.addLODLevel(constrained(scene.getEngine())?65:178,null)
   if(!constrained(scene.getEngine())&&scene.getEngine().getCaps().supportOcclusionQuery){
    batch.occlusionType=B.AbstractMesh.OCCLUSION_TYPE_OPTIMISTIC
    batch.occlusionRetryCount=2
   }
   casters.push(batch)
  }
 }

 // Stream wind crust and angular rubble in 12 m cells around the climber.
 // Their physical scale stays below boot clearance. Never fill a ladder span.
 const cells=new Map()
 let previous=null
 function stream(zEye){
  const center=Math.floor(zEye/12)
  if(center===previous)return
  previous=center
  for(const [key,m] of cells)if(Math.abs(key-center)>2){m.dispose();cells.delete(key)}
  for(let key=center-2;key<=center+2;key++){
   if(cells.has(key)||key<0||key*12>end)continue
   let state=(id+7)*5183+key
   const next=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
   const pos=[],idx=[]
   for(let j=0;j<260;j++){
    const z=12*(key+next()),d=(next()<.5?-1:1)*(.92+next()**1.8*(r.reach(z)-1)),x=line(z)+d
    if(gap(z)||gap(z-.2)||gap(z+.2)||z>end)continue
    const k=pos.length/3,a=next()*6.28,size=.035+.132*next()**3
    pos.push(x,ground(x,z)+size*.53,z)
    for(let n=0;n<5;n++){
     const theta=a+n*1.256637
     const px=x+cos(theta)*size,pz=z+sin(theta)*size*.72
     pos.push(px,ground(px,pz)-.024,pz);idx.push(k,k+1+n,k+1+(n+1)%5)
    }
   }
   if(pos.length)cells.set(key,mesh(scene,'surface fragments',pos,idx,id===1||id===3?ice:snow))
  }
 }
 scene.onBeforeRenderObservable.add(()=>{
  const eye=scene.activeCamera.position
  stream(eye.z);if(pack.follow(eye.x))for(const m of gfx.mats)m.setFloat('packX',pack.center())
 })
 for(const m of gfx.mats)m.setFloat('packX',0)
 function finish(){
  const contactMap=B.RawTexture.CreateRGBATexture(contacts,768,1024,scene,true,false,B.Texture.TRILINEAR_SAMPLINGMODE)
  contactMap.wrapU=contactMap.wrapV=B.Texture.CLAMP_ADDRESSMODE
  for(const m of gfx.mats)m.setTexture('contactMap',contactMap)
  for(const m of casters)m.freezeWorldMatrix()
  land.freezeWorldMatrix()
 }
 return {gfx,casters,floor,land,contact,finish,pack}
}
