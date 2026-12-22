import {alpine} from './alpine.js?v=18'
const B=BABYLON,V=B.Vector3,M=B.MeshBuilder
export function gear(scene,cam,r,casters,contact){
 const {line,ground,height,gap,spans,id,end}=r
 const {PI,sin,cos,pow}=Math
 const mats={},groups={}
 // Weave, abrasion and machining marks use independent UV scales.
 function pattern(name,size,make,us,vs,bump=false){
  const t=new B.DynamicTexture(name,size,scene,true)
  const ctx=t.getContext(),p=ctx.createImageData(size,size)
  let seed=257
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const i=(x+size*y)*4,v=make(x,y,random)
   if(bump){
    p.data[i]=128+(v-204)*.47;p.data[i+1]=128+(random()-.5)*27;p.data[i+2]=252
   }else p.data[i]=p.data[i+1]=p.data[i+2]=v
   p.data[i+3]=255
  }
  ctx.putImageData(p,0,0);t.update()
  t.wrapU=t.wrapV=B.Texture.WRAP_ADDRESSMODE;t.uScale=us;t.vScale=vs;t.anisotropicFilteringLevel=4
  return t
 }
 const weave=(x,y,r)=>215+r()*31-((x+y)%2)*18-(x%32<2||y%32<2?13:0)+7*Math.sin(.09817*(x+y))
 const fabric=pattern('ripstop',256,weave,1,2)
 const twill=pattern('twill',256,weave,1,1,true)
 const scuff=(x,y,r)=>202+31*r()+12*Math.sin(x*1.92)+9*Math.sin(x*.12+y*.04)-(r()<.005?55:0)
 const steel=pattern('brushed alloy',256,scuff,1,1)
 const knurl=pattern('dry grip',256,(x,y,r)=>180+r()*45+31*sin((x+y)*.78)*sin((x-y)*.78),1,1,true)
 const rope=pattern('braided sheath',128,(x,y,r)=>{
  const a=(x+y)%32,b=(x-y+128)%32
  return 176+r()*30+35*cos(.39*(a<16?b:a))+(b<4?45:0)
 },1,5)
 const stamp=pattern('block printed cotton',256,(x,y,r)=>{
  const edge=Math.min(x,y,255-x,255-y),u=x-128,v=y-128,d=Math.hypot(u,v)
  const ring=d<65&&Math.cos(d*.43+4*Math.sin(Math.atan2(v,u)*8))>.27
  const ink=edge===18||edge===12||ring||((y%9)<3&&x%12>3&&d>68&&edge>25)
  return (ink?95:196)+r()*47
 },1,1)
 const banners=['2e5197','e6dfc7','b93224','298766','e6af28']
 function mat(hex){
  if(!mats[hex]){
   const m=mats[hex]=new B.StandardMaterial(hex,scene)
   m.diffuseColor=B.Color3.FromHexString('#'+hex)
   const metal=['929fa9','b0bbc6','b1bcbe','c7cbd2','a4adb5','98a6af','8797a8'].includes(hex)
   const glove=['18212c','1a2028','303844','303845','3a3d40'].includes(hex)
   m.diffuseTexture=metal?steel:banners.includes(hex)?stamp:hex==='ff4813'?rope:fabric
   if(glove)m.bumpTexture=knurl
   if(['17283a','293950','ba491c','ee941c','d89e1d','cc4c16','d94e12','28303a'].includes(hex))m.bumpTexture=twill
   if(metal)m.diffuseColor.scaleInPlace(.89)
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
  const d=b.subtract(a),o=M.CreateCylinder('shaft',{diameter:r*2,height:d.length(),tessellation:parent?10:7},scene)
  o.rotationQuaternion=B.Quaternion.FromUnitVectorsToRef(V.Up(),d.normalize(),new B.Quaternion())
  return attach(o,V.Center(a,b),col,parent)
 }
 function ball(p,x,y,z,col,parent){
  const o=M.CreateSphere('form',{segments:parent?8:4},scene);o.scaling.set(x,y,z)
  return attach(o,p,col,parent)
 }
 const point=z=>{
  const offset=spans.reduce((o,[a,b])=>Math.max(o,.36*Math.max(0,Math.min(1,z-a+1.5,b-z+1.5))),0)
  const y=[-1,-.5,0,.5,1].reduce((sum,t)=>sum+ground(line(z+t),z+t),0)/5
  return new V(line(z)+offset,y+.65,z)
 }
 let prev=point(0)
 for(let z=0;z<=end;z+=.5){
  const p=point(z);p.y-=.17*Math.sin(Math.PI*(z%10)/10)
  if(z)rod(prev,p,.016,'ff4813')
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
    rod(p,p.add(new V(0,.075,0)),.042,'202732')
    for(let turn=0;turn<3;turn++)ball(p.add(new V(0,.71+.021*turn,0)),.074,.028,.076,'d18a31')
   }
   rod(A.add(off).add(new V(0,.76,0)),D.add(off).add(new V(0,.76,0)),.015,'ff9228')
  }
  // Extend each rail onto the snow bank, with a pair of crossbars and
  // buried pickets so even uneven lips have a visible bearing point.
  for(const [edge,dir] of [[A,-1],[D,1]]){
   const z=edge.z+dir*.85,tip=new V(line(z),ground(line(z),z)+.06,z)
   for(const sign of [-1,1]){
    const offset=side.scale(.36*sign)
    const seat=tip.add(offset)
    rod(edge.add(offset),seat,.038,'b0bbc6')
    rod(seat.add(new V(0,-.49,0)),seat.add(new V(0,.16,0)),.034,'303a4a')
    rod(seat.add(new V(0,.10,0)),seat.add(new V(0,.17,0)),.042,'ff9524')
   }
   for(let j=1;j<=3;j++){
    const p=V.Lerp(edge,tip,j/3)
    rod(p.subtract(side.scale(.36)),p.add(side.scale(.36)),.031,'b1bcbe')
   }
  }
  const steps=Math.ceil(V.Distance(A,D)/.26)
  for(let k=0;k<=steps;k++){
   const p=V.Lerp(A,D,k/steps)
   rod(p.subtract(side.scale(.36)),p.add(side.scale(.36)),.029,'b1bcbe')
   for(const edge of [-1,1]){
    const cap=p.add(side.scale(.36*edge))
    ball(cap,.088,.084,.091,'566371')
    ball(cap.add(new V(0,.035,0)),.045,.027,.044,'c7cbd2')
   }
  }
 }
 // Panels use curved seams and sag between tensioned poles.
 const flags=[]
 function panel(label,n,m,point,color,reverse=false){
  const pos=[],indices=[],uv=[],normals=[]
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
   const u=i/n,v=j/m,k=j*(n+1)+i
   pos.push(...point(u,v).asArray());uv.push(u,v)
   if(i&&j)indices.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
  }
  if(reverse)indices.reverse()
  B.VertexData.ComputeNormals(pos,indices,normals)
  const mesh=new B.Mesh(label,scene)
  Object.assign(new B.VertexData(),{positions:pos,normals,indices,uvs:uv}).applyToMesh(mesh)
  if(label==='prayer flag'){
   mesh.material=mat(color)
   mesh.setVerticesData('position',pos,true);mesh.setVerticesData('normal',normals,true)
   flags.push({mesh,base:pos.slice(),xyz:pos,i:flags.length})
  }else attach(mesh,V.Zero(),color)
  mesh.material.backFaceCulling=false;mesh.material.twoSidedLighting=true
  return mesh
 }
 if([0,2,4,5].includes(id)){
  for(let i=0;i<(id===0?16:id===5?2:6);i++){
   const z=(id===5?7:-4)+Math.floor(i/2)*4.7+(rnd()-.5)*.65
   const x=line(z)+(i%2?1:-1)*(id===5?3.1:4.4+rnd()*3)
   const y=ground(x,z)-.16
   const radius=(id===5?1.25:1.7)+rnd()*.53,H=1.48+rnd()*.41,rot=(i%2?PI:0)+.47*(rnd()-.5)
   const shell=['ba491c','ee941c','d89e1d','cc4c16'][i%4]
   contact(x,z,radius*1.36,radius*1.16,1)
   const point=(a,t,lift=0)=>{
    const v=t*PI*.5
    const stress=sin(4*a+PI/2)**2
    const fold=.008*cos(6*a+9*t)*sin(49*t+3*a)+.012*sin(52*a+3*t)*sin(11*t+8*a)+.014*sin(24*a-2*t)
    const rad=radius*pow(Math.max(0,cos(v)),.87)*(1-stress*.07*sin(PI*t)+fold*(1-t))+lift
    return new V(x+rad*cos(a+rot),y+H*sin(v)-.046*stress*sin(PI*t)+.46*Math.min(0,t),z+rad*sin(a+rot))
   }
   // Reinforced door tabs and strapped duffels at selected tents.
   for(const sign of [-1,1]){
    for(let k=0;k<5;k++){
     const edge=point(sign*.33,.15+.082*k,.021)
     ball(edge,.034,.045,.033,'b49764')
    }
   }
   if(i%3===0){
    const bag=point(1.18,.02,.54)
    bag.y=ground(bag.x,bag.z)+.16
    ball(bag,.44,.36,.83,'28303a')
    for(const off of [-.19,.19]){
     const a=bag.add(new V(0,0,off))
     ball(a,.453,.373,.062,'dca43d')
     ball(a.add(new V(0,.181,0)),.065,.047,.078,'303845')
    }
    contact(bag.x,bag.z,.4,.61,.8)
   }
   for(let seg=0;seg<8;seg++){
    const a=(seg-.5)*PI/4
    const surface=(u,v)=>point(a+u*PI/4,v*.81+.11)
    panel('flysheet',14,13,surface,seg===0?'28303a':shell,true)
    panel('snow skirt',14,3,(u,v)=>point(a+u*PI/4,-.22+v*.33,.015),'293440',true)
    for(let j=0;j<13;j++){
     const p=point(a,j/13,.018),q=point(a,(j+1)/13,.018)
     rod(p,q,seg%2?.012:.018,seg%2?'64442e':'202732')
     if(j%4===1)ball(p,.048,.078,.048,'beb89e')
    }
    if(seg%2===0){
     const p=point(a,.48,.035),q=point(a,.1,.74)
     q.y=ground(q.x,q.z)
     rod(p,q,.007,'dca43d');rod(q,q.add(new V(0,.12,.025)),.014,'34383c')
    }
   }
   for(const sign of [-1,1]){
    let prev
    for(let k=0;k<=14;k++){
     const f=k/14,p=point(sign*.32*cos(f*1.57),.08+.54*f,.049)
     if(prev)rod(prev,p,.013,'d2b88a')
     prev=p
    }
   }
   panel('roof vent',48,6,(u,v)=>point(2*PI*u,.77+.23*v,.105*(1-v)).add(new V(0,.055,0)),i%3?'d6781b':'9e3719',true)
  }
 }
 // Wind-torn strings of prayer flags at the summit and staging area.
 for(const z of (id===7?[end-3]:id===0?[5]:[-2])){
  for(const x of [-3,3]){
   const p=new V(x+line(z),ground(line(z),z),z)
   rod(p.add(new V(0,-2,0)),p.add(new V(0,2.78,0)),.035,'333843')
  }
  for(let i=0;i<20;i++){
   const x=i*.3-3,p=new V(x+line(z),ground(line(z),z)+1.93+.065*x*x,z)
   const fold=rnd()*PI,h=.31+rnd()*.1
   panel('prayer flag',10,8,(u,v)=>p.add(new V(
    (u-.5)*.29+.083*v+.019*sin(u*12+v*7+fold)*v,
    .18-h*v+.039*x*(u-.5)+.021*v*cos(u*12+fold),
    .21*v+.026*sin(u*16+v*3+fold)*v
   )),banners[i%5])
   rod(p.add(new V(-.15,.18,0)),p.add(new V(.15,.18+.039*x,0)),.012,'333843')
  }
 }
 for(const meshes of Object.values(groups))casters.push(B.Mesh.MergeMeshes(meshes,true,true))
 const reach=new B.TransformNode('shoulder reach',scene);reach.parent=cam
 const axe=new B.TransformNode('ice axe',scene);axe.parent=reach
 const black='18212c',metal='929fa9'
 rod(new V(0,-.33,0),new V(0,.22,0),.019,'ee6321',axe)
 rod(new V(0,-.16,0),new V(0,.04,0),.024,black,axe)
 // Forged pick with a swept tip, serrated underside and a bevel on both faces.
 const outline=[[-.191,.127],[-.169,.174],[-.117,.211],[-.05,.231],[.034,.227],[.08,.222],[.08,.208],[.02,.197],[-.05,.198]]
 for(let j=0;j<8;j++){
  const x=-.053-j*.012,y=.197-j*.0036
  outline.push([x,y],[x-.011,y-.012],[x-.012,y-.003])
 }
 outline.push([-.174,.148])
 const blade=new B.Mesh('pick',scene),positions=[],indices=[],normals=[],uvs=[]
 const L=outline.length
 for(const side of [-1,1]){
  for(const [x,y] of outline){
   positions.push(x,y,-x*.31+side*(.002+.007*(x+.191)/.271))
   uvs.push((x+.191)/.271,(y-.127)/.105)
  }
 }
 for(let i=0;i<L;i++){
  const j=(i+1)%L
  indices.push(i,j,i+L,j,j+L,i+L)
 }
 // Triangulate the two profiles by clipping convex ears.
 const turn=(i,j,k)=>{
  const a=outline[i],b=outline[j],c=outline[k]
  return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
 }
 const rest=outline.map((_,i)=>i)
 while(rest.length>2){
  const idx=rest.findIndex((b,i)=>{
   const a=rest[(i+rest.length-1)%rest.length],c=rest[(i+1)%rest.length]
   return turn(a,b,c)<0&&!rest.some(k=>k!==a&&k!==b&&k!==c&&turn(a,b,k)<=0&&turn(b,c,k)<=0&&turn(c,a,k)<=0)
  })
  if(idx<0)break
  const a=rest[(idx+rest.length-1)%rest.length],b=rest[idx],c=rest[(idx+1)%rest.length]
  indices.push(a,b,c,c+L,b+L,a+L);rest.splice(idx,1)
 }
 B.VertexData.ComputeNormals(positions,indices,normals)
 Object.assign(new B.VertexData(),{positions,indices,normals,uvs}).applyToMesh(blade)
 attach(blade,V.Zero(),metal,axe);blade.material.backFaceCulling=false;blade.material.twoSidedLighting=true
 for(let i=0;i<4;i++){
  const a=outline[i],b=outline[i+1]
  rod(new V(a[0],a[1],-a[0]*.31),new V(b[0],b[1],-b[0]*.31),.0017,'c7cbd2',axe)
 }
 for(let i=0;i<3;i++){
  const x=-.042-i*.023
  ball(new V(x,.215-.004*i,-x*.31-.009),.011,.011,.005,'202732',axe)
 }
 // Slim forged head, wedged onto the shaft.
 rod(new V(0,.185,0),new V(0,.226,0),.0225,metal,axe)
 rod(new V(-.035,.2145,.0109),new V(.05,.215,-.0155),.0115,metal,axe)
 ball(new V(.036,-.045,-.024),.072,.142,.092,black,axe)
 // Ferrule, adze, ribbed grip, stitched knuckles and a second hand on the ascender.
 // The adze flares from the head to a thin, downturned cutting edge.
 const adze=M.CreateRibbon('adze',{pathArray:[1,-1].map(face=>Array.from({length:9},(_,i)=>i/8).map(t=>[t,face])).flatMap(row=>[-1,1].map(edge=>row.map(([t,face])=>
  new V(.04+.088*t,.216-.03*t*t+face*.0055*(1-.8*t),-.0124-.0273*t+edge*face*(.009+.021*t))))),closeArray:true,sideOrientation:B.Mesh.DOUBLESIDE},scene)
 attach(adze,V.Zero(),metal,axe)
 for(const y of [.059,.17,.179,.188])rod(new V(0,y,0),new V(0,y+.006,0),.021,black,axe)
 for(let i=0;i<6;i++)rod(new V(0,.077+i*.01,0),new V(0,.081+i*.01,0),.0194,'faac45',axe)
 ball(new V(.003,.212,-.029),.019,.019,.012,metal,axe)
 const left=new B.TransformNode('ascender',scene);left.parent=reach
 for(const hand of [left,axe]){
  const sign=hand===left?-1:1
  // Curled fingers wrap the shaft as tapered tubes, with padded knuckles.
  const curl=(k,from,to,rad,thick,y,drop)=>{
   const path=[]
   for(let i=0;i<=10;i++){
    const a=from+(to-from)*i/10
    path.push(new V(sign*rad*cos(a),y-drop*i/10,rad*sin(a)))
   }
   return attach(M.CreateTube('finger',{path,tessellation:12,cap:B.Mesh.CAP_ALL,
    radiusFunction:i=>thick*(1-.2*i/10)*(1+.07*sin(i*2.1))*Math.sqrt(Math.min(1,(10.35-i)/1.4))},scene),V.Zero(),k,hand)
  }
  for(let k=0;k<4;k++){
   const y=.004-k*.0305,size=[.0168,.0176,.0168,.0148][k]
   curl('18212c',-.55,3.75,.036,size,y,.005)
   const pad=ball(new V(sign*.049,y,.012),.022,.026,.036,'303844',hand);pad.rotation.y=-sign*.3
  }
  curl('303845',-1.0,-3.35,.040,.0185,.024,.018)
  // The wrist seal follows the glove. The forearm bends independently.
  const palm=new V(sign*.033,-.068,-.047),cuff=new V(sign*.084,-.137,-.116)
  rod(palm,cuff,.074,'18212c',hand)
  for(let i=0;i<3;i++){
   const a=V.Lerp(palm,cuff,.54+i*.14),b=V.Lerp(palm,cuff,.66+i*.14)
   rod(a,b,.078,i===1?'dca43d':'303845',hand)
  }
  for(let k=0;k<5;k++){
   const p=new V(sign*.034,-.03-k*.012,-.079)
   rod(p,p.add(new V(sign*.008,-.005,.001)),.0016,'b49764',hand)
  }
 }
 ball(new V(-.036,-.045,-.024),.072,.142,.092,black,left)
 rod(new V(0,-.13,0),new V(0,.06,0),.021,'feb033',left)
 rod(new V(0,.03,0),new V(.052,.055,0),.015,metal,left)
 rod(new V(.052,.05,0),new V(.052,-.08,0),.011,metal,left)
 rod(new V(.052,-.08,0),new V(0,-.11,0),.011,metal,left)
 const boots=[-1,1].map(dir=>{
  const foot=new B.TransformNode('crampon',scene)
  ball(new V(0,.13,0),.183,.175,.334,'252a30',foot)
  ball(new V(0,.215,-.067),.17,.25,.18,'f18116',foot)
  for(let i=-1;i<=1;i++)rod(new V(-.074,.186,i*.04),new V(.074,.186,i*.04),.011,'a8976e',foot)
  ball(new V(0,.061,0),.193,.055,.352,'18212c',foot)
  for(const h of [.214,.26,.299]){
   rod(new V(-.075,h,-.068),new V(.075,h,-.068),.016,'293950',foot)
   ball(new V(dir*.079,h,-.063),.03,.027,.061,'929fa9',foot)
  }
  for(const s of [-1,1]){
   rod(new V(.06*s,.075,-.15),new V(.06*s,.075,.18),.014,'98a6af',foot)
   rod(new V(.06*s,.075,.16),new V(.065*s,.024,.25),.013,'8797a8',foot)
   for(let k=-1;k<=1;k++)rod(new V(.06*s,.075,.1*k),new V(.077*s,0,.1*k),.009,metal,foot)
  }
  return foot
 })
 // Batch rigid pieces in joint-local space. Crampon, glove and axe motion
 // remain independent, without a separate draw for every tooth and stitch.
 for(const joint of [axe,left,...boots])batch(joint)
 function batch(joint){
  const batches=new Map()
  for(const part of joint.getChildMeshes(true)){
   if(!batches.has(part.material))batches.set(part.material,[])
   batches.get(part.material).push(part)
  }
  for(const list of batches.values()){
   if(list.length<2)continue
   for(const part of list)part.parent=null
   const merged=B.Mesh.MergeMeshes(list,true,true)
   merged.parent=joint
  }
 }
 const second=axe.clone('left tool',reach)
 second.scaling.x=-1
 const body=new B.TransformNode('expedition suit',scene)
 // Tailored elliptical sections. Pinch the shell at quilt seams and vary
 // the crease around each ring so the down doesn't look like rigid hoops.
 function shell(name,parent,color,width,depth,profile,quilts){
  const positions=[],normals=[],indices=[],uvs=[],colors=[],n=32,rows=quilts*8
  for(let i=0;i<=rows;i++){
   const t=i/rows,u=t*(profile.length-1),j=Math.min(profile.length-2,Math.floor(u))
   const fit=profile[j]+(profile[j+1]-profile[j])*(u-j)
   for(let k=0;k<=n;k++){
    const a=k*2*PI/n
    const fold=sin(PI*t*quilts+.19*sin(a*2+t*7)*sin(PI*t))
    const f=fit*(1-.103*Math.exp(-fold*fold*13)+.019*sin(a*6+t*14)+.012*sin(a*9-t*22))
    positions.push(width*f*cos(a),t,depth*f*sin(a))
    const shade=.97-.39*Math.exp(-fold*fold*10)+.034*sin(11*a+37*t)-.09*(1-t)
    colors.push(shade,shade,shade,1)
    uvs.push(k/n,t)
    if(i&&k){
     const q=i*(n+1)+k
     indices.push(q-n-2,q-n-1,q,q-n-2,q,q-1)
    }
   }
  }
  // Close both ends so looking down never exposes the inner shell.
  for(const top of [0,1]){
   const center=positions.length/3,base=top*rows*(n+1)
   positions.push(0,top?1.035:-.035,0);uvs.push(.5,top);colors.push(.61,.61,.61,1)
   for(let k=base;k<base+n;k++)indices.push(center,k+1-top,k+top)
  }
  B.VertexData.ComputeNormals(positions,indices,normals)
  const m=new B.Mesh(name,scene)
  Object.assign(new B.VertexData(),{positions,indices,normals,uvs,colors}).applyToMesh(m)
  return attach(m,V.Zero(),color,parent)
 }
 function segment(name,color,radius,fit,quilts){
  const mesh=shell(name,body,color,radius,radius*.94,fit,quilts)
  mesh.rotationQuaternion=B.Quaternion.Identity()
  return (a,b)=>{
   const d=b.subtract(a)
   mesh.scaling.y=d.length()+radius*.56
   d.normalize()
   mesh.position.copyFrom(a).subtractInPlace(d.scale(.28*radius))
   B.Quaternion.FromUnitVectorsToRef(V.Up(),d,mesh.rotationQuaternion)
  }
 }
 // Solve the joint in the bend plane with unequal upper and lower links.
 // Endpoints follow rendered tools and planted boots, never the physics body.
 function limb(arm){
  const upper=arm?segment('parka','d94e12',.092,[.69,1.09,1,.94,.8],4):
   segment('bib thigh','17283a',.112,[.84,1.04,.99,.86,.76],3)
  const lower=arm?segment('forearm','d94e12',.087,[.84,1.02,1,.91,.74],4):
   segment('gaiter','293950',.09,[.86,1.03,1,.82,.72],3)
  const joint=ball(V.Zero(),arm?.163:.184,arm?.16:.207,arm?.16:.196,'192533',body)
  const l1=arm?.334:.431,l2=arm?.302:.415
  return (a,b,pole,yaw)=>{
   const d=b.subtract(a),len=Math.max(.001,d.length());d.normalize()
   const hint=pole.subtract(d.scale(V.Dot(d,pole))).normalize()
   const along=Math.min(len,(len*len+l1*l1-l2*l2)/(2*len))
   const pivot=a.add(d.scale(along)).add(hint.scale(Math.sqrt(Math.max(.0009,l1*l1-along*along))))
   joint.position.copyFrom(pivot);joint.rotation.y=yaw
   upper(a,pivot);lower(pivot,b)
   return pivot
  }
 }
 const legs=[limb(false),limb(false)],arms=[limb(true),limb(true)]
 const waist=new B.TransformNode('hip harness',scene);waist.parent=body
 const jacket=shell('down jacket',waist,'d94e12',.213,.147,[.84,1,.93,1.04,1.1,.97,.45],6)
 jacket.position.y=-.066;jacket.scaling.y=.54
 ball(new V(0,-.05,0),.411,.185,.286,'17283a',waist)
 ball(new V(0,.015,0),.456,.119,.322,'18212c',waist)
 rod(new V(0,.04,.145),new V(0,.43,.151),.009,'303845',waist)
 for(const sign of [-1,1]){
  const strap=M.CreateBox('harness webbing',{width:.044,height:.45,depth:.021},scene)
  attach(strap,new V(sign*.117,.233,.125),'18212c',waist)
  strap.rotation.z=-sign*.22
  const adjuster=M.CreateBox('strap buckle',{width:.058,height:.037,depth:.026},scene)
  attach(adjuster,new V(sign*.095,.12,.132),'8797a8',waist).rotation.z=strap.rotation.z
 }
 // Equipment is rigid within each joint. A separate load pivot lets the
 // cylinders lag the shoulders without separating from their straps.
 const head=new B.TransformNode('helmet',scene),pack=new B.TransformNode('oxygen pack',scene)
 head.parent=pack.parent=waist
 function trim(parent,x,y,z,w,h,d,color){
  return attach(M.CreateBox('trim',{width:w,height:h,depth:d},scene),new V(x,y,z),color,parent)
 }
 const gold='f5a31b',slate='28303a',tape='b1bcbe'
 ball(new V(0,.467,0),.365,.189,.327,'ba491c',head)
 ball(new V(0,.591,.055),.236,.329,.26,black,head)
 ball(new V(0,.688,.044),.297,.219,.34,gold,head)
 ball(new V(0,.659,.045),.309,.126,.349,black,head)
 ball(new V(0,.678,.043),.312,.114,.349,gold,head)
 ball(new V(0,.612,.149),.279,.138,.134,slate,head)
 ball(new V(0,.614,.16),.262,.114,.135,'21546d',head)
 ball(new V(0,.535,.173),.143,.132,.132,black,head)
 rod(new V(0,.525,.217),new V(0,.518,.255),.034,metal,head)
 trim(head,0,.699,.211,.094,.056,.048,black)
 rod(new V(0,.7,.233),new V(0,.7,.25),.021,tape,head)
 trim(head,0,.672,-.126,.093,.043,.018,black)
 trim(head,0,.672,-.136,.065,.015,.002,tape)
 const bag=shell('rucksack',pack,'214154',.196,.147,[.59,.96,1,.97,.94,.85,.51],3)
 bag.position.set(0,.046,-.241);bag.scaling.y=.507
 ball(new V(0,.523,-.243),.388,.146,.292,'28303a',pack)
 ball(new V(0,.27,-.355),.289,.361,.118,'17283a',pack)
 for(const sign of [-1,1]){
  const x=sign*.193
  ball(new V(sign*.086,.76,.018),.031,.023,.114,black,head).rotation.z=-sign*.6
  rod(new V(sign*.129,.625,.101),new V(sign*.145,.654,-.013),.016,black,head)
  rod(new V(sign*.124,.629,.014),new V(sign*.073,.505,.119),.011,slate,head)
  rod(new V(sign*.149,.405,.12),new V(sign*.156,.492,-.142),.032,black,pack)
  rod(new V(x,.124,-.237),new V(x,.46,-.237),.054,metal,pack)
  for(const h of [.124,.46])ball(new V(x,h,-.237),.108,.105,.108,metal,pack)
  rod(new V(x,.494,-.237),new V(x,.533,-.237),.022,black,pack)
  rod(new V(x-.032,.531,-.237),new V(x+.032,.531,-.237),.012,gold,pack)
  for(const h of [.174,.392]){
   rod(new V(x,h-.021,-.237),new V(x,h+.021,-.237),.057,black,pack)
   trim(pack,sign*.106,h,-.387,.054,.044,.034,metal)
   trim(pack,sign*.106,h,-.407,.038,.021,.009,black)
  }
  trim(pack,sign*.106,.301,-.391,.032,.43,.017,black)
  for(let j=0;j<4;j++)rod(new V(sign*.097,.186+j*.054,-.419),
   new V(-sign*.097,.24+j*.054,-.419),.004,gold,pack)
  trim(pack,sign*.11,.528,-.371,.04,.021,.013,tape)
  const loop=attach(M.CreateTorus('carabiner',{diameter:.065,thickness:.009,tessellation:16},scene),
   new V(sign*.222,-.018,-.048),gold,pack)
  loop.scaling.z=1.65;loop.rotation.set(1.25,sign*.67,0)
 }
 const hose=[[-.19,.53,-.24],[-.212,.584,-.162],[-.192,.574,.034],[-.145,.465,.149],[-.062,.443,.223],[0,.516,.247]]
 attach(M.CreateTube('regulator',{path:B.Curve3.CreateCatmullRomSpline(hose.map(v=>new V(...v)),5).getPoints(),radius:.012,tessellation:8},scene),V.Zero(),black,pack)
 batch(head);batch(pack)
 let sway=0,packSpeed=0,packPitch=0
 const clip=ball(V.Zero(),.065,.089,.064,'feb033',body)
 const path=Array.from({length:13},(_,i)=>new V(0,0,i/12))
 let tether=M.CreateTube('dynamic lanyard',{path,radius:.012,tessellation:7,updatable:true},scene)
 tether.material=mat('ff9524');tether.parent=body
 const snowCaps=[axe,second,left].map(tool=>ball(new V(0,.012,-.014),.101,.024,.088,'e6edf4',tool))
 const shellParts=[...body.getChildMeshes(),...boots.flatMap(b=>b.getChildMeshes()),...reach.getChildMeshes()].filter(m=>m!==tether&&m!==clip)
 // Webbing sits over the imported pack. The lashings and oxygen bottles
 // share the damped load pivot while crampon teeth follow the boot soles.
 const hardware=new B.TransformNode('pack hardware',scene);hardware.parent=pack
 for(const s of [-1,1]){
  const x=s*.171
  rod(new V(x,.185,-.244),new V(x,.494,-.244),.048,metal,hardware)
  for(const h of [.185,.494])ball(new V(x,h,-.244),.096,.097,.096,metal,hardware)
  rod(new V(x,.524,-.244),new V(x,.562,-.244),.016,black,hardware)
  rod(new V(x-.026,.555,-.244),new V(x+.026,.555,-.244),.012,gold,hardware)
  trim(hardware,s*.076,.35,-.332,.028,.43,.018,black)
  for(const y of [.241,.463]){
   rod(new V(x,y-.019,-.244),new V(x,y+.019,-.244),.052,black,hardware)
   trim(hardware,s*.109,y,-.325,.139,.026,.025,black)
   trim(hardware,s*.079,y,-.346,.041,.034,.012,tape)
   trim(hardware,s*.079,y,-.353,.025,.016,.004,black)
  }
  for(let i=0;i<4;i++)rod(new V(s*.071,.249+i*.051,-.347),new V(-s*.071,.30+i*.051,-.347),.0035,'f18116',hardware)
  trim(hardware,s*.082,.538,-.341,.035,.013,.008,tape)
 }
 trim(hardware,0,.512,-.338,.092,.05,.01,'ba491c')
 for(let k=0;k<3;k++)trim(hardware,(k-1)*.019,.512,-.346,.009,.022,.006,tape).rotation.z=-.53
 batch(hardware)
 const spikes=boots.map(boot=>{
  const node=new B.TransformNode('steel points',scene);node.parent=boot
  for(const s of [-1,1]){
   rod(new V(s*.064,.039,-.11),new V(s*.064,.039,.171),.012,metal,node)
   for(let k=0;k<5;k++)rod(new V(s*.064,.039,-.107+.067*k),new V(s*.078,-.012,-.107+.074*k),.009,metal,node)
   rod(new V(s*.064,.039,.17),new V(s*.069,.017,.229),.011,metal,node)
  }
  batch(node);return node
 })
 for(const part of [hardware,...spikes])part.setEnabled(false)
 // The imported pick is on the right. Keep the manual left pick
 // separate so it is only visible during a Q stroke.
 const pick=new B.TransformNode('left ice pick',scene);pick.parent=second
 rod(new V(0,-.3,0),new V(0,.24,0),.017,gold,pick)
 rod(new V(0,-.25,0),new V(0,-.1,0),.021,black,pick)
 rod(new V(-.165,.19,.028),new V(-.07,.24,0),.014,metal,pick)
 rod(new V(-.07,.24,0),new V(.085,.24,0),.018,metal,pick)
 batch(pick);pick.setEnabled(false)
 let rig,wearing=false
 // Keep the local suit available while the detailed character streams.
 scene.onAfterRenderObservable.addOnce(()=>{
  alpine(scene,waist).then(result=>{if(!scene.isDisposed)rig=result})
   .catch(e=>console.warn('Using local expedition suit',e))
 })
 let drift=0,velocity=0,sag=.2
 function pose(p,s,yaw,amount,dt,wind,time,motion,third,pitch){
  const forward=new V(sin(yaw),0,cos(yaw)),right=new V(cos(yaw),0,-sin(yaw))
  // Head pitch can exceed the arms' range. Keep wrists in front of
  // the chest when looking at the crampons or straight into the sky.
  const {transfer,flex,lean,twist}=motion
  // Swap suits only once the detailed one can draw, never leaving a gap.
  const dressed=!!(third&&rig?.mesh.isReady(true))
  if(wearing!==dressed){
   wearing=dressed
   for(const part of shellParts)part.isVisible=!dressed
   rig.mesh.setEnabled(dressed);pick.setEnabled(dressed)
   for(const part of [hardware,...spikes])part.setEnabled(dressed)
  }
  head.setEnabled(third);pack.setEnabled(third)
  reach.parent=third?null:cam
  if(third){
   const target=transfer-.002*(s.accelX*cos(yaw)-s.accelZ*sin(yaw))
   packSpeed+=(145*(target-sway)-18*packSpeed)*dt
   sway+=packSpeed*dt
   const fore=s.accelX*sin(yaw)+s.accelZ*cos(yaw)
   packPitch+=(.005*fore-packPitch)*(1-Math.exp(-dt*6))
   pack.rotation.set(packPitch+.018*sin(s.breath),-.42*twist,sway*1.24)
   head.rotation.set(.32*Math.tanh(pitch)-lean*.45,-twist,.55*transfer)
   reach.position.copyFrom(p).addInPlace(right.scale(transfer))
   reach.position.y+=.65-flex+.006*sin(s.breath)
   reach.rotation.set(.45*Math.tanh(pitch),yaw+.55*twist,0)
  }else{
   reach.position.setAll(0)
   reach.rotation.set(.85*Math.tanh(pitch/.85)-pitch,0,0)
  }
  reach.computeWorldMatrix(true)
  waist.position.copyFrom(p).addInPlace(right.scale(transfer)).subtractInPlace(forward.scale(third?.05:.114+.16*Math.max(0,sin(pitch))))
  waist.position.y-=flex
  waist.rotation.set(lean*.65,yaw+twist,-transfer*.84)
  const matrix=waist.computeWorldMatrix(true)
  if(dressed)rig.start(head,pack,amount)
  const harness=V.TransformCoordinates(new V(0,.016,.171),matrix)
  clip.position.copyFrom(harness)
  for(let i=0;i<2;i++){
   const side=i?1:-1,tool=i?axe:second.isEnabled()?second:left
   const ankle=V.TransformCoordinates(new V(0,dressed?.142:.177,dressed?-.037:-.052),boots[i].computeWorldMatrix(true))
   const hip=V.TransformCoordinates(new V(side*.102,-.019,0),matrix)
   const knee=legs[i](hip,ankle,forward.add(right.scale(side*.19)),yaw)
   const shoulder=V.TransformCoordinates(new V(side*.199,dressed?.494:.448,0),matrix)
   tool.computeWorldMatrix(true)
   const wrist=V.TransformCoordinates(new V(side*.08,-.127,-.106),tool.getWorldMatrix())
   if(dressed&&tool===left){wrist.y-=.23-.115*s.bite;wrist.subtractInPlace(forward.scale(.20-.12*s.bite))}
   const elbow=arms[i](shoulder,wrist,right.scale(side*.58).add(new V(0,-1,0)),yaw)
   if(dressed)rig.side(i,hip,knee,ankle,shoulder,elbow,wrist,boots[i],tool)
  }
  for(const cap of snowCaps)cap.scaling.y=.024*amount
  tether.isVisible=clip.isVisible=s.clip
  if(s.clip){
   const end=point(s.anchor)
   end.y-=.17*sin(PI*(s.anchor%10)/10)
   // Damped crosswind response. Tension shortens the sag and suppresses flutter.
   const slack=1/(1+s.tension*5)
   const target=slack*(wind*.0017*(.62+.38*sin(time*3.7))-.05*s.dx)
   velocity+=((target-drift)*58-velocity*11)*dt
   drift+=velocity*dt
   sag+=(.23*slack-sag)*(1-Math.exp(-dt*15))
   for(let i=0;i<path.length;i++){
    const t=i/12
    V.LerpToRef(harness,end,t,path[i])
    path[i].y-=sag*sin(t*PI)
    path[i].x+=drift*sin(t*PI)
   }
   M.CreateTube('dynamic lanyard',{path,instance:tether},scene)
  }
 }
 let lastWave=-1
 function flutter(t,wind){
  if(Math.abs(t-lastWave)<1/30)return
  lastWave=t
  if(Math.abs(cam.position.z-(id===7?end-3:id===0?5:-2))>55)return
  for(const {mesh,base,xyz,i} of flags){
   for(let k=0;k<xyz.length;k+=3){
    const v=Math.floor(k/33)/8,wave=sin(t*6+i+k*.075)+.42*cos(t*11+i+v*4)
    xyz[k+2]=base[k+2]+v*(wave*wind*.0018+.025*sin(t*7.3+base[k]*5))
    xyz[k+1]=base[k+1]+v*wind*(.0017+.00085*wave)
   }
   mesh.updateVerticesData('position',xyz)
   const normals=mesh.getVerticesData('normal')
   B.VertexData.ComputeNormals(xyz,mesh.getIndices(),normals)
   mesh.updateVerticesData('normal',normals)
  }
 }
 return {axe,left,boots,second,body,pose,flutter}

}
