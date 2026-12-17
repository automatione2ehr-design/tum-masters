'use strict';
const $=id=>document.getElementById(id);
const {sin,cos,abs,min,max,floor,round,exp,PI}=Math;
const limit=(x,a,b)=>max(a,min(b,x));
const held=new Set();
// Each contact owns one input. Releasing it leaves other fingers and keys alone.
const contacts=new Map();
function pressed(code){
 if(held.has(code))return true;
 for(const button of contacts.values())if(button.dataset.drive===code)return true;
 return false;
}
function releaseContact(id){
 const button=contacts.get(id);
 if(!button)return;
 contacts.delete(id);
 if(!Array.from(contacts.values()).includes(button))button.classList.remove('pressed');
}
function clearInput(){
 held.clear();
 for(const id of contacts.keys())releaseContact(id);
}
let best=0, muted=false;
try{best=Number(localStorage.apexRushBest)||0; muted=localStorage.apexMute==='1'}catch{}
const km=d=>(d/1000).toFixed(2)+' KM';
$('record').textContent=km(best);
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(()=>{});
let audio,volume,motor,whine,wind;
function sound(){
 if(!window.AudioContext)return;
 if(audio){audio.resume();return}
 audio=new AudioContext();
 volume=audio.createGain(); volume.gain.value=0;volume.connect(audio.destination);
 const filter=audio.createBiquadFilter();filter.frequency.value=490;filter.connect(volume);
 function oscillator(type,level){
 const o=audio.createOscillator(),g=audio.createGain();
 o.type=type;g.gain.value=level;o.connect(g).connect(filter);o.start();return o;
 }
 motor=oscillator('sawtooth',.15);whine=oscillator('triangle',.12);
 const noise=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate);
 const data=noise.getChannelData(0);
 for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
 const fan=audio.createBufferSource();fan.buffer=noise;fan.loop=true;
 wind=audio.createGain();wind.gain.value=0;fan.connect(wind).connect(volume);fan.start();
}
function tone(hz,duration,type='sine'){
 if(!audio||muted)return;
 const t=audio.currentTime,o=audio.createOscillator(),g=audio.createGain();
 o.type=type;o.frequency.value=hz;g.gain.value=.19;g.gain.exponentialRampToValueAtTime(.001,t+duration);
 o.connect(g).connect(audio.destination);o.start();o.stop(t+duration);
}
function icon(){
 $('waves').setAttribute('d',muted?'M16 9l6 6m0-6-6 6':'M16 8q4 4 0 8M19 5q7 7 0 14');
 $('sound').setAttribute('aria-pressed',String(!muted));
}
icon();
$('sound').onclick=()=>{muted=!muted;icon();if(!muted)sound();else if(volume)volume.gain.value=0;
 try{localStorage.apexMute=+muted}catch{}};
