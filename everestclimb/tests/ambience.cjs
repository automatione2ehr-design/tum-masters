// Light around the climber, and an avalanche that stays finite and moves on.
const assert=require('assert'),B=require('../../racecar/vendor/babylon.js');globalThis.BABYLON=B
;(async()=>{
 const {route}=await import('../route.js'),{ambience}=await import('../ambience.js'),{front}=await import('../powder.js')
 const r=route(1),z=20,x=r.line(z),p={x,y:r.ground(x,z)+.9,z}
 let a=ambience(r)(p,.6);assert.equal(a.wall[3],0,'open ground has no ice glow')
 r.block(x+3,z,1.6,1.2,0,p.y+5);const near=ambience(r)
 a=near(p,.6);assert(a.wall[0]>.9&&a.wall[3]>.2,'ice on the right lights the right side')
 assert(near({...p,x:x-9},.6).wall[3]===0,'and fades with distance')
 const noon=[...a.light],low=near(p,.06).light;assert(low[0]/low[2]>1.5*noon[0]/noon[2],'a low sun is warmer')
 const [s,e]=r.spans[0],on=near({x:r.line((s+e)/2),y:0,z:(s+e)/2},.6);assert(on.wall[1]<-.9&&on.wall[3]===1,'a crevasse glows from below')
 r.block(x,z,2,2,0,p.y+5);assert(near(p,.6).wall.every(Number.isFinite),'standing against a block stays finite')
 const run=front(5,260)
 for(const t of [0,2,5.5,8]){
  const out=[];run(t*.55,{at:60-t*12,speed:0,x0:0,width:46,height:9,ground:r.ground,out})
  assert.equal(out.length,260);assert(out.flat().every(Number.isFinite))
  assert(Math.abs(out.reduce((n,q)=>n+q[2],0)/260-(60-t*12))<9,'the cloud keeps up with its front')
 }
 console.log('Passed ambient light and avalanche cloud')
})().catch(e=>{console.error(e);process.exit(1)})
