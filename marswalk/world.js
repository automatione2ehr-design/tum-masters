'use strict';
// All geometry is in metres. The same triangles drive contact and rendering.
const {sin,cos,PI,abs,exp,sqrt,floor,min,max,hypot,atan2}=Math, sat=a=>min(1,max(0,a)),lerp=(a,b,t)=>a+(b-a)*t,sm=t=>sat(t)**2*(3-2*sat(t));
let seed=78;function rnd(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
function hash(x,z){let n=Math.imul(x,374761393)+Math.imul(z,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/2147483648-1}
function noise(x,z,s){x/=s;z/=s;let a=floor(x),b=floor(z),u=sm(x-a);return lerp(lerp(hash(a,b),hash(a+1,b),u),lerp(hash(a,b+1),hash(a+1,b+1),u),sm(z-b))}
const sites=[[0,0,'Landing zone'],[1,29,'Rim station'],[-13,59,'Dry channel'],[26,91,'Wind lab'],[87,46,'East mesa'],[47,-31,'Ice core'],[-22,-45,'Relay ridge'],[-64,16,'West array'],[0,0,'Landing zone']];
function relief(x,z){
 let r=hypot(x,z),b=sm((r-102)/132),u=noise(x+241,z-351,56),v=noise(x,z,16),q=noise(x-52,z+61,4);
 const lip=12+.3*x+1.7*sin(x*.26),valley=sm((z-lip)/16);
 let y=4.8*u+1.66*v+.32*q+.079*noise(x,z,1.33)+.027*noise(x,z,.51);
 y+=4.7*exp(-((x+33)**2+(z-30)**2)/280)+7*exp(-((x-42)**2+(z-35)**2)/335);
 y+=(-8.2*valley+1.6*sm(z/10))*sm((127-r)/50);
 let ridge=noise(x,z,90)*.49+noise(x,z,32)*.16+.47;
 let cap=sm((ridge-.51)/.185);
 let plateau=7+32*cap+19*ridge+5*v+2.2*q+1.5*noise(x,z,2.7);
 y+=b*(plateau+.57*sin(plateau*1.7)+.42*sin(plateau*.62));
 y+=sm((r-310)/370)*(52+46*noise(x,z,138)+24*noise(x,z,50)+10*v);
 return y+3.65*exp(-(x*x+z*z)/72)
}
const cells=768,half=cells/2,dx=.33;
let axis=[],elev,side;
for(let i=-half-108;i<=half+108;i++){
 let d=max(0,abs(i)-half);axis.push(Math.sign(i)*(min(abs(i),half)*dx+d*(.37+.00072*d*d)))
}
side=axis.length;elev=new Float32Array(side*side);
for(let j=0;j<side;j++)for(let i=0;i<side;i++)elev[j*side+i]=relief(axis[i],axis[j]);
function height(x,z){
 let a=x/dx+(side-1)/2,b=z/dx+(side-1)/2,i=floor(a),j=floor(b),k=j*side+i,u=a-i,v=b-j;
 if(abs(x)>126||abs(z)>126)return relief(x,z);
 return u+v<1?elev[k]*(1-u-v)+u*elev[k+1]+v*elev[k+side]:elev[k+side+1]*(u+v-1)+(1-u)*elev[k+side]+(1-v)*elev[k+1]
}
const blockers=[],bins=new Map(),bin=(x,z)=>floor(x/6)*1000+floor(z/6);
function obstacle(x,z,r,h){let rock={x,z,r,h:height(x,z)+h};blockers.push(rock);
 for(let i=floor((x-r-1.4)/6);i<=floor((x+r+1.4)/6);i++)
 for(let j=floor((z-r-1.4)/6);j<=floor((z+r+1.4)/6);j++){
 let k=i*1000+j;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(rock)}}
const keys=new Set(),key=k=>Number(keys.has(k)),clamp=(a,l,h)=>max(l,min(h,a));
const wheels=[],G=3.71,R=.48,ride=.92;
for(let s of [-1,1])for(let f of [-1,0,1])wheels.push({u:s*(f?1.21:1.32),v:f*1.55,s,f});
let x,z,y,vx,vz,vy,yaw,pitch,roll,pitchRate,rollRate,yawRate,steer,speed,drive,airtime,slope,contacts,impact,scan=0,goal=1,complete=false;
let orbit=0,tilt=0,mode=0,low=false,heading,followY,followPitch,drag=false;
function sample(w){
 const a=cos(yaw),b=sin(yaw);
 w.rx=w.u*cos(roll);w.rz=w.v*cos(pitch)+w.u*sin(roll)*sin(pitch);
 w.anchor=w.u*sin(roll)*cos(pitch)-w.v*sin(pitch);
 w.x=x+a*w.rx+b*w.rz;w.z=z+a*w.rz-b*w.rx;
 const gx=(height(w.x+.26,w.z)-height(w.x-.26,w.z))/.52,gz=(height(w.x,w.z+.26)-height(w.x,w.z-.26))/.52;
 w.forward=gx*b+gz*a;w.cross=gx*a-gz*b;
 w.surface=height(w.x,w.z)+min(.14,R*(sqrt(1+gx*gx+gz*gz)-1));
 w.travel=w.surface+ride-y-w.anchor
}
function reset(){
 let [a,b]=sites[goal-1];x=a+(goal>1?3.3:0);z=b;y=height(x,z)+ride;
 yaw=atan2(sites[goal][0]-x,sites[goal][1]-z);
 vx=vz=vy=pitch=roll=pitchRate=rollRate=yawRate=steer=speed=drive=airtime=slope=scan=impact=tilt=0;
 contacts=6;orbit=0;
 let base=0,along=0,bank=0;
 for(let w of wheels){sample(w);base+=w.surface/6;along+=w.surface*w.f/6.2;bank+=w.surface/(6*w.u);w.spin=w.angle=w.slip=0;w.load=G/6}
 y=base+ride;roll=Math.atan(bank);pitch=-Math.atan(along);
 heading=yaw;followY=y;followPitch=pitch
}
reset();
function step(dt){
 let a=sin(yaw),b=cos(yaw),side=vx*b-vz*a;
 speed=vx*a+vz*b;
 const input=(key('KeyW')||key('ArrowUp'))-(key('KeyS')||key('ArrowDown'));
 const turn=(key('KeyD')||key('ArrowRight'))-(key('KeyA')||key('ArrowLeft'));
 const brake=key('Space'),park=brake||(!input&&hypot(vx,vz)<.21);
 drive=lerp(drive,brake?0:input,1-exp(-dt*(input?5:13)));
 steer=lerp(steer,turn*.57/(1+.019*speed*speed),1-exp(-dt*(turn?5:8)));
 let F=0,T=0,lift=0,mx=0,mz=0,moment=0,grade=0;
 contacts=0;impact*=exp(-9*dt);
 for(let w of wheels){
  sample(w);grade+=w.forward/6;
  let u=speed-yawRate*w.rx,v=side+yawRate*w.rz;
  let rate=u*w.forward+v*w.cross-vy+pitchRate*w.rz-rollRate*w.rx;
  let compression=w.travel;
  let force=G/6+10.5*compression+58*max(0,compression-.19)+(rate>0?1.46:1.97)*rate;
  w.load=compression<-.235?0:clamp(force,0,9);
  w.angle=Math.atan(w.v*Math.tan(steer)/(2.7-w.u*Math.tan(steer)));
  const c=cos(w.angle),s=sin(w.angle),rolling=u*c+v*s,sliding=v*c-u*s;
  w.slip=abs(sliding);
  if(w.load>.01){
   contacts++;lift+=w.load;mx-=w.rz*w.load;mz+=w.rx*w.load;
   let cap=input<0?5:low?4.6:15;
   let prop=drive*(low?4.45:3.55)*sat(1-(rolling/cap)**2)-.16*Math.tanh(rolling*3)-.009*rolling*abs(rolling);
   if(rolling*input<-.2)prop=-Math.sign(rolling)*4.4;
   if(low&&abs(rolling)>cap)prop-=Math.sign(rolling)*min(5,(abs(rolling)-cap)*4);
   let corner=-sliding*8;
   if(park){prop=-rolling*16+(w.forward*c+w.cross*s)*G;corner=-sliding*16+(w.cross*c-w.forward*s)*G}
   let ratio=min(1/6,w.load*(low?1.26:1.04)/max(.0001,hypot(prop,corner)));
   let f=(prop*c-corner*s)*ratio,t=(prop*s+corner*c)*ratio;
   F+=f-w.load*w.forward;T+=t-w.load*w.cross;moment+=t*w.rz-f*w.rx
  }
  w.spin+=(rolling+(w.load<.05?drive*.68:0))*dt/R
 }
 slope=Math.atan(grade);
 pitchRate+=dt*((mx-.4*F)/1.9-pitchRate*(contacts?1.48:.55));
 rollRate+=dt*((mz+.4*T)/1.59-rollRate*(contacts?1.62:.48));
 pitch=clamp(pitch+pitchRate*dt,-1,1);roll=clamp(roll+rollRate*dt,-.96,.96);
 if(abs(pitch)>=1)pitchRate=0;if(abs(roll)>=.96)rollRate=0;
 vy+=(lift-G)*dt;y+=vy*dt;
 if(!contacts)airtime+=dt;else{if(airtime>.1)impact=min(1,abs(vy)*.21);airtime=0}
 let floorY=height(x,z)+.41;for(let w of wheels)floorY=max(floorY,w.surface+ride-w.anchor-.31);
 if(y<floorY){y=floorY;vy=max(0,vy)}
 yawRate=clamp(yawRate+dt*(moment/1.76-yawRate*(contacts?(turn?.58:2.14):.1)),-1.12,1.12);
 yaw+=yawRate*dt;vx+=(F*a+T*b)*dt;vz+=(F*b-T*a)*dt;
 if(contacts&&park&&hypot(vx,vz)<.105)vx=vz=yawRate=0;
 x+=vx*dt;z+=vz*dt;
 // Test both ends and the centre of the skid plate against the local rock field.
 for(let h of [-1.3,0,1.3]){
 let px=x+h*a,pz=z+h*b;
 for(let obj of bins.get(bin(px,pz))||[]){
  let dx=px-obj.x,dz=pz-obj.z,d=hypot(dx,dz)||.001,gap=obj.r+1.19-d;
  if(gap<=0||obj.h<y-.64)continue;
  dx/=d;dz/=d;let hit=min(0,vx*dx+vz*dz);
  x+=dx*gap;z+=dz*gap;vx-=1.06*hit*dx;vz-=1.06*hit*dz;
  yawRate+=clamp(-hit*h*(dx*b-dz*a)/d*.07,-.32,.32)
 }}
 let dist=hypot(x,z);if(dist>116){let out=max(0,(x*vx+z*vz)/dist);vx-=out*x/dist;vz-=out*z/dist;x*=116/dist;z*=116/dist}
 if(!complete&&hypot(x-sites[goal][0],z-sites[goal][1])<5.4&&contacts){
  scan+=dt*1.85;if(scan>=1){scan=0;if(goal===8)complete=true;else goal++}
 }else scan=0
 if(!drag&&abs(speed)>.75)orbit*=exp(-dt*2.4);
 heading+=atan2(sin(yaw-heading),cos(yaw-heading))*(1-exp(-dt*6));
 followY=lerp(followY,y,1-exp(-dt*8));followPitch=lerp(followPitch,pitch,1-exp(-dt*4))
}
function pose(dist=[8,13,0][mode],high=[2.47,5.4,0][mode],aim=.52){
 let ang=heading+orbit;
 if(mode===2)return [x+sin(yaw)*1.93,y+1.05-pitch*1.93,z+cos(yaw)*1.93,yaw+orbit,-pitch-.16+tilt*.16];
 const cx=x-sin(ang)*dist,cz=z-cos(ang)*dist;
 let cy=followY+high+tilt+clamp(followPitch*dist*.64,-1.6,2.9);
 for(let i=1;i<=18;i++){let u=i/18;cy=max(cy,y+.74+(height(lerp(x,cx,u),lerp(z,cz,u))+.69-y-.74)/u)}
 return [cx,cy,cz,ang,atan2(followY+aim-cy,dist)]
}
