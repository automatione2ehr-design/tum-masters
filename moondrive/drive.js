'use strict';
const B=BABYLON,V=B.Vector3,M=B.MeshBuilder,C=B.Color3.FromHexString,
{sin,cos,atan2,abs,sqrt,hypot,exp,PI,min,max,floor}=Math,
clamp=(x,a,b)=>max(a,min(b,x)),mix=(x,y,t)=>x+(y-x)*t,
canvas=$('view'),engine=new B.Engine(canvas,true,{stencil:true}),scene=new B.Scene(engine),
cam=new B.FreeCamera('chase',new V(0,3,-8),scene);
cam.minZ=.09;cam.maxZ=2800;cam.fov=.88;scene.clearColor=new B.Color4(.004,.007,.014,1);
const sun=new B.DirectionalLight('sun',new V(.85,-.48,.39).normalize(),scene);
sun.intensity=1.27;sun.diffuse=new B.Color3(1,.977,.94);
const sky=new B.HemisphericLight('bounce',V.Up(),scene);sky.intensity=.28;sky.diffuse=C('#c6d5ff');sky.groundColor=C('#928e87');
sun.autoUpdateExtends=false;sun.shadowFrustumSize=62;sun.shadowMinZ=.1;sun.shadowMaxZ=170;
const shadow=new B.ShadowGenerator(2048,sun);shadow.usePercentageCloserFiltering=true;shadow.bias=.00052;shadow.normalBias=.034;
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
stone.diffuseTexture=new B.Texture('soil.webp',scene);stone.bumpTexture=new B.Texture('normal.webp',scene);stone.bumpTexture.level=.65;
for(let t of [stone.diffuseTexture,stone.bumpTexture])t.anisotropicFilteringLevel=16;
function hash(x,z){let h=Math.imul(x,274763641)^Math.imul(z,1597334677);h=Math.imul(h^(h>>>16),2246822519);return ((h^(h>>>13))>>>0)/2147483648-1}
function noise(x,z,s){x/=s;z/=s;let i=floor(x),j=floor(z),u=x-i,v=z-j;u*=u*(3-2*u);v*=v*(3-2*v);
return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v)}
const craters=[[22,70,36],[-60,159,52],[91,186,48],[177,55,65],[-188,-35,90],[-34,-141,66],[86,-110,34]];
for(let i=0;i<155;i++){let x=rand()*610-305,z=rand()*610-305;if(hypot(x,z)>35)craters.push([x,z,3+rand()**2*22])}
const bins=new Map(),key=(x,z)=>floor(x/32)*1000+floor(z/32);
for(let c of craters){let [x,z,r]=c;for(let i=-r*1.5;i<r*1.5+32;i+=32)for(let j=-r*1.5;j<r*1.5+32;j+=32){let k=key(x+i,z+j);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(c)}}
const empty=[];
function height(x,z){
 let d=sqrt(x*x+z*z),f=clamp((d-5)/22,0,1);
 let y=14*noise(x,z,90)+4.3*noise(x,z,29)+1.25*noise(x,z,10)+.31*noise(x,z,3.6);
 for(let [a,b,r] of bins.get(key(x,z))||empty){let q=sqrt((x-a)**2+(z-b)**2)/r;
 if(q<1.5)y+=r*(.084*exp(-((q-1)**2)*45)-.225*max(0,1-q*q)**1.45)}
 return y*f+.068*noise(x,z,1.2)+max(0,d-275)*.28*(1.1+noise(x,z,65)*.65+noise(x,z,18)*.16)
}
function ground(){
 let n=800,w=n+1,g=M.CreateGround('regolith',{width:700,height:700,subdivisions:n,updatable:true},scene),
 p=g.getVerticesData('position'),uv=g.getVerticesData('uv'),norm=g.getVerticesData('normal'),colors=new Float32Array(w*w*4);
 for(let i=0;i<p.length/3;i++){
 let x=p[i*3],z=p[i*3+2];p[i*3+1]=height(x,z);uv[2*i]=x/8;uv[2*i+1]=z/8;
 let a=.95+.23*noise(x,z,12)+.11*noise(x,z,3);colors.set([a,a,a,1],4*i)}
 B.VertexData.ComputeNormals(p,g.getIndices(),norm);g.updateVerticesData('position',p,true);g.updateVerticesData('normal',norm);g.updateVerticesData('uv',uv);g.setVerticesData('color',colors);g.material=stone;g.receiveShadows=true;g.subdivide(40);g.createOrUpdateSubmeshesOctree(8,3);g.freezeWorldMatrix();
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
const obstacles=[];
for(let k=0;k<6;k++){
 let rock=M.CreateIcoSphere('breccia',{subdivisions:k<3?2:1,flat:true},scene),p=rock.getVerticesData('position'),norm=rock.getVerticesData('normal'),buf=[];
 for(let i=0;i<p.length;i+=3){let a=.85+.23*noise(p[i]+k,p[i+2],.42);p[i]*=a;p[i+1]*=a;p[i+2]*=a}
 B.VertexData.ComputeNormals(p,rock.getIndices(),norm);rock.setVerticesData('position',p);rock.setVerticesData('normal',norm);
 rock.material=mat(['#58575a','#868489','#49494c'][k%3],.02);
 for(let i=0;i<2400;i++){
 let x=rand()*600-300,z=rand()*600-300,r=.045+rand()**7*.44;
 if(i<210)r=.55+rand()**2*1.36;
 if(stops.some(([a,b])=>hypot(a-x,b-z)<(r>.5?9:2)))continue;
 if(r>.6)obstacles.push([x,z,r]);
 buf.push(...B.Matrix.Compose(new V(r,r*(.4+rand()*.52),r*.87),B.Quaternion.RotationYawPitchRoll(rand()*6,rand()*.5,rand()*.4),new V(x,height(x,z)-r*.14,z)).asArray())}
 rock.thinInstanceSetBuffer('matrix',new Float32Array(buf),16);rock.receiveShadows=true;shadow.addShadowCaster(rock)
}
const white=mat('#f4f0e5'),graphite=mat('#33363b'),rubber=mat('#202127',.025),steel=mat('#959da5',.43),orange=mat('#ff761b'),gold=mat('#d5a043',.53),glass=mat('#162837',.85),red=mat('#ff3924',0,true),lamp=mat('#fff7da',0,true),amber=mat('#ffad32',0,true);
glass.emissiveColor=C('#09131a');
const rover=node(null),body=node(rover),wheels=[];
box(body,graphite,0,0,0,1.74,.36,3.54);
box(body,white,0,.28,.03,1.84,.37,3.44);
box(body,orange,0,.22,0,1.86,.085,3.47);
box(body,white,0,.77,.31,1.68,.82,1.83);
box(body,glass,0,1.04,.29,1.71,.62,1.86);
box(body,glass,0,1,1.33,1.68,.8,.16).rotation.x=-.47;
box(body,white,0,1.4,.29,1.84,.12,1.96);
box(body,graphite,0,1.48,.27,1.35,.05,1.5);
for(let i=-4;i<=4;i++)box(body,steel,i*.145,1.51,.27,.012,.01,1.42);
for(let s of [-1,1]){
 for(let z of [-.6,.28,1.17])box(body,white,.85*s,1,z,.075,.69,.082);
 box(body,white,.84*s,1,1.34,.085,.86,.18).rotation.x=-.47;
 box(body,orange,s*.872,.58,.25,.09,.16,1.72);
 box(body,steel,s*.68,.55,-1.13,.4,.12,1.14);
 cyl(body,gold,s*.65,.84,-1.15,.42,1.04).rotation.x=PI/2;
 for(let z of [-1.56,-.76])cyl(body,graphite,s*.65,.84,z,.45,.082).rotation.x=PI/2;
 cyl(body,steel,s*.65,.84,-1.69,.29,.06).rotation.x=PI/2;
 box(body,graphite,s*.68,.3,-1.74,.49,.2,.09);
 box(body,red,s*.68,.3,-1.796,.38,.072,.04);
 box(body,lamp,s*.72,.38,1.77,.34,.12,.05);
 box(body,steel,s*.88,-.14,0,.09,.12,3.65);
 for(let f of [1,-1]){
 let x=s*1.19,z=f*1.23;
 box(body,graphite,x,.36,z,.68,.07,1.14);
 box(body,white,x,.417,z,.69,.055,1.14);
 box(body,orange,x,.44,z,.11,.03,1.15);
 let hub=node(rover,x,0,z),wheel=node(hub);
 cyl(wheel,rubber,0,0,0,1.04,.51,true);
 for(let j=0;j<28;j++){let a=j*PI/14;box(wheel,graphite,0,.52*cos(a),.52*sin(a),.54,.069,.086).rotation.x=a}
 for(let [m,offset,d,h] of [[steel,.259,.785,.035],[graphite,.28,.67,.04],[orange,.308,.37,.05],[steel,.34,.21,.052]])cyl(wheel,m,s*offset,0,0,d,h,true);
 for(let j=0;j<8;j++){let a=j*PI/4;box(wheel,steel,s*.308,.245*cos(a),.245*sin(a),.04,.17,.056).rotation.x=a}
 let arm=cyl(rover,steel,x*.69,0,z,.135,.96,true);
 wheels.push({x,z,hub,wheel,arm,s});
 }}
box(body,white,0,.82,-1.17,.87,.79,1.13);
box(body,graphite,0,.84,-1.746,.76,.62,.05);
for(let i=0;i<8;i++)box(body,steel,0,.61+i*.066,-1.78,.7,.025,.056);
box(body,graphite,0,-.02,-1.84,2,.13,.14);
for(let s of [-1,1])box(body,orange,s*.52,-.06,-1.9,.12,.2,.12);
cyl(body,steel,-.67,1.54,-.91,.06,1.23);cyl(body,orange,-.67,2.13,-.91,.085,.22);
box(body,white,-.67,2.27,-.91,.44,.18,.21);box(body,graphite,-.67,2.26,-1.026,.29,.12,.04);
cyl(body,steel,.73,1.7,-.68,.024,1.46);cyl(body,amber,.73,2.43,-.68,.055,.085);
for(let m of rover.getChildMeshes())shadow.addShadowCaster(m);
const beacon=node(null);cyl(beacon,graphite,0,1.6,0,.105,3.2);cyl(beacon,amber,0,2.9,0,.15,.62);cyl(beacon,orange,0,.23,0,.55,.46);
box(beacon,orange,.49,2.39,0,1,.57,.045);box(beacon,white,.49,2.39,0,.18,.58,.05);for(let m of beacon.getChildMeshes())shadow.addShadowCaster(m);
let stage=1,x,z,y,vy,yaw,vx,vz,steer,pitch,roll,speed,air,spin,mode=0,orbit=0,lift=0,drag=false,paused=false,started=false,done=false;
const keys=new Set(),has=(...codes)=>+codes.some(k=>keys.has(k));
function recover(){
 [x,z]=stops[stage-1];let [a,b,n]=stops[stage];yaw=atan2(a-x,b-z);
 y=height(x,z)+.83;vx=vz=steer=vy=pitch=roll=speed=air=spin=lift=0;orbit=started?0:.36;
 beacon.position.set(a,height(a,b),b);$('name').textContent=n;$('count').textContent='BEACON 0'+stage+' / 08';
}
recover();
function step(dt){
 let fx=sin(yaw),fz=cos(yaw),base=0,along=0,across=0;
 for(let w of wheels){
 let h=height(x+fz*w.x+fx*w.z,z+fz*w.z-fx*w.x);
 w.h=h;base+=h/4;along+=h/(4*w.z);across+=h/(4*w.x)}
 let rest=base+.83;
 air=y>rest+.18;
 if(!air){
 vy+=(115*(rest-y)-17*vy)*dt;
 pitch=mix(pitch,-Math.atan(along),dt*8);roll=mix(roll,Math.atan(across),dt*8)
 }else vy-=1.62*dt;
 y+=vy*dt;if(y<rest-.16){y=rest-.16;vy=max(0,vy)}
 let throttle=has('KeyW','ArrowUp')-has('KeyS','ArrowDown'),brake=has('Space');
 steer=mix(steer,(has('KeyD','ArrowRight')-has('KeyA','ArrowLeft'))*.59,dt*5);
 speed=vx*fx+vz*fz;
 if(!air){
 let lateral=vx*fz-vz*fx;
 let accel=(throttle*(throttle*speed<0?3.4:2.18)-1.62*along-.011*speed*abs(speed));
 if(!started||brake)accel=-clamp(speed/dt,-3.8,3.8);
 speed=clamp(speed+accel*dt,-6,15);
 if(!throttle||brake)speed-=clamp(speed,-.38*dt,.38*dt);
 lateral-=clamp(lateral/dt+across*1.62,-2.9,2.9)*dt;
 yaw+=clamp(speed*Math.tan(steer)/2.46,-.78,.78)*dt;
 vx=speed*fx+lateral*fz;vz=speed*fz-lateral*fx;
 }
 if(!started)vx=vz=0; x+=vx*dt;z+=vz*dt;spin+=speed/.55*dt;
 for(let [a,b,r] of obstacles){
 let dx=x-a,dz=z-b,d2=dx*dx+dz*dz;
 if(d2<(r+1.24)**2&&y<height(a,b)+r+.72){
 let d=sqrt(d2)||.001,hit=min(0,(vx*dx+vz*dz)/d);
 x=a+dx*(r+1.24)/d;z=b+dz*(r+1.24)/d;vx-=1.18*hit*dx/d;vz-=1.18*hit*dz/d}}
 if(hypot(x,z)>287){let d=hypot(x,z);x*=286.9/d;z*=286.9/d;vx=vz=0}
 if(!done&&hypot(x-stops[stage][0],z-stops[stage][1])<7){
 if(stage===8){done=true;beacon.setEnabled(false);$('name').textContent='Free roam';$('count').textContent='SURVEY COMPLETE';menu(true)}
 else{stage++;let [a,b,n]=stops[stage];beacon.position.set(a,height(a,b),b);$('name').textContent=n;$('count').textContent='BEACON 0'+stage+' / 08'}
 }
}
const ctx=$('map').getContext('2d');
// Reuse a fixed buffer of tread impressions. Stop laying tracks in flight.
const marks=M.CreateBox('tracks',{width:.45,depth:.145,height:.014},scene);
marks.material=mat('#39383b',0);marks.receiveShadows=true;
const stamps=new Float32Array(1400*16);
marks.thinInstanceSetBuffer('matrix',stamps,16,false);
marks.alwaysSelectAsActiveMesh=true;
let cursor=0,lastX=0,lastZ=0;
function tread(){
 if(air||hypot(x-lastX,z-lastZ)<.23)return;
 lastX=x;lastZ=z;
 for(let side of [-1,1]){
 let a=x+side*1.19*cos(yaw)-1.23*sin(yaw),b=z-side*1.19*sin(yaw)-1.23*cos(yaw);
 let u=(height(a+.36,b)-height(a-.36,b))/.72,w=(height(a,b+.36)-height(a,b-.36))/.72;
 let q=B.Quaternion.RotationYawPitchRoll(yaw,-Math.atan(u*sin(yaw)+w*cos(yaw)),Math.atan(u*cos(yaw)-w*sin(yaw)));
 B.Matrix.Compose(V.One(),q,new V(a,height(a,b)+.014,b)).copyToArray(stamps,cursor*16);cursor=(cursor+1)%1400
 }
 marks.thinInstanceBufferUpdated('matrix')
}
function hud(){
 $('speed').textContent=String(Math.round(hypot(vx,vz)*3.6)).padStart(2,'0');$('gear').textContent=air?'AIR':has('Space')?'BRAKE':abs(speed)<.05?'PARK':speed<0?'REV':'DRIVE';
 $('grade').textContent=Math.round(-pitch*180/PI)+'° SLOPE';$('meter').style.setProperty('--v',abs(speed)*6.66+'%');
 let dx=beacon.position.x-x,dz=beacon.position.z-z,d=hypot(dx,dz),a=atan2(dx,dz)-yaw-orbit;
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
function draw(dt){
 tread();
 rover.position.set(x,y,z);rover.rotation.y=yaw;body.rotation.set(pitch,0,roll);
 for(let w of wheels){
 let h=max(w.h+.55-y,-.46-pitch*w.z+roll*w.x);w.hub.position.y=h;w.hub.rotation.y=w.z>0?steer:0;w.wheel.rotation.x=spin;
 let anchor=-pitch*w.z+roll*w.x;w.arm.position.y=(h+anchor)*.5;w.arm.rotation.z=PI/2+w.s*Math.atan((h-anchor)/.85)}
 sun.position.copyFrom(rover.position.subtract(sun.direction.scale(78)));
 if(!drag&&abs(speed)>1)orbit*=exp(-dt*2.6);
 let ang=yaw+orbit,dist=[9.8,14,0][mode],up=[3.1,5.55,1.77][mode]+lift,
 cx=x-sin(ang)*dist,cz=z-cos(ang)*dist;
 if(mode===2){cx=x+sin(yaw)*1.68;cz=z+cos(yaw)*1.68;up-=pitch*1.68}
 let cy=y+up;
 for(let i=1;i<=8;i++){let u=i/8;cy=max(cy,y+.8+(height(mix(x,cx,u),mix(z,cz,u))+.62-y-.8)/u)}
 cam.position.set(cx,cy,cz);cam.setTarget(new V(x+sin(ang)*6,y+(mode===2?1.38:.84)-pitch*3,z+cos(ang)*6));
 earth.position.set(55,245,1210);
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
$('restart').onclick=()=>{stage=1;done=started=false;beacon.setEnabled(true);recover();menu(false);$('hint').hidden=false};
onkeydown=e=>{
 if(e.repeat)return;
 if(e.code==='Escape'){menu(!paused);return}
 if(e.code==='KeyM'){toggle();return}if(paused)return;
 if(e.code==='KeyR')recover();if(e.code==='KeyC'){mode=(mode+1)%3;lift=orbit=0}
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
