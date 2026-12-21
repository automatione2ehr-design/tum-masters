const assert=require('node:assert/strict')
async function test(){
 const {constrained}=await import('../profile.js')
 const engine=(renderer,maxTextureSize)=>({getGlInfo:()=>({renderer}),getCaps:()=>({maxTextureSize})})
 assert(constrained(engine('ANGLE SwiftShader',16384)))
 assert(constrained(engine('desktop GPU',4096)))
 assert(!constrained(engine('desktop GPU',8192)))
 console.log('Passed graphics memory profiles')
}
test().catch(e=>{console.error(e);process.exit(1)})
