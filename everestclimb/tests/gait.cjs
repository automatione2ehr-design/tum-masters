const assert=require('node:assert/strict')
const fs=require('node:fs')
async function test(){
 const {capture}=await import('../capture.js')
 for(const slope of [-2,-.5,0,.3,.9,1.9]){
  const start=capture(0,slope)
  assert.equal(start.length,8)
  for(let i=0;i<400;i++){
   const v=capture(i*Math.PI/200,slope)
   assert(v.every(x=>Number.isFinite(x)&&Math.abs(x)<=1))
  }
  assert.deepEqual(capture(Math.PI*2,slope),start)
 }
 const b=fs.readFileSync(require.resolve('../expedition.bin'))
 const n=b.readUInt32LE(),count=b.readUInt32LE(4)
 assert.equal(b.length,8+22*n+2*count)
 for(let i=0;i<n;i++){
  const joints=8+n*9+4*i,weights=8+n*13+4*i
  assert(b.subarray(joints,joints+4).every(x=>x<15))
  assert.equal(b.subarray(weights,weights+4).reduce((a,x)=>a+x,0),255)
 }
 for(let i=0;i<count;i++)assert(b.readUInt16LE(8+22*n+2*i)<n)
 console.log('Passed cyclic gait and skinning checks',n,'vertices',count/3,'faces')
}
test().catch(e=>{console.error(e);process.exitCode=1})
