const B=BABYLON,V=B.Vector3
export function cockpit(scene,cam){
 const root=new B.TransformNode('flight deck',scene);root.parent=cam
 const paint=(id,c)=>{
  const m=new B.StandardMaterial(id,scene)
  m.diffuseColor=B.Color3.FromHexString(c);m.specularColor.set(.065,.065,.065);return m
 }
 const dark=paint('rubber','#111720'),steel=paint('metal','#444951'),trim=paint('shade','#292e33')
 const mount=(m,x,y,z,mat)=>{
  m.position.set(x,y,z);m.material=mat;m.parent=root;m.isPickable=false;m.renderingGroupId=2;return m
 }
 const box=(x,y,z,w,h,l,m=dark)=>mount(B.MeshBuilder.CreateBox('panel',{width:w,height:h,depth:l},scene),x,y,z,m)
 const dial=(x,y,z,r,m)=>{const d=mount(B.MeshBuilder.CreateCylinder('dial',{height:.024,diameter:2*r,tessellation:20},scene),x,y,z,m);d.rotation.x=Math.PI/2;return d}
 box(0,-.396,1.04,2.36,.39,.32,trim)
 box(0,-.206,1,2.24,.041,.34)
 box(0,-.192,.83,1.95,.026,.021,steel)
 for(const s of [-1,1]){
  box(.243+.023*s,.187,1.54,.019,.97,.132,trim).rotation.x=-.43
  box(.85*s,.023,1.009,.108,1.35,.18).rotation.z=.27*s
  box(.87*s,.05,.98,.065,1.38,.18,steel).rotation.z=.27*s
  box(.62*s,-.389,.833,.28,.31,.154)
  for(let i=0;i<4;i++)for(let j=0;j<2;j++){
   const x=(.529+i*.061)*s,y=-.263-j*.08
   dial(x,y,.742,.024,steel);dial(x,y,.727,.019,dark)
   box(x,y+.012,.711,.003,.009,.002,steel)
  }
 }
 const screen=new B.StandardMaterial('instruments',scene)
 const tex=new B.DynamicTexture('PFD',{width:1536,height:320},scene,false)
 screen.emissiveTexture=tex;screen.disableLighting=true;screen.backFaceCulling=false
 const ctx=tex.getContext();tex.update()
 mount(B.MeshBuilder.CreatePlane('display',{width:.86,height:.18},scene),0,-.293,.847,screen)
 const yoke=new B.TransformNode('yoke',scene);yoke.parent=root;yoke.position.set(-.215,-.326,.68)
 const grip=mount(B.MeshBuilder.CreateTube('column',{path:[[-.127,.048],[-.12,-.005],[-.069,-.036],[.069,-.036],[.12,-.005],[.127,.048]].map(([x,y])=>new V(x,y,0)),radius:.014,tessellation:12,cap:3},scene),0,0,0,dark)
 grip.parent=yoke
 let last=-1
 return (s,pos,visible,pan,tilt)=>{
  root.setEnabled(visible)
  if(!visible)return
  root.rotation.set(-tilt,-pan,0);root.position.y=.0025*Math.sin(39*s.clock)*(.31+s.storm)
  yoke.rotation.z=-s.bank*.72
  if(Math.abs(s.clock-last)<.045&&last!==s.clock)return
  last=s.clock
  const c=ctx
  const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
  const text=(v,x,y,size=25,col='#ccebf2')=>{c.fillStyle=col;c.font='bold '+size+'px monospace';c.textAlign='center';c.fillText(v,x,y)}
  rect(0,0,1536,320,'#0a1017')
  for(let x of [4,516,1028]){
   rect(x,0,504,320,'#34414b');rect(x+7,7,490,306,'#071722')
  }
  c.save();c.beginPath();c.rect(120,42,270,237);c.clip()
  c.translate(256,159);c.rotate(s.bank);c.translate(0,s.pitch*405)
  rect(-400,-500,800,500,'#217aba');rect(-400,0,800,500,'#916136')
  for(let i=-8;i<=8;i++)rect(i?-38:-200,i*34,i?76:400,3,'white')
  c.restore()
  rect(172,158,66,6,'#ffbf3e');rect(274,158,66,6,'#ffbf3e')
  text('TAS',62,99);text('ALT',446,99)
  text(Math.round(s.speed*3.6),62,165,34,'white');text(Math.round(pos.y),446,165,32,'white')
  text('KM/H',62,211,21);text('M',446,211,21)
  text('HDG  '+String(Math.round((s.yaw*180/Math.PI%360+360)%360)%360).padStart(3,'0')+'°',256,32)
  text(Math.round(s.climb)+' M/S',256,305)
  text('CITATION II',768,48,33,'white')
  for(let i=0;i<2;i++){
   const x=649+i*232
   c.beginPath();c.arc(x,164,75,2.45,2.45+4.5*(.2+.8*s.throttle));c.strokeStyle='#65deb7';c.lineWidth=10;c.stroke()
   text((21+78*s.throttle).toFixed(1),x,175,31,'#72f8c4')
   text('N1  '+(i+1),x,266)
  }
  text(s.gear?'GEAR DOWN   FLAPS':'GEAR UP   CLEAN',768,302,20,'#6ef1bf')
  text('NAV   /   KHUMBU',1280,40,23)
  for(const [name,x,z] of [['VNLK',-16486,-37354],['EVT',2680,-4000],['CHO',-23400,7960],['MAK',18720,-14800]]){
   text(name,1270+x*.006,135-z*.0038,21,'#73d2e7')
  }
  c.save();c.translate(1270+pos.x*.006,135-pos.z*.0038);c.rotate(s.yaw)
  rect(-2,-17,5,34,'#ffd660');rect(-15,-4,30,5,'#ffd660');c.restore()
  tex.update()
 }
}
