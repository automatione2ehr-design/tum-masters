'use strict';
let active=false,begun=false,soundOn=true,ac,bus,beat=0,next=0,last=0,acc=0,clock=0,messageTime=0,won=false,showHud=true;
const hud=document.querySelector('main'),intro='Drive to seven orange flags and return to base. Slow down within 5 m to log each station. Use low range for steep climbs and descents.';
const tires=[1,4,2,5,0,3].map(i=>{
 const el=document.createElement('span');$('axles').append(el);return [el,wheels[i]]
});
let motor,thrust;
function engineSound(){
 if(!ac||!soundOn)return;
 if(!motor){
  motor=ac.createOscillator();motor.type='triangle';thrust=ac.createGain();
  thrust.gain.value=0;motor.connect(thrust);thrust.connect(bus);motor.start()
 }
 motor.frequency.setTargetAtTime(61+abs(speed)*11+abs(drive)*40,ac.currentTime,.085);
 thrust.gain.setTargetAtTime(.013+.055*abs(drive)+.006*abs(speed),ac.currentTime,.09)
}
function note(f,t,d,volume,attack){
 const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=f;o.connect(g);g.connect(bus);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(volume,t+attack);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.start(t);o.stop(t+d+.03)
}
function stepAudio(e){
 if(!ac||!soundOn)return;
 let t=ac.currentTime;note(58+e.hard*18,t,.22,.18+e.hard*.21,.007);
 let b=ac.createBuffer(1,10000,ac.sampleRate),data=b.getChannelData(0);
 for(let i=0;i<data.length;i++)data[i]=(Math.random()-.5)*exp(-i/2350);
 let src=ac.createBufferSource(),filter=ac.createBiquadFilter();filter.frequency.value=850+e.hard*1160;src.buffer=b;
 src.connect(filter);filter.connect(bus);src.start(t)
}
function playAudio(){
 if(!soundOn||!active||!window.AudioContext)return;
 if(ac){ac.resume();return}
 ac=new AudioContext();bus=ac.createGain();bus.gain.value=.32;bus.connect(ac.destination);
 let delay=ac.createDelay(2),fb=ac.createGain();delay.delayTime.value=.72;fb.gain.value=.24;bus.connect(delay);delay.connect(fb);fb.connect(delay);fb.connect(ac.destination);
 setInterval(()=>{
  if(!active||!soundOn)return;
  next=max(next,ac.currentTime);
  while(next<ac.currentTime+.3){
   let chord=[[38,45,52,61,64],[34,41,50,57,60],[36,43,52,59,62],[31,38,50,57,58]][floor(beat/8)%4];
   if(!(beat%8))chord.forEach((k,i)=>note(440*2**((k-69)/12),next+i*.13,10,.1,1.4));
   if(beat%3===0||beat%8===5)note(880*2**((chord[2+floor(Math.random()*3)]-69)/12),next,4.7,.057,.16);
   next+=.87;beat++
  }
 },110)
}
function mute(){soundOn=!soundOn;$('sound').textContent=soundOn?'♫ ON':'♫ OFF';if(soundOn)playAudio();else ac?.suspend()}
function resize(){
 let scale=min(devicePixelRatio,3840/innerWidth,2160/innerHeight);
 canvas.width=Math.round(innerWidth*scale);canvas.height=Math.round(innerHeight*scale)
}
function begin(){
 active=begun=true;last=performance.now();$('shade').hidden=true;hud.hidden=!showHud;
 try{canvas.requestPointerLock?.()?.catch(()=>{})}catch{}
 playAudio()
}
function pause(){
 active=false;keys.clear();drag=false;document.exitPointerLock?.();ac?.suspend();hud.hidden=true;
 $('description').textContent=complete?'All seven stations recorded. The rover is back at base. Continue exploring or start another survey.':intro;
 $('eyebrow').textContent=complete?'SURVEY COMPLETE':'SURVEY PAUSED';
 $('start').textContent=complete?'EXPLORE':'RESUME';$('again').hidden=false;$('shade').hidden=false
}
function updateHUD(){
 const [a,b,name]=sites[goal],d=hypot(a-x,b-z),dir=atan2(a-x,b-z)-((mode===2?yaw:heading)+orbit),theta=atan2(sin(dir),cos(dir));
 $('task').textContent=complete?'SURVEY COMPLETE':goal===8?'RETURN TO BASE':'STATION 0'+goal+' / 07';
 $('dest').textContent=complete?'Free exploration':name;
 $('motion').textContent=Math.round(hypot(vx,vz)*3.6)+' KM/H  ·  '+(!contacts?'AIR':key('Space')?'BRAKE':speed<-.1?'REV':low?'LOW':'DRIVE');
 $('grade').textContent='GRADE '+Math.round(slope*180/PI)+'°   /   '+contacts+' OF 6 IN CONTACT';
 $('meter').style.setProperty('--eff',min(100,abs(speed)*6.67)+'%');
 for(let [el,w] of tires)el.className=w.load>.01?'':'free';
 let deg=((Math.round(yaw*180/PI)%360)+360)%360;
 $('compass').textContent=['N','NE','E','SE','S','SW','W','NW','N'][Math.round(deg/45)]+'   '+String(deg).padStart(3,'0')+'°';
 let m=$('marker');m.hidden=complete;
 const camera=pose(), cp=camera[4], angle=camera[3],f=(a-camera[0])*sin(angle)+(b-camera[2])*cos(angle);
 const scale=innerHeight/(2*Math.tan(fov()/2)),across=(a-camera[0])*cos(angle)-(b-camera[2])*sin(angle),delta=height(a,b)+4.4-camera[1],forward=f*cos(cp)+delta*sin(cp);
 let horizontal=across/max(.01,forward)*scale;
 if(forward<=0)horizontal=Math.sign(theta||1)*innerWidth;
 m.style.left=max(68,min(innerWidth-68,innerWidth*.5+horizontal))+'px';
 m.style.top=max(innerHeight*.24,min(innerHeight*.75,innerHeight*.5-scale*(delta*cos(cp)-f*sin(cp))/max(1,forward)))+'px';
 m.textContent=(abs(horizontal)>innerWidth*.45?(theta<0?'◀ ':'▶ '):'')+Math.ceil(d)+' M';
 $('event').textContent=scan>0?'READING  '+floor(scan*100)+'%':clock<messageTime?'Station recorded':hypot(x,z)>110?'Survey boundary · Turn back':low?'LOW RANGE':''
}
function fov(){return [ .91,1.01,1.15 ][mode]+min(.094,abs(speed)*.008)}
function home(){
 const old=orbit;orbit=.62;render(pose(8.4,2.1,.76),0,.9);orbit=old
}
function loop(time){
 let dt=min(.1,max(0,(time-last)/1000));last=time;
 if(active){
  acc+=dt;clock+=dt;
  while(acc>=1/120){
   let previous=goal,wasAir=airtime;step(1/120);acc-=1/120;
   if(wasAir>.12&&contacts)stepAudio({hard:impact});
   if(goal!==previous){messageTime=clock+2;if(ac&&soundOn){note(660,ac.currentTime,.6,.18,.02);note(880,ac.currentTime+.16,.65,.12,.02)}}
   if(complete&&!won){won=true;pause();break}
  }
  engineSound();effects(dt);render(pose(),clock,fov());updateHUD()
 }
 requestAnimationFrame(loop)
}
$('start').onclick=begin;$('pause').onclick=pause;$('sound').onclick=mute;
$('again').onclick=()=>{goal=1;complete=won=false;clock=acc=messageTime=0;low=false;mode=0;trail.length=dust.length=0;reset();effects(0);begin()};
onkeydown=e=>{
 if(e.repeat)return;
 if(e.code==='Escape'){if(active)pause();return}
 if(!active){if(e.code==='Enter')begin();return}
 if(e.code==='Space')e.preventDefault();
 if(e.code==='KeyL')low=!low;
 if(e.code==='KeyC'){mode=(mode+1)%3;orbit=tilt=0}
 if(e.code==='KeyM')mute();
 if(e.code==='KeyR'){reset();dust.length=0}
 if(e.code==='KeyH'){showHud=!showHud;hud.hidden=!showHud}
 keys.add(e.code)
};
onkeyup=e=>keys.delete(e.code);
document.onpointerlockchange=()=>{if(!document.pointerLockElement&&active)pause()};
canvas.onpointerdown=e=>{if(active){drag=true;if(!document.pointerLockElement)canvas.setPointerCapture(e.pointerId)}};onmouseup=()=>drag=false;
canvas.onlostpointercapture=()=>drag=false;
onmousemove=e=>{if(active&&(document.pointerLockElement===canvas||drag)){
 orbit-=e.movementX*.0036;tilt=max(-1.28,min(4.2,tilt+e.movementY*.014))
}};
onblur=()=>{if(active)pause()};
onresize=()=>{resize();if(!active)home()};
resize();home();
$('description').textContent=intro;$('tips').hidden=$('start').hidden=false;
requestAnimationFrame(loop);
