// Saves the game's stages and its climber as ordinary glTF, for Unreal or any
// other engine. The game draws snow, rock and cloth with its own shaders, so
// each surface is given a plain colour and normal picture instead.
// Babylon is left-handed and glTF is right-handed: z flips on the way out.
const {abs,floor,max,min,hypot,atan2,sin,cos}=Math,$=id=>document.getElementById(id),B=()=>BABYLON
const query=new URLSearchParams(location.search),want=(query.get('only')||'0,1,2,3,4,5,6,7,climber').split(',')
const SCALE=max(.1,min(1,+query.get('scale')||1))
if(SCALE<1)$('quality').checked=false
const status=text=>$('status').textContent=text,pause=ms=>new Promise(r=>setTimeout(r,ms))
const linear=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4

function writer(){
 const chunks=[],json={asset:{version:'2.0',generator:'Everest Climb'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],textures:[],images:[],samplers:[{wrapS:10497,wrapT:10497}],accessors:[],bufferViews:[]}
 let length=0
 function view(data,target){
  const bytes=new Uint8Array(data.buffer||data,data.byteOffset||0,data.byteLength),pad=-bytes.length&3
  json.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.length,...(target?{target}:{})})
  chunks.push(bytes);if(pad)chunks.push(new Uint8Array(pad));length+=bytes.length+pad;return json.bufferViews.length-1
 }
 function accessor(data,width,range,target){
  const type=data instanceof Uint32Array?5125:data instanceof Uint16Array?5123:5126
  const a={bufferView:view(data,target),componentType:type,count:data.length/width,type:{1:'SCALAR',2:'VEC2',3:'VEC3',4:'VEC4',16:'MAT4'}[width]}
  if(range){
   a.min=Array(width).fill(1/0);a.max=Array(width).fill(-1/0)
   for(let i=0;i<data.length;i++){const k=i%width;a.min[k]=min(a.min[k],data[i]);a.max[k]=max(a.max[k],data[i])}
  }
  json.accessors.push(a);return json.accessors.length-1
 }
 async function picture(name,blob){
  json.images.push({name,mimeType:blob.type,bufferView:view(await blob.arrayBuffer())})
  json.textures.push({source:json.images.length-1,sampler:0});return json.textures.length-1
 }
 function blob(extras){
  json.asset.extras=extras;json.buffers=[{byteLength:length}]
  for(const k of ['images','textures','samplers','animations','skins'])if(json[k]&&!json[k].length)delete json[k]
  const text=new TextEncoder().encode(JSON.stringify(json)),pad=-text.length&3,head=new DataView(new ArrayBuffer(20)),bin=new DataView(new ArrayBuffer(8))
  head.setUint32(0,0x46546c67,true);head.setUint32(4,2,true);head.setUint32(8,28+text.length+pad+length,true);head.setUint32(12,text.length+pad,true);head.setUint32(16,0x4e4f534a,true)
  bin.setUint32(0,length,true);bin.setUint32(4,0x004e4942,true)
  return new Blob([head,text,new Uint8Array(pad).fill(32),bin,...chunks],{type:'model/gltf-binary'})
 }
 return {json,accessor,picture,blob}
}
async function pixels(file,size){
 const im=new Image();im.src=file;await im.decode()
 const h=Math.round(size*im.height/im.width),c=new OffscreenCanvas(size,h),g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,size,h)
 return {c,g,data:g.getImageData(0,0,size,h)}
}
const jpeg=c=>c.convertToBlob({type:'image/jpeg',quality:.9})
// The game's maps hold a normal in red and green and brightness in blue.
let surfaces
async function pictures(){
 if(surfaces)return surfaces
 const tint={
  snow:b=>[.92*(.80+.24*b),.957*(.80+.24*b),.80+.24*b],
  rock:b=>[.125+.40*b**1.35,.125+.36*b**1.35,.13+.33*b**1.35],
  ice:b=>[.27+.48*b,.475+.435*b,.59+.375*b]}
 surfaces={}
 for(const [name,file] of [['snow','firn.webp'],['rock','gneiss.webp'],['ice','glacier.webp']]){
  const {c,g,data}=await pixels(file,2048),d=data.data,normal=new ImageData(new Uint8ClampedArray(d.length),data.width,data.height),n=normal.data
  for(let i=0;i<d.length;i+=4){
   const b=d[i+2]/255,rgb=tint[name](b);n[i]=d[i];n[i+1]=d[i+1];n[i+3]=255
   const x=d[i]/127.5-1,y=d[i+1]/127.5-1;n[i+2]=127.5+127.5*Math.sqrt(max(0,1-x*x-y*y))
   for(let k=0;k<3;k++)d[i+k]=255*rgb[k]
  }
  g.putImageData(data,0,0);const color=await jpeg(c);g.putImageData(normal,0,0);surfaces[name]={color,normal:await jpeg(c)}
 }
 surfaces.satellite={color:await jpeg((await pixels('../flightsimulator/summits.webp',4096)).c)}
 return surfaces
}
const world=(mesh,kind,matrix)=>{
 const data=mesh.getVerticesData(kind),m=matrix||mesh.computeWorldMatrix(true),out=new Float32Array(data.length),v=new (B().Vector3)()
 for(let i=0;i<data.length;i+=3){
  if(kind==='position')B().Vector3.TransformCoordinatesFromFloatsToRef(data[i],data[i+1],data[i+2],m,v)
  else{B().Vector3.TransformNormalFromFloatsToRef(data[i],data[i+1],data[i+2],m,v);v.normalize()}
  out[i]=v.x;out[i+1]=v.y;out[i+2]=v.z
 }
 return out
}

