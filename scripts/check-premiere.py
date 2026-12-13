"""Signed P5 browser acceptance. Only the page's own Web Audio output is sampled."""

import base64
import json
import os
import sys
from pathlib import Path

import numpy as np
from playwright.sync_api import sync_playwright

out = Path(".screenshots/p5/acceptance")
out.mkdir(parents=True, exist_ok=True)
full = "--stills" not in sys.argv
report = {}
record_audio = """
const connect=AudioNode.prototype.connect;
AudioNode.prototype.connect=function(dest,...rest){
  const line=connect.call(this,dest,...rest);
  if(dest===this.context.destination && !window.take){
    const tap=this.context.createMediaStreamDestination();
    connect.call(this,tap);
    const analyser=this.context.createAnalyser();
    connect.call(this,analyser);
    const data=new Float32Array(analyser.fftSize);
    const chunks=[];
    const rec=new MediaRecorder(tap.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192000});
    rec.ondataavailable=e=>chunks.push(e.data);
    rec.start(500);
    const samples=[],frames=[];
    let prev=performance.now();
    function tick(now){
      samples.push(cinema.stats().t);
      analyser.getFloatTimeDomainData(data);
      frames.push([now-prev,Math.sqrt(data.reduce((acc,v)=>acc+v*v,0)/data.length)]);
      prev=now;
      if(rec.state==='recording')requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
    window.take=async()=>{
      const done=new Promise(ok=>rec.onstop=ok);
      rec.stop();await done;
      const reader=new FileReader();
      const bytes=new Promise(ok=>reader.onload=()=>ok(reader.result));
      reader.readAsDataURL(new Blob(chunks));
      return {audio:(await bytes).split(',')[1],frames,samples};
    };
  }
  return line;
};
"""
shots = {
    "gift": 0,
    "open": 0.83,
    "ascent": 1.67,
    "lake": 6.75,
    "breath": 13.67,
    "summon": 18.76,
    "flight": 23.93,
    "ornament": 31.42,
    "room": 33.63,
    "writing": 39.22,
    "body": 44.31,
    "finale": 50.1,
    "letter": 53,
}
expected = [
    "unbox",
    "arrival",
    "fall",
    "land",
    "grow",
    "crest",
    "breath",
    "summon",
    "sleigh",
    "sleigh",
    "sleigh",
    "crystal",
    "hearth",
    "quill",
    "ink",
    "seal",
] + ["firework"] * 6


