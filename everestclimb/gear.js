const B=BABYLON,V=B.Vector3,M=B.MeshBuilder
export function gear(scene,cam,r,casters){
 const {line,ground,height,gap,spans,id,end}=r
 const mats={},groups={}
 // Small-scale weave and brushed hardware break up broad specular highlights.
 const fabric=new B.DynamicTexture('ripstop',256,scene,true)
 const ctx=fabric.getContext('2d'),pix=ctx.createImageData(256,256)
 for(let i=0;i<65536;i++){
  const x=i%256,y=i>>8
  const tone=213+Math.random()*39+((x+y)%2?0:-18)-(x%24<2||y%24<2?19:0)
  pix.data.set([tone,tone,tone,255],i*4)
 }
 ctx.putImageData(pix,0,0);fabric.update();fabric.uScale=3;fabric.vScale=2
 fabric.wrapU=fabric.wrapV=B.Texture.WRAP_ADDRESSMODE
 function mat(hex){
  if(!mats[hex]){
   const m=mats[hex]=new B.StandardMaterial(hex,scene)
   m.diffuseColor=B.Color3.FromHexString('#'+hex)
   const metal=['929fa9','b0bbc6','b1bcbe','c7cbd2','98a6af','8797a8'].includes(hex)
   if(!metal)m.diffuseTexture=fabric
   m.specularColor=metal?new B.Color3(.77,.81,.85):new B.Color3(.086,.086,.086)
   m.specularPower=metal?72:18
  }return mats[hex]
 }
 function attach(o,pos,color,parent){
  o.position=pos;o.material=mat(color)
  if(parent)o.parent=parent
  else (groups[color]??=[]).push(o)
  return o
 }
 function rod(a,b,r,col,parent){
  const d=b.subtract(a),o=M.CreateCylinder('shaft',{diameter:r*2,height:d.length(),tessellation:10},scene)
  o.rotationQuaternion=B.Quaternion.FromUnitVectorsToRef(V.Up(),d.normalize(),new B.Quaternion())
  return attach(o,V.Center(a,b),col,parent)
 }
 function ball(p,x,y,z,col,parent){
  const o=M.CreateSphere('form',{segments:8},scene);o.scaling.set(x,y,z)
  return attach(o,p,col,parent)
 }
 const point=z=>new V(line(z)+(gap(z)?.36:0),[-1,-.5,0,.5,1].reduce((sum,t)=>sum+ground(line(z+t),z+t),0)/5+.65,z)
 let prev=point(0)
 for(let z=0;z<=end;z+=.5){
  const p=point(z);p.y-=.17*Math.sin(Math.PI*(z%10)/10)
  if(z)rod(prev,p,.023,'ff4813')
  prev=p
  if(z%10===0&&!gap(z)){
   rod(p.add(new V(0,-.86,0)),p.add(new V(0,.32,0)),.041,'303a4a')
   rod(p.add(new V(0,.1,0)),p.add(new V(0,.33,0)),.047,'ff9524')
   ball(p,.15,.1,.11,'c7cbd2')
   if(z%40===0||z===end){
    rod(p,p.add(new V(0,1.5,0)),.022,'222431')
    const flag=M.CreatePlane('marker',{width:.65,height:.37},scene)
    attach(flag,p.add(new V(.32,1.27,0)),'ff5720');flag.material.backFaceCulling=false
   }
  }
 }
 let seed=39
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)

 for(const [a,b] of spans){
  const A=new V(line(a),height(a)+.13,a),D=new V(line(b),height(b)+.13,b)
  const side=V.Cross(V.Up(),D.subtract(A)).normalize()
  for(const dir of [-1,1]){
   const off=side.scale(.36*dir)
   rod(A.add(off),D.add(off),.037,'b0bbc6')
   for(let j=0;j<=4;j++){
    const p=V.Lerp(A,D,j/4).add(off)
    rod(p,p.add(new V(0,.76,0)),.017,'566371')
   }
   rod(A.add(off).add(new V(0,.76,0)),D.add(off).add(new V(0,.76,0)),.015,'ff9228')
  }
  const steps=Math.ceil(V.Distance(A,D)/.26)
  for(let k=0;k<=steps;k++){
   const p=V.Lerp(A,D,k/steps)
   rod(p.subtract(side.scale(.36)),p.add(side.scale(.36)),.038,'b1bcbe')
  }
 }
 if([0,2,4].includes(id)){
  for(let i=0;i<(id===0?16:6);i++){
   const z=-4+Math.floor(i/2)*4.7,x=line(z)+(i%2?1:-1)*(4.4+rnd()*3)
   const y=ground(x,z)-.24,c=new V(x,y,z)
   const tent=attach(M.CreateSphere('expedition tent',{slice:.5,segments:12,diameterX:4.5,diameterY:4.1,diameterZ:3.7},scene),c,i%3?'f39416':'d94716')
   tent.material.backFaceCulling=false
   for(const t of [-.8,.8]){
    let last
    for(let j=0;j<=18;j++){
     const a=j*Math.PI/18
     const p=c.add(new V(2.29*Math.cos(a)*Math.cos(t),2.08*Math.sin(a),1.99*Math.cos(a)*Math.sin(t)))
     if(last)rod(last,p,.038,'383531')
     last=p
    }
   }
   const dx=i%2?-1:1
   ball(c.add(new V(dx*1.87,.4,0)),.87,2.36,1.49,'343539')
   for(const side of [-1,1]){
    rod(c.add(new V(dx*2.15,.21,side*.52)),c.add(new V(dx*2.15,1.12,side*.28)),.022,'f8be62')
    rod(c.add(new V(dx*2.15,1.12,side*.28)),c.add(new V(dx*2,1.44,0)),.021,'f8be62')
   }
   for(const k of [-1,1])rod(c.add(new V(dx*.9,1.48,k*1.04)),c.add(new V(dx*2.65,-.1,k*1.64)),.013,'e8b15a')
  }
 }
 // Wind-torn strings of prayer flags at the summit and staging area.
 for(const z of (id===7?[end-3]:id===0?[5]:[-2])){
  for(const x of [-3,3]){
   const p=new V(x+line(z),ground(line(z),z),z)
   rod(p.add(new V(0,-2,0)),p.add(new V(0,2.3,0)),.035,'333843')
  }
  for(let i=0;i<20;i++){
   const x=i*.3-3,p=new V(x+line(z),ground(line(z),z)+1.48+.065*x*x,z)
   const f=attach(M.CreatePlane('cloth',{width:.28,height:.39},scene),p,['2054c1','ffffff','e32812','1a955a','f4ba24'][i%5])
   f.rotation.x=.3+rnd()*.55;f.rotation.z=rnd()*.3;f.material.backFaceCulling=false
   rod(p.add(new V(-.15,.18,0)),p.add(new V(.15,.18+.039*x,0)),.012,'333843')
  }
 }
 for(const meshes of Object.values(groups))casters.push(B.Mesh.MergeMeshes(meshes,true,true))
 const axe=new B.TransformNode('ice axe',scene);axe.parent=cam
 const black='18212c',metal='929fa9'
 rod(new V(0,-.33,0),new V(0,.22,0),.019,'ee6321',axe)
 rod(new V(0,-.16,0),new V(0,.04,0),.024,black,axe)
 rod(new V(-.12,.19,.05),new V(.068,.218,-.03),.017,metal,axe)
 rod(new V(-.12,.19,.05),new V(-.182,.137,.09),.011,black,axe)
 for(let i=0;i<6;i++)rod(new V(-.12+i*.013,.18,.05),new V(-.127+i*.013,.16,.05),.004,black,axe)
 ball(new V(0,.21,0),.065,.058,.058,black,axe)
 ball(new V(.02,-.055,-.021),.126,.145,.127,black,axe)
 for(let i=0;i<4;i++)ball(new V(-.026,-i*.029,.001),.073,.039,.079,'303845',axe)
 ball(new V(.018,-.017,-.059),.057,.102,.058,black,axe).rotation.z=.74
 rod(new V(.19,-.29,-.29),new V(.046,-.089,-.06),.085,'df5016',axe)
 rod(new V(.081,-.14,-.116),new V(.045,-.09,-.06),.09,black,axe)
 // Ferrule, adze, ribbed grip, stitched knuckles and a second hand on the ascender.
 const adze=M.CreateBox('adze',{width:.087,height:.011,depth:.06},scene)
 attach(adze,new V(.098,.217,-.04),'a4adb5',axe);adze.rotation.z=-.12
 for(const y of [.059,.17,.179,.188])rod(new V(0,y,0),new V(0,y+.006,0),.021,black,axe)
 for(let i=0;i<6;i++)rod(new V(0,.077+i*.01,0),new V(0,.081+i*.01,0),.0194,'faac45',axe)
 ball(new V(.003,.212,-.029),.019,.019,.012,metal,axe)
 const left=new B.TransformNode('ascender',scene);left.parent=cam
 for(const hand of [left,axe]){
  const sign=hand===left?-1:1
  for(let k=0;k<4;k++){
   ball(new V(-sign*.031,.001-k*.029,.004),.069,.035,.075,'303844',hand)
   ball(new V(-sign*.045,.004-k*.029,-.013),.048,.03,.046,'1a2028',hand)
   rod(new V(-sign*.06,.01-k*.029,-.023),new V(-sign*.031,.01-k*.029,-.035),.0024,'b49764',hand)
  }
  rod(new V(sign*.069,-.116,-.092),new V(sign*.08,-.13,-.107),.095,'df9e38',hand)
  for(let k=0;k<4;k++)ball(new V(sign*(.096+k*.031),-.156-k*.032,-.125-k*.042),.195,.181,.19,'d94e12',hand)
 }
 ball(new V(-.02,-.054,-.019),.129,.15,.126,black,left)
 ball(new V(-.011,-.018,-.055),.071,.11,.068,'3a3d40',left).rotation.z=-.6
 rod(new V(-.15,-.24,-.24),new V(-.047,-.09,-.06),.086,black,left)
 rod(new V(0,-.13,0),new V(0,.06,0),.021,'feb033',left)
 rod(new V(0,.03,0),new V(.052,.055,0),.015,metal,left)
 rod(new V(.052,.05,0),new V(.052,-.08,0),.011,metal,left)
 rod(new V(.052,-.08,0),new V(0,-.11,0),.011,metal,left)
 const boots=[-1,1].map(dir=>{
  const foot=new B.TransformNode('crampon',scene)
  ball(new V(0,.13,0),.183,.175,.334,'252a30',foot)
  ball(new V(0,.215,-.067),.17,.25,.18,'f18116',foot)
  for(let i=-1;i<=1;i++)rod(new V(-.074,.186,i*.04),new V(.074,.186,i*.04),.011,'a8976e',foot)
  for(const s of [-1,1]){
   rod(new V(.06*s,.075,-.15),new V(.06*s,.075,.18),.014,'98a6af',foot)
   rod(new V(.06*s,.075,.16),new V(.065*s,.024,.25),.013,'8797a8',foot)
   for(let k=-1;k<=1;k++)rod(new V(.06*s,.075,.1*k),new V(.077*s,0,.1*k),.009,metal,foot)
  }
  return foot
 })
 return {axe,left,boots}
}
