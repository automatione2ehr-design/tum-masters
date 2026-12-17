'use strict';
const B=BABYLON,V=B.Vector3,M=B.MeshBuilder,C=B.Color3.FromHexString,
{sin,cos,atan2,abs,sqrt,hypot,exp,PI,min,max,floor}=Math,
clamp=(x,a,b)=>max(a,min(b,x)),mix=(x,y,t)=>x+(y-x)*t,
canvas=$('view'),engine=new B.Engine(canvas,true,{stencil:true}),scene=new B.Scene(engine),
cam=new B.FreeCamera('chase',new V(0,3,-8),scene);
cam.minZ=.09;cam.maxZ=2800;cam.fov=.88;scene.clearColor=new B.Color4(.004,.007,.014,1);
const sun=new B.DirectionalLight('sun',new V(.85,-.437,.39).normalize(),scene);
sun.intensity=1.27;sun.diffuse=new B.Color3(1,.977,.94);
const sky=new B.HemisphericLight('bounce',V.Up(),scene);sky.intensity=.355;sky.diffuse=C('#c6d5ff');sky.groundColor=C('#928e87');
sun.autoUpdateExtends=false;sun.shadowFrustumSize=40;sun.shadowMinZ=.1;sun.shadowMaxZ=170;
const shadow=new B.ShadowGenerator(2048,sun);shadow.usePercentageCloserFiltering=true;shadow.bias=.00022;shadow.normalBias=.02;
let seed=917;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
function mat(hex,spec=.12,lit=false){
 let m=new B.StandardMaterial(hex,scene);m.diffuseColor=C(hex);m.specularColor=new B.Color3(spec,spec,spec);
 if(lit){m.disableLighting=true;m.emissiveColor=C(hex)}return m
}
function node(parent,x=0,y=0,z=0){let n=new B.TransformNode('mount',scene);n.parent=parent;n.position.set(x,y,z);return n}
function part(mesh,parent,m,x,y,z){mesh.parent=parent;mesh.material=m;mesh.position.set(x,y,z);mesh.receiveShadows=true;return mesh}
function box(p,m,x,y,z,w,h,d){return part(M.CreateBox('panel',{width:w,height:h,depth:d},scene),p,m,x,y,z)}
function cyl(p,m,x,y,z,d,h,side=false){let a=part(M.CreateCylinder('axle',{diameter:d,height:h,tessellation:32},scene),p,m,x,y,z);if(side)a.rotation.z=PI/2;return a}
const stone=mat('#dddddf',0);
stone.diffuseTexture=new B.Texture('soil.webp',scene);stone.bumpTexture=new B.Texture('normal.webp',scene);stone.bumpTexture.level=1.05;
for(let t of [stone.diffuseTexture,stone.bumpTexture])t.anisotropicFilteringLevel=16;
function hash(x,z){let h=Math.imul(x,274763641)^Math.imul(z,1597334677);h=Math.imul(h^(h>>>16),2246822519);return ((h^(h>>>13))>>>0)/2147483648-1}
function noise(x,z,s){x/=s;z/=s;let i=floor(x),j=floor(z),u=x-i,v=z-j;u*=u*(3-2*u);v*=v*(3-2*v);
return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v)}
const craters=[[22,70,36],[-60,159,52],[91,186,48],[177,55,65],[-188,-35,90],[-34,-141,66],[86,-110,34]];
for(let i=0;i<155;i++){let x=rand()*610-305,z=rand()*610-305;if(hypot(x,z)>35)craters.push([x,z,3+rand()**2*22])}
const bins=new Map(),key=(x,z)=>floor(x/32)*1000+floor(z/32);
for(let c of craters){let [x,z,r]=c;for(let i=-r*1.5;i<r*1.5+32;i+=32)for(let j=-r*1.5;j<r*1.5+32;j+=32){let k=key(x+i,z+j);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(c)}}
const empty=[];
function relief(x,z){
 let d=sqrt(x*x+z*z),f=clamp((d-4)/24,0,1);f=f*f*(3-2*f);
 let y=12*noise(x,z,90)+4*noise(x,z,29)+1.1*noise(x,z,10)+.31*noise(x,z,3.6);
 for(let [a,b,r] of bins.get(key(x,z))||empty){let q=sqrt((x-a)**2+(z-b)**2)/r;
 if(q<1.5)y+=r*(.061*exp(-((q-1)**2)*45)-.192*max(0,1-q*q)**1.45)}
 return y*f-14.2*(1-f)+.042*noise(x,z,1.2)+max(0,d-275)*.28*(1.1+noise(x,z,65)*.65+noise(x,z,18)*.16)
}
// Sample the same two triangles per cell that Babylon draws, including the
// diagonal. Contact, decals, shadows and obstacles use this surface.
const grid=960, span=672, spacing=span/grid, side=grid+1;
const elevations=new Float32Array(side*side);
function height(x,z){
 const col=clamp((x+span/2)/spacing,0,grid-.001),row=clamp((span/2-z)/spacing,0,grid-.001);
 const i=floor(col),j=floor(row),u=col-i,v=row-j,k=i+j*side,H=elevations;
 return u>=v?H[k]+u*(H[k+1]-H[k])+v*(H[k+side+1]-H[k+1]):
 H[k]+v*(H[k+side]-H[k])+u*(H[k+side+1]-H[k+side])
}
function ground(){
 const g=M.CreateGround('regolith',{width:span,height:span,subdivisions:grid,updatable:true},scene),
 p=g.getVerticesData('position'),uv=g.getVerticesData('uv'),norm=g.getVerticesData('normal'),colors=new Float32Array(side*side*4);
 for(let i=0;i<elevations.length;i++){
  const x=p[3*i],z=p[3*i+2];
  elevations[i]=p[3*i+1]=relief(x,z);
  uv[2*i]=x/6.5+.026*noise(x,z,7);uv[2*i+1]=z/6.5+.029*noise(x+3,z,8)
 }
 B.VertexData.ComputeNormals(p,g.getIndices(),norm);
 // March uphill toward the sun. Bake the long crater shadows once, leaving
 // the close shadow map for the moving vehicle and stones.
 for(let i=0;i<elevations.length;i++){
  let x=p[3*i],z=p[3*i+2],h=elevations[i],peak=0,occlusion=0;
  for(let r=1;r<105;r=r*1.18+1){
   let top=height(x-r,z-r*.459)-h;
   peak=max(peak,(top-.08)/r);
  }
  for(let r of [1.4,5.6,17]){
   occlusion+=max(0,(height(x+r,z)+height(x-r,z)+height(x,z+r)+height(x,z-r)-4*h)/r)
  }
  let light=1-clamp((peak-.49)*13,0,.54);
  let a=(.94+.18*noise(x,z,22)+.095*noise(x,z,4)+.068*noise(x,z,1.4))*light*max(.64,1-occlusion*.12);
  colors[4*i]=a;colors[4*i+1]=a;colors[4*i+2]=a*(1.025+.16*(1-light));colors[4*i+3]=1
 }
 g.updateVerticesData('position',p,true);g.updateVerticesData('normal',norm);
 g.updateVerticesData('uv',uv);g.setVerticesData('color',colors);g.material=stone;
 g.receiveShadows=true;g.subdivide(60);g.createOrUpdateSubmeshesOctree(8,3);g.freezeWorldMatrix();
}
ground();

