// A stage-long compaction map in world metres. Upload once per frame with
// new contacts, never one draw call per boot print. R8 costs 2 MiB.
export function snowpack(scene,r){
 const B=BABYLON,w=512,h=4096,depth=new Uint8Array(w*h)
 const map=B.RawTexture.CreateRTexture(depth,w,h,scene,false,false,B.Texture.BILINEAR_SAMPLINGMODE,B.Constants.TEXTURETYPE_UNSIGNED_BYTE)
 map.wrapU=map.wrapV=B.Texture.CLAMP_ADDRESSMODE
 let dirty=false
 function stamp(x,z,yaw,axe){
  if(r.gap(z))return
  const cx=w/2+x*32,cy=(z+8)*16,cs=Math.cos(yaw),sn=Math.sin(yaw)
  for(let y=Math.max(0,Math.floor(cy)-4);y<=Math.min(h-1,Math.ceil(cy)+4);y++){
   for(let i=Math.max(0,Math.floor(cx)-7);i<=Math.min(w-1,Math.ceil(cx)+7);i++){
    const dx=(i+.5-cx)/32,dz=(y+.5-cy)/16
    const u=(dx*cs-dz*sn)/(axe?.047:.086),v=(dz*cs+dx*sn)/(axe?.09:.18)
    const width=v<-.13?.84:1
    const rim=axe?u*u+v*v:(u/width)**4+v**4
    if(rim>1.25)continue
    const tooth=Math.abs(u)>.57&&Math.cos(16*v)>.06
    const d=axe?255:tooth?244:174+32*Math.cos(v*16+Math.abs(u)*2)-38*Math.exp(-((v+.29)**2)*72)
    const k=y*w+i
    depth[k]=Math.max(depth[k],d*Math.min(1,(1.25-rim)*2))
    dirty=true
   }
  }
 }
 scene.onBeforeRenderObservable.add(()=>{if(dirty){map.update(depth);dirty=false}})
 return {map,stamp}
}
