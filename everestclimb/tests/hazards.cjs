// node everestclimb/tests/hazards.cjs from the repo root.
const assert=require('node:assert/strict')
async function test(){
 const {hazards}=await import('../hazards.js'),{route}=await import('../route.js')
 const {supplies,conditions,evacuate,lastCamp,camp}=await import('../expedition.js')
 const {medal,medals}=await import('../play.js')
 const climber=o=>({vitals:supplies(),energy:100,clip:true,arrest:false,careful:false,ladder:false,balance:0,flow:0,down:0,dx:0,dz:1,...o})
 const play=(id,o,sec,z=60,setup)=>{
  const r=route(id),s=climber(o),h=hazards(r,s,1,()=>.5),p={x:r.line(z),y:r.height(z),z},all=[]
  setup?.(h)
  for(let i=0;i<sec*60;i++)all.push(...h.update(1/60,p))
  return {s,all,h}
 }
 const slide=h=>{h.out.slide={t:0,warn:5.5,front:130,side:1}}
 let t=play(2,{arrest:true},6,60,slide)
 assert.deepEqual(t.all,['braced']);assert.equal(t.s.energy,100)
 t=play(2,{},6,60,slide)
 assert.deepEqual(t.all,['hit']);assert(t.s.energy<70&&t.s.vitals.damage>10&&t.s.down>0)
 assert.deepEqual(play(2,{clip:false},6,60,slide).all,['fall'],'no rope and no brace is a fall')
 // A climber who stops, or was already resting, is never under the rock.
 for(const dz of [0,.5,1.8]){
  const rock=play(6,{dz},32)
  assert(rock.all.includes('land')&&!rock.all.includes('hit'),'stopped at pace '+dz)
 }
 t=play(7,{},60);assert(t.all.includes('gust')&&t.all.includes('hit'))
 t=play(7,{arrest:true},60);assert(t.all.includes('gust')&&!t.all.includes('hit'))
 assert.equal(play(0,{},300).all.length,0,'Base Camp stays calm')
 // Exposure is fatal without heat, and a rescue leaves a workable margin.
 const s={...climber(),motion:0,drain:1};s.vitals.warmth=0;s.vitals.oxygen=0
 for(let i=0;i<60*400;i++)conditions(route(7),s,80,60,1/60)
 assert(s.vitals.damage>=100)
 evacuate(s.vitals);assert(s.vitals.damage<=30&&s.vitals.warmth>=65&&s.vitals.oxygen>=55)
 assert.deepEqual([0,1,3,6,7].map(lastCamp),[0,0,2,5,5]);assert(camp(5,4)&&!camp(6,4))
 medals.forEach((m,id)=>{assert(m[0]<m[1]&&m[1]<m[2]);assert.equal(medal(id,m[0]),'Gold');assert.equal(medal(id,m[2]+1),'')})
 console.log('Passed hazards, exposure, rescue and medals')
}
test().catch(e=>{console.error(e);process.exit(1)})