const hills=M.CreateGround('mountains',{width:2700,height:2700,subdivisions:320,updatable:true},scene);
let hp=hills.getVerticesData('position'),hn=hills.getVerticesData('normal'),hu=hills.getVerticesData('uv');
for(let i=0;i<hp.length/3;i++){let x=hp[3*i],z=hp[3*i+2],d=hypot(x,z);
hp[3*i+1]=-50+clamp((d-330)/350,0,1)*(110+62*noise(x,z,188)+25*noise(x,z,53)+17*noise(x,z,21)+6*noise(x,z,9));hu[2*i]=x/29;hu[2*i+1]=z/29}
B.VertexData.ComputeNormals(hp,hills.getIndices(),hn);hills.updateVerticesData('position',hp,true);hills.updateVerticesData('normal',hn);hills.updateVerticesData('uv',hu);hills.material=stone;
const earth=M.CreateSphere('Earth',{diameter:131,segments:64},scene),blue=mat('#ffffff',.08);
blue.diffuseTexture=new B.Texture('earth.webp',scene);blue.emissiveFresnelParameters=new B.FresnelParameters();blue.emissiveFresnelParameters.leftColor=C('#72caff');blue.emissiveFresnelParameters.rightColor=C('#000000');blue.emissiveFresnelParameters.power=3;
blue.emissiveTexture=blue.diffuseTexture;blue.emissiveColor=C("#484848");earth.material=blue;earth.rotation.set(-.32,1.8,.35);earth.infiniteDistance=true;
const stars=new B.Mesh('stars',scene),st=new B.VertexData();st.positions=[];st.indices=[];st.colors=[];
for(let i=0;i<5400;i++){let v=new V(rand()-.5,rand()*.65,rand()-.5).normalize().scale(1900),a=rand()**4*.65+.12;st.positions.push(...v.asArray());st.indices.push(i);st.colors.push(a,a,a,1)}
st.applyToMesh(stars);stars.material=mat('#ffffff',0,true);stars.material.pointsCloud=true;stars.material.pointSize=1.25;stars.infiniteDistance=true;
const stops=[[0,0,'Landing site'],[-12,88,'Echo Rim'],[47,164,'Tycho Pass'],[160,115,'Basalt Rise'],[221,-8,'Shadow Valley'],[92,-145,'Tranquility'],[-89,-179,'Silent Sea'],[-180,67,'North Ridge'],[0,0,'Landing site']];
const obstacles=[],rockFields=[];
for(let k=0;k<6;k++){
 let rock=M.CreateIcoSphere('breccia',{subdivisions:k<3?3:2,flat:false},scene),p=rock.getVerticesData('position'),norm=rock.getVerticesData('normal'),buf=[];
 for(let i=0;i<p.length;i+=3){let a=.87+.36*noise(p[i]+k,p[i+2],.42);p[i]*=a;p[i+1]*=a;p[i+2]*=a}
 B.VertexData.ComputeNormals(p,rock.getIndices(),norm);rock.setVerticesData('position',p);rock.setVerticesData('normal',norm);
 rock.material=mat(['#95939a','#b9b6ba','#858386'][k%3],.025);
 rock.material.diffuseTexture=stone.diffuseTexture;rock.material.bumpTexture=stone.bumpTexture;
 for(let i=0;i<3600;i++){
 let x=rand()*600-300,z=rand()*600-300,r=.06+rand()**6*.39;
 if(i<160)r=.55+rand()**2*1.36;
 if(stops.some(([a,b])=>hypot(a-x,b-z)<(r>.5?9:2)))continue;
 if(r>.6)obstacles.push([x,z,r]);
 buf.push(...B.Matrix.Compose(new V(r,r*(.4+rand()*.52),r*.87),B.Quaternion.RotationYawPitchRoll(rand()*6,rand()*.5,rand()*.4),new V(x,height(x,z)-r*.14,z)).asArray())}
 const visible=new Float32Array(buf.length);
 rock.thinInstanceSetBuffer('matrix',visible,16,false);
 rock.alwaysSelectAsActiveMesh=true;rock.receiveShadows=true;shadow.addShadowCaster(rock);
 rockFields.push({rock,visible,all:new Float32Array(buf)})
}
const white=mat('#e4e1d6',.26),porcelain=mat('#f8f4ed',.3),graphite=mat('#343944',.31),black=mat('#12141b',.16),
 rubber=mat('#242329',.03),treadMat=mat('#37363a',.06),steel=mat('#959da5',.66),orange=mat('#ff680e',.38),gold=mat('#db9345',.55),
 glass=mat('#101f31',.92),red=mat('#ff3618',0,true),lamp=mat('#fff9dd',0,true),amber=mat('#ffb441',0,true);
