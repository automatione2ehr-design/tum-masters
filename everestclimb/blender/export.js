// Saves one posed moment of the game as a binary glTF file for everest.py.
// The game runs through the same hook as the reel page, so no game code
// changes. Babylon is left-handed and glTF is right-handed: z flips on the way
// out, and so does the winding of every triangle.
const {sin,cos,floor,ceil,min,max,hypot,pow}=Math,$=id=>document.getElementById(id)
const query=new URLSearchParams(location.search),W=1080,H=1920
const clamp=(x,a=0,b=1)=>max(a,min(b,x)),smooth=t=>(t=clamp(t))*t*(3-2*t)
// Camera at angle a from the way the climber faces, d metres away.
const around=(c,p,r,a,d,y)=>{const x=p.x+sin(a)*d,z=p.z+cos(a)*d;c.position.set(x,max(p.y+y,(r.gap(z)?r.height(z):r.ground(x,z))+.3),z)}
// `walk` is how far back the climber starts, which leaves a trail of prints.
const shots={
 summit:{id:7,z:158.2,walk:10,stop:157.4,time:9,summit:true,fov:.80,look(c,p,r){around(c,p,r,.72,4.3,.95);return [p.x+.2,p.y+.42,p.z]}},
 ladder:{id:1,z:36.5,walk:7,time:40,fov:.95,look(c,p,r){c.position.set(p.x+2.0,p.y+.95,p.z+2.6);return [p.x,p.y+.55,p.z]}}
}
const name=query.get('shot') in shots?query.get('shot'):'summit',shot=shots[name]
const STEP=clamp(+query.get('detail')||.0125,.005,.1)      // metres between hero snow vertices
const REACH=6.5,FAR=170                                    // hero radius, and where props stop
// ?scale=.2 draws the game small and plain on slow machines. The export is the same.
const SCALE=clamp(+query.get('scale')||1,.1,1)
if(SCALE<1)$('quality').checked=false
const status=text=>$('status').textContent=text
const pause=ms=>new Promise(r=>setTimeout(r,ms))

