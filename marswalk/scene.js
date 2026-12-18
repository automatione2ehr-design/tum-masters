'use strict';
const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl2',{antialias:true,alpha:false,preserveDrawingBuffer:false});
if(!gl)throw Error('WebGL 2 is required. Enable hardware acceleration on your PC.');
const vertex=`#version 300 es
layout(location=0)in vec3 pos;layout(location=1)in vec3 normal;layout(location=2)in vec3 pigment;
uniform mat3 view;uniform vec3 eye;uniform vec2 lens;uniform bool depthOnly;
uniform bool moving;uniform mat4 model;uniform vec3 center;out vec3 P,N,C,L,D;
void main(){
 P=moving?(model*vec4(pos,1.)).xyz:pos;N=moving?mat3(model)*normal:normal;C=pigment;
 vec3 S=normalize(vec3(-.82,.5,.42));
 vec3 R=normalize(cross(S,vec3(0,1,0)));
 L=vec3(dot(P,R),dot(P,cross(R,S)),-dot(P,S))/vec3(158.,158.,450.);
 vec3 m=P-center;D=vec3(dot(m,R),dot(m,cross(R,S)),-dot(m,S))/vec3(11.,11.,24.);
 vec3 q=view*(P-eye);
 gl_Position=depthOnly?vec4(moving?D:L,1.):vec4(q.xy*lens,1.000068*q.z-.085,q.z);
}`;
const fragment=`#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 P,N,C,L,D;uniform sampler2DShadow mobile;
uniform sampler2D detail;uniform sampler2DShadow shadows;
uniform vec3 eye; uniform float time;
out vec4 color;
const vec3 sun=vec3(-.78,.477,.4);
vec3 tone(vec3 c){return pow(clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.),vec3(.47));}
void main(){
 vec3 d=P-eye;float dist=length(d);d/=dist;
 float facing=max(0.,dot(d,sun));
 vec3 n=normalize(N);
 vec2 p=P.xz+.39*P.y*vec2(.84,1.);
 bool stone=C.b<0.;vec3 albedo=abs(C);
 if(stone){
  vec4 grains=texture(detail,p*.196);
  vec4 fine=texture(detail,p*1.73);
  float waves=sin(P.y*7.8+grains.a*2.1+.12*P.x+.15*P.z);
  float grit=.6*grains.b+.4*fine.b;
  float line=pow(max(0.,waves),6.);
  float grit2=texture(detail,p*.033).a;
  float brightness=.51+.74*grit+.35*(grit2-.35)+.1*line;
  vec2 tilt=(grains.rg-.5)*.89+(fine.rg-.5)*.52;
  float ripple=sin(P.x*23.+P.z*8.+grit2*25.+grains.a*1.3)*.042;
  tilt+=vec2(ripple,.34*ripple)*smoothstep(.55,.9,n.y)*smoothstep(.24,.78,grit2);
  n=normalize(n+vec3(tilt.x,0,tilt.y));
  albedo*=brightness*brightness;
 }
 vec3 uv=L*.5+.5;float shadow=1.;
 if(max(abs(L.x),abs(L.y))<.998){
  float bias=.00002+.000099*(1.-max(0.,dot(n,sun)));
  shadow=texture(shadows,vec3(uv.xy,uv.z-bias));
 }
 if(max(abs(D.x),abs(D.y))<.998&&abs(D.z)<.98){
  shadow*=texture(mobile,D*.5+.5-vec3(0.,0.,.00067));
 }
 float direct=max(dot(n,sun),0.)*shadow;
 vec3 bounce=mix(vec3(.26,.113,.069),vec3(.145,.158,.225),n.y*.5+.5);
 vec3 illumination=bounce+vec3(1.88,1.39,1.07)*direct;
 vec3 rgb=albedo*illumination;
 if(!stone)rgb+=.37*shadow*pow(max(0.,dot(n,normalize(sun-d))),46.);
 if(C.r>2.)rgb=albedo;
 float fog=1.-exp(-dist*(.00125+facing*facing*.00051));
 vec3 haze=mix(vec3(.89,.356,.15),vec3(1.65,1.04,.68),pow(facing,5.));
 float groundDust=texture(detail,P.xz*.008+vec2(.006*time,0)).a;
 fog+=.038*groundDust*smoothstep(15.,95.,dist)*(1.-fog);
 rgb=mix(rgb,haze,fog);
 rgb+=vec3(.045,.028,.018)*pow(facing,18.);
 color=vec4(tone(rgb),1.);
}`;
const skyV=`#version 300 es
out vec2 xy;
void main(){xy=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;gl_Position=vec4(xy,1.,1.);}`;
const skyF=`#version 300 es
precision highp float;in vec2 xy;out vec4 color;
uniform mat3 view;uniform vec2 lens;uniform sampler2D detail;
void main(){
 vec3 d=normalize(transpose(view)*vec3(xy/lens,1.));
 vec3 s=normalize(vec3(-.82,.5,.42));float a=distance(d,s);
 float f=max(dot(d,s),0.);
 vec3 horizon=mix(vec3(.947,.766,.592),vec3(.996,.88,.794),pow(f,6.));
 vec3 c=mix(horizon,vec3(.319,.217,.197),1.-exp(-max(d.y,0.)*2.55));
 c=mix(c,vec3(.646,.773,.906),exp(-a*a*10.)*.88);
 c+=vec3(.285,.29,.275)*exp(-a*6.8)+vec3(.035,.029,.019)/(.03+a*4.);
 c+=.029*(texture(detail,d.xy*vec2(1.2,5.)).a-.48);
 c=mix(c,vec3(1.,1.,.99),1.-smoothstep(.016,.018,a));
 color=vec4(c,1.);
}`;
function program(v,f){
 let p=gl.createProgram();for(let [type,code] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
 let sh=gl.createShader(type);gl.shaderSource(sh,code);gl.compileShader(sh);
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));gl.attachShader(p,sh)}
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p
}
const mainProgram=program(vertex,fragment),skyProgram=program(skyV,skyF),depthProgram=program(vertex,'#version 300 es\n precision highp float;void main(){}');
const loc=(p,n)=>gl.getUniformLocation(p,n);
function texture(){
 let n=1024,data=new Uint8Array(n*n*4),t=new Float32Array(n*n);
 function seamless(i,j,f){
  let x=i*f/n,z=j*f/n,a=floor(x),b=floor(z),u=sm(x-a),v=sm(z-b);
  return lerp(lerp(hash(a,b),hash((a+1)%f,b),u),lerp(hash(a,(b+1)%f),hash((a+1)%f,(b+1)%f),u),v)
 }
 for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++,k++){
  let h=.39*seamless(i,j,43)+.28*seamless(i,j,92)+.23*seamless(i,j,213)+.17*seamless(i,j,435)+.24*rnd();
  t[k]=h;data[k*4+3]=255*sat(.5+.46*seamless(i,j,9)+.22*seamless(i,j,21))
 }
 for(let k=0;k<29000;k++){
  let a=floor(n*rnd()),b=floor(n*rnd()),r=1+8*rnd()**6;
  for(let j=-floor(r);j<=r;j++)for(let i=-floor(r);i<=r;i++)
   t[((b+j+n)%n)*n+(a+i+n)%n]+=.72*sqrt(max(0,1-(i*i+j*j)/(r*r)))
 }
 for(let i=0;i<t.length;i++){
  data[i*4]=255*sat(.5+1.32*(t[i]-t[(i+1)%t.length]));
  data[i*4+1]=255*sat(.5+1.32*(t[i]-t[(i+n)%t.length]));
  data[i*4+2]=255*sat(.426+t[i]*.49)
 }
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,n,n,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
 gl.generateMipmap(gl.TEXTURE_2D);let ext=gl.getExtension('EXT_texture_filter_anisotropic');if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,4)
}
texture();
const groups=[];
function upload(data,idx,cx,cz,r,limit=1e4){
 let vao=gl.createVertexArray();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
 for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12)}
 if(idx){gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW)}
 groups.push({vao,count:idx?idx.length:data.length/9,idx:!!idx,cx,cz,r,limit})
}
function land(){
 for(let iz=0;iz<side-1;iz+=64)for(let ix=0;ix<side-1;ix+=64){
 let w=min(65,side-ix),h=min(65,side-iz),arr=new Float32Array(w*h*9),inds=new Uint32Array((w-1)*(h-1)*6),v=0,l=0;
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  let a=i+ix,b=j+iz,k=b*side+a,x=axis[a],z=axis[b],y=elev[k];
  let u=a&&a<side-1?(elev[k-1]-elev[k+1])/(axis[a+1]-axis[a-1]):0;
  let q=b&&b<side-1?(elev[k-side]-elev[k+side])/(axis[b+1]-axis[b-1]):0;
  let light=.97+.24*noise(x+14,z-4,4)+.15*noise(x,z,1.23)+.17*noise(x,z,20);
  let basalt=sm((abs(u)+abs(q)-.28)*1.55+.42*noise(x,z,10));
  arr[v++]=x;arr[v++]=y;arr[v++]=z;arr[v++]=u;arr[v++]=1;arr[v++]=q;
  arr[v++]=light*lerp(.385,.111,basalt);arr[v++]=light*lerp(.12,.048,basalt);arr[v++]=-light*lerp(.052,.031,basalt);
  if(i<w-1&&j<h-1){let o=j*w+i;inds.set([o,o+w,o+1,o+w,o+w+1,o+1],l);l+=6}
 }
 const ax=axis[ix+w-1]-axis[ix],az=axis[iz+h-1]-axis[iz];
 upload(arr,inds,axis[ix]+ax*.5,axis[iz]+az*.5,hypot(ax,az)*.5)
 }}
