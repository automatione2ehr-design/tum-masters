// node everestclimb/tests/traverse.cjs from the repo root.
// Exercise fixed-step control and ladder collisions without the rendered ground.
const assert=require('node:assert/strict'),fs=require('node:fs')
const B=global.BABYLON=require('../../racecar/vendor/babylon.js')
global.HavokPhysics=()=>require('../../racecar/vendor/HavokPhysics_umd.js')({
 wasmBinary:fs.readFileSync(require.resolve('../../racecar/vendor/HavokPhysics.wasm'))
})
async function run(){
 const {physics,havok}=await import('../physics.js')
 const {route}=await import('../route.js')
 const {use,climate}=await import('../expedition.js')
 const engine=new B.NullEngine(),hk=await havok
 for(let id=0;id<8;id++){
  const scene=new B.Scene(engine),r=route(id),sim=physics(scene,r,{floor:[]},hk)
  const {state:s,p}=sim
  const tick=(cmd,sec)=>{
   const keys=new Set(cmd.split(' '))
   for(let j=0;j<sec*60;j++){
    const a=r.gap(p.z)
    const yaw=a?Math.atan((r.line(a[1])-r.line(a[0]))/(a[1]-a[0])+(r.line(p.z)-p.x)*2):0
    const e=sim.tick(1/60,keys,yaw,12,j/60)
    if(e==='fall'||e==='finish')return e
   }
  }
  assert.equal(tick('KeyW Space',800),'finish',r.name)
  assert(s.vitals.water<100)
  assert(use(s.vitals,'KeyH').includes('Drank'))
  if(id===0){
   sim.reset(10,true)
   tick('KeyW',1)
   const before=s.dz
   tick('KeyS',1/60)
   assert(s.dz>0 && s.dz<before,'reverse must brake before changing direction')
   tick('KeyS',.7);assert(s.dz<0)
   tick('',1);assert(s.motion<.05)
   sim.reset(10,true);tick('KeyW ShiftLeft',1)
   assert(s.dz>0 && s.dz<before*.75)
  }
  if(id===1){
   sim.reset(35,true);tick('KeyD',1)
   assert(s.taut)
   tick('Space',2);assert(!s.taut)
   sim.reset(35);s.clip=false
   assert.equal(tick('KeyD',3),'fall')
  }
  // Going back to a marker must not refill stamina.
  s.energy=20;sim.reset(10);assert.equal(s.energy,20)
  if(id===3){
   // Alternating in tempo builds flow and outpaces repeating one side.
   const swing=order=>{
    sim.reset(60,true);const z=p.z
    for(let n=0;n<16;n++){tick('KeyW '+order[n%2],.35);tick('KeyW',.25)}
    return [p.z-z,s.flow]
   }
   const pair=swing(['KeyQ','KeyC']),same=swing(['KeyQ','KeyQ'])
   assert(pair[1]>.9&&same[1]<.1&&pair[0]>same[0]*1.2)
   // Breathing on the inhale recovers faster than waiting.
   const recover=breathe=>{
    sim.reset(60,true);s.energy=10
    for(let n=0;n<300;n++)tick(breathe&&Math.sin(s.breath)>.8?'Space':'',1/60)
    return s.energy
   }
   assert(recover(true)>recover(false)+8)
   sim.reset(60,true);s.clip=false
   tick("",.3);assert(s.sliding && s.dz<-.1,"steep ice should accelerate an unprotected slide")
   tick("KeyF",.65);assert(!s.sliding && s.motion<.05,"axe should stop the slide")
   sim.reset(54,true);tick('KeyW KeyQ',1);assert.equal(s.hand,-1)
   assert(s.bite>.4 && s.loadRight>=0 && s.loadRight<=1 && s.breath>1)
   tick('KeyW KeyC',1);assert.equal(s.hand,1)
   tick('KeyF',1);assert(s.arrest);assert(s.motion<.05)
  }
  console.log('Passed',r.name)
  scene.dispose()
 }
 assert.notEqual(climate(0,4,10).wind,climate(0,4,95).wind)
 assert.equal(climate(0,0).day,1)
 assert.equal(climate(480,0).day,0)
 engine.dispose()
}
run().catch(e=>{console.error(e);process.exitCode=1})