// ---- glTF writer ----
const chunks=[],views=[],accessors=[],meshes=[],nodes=[],materials=[],images=[]
let length=0
function view(data,extra={}){
 const bytes=new Uint8Array(data.buffer||data,data.byteOffset||0,data.byteLength),pad=-bytes.length&3
 views.push({buffer:0,byteOffset:length,byteLength:bytes.length,...extra})
 chunks.push(bytes);if(pad)chunks.push(new Uint8Array(pad))
 length+=bytes.length+pad;return views.length-1
}
function accessor(data,width){
 const index=data instanceof Uint32Array,a={bufferView:view(data,{target:index?34963:34962}),componentType:index?5125:5126,count:data.length/width,type:['SCALAR','VEC2','VEC3','VEC4'][width-1]}
 if(width===3){
  a.min=[1/0,1/0,1/0];a.max=[-1/0,-1/0,-1/0]
  for(let i=0;i<data.length;i++){const k=i%3;if(data[i]<a.min[k])a.min[k]=data[i];if(data[i]>a.max[k])a.max[k]=data[i]}
 }
 accessors.push(a);return accessors.length-1
}
function material(m){
 let i=materials.findIndex(o=>o.name===m.name)
 if(i<0)i=materials.push({doubleSided:true,...m})-1
 return i
}
// Positions and normals are world space, straight from Babylon.
function add(label,mat,{positions,normals,indices,uv,color,extra={}}){
 if(!indices.length)return
 // The game draws both sides of everything, so some meshes are wound inside
 // out. Turn each triangle to agree with its own normals.
 if(normals){
  indices=Uint32Array.from(indices)
  for(let t=0;t<indices.length;t+=3){
   const [a,b,c]=[3*indices[t],3*indices[t+1],3*indices[t+2]],e=k=>positions[b+k]-positions[a+k],f=k=>positions[c+k]-positions[a+k],n=k=>normals[a+k]+normals[b+k]+normals[c+k]
   if((e(1)*f(2)-e(2)*f(1))*n(0)+(e(2)*f(0)-e(0)*f(2))*n(1)+(e(0)*f(1)-e(1)*f(0))*n(2)<0){const q=indices[t+1];indices[t+1]=indices[t+2];indices[t+2]=q}
  }
 }
 // Keep only the vertices in use, so a part of a mesh stays small.
 const map=new Int32Array(positions.length/3).fill(-1),used=[],index=new Uint32Array(indices.length)
 for(let t=0;t<indices.length;t+=3)for(let k=0;k<3;k++){
  const v=indices[t+[0,2,1][k]]
  if(map[v]<0)map[v]=used.push(v)-1
  index[t+k]=map[v]
 }
 const pick=(from,n)=>{const out=new Float32Array(used.length*n);used.forEach((v,i)=>{for(let k=0;k<n;k++)out[i*n+k]=from[v*n+k]});return out}
 const flip=a=>{for(let i=2;i<a.length;i+=3)a[i]=-a[i];return a}
 const attributes={POSITION:accessor(flip(pick(positions,3)),3)}
 if(normals)attributes.NORMAL=accessor(flip(pick(normals,3)),3)
 if(uv)attributes.TEXCOORD_0=accessor(pick(uv,2),2)
 if(color)attributes.COLOR_0=accessor(pick(color,4),4)
 for(const [key,[data,n]] of Object.entries(extra))attributes[key]=accessor(pick(data,n),n)
 meshes.push({name:label,primitives:[{attributes,indices:accessor(index,1),material:material(mat)}]})
 nodes.push({name:label,mesh:meshes.length-1})
}
async function image(label,blob){
 images.push({name:label,mimeType:blob.type,bufferView:view(await blob.arrayBuffer())})
}
function glb(extras){
 const json=new TextEncoder().encode(JSON.stringify({asset:{version:'2.0',generator:'Everest Climb'},extras,scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes,materials,images,accessors,bufferViews:views,buffers:[{byteLength:length}]}))
 const pad=-json.length&3,head=new DataView(new ArrayBuffer(20)),bin=new DataView(new ArrayBuffer(8))
 head.setUint32(0,0x46546c67,true);head.setUint32(4,2,true);head.setUint32(8,28+json.length+pad+length,true)
 head.setUint32(12,json.length+pad,true);head.setUint32(16,0x4e4f534a,true)
 bin.setUint32(0,length,true);bin.setUint32(4,0x004e4942,true)
 return new Blob([head,json,new Uint8Array(pad).fill(32),bin,...chunks],{type:'model/gltf-binary'})
}