glass.emissiveFresnelParameters=new B.FresnelParameters();
glass.emissiveFresnelParameters.leftColor=C('#869ebb');glass.emissiveFresnelParameters.rightColor=C('#09111b');glass.emissiveFresnelParameters.power=2.3;
steel.specularPower=38;white.specularPower=60;orange.specularPower=55;
const rover=node(null),body=node(rover),wheels=[];
function tube(p,m,d,...coords){
 let path=coords.map(v=>new V(...v));
 return part(M.CreateTube('conduit',{path,radius:d/2,tessellation:10,cap:B.Mesh.CAP_ALL},scene),p,m,0,0,0)
}
// Cross sections of the pressure shell, with chamfered corners and tapered ends.
function shell(material,sections){
 const rings=sections.map(([h,w,back,front,b])=>[
  [-w+b,h,back],[w-b,h,back],[w,h,back+b],[w,h,front-b],[w-b,h,front],[-w+b,h,front],[-w,h,front-b],[-w,h,back+b]
 ].map(p=>new V(...p)));
 const m=M.CreateRibbon('shell',{pathArray:rings,closePath:true,sideOrientation:B.Mesh.DOUBLESIDE},scene);
 m.convertToFlatShadedMesh();part(m,body,material,0,0,0);
}
function combine(root){
 let batches=new Map();
 for(let m of root.getChildMeshes(true)){
  if(!batches.has(m.material))batches.set(m.material,[]);
  batches.get(m.material).push(m)
 }
 // Bake in local coordinates before reattaching to the animated joint.
 for(let meshes of batches.values()){
  if(meshes.length<2)continue;
  for(let m of meshes){m.parent=null;m.computeWorldMatrix(true)}
  let merged=B.Mesh.MergeMeshes(meshes,true,true);
  merged.parent=root;merged.receiveShadows=true
 }
}
shell(graphite,[[-.43,.58,-1.65,1.68,.19],[-.24,.86,-1.99,2,.23],[.03,.91,-2,2,.21]]);
shell(white,[[.03,.92,-2,2,.2],[.18,.98,-2,2.01,.23],[.42,.98,-1.94,1.94,.18],[.49,.9,-1.84,1.85,.18]]);
shell(orange,[[.1,.98,-2.01,2.04,.22],[.19,1,-1.997,2.03,.22]]);
box(body,black,0,.47,0,1.73,.08,3.63);
shell(white,[[.44,.92,-1.06,1.81,.19],[.62,.95,-1.02,1.74,.16],[.71,.94,-.99,1.69,.21]]);
shell(graphite,[[.69,.95,-1,1.71,.21],[1.36,.83,-.83,1.27,.28]]);
shell(glass,[[.75,.951,-1,1.69,.218],[1.3,.85,-.87,1.33,.27]]);
shell(porcelain,[[1.33,.88,-.88,1.34,.28],[1.405,.88,-.88,1.34,.28],[1.51,.71,-.68,1.14,.18]]);
box(body,graphite,0,1.499,.23,1.26,.036,1.75);
for(let j=-3;j<=3;j++)for(let k=-4;k<=4;k++)box(body,glass,j*.17,1.52,.23+k*.182,.162,.017,.173);
for(let s of [-1,1]){
 for(let z of [-.77,.12,1.46]){
  tube(body,white,.085,[s*.94,.68,z],[s*.82,1.39,z>1?1.04:z+.055]);
 }
 tube(body,steel,.045,[s*.68,1.49,-.61],[s*.68,1.59,-.54],[s*.68,1.59,.94],[s*.68,1.49,1.06]);
 tube(body,graphite,.068,[s*.89,.34,-.96],[s*1.05,.01,-.6],[s*1.05,.01,.63],[s*.9,.34,.89]);
 box(body,orange,.955*s,.635,.05,.018,.08,1.5);
 // Tank cradles, tie-downs and wrapped power feeds.
 cyl(body,steel,s*.688,.814,-1.405,.414,.77).rotation.x=PI/2;
 for(let z of [-1.14,-1.67])cyl(body,graphite,s*.688,.814,z,.454,.095).rotation.x=PI/2;
 for(let [z,d,h,m] of [[-1.82,.38,.088,white],[-1.875,.28,.04,graphite],[-1.91,.192,.053,gold],[-1.956,.106,.04,steel]])cyl(body,m,s*.688,.814,z,d,h).rotation.x=PI/2;
 tube(body,orange,.04,[s*.688,.81,-1.99],[s*.688,.68,-2],[s*.57,.55,-2],[s*.39,.54,-1.93]);
 tube(body,steel,.044,[s*.94,.44,-1.75],[s*.94,1.04,-1.72],[s*.94,1.09,-1.61],[s*.94,1.09,-1.05],[s*.94,.55,-.97]);
 for(let f of [-1,1]){
  const x=s*1.23,z=f*1.31;
  // Faceted mudguards with a dark liner and orange trim.
  for(let j=-2;j<=2;j++){
   let a=j*.394;
   for(let [m,r,w,h] of [[black,.896,.735,.068],[white,.94,.726,.05],[orange,.97,.116,.012]]){
    let offset=m===orange?s*.22:0;
    box(body,m,x+offset,-.36+r*cos(a),z+r*sin(a),w,h,.4).rotation.x=a;
   }
  }
  let hub=node(rover,x,0,z),wheel=node(hub);
  let tyre=part(M.CreateLathe('tyre',{shape:[[.31,-.26],[.43,-.27],[.52,-.234],[.565,-.176],[.565,.176],[.52,.234],[.43,.27],[.31,.26]].map(([r,h])=>new V(r,h,0)),tessellation:64,sideOrientation:B.Mesh.DOUBLESIDE},scene),wheel,rubber,0,0,0);
  tyre.rotation.z=PI/2;
  for(let j=0;j<38;j++){
   for(let half of [-1,1]){
    let a=(j+.12*half)*PI/19;
    let lug=box(wheel,treadMat,half*.119,.578*cos(a),.578*sin(a),.263,.062,.051);
    lug.rotationQuaternion=B.Quaternion.RotationAxis(B.Axis.X,a).multiply(B.Quaternion.RotationAxis(B.Axis.Y,half*.32));
    let edge=box(wheel,rubber,half*.238,.507*cos(a),.507*sin(a),.095,.053,.069);
    edge.rotationQuaternion=B.Quaternion.RotationAxis(B.Axis.X,a).multiply(B.Quaternion.RotationAxis(B.Axis.Z,-half*.8));
   }
  }
  for(let [m,o,d,h] of [[black,0,.72,.525],[steel,.256,.765,.04],[graphite,.28,.683,.028],[black,.3,.54,.035],[orange,.33,.315,.065],[steel,.37,.204,.048],[black,.401,.105,.02]])cyl(wheel,m,s*o,0,0,d,h,true);
  for(let j=0;j<12;j++){
   let a=j*PI/6;
   box(wheel,steel,s*.318,.216*cos(a),.216*sin(a),.052,.135,.049).rotation.x=a;
   cyl(wheel,white,s*.31,.307*cos(a),.307*sin(a),.034,.032,true)
  }
  combine(wheel);
  let links=[steel,graphite,gold].map((m,j)=>cyl(rover,m,0,0,0,j===2?.088:.066,1));
  wheels.push({x,z,hub,wheel,links,s});
  // Segmented running lights recessed in the bumper.
  box(body,black,.551*s,.295,2.008*f,.482,.156,.07);
  for(let j=0;j<5;j++)box(body,f>0?lamp:red,s*(.38+j*.083),.299,2.05*f,.068,.064,.024);
  tube(body,graphite,.071,[s*.77,-.17,f*1.84],[s*.77,-.09,f*2.066],[s*.68,-.048,f*2.12],[s*.32,-.048,f*2.12]);
  tube(body,orange,.049,[s*.51,-.16,f*2],[s*.51,-.215,f*2.15],[s*.37,-.215,f*2.15],[s*.37,-.16,f*2])
 }
}
// Radiator stack, mesh grilles and thermal shielding.
box(body,graphite,0,.815,-1.484,.933,.756,.927);
box(body,white,0,1.2,-1.486,.977,.078,.934);
box(body,black,0,.799,-1.958,.869,.631,.044);
for(let s of [-1,1]){
 box(body,white,.444*s,.81,-1.98,.049,.72,.045);
 cyl(body,graphite,.207*s,.87,-1.994,.396,.035).rotation.x=PI/2;
 for(let j=0;j<9;j++){
  let a=j*PI/4.5;
  box(body,steel,.207*s+.106*cos(a),.87+.106*sin(a),-2.02,.126,.049,.02).rotation.z=a+.37
 }
 cyl(body,black,.207*s,.87,-2.036,.132,.024).rotation.x=PI/2
}
for(let j=0;j<10;j++)box(body,black,0,.685+j*.041,-2.047,.834,.012,.011);
for(let j=0;j<6;j++)box(body,steel,0,1.248,-1.77+j*.12,.78,.021,.025);
const plate=new B.DynamicTexture('vehicle ID',{width:512,height:112},scene,false);
let ink=plate.getContext();ink.fillStyle='#151921';ink.fillRect(0,0,512,112);ink.fillStyle='#ff952b';ink.fillRect(0,0,13,112);ink.fillStyle='#fff';ink.font='bold 76px monospace';ink.fillText('L U N A  01',16,84,475);plate.update();
const idMat=mat('#ffffff',0);idMat.diffuseTexture=plate;idMat.emissiveTexture=plate;idMat.emissiveColor=C('#898989');
part(M.CreatePlane('ID',{width:.81,height:.177},scene),body,idMat,0,.558,-2.02);
cyl(body,graphite,-.665,1.47,-1.19,.074,.87);
cyl(body,steel,-.665,1.93,-1.19,.049,.23);
box(body,white,-.665,2.05,-1.19,.51,.153,.196);
box(body,black,-.665,2.05,-1.3,.465,.122,.032);
for(let j of [-1,0,1])cyl(body,glass,-.665+.157*j,2.05,-1.33,.093,.04).rotation.x=PI/2;
cyl(body,graphite,.688,1.45,-1.22,.054,.84);cyl(body,steel,.688,2,-1.22,.017,.74);cyl(body,amber,.688,2.4,-1.22,.047,.08);
combine(body);
for(let m of rover.getChildMeshes())shadow.addShadowCaster(m);

