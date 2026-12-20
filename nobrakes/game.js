'use strict';
const $=q=>document.querySelector(q),canvas=$('canvas'),gl=canvas.getContext('webgl2',{alpha:false,antialias:true});
function unavailable(message){
 $('h1').innerHTML='Infinite<br><em>Downhill</em>';
 $('p').textContent=message;
 $('#go').hidden=$('footer').hidden=$('#audio').hidden=true;
}
if(/Android|iPhone|iPod|Mobile/i.test(navigator.userAgent)) unavailable('Open this game on a PC with a keyboard to play.');
else if(!gl) unavailable('Enable WebGL 2 and hardware acceleration in your PC browser to play.');
else play();
function play(){
const {sin,cos,atan,abs,min,max,floor,PI}=Math,clamp=(v,a,b)=>max(a,min(b,v));
function hash(i){let n=Math.imul(i,0x45d9f3b);n=Math.imul(n^(n>>>16),0x45d9f3b);return ((n^(n>>>16))>>>0)/4294967296}
const program=gl.createProgram();
function shader(type,source){
 const s=gl.createShader(type);gl.shaderSource(s,'#version 300 es\n'+source);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
 gl.attachShader(program,s)
}
shader(gl.VERTEX_SHADER,`
layout(location=0) in vec3 p;
layout(location=1) in vec3 rgb;
uniform vec3 eye;
uniform vec4 view;
uniform vec2 lens;
out vec3 col,world;
out float depth;
void main(){
 vec3 d=p-eye;
 float z=dot(d.xz,view.xy);
 vec2 xy=vec2(dot(d.xz,view.yx*vec2(1,-1)),d.y*view.w+z*view.z);
 depth=z*view.w-d.y*view.z;
 gl_Position=vec4(xy*lens,depth*1.00005-.22,depth);
 col=rgb;world=p;
}`);
shader(gl.FRAGMENT_SHADER,`
precision highp float;
in vec3 col,world;
in float depth;
out vec4 pixel;
uniform vec3 eye;
float noise(vec2 p){
 vec3 v=fract(vec3(p.xyx)*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);
}
void main(){
 vec3 ray=normalize(world-eye);
 float sun=length(ray-normalize(vec3(-.31,.155,1)));
 vec3 haze=mix(vec3(.85,.84,.81),vec3(1,.71,.46),exp(-sun*3.));
 vec3 c=col;
 if(c.r<0.){
 c=mix(haze,vec3(.105,.39,.65),smoothstep(-.04,.58,ray.y));
 c+=vec3(1,.66,.32)*(.16/(sun+.07)+1.-smoothstep(.032,.034,sun));
 }else{
 float grit=noise(floor(world.xz*38.))-.5;
 c+=grit*.043;
 c=mix(c,haze,1.-exp(-max(depth-12.,0.)*.0026));
 c+=vec3(.28,.13,.035)*exp(-sun*6.);
 }
 pixel=vec4(c,1);
}`);
gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
const loc=n=>gl.getUniformLocation(program,n);
const eye=loc('eye'),view=loc('view'),lens=loc('lens');
let data=new Float32Array(3000000),count=0,transform=null;
function vertex(v,c){
 let [x,y,z]=v;
 if(transform)[x,y,z]=transform(x,y,z);
 data[count++]=x;data[count++]=y;data[count++]=z;
 data[count++]=(c>>16)/255;data[count++]=((c>>8)&255)/255;data[count++]=(c&255)/255;
}
function tri(a,b,c,t){vertex(a,t);vertex(b,t);vertex(c,t)}
function quad(a,b,c,d,t){tri(a,b,c,t);tri(c,d,a,t)}
function box(x,y,z,w,h,l,t,side=t,top=t){
 let a=x-w/2,b=x+w/2,d=z-l/2,e=z+l/2,f=y+h;
 quad([a,y,d],[b,y,d],[b,f,d],[a,f,d],t);
 quad([a,y,e],[b,y,e],[b,f,e],[a,f,e],t);
 for(let i of [a,b])quad([i,y,d],[i,y,e],[i,f,e],[i,f,d],side);
 quad([a,f,d],[b,f,d],[b,f,e],[a,f,e],top);
 quad([a,y,d],[b,y,d],[b,y,e],[a,y,e],side);
}
function batch(){
 const vao=gl.createVertexArray(),buf=gl.createBuffer();let size=0;
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
 for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12)}
 return {upload(){if(count>data.length)throw Error('Geometry overflow');gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data.subarray(0,count),gl.DYNAMIC_DRAW);size=count/6;count=0},
 draw(){gl.bindVertexArray(vao);gl.drawArrays(gl.TRIANGLES,0,size)}}
}
const terrain=batch(),moving=batch(),sky=batch();
quad([-5000,-3500,1100],[5000,-3500,1100],[5000,3500,1100],[-5000,3500,1100],-1);
for(let j=0;j<3;j++){
 let z=490-j*150;
 function peak(i){let x=i*9;return [x,z*(.12+.075*sin(i*.19+j*3)+.047*cos(i*.44)+.046*hash(i+j*341)-j*.096),z]}
 for(let i=-220;i<220;i++){
 let a=peak(i),b=peak(i+1),c=[a[0]-18,-310,z-25],d=[b[0]-18,-310,z-25],lit=a[1]>b[1];
 let shade=[[0x546380,0xa08375],[0x344864,0x746873],[0x19354a,0x395564]][j][+lit];
 quad(a,b,d,c,shade);
 if(j===0){
 let snow=(p,k)=>[p[0]-k*.06,p[1]-k,z-k*.08-2];
 quad(a,b,snow(b,10+hash(i+1)*37),snow(a,10+hash(i)*37),lit?0xffebcf:0xb7c9dc);
 }
 }
}
sky.upload();
const center=s=>17*sin(s*.027)+9*sin(s*.041)-.7*sin(s*.103);
const slope=s=>(center(s+.1)-center(s-.1))*5;
const height=s=>-.112*s+1.9*sin(s*.044)+.28*sin(s*.14);
const grade=s=>(height(s+.1)-height(s-.1))*5;
const width=s=>5.55-.85*min(1,s/1300)+.35*cos(s*.052);
const bridge=s=>s%420>=260&&s%420<320;
const side=i=>hash(i*37)>.5?1:-1;
function obstacle(i){
 let z=floor(i/3)*420+[140,212,370][i%3];
 return {z,x:center(z)+side(i+2)*2.25}
}
function rock(x,y,z,r,seed){
 let a=[],b=[];
 for(let i=0;i<7;i++){
 let u=i*PI*2/7,rad=r*(.81+.24*hash(seed+i));
 a.push([x+cos(u)*rad,y-.18*r,z+sin(u)*rad]);
 b.push([x+cos(u+.3)*rad*.74,y+r*(.62+.55*hash(i+seed+99)),z+sin(u+.3)*rad*.74]);
 }
 for(let i=0;i<7;i++){
 let k=(i+1)%7;
 quad(a[i],a[k],b[k],b[i],[0x66534a,0x443f43,0x786058,0x967463,0x695651,0x504747,0x433e42][i]);
 tri(b[i],b[k],[x,y+1.32*r,z],i<4?0xb49277:0x8b7466);
 tri(a[i],a[k],[x,y-r*.52,z],0x423941);
 }
}
function pine(x,y,z,h){
 box(x,y,z,.22,h*.6,.22,0x46332e);
 for(let k=0;k<3;k++)for(let i=0;i<6;i++){
 let p=a=>[x+cos(a)*h*(.24-k*.045),y+h*(.14+k*.22),z+sin(a)*h*(.24-k*.045)];
 tri(p(i*PI/3),p((i+1)*PI/3),[x,y+h*(.64+k*.21),z],i===2||i===3?0x487066:i===4?0x26463d:0x162f32)
 }
}
let built=-100;
function build(s){
 built=floor(s/20)*20;
 for(let z=built-40;z<built+360;z+=2){
 let x=center(z),y=height(z),w=width(z),span=bridge(z),i=floor(z/420),broken=z%420>=286&&z%420<296;
 function p(d,h=0,t=0){return [center(z+t)+d,height(z+t)+h,z+t]}
 function strip(a,b,t,h=0,l=2){quad(p(a,h),p(b,h),p(b,h,l),p(a,h,l),t)}
 let W=width(z+2);
 if(!span){
 quad(p(-w),p(w),p(W,0,2),p(-W,0,2),z%4?0x49494d:0x4b4b4e);
 if(z%8===0)strip(-.075,.075,0xf5c563,.019,2);
 for(let d of [-1,1]){
 strip(d*(w-.42),d*(w-.28),0xe8ddd0,.023);
 quad(p(w*d),p((w+1.1)*d,-.1),p((W+1.1)*d,-.1,2),p(W*d,0,2),0x99806b);
 quad(p((w+1.1)*d,-.1),p((w+2)*d,-16),p((W+2)*d,-16,2),p((W+1.1)*d,-.1,2),0x584e48);
 if(z%10===0){
 box(x+w*d,y-.06,z,.22,1.1,.23,0xece6cc,0x958886);
 box(x+w*d,y+.58,z,.24,.28,.25,0xe94b1d);
 }
 }
 let a=p(w+.8,-.12),b=p(W+.8,-.12,2);
 function cliff(u){return [center(u)+9+hash(u)*3,height(u)+6+hash(u+3)*7+4*cos(u*.056),u]}
 tri(a,b,cliff(z),z%4?0x655555:0x726158);tri(cliff(z),b,cliff(z+2),z%6?0x957866:0xb18d72);
 if(z%4===0)rock(x+w+3,y+.6,z,2+hash(z)*1.6,z);
 if(z%8===0)pine(x+w+4,y+5,z,5+hash(z)*8);
 if(z%12===0)pine(x-w-1.2,y-5,z,5+hash(z+5)*6);
 }else{
 for(let d of [-1,1]){
 if(!(broken&&d===side(i+12))){
 for(let k=0;k<4;k++)strip(0,4.65*d,k%2?0x986647:0xb5835c,.01+k*.001,2-k*.5);
 strip(d*3.9,d*4.05,0xffcc53,.035);
 }
 if(!broken){
 box(x+d*4.6,y-.5,z,.22,1.65,.22,0x3f3737);
 quad(p(d*4.6,.77),p(d*4.6,.98),p(d*4.6,.98,2),p(d*4.6,.77,2),0x543b36);
 }
 }
 }
 if(z%60===0){
 for(let d of [-1,1])box(x+d*(w+.3),y,z,.1,5.8,.1,0x5a4235);
 for(let k=0;k<22;k++){
 let flag=u=>p((u/22-.5)*(w*2+.6),5.8-1.25*sin(u*PI/22));
 let a=flag(k),b=flag(k+1);
 tri(a,b,[(a[0]+b[0])/2,a[1]-.64,z+.22],[0xd84229,0xf7ca36,0xfaf4cc,0x087b83,0x175297][k%5]);
 }
 }
 }
 terrain.upload()
}
let s=0,x=0,y=0,v=0,vy=0,yaw=0,roll=0,pitch=0,time=0,crashTime=0,reason='',mode='ready',best=0;
try{best=Number(localStorage.downhillBest)||0}catch{}
$('#best').textContent=best+' m';
let model=0;
function garage(){
 let names=['Rally','Glacier GT','Summit RS'];
 $('#garage').textContent=names[model]+(best>=300?'   ⇄   Switch car':'   •   Next car at 300 m')+(best>=300&&best<1000?'   /   Unlock RS at 1 km':'');
 $('#garage').disabled=best<300;
}
$('#garage').onclick=()=>{model=(model+1)%(best>=1000?3:2);garage()};
garage();
const keys=new Set();
let audio,gain,motor,wind,muted=false;
function sound(){
 if(!window.AudioContext)return;
 if(audio){audio.resume();return}
 audio=new AudioContext();gain=audio.createGain();gain.gain.value=muted?0:.12;gain.connect(audio.destination);
 motor=audio.createOscillator();motor.type='triangle';motor.connect(gain);motor.start();
 let buffer=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate),a=buffer.getChannelData(0);
 for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
 let src=audio.createBufferSource();src.buffer=buffer;src.loop=true;wind=audio.createBiquadFilter();wind.type='lowpass';src.connect(wind).connect(gain);src.start()
}
$('#audio').onclick=e=>{muted=!muted;e.target.textContent=muted?'Sound off':'Sound on';e.target.blur();if(audio)gain.gain.value=muted?0:.12};
function start(){
 if(mode!=='pause'){
 s=x=y=vy=roll=time=crashTime=0;v=13;yaw=atan(slope(0));pitch=grade(0);built=-100;
 }
 mode='run';$('main').hidden=true;$('aside').hidden=false;$('#hint').textContent='A / D   Steer    ·    P   Pause    ·    R   Restart';sound()
}
function menu(paused){
 mode=paused?'pause':'end';garage();$('#garage').hidden=paused;keys.clear();$('main').hidden=false;$('aside').hidden=true;
 if(audio)audio.suspend();
 $('#tag').textContent=paused?'Descent paused':reason;
 $('h1').innerHTML=paused?'Hold<br><em>tight</em>':floor(s)+' m<br><em>downhill</em>';
 $('p').textContent=paused?'Press P to resume your run.':'Top speed '+Math.round(v*3.6)+' km/h  ·  Best '+best+' m';
 $('#go').textContent=paused?'Resume  ▶':'Try again  ↻';$('#hint').textContent=paused?'P to resume':'Enter to retry'
}
$('#go').onclick=start;
onkeydown=e=>{
 if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.target.matches('button,a')&&e.code==='Enter')return;
 keys.add(e.code);
 if(e.code==='KeyR'||(e.code==='Enter'&&mode!=='run'&&mode!=='crash')){if(e.code==='KeyR')mode='ready';start()}
 if(['Escape','KeyP'].includes(e.code)){if(mode==='run')menu(true);else if(mode==='pause')start()}
};
onkeyup=e=>keys.delete(e.code);
onblur=()=>{keys.clear();if(mode==='run')menu(true)};
function crash(why){
 mode='crash';reason=why;crashTime=0;
 best=max(best,floor(s));$('#best').textContent=best+' m';
 try{localStorage.downhillBest=best}catch{}
}
function step(dt){
 if(mode==='crash'){
 crashTime+=dt;roll+=dt*3.7;yaw+=dt*1.9;y+=dt*(2-10*crashTime);if(crashTime>1.38)menu(false);return
 }
 if(mode!=='run')return;
 time+=dt;
 let turn=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
 v+=dt*(1.15-grade(s)*3.5)*(1-v/49);
 let target=atan(slope(s+3));
 // Gentle road alignment releases as speed builds. Steering still controls lateral position.
 yaw+=dt*((target-yaw)*3.3+turn*[1.32,1.46,1.55][model]);
 roll+=dt*(-turn*.095-roll)*7;
 s+=v*cos(yaw)*dt;x+=v*sin(yaw)*dt;
 let ground=height(s);
 vy+=dt*((ground-y)*155-19*(vy-grade(s)*v*cos(yaw)));
 y+=vy*dt;pitch+=dt*(grade(s)*cos(yaw)-pitch)*10;
 let offset=x-center(s),u=s%420,d=side(floor(s/420)+12);
 if(abs(offset)>(bridge(s)?4.65:width(s)+.38)-.78)return crash(offset>0?'Into the cliff':'Over the edge');
 if(u>284&&u<297&&offset*d>-.77)return crash('Bridge collapse');
 let warning=u>216&&u<284?'BRIDGE OUT   •   KEEP '+(d>0?'LEFT':'RIGHT'):'';
 for(let i=max(0,floor(s/420)*3-1);i<=floor(s/420)*3+3;i++){
 let o=obstacle(i),gap=o.z-s;
 if(abs(gap)<2.75&&abs(x-o.x)<2.27)return crash('Rockfall');
 if(!warning&&gap>0&&gap<max(48,v*2.25))warning='ROCKFALL   •   KEEP '+(o.x>center(o.z)?'LEFT':'RIGHT');
 }
 if($('#alert').textContent!==warning)$('#alert').textContent=warning;
}
function car(){
 const [red,light,dark]=[[0xe43619,0xff6030,0xa21c10],[0x159aca,0x7cddff,0x175886],[0xf4af21,0xffdc56,0x994413]][model],black=0x15171e;
 const C=cos(yaw),S=sin(yaw);
 if(mode!=='crash'){
 let shadow=(a,c)=>[x+C*a+S*c,height(s+C*c-S*a)+.038,s+C*c-S*a];
 for(let k=-2;k<2;k++)quad(shadow(-1,k),shadow(1,k),shadow(1,k+1),shadow(-1,k+1),0x27262c);
 }
 transform=(a,b,c)=>{
 if(model===1)b*=.84;if(model===2){a*=1.07;b*=.91}let h=b-.7,A=a*cos(roll)-h*sin(roll),B=a*sin(roll)+h*cos(roll)+.7;
 return [x+C*A+S*c,y+B+c*pitch-A*S*grade(s),s+C*c-S*A]
 };
 for(let d of [-1,1])for(let f of [-1,1]){
 let wheel=(a,t,r)=>[a*d,.42+cos(t)*r,1.39*f+sin(t)*r];
 for(let i=0;i<16;i++){
 let a=i*PI/8,b=a+PI/8;
 quad(wheel(.73,a,.42),wheel(1.09,a,.42),wheel(1.09,b,.42),wheel(.73,b,.42),i%2?0x202027:0x14151a);
 tri(wheel(1.09,a,.42),wheel(1.09,b,.42),wheel(1.09,0,0),black);
 tri(wheel(1.1,a,.27),wheel(1.1,b,.27),wheel(1.1,0,0),i%2?0xe8b353:0x624c32);
 }
 }
 box(0,.33,0,1.9,.43,4.24,black);
 box(0,.59,0,2.03,.5,4.18,red,dark,light);
 box(0,1.07,-.2,1.87,.09,3.5,light);
 for(let d of [-1,1]){
 box(.96*d,.84,0,.25,.21,3.68,red,red,light);
 box(.97*d,.41,0,.17,.19,1.97,black);
 box(1.09*d,1.15,.5,.26,.15,.24,red,dark,light);
 quad([.96*d,1.12,-1.54],[.79*d,1.72,-.98],[.79*d,1.72,.53],[.96*d,1.12,1.31],0x172938);
 box(.72*d,1.13,-1.83,.085,.34,.19,black);
 box(.68*d,.79,-2.108,.54,.2,.042,black);
 for(let j=0;j<3;j++)box(d*(.5+j*.16),.84,-2.14,.115,.108,.04,0xff4529,red,0xff9984);
 box(.69*d,.34,-2.16,.25,.13,.21,0x737783);
 box(.69*d,.36,-2.27,.18,.084,.02,black);
 box(.88*d,.18,-1.84,.34,.33,.046,0x982010)
 }
 quad([-.96,1.12,-1.55],[.96,1.12,-1.55],[.79,1.72,-.98],[-.79,1.72,-.98],0x23364b);
 for(let j=0;j<5;j++)box(0,1.22+j*.092,-1.48+j*.087,1.59,.016,.018,0x101a29);
 quad([-.79,1.72,.53],[.79,1.72,.53],[.96,1.12,1.31],[-.96,1.12,1.31],0x2d485c);
 box(0,1.69,-.23,1.66,.093,1.64,red,red,light);
 box(0,1.77,-.15,.66,.105,.5,black,red,light);
 if(model!==1)box(0,1.43,-1.9,model===2?2.4:2.16,.08,.32,black,black,0x33343a);
 box(0,.73,-2.116,.52,.21,.04,0xffd778);
 box(0,.51,-2.14,2.08,.09,.12,red);
 transform=null
}
let last=performance.now(),acc=0;
function frame(now){
 acc+=min(.1,(now-last)/1000);last=now;
 while(acc>=1/120){step(1/120);acc-=1/120}
 let w=floor(innerWidth*min(devicePixelRatio,1.5)),h=floor(innerHeight*min(devicePixelRatio,1.5));
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}
 if(s-built>=20)build(s);
 let intro=mode==='ready',theta=intro?.23:atan(slope(s+3))*.86+yaw*.14;
 let dist=intro?6.4:7.2+crashTime*2,down=intro?.155:.27,f=intro?2.15:1.98-v*.006;
 if(intro){yaw=atan(slope(0));pitch=grade(0)*cos(yaw)}
 let cx=x-dist*sin(theta)-(intro?3.5:0),cy=height(s)+(intro?2.52:3.55),cz=s-dist*cos(theta);
 gl.clearColor(.5,.7,.85,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 if(!intro)cx=clamp(cx,center(cz)-5.1,center(cz)+5.1);
 gl.uniform4f(view,sin(theta),cos(theta),sin(down),cos(down));gl.uniform2f(lens,f*h/w,f);
 gl.uniform3f(eye,0,0,0);sky.draw();gl.clear(gl.DEPTH_BUFFER_BIT);
 gl.uniform3f(eye,cx,cy,cz);terrain.draw();
 for(let i=max(0,floor(s/420)*3-1);i<=floor(s/420)*3+3;i++){
 let o=obstacle(i),gap=o.z-s;
 rock(o.x,height(o.z)+.5+max(0,gap-24)**2*.013,o.z,1.47,i*8)
 }
 // Boards give way on the indicated side as the car approaches.
 let base=floor(s/420)*420+286;
 if(base-s<185&&base-s>-8){
 let d=side(floor(s/420)+12);
 for(let j=0;j<20;j++){
 let z=base+j*.5,t=max(0,(s-base+32-j*.42)/max(1,v));
 transform=(a,b,c)=>[center(z+c)+d*a*cos(t),height(z+c)+b-13*t*t-a*sin(t),z+c];
 box(2.32,-.16,.25,4.64,.16,.48,0x442f25,0x674534,j%2?0xa87651:0x956343);
 }
 transform=null;
 }
 car();moving.upload();moving.draw();
 $('#meters').textContent=floor(s);$('#speed').textContent=Math.round(v*3.6);
 if(audio){motor.frequency.value=mode==='crash'?37:45+v*1.9;wind.frequency.value=mode==='crash'?5500:240+v*24}
 requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
}
