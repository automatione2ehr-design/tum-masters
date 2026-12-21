const B=BABYLON,V=B.Vector3
export async function renderer(canvas){
 if(location.search.includes('gpu=1')&&navigator.gpu&&await B.WebGPUEngine.IsSupportedAsync.catch(()=>false)){
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'}).catch(()=>null)
  if(!adapter||adapter.isFallbackAdapter||adapter.info?.isFallbackAdapter||/swiftshader|llvmpipe/i.test(adapter.info?.description||''))return new B.Engine(canvas,true)
  const gpu=new B.WebGPUEngine(canvas,{antialias:false})
  try{
   await gpu.initAsync()
   gpu.onContextLostObservable.addOnce(()=>location.replace('./'))
   return gpu
  }
  catch(e){console.warn('WebGPU initialization failed',e);gpu.dispose()}
 }
 return new B.Engine(canvas,true)
}
export function atmosphere(scene,cam,peaks){
 const engine=scene.getEngine()
 const cap=engine.getCaps()
 const hdr=cap.textureHalfFloatRender&&cap.textureHalfFloatLinearFiltering
 B.Effect.ShadersStore.flightGradeFragmentShader=`
 precision highp float;
 varying vec2 vUV;
 uniform sampler2D textureSampler;
 uniform float exposure;
 uniform float blur;
 uniform vec2 solar;
 uniform float glare;
 void main(){
  vec2 uv=vUV-.5;
  vec2 shift=uv*blur*dot(uv,uv);
  vec3 col=texture2D(textureSampler,vUV).rgb*.5;
  col+=(texture2D(textureSampler,vUV+shift).rgb+texture2D(textureSampler,vUV-shift).rgb)*.25;
  vec2 ghost=solar-.5;
  float glow=.042/(.04+dot(uv-ghost,uv-ghost));
  glow+=.13*(1.-smoothstep(.03,.047,length(uv+ghost*.78)));
  glow+=.095*(1.-smoothstep(.05,.08,length(uv+ghost*.4)));
  col+=glare*glow*vec3(1.,.65,.32);
  col*=exposure*(1.025-.28*dot(uv,uv));
  vec3 excess=max(vec3(0.),col-.80);
  col=min(col,vec3(.80))+.20*(1.-exp(-excess*5.));
  gl_FragColor=vec4(col,1.);
 }`
 const post=new B.PostProcess('flight tone mapping','flightGrade',['exposure','blur','solar','glare'],null,1,cam,B.Texture.BILINEAR_SAMPLINGMODE,engine,false,null,hdr?B.Engine.TEXTURETYPE_HALF_FLOAT:B.Engine.TEXTURETYPE_UNSIGNED_BYTE)
 new B.FxaaPostProcess('edge smoothing',1,cam)
 let exposure=1,blur=0,glare=0,solar=new B.Vector2()
 post.onApply=fx=>{
  fx.setFloat('exposure',exposure);fx.setFloat('blur',blur);fx.setVector2('solar',solar);fx.setFloat('glare',glare)
 }
 const snow=new B.ParticleSystem('spindrift',2400,scene)
 const tex=new B.DynamicTexture('snow',32,scene),c=tex.getContext(),g=c.createRadialGradient(16,16,0,16,16,16)
 g.addColorStop(0,'white');g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(0,0,32,32);tex.update()
 snow.particleTexture=tex;snow.emitter=cam.position
 snow.minEmitBox=new V(-86,-40,-86);snow.maxEmitBox=new V(86,38,86)
 snow.minSize=.04;snow.maxSize=.28;snow.minLifeTime=.32;snow.maxLifeTime=1.2
 snow.direction1=new V(3,-3,-2);snow.direction2=new V(19,-6,3)
 snow.color1=new B.Color4(.95,.99,1,.8);snow.color2=new B.Color4(.85,.93,1,.4);snow.colorDead=new B.Color4(1,1,1,0)
 snow.updateSpeed=.016;snow.emitRate=0;snow.start()
 const plumes=peaks.map(([,height,x,z])=>{
  const ps=new B.ParticleSystem('windblown summit snow',185,scene)
  ps.particleTexture=tex;ps.emitter=new V(x,height+9,z)
  ps.minEmitBox=new V(-19,-18,-32);ps.maxEmitBox=new V(19,3,32)
  ps.direction1=new V(16,1,-6);ps.direction2=new V(31,6,4)
  ps.minLifeTime=4;ps.maxLifeTime=10;ps.minSize=10;ps.maxSize=46
  ps.addSizeGradient(0,10,23);ps.addSizeGradient(1,65,122)
  ps.color1=new B.Color4(.98,.94,.87,.12);ps.color2=new B.Color4(.8,.9,1,.08)
  ps.blendMode=B.ParticleSystem.BLENDMODE_STANDARD
  ps.colorDead=new B.Color4(.88,.91,1,0);ps.updateSpeed=.016
  ps.emitRate=15;ps.preWarmCycles=36;ps.preWarmStepOffset=9;ps.start()
  return ps
 })
 const sun=new V(-.45,.39,-1).normalize(),vp=new B.Viewport(0,0,1,1)
 return (s,agl,dt)=>{
  const forward=cam.getForwardRay().direction
  const dot=V.Dot(forward,sun)
  const p=V.Project(cam.position.add(sun.scale(5000)),B.Matrix.IdentityReadOnly,cam.getViewMatrix().multiply(cam.getProjectionMatrix()),vp)
  solar.set(p.x,1-p.y);glare=B.Scalar.Clamp((dot-.79)*5)*(1-s.storm)*.56
  exposure+=(1.03+.085*s.storm-.28*glare-exposure)*(1-Math.exp(-dt*2))
  blur=.001+s.speed*.000016+.004*Math.abs(s.bank)
  for(const p of plumes)p.emitRate=V.DistanceSquared(p.emitter,cam.position)<16000**2?16+10*s.storm:0
  snow.emitRate=s.clock>0?Math.round(3000*s.storm+Math.max(0,1-agl/250)*Math.max(0,Math.min(1,(cam.position.y-5100)/1100))*1600):0
 }
}