// ---- Stages ----
const ICE=[1,3]
async function stage(scene,r,id){
 const w=writer(),art=await pictures(),made={},parts={}
 const material=async name=>{
  if(made[name]!==undefined)return made[name]
  const m={name,doubleSided:true,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:{snow:.7,rock:.9,ice:.25,satellite:.95}[name]??.75}}
  if(art[name]){
   m.pbrMetallicRoughness.baseColorTexture={index:await w.picture(name+' colour',art[name].color)}
   if(art[name].normal)m.normalTexture={index:await w.picture(name+' normal',art[name].normal)}
  }else{const hex=name.match(/[0-9a-f]{6}/i)?.[0]||'404850';m.pbrMetallicRoughness.baseColorFactor=[0,2,4].map(i=>linear(parseInt(hex.slice(i,i+2),16)/255)).concat(1)}
  if(/^(metal)/.test(name))Object.assign(m.pbrMetallicRoughness,{metallicFactor:1,roughnessFactor:.35})
  w.json.materials.push(m);return made[name]=w.json.materials.length-1
 }
 // Corners are shared by position, surface and projection.
 function put(node,surface,P,N,a,b,c,uv){
  const part=parts[node+'|'+surface]??={node,surface,pos:[],nor:[],uvs:[],index:[],seen:new Map()}
  for(const [v,k] of [[a,0],[c,2],[b,1]]){
   const key=v+'/'+(uv.axis??''),old=part.seen.get(key)
   if(old!==undefined){part.index.push(old);continue}
   const i=part.pos.length/3;part.seen.set(key,i);part.index.push(i)
   part.pos.push(P[3*v],P[3*v+1],-P[3*v+2]);part.nor.push(N[3*v],N[3*v+1],-N[3*v+2]);part.uvs.push(...uv.at(v))
  }
 }
 const natural={mountain0:'snow',mountain1:'satellite',mountain3:'ice',mountain4:'crevasse'}
 const skip=/^(distant pitch|sky|powder|snow block|falling block|surface marks|landing shadow|blue depths|alpine climber|apron)$/
 let serial=0
 for(const mesh of scene.meshes){
  const m=mesh.material
  // The first-person hands, boots and suit belong to the player, not the stage.
  let up=mesh.parent;while(up&&!/^(shoulder reach|expedition suit|crampon|ice axe|left tool|free hand)$/.test(up.name))up=up.parent
  if(up||!m||skip.test(mesh.name)||!mesh.isEnabled()||!mesh.isVisible||!mesh.visibility||!mesh.getTotalVertices())continue
  const kind=natural[m.name],plain=m.getClassName()==='StandardMaterial'
  if(!kind&&!plain)continue
  const node=mesh.name==='pitch'?'Ground':kind==='satellite'?'Himalaya':kind==='crevasse'?'Crevasses':kind?'Rocks':'Props'
  const copies=mesh.hasThinInstances?mesh.thinInstanceGetWorldMatrices():[null],index=mesh.getIndices(),photo=kind==='satellite'?mesh.getVerticesData('photoUV'):null
  for(const copy of copies){
   const P=world(mesh,'position',copy),N=world(mesh,'normal',copy),tag=serial++
   if(!P.every(Number.isFinite))continue
   for(let t=0;t<index.length;t+=3){
    let [a,b,c]=[index[t],index[t+1],index[t+2]];if(a===b||b===c||a===c)continue
    const e=k=>P[3*b+k]-P[3*a+k],f=k=>P[3*c+k]-P[3*a+k]
    let n=[e(1)*f(2)-e(2)*f(1),e(2)*f(0)-e(0)*f(2),e(0)*f(1)-e(1)*f(0)];const l=hypot(...n)||1;n=n.map(v=>v/l)
    const s=[0,1,2].map(k=>N[3*a+k]+N[3*b+k]+N[3*c+k])
    if(n[0]*s[0]+n[1]*s[1]+n[2]*s[2]<0){[b,c]=[c,b];n=n.map(v=>-v)}
    if(plain){put(node,(m.specularPower>50?'metal ':'dyed ')+m.name,P,N,a,b,c,{axis:tag,at:()=>[0,0]});continue}
    if(photo){put(node,'satellite',P,N,a,b,c,{axis:tag,at:v=>[photo[2*v],1-photo[2*v+1]]});continue}
    // Snow lies on gentle ground; steeper faces show rock, or ice on the icefall and the Lhotse Face.
    const x=P[3*a],y=P[3*a+1],z=P[3*a+2],patch=.11*(sin(.83*x+1.27*z+1.4*sin(.31*z-.6*y))+sin(1.9*y+.72*x+1.7*sin(.47*x+.2*z))),up=(N[3*a+1]+N[3*b+1]+N[3*c+1])/3+patch,surface=kind==='crevasse'?'ice':up>(node==='Ground'?.56:.70)?'snow':ICE.includes(id)?'ice':'rock'
    const axis=surface==='snow'?1:abs(n[0])>abs(n[1])&&abs(n[0])>abs(n[2])?0:abs(n[1])>abs(n[2])?1:2,q={snow:.21,rock:.155,ice:.112}[surface]
    put(node,surface,P,N,a,b,c,{axis:tag+'.'+axis,at:v=>axis===0?[P[3*v+2]*q,-P[3*v+1]*q]:axis===1?[P[3*v]*q,P[3*v+2]*q]:[P[3*v]*q,-P[3*v+1]*q]})
   }
  }
 }
 const nodes={};let triangles=0
 for(const p of Object.values(parts)){
  const node=nodes[p.node]??=(w.json.meshes.push({name:`Stage${id+1}_${p.node}`,primitives:[]}),w.json.nodes.push({name:`Stage${id+1}_${p.node}`,mesh:w.json.meshes.length-1}),w.json.scenes[0].nodes.push(w.json.nodes.length-1),w.json.meshes.at(-1))
  node.primitives.push({attributes:{POSITION:w.accessor(new Float32Array(p.pos),3,true,34962),NORMAL:w.accessor(new Float32Array(p.nor),3,false,34962),TEXCOORD_0:w.accessor(new Float32Array(p.uvs),2,false,34962)},indices:w.accessor(new Uint32Array(p.index),1,false,34963),material:await material(p.surface)})
  triangles+=p.index.length/3
 }
 const z=id===0?1:2,x=r.line(z)-.47,ahead=r.line(z+4)-.47-x
 return w.blob({stage:id+1,name:r.name,triangles,start:[x,r.ground(x,z),-z],ahead:[ahead,0,-4],end:[r.line(r.end),r.height(r.end),-r.end]})
}