const beacon=node(null);cyl(beacon,graphite,0,1.6,0,.105,3.2);cyl(beacon,amber,0,2.9,0,.15,.62);cyl(beacon,orange,0,.23,0,.55,.46);
box(beacon,orange,.49,2.39,0,1,.57,.045);box(beacon,white,.49,2.39,0,.18,.58,.05);for(let m of beacon.getChildMeshes())shadow.addShadowCaster(m);
let stage=1,x,z,y,vy,yaw,vx,vz,steer,pitch,roll,speed,air,spin,mode=0,orbit=0,lift=0,drag=false,paused=false,started=false,done=false;
const keys=new Set(),has=(...codes)=>+codes.some(k=>keys.has(k));
// Fixed-step four contact suspension. Lengths in m, time in s. Forces
// below are divided by sprung mass, so acceleration is in m/s².
const gravity=1.62, axle=1.31, track=1.23, radius=.61, ride=.98;
let yawRate=0,pitchRate=0,rollRate=0,drive=0,contacts=4,low=false,camYaw=0,camY=0,aimPitch=0,camReady=false,braking=false;
function sample(w,fx,fz){
 // Project each body mount onto the terrain under pitch and roll.
 let rx=w.x*cos(roll),rz=w.z*cos(pitch)+w.x*sin(roll)*sin(pitch);
 w.a=x+fz*rx+fx*rz;w.b=z+fz*rz-fx*rx;
 w.slopeX=(height(w.a+.38,w.b)-height(w.a-.38,w.b))/.76;
 w.slopeZ=(height(w.a,w.b+.38)-height(w.a,w.b-.38))/.76;
 w.h=height(w.a,w.b)+min(.115,radius*(sqrt(1+w.slopeX*w.slopeX+w.slopeZ*w.slopeZ)-1));
 w.anchor=w.x*sin(roll)*cos(pitch)-w.z*sin(pitch);
 w.travel=w.h+ride-y-w.anchor;
 w.hx=rx;w.hz=rz
}
function recover(){
 [x,z]=stops[stage-1];let [a,b,n]=stops[stage];yaw=atan2(a-x,b-z);
 vx=vz=steer=vy=pitch=roll=speed=spin=lift=drive=yawRate=pitchRate=rollRate=0;
 air=camReady=false;orbit=started?0:.38;contacts=4;
 let base=0,along=0,across=0;
 for(let w of wheels){sample(w,sin(yaw),cos(yaw));base+=w.h/4;along+=w.h/(4*w.z);across+=w.h/(4*w.x);w.spin=w.angle=w.slip=0;w.load=gravity/4}
 y=base+ride;pitch=-Math.atan(along);roll=Math.atan(across);
 beacon.position.set(a,height(a,b),b);$('name').textContent=n;$('count').textContent='BEACON 0'+stage+' / 08';
}
recover();
function step(dt){
 const fx=sin(yaw),fz=cos(yaw),lateral=vx*fz-vz*fx;
 speed=vx*fx+vz*fz;
 let throttle=has('KeyW','ArrowUp')-has('KeyS','ArrowDown');
 braking=has('Space')||!started;
 const hold=braking||(!throttle&&hypot(vx,vz)<.18);
 drive=mix(drive,braking?0:throttle,1-exp(-dt*(throttle?6:12)));
 let demand=has('KeyD','ArrowRight')-has('KeyA','ArrowLeft');
 let steeringLock=.61/(1+.012*speed*speed);
 steer=mix(steer,demand*steeringLock,1-exp(-dt*(demand?5.4:8.7)));
 let liftForce=0,tx=0,tz=0,turn=0,fore=0,right=0;
 contacts=0;
 for(let w of wheels){
  sample(w,fx,fz);
  const longitudinal=speed-yawRate*w.hx,sideways=lateral+yawRate*w.hz;
  const incline=w.slopeX*fx+w.slopeZ*fz,bank=w.slopeX*fz-w.slopeZ*fx;
  const compressionSpeed=incline*longitudinal+bank*sideways-vy+pitchRate*w.hz-rollRate*w.hx;
  // Progressive springs, separate rebound damping and progressive bump stops.
  const compression=w.travel;
  const support=gravity/4+12*compression+max(0,compression-.145)*65;
  w.load=compression<-.19?0:clamp(support+compressionSpeed*(compressionSpeed>0?1.9:2.7),0,10);
  w.angle=w.z>0?Math.atan(Math.tan(steer)/(1-w.x*Math.tan(steer)/(2*axle))):0;
  const c=cos(w.angle),s=sin(w.angle);
  const rolling=longitudinal*c+sideways*s,skid=sideways*c-longitudinal*s;
  w.slip=abs(skid);
  if(w.load>.015){
   contacts++;liftForce+=w.load;
   tx-=w.load*w.hz;tz+=w.load*w.hx;
   const limit=drive<0?5:low?4.6:14;
   const torque=drive*(low?2.2:1.76)*clamp(1-(abs(rolling)/limit)**2,0,1);
   let traction=torque-.12*Math.tanh(rolling*3)-.006*rolling*abs(rolling);
   if(throttle*rolling<-.15)traction=-Math.sign(rolling)*2.6;
   if(low&&abs(rolling)>limit)traction-=Math.sign(rolling)*min(3,(abs(rolling)-limit)*3);
   let cross=-skid*6.3;
   if(hold){
    traction=-rolling*15+(incline*c+bank*s)*gravity;
    cross=-skid*15+(bank*c-incline*s)*gravity
   }
   // Combined grip limit. A partially unloaded wheel cannot deliver full torque.
   let budget=w.load*(low?1.65:1.48)/sqrt(1+incline*incline+bank*bank);
   let ratio=min(.25,budget/max(.0001,hypot(traction,cross)));
   let forwardForce=(traction*c-cross*s)*ratio;
   let sideForce=(traction*s+cross*c)*ratio;
   fore+=forwardForce-w.load*incline;right+=sideForce-w.load*bank;
   turn+=sideForce*w.hz-forwardForce*w.hx;
   w.spin+=dt*(rolling+clamp(drive, -1,1)*(.25-ratio)*1.4)/radius
  }else w.spin+=dt*(rolling+drive*.6)/radius;
 }
 air=contacts===0;
 // Resolve weight transfer and body rotation independently of wheel rotation.
 pitchRate+=dt*((tx-.43*fore)/1.72-(air?.48:1.25)*pitchRate);
 rollRate+=dt*((tz+.45*right)/1.57-(air?.6:1.4)*rollRate);
 pitch=clamp(pitch+pitchRate*dt,-.88,.88);roll=clamp(roll+rollRate*dt,-.86,.86);
 if(abs(pitch)>=.88)pitchRate=0;if(abs(roll)>=.86)rollRate=0;
 vy+=(liftForce-gravity)*dt;y+=vy*dt;
 // Chassis skid plate limits travel on severe impacts.
 let floorY=height(x,z)+.4;
 for(let w of wheels)floorY=max(floorY,w.h+ride-w.anchor-.31);
 if(y<floorY){y=floorY;vy=max(vy,0)}
 yawRate=clamp(yawRate+dt*(turn/1.62-yawRate*(air?.12:hold?3:demand?.55:2.1)),-.96,.96);
 yaw+=yawRate*dt;
 vx+=(fore*fx+right*fz)*dt;vz+=(fore*fz-right*fx)*dt;
 if(!air&&(!started||(hold&&hypot(vx,vz)<.07))){vx=vz=yawRate=0}
 x+=vx*dt;z+=vz*dt;
 for(let [a,b,r] of obstacles){
  if(abs(x-a)>r+2.5||abs(z-b)>r+2.5||y>height(a,b)+r+.9)continue;
  // Closest point on a capsule along the wheelbase.
  let offset=clamp((a-x)*fx+(b-z)*fz,-1.06,1.06);
  let dx=x+offset*fx-a,dz=z+offset*fz-b,d=hypot(dx,dz)||.001;
  let clearance=r*.86+1.34;
  if(d<clearance){
   let hit=min(0,(vx*dx+vz*dz)/d);
   x+=dx*(clearance-d)/d;z+=dz*(clearance-d)/d;
   vx-=1.08*hit*dx/d;vz-=1.08*hit*dz/d;
   yawRate+=clamp(-hit*offset*(dx*fz-dz*fx)/d*.15,-.32,.32)
  }
 }
 if(hypot(x,z)>287){let d=hypot(x,z),out=max(0,(x*vx+z*vz)/d);vx-=out*x/d;vz-=out*z/d;x*=287/d;z*=287/d}

 if(!done&&hypot(x-stops[stage][0],z-stops[stage][1])<7){
 if(stage===8){done=true;beacon.setEnabled(false);$('name').textContent='Free roam';$('count').textContent='SURVEY COMPLETE';menu(true)}
 else{stage++;let [a,b,n]=stops[stage];beacon.position.set(a,height(a,b),b);$('name').textContent=n;$('count').textContent='BEACON 0'+stage+' / 08'}
 }
}
const ctx=$('map').getContext('2d');
// Reuse a fixed buffer of tread impressions. Stop laying tracks in flight.
// Stamp two staggered cleats per tyre, conforming to the local slope.
const marks=M.CreateBox('cleats',{width:.21,depth:.06,height:.008},scene);
marks.material=mat('#656268',0);marks.receiveShadows=true;
const stamps=new Float32Array(2600*16);
marks.thinInstanceSetBuffer('matrix',stamps,16,false);marks.alwaysSelectAsActiveMesh=true;
let cursor=0,lastX=0,lastZ=0;
const grit=M.CreateIcoSphere('ejecta',{subdivisions:1,radius:1},scene);
grit.material=mat('#aaa69f',0);grit.alwaysSelectAsActiveMesh=true;
const grains=Array.from({length:520},()=>({life:0})),matrices=new Float32Array(grains.length*16);
grit.thinInstanceSetBuffer('matrix',matrices,16,false);grit.receiveShadows=true;
let grain=0;
function tread(dt){
 let changed=false;
 if(hypot(x-lastX,z-lastZ)>.17){
  lastX=x;lastZ=z;
  for(let w of wheels){
   if(w.load<.03||w.z>0)continue;
   let dx=cos(yaw),dz=-sin(yaw);
   for(let j of [-1,1]){
    let a=w.a+j*.102*dx,b=w.b+j*.102*dz;
    let normal=new V(-w.slopeX,1,-w.slopeZ).normalize();
    let lateral=new V(dx,dx*w.slopeX+dz*w.slopeZ,dz).normalize();
    let q=B.Quaternion.RotationQuaternionFromAxis(lateral,normal,V.Cross(lateral,normal)).multiply(B.Quaternion.RotationAxis(B.Axis.Y,j*.32));
    B.Matrix.Compose(V.One(),q,new V(a,height(a,b)+.009,b)).copyToArray(stamps,cursor*16);cursor=(cursor+1)%2600;changed=true
   }
   // Ballistic grains, without smoke or drag in the lunar vacuum.
   if(abs(speed)>1.4){
    for(let i=0;i<min(7,abs(speed)*.31+w.slip*2);i++){
     let p=grains[grain++%grains.length],r=(rand()-.5)*.4;
     p.x=w.a+r*dx;p.z=w.b+r*dz;p.y=height(p.x,p.z)+.045;
     let e=-speed*(.06+.17*rand());
     p.vx=sin(yaw)*e+r*dx*3;p.vz=cos(yaw)*e+r*dz*3;
     p.vy=(.27+rand()*.61)*min(1.4,abs(speed)/6);p.life=1.65;p.size=.009+.023*rand()
    }
   }
  }
 }
 if(changed)marks.thinInstanceBufferUpdated('matrix');
 for(let j=0;j<grains.length;j++){
  let p=grains[j],k=j*16;
  if(p.life<=0)continue;
  p.life-=dt;p.x+=p.vx*dt;p.z+=p.vz*dt;p.vy-=gravity*dt;p.y+=p.vy*dt;
  if(p.y<height(p.x,p.z))p.life=0;
  matrices[k]=matrices[k+5]=matrices[k+10]=p.life>0?p.size:0;
  matrices[k+12]=p.x;matrices[k+13]=p.y;matrices[k+14]=p.z;matrices[k+15]=1
 }
 grit.thinInstanceBufferUpdated('matrix')
}