// ---- Reading the scene ----
async function heights(file){
 const im=new Image();im.src=file;await im.decode()
 const c=new OffscreenCanvas(im.width,im.height),g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0)
 const d=g.getImageData(0,0,im.width,im.height).data,w=im.width,h=im.height
 const at=(x,y)=>d[4*(((y%h)+h)%h*w+((x%w)+w)%w)]/255
 // Babylon flips images vertically, so v counts up from the bottom row.
 return (u,v)=>{
  const x=u*w-.5,y=(1-v)*h-.5,i=floor(x),j=floor(y),s=x-i,t=y-j
  return (at(i,j)*(1-s)+at(i+1,j)*s)*(1-t)+(at(i,j+1)*(1-s)+at(i+1,j+1)*s)*t
 }
}
// Boot prints from snow.js: 512 x 4096 bytes, 16 m wide and wrapping sideways.
function prints(scene){
 const map=scene.getMaterialByName('mountain0')._textures.compaction,data=map?._texture?._bufferView
 if(data?.length!==512*4096)throw Error('The boot print map could not be read.')
 const at=(i,j)=>j<0||j>4095?0:data[j*512+((i%512)+512)%512]/255
 return (x,z)=>{
  const u=256+x*32-.5,v=(z+8)*16-.5,i=floor(u),j=floor(v),s=smooth(u-i),t=smooth(v-j)
  return (at(i,j)*(1-s)+at(i+1,j)*s)*(1-t)+(at(i,j+1)*(1-s)+at(i+1,j+1)*s)*t
 }
}
const world=(mesh,kind)=>{
 const skinned=!!mesh.skeleton,data=kind==='position'?mesh.getPositionData(skinned,false):mesh.getNormalsData(skinned,false)
 const m=mesh.computeWorldMatrix(true),out=new Float32Array(data.length),v=new BABYLON.Vector3()
 for(let i=0;i<data.length;i+=3){
  if(kind==='position')BABYLON.Vector3.TransformCoordinatesFromFloatsToRef(data[i],data[i+1],data[i+2],m,v)
  else {BABYLON.Vector3.TransformNormalFromFloatsToRef(data[i],data[i+1],data[i+2],m,v);v.normalize()}
  out[i]=v.x;out[i+1]=v.y;out[i+2]=v.z
 }
 return out
}
// Snow near the climber is rebuilt from the route's height function at
// centimetre spacing, with drifts and boot prints pressed into the mesh.
// It sits a little higher than in the game, so crampons bite into it. It
// eases into the game's own vertices at the rim, so there is no seam.
async function terrain(scene,r,p){
 const COLS=193,strips=scene.meshes.filter(m=>m.name==='pitch').sort((a,b)=>a.getVerticesData('position')[2]-b.getVerticesData('position')[2])
 const first=strips[0].getVerticesData('position')[2],rows=[],hero=new Set()
 for(const [s,strip] of strips.entries()){
  const pos=strip.getVerticesData('position'),idx=strip.getIndices(),keep=[]
  for(let j=0;j<=160;j++)rows[s*160+j]=pos.subarray?pos.subarray(j*COLS*3,(j+1)*COLS*3):pos.slice(j*COLS*3,(j+1)*COLS*3)
  const inside=k=>hypot(pos[3*k]-p.x,pos[3*k+2]-p.z)<REACH
  for(let t=0;t<idx.length;t+=6){
   const a=idx[t]                                          // the cell's first corner
   if([a,a+1,a+COLS,a+COLS+1].some(inside))hero.add((s*160+floor(a/COLS))*COLS+a%COLS)
   else keep.push(...[0,1,2,3,4,5].map(k=>idx[t+k]))
  }
  add('snow '+s,{name:'snow'},{positions:pos,normals:strip.getVerticesData('normal'),indices:keep})
 }
 status('Shaping the snow around the climber');await pause(20)
 const cells=[...hero].map(k=>[k%COLS,floor(k/COLS)])
 const i0=min(...cells.map(c=>c[0])),i1=max(...cells.map(c=>c[0])),j0=min(...cells.map(c=>c[1])),j1=max(...cells.map(c=>c[1]))
 // Fine columns share one split per coarse column, so cells always line up.
 const cols=[],starts={},nz=ceil(.125/STEP),middle=rows[j0]
 for(let i=i0;i<=i1;i++){
  starts[i]=cols.length
  const n=ceil((middle[3*i+3]-middle[3*i])/STEP)
  for(let k=0;k<n;k++)cols.push([i,k/n])
 }
 starts[i1+1]=cols.length;cols.push([i1,1])
 const drift=await heights('firn-hr.webp'),dent=prints(scene),nx=cols.length,ny=(j1-j0+1)*nz+1
 const positions=new Float32Array(nx*ny*3),mask=new Float32Array(nx*ny)
 for(let y=0;y<ny;y++){
  const j=min(j1,j0+floor(y/nz)),t=y/nz-(j-j0),A=rows[j],C=rows[j+1]
  for(let c=0;c<nx;c++){
   const [i,s]=cols[c],mix=k=>(A[3*i+k]*(1-s)+A[3*i+3+k]*s)*(1-t)+(C[3*i+k]*(1-s)+C[3*i+3+k]*s)*t
   const x=mix(0),flat=mix(1),z=mix(2),near=smooth((REACH-hypot(x-p.x,z-p.z))/1.4),v=nx*y+c
   let h=flat
   if(near>0&&!r.gap(z)){
    const u=(x+.23*flat)*.21,w=(z+.39*flat)*.21,print=dent(x,z)
    // Wind crust, softened where boots have packed it down.
    const e=.012,crust=.036*(.25*(drift(u-e,w-e)+drift(u+e,w-e)+drift(u-e,w+e)+drift(u+e,w+e))-.5)+.008*(drift(u*2.3+.37,w*2.3+.11)-.5)
     +.020*(drift(x*.075+.02*z,z*.31+.11*x)-.5)          // ridges carved by the wind
    h+=(r.ground(x,z)-flat+crust*(1-.8*print)+.035-.058*print)*near
    mask[v]=print*near
   }
   positions[3*v]=x;positions[3*v+1]=h;positions[3*v+2]=z
  }
  if(y%64===0){status('Shaping the snow around the climber · '+floor(100*y/ny)+'%');await pause(0)}
 }
 const indices=new Uint32Array(cells.reduce((n,[i])=>n+(starts[i+1]-starts[i])*nz*6,0));let n=0
 for(const [i,j] of cells)for(let y=(j-j0)*nz;y<(j-j0+1)*nz;y++)for(let c=starts[i];c<starts[i+1];c++){
  const a=y*nx+c;indices[n++]=a;indices[n++]=a+1;indices[n++]=a+nx+1;indices[n++]=a;indices[n++]=a+nx+1;indices[n++]=a+nx
 }
 add('snow hero',{name:'snow'},{positions,indices,extra:{_PRINT:[mask,1]}})
}
function climber(mesh){
 const positions=world(mesh,'position'),normals=world(mesh,'normal'),dye=mesh.getVerticesData('color'),uv=mesh.getVerticesData('uv'),index=mesh.getIndices()
 const n=positions.length/3,rest=new Float32Array(mesh.getVerticesData('position')),color=new Float32Array(4*n),shade=new Float32Array(n),parts={}
 for(let i=0;i<n;i++){
  for(let k=0;k<3;k++)color[4*i+k]=pow(dye[4*i+k],2.2)
  color[4*i+3]=1;shade[i]=dye[4*i+3]%1
 }
 for(let t=0;t<index.length;t+=3)(parts[floor(dye[4*index[t]+3])]??=[]).push(index[t],index[t+1],index[t+2])
 const names=['skin','shell','trousers','rubber','metal','goggles','webbing','helmet','wool','lamp','pack']
 for(const [code,indices] of Object.entries(parts)){
  const label='climber '+(names[code]||'pack')
  add(label,{name:label},{positions,normals,indices,uv,color,extra:{_REST:[rest,3],_SHADE:[shade,1]}})
 }
}
function props(scene,eye){
 const mountains={mountain0:'snow',mountain1:'range',mountain3:'ice',mountain4:'crevasse'},stamps=new Set()
 const skip=/^(pitch|distant pitch|sky|powder|surface marks|landing shadow)$/
 for(const mesh of scene.meshes){
  const m=mesh.material
  if(!m||skip.test(mesh.name)||!mesh.isEnabled()||!mesh.isVisible||!mesh.visibility||!mesh.getTotalVertices())continue
  if(mesh.name==='alpine climber'){climber(mesh);continue}
  const known=mountains[m.name],standard=m.getClassName()==='StandardMaterial'
  if(!known&&!standard)continue
  const box=mesh.getBoundingInfo().boundingBox,gap=hypot(...['x','y','z'].map(k=>max(box.minimumWorld[k]-eye[k],0,eye[k]-box.maximumWorld[k])))
  if(known!=='range'&&!mesh.hasThinInstances&&gap>FAR)continue
  const mat=known?{name:known}:{name:'dyed '+m.name+(mesh.name==='prayer flag'?' flag':''),pbrMetallicRoughness:{baseColorFactor:[...m.diffuseColor.asArray().map(v=>pow(v,2.2)),1],metallicFactor:m.specularPower>50?1:0,roughnessFactor:m.specularPower>50?.38:.75}}
  let positions=world(mesh,'position'),normals=world(mesh,'normal'),indices=mesh.getIndices()
  const uv=mesh.name==='Himalaya'?mesh.getVerticesData('photoUV'):standard&&mesh.isVerticesDataPresent('uv')?mesh.getVerticesData('uv'):null
  if(mesh.hasThinInstances){
   const n=positions.length/3,all=[],turned=[],faces=[]
   for(const w of mesh.thinInstanceGetWorldMatrices()){
    const at=w.getTranslation();if(BABYLON.Vector3.Distance(at,eye)>60)continue
    const base=all.length/3
    for(let i=0;i<n;i++){
     const o=new BABYLON.Vector3(positions[3*i],positions[3*i+1],positions[3*i+2])
     all.push(...BABYLON.Vector3.TransformCoordinates(o,w).asArray());turned.push(0,1,0)
    }
    for(const k of indices)faces.push(base+k)
   }
   positions=all;indices=faces;normals=turned
   BABYLON.VertexData.ComputeNormals(positions,indices,normals)
  }
  if(mesh.name==='prayer flag'){
   if(!stamps.size)stamps.add(m.diffuseTexture.getContext().canvas)
  }
  add(mesh.name,mat,{positions,normals,indices,uv})
 }
 return [...stamps][0]
}
async function save(g,r){
 const scene=BABYLON.Engine.LastCreatedScene,cam=scene.activeCamera,p=g.sim.p,sun=scene.getMaterialByName('mountain0')._vectors3.sun
 status('Reading the mountain');await pause(20)
 const stamp=props(scene,cam.position)
 await terrain(scene,r,p)
 status('Packing textures')
 for(const [label,file] of Object.entries({snow:'firn.webp',rock:'gneiss.webp',ice:'glacier.webp',relief:'alpine.jpg',weave:'twill.webp',satellite:'../flightsimulator/summits.webp'})){
  const reply=await fetch(file);if(!reply.ok)throw Error(file+' did not load. Reload the page and try again.')
  await image(label,await reply.blob())
 }
 if(stamp)await image('stamp',await new Promise(ok=>stamp.toBlob(ok,'image/png')))
 const out=v=>[v.x,v.y,-v.z],ahead=cam.getForwardRay().direction
 return glb({everest:1,shot:name,place:r.name,altitude:r.altitude(p.z),sun:out(sun),climber:out(p),
  camera:{position:out(cam.globalPosition),forward:out(ahead),fov:cam.fov,width:W,height:H}})
}

