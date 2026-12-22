const assert=require('node:assert/strict')
global.BABYLON=require('../../racecar/vendor/babylon.js')
global.innerWidth=1920
async function test(){
 const {resolution,simplify}=await import('../detail.js')
 const changes=[]
 const adapt=resolution({getCaps:()=>({maxTextureSize:16384})},s=>changes.push(s))
 const run=(n,ms)=>{for(let i=0;i<n;i++)adapt(ms,true)}
 run(10,300);run(100,24)
 assert.equal(changes.length,0)
 run(900,24)
 assert.equal(changes.length,2)
 assert.equal(changes.at(-1),.85)
 run(1000,15)
 assert.equal(changes.at(-1),1)
 run(500,25);adapt(16,false)
 assert.equal(changes.at(-1),1)
 const B=BABYLON,engine=new B.NullEngine(),scene=new B.Scene(engine)
 const grid=[]
 for(let j=0;j<=160;j++)for(let i=0;i<=160;i++)grid.push(i,0,j)
 for(const step of [2,8]){
  const mesh=simplify(scene,{getVerticesData:()=>grid},step,z=>z>9&&z<11,0)
  const p=Array.from(mesh.getVerticesData('position')),idx=mesh.getIndices()
  assert.deepEqual(p.slice(0,483),grid.slice(0,483))
  assert.deepEqual(p.slice(-483),grid.slice(-483))
  assert(idx.length<160*160*6)
  for(let i=0;i<idx.length;i+=3){
   const a=3*idx[i],b=3*idx[i+1],c=3*idx[i+2]
   assert((p[b]-p[a])*(p[c+2]-p[a+2])>(p[c]-p[a])*(p[b+2]-p[a+2]))
   const z=(p[a+2]+p[b+2]+p[c+2])/24
   assert(z<=9||z>=11)
  }
 }
 engine.dispose()
 console.log('Passed resolution recovery, terrain seams, winding and gaps')
}
test().catch(e=>{console.error(e);process.exit(1)})
