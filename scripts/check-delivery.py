"""Exercise npm start in Edge. Only tests loopback links created by the local maker."""

import json
import os
import sys
import time
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright

out = Path(".screenshots/final")
out.mkdir(parents=True, exist_ok=True)
base = "http://127.0.0.1:5173/"
maker_url = "http://127.0.0.1:5175/"
message = "愿今夜的星光，照亮你回家的那条小路。推开门时，恰好炉火正暖，热可可正甜。愿你藏在心里的每个心愿，都慢慢实现。圣诞快乐呀，愿你岁岁平安，常有欢喜。"
samples = [
    ("duet", "Danny", "silent-night", "handwriting", "gold", 1920, 1080, "webgpu"),
    ("lake", "星辰", "we-wish", "romantic", "ice", 844, 390, "webgl2"),
    ("hearth", "Danny", "jingle-bells", "luxury", "pink", 1440, 810, "webgpu"),
]
watch = """
window.backend='';
const original=HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext=function(k,...args){
 const c=original.call(this,k,...args);
 if(c&&['webgl2','webgpu'].includes(k))window.backend=k;
 return c;
};
const connect=AudioNode.prototype.connect;
AudioNode.prototype.connect=function(dest,...args){
 const r=connect.call(this,dest,...args);
 if(dest===this.context.destination&&!window.checked){
   window.checked=true;
   const a=this.context.createAnalyser();
   connect.call(this,a);
   const d=new Float32Array(a.fftSize);
   window.intervals=[]; window.levels=[]; window.slowFrames=[];
   // Record the audio stream independently of animation frames so a long
   // frame cannot be mistaken for a missing second in the soundtrack.
   const ctx=this.context, tap=ctx.createMediaStreamDestination();
   connect.call(this,tap);
   const rec=new MediaRecorder(tap.stream,{mimeType:'audio/webm;codecs=opus'});
   const parts=[];
   rec.ondataavailable=e=>parts.push(e.data);
   rec.start(500);
   window.audioTrace=async()=>{
     await new Promise(resolve=>{rec.onstop=resolve;rec.stop()});
     const buffer=await ctx.decodeAudioData(await new Blob(parts).arrayBuffer());
     const peaks=Array(51).fill(0);
     for(let channel=0;channel<buffer.numberOfChannels;channel++){
       const signal=buffer.getChannelData(channel);
       for(let i=0;i<Math.min(signal.length,51*buffer.sampleRate);i++){
         const n=Math.floor(i/buffer.sampleRate);
         peaks[n]=Math.max(peaks[n],Math.abs(signal[i]));
       }
     }
     return {audioDuration:buffer.duration,recordedSeconds:peaks.filter(x=>x>.0001).length,weakestPeak:Math.min(...peaks)};
   };
   let begin=0,previous=0;
   function tick(now){
     if(!begin)begin=now;
     if(previous) intervals.push(now-previous);
     if(previous && now-previous>100) slowFrames.push({at:(now-begin)/1000,ms:now-previous});
     previous=now;
     a.getFloatTimeDomainData(d);
     const n=Math.floor((now-begin)/1000);
     levels[n]=Math.max(levels[n]||0,Math.sqrt(d.reduce((z,x)=>z+x*x,0)/d.length));
     if(document.querySelector('#again').hidden)requestAnimationFrame(tick);
   }
   requestAnimationFrame(tick);
 }
 return r;
};
"""


def issue(studio, world, name, song, font, color):
    studio.locator("#recipient").fill(name)
    assert not studio.is_visible("#delivery")
    studio.locator("#message").fill(message)
    studio.locator("#sender").fill("星夜圣诞树")
    studio.select_option("#song", song)
    for field, choice in [("world", world), ("letterFont", font), ("letterColor", color)]:
        studio.locator(f'label:has(input[name="{field}"][value="{choice}"])').click()
        assert studio.locator(f'input[name="{field}"][value="{choice}"]').is_checked()
    studio.click("#local-address")
    assert studio.input_value("#page") == base
    assert studio.get_attribute("#view", "src") == "/stills/letter-" + world + ".jpg"
    studio.locator("#view").evaluate("img=>img.decode()")
    studio.click("#expand")
    assert studio.is_visible("dialog .frame") and studio.text_content("#preview-message") == message
    studio.keyboard.press("Escape")
    studio.wait_for_selector(".preview-area > .frame")
    studio.click("button[type=submit]")
    studio.wait_for_selector("#delivery", timeout=5000)
    url = studio.input_value("#link")
    assert url.startswith(base + "?g=") and studio.get_attribute("#open", "href") == url
    assert set(parse_qs(urlsplit(url).query)) == {"g", "sig"} and not urlsplit(url).fragment
    Path(".lab-cache", world + ".link").write_text(url)
    return url


