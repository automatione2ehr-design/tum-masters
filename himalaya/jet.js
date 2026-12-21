// The source AC3D file is kept intact and read directly at runtime.
// The Citation coordinates use aft, up, left. Babylon uses right, up, forward.
const B=BABYLON,V=B.Vector3
export async function jet(scene){
 const root=new B.TransformNode('Citation II',scene)
 const sun=new B.DirectionalLight('sun',new V(.45,-.39,1),scene)
 sun.intensity=1.13;sun.diffuse=new B.Color3(1,.846,.68)
 const sky=new B.HemisphericLight('sky',V.Up(),scene)
 sky.intensity=.84;sky.diffuse=new B.Color3(.78,.85,1);sky.groundColor=new B.Color3(.43,.51,.62)
 const response=await fetch('citation/Citation.ac.bin')
 const source=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).text()
 const parts=new Map(),materials=new Map(),pivots=new Map()
 const origin=new V(0,0,0)
 const pivot=(name,p)=>{
  if(!pivots.has(name)){
   const node=new B.TransformNode(name,scene)
   node.parent=root;node.position.copyFrom(p);pivots.set(name,node)
  }
  return pivots.get(name)
 }
 for(const block of source.split('OBJECT poly').slice(1)){
  const name=block.match(/name "([^"]+)"/)?.[1]||''
  if(/^(beacon|nav|strobe).*light$|corona|dazzle|\.axis|\.inside|\.fast|\.medium|\.off|\.positions|baggage.comp|\.area/.test(name))continue
  const texture=block.match(/texture "([^"]+)"/)?.[1].split('/').pop()
  const tex=/glass|cockpit.window/.test(name)?'glass':['Lv2.png','wheel.png','lights.png'].includes(texture)?texture:'metal'
  const side=name.includes('left')?-1:1
  let group=root
  if(/^gear.nose/.test(name))group=pivot('nose',new V(0,-.41,4.86))
  else if(/^gear\./.test(name))group=pivot('gear'+side,new V(side*2.58,-.35,-.73))
  else if(/wing.*\.flap(\.tab)?$/.test(name))group=pivot('flap'+side,new V(3*side,-.37,-1.4))
  else if(/wing.*\.aileron/.test(name))group=pivot('roll'+side,new V(side*6,-.1,-1.07))
  else if(/^elevator/.test(name))group=pivot('pitch',new V(0,1.1,-6.11))
  else if(/^rudder/.test(name))group=pivot('yaw',new V(0,1.7,-6.4))
  else if(name.endsWith('.fan.slow'))group=pivot('fan'+side,new V(side*1.28875,.44913,-1.700335))
  else if(name.endsWith('.turbine.slow'))group=pivot('turbine'+side,new V(side*1.28875,.38893,-3.42429))
  const center=group===root?origin:group.position
  const key=group.name+tex
  if(!parts.has(key))parts.set(key,{group,tex,positions:[],uvs:[],indices:[]})
  const {positions,uvs,indices}=parts.get(key)
  const rows=block.split('numvert ')[1]?.split('\n')
  if(!rows)continue
  const count=+rows[0],verts=[],used=new Map()
  for(let i=1;i<=count;i++){
   const [x,y,z]=rows[i].trim().split(/\s+/).map(Number)
   verts.push([-z-center.x,y-.4-center.y,6.62-x-center.z])
  }
  for(let i=count+1;i<rows.length;i++){
   if(rows[i].startsWith('kids'))break
   if(!rows[i].startsWith('refs '))continue
   const len=+rows[i].slice(5),face=[]
   for(let j=0;j<len;j++){
    const line=rows[++i]
    if(!used.has(line)){
     const [k,u,v]=line.trim().split(/\s+/).map(Number)
     used.set(line,positions.length/3);positions.push(...verts[k]);uvs.push(u,v)
    }
    face.push(used.get(line))
   }
   for(let j=2;j<len;j++)indices.push(face[0],face[j-1],face[j])
  }
 }
 for(const {group,tex,positions,uvs,indices} of parts.values()){
  if(!indices.length)continue
  if(!materials.has(tex)){
   const m=new B.StandardMaterial(tex,scene)
   m.backFaceCulling=false;m.twoSidedLighting=true;m.specularPower=72;m.specularColor=new B.Color3(.22,.24,.27)
   if(tex.endsWith('.png'))m.diffuseTexture=new B.Texture('citation/'+tex,scene)
   else m.diffuseColor=B.Color3.FromHexString(tex==='glass'?'#081422':'#424750')
   if(tex==='glass'){
    const map=new B.Texture('../everestclimb/sky.webp',scene)
    map.coordinatesMode=B.Texture.EQUIRECTANGULAR_MODE;map.level=.32;m.reflectionTexture=map
   }
   materials.set(tex,m)
  }
  const mesh=new B.Mesh(group.name+tex,scene),data=new B.VertexData()
  data.positions=positions;data.uvs=uvs;data.indices=indices;data.normals=[]
  B.VertexData.ComputeNormals(positions,indices,data.normals)
  data.applyToMesh(mesh);mesh.material=materials.get(tex);mesh.parent=group;mesh.isPickable=false
 }
 let extension=0
 root.animate=(s,dt)=>{
  extension+=B.Scalar.Clamp(s.gear-extension,-dt*.61,dt*.61)
  if(s.onGround||s.clock<.15)extension=s.gear
  for(const [id,p] of pivots){
   const side=id.includes('-')?-1:1
   if(id.startsWith('fan'))p.rotation.z+=dt*(9+28*s.throttle)
   if(id.startsWith('turbine'))p.rotation.z+=dt*(15+36*s.throttle)
   if(id.startsWith('gear'))p.rotation.z=side*1.49*extension
   if(id==='nose')p.rotation.x=1.57*extension
   if(id.startsWith('roll'))p.rotation.x=-side*.19*s.bank
   if(id.startsWith('flap'))p.rotation.x=-.42*extension
   if(id==='pitch')p.rotation.x=.38*s.pitch
   if(id==='yaw')p.rotation.y=.17*s.bank
  }
  sun.intensity=1.12-.65*s.storm
 }
 return root
}
