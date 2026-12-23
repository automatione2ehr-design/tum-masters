import {movie} from './sound.js'
import {speak,record} from './voice.js'
const $=id=>document.getElementById(id),query=new URLSearchParams(location.search),RATE=48000
const status=(text,part)=>{$('status').textContent=text;if(part!==undefined){$('bar').hidden=false;$('bar').value=part}}
const pause=ms=>new Promise(r=>setTimeout(r,ms))
// Message tasks are not slowed down when the tab is in the background.
const channel=new MessageChannel(),breathe=()=>new Promise(r=>{channel.port1.onmessage=r;channel.port2.postMessage(0)})
let frame,stopped=false
async function game(){
 if(frame)return frame.contentWindow.ski
 const f=document.createElement('iframe');f.src='../?offline';f.title='Game';f.tabIndex=-1;document.body.append(f)
 const end=performance.now()+120000
 while(!f.contentWindow?.skiReady){
  if(f.contentDocument?.getElementById('go')?.textContent==='Reload'||performance.now()>end){f.remove();throw Error('The mountain did not load. Check your connection and that WebGL 2 is on, then try again.')}
  await pause(100)
 }
 frame=f;return f.contentWindow.ski
}
async function pick(Encoder,list){for(const [name,config] of list)try{if((await Encoder.isConfigSupported(config)).supported)return [name,config]}catch{}return []}
// The line at the start: a generated voice, the person's own, or none.
let own,mic
async function narrator(){
 const pick=$('voice').value,text=$('hook').value.trim()
 if(!pick||pick!=='own'&&!text)return null
 if(pick==='own'){if(!own)throw Error('Record your voice first, or choose another voice.');return own}
 status('Loading the voice · 90 MB the first time',0)
 const voice=await speak(text,pick,p=>status('Loading the voice · '+Math.round(p*100)+'%',p));return voice
}
let player
$('voice').onchange=()=>{const mine=$('voice').value==='own';$('talk').hidden=!mine;$('hear').hidden=!$('voice').value}
$('hear').onclick=async()=>{
 player??=new AudioContext();player.resume();$('hear').disabled=true
 try{const v=await narrator();if(v){const b=player.createBuffer(1,v.data.length,v.rate),s=player.createBufferSource();b.getChannelData(0).set(v.data);s.buffer=b;s.connect(player.destination);s.start();status('Playing the voice');$('bar').hidden=true}}
 catch(e){console.error(e);status(e?.message||String(e));$('bar').hidden=true}finally{$('hear').disabled=false}
}
$('talk').onclick=async()=>{
 if(mic)return mic.stop()
 try{mic=await record();$('talk').textContent='Stop';status('Recording. Say your hook, then press Stop.');own=await mic.result;status('Recorded '+own.seconds.toFixed(1)+' seconds. Press Hear voice to check it.')}
 catch(e){console.error(e);status(e?.message||String(e))}finally{mic=null;$('talk').textContent='Record voice'}
}
async function render(){
 if(!window.VideoEncoder)throw Error('This browser cannot export video. Use a current version of Chrome or Edge on a computer.')
 const W=+query.get('width')||+$('size').value,H=W*16/9,fps=+$('fps').value,seconds=+query.get('seconds')||+$('length').value,frames=Math.round(seconds*fps)
 const base={width:W,height:H,framerate:fps,bitrate:Math.round(W*H*fps*(fps>30?.2:.3)),latencyMode:'quality'}
 const [vname,video]=await pick(VideoEncoder,[
  ...['avc1.640034','avc1.640033','avc1.640032','avc1.4d0033'].flatMap(codec=>['prefer-hardware','no-preference'].map(hardwareAcceleration=>['avc',{...base,codec,hardwareAcceleration,avc:{format:'avc'}}])),
  ['vp9',{...base,codec:'vp09.00.51.08'}]])
 if(!vname)throw Error('This computer cannot encode video at this size. Try 1080 × 1920.')
 const voice=await narrator()
 status('Loading the mountain',0);const ski=await game()
 const film=await movie(fps)
 let failure;const error=e=>failure=e
 const pictures=new VideoEncoder({output:(c,m)=>film.chunk(c,m),error});pictures.configure(video)
 ski.begin(W,H,{seed:+query.get('seed')||1+Math.floor(Math.random()*1e6),hook:$('hook').value.trim()||' ',hold:voice?Math.max(2.7,voice.seconds+.6):2.7})
 if($('zone').value){status('Riding to the start',0);await pause(30);ski.skip($('zone').value)}
 const show=$('preview').getContext('2d'),began=performance.now();let n=0,crashed=0
 for(;n<frames&&!stopped;n++){
  if(failure)throw failure
  const s=ski.step(1,1/fps),picture=ski.blend()
  const f=new VideoFrame(picture,{timestamp:Math.round(n*1e6/fps),duration:Math.round(1e6/fps)});pictures.encode(f,{keyFrame:n%(fps*2)===0});f.close()
  if(n%4===0)show.drawImage(picture,0,0,540,960)
  while(pictures.encodeQueueSize>5&&!failure)await pause(3)
  await breathe()
  if(n%10===9){const left=(performance.now()-began)/(n+1)*(frames-n-1)/1000;status('Rendering '+Math.round(100*(n+1)/frames)+'% · about '+(left>90?Math.round(left/60)+' min':Math.ceil(left)+' s')+' left',(n+1)/frames)}
  // A crash makes a good last shot. Let it play out, then cut.
  if(s.crashed&&++crashed>fps*2.6){n++;break}
 }
 if(!n)throw Error('Nothing was rendered.')
 status('Adding sound',1);await pictures.flush()
 if(failure)throw failure
 pictures.close();const blob=await film.finish(vname,await ski.mix(n/fps,voice),RATE)
 return {blob,good:vname==='avc',W,H}
}
$('stop').onclick=()=>stopped=true
let url
$('form').onsubmit=async e=>{
 e.preventDefault();stopped=false
 $('start').disabled=true;$('stop').hidden=false;$('save').hidden=true;$('result').hidden=true;$('result').pause();$('preview').hidden=false
 const lock=await navigator.wakeLock?.request('screen').catch(()=>null)
 try{
  const {blob,good,W,H}=await render()
  if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(blob)
  $('result').src=url;$('result').hidden=false;$('result').play().catch(()=>{});$('preview').hidden=true;$('save').href=url;$('save').download='everest-ski-'+W+'x'+H+'.mp4';$('save').hidden=false
  status('Done · '+W+' × '+H+' · '+(blob.size/1e6).toFixed(0)+' MB'+(good?'':' · This browser cannot save H.264 video, which Instagram needs. Use Chrome or Edge on Windows or Mac.'),1)
  window.reelBlob=blob
 }catch(e){console.error(e);status(e?.message||String(e))}
 finally{$('start').disabled=false;$('stop').hidden=true;lock?.release().catch(()=>{})}
}