def verify_credits(page, world):
    def chrome():
        return page.evaluate("""()=>({
            hidden:document.getElementById('screening').classList.contains('immersive'),
            opacity:['#world','#again','#instruments'].map(id=>+getComputedStyle(document.querySelector(id)).opacity),
            cursor:getComputedStyle(document.querySelector('body>canvas:not(#comet)')).cursor
        })""")

    def awake():
        page.wait_for_timeout(135)
        visible = chrome()
        assert not visible["hidden"] and min(visible["opacity"]) > 0.7 and visible["cursor"] != "none", (
            visible
        )

    def asleep():
        page.wait_for_function(
            "document.getElementById('screening').classList.contains('immersive')", timeout=5500
        )
        page.wait_for_timeout(630)
        hidden = chrome()
        assert hidden["hidden"] and max(hidden["opacity"]) == 0 and hidden["cursor"] == "none", hidden

    awake()
    page.wait_for_timeout(2300)
    awake()
    asleep()
    page.screenshot(path=out / (world + "-clean.png"))
    if world == "lake":
        # A tap where the now invisible replay button used to be must only wake the UI.
        rect = page.locator("#again").bounding_box()
        page.touchscreen.tap(rect["x"] + rect["width"] / 2, rect["y"] + rect["height"] / 2)
        awake()
        assert page.is_visible("#again")
    elif world == "duet":
        page.mouse.move(12, 80)
        awake()
        page.hover("#again")
        page.wait_for_timeout(3400)
        awake()
        page.mouse.move(12, 80)
        page.focus("#volume")
        page.wait_for_timeout(3400)
        awake()
        page.locator("#volume").blur()
        asleep()
        page.mouse.click(12, 80)
        awake()
    else:
        page.keyboard.press("Tab")
        awake()
        assert page.evaluate("document.activeElement.tagName==='BUTTON'")