function hud(){
 $('speed').textContent=String(Math.round(hypot(vx,vz)*3.6)).padStart(2,'0');$('gear').textContent=(low?'LOW · ':'')+(air?'AIR':has('Space')?'BRAKE':abs(speed)<.05?'PARK':speed<0?'REV':'DRIVE');
 $('grade').textContent=Math.round(-pitch*180/PI)+'° SLOPE';$('meter').style.setProperty('--v',abs(speed)*6.66+'%');
 let dx=beacon.position.x-x,dz=beacon.position.z-z,d=hypot(dx,dz),a=atan2(dx,dz)-(mode===2?yaw:camYaw)-orbit;
 const t=$('target'),p=V.Project(beacon.position.add(new V(0,4,0)),B.Matrix.Identity(),scene.getTransformMatrix(),new B.Viewport(0,0,innerWidth,innerHeight));
 t.hidden=done;t.textContent=(cos(a)<0||p.x<30||p.x>innerWidth-30?(sin(a)>0?'› ':'‹ '):'')+Math.ceil(d)+' M';
 t.style.left=(cos(a)<0?(sin(a)>0?innerWidth-50:50):clamp(p.x,50,innerWidth-50))+'px';t.style.top=clamp(p.y,110,innerHeight*.72)+'px';
 let c=ctx;c.clearRect(0,0,240,240);c.save();c.translate(120,120);c.fillStyle='#080d15ac';c.strokeStyle='#ffffff77';c.lineWidth=2;
 function circle(r){c.beginPath();c.arc(0,0,r,0,2*PI)}
 circle(112);c.fill();c.stroke();c.clip();circle(57);c.stroke();c.rotate(-yaw);
 c.beginPath();for(let [u,w] of stops)c.lineTo((u-x)*.74,(z-w)*.74);c.setLineDash([6,6]);c.stroke();c.setLineDash([]);
 c.fillStyle='#fff';c.font='bold 22px Arial';c.fillText('N',-8,-87);
 if(!done){c.save();c.translate(dx*min(.74,100/d),-dz*min(.74,100/d));c.rotate(PI/4);c.fillStyle='#ffc675';c.fillRect(-8,-8,16,16);c.restore()}
 c.rotate(yaw);c.beginPath();c.moveTo(0,-17);c.lineTo(-12,13);c.lineTo(0,7);c.lineTo(12,13);c.fill();c.restore()
}
// Local gravel field. Recycle tiles at the edge of the visible region.
const chips=M.CreateIcoSphere('gravel',{subdivisions:1},scene);
chips.material=mat('#756f6c',.02);chips.receiveShadows=true;
const chipBuffer=new Float32Array(4096*16);
chips.thinInstanceSetBuffer('matrix',chipBuffer,16,false);chips.alwaysSelectAsActiveMesh=true;
let tileX,tileZ;
function gravel(){
 let a=floor(x/12),b=floor(z/12);if(tileX===a&&tileZ===b)return;
 tileX=a;tileZ=b;
 for(let {rock,visible,all} of rockFields){
  let n=0;
  for(let k=0;k<all.length;k+=16){
   const dx=all[k+12]-x,dz=all[k+14]-z;
   const r2=all[k]**2+all[k+1]**2+all[k+2]**2;
   if(dx*dx+dz*dz>4900+72000*r2)continue;
   visible.set(all.subarray(k,k+16),n);n+=16
  }
  rock.thinInstanceCount=n/16;rock.thinInstanceBufferUpdated('matrix')
 }
 let k=0;
 for(let i=a-3;i<=a+3;i++)for(let j=b-3;j<=b+3;j++){
  for(let m=0;m<83;m++){
   let u=i*12+6+hash(i*197+m,j-29)*6,v=j*12+6+hash(i+31,j*239+m)*6;
   let r=.012+.071*abs(hash(i*47+m,j*91-m))**3;
   B.Matrix.Compose(new V(r*1.35,r*.64,r),B.Quaternion.RotationYawPitchRoll(u*v,v*.28,u*.35),new V(u,height(u,v)-r*.18,v)).copyToArray(chipBuffer,k);
   k+=16
  }
 }
 chips.thinInstanceBufferUpdated('matrix')
}

