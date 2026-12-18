'use strict';
const vehicle=[],tire=[.022,.023,.029],rib=[.067,.058,.051],alloy=[.52,.51,.46],panel=[.86,.83,.72],black=[.012,.016,.024],led=[4.5,.055,.016];
function fixMesh(){
 flush(0,0,0);let g=groups.pop();vehicle.push(g);return g
}
function partMatrix(x,y,z,a=0,b=0,c=0){
 let r=cos(a),s=sin(a),t=cos(b),u=sin(b),m=cos(c),l=sin(c);
 return [r*m+s*u*l,t*l,-s*m+r*u*l,0,-r*l+s*u*m,t*m,s*l+r*u*m,0,s*t,-u,r*t,0,x,y,z,1]
}
function ringShell(y,r,h,s,m){drum(0,y,0,r,s,h,m,12)}
box(0,-.084,0,1.53,.4,3.37,dark);
box(0,.182,0,1.72,.4,3.72,panel);
box(0,.055,0,1.756,.093,3.748,orange);
box(0,.409,0,1.84,.103,3.88,alloy);
box(0,.519,.63,1.64,.127,2.15,dark);
for(let i=-3;i<=3;i++)for(let j=0;j<8;j++)box(i*.223,.598,-.258+j*.258,.214,.027,.247,blue);
for(let s of [-1,1]){
 box(s*.79,.448,0,.066,.085,3.8,orange);
 box(s*.69,.55,-1.16,.254,.19,1.12,foil);
 box(s*.7,.71,-1.12,.214,.131,.98,alloy);
 for(let j=0;j<7;j++)box(s*.704,.782,-1.5+j*.137,.211,.018,.046,dark);
 box(s*.715,.27,-1.87,.296,.13,.06,black);
 for(let j=0;j<4;j++)box(s*(.624+j*.059),.27,-1.914,.048,.065,.025,led);
 box(s*.671,.265,1.875,.305,.093,.06,[3.7,3.2,2.9]);
 box(s*.603,-.132,-1.71,.082,.25,.24,orange);
 box(s*.74,.19,-1.52,.29,.155,.21,alloy)
}
box(0,.641,-1.134,1,.38,1.28,white);
box(0,.672,-1.792,.916,.28,.049,dark);
for(let i=0;i<6;i++)box(0,.567+i*.04,-1.825,.834,.016,.025,alloy);
box(0,.216,-1.89,.956,.173,.041,dark);
for(let i=0;i<11;i++)box(-.412+i*.081,.213,-1.914,.033,.127,.027,i%3===0?orange:metal);
for(let [y,r,h,s,m] of [[.83,.36,.065,.36,dark],[.895,.307,.063,.282,foil],[.958,.264,.054,.27,alloy],[1.012,.173,.22,.173,dark]])drum(0,y,-1.13,r,s,h,m);
for(let i=0;i<11;i++)drum(0,.971+i*.039,-1.13,.266,.266,.022,metal);
drum(-.53,.53,1.13,.133,.106,1.34,panel);
drum(-.53,1.14,1.13,.144,.144,.163,orange);
drum(-.53,1.79,1.13,.18,.18,.142,dark);
box(-.53,2.04,1.13,.884,.323,.34,white);
box(-.53,2.033,.944,.749,.247,.066,black);
for(let i of [-1,1]){
 box(-.533+i*.229,2.04,.892,.161,.158,.114,metal);
 box(-.533+i*.229,2.04,.828,.12,.12,.03,blue)
}
drum(.522,.78,-.81,.037,.019,1.61,alloy);drum(.522,2.39,-.81,.04,.04,.114,glow);
drum(.435,.57,.392,.085,.07,.338,metal);
drum(.435,.907,.392,.117,.397,.18,white);drum(.435,1.087,.392,.409,.409,.041,alloy);
drum(.435,1.12,.392,.027,.027,.159,dark);
const chassis=fixMesh();
function rotateGeometry(start,axis,angle){
 let c=cos(angle),s=sin(angle);
 for(let j=start;j<tris.length;j+=9)for(let i of [j,j+3]){
 let k=i+axis,l=k+1,a=tris[k],b=tris[l];tris[k]=a*c-b*s;tris[l]=a*s+b*c}
}
drum(0,-.18,0,.421,.453,.05,tire,40);drum(0,-.13,0,.453,.453,.26,tire,40);drum(0,.13,0,.453,.421,.05,tire,40);
for(let side of [-1,1]){
 for(let [h,r,t,m] of [[.181,.375,.012,alloy],[.196,.324,.02,dark],[.214,.164,.068,orange],[.275,.112,.032,metal],[.295,.071,.035,black]])drum(0,side*h,0,r,r,t,m,32);
 for(let i=0;i<14;i++){
 let a=i*PI/7,start=tris.length;box(.232,side*.229,0,.16,.043,.045,alloy);
 for(let j=start;j<tris.length;j+=9)for(let k of [j,j+3]){let u=tris[k],v=tris[k+2];tris[k]=u*cos(a)-v*sin(a);tris[k+2]=u*sin(a)+v*cos(a)}
 }
}
rotateGeometry(0,0,PI*.5);
for(let i=0;i<36;i++)for(let s of [-1,1]){
 let start=tris.length;box(.092*s,.454,0,.194,.048,.044,rib);
 rotateGeometry(start,1,(i+.26*s)*PI/18)
}
const wheelMesh=fixMesh();
box(0,0,0,1,1,1,alloy);const linkage=fixMesh();
box(0,0,0,1,1,1,foil);const shock=fixMesh();
function link(a,b,w,mesh){
 let dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
 let m=partMatrix((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,atan2(dx,dz),-atan2(dy,hypot(dx,dz)));
 for(let i=0;i<3;i++){m[i]*=w;m[i+4]*=w;m[i+8]*=hypot(dx,dy,dz)}
 mesh.models.push(m)
}
function moveRover(){
 chassis.models=[partMatrix(x,y,z,yaw,pitch,roll)];
 wheelMesh.models=[];linkage.models=[];shock.models=[];
 for(let w of wheels){
  sample(w);
  let h=y+w.anchor+R-ride+clamp(w.travel,-.235,.31);
  wheelMesh.models.push(partMatrix(w.x,h,w.z,yaw+w.angle,w.spin));
  let joint=[w.x-w.s*.175*cos(yaw),h,w.z+w.s*.175*sin(yaw)];
  let linkPt=[x+cos(yaw)*w.s*.91+sin(yaw)*w.rz*.71,y+w.anchor*.73-.05,z-sin(yaw)*w.s*.91+cos(yaw)*w.rz*.71];
  link(linkPt,joint,.102,linkage);
  let mount=[linkPt[0]-w.s*.28*cos(yaw),linkPt[1]+.15,linkPt[2]+w.s*.28*sin(yaw)];
  link(mount,joint,.08,shock);
  if(w.f===0)linkPt[1]+=.21;
  w.joint=joint;w.pivot=linkPt
 }
 for(let i of [0,3]){link(wheels[i].pivot,wheels[i+1].pivot,.114,linkage);link(wheels[i+1].pivot,wheels[i+2].pivot,.114,linkage)}
}
const mobileMap=gl.createTexture();gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,mobileMap);
gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,1024,1024,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
for(let [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
const mobileFB=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,mobileFB);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,mobileMap,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE0);
function roverPass(program){
 gl.uniform1i(loc(program,'moving'),1);
 gl.uniform3f(loc(program,'center'),x,y,z);
 for(let mesh of vehicle)for(let matrix of mesh.models){gl.uniformMatrix4fv(loc(program,'model'),false,matrix);drawGroup(mesh)}
 gl.uniform1i(loc(program,'moving'),0);
}
function vehicleShadow(){
 moveRover();gl.bindFramebuffer(gl.FRAMEBUFFER,mobileFB);gl.viewport(0,0,1024,1024);gl.clear(gl.DEPTH_BUFFER_BIT);
 gl.useProgram(depthProgram);roverPass(depthProgram);gl.bindFramebuffer(gl.FRAMEBUFFER,null)
}
const trail=[],dust=[];
let markX=0,markZ=0,trackMesh;
function effects(dt){
 if(hypot(x-markX,z-markZ)>.18){
  markX=x;markZ=z;
  for(let w of wheels){
   if(w.f!==-1||w.load<.035)continue;
   let a=cos(yaw+w.angle),b=sin(yaw+w.angle);
   for(let j of [-1,1]){
    let points=[];
    for(let [u,v] of [[0,0],[0,.063],[.165,.12],[.165,.056]]){
     let X=w.x+u*j*a+v*b,Z=w.z-u*j*b+v*a;
     points.push([X,height(X,Z)+.008,Z])
    }
    quad(...points,[.192,.051,.016])
   }
   if(abs(speed)>1.8)for(let i=0;i<6;i++){
    let r=Math.random()-.5,back=-speed*(.07+.24*Math.random());
    dust.push({x:w.x+r*.29*a,y:w.surface+.07,z:w.z-r*.29*b,vx:b*back+a*2*r,vz:a*back-b*2*r,vy:.4+Math.random()*.95,s:.009+Math.random()*.026})
   }
  }
  if(tris.length){trail.push(tris);tris=[];if(trail.length>145)trail.shift()}
 }
 for(let i=dust.length-1;i>=0;i--){
  let d=dust[i];d.x+=d.vx*dt;d.y+=d.vy*dt;d.z+=d.vz*dt;d.vy-=G*dt;
  if(d.y<height(d.x,d.z)){dust.splice(i,1);continue}
  face([d.x-d.s,d.y,d.z],[d.x+d.s,d.y+d.s,d.z+d.s],[d.x,d.y,d.z+d.s],[.35,.123,.04])
 }
 if(trackMesh){groups.pop();gl.bindVertexArray(trackMesh.vao);gl.deleteBuffer(gl.getVertexAttrib(0,gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING));gl.deleteVertexArray(trackMesh.vao);trackMesh=null}
 if(trail.length||tris.length){upload(new Float32Array(trail.flat().concat(tris)),null,0,0,160);trackMesh=groups[groups.length-1]}
 tris=[]
}