land();
let tris=[];
function face(a,b,c,col){
 let u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2],s=c[0]-a[0],t=c[1]-a[1],r=c[2]-a[2];
 let nx=v*r-w*t,ny=w*s-u*r,nz=u*t-v*s,len=hypot(nx,ny,nz)||1;
 for(let p of [a,b,c])tris.push(...p,nx/len,ny/len,nz/len,...col)
}
function quad(a,b,c,d,m){face(a,b,c,m);face(c,d,a,m)}
function flush(x,z,r,limit){if(tris.length)upload(new Float32Array(tris),null,x,z,r,limit);tris=[]}
function boulder(x,z,r,tall,detail){
 let y=height(x,z)-.23*tall,sides=detail?8:5,bands=detail?4:2,off=rnd()*6.28,tilt=(rnd()-.5)*.45;
 let prev=[],tone=.055+.175*rnd(),col=[tone,tone*.455,-tone*.28];
 for(let k=0;k<=bands;k++){
  let layer=[],a=k/bands,shape=k===bands?.36:k===0?.77:1;
  for(let i=0;i<sides;i++){
   let angle=off+i*2*PI/sides+.21*rnd(),s=r*shape*(.78+.35*rnd());
   layer.push([x+s*cos(angle),y+tall*(a*1.34-.3+.13*rnd()+tilt*sin(angle)),z+s*sin(angle)*.81])
  }
  if(k)for(let i=0;i<sides;i++){let j=(i+1)%sides;quad(prev[i],layer[i],layer[j],prev[j],col)}
  prev=layer
 }
 for(let i=1;i<sides-1;i++)face(prev[0],prev[i+1],prev[i],col)
}
for(let i=-8;i<8;i++)for(let j=-8;j<8;j++){
 for(let level=0;level<2;level++){
 for(let k=0;k<(level?135:23);k++){
 let a=16*(i+rnd()),b=16*(j+rnd()),r=level?.026+.125*rnd()**3:.13+1.29*rnd()**6;
 if(!level&&abs(a)<3.8&&b>-3&&b<44)r*=.18;
 if(r>.32&&sites.some(([u,v])=>hypot(a-u,b-v)<5.8))continue;
 let tall=r*(.48+.65*rnd());boulder(a,b,r,tall,!level);
 if(tall>.49)obstacle(a,b,.86*r,tall*.8)
 }
 flush(i*16+8,j*16+8,14,level?36:130)
 }}
