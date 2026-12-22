// Leave the rope on every stage: walk out to both sides, along the edge,
// around an obstacle and back. The climber must stay on the snow throughout.
const assert=require('node:assert/strict'),fs=require('node:fs')
const B=global.BABYLON=require('../../racecar/vendor/babylon.js')
global.HavokPhysics=()=>require('../../racecar/vendor/HavokPhysics_umd.js')({
 wasmBinary:fs.readFileSync(require.resolve('../../racecar/vendor/HavokPhysics.wasm'))
})
const {abs,hypot,max,min,PI}=Math
async function run(){
 const {physics,havok}=await import('../physics.js'),{route}=await import('../route.js')
 const engine=new B.NullEngine(),hk=await havok
 for(const id of process.argv[2]?[+process.argv[2]]:[0,1,2,3,4,5,6,7]){
  const scene=new B.Scene(engine),r=route(id),sim=physics(scene,r,{floor:[]},hk),{state:s,p}=sim
  let falls=0,sink=0,deep=0,seen=new Set(),far=[0,0],over=0
  const go=(yaw,sec,keys='KeyW')=>{
   for(let i=0;i<sec*60;i++){
    s.energy=max(s.energy,60)
    const e=sim.tick(1/60,new Set(keys.split(' ')),yaw,12,i/60);if(e)seen.add(e)
    if(e==='fall'){falls++;return}
    const off=p.x-r.line(p.z)
    far[+(off>0)]=max(far[+(off>0)],abs(off));over=max(over,abs(off)-r.reach(p.z))
    if(!r.gap(p.z))sink=max(sink,abs(p.y-.91-r.ground(p.x,p.z)))
    for(const o of r.solids){const ex=p.x-o.x,ez=p.z-o.z;deep=max(deep,1-hypot((ex*o.c-ez*o.s)/o.a,(ex*o.s+ez*o.c)/o.b))}
   }
  }
  const start=id===1?62:id===2?60:id===3?20:40
  for(const side of [-1,1]){
   sim.reset(start,true);if(id===3||id===6)s.clip=false
   go(side*PI/2,45)
   assert(!s.clip,r.name+' stays tied to the rope')
   go(side*PI/3,12);go(-side*PI/2,1)
  }
  const wide=far.map(x=>x.toFixed(1)).join(' / ')
  assert(min(...far)>r.reach(start)*.7,r.name+' stops short '+wide)
  // Walk straight at a rock, then return to the rope.
  sim.reset(start,true);s.clip=false
  const x=p.x-3.2;r.block(x,p.z,.9,.6,.7,p.y+1);go(-PI/2,5)
  assert(deep<.12,r.name+' walked into the rock '+deep.toFixed(2))
  s.roam=true;go(PI/2+.3,9)
  if(id!==3&&id!==6)assert(seen.has('unclip')&&seen.has('clip'),r.name+' rope '+[...seen])
  const line=[r.name.padEnd(14),'reached',wide,'past edge',over.toFixed(2),'boot gap',sink.toFixed(3),'falls',falls].join(' ')
  assert(falls===0&&over<1.5&&sink<.35,line)
  console.log(line);scene.dispose()
 }
 engine.dispose()
}
run().then(()=>console.log('Passed off-rope walking, stage edges and obstacles'),e=>{console.error(e.message||e);process.exitCode=1})
