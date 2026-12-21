// Local tangent scale in Web Mercator. One unit in the simulation is a metre.
const B=BABYLON, D=Math.PI/180, count=2048
export const places={
 everest:['Everest',27.93,86.835,43,9150],
 mumbai:['Mumbai',18.915,72.79,21,1850],
 alps:['Swiss Alps',45.94,7.59,32,4930]
}
const wrap=x=>(x%count+count)%count
async function pixels(url,signal){
 const r=await fetch(url,{signal,cache:'no-store',credentials:'omit'})
 if(!r.ok)throw Error('Tile HTTP '+r.status)
 const image=await createImageBitmap(await r.blob(),{colorSpaceConversion:'none'})
 try{
  if(image.width!==256||image.height!==256)throw Error('Unexpected tile size')
  const c=document.createElement('canvas')
  c.width=c.height=256
  const ctx=c.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(image,0,0)
  return ctx.getImageData(0,0,256,256).data
 }finally{image.close()}
}
function build(scene,t,rgba,stride){
 const mesh=new B.Mesh('stream '+t.key,scene),data=new B.VertexData()
 const p=[],uv=[],idx=[],n=256/stride,w=n+1
 for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
  const k=p.length/3
  p.push(t.x+i/n*t.size,t.h[Math.min(255,j*stride)*256+Math.min(255,i*stride)],t.z-j/n*t.size)
  uv.push(i/n,j/n)
  if(i&&j)idx.push(k,k-1,k-w,k-1,k-1-w,k-w)
 }
 for(const [base,step] of [[0,1],[w*n,1],[0,w],[n,w]]){
  for(let i=0;i<=n;i++){
   const k=p.length/3,b=base+i*step
   p.push(p[b*3],p[b*3+1]-520,p[b*3+2])
   uv.push(uv[b*2],uv[b*2+1])
   if(i)idx.push(k,k-1,b,b,k-1,b-step)
  }
 }
 data.positions=p;data.indices=idx;data.uvs=uv
 data.applyToMesh(mesh)
 const mat=new B.ShaderMaterial('satellite',scene,{
 vertexSource:`precision highp float;
 attribute vec3 position;attribute vec2 uv;uniform mat4 worldViewProjection;
 varying vec3 P;varying vec2 v;
 void main(){v=uv;P=position;gl_Position=worldViewProjection*vec4(P,1.);}`,
 fragmentSource:`precision highp float;
 varying vec3 P;varying vec2 v;uniform sampler2D mosaic;uniform vec3 eye;uniform float span;
 void main(){
  vec3 normal=normalize(cross(dFdx(P),dFdy(P)));
  if(normal.y<0.)normal=-normal;
  vec3 col=texture2D(mosaic,v).rgb;
  float light=.63+.43*dot(normal,normalize(vec3(-.68,.68,-.59)));
  float snow=smoothstep(.53,.96,col.r)*smoothstep(1700.,4100.,P.y);
  col=mix(col,mix(col,vec3(.88,.94,1.),.38),snow);
  col=(col-.34)*1.09+.34;
  float d=length(P.xz-eye.xz)/span;
  float haze=clamp(.25*d+smoothstep(.69,1.46,d),0.,1.);
  gl_FragColor=vec4(mix(col*light+vec3(.015,.04,.078)*snow,vec3(.78,.845,.91),haze),1.);
 }`},{attributes:['position','uv'],uniforms:['worldViewProjection','eye','span'],samplers:['mosaic']})
 let tex=B.RawTexture.CreateRGBATexture(new Uint8Array(rgba.buffer),256,256,scene,true,false,B.Texture.TRILINEAR_SAMPLINGMODE)
 if(t.detail){
  tex.dispose()
  tex=new B.DynamicTexture('near imagery',t.detail,scene,true,B.Texture.TRILINEAR_SAMPLINGMODE)
  tex.update(false)
 }
 tex.anisotropicFilteringLevel=8
 t.tex=tex
 tex.wrapU=tex.wrapV=B.Texture.CLAMP_ADDRESSMODE
 mat.backFaceCulling=false;mat.setTexture('mosaic',tex).setFloat('span',t.size).setVector3('eye',scene.activeCamera.position)
 mesh.material=mat;mesh.isPickable=false;mesh.freezeWorldMatrix()
 return mesh
}
export async function stream(scene,cam,place){
 const [,lat,lon,yaw]=place
 const size=40075016.686*Math.cos(lat*D)/count
 const X=(lon+180)/360*count,Y=(1-Math.asinh(Math.tan(lat*D))/Math.PI)/2*count
 const tiles=new Map(),jobs=[],status=document.getElementById('gps')
 const sky=B.MeshBuilder.CreateSphere('horizon',{diameter:180000,segments:24},scene)
 sky.infiniteDistance=true;sky.isPickable=false
 const skyMat=new B.ShaderMaterial('air',scene,{
  vertexSource:`precision highp float; attribute vec3 position; uniform mat4 worldViewProjection;varying vec3 ray;
  void main(){ray=position;gl_Position=worldViewProjection*vec4(position,1.);}`,
  fragmentSource:`precision highp float;varying vec3 ray;uniform sampler2D sky;
  void main(){vec3 r=normalize(ray);float y=max(0.,r.y);
   vec3 col=mix(vec3(.78,.845,.91),vec3(.035,.21,.46),1.-exp(-y*5.));
   vec3 c=texture2D(sky,vec2(.5+atan(r.x,r.z)/6.283,.5-asin(y)/3.14159)).rgb;
   col=mix(col,c,smoothstep(.01,.4,y)*.43);
   gl_FragColor=vec4(col,1.);}`},{attributes:['position'],uniforms:['worldViewProjection'],samplers:['sky']})
 skyMat.setTexture('sky',new B.Texture('../everestclimb/sky.webp',scene,false,false))
 skyMat.backFaceCulling=false;sky.material=skyMat
 let active=0,last='',retry=0
 // Request a finer 3x3 patch only once the base terrain is available.
 let refining=false,detailDelay=0
 async function refine(u,v){
  if(refining||active||performance.now()<detailDelay)return
  const a=Math.floor(u*4),b=Math.floor(v*4)
  for(const [di,dj] of [[0,0],[0,-1],[1,0],[-1,0],[0,1],[1,-1],[-1,-1],[1,1],[-1,1]]){
   const i=a+di,j=b+dj,t=tiles.get(key(i/4,j/4)),id=i+','+j
   if(!t?.mesh||t.loaded?.has(id))continue
   refining=true
   try{
    const rgb=await pixels('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/13/'+j+'/'+(wrap(i/4)*4)+'.jpg',AbortSignal.timeout(12000))
    if(tiles.get(t.key)!==t)return
    if(!t.detail){
     const c=document.createElement('canvas')
     c.width=c.height=256
     c.getContext('2d').putImageData(new ImageData(t.rgb,256),0,0)
     t.detail=document.createElement('canvas')
     t.detail.width=t.detail.height=1024
     t.detail.getContext('2d').drawImage(c,0,0,1024,1024)
     t.loaded=new Set()
     t.tex.dispose()
     t.tex=new B.DynamicTexture('near imagery',t.detail,scene,true,B.Texture.TRILINEAR_SAMPLINGMODE)
     t.tex.anisotropicFilteringLevel=8
     t.tex.wrapU=t.tex.wrapV=B.Texture.CLAMP_ADDRESSMODE
     t.mesh.material.setTexture('mosaic',t.tex)
    }
    t.detail.getContext('2d').putImageData(new ImageData(rgb,256),256*(i-4*t.i),256*(j-4*t.j))
    t.tex.update(false)
    t.loaded.add(id)
   }catch(err){detailDelay=performance.now()+30000;console.warn('Using base imagery',err)}
   finally{refining=false}
   return
  }
 }
 const key=(x,y)=>Math.floor(x)+','+Math.floor(y)
 function pump(){
  while(active<3&&jobs.length){
   const t=jobs.shift()
   if(!tiles.has(t.key)||tiles.get(t.key)!==t)continue
   active++
   const abort=t.abort=new AbortController(),timer=setTimeout(()=>abort.abort(),18000)
   const x=wrap(t.i),y=t.j
   Promise.all([
    pixels('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/11/'+x+'/'+y+'.png',abort.signal),
    pixels('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/11/'+y+'/'+x+'.jpg',abort.signal)
   ]).then(([dem,rgb])=>{
    if(tiles.get(t.key)!==t)return
    const h=new Float32Array(65536)
    for(let i=0;i<h.length;i++)h[i]=Math.max(0,dem[4*i]*256+dem[4*i+1]+dem[4*i+2]/256-32768)
    t.h=h;t.rgb=rgb
    t.mesh=build(scene,t,rgb,t.stride)
   }).catch(err=>{
    abort.abort()
    if(tiles.get(t.key)!==t)return
    console.warn('Stream interrupted',t.key,err)
    t.failed=true;t.retryAt=performance.now()+30000;retry=retry?Math.min(retry,t.retryAt):t.retryAt
   }).finally(()=>{clearTimeout(timer);active--;pump()})
  }
 }
 function update(pos,s){
  const u=X+pos.x/size,v=Y-pos.z/size
  const a=Math.round(u),b=Math.round(v)
  const batch=key(a,b)
  if(last!==batch||retry&&retry<=performance.now()){
   last=batch;retry=0
   for(const [id,t] of tiles){
    if(t.i<a-2||t.i>a+1||t.j<b-2||t.j>b+1||t.failed&&performance.now()>=t.retryAt){
     tiles.delete(id);t.abort?.abort();t.mesh?.dispose(false,true)
    }else if(t.failed)retry=retry?Math.min(retry,t.retryAt):t.retryAt
   }
   for(let j=b-2;j<=b+1;j++)for(let i=a-2;i<=a+1;i++){
    const id=key(i,j),stride=(i===a||i===a-1)&&(j===b||j===b-1)?1:2
    if(j<0||j>=count)continue
    const old=tiles.get(id)
    if(old){
     if(old.mesh&&old.stride!==stride){
      old.mesh.dispose(false,true);old.mesh=build(scene,old,old.rgb,stride)
     }
     old.stride=stride;continue
    }
    const t={key:id,i,j,x:(i-X)*size,z:(Y-j)*size,size,stride}
    tiles.set(id,t);jobs.push(t)
   }
   const score=t=>Math.hypot(t.i+.5-u,t.j+.5-v)-.24*((t.i+.5-u)*Math.sin(s.yaw)-(t.j+.5-v)*Math.cos(s.yaw))
   jobs.sort((a,b)=>score(a)-score(b));pump()
  }
  if(s.clock>0)refine(u,v)
  let ready=0
  for(const t of tiles.values())if(t.mesh){ready++;t.mesh.material.setVector3('eye',cam.position)}
  const latitude=Math.atan(Math.sinh(Math.PI*(1-2*v/count)))/D
  const line=latitude.toFixed(4)+'°  '+(wrap(u)*360/count-180).toFixed(4)+'°  ·  '+ready+'/'+tiles.size+' tiles'+(retry?' · Retry pending':'')
  if(status.textContent!==line)status.textContent=line
 }
 function ground(x,z){
  const u=X+x/size,v=Y-z/size,t=tiles.get(key(u,v))
  if(!t?.mesh)return NaN
  const a=(u-t.i)*256,b=(v-t.j)*256,i=Math.floor(a),j=Math.floor(b)
  const k=j*256+i,r=i===255?0:1,d=j===255?0:256,h=t.h
  return ((1-a+i)*h[k]+(a-i)*h[k+r])*(1-b+j)+((1-a+i)*h[k+d]+(a-i)*h[k+d+r])*(b-j)
 }
 function safe(pos){
  return [[0,0],[150,0],[-150,0],[0,150],[0,-150],[150,150],[-150,-150],[-150,150],[150,-150]].every(([x,z])=>Number.isFinite(ground(pos.x+x,pos.z+z)))
 }
 const origin={x:0,z:0}
 update(origin,{yaw:yaw*D})
 const start=performance.now()
 while(!safe(origin)||[...tiles.values()].some(t=>t.stride===1&&!t.mesh&&!t.failed)){
  if(performance.now()-start>35000||tiles.get(key(X,Y))?.failed)throw Error('Stream unavailable')
  await new Promise(r=>setTimeout(r,120))
 }
 return {ground,update,safe}
}
