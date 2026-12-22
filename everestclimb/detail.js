import {constrained} from './profile.js?v=23'
const B=BABYLON
// Use a local worker decoder. Preview maps remain bound through every upgrade.
const local=file=>new URL('./ktx/'+file,import.meta.url).href
Object.assign(B.KhronosTextureContainer2.URLConfig,{
 jsDecoderModule:local('decoder.js'),jsMSCTranscoder:local('basis.js'),wasmMSCTranscoder:local('basis.wasm')
})
export function streamMaps(scene,mats,maps,onChange){
 const engine=scene.getEngine(),caps=engine.getCaps()
 const compressed=!!(caps.s3tc||caps.bptc||caps.astc||caps.etc2)
 const queue=[['snow','firn'],['glacier','glacier'],['rock','gneiss']]
 if(caps.maxTextureSize<4096)return
 function next(){
  if(!queue.length||scene.isDisposed)return
  const [id,file]=queue.shift()
  function load(ktx){
   const texture=new B.Texture(file+(ktx?'.ktx2':'.webp'),scene,false,!ktx,B.Texture.TRILINEAR_SAMPLINGMODE,()=>{
    if(scene.isDisposed)return
    for(const m of mats)m.setTexture(id,texture)
    onChange()
    setTimeout(next,60)
   },()=>{
    if(scene.isDisposed)return
    texture.dispose()
    if(ktx)load(false);else next()
   })
   texture.anisotropicFilteringLevel=maps[id].anisotropicFilteringLevel
  }
  load(compressed)
 }
 next()
}

// Use full shared end rows to join neighbouring terrain patches exactly.
// Every other row can then be simplified independently of the next patch.
export function simplify(scene,mesh,step,gap,z0,cols=160){
 const positions=[],normals=[],indices=[]
 const xyz=mesh.getVerticesData('position'),n=mesh.getVerticesData('normal')
 let prev=0,prevStep=1
 for(let j=0;j<=160;j+=step){
  const inc=j===0||j===160?1:step,base=positions.length/3
  for(let i=0;i<=cols;i+=inc){
   const k=(j*(cols+1)+i)*3
   positions.push(xyz[k],xyz[k+1],xyz[k+2])
   normals.push(n[k],n[k+1],n[k+2])
  }
  if(j&&!gap(z0+(j-step*.5)*.125)){
   let x=0,y=0
   while(x<cols||y<cols){
    const a=prev+x/prevStep,b=base+y/inc
    if(x+prevStep<=y+inc){indices.push(a,a+1,b);x+=prevStep}
    else {indices.push(a,b+1,b);y+=inc}
   }
  }
  prev=base;prevStep=inc
 }
 const low=new B.Mesh('distant pitch',scene)
 Object.assign(new B.VertexData(),{positions,normals,indices}).applyToMesh(low)
 low.material=mesh.material;low.metadata=mesh.metadata
 return low
}

// Frustum cull the relief in tiles while sharing the DEM vertex buffers.
export function tileRelief(mesh,size){
 const indices=[],chunks=[]
 for(let j=0;j<size;j+=64)for(let i=0;i<size;i+=64){
  const start=indices.length
  for(let y=j;y<Math.min(size,j+64);y++)for(let x=i;x<Math.min(size,i+64);x++){
   const a=y*(size+1)+x
   indices.push(a,a+1,a+size+2,a,a+size+2,a+size+1)
  }
  chunks.push([start,indices.length-start])
 }
 mesh.setIndices(indices);mesh.releaseSubMeshes()
 for(const [start,count] of chunks)B.SubMesh.CreateFromIndices(0,start,count,mesh)
}

// Change distant detail and shade cost before stepping down pixel count.
// Avoid repeated render-target allocation on display-rate fluctuations.
export function resolution(engine,apply){
 let elapsed=0,sum=0,frames=0,scale=1
 return (ms,enabled)=>{
  if(!enabled||ms>120||ms<3||constrained(engine)||innerWidth<1200){
   elapsed=sum=frames=0
   if((!enabled||innerWidth<1200)&&scale!==1){scale=1;apply(scale)}
   return
  }
  sum+=ms;frames++;elapsed+=ms
  if(elapsed<3200)return
  const cost=sum/frames,old=scale
  elapsed=sum=frames=0
  if(cost>21)scale=Math.max(.85,scale-.075)
  else if(cost<17)scale=Math.min(1,scale+.075)
  scale=Math.round(scale*1000)/1000
  if(scale!==old)apply(scale)
 }
}