const white=[.84,.785,.64],dark=[.03,.034,.045],metal=[.29,.31,.33],foil=[.74,.325,.048],orange=[.98,.11,.006],blue=[.034,.09,.16],glow=[3.4,1.3,.2];
function box(x,y,z,w,h,d,m){
 let p=[];for(let i=0;i<8;i++)p.push([x+w*((i&1)-.5),y+h*(((i>>1)&1)-.5),z+d*((i>>2)-.5)]);
 for(let [a,b,c,e] of [[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3]])quad(p[a],p[b],p[c],p[e],m)
}
function drum(x,y,z,r,s,h,m,n=24){
 let p=[],q=[];for(let i=0;i<=n;i++){
  let u=cos(i*2*PI/n),v=sin(i*2*PI/n);p.push([x+u*r,y,z+v*r]);q.push([x+s*u,y+h,z+s*v]);
  if(i){quad(p[i-1],q[i-1],q[i],p[i],m);face([x,y+h,z],q[i],q[i-1],m);face([x,y,z],p[i-1],p[i],m)}
 }
}
function station(x,z,id){
 let y=height(x,z);obstacle(x,z,.39,4);
 drum(x,y-.33,z,.68,.38,.6,dark);drum(x,y+.25,z,.4,.35,.15,orange);
 drum(x,y+.4,z,.12,.053,3.3,metal);
 for(let s of [-1,1]){box(x+s*.575,y+.71,z,.74,.058,.97,blue);for(let k=-3;k<=3;k++)box(x+s*.57,y+.743,z+k*.129,.76,.01,.008,metal)}
 box(x,y+1.22,z,.48,.84,.38,white);box(x,y+1.26,z-.2,.38,.36,.046,dark);
 for(let i=0;i<id;i++)box(x-.14+i*.039,y+1.27,z-.226,.022,.14,.01,glow);
 for(let k=0;k<5;k++)drum(x,y+2.24+k*.18,z,.09,.09,.18,k%2?white:orange);
 box(x+.485,y+2.9,z,.94,.49,.025,orange);box(x+.23,y+2.9,z,.122,.495,.029,white);
 drum(x,y+3.7,z,.082,.082,.17,glow)
}
for(let i=1;i<8;i++)station(...sites[i].slice(0,2),i);
function lander(x,z){
 let y=height(x,z);obstacle(x,z,2.6,8);
 for(let a of [-1,1])for(let b of [-1,1]){
  let u=x+2.2*a,v=z+2.2*b;
  drum(u,height(u,v)-.4,v,.48,.41,.51,graph());
  drum(u,height(u,v),v,.14,.12,y+2-height(u,v),metal);
  box(u,y+2,v,1,.41,1,foil);drum(u,y+2.21,v,.39,.39,1.25,white);
  drum(u,y+3.46,v,.39,.21,.23,white);drum(u,y+2.66,v,.41,.41,.17,orange);
  box(x+1.1*a,y+1.94,v,2.4,.25,.37,dark);
 }
 function graph(){return dark}
 drum(x,y+.9,z,1.04,.55,.98,dark);
 for(let [base,r,s,h,m] of [[1.55,2.1,2.75,.35,metal],[1.9,2.75,2.75,.76,foil],[2.66,2.87,2.87,.16,dark],[2.82,2.32,2.32,1.86,white],[4.68,2.32,2.05,.37,orange],[5.05,2.05,1.92,.55,blue],[5.6,1.92,1.21,.72,white],[6.32,1.21,1.21,.15,metal]])drum(x,y+base,z,r,s,h,m,16);
 for(let i=0;i<16;i++){let a=i*PI/8;box(x+1.99*cos(a),y+5.31,z+1.99*sin(a),.13,.58,.125,white)}
 for(let s of [-1,1]){
 box(x+s*2.35,y+3.66,z,.4,.24,1.25,metal);
 box(x+s*4.82,y+3.68,z,4.54,.106,3.5,blue);
 for(let i=0;i<13;i++)box(x+s*(2.57+i*.373),y+3.74,z,.022,.021,3.49,metal)
 }
 box(x,y+3.72,z-2.32,1.3,1.8,.16,dark);box(x,y+3.62,z-2.41,1.02,1.49,.08,white);
 for(let i=0;i<13;i++)box(x,y+.21*i,z-2.94,.69,.048,.12,metal);
 for(let s of [-1,1])box(x+s*.35,y+1.29,z-2.94,.051,3.14,.073,metal);
 drum(x,y+6.4,z,.052,.028,2.7,metal);drum(x,y+9.1,z,.06,.06,.11,glow)
}
lander(14,13);lander(-30,76);
flush(0,0,150);
const depthMap=gl.createTexture(),size=min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE));
gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,depthMap);
gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,size,size,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
for(let [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depthMap,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
function drawGroup(g){gl.bindVertexArray(g.vao);if(g.idx)gl.drawElements(gl.TRIANGLES,g.count,gl.UNSIGNED_INT,0);else gl.drawArrays(gl.TRIANGLES,0,g.count)}
gl.enable(gl.DEPTH_TEST);gl.useProgram(depthProgram);gl.uniform1i(loc(depthProgram,'depthOnly'),1);gl.viewport(0,0,size,size);gl.clear(gl.DEPTH_BUFFER_BIT);
for(let g of groups)if(g.limit>40)drawGroup(g);
gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE0);
function render(cam,time,fov=1.16){
 vehicleShadow();let [a,b,c,h,p]=cam,u=cos(h),v=sin(h),w=sin(p),q=cos(p),ratio=canvas.width/canvas.height;
 let lens=1/Math.tan(fov/2);
 gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.DEPTH_BUFFER_BIT);
 for(let prog of [skyProgram,mainProgram]){
  gl.useProgram(prog);
  gl.uniformMatrix3fv(loc(prog,'view'),false,[u,-w*v,v*q,0,q,w,-v,-w*u,u*q]);
  gl.uniform2f(loc(prog,'lens'),lens/ratio,lens);
  if(prog===skyProgram){gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3);continue}
  gl.enable(gl.DEPTH_TEST);gl.uniform3f(loc(prog,'eye'),a,b,c);
  gl.uniform1i(loc(prog,'shadows'),1);gl.uniform1f(loc(prog,'time'),time);
  gl.uniform1i(loc(prog,'mobile'),2);roverPass(prog);
  for(let g of groups){
   let ax=g.cx-a,az=g.cz-c,f=ax*v+az*u;
   if(hypot(ax,az)>g.limit+g.r||f< -g.r-9||abs(ax*u-az*v)>max(0,f)*ratio/lens+g.r*(1+ratio/lens)+9)continue;
   drawGroup(g)
  }
 }
}
