// Keep high-end settings on accelerated desktops. A software adapter has to
// store decoded RGBA, mip chains and render targets in system memory.
export function constrained(engine){
 const info=engine.getInfo?.()||{}
 const name=[engine.getGlInfo?.()?.renderer,info.renderer,info.version].join(' ')
 return /swiftshader|llvmpipe|software rasterizer/i.test(name)||
  (navigator.deviceMemory||8)<4||engine.getCaps().maxTextureSize<8192
}