function failed(e){
 console.error(e);$('desc').textContent='Track unavailable. Check WebGL 2 and your connection, then retry.';
 $('label').textContent='RETRY';$('start').disabled=false;$('start').onclick=()=>location.reload();
}
async function init(){
 const B=BABYLON,V=B.Vector3,Q=B.Quaternion,C=B.Color3.FromHexString;
 const local=file=>new URL('vendor/'+file,document.baseURI).href;
 B.DracoCompression.Configuration={decoder:{
 wasmUrl:local('draco_wasm_wrapper_gltf.js'),wasmBinaryUrl:local('draco_decoder_gltf.wasm'),
 fallbackUrl:local('draco_decoder_gltf.js')}};
 const engine=new B.Engine($('world'),true,{stencil:true,preserveDrawingBuffer:false});
 if(engine.webGLVersion<2)throw Error('WebGL 2 required');
 function resize(){engine.setHardwareScalingLevel(1/min(devicePixelRatio,Math.sqrt(8294400/(innerWidth*innerHeight))));engine.resize()}
 resize();addEventListener('resize',resize);
 const scene=new B.Scene(engine);
 const camera=new B.FreeCamera('Chase',new V(0,2,-7),scene);
 camera.minZ=.075;camera.maxZ=1400;camera.fov=.85;
 const havok=HavokPhysics({locateFile:local});
 const load=file=>B.SceneLoader.LoadAssetContainerAsync('./',file,scene);
 const models=Promise.all([load('458.glb'),load('grid.glb')]);
 const sky=new B.PhotoDome('Zwartkops','sunset.webp',{size:1060,resolution:64},scene);
 sky.rotation.y=.54;sky.mesh.applyFog=false;
 scene.environmentTexture=new B.HDRCubeTexture('light.hdr',scene,256,false,true,false,true);
 scene.environmentTexture.rotationY=.54;
 scene.environmentIntensity=.78;
 scene.fogMode=B.Scene.FOGMODE_EXP2;scene.fogDensity=.0039;scene.fogColor=new B.Color3(.91,.76,.62);
 const sun=new B.DirectionalLight('Evening sun',new V(-.74,-.49,-.66),scene);
 sun.position.set(59,39,53);sun.intensity=2.1;sun.diffuse=new B.Color3(1,.79,.57);
 sun.shadowMinZ=1;sun.shadowMaxZ=188;sun.shadowFrustumSize=55;
 const shadows=new B.ShadowGenerator(2048,sun);shadows.usePercentageCloserFiltering=true;
 shadows.filteringQuality=B.ShadowGenerator.QUALITY_HIGH;shadows.normalBias=.018;shadows.bias=.00035;
 const fill=new B.HemisphericLight('Skylight',V.Up(),scene);fill.intensity=.52;fill.groundColor=C('#72645f');
 const pipe=new B.DefaultRenderingPipeline('Finish',true,scene,[camera]);
 pipe.samples=4;pipe.fxaaEnabled=true;pipe.bloomEnabled=true;pipe.bloomThreshold=1.13;pipe.bloomWeight=.22;pipe.bloomKernel=48;
 const grade=scene.imageProcessingConfiguration;
 grade.toneMappingEnabled=true;grade.toneMappingType=B.ImageProcessingConfiguration.TONEMAPPING_ACES;
 grade.exposure=1.02;grade.contrast=1.18;grade.vignetteEnabled=true;grade.vignetteWeight=1.05;
 const assets='../mumbaimajnu/babylon/';
 function material(name,hex,rough=.68,metal=0){
 const m=new B.PBRMaterial(name,scene);m.albedoColor=C(hex);m.roughness=rough;m.metallic=metal;m.backFaceCulling=false;return m;
 }
 function tex(file){const t=new B.Texture(assets+file+'.webp',scene);t.anisotropicFilteringLevel=16;return t}
 const asphalt=material('Track','#c5c1bf',.78);
 asphalt.albedoTexture=tex('asphalt_02_Diffuse');asphalt.bumpTexture=tex('asphalt_02_nor_gl');asphalt.bumpTexture.level=.38;
 asphalt.metallicTexture=tex('asphalt_02_arm');asphalt.useRoughnessFromMetallicTextureAlpha=false;
 asphalt.useRoughnessFromMetallicTextureGreen=true;asphalt.useMetallnessFromMetallicTextureBlue=true;
 const verge=material('Verge','#d2bb91');verge.albedoTexture=tex('leafy_grass_Diffuse');
 const white=material('Paint','#fff6dd'),red=material('Kerbs','#f44316'),iron=material('Steel','#6d747e',.49,.63),dark=material('Carbon','#252933',.46,.27);
 const luminous=material('Signal','#ff4516');luminous.emissiveColor=new B.Color3(1.65,.17,.02);
 // Keep the playable corridor in track coordinates. Re-sample the visible
 // road relative to the driver so even long runs retain sub-metre precision.
 const curve=s=>26*sin(s/132)+39*sin(s/226)+11*sin(s/87);
 const slope=s=>26/132*cos(s/132)+39/226*cos(s/226)+11/87*cos(s/87);
 const roadX=(s,d)=>curve(s)-curve(d)-slope(d)*(s-d);
 const ribbons=[];
 function strip(name,m,edges,repeat=8,step=4,gap=0){
 const mesh=new B.Mesh(name,scene),pos=[],uv=[],indices=[],norm=[];
 const segments=Math.ceil(510/step);
 for(let j=0;j<segments;j++)for(const [a,y,b,h] of edges){
 const n=pos.length/3;
 for(const [u,v,w] of [[a,y,0],[b,h,0],[a,y,step-gap],[b,h,step-gap]]){
 pos.push(u,v,j*step+w);uv.push(u/repeat,(j*step+w)/repeat);
 norm.push(y===h?0:Math.sign(y-h),y===h?1:0,0);
 }
 indices.push(n,n+1,n+2,n+2,n+1,n+3);
 }
 const xyz=new Float32Array(pos),coords=new Float32Array(uv);
 mesh.setVerticesData('position',xyz,true);mesh.setVerticesData('normal',norm);mesh.setVerticesData('uv',coords,true);
 mesh.setIndices(indices);mesh.material=m;mesh.alwaysSelectAsActiveMesh=true;mesh.receiveShadows=true;mesh.isPickable=false;
 ribbons.push(d=>{
 const origin=floor(d/step)*step-32;
 for(let j=0;j<pos.length;j+=3){
 const s=origin+pos[j+2];xyz[j]=pos[j]+roadX(s,d);xyz[j+2]=s-d;
 coords[j/3*2+1]=(origin%repeat+pos[j+2])/repeat;
 }
 mesh.updateVerticesData('position',xyz,false);mesh.updateVerticesData('uv',coords,false);
 });
 }
 strip('Tarmac',asphalt,[[-9,0,9,0]],6.8);
 strip('Grass',verge,[[-150,-.055,-9,-.055],[9,-.055,150,-.055]],7);
 strip('Lane divisions',white,[-4,0,4].map(x=>[x-.052,.012,x+.052,.012]),1,12,7);
 for(const side of [-1,1]){
 const edge=(a,b,y)=>[side*a,y,side*b,y];
 strip('Shoulder',white,[edge(7.88,8.06,.013),edge(8.1,9,.015)]);
 strip('Striped kerbs',red,[edge(8.1,9,.024)],1,6,3);
 strip('Guardrail',iron,[.34,.66,.98].flatMap(y=>[[side*10.6,y,side*10.6,y+.25],edge(10.58,10.78,y+.25)]));
 strip('Supports',dark,[[side*10.8,0,side*10.8,1.23]],1,4,3.85);
 strip('Reflectors',luminous,[[side*10.56,.71,side*10.56,.89]],1,12,11.52);
 }
 function box(parent,x,y,z,w,h,l,m){
 const b=B.MeshBuilder.CreateBox('Structure',{width:w,height:h,depth:l},scene);
 b.parent=parent;b.position.set(x,y,z);b.material=m;b.receiveShadows=true;return b;
 }
 function sign(text,bg,color){
 const m=new B.StandardMaterial(text,scene),t=new B.DynamicTexture('Artwork',{width:1536,height:192},scene,true);
 const g=t.getContext();g.fillStyle=bg;g.fillRect(0,0,1536,192);g.fillStyle=color;g.font='144px Race';g.textAlign='center';g.fillText(text,768,147,1490);
 t.update();m.diffuseTexture=t;m.emissiveTexture=t;m.emissiveColor=new B.Color3(.44,.44,.44);m.specularColor=B.Color3.Black();m.backFaceCulling=false;return m;
 }
 function board(parent,y,w,h,m){
 const p=B.MeshBuilder.CreatePlane('Billboard',{width:w,height:h},scene);p.parent=parent;p.position.y=y;p.material=m;
 }
 const sponsor=sign('///   APEX RUSH   ///','#141923','#ffffff'),sponsor2=sign('RUSH    /    MOTORSPORT','#ed4016','#ffffff');
 const checkpoint=sign('///    CHECKPOINT    ///','#ff4816','#ffffff');
 const gate=new B.TransformNode('Timing gate',scene);
 for(const side of [-1,1]){
 box(gate,side*9.7,3.7,0,.65,7.4,.75,dark);box(gate,side*9.7,3.4,-.4,.23,6.8,.08,luminous);
 }
 box(gate,0,7.5,0,20.3,2.35,.8,dark);board(gate,7.5,18,2.18,checkpoint);gate.getChildMeshes().at(-1).position.z=-.42;
 const furniture=[];
 for(let i=0;i<20;i++){
 const root=new B.TransformNode('Trackside',scene),side=i%2?1:-1;
 const tower=new B.TransformNode('Floodlight',scene);tower.parent=root;tower.position.x=side*13;
 box(tower,0,5.5,0,.18,11,.18,iron);box(tower,0,10.9,0,3.4,.87,.3,dark);
 for(let k=-2;k<=2;k++)box(tower,k*.63,10.95,-.17,.54,.55,.08,white);
 const ad=new B.TransformNode('Ad',scene);ad.parent=root;ad.position.x=-side*12.1;ad.rotation.y=-side*1.26;
 board(ad,1.9,10,1.35,i%3?sponsor:sponsor2);
 for(const x of [-3.4,3.4])box(ad,x,.9,.15,.14,1.8,.14,dark);
 furniture.push(root);
 }
 // Covered spectator stands and braking markers, recycled along the circuit.
 const stands=[];
 const seats=material('Seating','#313942',.88);
 const spectators=new B.DynamicTexture('Crowd', {width:1024,height:128},scene,true);
 const crowd=spectators.getContext();
 crowd.fillStyle='#151b26';crowd.fillRect(0,0,1024,128);
 const colors=['#d2c7af','#9c3624','#33668f','#282829','#faaa27','#c3c9c9'];
 for(let row=0;row<8;row++)for(let col=0;col<100;col++){
 const x=col*10+Math.random()*3,y=16*row;
 crowd.fillStyle=colors[floor(Math.random()*colors.length)];crowd.fillRect(x,y+5,8,9);
 crowd.fillStyle='#b08262';crowd.fillRect(x+2,y,4,5);
 }
 spectators.update();seats.albedoTexture=spectators;seats.emissiveTexture=spectators;seats.emissiveColor=C('#555555');
 const fence=new B.StandardMaterial('Mesh fence',scene);
 const wire=new B.DynamicTexture('Wire',128,scene,true),g=wire.getContext();
 g.strokeStyle='#111920a0';g.lineWidth=3;
 for(let k=-128;k<=256;k+=32){g.beginPath();g.moveTo(k,0);g.lineTo(k+128,128);g.moveTo(k,0);g.lineTo(k-128,128);g.stroke()}
 wire.hasAlpha=true;wire.update();wire.wrapU=wire.wrapV=B.Texture.WRAP_ADDRESSMODE;wire.uScale=24;wire.vScale=2;
 fence.diffuseTexture=wire;fence.useAlphaFromDiffuseTexture=true;fence.backFaceCulling=false;fence.specularColor=B.Color3.Black();

 for(let i=0;i<5;i++){
 const root=new B.TransformNode('Grandstand',scene);

 box(root,22,1,0,11.5,2,44,dark);
 box(root,26,4,0,.5,8,44,iron);
 for(let k=-21;k<=21;k+=42)box(root,21,3,k,10,6,.45,iron);
 const bank=B.MeshBuilder.CreatePlane('Spectators',{width:42,height:10.9},scene);
 bank.material=seats;bank.parent=root;bank.position.set(21,4.34,0);bank.rotation.y=PI/2;bank.rotation.x=.99;
 for(let k=-22;k<=22;k+=5.5)box(root,16.4,4.65,k,.18,9.3,.18,dark);
 const screen=B.MeshBuilder.CreatePlane('Safety net',{width:50,height:3.82},scene);
 screen.parent=root;screen.position.set(11.2,2.8,0);screen.rotation.y=PI/2;screen.material=fence;
 for(let k=-25;k<=25;k+=5)box(root,11.2,2.4,k,.085,4.8,.085,dark);
 box(root,11.2,4.7,0,.12,.09,50,iron);
 for(let k=-20;k<=20;k+=8)box(root,25,4.8,k,.3,9.6,.34,iron);
 const roof=box(root,21,9.3,0,14,.35,46,dark);roof.rotation.z=-.065;
 box(root,14,9.74,0,.28,.48,46,red);
 box(root,14,9.45,0,.28,.12,46,luminous);
 for(let k=-16;k<=16;k+=11){
 const banner=new B.TransformNode('Sponsor',scene);banner.parent=root;banner.position.set(15.67,0,k);banner.rotation.y=PI/2;
 board(banner,2,10.8,1.42,k<0?sponsor:sponsor2);
 }
 stands.push(root);
 }
 let lastRoad=-Infinity;
 function track(d,next){
 if(lastRoad===d)return;lastRoad=d;
 for(const redraw of ribbons)redraw(d);
 furniture.forEach((o,i)=>{
 const s=32+i*26+520*Math.ceil((d-30-32-i*26)/520);
 o.position.set(roadX(s,d),0,s-d);o.rotation.y=Math.atan(slope(s)-slope(d));
 });
 stands.forEach((o,i)=>{
 const s=90+i*146+730*Math.ceil((d-50-90-i*146)/730);
 const angle=Math.atan(slope(s)-slope(d));
 o.position.set(roadX(s,d)+(i%2?-1:1)*12*(1/cos(angle)-1),0,s-d);o.rotation.y=(i%2?PI:0)+angle;
 });
 gate.setEnabled(next-d<445);
 gate.position.set(roadX(next,d),0,next-d);gate.rotation.y=Math.atan(slope(next)-slope(d));
 }
 const [playerModel,rivalModel]=await models;
 const hk=await havok,plugin=new B.HavokPlugin(true,hk);
 scene.enablePhysics(V.Zero(),plugin);scene.physicsEnabled=false;
 const bodies=[];
 const shadeTex=new B.DynamicTexture('Contact',256,scene,true),ctx=shadeTex.getContext();
 const grad=ctx.createRadialGradient(128,128,0,128,128,128);grad.addColorStop(0,'#000f');grad.addColorStop(.68,'#000c');grad.addColorStop(1,'#0000');
 ctx.fillStyle=grad;ctx.fillRect(0,0,256,256);shadeTex.update();shadeTex.hasAlpha=true;
 const shade=new B.StandardMaterial('Tyre shadow',scene);shade.diffuseTexture=shadeTex;shade.disableLighting=true;shade.useAlphaFromDiffuseTexture=true;
 function car(model,color,index){
 const root=new B.TransformNode('Racer '+index,scene);
 const copy=model.instantiateModelsToScene(n=>n,false,{doNotInstantiate:true});
 const shell=copy.rootNodes[0];shell.parent=root;
 const bounds=shell.getHierarchyBoundingVectors(true);
 shell.position.y=.035-bounds.min.y;
 const paint=material('Enamel '+index,color,.26,.38);paint.clearCoat.isEnabled=true;paint.clearCoat.intensity=1;paint.clearCoat.roughness=.09;
 const alloy=material('Graphite','#494951',.28,.84);
 const glass=material('Smoked glass','#18232c',.12,.56);
 const tail=material('Tail','#d00b03',.21,.25);tail.emissiveColor=new B.Color3(.72,.012,.005);
 for(const m of root.getChildMeshes()){
 const name=m.material?.name||'';
 if(name==='Body_Color')m.material=paint;
 if(m.name.startsWith('rim')||m.name==='wheel')m.material=alloy;
 if(name==='Glass_Gray')m.material=glass;
 if(name==='Taillight_Glass')m.material=tail;
 m.receiveShadows=true;shadows.addShadowCaster(m,false);
 }
 const wheels=root.getDescendants().filter(n=>/^wheel_[rf][lr]$/.test(n.name));
 const shadow=B.MeshBuilder.CreateGround('Contact',{width:3.05,height:6.55},scene);
 shadow.parent=root;shadow.position.y=.031;shadow.material=shade;
 const node=new B.TransformNode('Chassis '+index,scene);
 node.rotationQuaternion=Q.Identity();node.position.z=index*60;
 const body=new B.PhysicsBody(node,B.PhysicsMotionType.DYNAMIC,false,scene);
 body.shape=new B.PhysicsShapeBox(V.Zero(),Q.Identity(),new V(1.92,1.17,4.42),scene);
 body.shape.material={friction:.12,restitution:.21};
 body.setMassProperties({mass:1450,inertia:V.Zero()});bodies.push(body);
 return {root,tail,wheels,body,node,paint,index};
 }
 const player=car(playerModel,'#ff2108',0);
 const opponents=['#ffc122','#2165fc','#eeeeed','#6823ac','#11a796','#ffa30d','#263042','#ad1937'].map((c,i)=>car(rivalModel,c,i+1));
 // Fixed local simulation. Only visual meshes follow the spline.
 const step=1/90;
 let mode='grid',distance=0,base=0,speed=0,steer=0,boost=1,boosting=false,remaining=30,sector=1,passes=0;
 let cameraMode=0,elapsed=0,cooldown=0,shake=0,message=0,accumulator=0,previous=0;
 function teleport(r,x,z,v=0){
 r.node.position.set(x,0,z);r.node.rotationQuaternion.copyFrom(Q.Identity());
 r.node.computeWorldMatrix(true);
 r.body.setPrestepType(B.PhysicsPrestepType.TELEPORT);
 plugin.setPhysicsBodyTransformation(r.body,r.node);
 r.body.setPrestepType(B.PhysicsPrestepType.DISABLED);
 r.body.setLinearVelocity(new V(0,0,v));r.body.setAngularVelocity(V.Zero());
 }
 const lanes=[-6,-2,2,6];
 function spawn(r,z,start=false){
 const lane=start?[2,0,3,1,3,2,0,1][r.index-1]:floor(Math.random()*4);
 r.lane=lanes[lane];r.target=(start&&r.index===1?21:24+Math.random()*13)+min(11,sector-1);
 r.passed=false;r.hit=false;r.phase=Math.random()*6;
 teleport(r,r.lane,z,r.target);
 }
 function reset(){
 distance=base=speed=steer=elapsed=cooldown=shake=message=accumulator=passes=0;
 lastRoad=-Infinity;sector=1;remaining=30;boost=1;boosting=false;
 teleport(player,0,0);
 opponents.forEach((r,i)=>spawn(r,25+i*46,true));
 $('notice').textContent='';clearInput();
 }
 function announce(text,duration=1){$('notice').textContent=text;message=duration}
 player.body.setCollisionCallbackEnabled(true);
 player.body.getCollisionObservable().add(ev=>{
 const other=opponents.find(r=>r.body===ev.collidedAgainst||r.body===ev.collider);
 if(other)other.hit=true;
 if(cooldown<=0&&mode==='run'){
 cooldown=.85;shake=.24;boost=max(0,boost-.16);
 tone(60,.37,'sawtooth');announce('CONTACT',.65);
 }
 });
 function update(dt){
 elapsed+=dt;remaining-=dt;cooldown-=dt;shake=max(0,shake-dt);message-=dt;
 if(message<=0)$('notice').textContent='';
 const down=(a,b)=>pressed(a)||pressed(b);
 const gas=down('KeyW','ArrowUp'),brake=down('KeyS','ArrowDown')||pressed('Space');
 const turn=Number(down('KeyD','ArrowRight'))-Number(down('KeyA','ArrowLeft'));
 steer+=(turn-steer)*(1-exp(-14*dt));
 const p=player.node.position,v=player.body.getLinearVelocity();
 const draft=opponents.some(r=>r.node.position.z>p.z+4&&r.node.position.z<p.z+25&&abs(r.node.position.x-p.x)<1.65);
 boosting=down('ShiftLeft','ShiftRight')&&boost>.003&&speed>7&&!brake;
 boost=limit(boost+dt*(boosting?-.235:draft?.22:.029),0,1);
 const shoulder=abs(p.x)>8.15;
 const drive=brake?-23:boosting?21:gas?12.8:0;
 const drag=1.12+.00187*speed*speed+(shoulder?12:0);
 const target=limit(v.z+dt*(drive-drag),0,98);
 const bend=(slope(distance+1)-slope(distance))*speed*speed;
 const lateral=steer*min(10,speed*.6)-bend*.23;
 const vx=v.x+limit((lateral-v.x)*10,-39,39)*dt;
 player.body.setLinearVelocity(new V(vx,0,target));
 for(const r of opponents){
 const pos=r.node.position,vel=r.body.getLinearVelocity();
 const weave=r.index%3===0?2.25:0;
 const lane=limit(r.lane+(.38+weave)*sin(elapsed*.48+r.phase),-6.7,6.7);
 const desired=limit((lane-pos.x)*1.7,-3,3);
 r.body.setLinearVelocity(new V(vel.x+limit(desired-vel.x,-8*dt,8*dt),0,vel.z+limit(r.target-vel.z,-5*dt,4*dt)));
 }
 plugin.executeStep(dt,bodies);
 let velocity=player.body.getLinearVelocity();
 speed=limit(velocity.z,0,98);
 if(abs(p.x)>9.44){
 const side=Math.sign(p.x);
 if(cooldown<=0){speed*=.72;shake=.22;cooldown=.85;tone(72,.3,'sawtooth');announce('BARRIER',.6)}
 teleport(player,side*9.38,p.z,speed);
 player.body.setLinearVelocity(new V(-side*3,0,speed));
 }
 if(p.z>=1000){
 for(const r of [player,...opponents]){
 const u=r.body.getLinearVelocity();
 teleport(r,r.node.position.x,r.node.position.z-1000);r.body.setLinearVelocity(u);
 }
 base+=1000;
 }
 distance=base+p.z;
 for(const r of opponents){
 const gap=r.node.position.z-p.z;
 if(gap< -4.6&&!r.passed){
 r.passed=true;passes++;
 if(!r.hit){remaining+=.65;boost=min(1,boost+.12);announce('PASS   +0.65 S',.7);tone(740,.12)}
 }
 if(gap< -38||gap>560||abs(r.node.position.x)>10){
 // Fill the furthest open section without stacking cars at the same point.
 let ahead=335+Math.random()*98;
 for(let i=0;i<10&&opponents.some(q=>q!==r&&abs(q.node.position.z-p.z-ahead)<23);i++)ahead-=26;
 spawn(r,p.z+ahead);
 }
 }
 if(distance>=sector*1000){
 const bonus=max(12.5,18-.5*sector);sector++;remaining=min(38,remaining+bonus);
 boost=min(1,boost+.35);announce('CHECKPOINT   +'+bonus+' S',1.6);tone(1040,.55);
 }
 if(remaining<=0){remaining=0;endRun()}
 }
 function drawCar(r,hero=false){
 const dz=r.node.position.z-player.node.position.z,offset=r.node.position.x;
 const visible=r===player||(!hero&&dz> -12&&dz<310);
 r.root.setEnabled(visible);if(!visible)return;
 r.root.position.set(roadX(distance+dz,distance)+offset,0,dz);
 const vx=r.body.getLinearVelocity().x;
 r.root.rotation.y=(hero?0:PI)+Math.atan(slope(distance+dz)-slope(distance))+vx*.013;
 r.root.rotation.z=-vx*.0024;
 const spin=(r===player?distance:elapsed*r.target)/.358;
 for(const w of r.wheels)w.rotationQuaternion.copyFrom(Q.RotationAxis(B.Axis.X,-spin-PI/2));
 }
 function view(){
 const hero=mode==='grid',p=player.node.position;
 track(distance,sector*1000);
 const heading=Math.atan(slope(distance))-Math.atan(slope(0));
 sky.rotation.y=.54-heading;scene.environmentTexture.rotationY=.54-heading;
 drawCar(player,hero);for(const o of opponents)drawCar(o,hero);
 player.tail.emissiveColor.r=pressed('KeyS')||pressed('ArrowDown')||pressed('Space')?3.6:.85;
 if(hero){
 camera.position.set(-4.55,1.57,-5.85);
 camera.fov=max(.71,1.12/engine.getAspectRatio(camera));camera.setTarget(new V(-1.29,.78,1.24));
 }else{
 const near=cameraMode===1,hood=cameraMode===2;
 const s=shake*(Math.random()-.5);
 camera.position.set(p.x*(hood?1:.93)-steer*(hood?0:.27)+s, (hood?1.42:near?1.77:2.64)+s,hood?.42:near?-5.42:-7.26);
 camera.fov=(hood?1.06:near?.91:.83)+speed*.00145+(boosting?.084:0);
 camera.setTarget(new V(p.x+roadX(distance+30,distance)*.48+steer*.4,hood?1.02:near?1.65:1.24,hood?13:near?10:13));
 }
 }
 function hud(){
 const gear=limit(1+floor(speed/12.8),1,7);
 $('speed').textContent=round(speed*3.6);$('gear').textContent='G'+gear;
 $('boost').style.transform='scaleX('+boost+')';
 $('time').textContent=remaining.toFixed(1)+'s';$('time').style.color=remaining<6?'#ff653a':'white';
 $('sector').textContent='CHECKPOINT '+String(sector).padStart(2,'0');
 $('remaining').textContent=Math.ceil(sector*1000-distance)+' M';
 $('progress').style.transform='scaleX('+limit(distance/1000-sector+1,0,1)+')';
 $('distance').textContent=km(distance);$('passes').textContent=passes+' PASSED';
 if(audio){
 const rpm=42+(speed-(gear-1)*12.8)*6+gear*3;
 motor.frequency.setTargetAtTime(rpm,audio.currentTime,.04);
 whine.frequency.setTargetAtTime(rpm*2.02,audio.currentTime,.06);
 wind.gain.value=.00045*speed+(boosting?.034:0);
 volume.gain.setTargetAtTime(muted||mode!=='run'?0:pressed('KeyW')||pressed('ArrowUp')?.77:.45,audio.currentTime,.04);
 }
 }
 function setMode(next){
 mode=next;clearInput();accumulator=0;previous=performance.now();
 const active=mode==='run';
 for(const id of ['menu','controls','shade'])$(id).hidden=active;
 $('caption').hidden=mode!=='grid';
 $('hud').hidden=$('pause').hidden=!active;
 $('restart').hidden=mode!=='paused';
 if(!active&&audio)volume.gain.value=0;
 }
 function start(){
 if(mode==='run')return;
 sound();if(mode!=='paused')reset();
 setMode('run');tone(460,.22);$('start').blur();view();hud();engine.runRenderLoop(frame);
 }
 function pause(){
 if(mode!=='run')return;
 setMode('paused');$('title').innerHTML='PIT<br><em>STOP</em>';
 $('mode').textContent='RACE PAUSED';$('desc').textContent=km(distance)+'   /   '+passes+' rivals passed';
 $('label').textContent='RESUME';engine.stopRenderLoop(frame);
 }
 function endRun(){
 const record=distance>best;
 if(record){best=distance;try{localStorage.apexRushBest=best}catch{}}
 $('record').textContent=km(best);$('mode').textContent=record?'NEW PERSONAL BEST':'TIME EXPIRED';
 $('title').innerHTML='RUN<br><em>OVER</em>';
 $('desc').textContent=km(distance)+'   /   '+passes+' rivals passed';
 $('label').textContent='RACE AGAIN';setMode('over');tone(145,.5);engine.stopRenderLoop(frame);
 }
 function frame(){
 if(mode!=='run')return;
 const now=performance.now();
 accumulator+=min(.2,(now-previous)/1000);previous=now;
 while(accumulator>=step&&mode==='run'){accumulator-=step;update(step)}
 view();hud();scene.render();
 }
 reset();view();
 $('label').textContent='PREPARING GRID';
 scene.render();await scene.whenReadyAsync();scene.render();
 $('world').style.opacity=1;
 $('label').textContent='START RACE';$('start').disabled=false;
 const cycleCamera=()=>{if(mode==='run')cameraMode=(cameraMode+1)%3};
 $('cameraTouch').onclick=cycleCamera;
 for(const button of document.querySelectorAll('[data-drive]')){
 button.oncontextmenu=e=>e.preventDefault();
 button.onpointerdown=e=>{
 if(mode!=='run'||e.button!==0)return;
 e.preventDefault();
 button.setPointerCapture(e.pointerId);
 contacts.set(e.pointerId,button);
 button.classList.add('pressed');
 };
 button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>releaseContact(e.pointerId);
 }
 $('start').onclick=start;$('pause').onclick=pause;
 $('restart').onclick=()=>{reset();start()};
 addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.code.startsWith('Arrow')||e.code==='Space')e.preventDefault();
 if(e.repeat)return;
 if(e.code==='KeyM')$('sound').click();
 if(e.code==='KeyF')$('full').click();
 if(e.code==='Enter'&&mode!=='run'){e.preventDefault();start();return}
 if(e.code==='Escape'||e.code==='KeyP'){if(mode==='run')pause();else if(mode==='paused')start();return}
 if(mode==='run'){
 if(e.code==='KeyC')cycleCamera();
 held.add(e.code);
 }
 });
 addEventListener('keyup',e=>held.delete(e.code));
 addEventListener('blur',pause);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
 addEventListener('resize',()=>{if(mode!=='run'){view();scene.render()}});
}
document.fonts.load('144px Race').then(init).catch(failed);
