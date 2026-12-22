"""Run with CHROMIUM=/path/to/chrome python tests/bench.py. Optional ROOT, STAGES."""
from pathlib import Path
import os, time, json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

def bench(browser,url,stage,z):
    page=browser.new_page(viewport={'width':384,'height':216})
    errors=[]
    if os.getenv('FRAMES'):
        import base64
        page.on('console',lambda m:Path(os.environ['FRAMES'],f'{stage}.png').write_bytes(base64.b64decode(m.text.split(',')[1])) if m.text.startswith('FRAME') else None)
    page.on("pageerror",lambda exc:errors.append(str(exc)))
    page.on("console",lambda msg:errors.append(msg.text[:200]) if any(w in msg.text for w in ('Unable to compile','GL_INVALID','GPUValidationError')) else None)
    page.route("https://**/*",lambda r:r.abort())
    page.add_init_script("localStorage.setItem('everest-expedition-2',JSON.stringify({id:%d,z:%d,time:0}))"%(stage,z))
    t=time.monotonic()
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_function("!document.getElementById('go').disabled",timeout=95000)
    load=round(time.monotonic()-t,2)
    if os.getenv("FRAMES"): page.evaluate("window.captureFrame=true")
    result=page.evaluate("""async()=>{
     const scene=BABYLON.Engine.LastCreatedScene,e=scene.getEngine()
     const frame=()=>new Promise(r=>scene.onAfterRenderObservable.addOnce(()=>r()))
     const press=code=>window.dispatchEvent(new KeyboardEvent('keydown',{code}))
     document.getElementById('quality').click()
     document.getElementById('go').click()
     press('KeyV');press('Space');press('KeyW');press('ArrowRight')
     const flush=async()=>{await frame();await e.readPixels(0,0,1,1)}
     for(let i=0;i<5;i++)await flush()
     const ms=[],vertices=[]
     for(let i=0;i<5;i++){
      const t=performance.now();await flush()
      ms.push(Math.round(performance.now()-t));vertices.push(scene.getActiveIndices())
     }
     const med=a=>a.sort((a,b)=>a-b)[2]
     const out={frame:med(ms),indices:med(vertices),width:e.getRenderWidth(),rig:!!scene.getMeshByName('alpine climber')?.isEnabled()}
     if(window.captureFrame){
      await frame()
      const c=document.createElement('canvas')
      c.width=e.getRenderWidth();c.height=e.getRenderHeight()
      const bytes=await e.readPixels(0,0,c.width,c.height)
      const g=c.getContext('2d')
      g.putImageData(new ImageData(new Uint8ClampedArray(bytes.buffer),c.width,c.height),0,0)
      g.translate(0,c.height);g.scale(1,-1);g.drawImage(c,0,0)
      console.log('FRAME'+c.toDataURL())
     }
     e.stopRenderLoop();return out
    }""")
    print(json.dumps(dict(stage=stage,load=load,errors=errors,**result)),flush=True)
    page.close()
    assert not errors and result['rig']

if __name__=='__main__':
    root=os.getenv('ROOT',str(Path(__file__).resolve().parents[2]))
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=root)) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-webgpu'])
        for i in map(int,os.getenv('STAGES','03124567')):
            bench(browser,'http://127.0.0.1:%d/everestclimb/'%server.server_port,i,[0,31,68,60,43,52,42,148][i])
        browser.close()
        server.shutdown()