def verify(page, mode):
    errors = []
    warnings = []
    requests = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def log(m):
        if m.type == "error":
            errors.append(m.text[:480])
        if m.type == "warning" and m.text[:210] not in warnings:
            warnings.append(m.text[:210])

    page.on("console", log)

    def loaded(response):
        name = response.url.split("?")[0].split("/")[-1]
        requests.append(response.url.split("?")[0])
        if response.status >= 400:
            errors.append([name, response.status])

    page.on("response", loaded)
    state = report[mode] = {"errors": errors, "warnings": warnings}
    if full:
        page.add_init_script(record_audio)
    page.goto(sys.argv[1] + "#qa-film-" + mode)
    page.wait_for_function("window.cinema!==undefined", timeout=35000)
    state["backend"] = page.evaluate("cinema.stats().backend")
    assert state["backend"] == ("WebGPU" if mode == "gpu" else "WebGL 2")
    assert page.text_content("#dedication span") == "For Danny"
    assert len(page.text_content("#proof p")) == 72
    assert page.evaluate("cinema.stats().song") == "silent-night"
    assert not any("/mediapipe/" in url for url in requests)
    if full:
        page.locator("#unwrap").click()
        page.mouse.move(5, 75)
        page.wait_for_function("cinema.stats().t>2", timeout=10000)
        assert page.evaluate("cinema.stats().audio") == "running"
        assert not page.is_visible("#unwrap")
        if mode == "webgl":
            page.wait_for_function("cinema.stats().t>15.7", timeout=25000)
            page.locator("#beckon").click()
            page.mouse.move(6, 80)
        page.wait_for_function("cinema.stats().t>52.1", timeout=82000)
        take = page.evaluate("take()")
        (out / (mode + "-mix.webm")).write_bytes(base64.b64decode(take["audio"]))
        final = page.evaluate("cinema.stats()")
        assert final["answer"] == ("tap" if mode == "webgl" else "auto")
        assert final["cues"] == expected, final
        assert page.is_visible("#again")
        assert page.evaluate(
            'Array.from(document.querySelector("#proof").children).every(e=>e.style.clipPath==="none")'
        )
        assert page.evaluate('document.querySelector("video").srcObject===null')
        samples = np.array(take["samples"])
        dt, rms = np.array(take["frames"]).T
        state["performance"] = {
            "seconds": float(round(float(dt.sum() / 1000), 3)),
            "fps": round(float(1000 / dt.mean()), 2),
            "p95": round(float(np.percentile(dt, 95)), 2),
            "worst": round(float(dt.max()), 2),
            "long_frames_s": samples[dt > 40].round(3).tolist(),
        }
        state["audio_peaks"] = [
            round(float(rms[(samples >= s) & (samples < s + 1)].max()), 5) for s in range(51)
        ]
        assert min(state["audio_peaks"]) > 0.0001, state["audio_peaks"]
        state.update(cues=final["cues"], answer=final["answer"])
        print(mode, state["performance"], "min peak", min(state["audio_peaks"]), flush=True)
        page.locator("#again").click()
        page.wait_for_function("cinema.stats().t>0.25 && cinema.stats().t<2")
        assert page.evaluate("cinema.stats().cues[0]") == "unbox"
        page.locator("#pause").click()
        value = page.evaluate("cinema.stats().t")
        page.wait_for_timeout(270)
        assert page.evaluate("cinema.stats().t") == value
        page.locator("#volume").click()
        page.locator("#pause").click()
        page.wait_for_function("cinema.stats().muted && cinema.stats().t>" + str(value + 0.08))
        page.locator("#volume").click()
        assert not page.evaluate("cinema.stats().muted")
    page.mouse.move(10, 91)
    # Freeze CSS fades too, so small-screen stills match a settled frame.
    page.add_style_tag(content="#instruments {transition: none !important}")

    def shot(name, t):
        page.evaluate("t=>cinema.seek(t)", t)
        page.wait_for_timeout(430)
        page.screenshot(path=out / (mode + "-" + name + ".png"))

    for label, t in shots.items():
        shot(label, t)
    if "--4k" in sys.argv:
        page.set_viewport_size({"width": 3840, "height": 2160})
        for label in ["gift", "open", "summon", "flight", "writing", "finale"]:
            shot(label + "-4k", shots[label])
    page.set_viewport_size({"width": 844, "height": 390})
    for k in ("gift", "body", "finale"):
        shot(k + "-mobile", shots[k])
    assert page.evaluate("""[...document.querySelector("#proof").children].every(el=>{
      const r=new Range();r.selectNodeContents(el);
      const b=r.getBoundingClientRect();return b.left>=innerWidth*.5&&b.right<innerWidth&&b.bottom<innerHeight;
    })""")
    state.update(stills=len(shots), mobile_viewport="844x390")
    print(mode, "browser", warnings, errors[:3], flush=True)
    assert not errors, errors[:3]


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        channel=os.getenv("LAB_BROWSER", "msedge"),
        headless=True,
        args=["--enable-gpu", "--force_high_performance_gpu"],
    )
    info = browser.new_browser_cdp_session().send("SystemInfo.getInfo")["gpu"]
    report.update(browser=browser.version, device=info["devices"][0]["deviceString"])
    try:
        for mode in ["gpu", "webgl"]:
            tab = browser.new_page(viewport={"width": 1920, "height": 1080})
            verify(tab, mode)
            tab.close()
    finally:
        (out / ("report.json" if full else "stills.json")).write_text(json.dumps(report, indent=2))
        browser.close()
