import {ground,line,end} from './world.js'
const B=BABYLON,V=B.Vector3,M=B.MeshBuilder
export function gear(scene,cam){
 const mats={},groups={}
 function mat(hex){
  if(!mats[hex]){
   const m=mats[hex]=new B.StandardMaterial(hex,scene)
   m.diffuseColor=B.Color3.FromHexString('#'+hex)
   m.specularColor=new B.Color3(.15,.15,.15)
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
 const point=z=>new V(line(z),[-1,-.5,0,.5,1].reduce((sum,t)=>sum+ground(line(z+t),z+t),0)/5+.65,z)
 let prev=point(0)
 for(let z=0;z<=end;z+=.5){
  const p=point(z);p.y-=.17*Math.sin(Math.PI*(z%10)/10)
  if(z)rod(prev,p,.023,'ff4813')
  prev=p
  if(z%10===0){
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
 for(let i=0;i<1350;i++){
  const z=rnd()*635,x=line(z)+(rnd()<.5?-1:1)*(2.4+rnd()*19),r=.12+rnd()**3*2.2
  const o=M.CreateIcoSphere('shale',{subdivisions:1,radius:r,flat:true},scene)
  o.scaling.set(1,.45+rnd()*.6,.74);o.rotation.set(-.45,rnd(),rnd()-.5)
  attach(o,new V(x,ground(x,z)-.32*r,z),rnd()<.7?'41424a':'939eb3')
 }
 // Wind-torn strings of prayer flags at the summit and staging area.
 for(const z of [-3,618]){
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
 for(const meshes of Object.values(groups))B.Mesh.MergeMeshes(meshes,true,true)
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
 return axe
}