// ---- Climber ----
const PARENT={belly:'pelvis',chest:'belly',neck:'chest',head:'neck',pack:'chest'}
for(const s of 'LR')Object.assign(PARENT,{[s+'clav']:'chest',[s+'arm']:s+'clav',[s+'fore']:s+'arm',[s+'hand']:s+'fore',['axe'+s]:s+'hand',[s+'thigh']:'pelvis',[s+'shin']:s+'thigh',[s+'foot']:s+'shin',[s+'toe']:s+'foot'})
const HIP=.91                                               // the game measures the climber from the hips
async function climber(g,scene,getRoute){
 const Q=B().Quaternion,V=B().Vector3,data=await (await fetch('climber.bin?v=26')).arrayBuffer(),meta=JSON.parse(new TextDecoder().decode(new Uint8Array(data,12,new Uint32Array(data,0,3)[2])))
 const names=meta.bones,anchor=names.map(k=>V.FromArray(meta.rest[k]||(k.startsWith('axe')?meta.grip[k[3]].point:meta.rest.chest)))
 const parent=names.map(k=>names.indexOf(PARENT[k]))
 // Joints in order, parents first, as positions and turns relative to the parent.
 function pose(yaw){
  const back=Q.RotationAxis(V.Up(),-yaw),mesh=BABYLON.Engine.LastCreatedScene.getMeshByName('alpine climber')
  const all=mesh.skeleton.bones.map((b,i)=>{
   const q=back.multiply(b.rotationQuaternion).normalize(),at=anchor[i].applyRotationQuaternion(b.rotationQuaternion).add(b.position).applyRotationQuaternion(back);at.y+=HIP
   return {q,at}
  })
  return all.map((j,i)=>{
   const p=all[parent[i]];if(!p)return j
   const un=Q.Inverse(p.q);return {q:un.multiply(j.q).normalize(),at:j.at.subtract(p.at).applyRotationQuaternion(un)}
  })
 }
 const apart=(a,b)=>a.reduce((s,j,i)=>s+1-abs(Q.Dot(j.q,b[i].q)),0)
 async function record({id,z,time,key,warm,frames,loop}){
  await g.stage({id,z,time});g.keys.clear();for(const k of key||[])g.keys.add(k)
  let yaw=0;const poses=[],r=getRoute,steer=()=>{const p=g.sim.p;yaw=atan2(r().line(p.z+1.2)-.47-p.x,1.2);g.aim(yaw);g.sim.state.energy=100}
  g.frame()
  for(let k=0;k<warm;k++){steer();g.frame();if(k%10===0)await pause(0)}
  const from=g.sim.p.clone()
  for(let k=0;k<frames;k++){if(key)steer();g.frame();poses.push(pose(yaw));if(k%10===0)await pause(0)}
  const seconds=(frames-1)/30,speed=hypot(g.sim.p.x-from.x,g.sim.p.y-from.y,g.sim.p.z-from.z)/seconds
  // Cut where the pose comes round again, and ease the seam.
  let best=frames-1,score=1/0
  if(loop)for(let n=loop[0];n<=min(loop[1],frames-8);n++){let s=0;for(let k=0;k<6;k++)s+=apart(poses[k],poses[k+n]);if(s<score){score=s;best=n}}
  const ease=min(8,floor(best/3)),out=poses.slice(0,best+1)
  for(let k=0;k<=ease;k++){
   const t=k/ease,to=poses[0],i=best-ease+k
   out[i]=out[i].map((j,b)=>({q:Q.Slerp(j.q,to[b].q,t),at:V.Lerp(j.at,to[b].at,t)}))
  }
  return {out,speed,score}
 }
 const w=writer(),j=w.json,mesh=scene.getMeshByName('alpine climber'),pos=mesh.getVerticesData('position'),nor=mesh.getVerticesData('normal'),dye=mesh.getVerticesData('color'),seam=mesh.getVerticesData('uv'),bi=mesh.getVerticesData('matricesIndices'),bw=mesh.getVerticesData('matricesWeights'),index=mesh.getIndices()
 const clips=[]
 for(const [name,shot] of Object.entries({Idle:{id:2,z:20,time:20,warm:60,frames:120},Walk:{id:2,z:20,time:20,key:['KeyW'],warm:90,frames:110,loop:[18,80]},Ladder:{id:1,z:31.5,time:40,key:['KeyW'],warm:75,frames:110,loop:[18,80]},Climb:{id:6,z:40.5,time:16,key:['KeyW','Space'],warm:100,frames:170,loop:[30,140]}})){
  status('Recording the climber · '+name);clips.push([name,await record(shot)])
 }
 // One small palette. Each triangle takes a single colour from it.
 const colors=new Map(),shell=[[.0137,.0194,.0273],[.6867,.0648,.0103]],legs=[[.0070,.0091,.0123],[.0242,.0343,.0513]]
 const srgb=v=>Math.round(255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055)),looks=[['skin',.55,0],['shell',.5,0],['trousers',.8,0],['rubber',.6,0],['metal',.35,1],['goggles',.08,.85],['webbing',.85,0],['helmet',.3,0],['wool',.95,0],['lamp',.2,0],['pack',.75,0]],groups={}
 for(let t=0;t<index.length;t+=3){
  const tri=[index[t],index[t+2],index[t+1]],code=min(10,floor(dye[4*tri[0]+3])),mean=[0,1,2].map(k=>tri.reduce((s,v)=>s+(dye[4*v+k]**2.2),0)/3)
  let c=mean;const two=code===1?shell:code===2?legs:null
  if(two){const d=[0,1,2].map(k=>two[1][k]-two[0][k]),u=[0,1,2].reduce((s,k)=>s+(mean[k]-two[0][k])*d[k],0)/d.reduce((s,v)=>s+v*v,0);c=two[u>.5?1:0]}
  const hex=c.map(v=>srgb(v)>>2<<2),key=hex.join();if(!colors.has(key))colors.set(key,[colors.size,hex])
  const slot=colors.get(key)[0],g_=groups[code]??={index:[],list:[],seen:new Map()}
  for(const v of tri){const k=v+'/'+slot;let i=g_.seen.get(k);if(i===undefined){i=g_.list.length;g_.seen.set(k,i);g_.list.push([v,slot])}g_.index.push(i)}
 }
 const SIDE=32,CELL=8;if(colors.size>SIDE*SIDE)throw Error('Too many climber colours')
 const pc=new OffscreenCanvas(SIDE*CELL,SIDE*CELL),pg=pc.getContext('2d');for(const [slot,hex] of colors.values()){pg.fillStyle=`rgb(${hex})`;pg.fillRect(slot%SIDE*CELL,floor(slot/SIDE)*CELL,CELL,CELL)}
 const palette=await w.picture('climber colours',await pc.convertToBlob({type:'image/png'}))
 const primitives=[]
 for(const [code,{index:ix,list}] of Object.entries(groups)){
  const n=list.length,P=new Float32Array(3*n),N=new Float32Array(3*n),U=new Float32Array(2*n),J=new Uint16Array(4*n),W=new Float32Array(4*n)
  list.forEach(([v,slot],i)=>{
   P.set([pos[3*v],pos[3*v+1],-pos[3*v+2]],3*i);N.set([nor[3*v],nor[3*v+1],-nor[3*v+2]],3*i);U.set([(slot%SIDE+.5)/SIDE,(floor(slot/SIDE)+.5)/SIDE],2*i)
   const all=[0,1,2,3].map(k=>bw[4*v+k]),sum=all.reduce((s,x)=>s+x,0)||1;for(let k=0;k<4;k++){W[4*i+k]=all[k]/sum;J[4*i+k]=all[k]?bi[4*v+k]+1:0}
  })
  const [label,rough,metal]=looks[code];j.materials.push({name:'climber '+label,doubleSided:true,pbrMetallicRoughness:{baseColorTexture:{index:palette},roughnessFactor:rough,metallicFactor:metal}})
  primitives.push({attributes:{POSITION:w.accessor(P,3,true,34962),NORMAL:w.accessor(N,3,false,34962),TEXCOORD_0:w.accessor(U,2,false,34962),JOINTS_0:w.accessor(J,4,false,34962),WEIGHTS_0:w.accessor(W,4,false,34962)},indices:w.accessor(new Uint32Array(ix),1,false,34963),material:j.materials.length-1})
 }
 // Node 0 is the skinned mesh, node 1 the root, then one node a bone.
 const bind=new Float32Array(16*(names.length+1));for(let i=0;i<=names.length;i++){const a=i?anchor[i-1]:V.Zero();bind.set([1,0,0,0,0,1,0,0,0,0,1,0,-a.x,-a.y,a.z,1],16*i)}
 j.nodes.push({name:'Climber',mesh:0,skin:0},{name:'root',children:names.map((_,i)=>i).filter(i=>parent[i]<0).map(i=>i+2)})
 names.forEach((name,i)=>{const p=parent[i],a=p<0?anchor[i]:anchor[i].subtract(anchor[p]),kids=names.map((_,k)=>k).filter(k=>parent[k]===i).map(k=>k+2);j.nodes.push({name,translation:[a.x,a.y,-a.z],...(kids.length?{children:kids}:{})})})
 j.scenes[0].nodes=[0,1];j.meshes.push({name:'Climber',primitives});j.skins=[{name:'Climber',skeleton:1,joints:[1,...names.map((_,i)=>i+2)],inverseBindMatrices:w.accessor(bind,16)}]
 j.animations=[];const speeds={}
 for(const [name,{out,speed,score}] of clips){
  const clip={name,channels:[],samplers:[]},time=w.accessor(Float32Array.from(out,(_,k)=>k/30),1,true);speeds[name]={seconds:(out.length-1)/30,metresPerSecond:+speed.toFixed(3),seam:Number.isFinite(score)?+score.toFixed(4):null}
  names.forEach((_,i)=>{
   const q=new Float32Array(4*out.length),t=new Float32Array(3*out.length);let last
   out.forEach((f,k)=>{let {q:a,at}=f[i];if(last&&Q.Dot(last,a)<0)a=a.scale(-1);last=a;q.set([-a.x,-a.y,a.z,a.w],4*k);t.set([at.x,at.y,-at.z],3*k)})
   for(const [path,data,width] of [['rotation',q,4],['translation',t,3]]){clip.samplers.push({input:time,output:w.accessor(data,width),interpolation:'LINEAR'});clip.channels.push({sampler:clip.samplers.length-1,target:{node:i+2,path}})}
  })
  j.animations.push(clip)
 }
 return w.blob({clips:speeds})
}

