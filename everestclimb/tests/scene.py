"""Run with Python Playwright after installing Chromium or setting CHROMIUM."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]


def check(browser, url, stage, z):
    page = browser.new_page(viewport={"width": 640, "height": 360})
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("console", lambda msg: errors.append(msg.text)
            if "GPUValidationError" in msg.text or "GL_INVALID" in msg.text or "could not be bound" in msg.text or "Unable to compile" in msg.text else None)
    gpu = bool(os.getenv("TEST_WEBGPU"))
    page.route("https://**/*", lambda route: route.continue_()
               if gpu and route.request.url.startswith("https://cdn.babylonjs.com/") else route.abort())
    page.add_init_script("""localStorage.setItem('everest-expedition-2',
        JSON.stringify({id:%d,z:%d,time:0}))""" % (stage, z))
    page.goto(url)
    page.wait_for_function("!document.querySelector('#go').disabled", timeout=90000)
    assert page.locator("#engine").text_content() == ("WebGPU" if gpu else "WebGL 2")
    result = page.evaluate("""async () => {
        const scene = BABYLON.Engine.LastCreatedScene
        const engine = scene.getEngine()
        let count = 0
        for (const mesh of scene.meshes) {
            if (mesh.name !== 'scan_merged') continue
            const vertices = mesh.getVerticesData('position')
            if (!vertices.every(Number.isFinite)) throw Error('invalid scan position')
            const indices = mesh.getIndices()
            for (let i=0; i<indices.length; i+=3) {
                for(let j=0; j<3; j++){
                    const a=indices[i+j]*3, b=indices[i+(j+1)%3]*3
                    if (a>=vertices.length) throw Error('invalid scan index')
                    const d=Math.hypot(vertices[a]-vertices[b],
                        vertices[a+1]-vertices[b+1],vertices[a+2]-vertices[b+2])
                    if (!(d<15)) throw Error('stretched scan triangle')
                }
            }
            count++
        }
        const next = () => new Promise(resolve => scene.onAfterRenderObservable.addOnce(resolve))
        const quality=document.querySelector('#quality')
        document.querySelector('#go').click()
        await next()
        quality.click()
        await next()
        quality.click()
        await next()
        quality.click()
        for (let i=0;i<4;i++) await next()
        for(const name of ['down jacket','forearm','parka','bib thigh','gaiter']){
            const parts=scene.meshes.filter(m=>m.name===name)
            if(parts.length!==(name==='down jacket'?1:2)) throw Error('missing '+name)
            for(const m of parts){
                const matrix=m.computeWorldMatrix(true)
                if(!m.isEnabled() || !matrix.m.every(Number.isFinite) || !(matrix.determinant()>0))
                    throw Error('invalid pose for '+name)
            }
        }
        const press=code=>window.dispatchEvent(new KeyboardEvent("keydown",{code}))
        press("KeyV");press("KeyW");press("Space")
        for(let i=0;i<4;i++)await next()
        const helmet=scene.getTransformNodeByName("helmet")
        const climber=scene.getMeshByName("alpine climber")
        if(!climber?.isEnabled() || climber.skeleton.bones.length!==15 || !climber.isReady())throw Error("climber rig")
        if(!climber.skeleton.getTransformMatrices(climber).every(Number.isFinite))throw Error("invalid bones")
        if(scene.getEngine().getCaps().texelFetch && !scene.postProcessRenderPipelineManager.supportedPipelines.length)throw Error("missing TAA")
        if(!helmet.isEnabled() || !scene.getTransformNodeByName("oxygen pack").isEnabled())throw Error("missing gear")
        if(scene.getTransformNodeByName("shoulder reach").parent)throw Error("hands still attached to camera")
        press("KeyV");await next()
        if(climber.isEnabled())throw Error("body obstructs first person")
        if(helmet.isEnabled() || scene.getTransformNodeByName("shoulder reach").parent!==scene.activeCamera)throw Error("view reset")
        const mode=scene.getMaterialByName('mountain1')._floats.cinematic
        const pixels=await engine.readPixels(0,0,engine.getRenderWidth(),engine.getRenderHeight())
        const top=pixels.slice(Math.floor(pixels.length*.85/4)*4)
        let visible=0
        for (let i=0;i<top.length;i+=4) if (top[i+2]>8) visible++
        engine.stopRenderLoop()
        return {count,mode,sky:visible*4/top.length}
    }""")
    assert not errors, errors
    assert result["count"] > 0 and result["mode"] == 1 and result["sky"] > .4, result
    print("Passed stage", stage+1, result, flush=True)
    page.close()


if __name__ == "__main__":
    handler = partial(SimpleHTTPRequestHandler, directory=str(ROOT))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        backend = (["--enable-unsafe-webgpu", "--enable-features=Vulkan", "--use-vulkan=swiftshader"]
                   if os.getenv("TEST_WEBGPU") else ["--disable-webgpu"])
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),
            args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", *backend])
        for stage, z in [(3, 60), (1, 31), (7, 148), (0, 0)]:
            check(browser, f"http://127.0.0.1:{server.server_port}/everestclimb/", stage, z)
        browser.close()
        server.shutdown()
