// One vertex buffer per moving part. Local +Z faces the diver.
const B=BABYLON,V=B.Vector3
export function finish(scene){
 const m=new B.ShaderMaterial('brine',scene,{
 vertexSource:`precision highp float;
 attribute vec3 position,normal;attribute vec4 color;
 uniform mat4 world,worldViewProjection;
 varying vec3 N,P,L,C;
 void main(){C=color.rgb;L=position;P=(world*vec4(position,1.)).xyz;
 N=normalize(mat3(world)*normal);gl_Position=worldViewProjection*vec4(position,1.);}`,
 fragmentSource:`precision highp float;
 varying vec3 N,P,L,C;
 uniform sampler2D pits;uniform vec3 eye,look;uniform float light,pulse;
 void main(){
 vec3 v=normalize(eye-P);
 float d=length(eye-P);
 vec2 uv=vec2(L.x+L.z*.54,L.y+L.z*.32);
 vec3 grain=texture2D(pits,uv*1.5).rgb;
 vec3 n=normalize(N+.23*(grain-.5));
 float beam=smoothstep(.79,.99,dot(-v,look))*light;
 float facing=max(0.,dot(n,v));
 float glow=step(1.01,max(C.g,C.r));
 float gun=1.-step(.96,d);
 vec3 base=C*(.42+.86*grain.r+.34*grain.b);
 if(C.r>.28&&C.g>.26&&grain.g<.29&&gun<.5)base*=vec3(.59,.19,.17);
 vec3 lit=base*(.19+.46*gun+.24*n.y+(1.25*beam+2.*pulse)*(.25+.75*facing));
 lit+=vec3(.13,.21,.24)*pow(facing,24.)*(beam+.22);
 lit+=vec3(.04,.17,.19)*pow(1.-abs(dot(n,v)),3.);
 lit=mix(lit,C,glow);
 gl_FragColor=vec4(mix(lit,vec3(.018,.075,.103),1.-exp(-d*.052)),1.);
 }`},{attributes:['position','normal','color'],uniforms:['world','worldViewProjection','eye','look','light','pulse'],samplers:['pits']})
 m.setTexture('pits',new B.Texture('./oxide.webp',scene))
 return m
}
function kit(scene,mat){
 let p=[],n=[],c=[],ix=[]
 function part(type,color,x,y,z,w,h,l,rx=0,ry=0,rz=0){
  const data=type===0?B.VertexData.CreateSphere({segments:7,diameterX:w,diameterY:h,diameterZ:l}):
   type===1?B.VertexData.CreateBox({width:w,height:h,depth:l}):
   B.VertexData.CreateCylinder({diameterTop:w,diameterBottom:l,height:h,tessellation:16})
  data.transform(B.Matrix.Compose(V.One(),B.Quaternion.RotationYawPitchRoll(ry,rx,rz),new V(x,y,z)))
  const base=p.length/3
  for(let i of data.indices)ix.push(base+i)
  for(let i=0;i<data.positions.length;i+=3)c.push(...color,1)
  p.push(...data.positions);n.push(...data.normals)
 }
 function mesh(name,parent,x=0,y=0,z=0){
  const m=new B.Mesh(name,scene),d=new B.VertexData()
  d.positions=p;d.normals=n;d.colors=c;d.indices=ix;d.applyToMesh(m)
  p=[];n=[];c=[];ix=[]
  m.parent=parent;m.material=mat;m.position.set(x,y,z);m.isPickable=false
  return m
 }
 return [part.bind(null,0),part.bind(null,1),part.bind(null,2),mesh]
}
const dark=[.033,.029,.028],bone=[.77,.68,.44],blood=[.36,.016,.014],raw=[.16,.009,.012]
export function infected(scene,mat,i){
 const [oval,box,tube,mesh]=kit(scene,mat)
 const root=new B.TransformNode('infected',scene)
 const skin=[[.45,.49,.41],[.38,.41,.35],[.32,.39,.39]][i%3]
 const cloth=[[.11,.14,.17],[.51,.46,.36],[.27,.20,.15],[.085,.11,.14]][i%4]
 const parts=[],arms=[],legs=[]
 for(let j=0;j<8;j++){
  const u=Math.sin(i+j*7)
  box(cloth,u*.144,-.31,.103,.041,.106+.082*Math.cos(j*4+i),.028,0,0,u*.28)
 }
 oval(cloth,0,0,0,.49,.62,.29)
 tube(cloth,0,-.19,0,.425,.42,.36)
 oval(skin,0,.284,0,.146,.21,.15)
 for(let s of [-1,1]){
  box(cloth,s*.087,.132,.144,.092,.302,.031,0,0,-s*.5)
  for(let j=0;j<3;j++)oval(bone,s*.086,.08-j*.105,.151,.018,.018,.012)
 }
 box(dark,0,-.295,0,.37,.05,.29)
 for(let k=0;k<14;k++)oval(k%2?blood:raw,-.13+Math.sin(k)*.054,.09-k*.017,.141,.04,.06+k*.007,.023)
 for(let k=0;k<4;k++)oval(bone,-.13,.06-k*.044,.16,.105,.016,.022,0,0,.25)
 const body=mesh('chest',root);parts.push(body)
 oval(skin,0,.074,0,.246,.306,.24)
 oval(skin,0,-.013,.043,.195,.184,.18)
 oval(dark,0,.142,-.033,.25,.187,.207)
 oval(raw,0,-.037,.133,.127,.095,.042)
 oval(skin,0,-.093,.101,.124,.05,.087)
 oval(skin,0,.028,.144,.045,.077,.052)
 for(let s of [-1,1]){
  oval(skin,.117*s,.042,0,.04,.079,.042)
  oval(dark,.053*s,.064,.113,.094,.068,.056)
  oval([1.7,.44,.095],.053*s,.064,.14,.037,.026,.018)
  oval(dark,.053*s,.064,.15,.009,.018,.007)
  oval(skin,.054*s,.099,.121,.11,.034,.05,0,0,s*.27)
  oval(skin,.075*s,.017,.097,.071,.055,.053)
  for(let j=0;j<4;j++)box(bone,s*(.007+.013*j),-.009,.156,.011,.017+j*.002,.011)
  for(let j=0;j<3;j++)box(bone,s*(.008+.014*j),-.071,.152,.01,.016,.012)
 }
 for(let j=0;j<10;j++)oval(j%2?blood:raw,.074+j*.003,.052-.013*j,.133-j*.005,.027,.04,.019)
 if(i%3===0){
  tube(cloth,0,.21,0,.31,.075,.23);oval(dark,0,.172,.103,.266,.026,.206)
  oval(bone,0,.215,.137,.035,.042,.014)
 }
 const head=mesh('head',root,0,.34,.021);parts.push(head)
 oval(raw,0,0,0,.16,.096,.156)
 for(let j=0;j<12;j++)oval(j===0?bone:blood,.052*Math.sin(j*3),.033,.051*Math.cos(j*3),.03,.04+j*.005,.028)
 const wound=mesh('wound',root,0,.33,.01)
 wound.setEnabled(false)
 for(let s of [-1,1]){
  oval(cloth,0,0,0,.169,.174,.185)
  for(let j=0;j<4;j++)oval(j%2?raw:blood,s*.048,-.024,.353+j*.015,.029,.064,.037)
  tube(cloth,0,0,.16,.131,.335,.155,Math.PI/2)
  tube(skin,0,0,.44,.079,.29,.127,Math.PI/2)
  tube(blood,0,0,.36,.125,.049,.123,Math.PI/2)
  oval(skin,0,0,.606,.098,.063,.14)
  for(let k=-2;k<=2;k++)oval(skin,k*.023,-.018,.696-Math.abs(k)*.012,.018,.023,.112,.38,k*.081)
  arms.push(mesh('arm',root,s*.215,.167,0))
  tube(dark,0,-.193,0,.183,.42,.129)
  oval(dark,0,-.39,0,.137,.143,.147)
  tube(cloth,0,-.576,-.087,.135,.418,.084,.43)
  oval(dark,0,-.78,-.125,.119,.115,.239)
  legs.push(mesh('leg',root,s*.098,-.341,0))
 }
 parts.push(...arms,...legs)
 root.scaling.setAll(.95+.04*(i%4))
 return {root,body,head,wound,arms,legs,parts}
}
export function rifle(scene,mat,cam){
 const [oval,box,tube,mesh]=kit(scene,mat)
 const steel=[.22,.28,.31],black=[.052,.077,.094],cyan=[.09,1.35,1.6],brass=[.69,.33,.08]
 box(black,0,0,0,.126,.127,.44)
 box(steel,0,.058,0,.098,.029,.39)
 for(let s of [-1,1]){
  box(steel,s*.061,0,-.012,.019,.088,.34)
  box(brass,s*.071,.018,.073,.006,.027,.14)
  for(let j=0;j<9;j++)box(black,s*.073,0,-.166+j*.017,.008,.079,.009,-.21)
  box(black,s*.029,.096,.066,.009,.064,.049)
  box(cyan,s*.029,.119,.04,.006,.01,.006)
 }
 tube(black,0,0,.292,.091,.21,.116,Math.PI/2)
 for(let j=0;j<7;j++){
  const w=j===6?.115:.101
  tube(j===5?cyan:steel,0,0,.221+j*.029,w,.015,w,Math.PI/2)
 }
 box(black,0,0,-.23,.114,.123,.034)
 for(let j=0;j<5;j++)box(cyan,.014*j-.028,.019,-.249,.01,.021,.005)
 oval(black,-.064,-.065,.139,.114,.122,.198)
 for(let j=0;j<4;j++)oval(steel,-.078,-.031,.074+j*.038,.06,.077,.034)
 tube(black,-.17,-.149,.023,.113,.35,.16,.94,0,-.81)
 const gun=mesh('pulse rifle',cam)
 gun.renderingGroupId=2
 return gun
}