// ---- Page ----
let route,began=false
const fail=e=>{console.error(e);status(e?.message||String(e));$('start').textContent='Reload';$('start').disabled=false;$('start').onclick=()=>location.reload()}
window.exported={}
window.everestReel={first:+want.find(k=>k!=='climber')||0,width:Math.round(1080*SCALE),height:Math.round(1920*SCALE),fps:30,calm:true,
 camera(cam,p,r){route=r;cam.fov=.9;cam.position.set(p.x+3,p.y+1.2,p.z+3);cam.setTarget(p)},
 async ready(g){
  try{
   for(const k of want){
    let blob,name
    if(k==='climber'){await g.stage({id:2,z:20,time:20});g.frame();for(let i=0;i<200&&!BABYLON.Engine.LastCreatedScene.getMeshByName('alpine climber');i++)await pause(50);blob=await climber(g,BABYLON.Engine.LastCreatedScene,()=>route);name='Climber.glb'}
    else{status('Stage '+(+k+1)+' of 8');await g.stage({id:+k,z:4,time:20});g.frame();await pause(50);blob=await stage(BABYLON.Engine.LastCreatedScene,route,+k);name=`Stage${+k+1}.glb`}
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=a.textContent=name;$('files').append(a);window.exported[name]=blob.size
   }
   $('start').hidden=true;status('Done')
  }catch(e){fail(e)}
 }}
window.expeditionLoader={stopped:false,begin(){},done(){},update(){},fail(reason){fail(Error(reason))}}
const script=file=>new Promise((ok,no)=>{const s=document.createElement('script');s.src='../racecar/vendor/'+file+'.js';s.onload=ok;s.onerror=()=>no(Error(file+' failed to load'));document.head.append(s)})
$('start').onclick=async()=>{
 if(began)return
 began=true;$('start').disabled=true;$('start').textContent='Exporting…'
 try{status('Loading the game');await Promise.all(['babylon','HavokPhysics_umd'].map(script));await import('../game.js?v=26')}catch(e){fail(e)}
}
