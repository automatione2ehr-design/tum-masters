// Walk, climb and cross ladders on every stage with the real gait and body
// solver. Checks the things that make a figure look wrong when they break.
const assert=require('node:assert/strict'),fs=require('node:fs')
const B=global.BABYLON=require('../../racecar/vendor/babylon.js')
global.HavokPhysics=()=>require('../../racecar/vendor/HavokPhysics_umd.js')({
 wasmBinary:fs.readFileSync(require.resolve('../../racecar/vendor/HavokPhysics.wasm'))
})
const V=B.Vector3
async function run(){
 const {physics,havok}=await import('../physics.js'),{route}=await import('../route.js')
 const {stride}=await import('../stride.js'),{body}=await import('../body.js')
 const file=fs.readFileSync(require.resolve('../climber.bin')),meta=JSON.parse(file.toString('utf8',12,12+file.readUInt32LE(8)))
 const engine=new B.NullEngine(),hk=await havok
 for(const id of process.argv[2]?[+process.argv[2]]:[0,1,2,3,4,5,6,7]){
  const scene=new B.Scene(engine),r=route(id),sim=physics(scene,r,{floor:[]},hk),{state:s,p}=sim
  const node=()=>new B.TransformNode('part',scene)
  const kit={boots:[node(),node()],axe:node(),second:node(),left:node()}
  const pose={},rig={meta,mesh:node(),light(){},bind(i,anchor,target,q){pose[meta.bones[i]]={at:target.add(rig.mesh.position),q}}}
  const feet=stride(r,kit,{print(){}},sim),person=body(rig,r);feet.reset()
  // The climber must also draw before the first step, as in the summit scene.
  feet.update(1/60,0);person.pose({p,s,yaw:0,look:0,pitch:0,dt:1/60,boots:kit.boots,motion:feet.motion,cover:0})
  for(const [k,b] of Object.entries(pose))assert([b.at.x,b.at.y,b.at.z,b.q.x,b.q.w].every(Number.isFinite),'at rest '+k)
  let slide=0,sink=0,stretch=0,jump=0,step=0,pick=0,n=0,last={},planted=[],knees=0,steps=0,bent=[],snaps=[],flare=[],cocked=[]
  for(let i=0;i<60*70;i++){
   const span=r.gap(p.z),t=i/60
   const yaw=span?Math.atan((r.line(span[1])-r.line(span[0]))/(span[1]-span[0])+(r.line(p.z)-p.x)*2):Math.atan((r.line(p.z+2.5)-p.x-(r.gap(p.z+5)||r.gap(p.z+2.5)?0:.49))/2.5)
   const keys=new Set(t%19>16?[]:id===3||id===6?['KeyW',i%90<45?'KeyQ':'KeyC']:['KeyW','Space'])
   s.energy=Math.max(s.energy,40)
   const event=sim.tick(1/60,keys,yaw,12,t);if(event==='fall'||event==='finish')break
   feet.update(1/60,yaw)
   person.pose({p,s,yaw,look:yaw,pitch:0,dt:1/60,boots:kit.boots,motion:feet.motion,cover:0})
   for(const [k,b] of Object.entries(pose)){
    assert([b.at.x,b.at.y,b.at.z,b.q.x,b.q.w].every(Number.isFinite),k)
    if(i>60&&last[k]&&!k.startsWith('axe')){const d=V.Distance(b.at,last[k]);if(/foot|shin/.test(k))step=Math.max(step,d);jump=Math.max(jump,d)}
    last[k]=b.at.clone()
   }
   for(const [k,boot] of kit.boots.entries()){
    const q=boot.position,flat=boot.free===0&&Math.abs(boot.rotation.x-(planted[k]?.x??9))<.002
    if(flat&&planted[k]?.free===0)slide=Math.max(slide,Math.hypot(q.x-planted[k].p.x,q.z-planted[k].p.z))
    if(boot.free===1&&planted[k]?.free<1)steps++
    planted[k]={p:q.clone(),x:boot.rotation.x,free:boot.free}
    const side=k?'R':'L',a=pose[side+'foot'].at
    // The drawn ankle against the ankle the boot asked for.
    stretch+=V.Distance(a,person.sides[k].foot);n++
    if(boot.free<.05&&!r.gap(q.z))sink=Math.max(sink,Math.abs(q.y-r.ground(q.x,q.z)-.022))
    knees=Math.max(knees,V.Distance(pose[side+'thigh'].at,a))
   }
   for(const [k,side] of ['L','R'].entries()){
    // Knees must bend smoothly and elbows stay near the ribs on a climb.
    const at=b=>pose[side+b].at,thigh=at('shin').subtract(at('thigh')).normalize(),shin=at('foot').subtract(at('shin')).normalize()
    const angle=Math.acos(Math.max(-1,Math.min(1,V.Dot(thigh,shin))))*180/Math.PI
    if(i>60&&bent[k]!==undefined)snaps.push(Math.abs(angle-bent[k]));bent[k]=angle
    if(s.plant&&s.rise>1){
     // The hand against the forearm: a real wrist stops near 40 degrees.
     const own=V.FromArray(meta.rest[side+'hand']).subtract(V.FromArray(meta.rest[side+'fore'])).normalize().applyRotationQuaternion(pose[side+'hand'].q)
     cocked.push(Math.acos(Math.max(-1,Math.min(1,V.Dot(own,at('hand').subtract(at('fore')).normalize()))))*180/Math.PI)
     const out=at('fore').subtract(at('arm'));flare.push((out.x*Math.cos(yaw)-out.z*Math.sin(yaw))*(k?1:-1))}
   }
   for(const a of person.sides)if(a.hold&&a.swing===1)pick=Math.max(pick,Math.abs(a.hold.point.y-r.ground(a.hold.point.x,a.hold.point.z)))
  }
  const high=(list,part=.98)=>list.sort((a,b)=>a-b)[Math.floor(list.length*part)]||0,snap=high(snaps),wing=high(flare),wrist=high(cocked,.9)
  const line=[r.name.padEnd(15),'z',p.z.toFixed(0),'steps',steps,'slide',slide.toFixed(4),'limb',jump.toFixed(3),'foot',step.toFixed(3),'stretch',(stretch/n).toFixed(4),'sole',sink.toFixed(3),'pick',pick.toFixed(3),'knee',snap.toFixed(1),'elbow',wing.toFixed(3),'wrist',wrist.toFixed(0)].join(' ')
  assert(steps>40&&slide<.02&&jump<.3&&step<.2&&stretch/n<.035&&pick<.05&&snap<14&&wing<.14&&wrist<50,line)
  console.log(line);scene.dispose()
 }
 engine.dispose()
}
run().then(()=>console.log('Passed planted feet, picks and limb reach'),e=>{console.error(e.message||e);process.exitCode=1})
