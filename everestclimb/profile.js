// Keep high-end settings on accelerated desktops. A software adapter has to
// store decoded RGBA, mip chains and render targets in system memory.
export function constrained(engine){
 const name=engine.getGlInfo?.()?.renderer||''
 return /swiftshader|llvmpipe|software rasterizer/i.test(name)||
  (navigator.deviceMemory||8)<4||engine.getCaps().maxTextureSize<8192
}