const lamps=new B.SpotLight('work lights',new V(0,0,0),new V(0,-.25,1),1.43,3,scene);
lamps.diffuse=C('#eaf4ff');lamps.range=25;lamps.intensity=.84;lamps.includedOnlyMeshes=[scene.getMeshByName('regolith'),chips,...rockFields.map(f=>f.rock)];
function draw(dt){
 lamps.position.set(x+sin(yaw)*2.17,y+.32-pitch*2.17,z+cos(yaw)*2.17);
 lamps.direction.set(sin(yaw),-.29-pitch,cos(yaw)).normalize();
 gravel();
 rover.position.set(x,y,z);rover.rotation.y=yaw;body.rotation.set(pitch,0,roll);
 for(let w of wheels){
  sample(w,sin(yaw),cos(yaw));
  let h=w.anchor+radius-ride+clamp(w.travel,-.19,.315);
  w.hub.position.set(w.hx,h,w.hz);w.hub.rotation.y=w.angle;w.wheel.rotation.x=w.spin;
  for(let j=0;j<3;j++){
   let origin=new V(.64*w.s,w.anchor*.64+(j===2?.28:-.18),w.hz+(j===0?.33:j===1?-.33:0));
   let end=new V(w.hx-w.s*.19,h-.025,w.hz),delta=end.subtract(origin);
   let m=w.links[j];m.position.copyFrom(origin.add(end).scale(.5));m.scaling.y=delta.length();
   m.rotationQuaternion=B.Quaternion.FromUnitVectorsToRef(B.Axis.Y,delta.normalize(),m.rotationQuaternion||new B.Quaternion())
  }
 }
 tread(dt);
 sun.position.copyFrom(rover.position.subtract(sun.direction.scale(78)));
 if(!drag&&abs(speed)>.6)orbit*=exp(-dt*2.6);
 if(!camReady){camYaw=yaw;camY=y;aimPitch=pitch;camReady=true}
 camYaw+=atan2(sin(yaw-camYaw),cos(yaw-camYaw))*(1-exp(-dt*7));
 camY=mix(camY,y,1-exp(-dt*7.5));aimPitch=mix(aimPitch,pitch,1-exp(-dt*4.8));
 const vel=clamp(abs(speed)/13,0,1);
 cam.fov=mix(cam.fov,(mode===2?1:.826)+vel*.105,1-exp(-dt*3));
 let ang=(mode===2?yaw:camYaw)+orbit,dist=[9.35+vel*.84,14,0][mode],up=[2.68,5.55,1.81][mode]+lift,
 cx=x-sin(ang)*dist,cz=z-cos(ang)*dist;
 let cy=camY+up+clamp(aimPitch*dist*.55,-1.7,2.45);
 if(mode===2){cx=x+sin(yaw)*1.72;cz=z+cos(yaw)*1.72;cy=y+up-pitch*1.72}
 for(let i=1;i<=16;i++){
  let u=i/16;
  cy=max(cy,y+.86+(height(mix(x,cx,u),mix(z,cz,u))+.7-y-.86)/u)
 }
 cam.position.set(cx,cy,cz);
 cam.setTarget(new V(x+sin(ang)*6,mode===2?cy-.39-aimPitch*3.5:camY+.49-clamp(aimPitch*1.25,-.52,.52),z+cos(ang)*6));
 earth.position.set(56,242,1210)
}

