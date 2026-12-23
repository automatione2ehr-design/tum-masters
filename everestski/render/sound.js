// AAC sound that does not depend on what the browser can encode.
import {Output,Mp4OutputFormat,BufferTarget,EncodedVideoPacketSource,EncodedPacket,AudioSampleSource,AudioSample,Input,BlobSource,ALL_FORMATS,Conversion} from 'mediabunny'
import {registerAacEncoder} from './vendor/aac-encoder.mjs'
registerAacEncoder()
const AAC={codec:'aac',bitrate:192000}
export async function movie(fps){
 const target=new BufferTarget(),output=new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}),target})
 const chunks=[];let video
 return {
  chunk(c,meta){chunks.push([EncodedPacket.fromEncodedChunk(c),meta])},
  async finish(codec,[L,R],rate){
   video=new EncodedVideoPacketSource(codec);const audio=new AudioSampleSource(AAC)
   output.addVideoTrack(video,{frameRate:fps});output.addAudioTrack(audio);await output.start()
   const sound=(async()=>{for(let i=0;i<L.length;i+=rate/10){const l=L.subarray(i,i+rate/10),data=new Float32Array(l.length*2);data.set(l);data.set(R.subarray(i,i+rate/10),l.length);const s=new AudioSample({format:'f32-planar',sampleRate:rate,numberOfChannels:2,timestamp:i/rate,data});await audio.add(s);s.close()}audio.close()})()
   const picture=(async()=>{for(const [p,m] of chunks)await video.add(p,m);video.close()})()
   await Promise.all([sound,picture]);await output.finalize();return new Blob([target.buffer],{type:'video/mp4'})
  }}
}
export async function toAAC(blob){
 const target=new BufferTarget(),input=new Input({source:new BlobSource(blob),formats:ALL_FORMATS}),output=new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}),target})
 const job=await Conversion.init({input,output,audio:{...AAC,forceTranscode:true}});if(!job.isValid)throw Error('Cannot convert this clip');await job.execute();return new Blob([target.buffer],{type:'video/mp4'})
}
