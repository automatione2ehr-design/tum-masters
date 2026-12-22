"""Run with the same Playwright and CHROMIUM environment as scene.py."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
from threading import Thread
from playwright.sync_api import sync_playwright


def check(browser, url):
    page = browser.new_page(viewport={"width": 880, "height": 520})
    page.route("https://**/*", lambda r: r.abort())
    page.add_init_script("""window.values=[]
        new MutationObserver(changes=>{
            for(const {target} of changes)
                if(target.id==='track') values.push(Number(target.getAttribute('aria-valuenow')))
        }).observe(document,{subtree:true,attributes:true,attributeFilter:['aria-valuenow']})""")
    page.route("**/vendor/babylon.js", lambda r: r.abort(), times=1)
    page.goto(url, wait_until="domcontentloaded")
    page.locator('#retry').wait_for()
    assert page.locator('#track').is_visible()
    assert page.locator('#go').is_disabled()
    page.route("**/expedition.bin", lambda r: r.abort())
    for f in ("firn", "glacier", "gneiss"):
        page.route("**/"+f+".webp", lambda r: r.abort())
        page.route("**/"+f+".ktx2", lambda r: r.abort())
    page.locator('#retry').click()
    page.wait_for_url("**/*renderer=webgl*",timeout=15000)
    page.locator('#load').wait_for(state='hidden', timeout=100000)
    values = page.evaluate('values')
    assert len(set(values)) >= 8 and sorted(values)==values and values[-1]==100, values
    assert page.locator('#go').is_enabled()
    page.locator('#go').click()
    page.locator('#hud').wait_for()
    page.keyboard.press('v')
    page.wait_for_function("""BABYLON.Engine.LastCreatedScene.getTransformNodeByName('helmet').isEnabled()""")
    print('Passed retry, optional asset failure and startup progress',values)
    page.close()


if __name__ == '__main__':
    handler = partial(SimpleHTTPRequestHandler,directory=str(Path(__file__).resolve().parents[2]))
    with ThreadingHTTPServer(("127.0.0.1",0),handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),
            args=["--enable-unsafe-swiftshader","--use-angle=swiftshader","--disable-webgpu"])
        check(browser,f"http://127.0.0.1:{server.server_port}/everestclimb/")
        browser.close()
        server.shutdown()
