import {Muxer,ArrayBufferTarget} from '../../everestclimb/render/mp4-muxer.js'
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
async function render(){
 if(!window.VideoEncoder||!window.AudioEncoder)throw Error('This browser cannot export video. Use a current version of Chrome or Edge on a computer.')
 const W=+query.get('width')||+$('size').value,H=W*16/9,fps=+$('fps').value,seconds=+query.get('seconds')||+$('length').value,frames=Math.round(seconds*fps)
 const base={width:W,height:H,framerate:fps,bitrate:Math.round(W*H*fps*(fps>30?.2:.3)),latencyMode:'quality'}
 const [vname,video]=await pick(VideoEncoder,[
  ...['avc1.640034','avc1.640033','avc1.640032','avc1.4d0033'].flatMap(codec=>['prefer-hardware','no-preference'].map(hardwareAcceleration=>['avc',{...base,codec,hardwareAcceleration,avc:{format:'avc'}}])),
  ['vp9',{...base,codec:'vp09.00.51.08'}]])
 if(!vname)throw Error('This computer cannot encode video at this size. Try 1080 × 1920.')
 const sound={sampleRate:RATE,numberOfChannels:2},[aname,audio]=await pick(AudioEncoder,[['aac',{...sound,codec:'mp4a.40.2',bitrate:192000}],['opus',{...sound,codec:'opus',bitrate:192000}]])
 if(!aname)throw Error('This browser cannot encode sound. Use a current version of Chrome or Edge.')
 status('Loading the mountain',0);const ski=await game()
 const target=new ArrayBufferTarget(),muxer=new Muxer({target,fastStart:'in-memory',firstTimestampBehavior:'offset',video:{codec:vname,width:W,height:H,frameRate:fps},audio:{codec:aname,...sound}})
 let failure;const error=e=>failure=e
 const pictures=new VideoEncoder({output:(c,m)=>muxer.addVideoChunk(c,m),error});pictures.configure(video)
 ski.begin(W,H,{seed:+query.get('seed')||1+Math.floor(Math.random()*1e6),hook:$('hook').value.trim()||' '})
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
 const voices=new AudioEncoder({output:(c,m)=>muxer.addAudioChunk(c,m),error});voices.configure(audio)
 const [L,R]=await ski.mix(n/fps)
 for(let i=0;i<L.length;i+=RATE/10){
  const l=L.subarray(i,i+RATE/10),r=R.subarray(i,i+RATE/10),data=new Float32Array(l.length*2);data.set(l);data.set(r,l.length)
  const d=new AudioData({format:'f32-planar',sampleRate:RATE,numberOfFrames:l.length,numberOfChannels:2,timestamp:Math.round(i*1e6/RATE),data});voices.encode(d);d.close()
 }
 await voices.flush();if(failure)throw failure
 muxer.finalize();pictures.close();voices.close()
 return {blob:new Blob([target.buffer],{type:'video/mp4'}),good:vname==='avc'&&aname==='aac',W,H,vname,aname}
}
$('stop').onclick=()=>stopped=true
let url
$('form').onsubmit=async e=>{
 e.preventDefault();stopped=false
 $('start').disabled=true;$('stop').hidden=false;$('save').hidden=true;$('result').hidden=true;$('result').pause();$('preview').hidden=false
 const lock=await navigator.wakeLock?.request('screen').catch(()=>null)
 try{
  const {blob,good,W,H,vname,aname}=await render()
  if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(blob)
  $('result').src=url;$('result').hidden=false;$('result').play().catch(()=>{});$('preview').hidden=true;$('save').href=url;$('save').download='everest-ski-'+W+'x'+H+'.mp4';$('save').hidden=false
  status('Done · '+W+' × '+H+' · '+(blob.size/1e6).toFixed(0)+' MB'+(good?'':' · This browser could not save H.264 video with AAC sound, so it will be silent in Instagram and some players. Use Chrome or Edge on Windows or Mac.'),1)
  window.reelBlob=blob
 }catch(e){console.error(e);status(e?.message||String(e))}
 finally{$('start').disabled=false;$('stop').hidden=true;lock?.release().catch(()=>{})}
}