def verify(world, name, song, font, color, w, h, backend):
    errors = []
    ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=w < 900, device_scale_factor=1)
    ctx.add_init_script(watch)
    if backend == "webgl2":
        ctx.add_init_script("Object.defineProperty(navigator,'gpu',{value:undefined});")
    p = ctx.new_page()
    p.on("pageerror", lambda e: errors.append(str(e)[:150]))
    p.on(
        "response",
        lambda res: errors.append([urlsplit(res.url).path, res.status]) if res.status >= 400 else None,
    )
    p.on("console", lambda m: errors.append(m.text.split("?")[0][:120]) if m.type == "error" else None)
    url = issue(studio, world, name, song, font, color)
    if world == "duet":
        statuses = {}
        for label, path in [
            ("bare", base),
            ("wrong", url.replace("?g=", "?g=x")),
            ("extra", url + "&world=lake"),
            ("studio", base + "studio/"),
            ("signer", base + "api/sign-gift"),
            ("model", base + "scenes/crown.glb"),
        ]:
            statuses[label] = ctx.request.get(path).status
            assert statuses[label] == 403, statuses
        report["access"] = statuses
        assert (
            ctx.request.post(maker_url + "api/sign-gift", headers={"Origin": base[:-1]}, data={}).status
            == 403
        )
        studio.screenshot(path=out / "maker.png", full_page=True)
    start = time.monotonic()
    response = p.goto(url, wait_until="domcontentloaded")
    assert response.status == 200
    p.wait_for_selector("#unwrap", timeout=38000)
    p.wait_for_function("document.querySelector('#status').hidden", timeout=15000)
    assert p.get_attribute("#screening", "data-world") == world
    assert p.get_attribute("#proof", "data-face") == font
    assert p.text_content("#proof p") == message and name in p.text_content("#proof h2")
    assert p.evaluate("!window.cinema && !window.lab")
    assert p.evaluate("window.backend") == backend, p.evaluate("window.backend")
    assert (
        ctx.request.get(base + "studio/").status == 403
        and ctx.request.get(base + "scenes/crown.glb").status == 200
    )
    stats = p.evaluate(
        """()=>{const a=performance.getEntriesByType('resource');return {requests:a.length,encoded:a.reduce((n,e)=>n+e.encodedBodySize,0),decoded:a.reduce((n,e)=>n+e.decodedBodySize,0),thirdParty:a.filter(e=>e.name.startsWith('http')&&!e.name.startsWith(location.origin+'/')).length,hand:a.some(e=>e.name.includes('/mediapipe/'))}}"""
    )
    assert not stats["hand"] and not stats["thirdParty"]
    state = report[world] = {
        "backend": backend,
        "viewport": [w, h],
        "song": song,
        "font": font,
        "color": color,
        "first": stats,
        "ready_s": round(time.monotonic() - start, 2),
        "errors": errors,
    }
    print(world, "ready", state, flush=True)
    assert p.locator("#unwrap").evaluate("el=>getComputedStyle(el).backgroundColor==='rgba(0, 0, 0, 0)'")
    p.screenshot(path=out / (world + "-start.png"))
    p.mouse.move(9, 25)
    start = time.monotonic()
    if w < 900:
        p.tap("#unwrap")
    else:
        p.click("#unwrap")
    p.wait_for_selector("#beckon", timeout=31000)
    if world == "lake":
        p.tap("#beckon")
    if world == "hearth":
        p.click("#beckon")
    p.wait_for_selector("#again", timeout=64000)
    duration = round(time.monotonic() - start, 2)
    state["seconds"] = duration
    state.update(
        p.evaluate(
            """()=>{let a=intervals.slice().sort((x,y)=>x-y);return {slowFrames,fps:+(1e3*a.length/a.reduce((n,v)=>n+v,0)).toFixed(2),p95:a[Math.floor(a.length*.95)],worst:Math.max(...a),audioSeconds:levels.slice(0,51).filter(x=>x>.0001).length}}"""
        )
    )
    state.update(p.evaluate("audioTrace()"))
    print(world, "recording", state["recordedSeconds"], state["slowFrames"][:4], flush=True)
    print(world, "replay", duration, state["fps"], state["audioSeconds"], errors, flush=True)
    assert state["recordedSeconds"] == state["audioSeconds"] == 51
    assert state["worst"] < 500, state["slowFrames"]
    assert p.locator("#again").evaluate("el=>getComputedStyle(el).backgroundColor==='rgba(0, 0, 0, 0)'")
    assert p.evaluate(
        """[...document.querySelector('#proof').children].every(el=>{const r=new Range();r.selectNodeContents(el);let b=r.getBoundingClientRect();return el.style.clipPath==='none' && b.left>=innerWidth*.5 && b.right<=innerWidth && b.bottom<=innerHeight})"""
    )
    p.screenshot(path=out / (world + "-end.png"))
    verify_credits(p, world)
    state["immersive"] = True
    # Exercise each directed pair across the three premieres, with a non-default
    # destination still active when replay is requested.
    choices = p.locator("#world button")
    assert choices.all_text_contents() == ["玻璃球特写", "冰湖极光", "炉火木屋"]

    def selected():
        return p.locator("#world [aria-pressed=true]").get_attribute("data-view")

    assert selected() == world
    assert choices.evaluate_all(
        "buttons=>buttons.every(b=>{const r=b.getBoundingClientRect();return r.x>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})"
    )
    state["visits"] = []
    first, second = [target for target in ["duet", "lake", "hearth"] if target != world]
    for i, target in enumerate([first, second, world, second, first, world, first]):
        button = p.locator(f'#world button[data-view="{target}"]')
        if w < 900:
            button.tap()
        else:
            button.click()
        p.wait_for_function("document.querySelector('#proof').style.opacity==='0'")
        p.wait_for_selector("#again", timeout=14500)
        assert selected() == target
        assert p.text_content("#proof p") == message and p.evaluate(
            "document.querySelector('#proof').style.opacity==='1'"
        )
        state["visits"].append(target)
        if i < 2:
            p.screenshot(path=out / (world + ("-visit.png" if i == 0 else "-other.png")))
    p.click("#again")
    p.wait_for_selector("#pause")
    assert not p.is_visible("#proof") or p.evaluate('document.querySelector("#proof").style.opacity==="0"')
    p.click("#pause")
    p.click("#volume")
    assert p.get_attribute("#volume", "aria-label") == "开启声音"
    assert not errors, errors
    state["crossed"] = state["replay"] = True
    ctx.close()


report = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(
        channel=os.getenv("LAB_BROWSER", "msedge"),
        headless=True,
        args=["--enable-gpu", "--force_high_performance_gpu"],
    )
    report["browser"] = b.version
    report["gpu"] = b.new_browser_cdp_session().send("SystemInfo.getInfo")["gpu"]["devices"][0][
        "deviceString"
    ]
    studio = b.new_page(viewport={"width": 1440, "height": 960})
    studio.goto(maker_url)
    studio.wait_for_function("[...document.images].every(img=>img.complete && img.naturalWidth>0)")
    studio.screenshot(path=out / "studio.png", full_page=True)
    studio.click("#audition")
    assert studio.text_content("#audition") == "停止"
    studio.click("#audition")
    try:
        for item in samples:
            if len(sys.argv) == 1 or item[0] in sys.argv:
                verify(*item)
    finally:
        (out / ("release.json" if len(sys.argv) == 1 else "partial.json")).write_text(
            json.dumps(report, indent=2)
        )
        b.close()
