// Run with node everestclimb/tests/snow.cjs
const assert=require('node:assert/strict')
let bytes,flush,uploads=0
global.BABYLON={
 RawTexture:{CreateRTexture(a,w,h){
  assert.equal(a.length,w*h)
  bytes=a
  return {update(){uploads++}}
 }},
 Texture:{},Constants:{}
}
async function test(){
 const {snowpack}=await import('../snow.js')
 const pack=snowpack({onBeforeRenderObservable:{add(fn){flush=fn}}},{gap:z=>z>33&&z<41})
 pack.stamp(0,37,0,false);flush()
 assert.equal(uploads,0)
 pack.stamp(0,22,.45,false)
 pack.stamp(0,24,.13,true)
 flush();flush()
 assert.equal(uploads,1)
 const at=(x,z)=>bytes[512*((z+8)*16)+256+x*32]
 assert(at(0,22)>100)
 assert(at(0,24)>200)
 assert.equal(at(0,37),0)
 const old=at(0,22)
 for(let i=0;i<500;i++)pack.stamp(-1,75+.25*i,.1,false)
 flush()
 assert.equal(at(0,22),old)
 assert.equal(uploads,2)
 console.log('Passed snow compaction, gap exclusion and batched uploads')
}
test().catch(e=>{console.error(e);process.exit(1)})