let music=true,ac,bus,next,beat=0;
function startAudio(){
 if(!music||paused||!window.AudioContext)return;
 if(ac){ac.resume();return}
 ac=new AudioContext();bus=ac.createGain();bus.gain.value=.32;bus.connect(ac.destination);next=ac.currentTime;
 const delay=ac.createDelay(2),feedback=ac.createGain();delay.delayTime.value=.81;feedback.gain.value=.32;bus.connect(delay);delay.connect(feedback);feedback.connect(delay);feedback.connect(ac.destination);
 function note(n,t,d,vol){
 let o=ac.createOscillator(),g=ac.createGain();o.frequency.value=440*2**((n-69)/12);o.connect(g);g.connect(bus);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+d*.26);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.start(t);o.stop(t+d+.1)}
 setInterval(()=>{if(!music||paused)return;next=max(next,ac.currentTime);
 while(next<ac.currentTime+.35){let chord=[[38,45,54,61,64],[33,45,52,59,61],[35,42,50,57,61],[31,43,50,57,59],[38,45,52,57,66],[40,47,55,62,66],[31,43,54,59,62],[33,40,52,59,64]][floor(beat/8)%8];
 if(beat%8===0)chord.forEach((n,i)=>note(n,next+i*.11,10,.093));
 if(beat%3===0||beat%8===5)note(chord[2+floor(Math.random()*3)]+12,next,4.6,.065);
 next+=.92;beat++}},130)
}
function toggle(){music=!music;$('sound').textContent='♫ MUSIC '+(music?'ON':'OFF');if(music)startAudio();else ac?.suspend()}
function menu(open){
 paused=open;keys.clear();$('panel').hidden=!open;$('info').hidden=false;$('title').textContent=done?'Survey complete':'Drive paused';
 if(open)ac?.suspend();else startAudio()
}
$('pause').onclick=()=>menu(!paused);$('sound').onclick=toggle;$('resume').onclick=()=>menu(false);
$('restart').onclick=()=>{stage=1;done=started=low=false;stamps.fill(0);marks.thinInstanceBufferUpdated('matrix');beacon.setEnabled(true);recover();menu(false);$('hint').hidden=false};
onkeydown=e=>{
 if(e.repeat)return;
 if(e.code==='Escape'){menu(!paused);return}
 if(e.code==='KeyM'){toggle();return}if(paused)return;
 if(e.code==='KeyL')low=!low;
 if(e.code==='KeyH')lamps.setEnabled(!lamps.isEnabled());
 if(e.code==='KeyR')recover();if(e.code==='KeyC'){camReady=false;mode=(mode+1)%3;lift=orbit=0}
 if(e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault();
 keys.add(e.code);if(has('KeyW','KeyS','ArrowUp','ArrowDown')){started=true;$('hint').hidden=true;startAudio()}
};
onkeyup=e=>keys.delete(e.code);onblur=()=>{drag=false;keys.clear();if(started)menu(true)};
canvas.onpointerdown=e=>{drag=true;canvas.setPointerCapture(e.pointerId);startAudio()};
canvas.onpointermove=e=>{if(drag&&!paused){orbit-=e.movementX*.006;lift=clamp(lift+e.movementY*.016,-1.2,4)}};
canvas.onlostpointercapture=()=>drag=false;
onresize=()=>engine.resize();
step(0.008);draw(0);
scene.executeWhenReady(()=>{
 $('panel').hidden=true;$('hint').hidden=false;
 let acc=0;
 engine.runRenderLoop(()=>{
 if(paused)return;
 let dt=min(.1,engine.getDeltaTime()/1000);acc+=dt;
 while(acc>=1/120){step(1/120);acc-=1/120}
 draw(dt);scene.render();hud()
 })
});
