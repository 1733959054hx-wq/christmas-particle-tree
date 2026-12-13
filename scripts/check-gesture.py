"""Development camera test with a simulated video device. Requires npm run lab."""

import json
from pathlib import Path

from playwright.sync_api import sync_playwright

out = Path(".screenshots/p5")
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(
        channel="msedge",
        headless=True,
        args=[
            "--enable-gpu",
            "--force_high_performance_gpu",
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
        ],
    )
    page = b.new_page(viewport={"width": 1190, "height": 670})
    errors = []
    page.on(
        "console",
        lambda m: print(m.type, m.text[:260], flush=True) if m.type in ["error", "warning"] else None,
    )
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("http://127.0.0.1:5177/?film&song=we-wish#qa")
    page.wait_for_function("window.cinema!==undefined", timeout=28000)
    page.click("#camera")
    page.wait_for_function('cinema.stats().mode!=="loading"', timeout=30000)
    print(page.evaluate("cinema.stats()"), flush=True)
    assert page.evaluate("cinema.stats().mode") == "ready"
    page.click("#unwrap")
    page.wait_for_function("cinema.stats().t>=18.30", timeout=42000)
    page.wait_for_timeout(1140)
    r = page.evaluate("cinema.stats()")
    print(r, flush=True)
    assert not r["answer"] and r["mode"] == "ready" and "summon" not in r["cues"]
    # The local tracker really ran on a synthetic video stream. Only replace its
    # landmark output here to exercise classification, timing, and camera exit.
    page.evaluate("""async()=>{
    const path=performance.getEntriesByType('resource').find(e=>e.name.includes('/vision/handTracker.ts')).name;
    const {LocalHandTracker}=await import(path);
    const points=Array.from({length:21},()=>({x:.5,y:.7,z:0}));
    points[9].y=.54;points[4]={x:.41,y:.45,z:0};points[8]={x:.45,y:.436,z:0};
    for(const k of [10,14,18]){points[k].y=.524;points[k+2].y=.569}
    LocalHandTracker.prototype.detect=()=>[points]
 }""")
    page.wait_for_function("cinema.stats().progress>.21")
    page.screenshot(path=out / "charge.png")
    page.wait_for_function("cinema.stats().answer==='heart'", timeout=4500)
    page.wait_for_timeout(360)
    page.screenshot(path=out / "gesture.png")
    assert page.evaluate("document.querySelector('video').srcObject===null")
    released = page.evaluate("cinema.stats()")
    assert released["mode"] == "off" and released["cues"].count("summon") == 1
    print(released, errors, flush=True)
    assert not errors
    (out / "gesture.json").write_text(
        json.dumps(
            {
                "held": r,
                "released": released,
                "camera": "simulated device + real local model, then synthetic landmarks",
            },
            indent=2,
        )
    )
    b.close()
