// The avalanche reel: twelve shots, forty seconds, sound to match, and poses
// that stay finite at every frame.
const assert=require('assert'),fs=require('fs'),path=require('path'),B=require('../../racecar/vendor/babylon.js');globalThis.BABYLON=B
;(async()=>{
 const {shots}=await import('../avalanche/shots.js'),{walk,crawl}=await import('../avalanche/actor.js')
 assert.equal(shots.length,12)
 assert(Math.abs(shots.reduce((a,s)=>a+s.d,0)-40)<1e-9,'the reel lasts forty seconds')
 for(const s of shots)assert(s.hit<s.d-.8,s.punch+' stays up long enough to read')
 const file=fs.readFileSync(path.join(__dirname,'../avalanche/score.aac'));let n=0
 for(let at=0;at+7<=file.length;n++){assert.equal(file[at],255);at+=(file[at+3]&3)<<11|file[at+4]<<3|file[at+5]>>5}
 assert(n*1024/48000>=40,'the score covers the reel')
 const path2=d=>[Math.sin(d*.3),-d],ground=(x,z)=>.4*z+.1*Math.sin(x*3)
 for(let t=0;t<6;t+=1/30)for(const p of [walk({far:t,path:path2,ground,loose:1,time:t}),crawl({far:t*.4,path:path2,ground,time:t})])
  for(const v of Object.values(p))assert(v.every(Number.isFinite))
 // A planted boot does not slide.
 let last,slide=0
 for(let t=0;t<4;t+=1/60){const f=walk({far:t,path:path2,ground}).FL,g=ground(f[0],f[2]);if(last&&f[1]-g<.0701&&last[3])slide=Math.max(slide,Math.hypot(f[0]-last[0],f[2]-last[2]));last=[...f,f[1]-g<.0701]}
 assert(slide<.02,'boot slides '+slide)
 console.log('Passed avalanche reel timing, sound and poses')
})().catch(e=>{console.error(e);process.exit(1)})