// ---- Page ----
let route,began=false
const fail=e=>{console.error(e);status(e?.message||String(e));$('start').textContent='Reload';$('start').disabled=false;$('start').onclick=()=>location.reload()}
window.everestReel={first:shot.id,width:Math.round(W*SCALE),height:Math.round(H*SCALE),fps:30,calm:true,
 camera(cam,p,r){route=r;cam.fov=shot.fov;cam.setTarget(new BABYLON.Vector3(...shot.look(cam,p,r)))},
 async ready(g){
  try{
   // Walk in from a few metres back, then hold still where the shot is.
   status('Walking into position')
   await g.stage({...shot,z:shot.z-shot.walk,summit:false})
   g.keys.add('KeyW')
   for(let k=0;k<1500&&g.sim.p.z<(shot.stop||shot.z);k++){const p=g.sim.p;if(route)g.aim(Math.atan2(route.line(p.z+1.2)-p.x,1.2));g.frame();if(k%10===0)await pause(0)}
   g.keys.clear()
   if(shot.summit)await g.stage(shot)
   status('Waiting for textures')
   const since=performance.now();let steady=0
   while(steady<12&&performance.now()-since<40000){g.frame();steady=g.ready()?steady+1:0;await pause(60)}
   g.frame();$('preview').getContext('2d').drawImage(g.canvas,0,0,W,H)
   const blob=await save(g,route),a=$('save')
   a.href=URL.createObjectURL(blob);a.download='everest-'+name+'.glb';a.textContent='Download '+a.download;a.hidden=false;$('start').hidden=true
   window.exportResult={size:blob.size}
   status('Done · '+(blob.size/1e6).toFixed(0)+' MB')
  }catch(e){fail(e)}
 }}
// The game reports loading through this interface.
window.expeditionLoader={stopped:false,begin(){},done(){},update(n,stage){if(!window.exportResult)status(stage)},fail(reason){fail(Error(reason))}}
const script=file=>new Promise((ok,no)=>{const s=document.createElement('script');s.src='../racecar/vendor/'+file+'.js';s.onload=ok;s.onerror=()=>no(Error(file+' failed to load'));document.head.append(s)})
$('start').onclick=async()=>{
 if(began)return
 began=true;$('start').disabled=true;$('start').textContent='Exporting…'
 try{status('Loading 3D engine');await Promise.all(['babylon','HavokPhysics_umd'].map(script));await import('../game.js?v=26')}catch(e){fail(e)}
}
