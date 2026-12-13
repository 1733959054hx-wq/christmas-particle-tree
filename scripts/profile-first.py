"""Edge cold-open film timing. Run after check:gifts with the local signed service."""

import json
import sys
import time
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

out = Path(".screenshots/final/timing")
out.mkdir(exist_ok=True, parents=True)
init = """
window.capture={};
const issues=[];
document.addEventListener('visibilitychange',()=>issues.push(['visibility',performance.now(),document.visibilityState]));
for(const type of ['longtask','long-animation-frame']){
 if(PerformanceObserver.supportedEntryTypes.includes(type)){
  new PerformanceObserver(list=>{
   for (const e of list.getEntries()) issues.push([type,+e.startTime.toFixed(1),+e.duration.toFixed(1)]);
  }).observe({type});
 }
}

let builds=0,queue;
for(const [obj,name] of [[window.GPUDevice,'createRenderPipeline'],[window.GPUDevice,'createRenderPipelineAsync'],[window.WebGL2RenderingContext,'linkProgram']]){
 if(!obj)continue;
 const original=obj.prototype[name];
 obj.prototype[name]=function(...args){builds++;return original.apply(this,args)}
}
if(window.GPUQueue){
 const orig=GPUQueue.prototype.submit;
 GPUQueue.prototype.submit=function(...args){queue=this;return orig.apply(this,args)}
}
const frame=requestAnimationFrame.bind(window);
window.requestAnimationFrame=function(cb){
 return frame(now=>{
  const start=performance.now();
  cb(now);
  const rec=window.capture;
  if(!rec.active||now<=rec.prev)return;
  const delta=now-rec.prev;
  rec.prev=now;
  rec.t+=Math.min(delta,50);
  const row=[Math.round(rec.t),+(delta.toFixed(2)),+(performance.now()-start).toFixed(2),builds-rec.builds,null];
  rec.frames.push(row);
  if(delta>25) rec.late.push({t:row[0],now,start,end:performance.now(),hidden:document.hidden});
  if(queue && rec.frames.length%6===1){
    const mark=performance.now();
    queue.onSubmittedWorkDone().then(()=>row[4]=+(performance.now()-mark).toFixed(2));
  }
  if(!document.querySelector('#again').hidden)rec.active=false;
 });
};
window.addEventListener('click',e=>{
 if(!e.target.closest('#unwrap,#again'))return;
 const now=performance.now();
 issues.length=0;
 window.capture={active:true,issues,late:[],started:now,t:0,prev:now,builds,frames:[],backend:queue?'gpu':'gl'};
});
"""


def stats(frames, start, end):
    subset = [r for r in frames if start * 1000 <= r[0] < end * 1000]
    ms = sorted(r[1] for r in subset)
    queue = sorted(r[4] for r in subset if r[4] is not None)

    def pct(seq, p):
        return seq[int((len(seq) - 1) * p)] if seq else None

    return {
        "n": len(ms),
        "fps": round(len(ms) * 1000 / sum(ms), 2),
        "p95": pct(ms, 0.95),
        "p99": pct(ms, 0.99),
        "worst": ms[-1],
        "over25": sum(v > 25 for v in ms),
        "over50": sum(v > 50 for v in ms),
        "cpu95": pct(sorted(r[2] for r in subset), 0.95),
        "queue95": pct(queue, 0.95),
        "pipelines": max(r[3] for r in subset) - min(r[3] for r in subset),
    }


def run(pw, tag, config):
    backend, width, world, repeats = config.split("-")
    w = int(width)
    h = {2560: 1600, 1920: 1080, 844: 390}[w]
    url = Path(".lab-cache", world + ".link").read_text().strip()
    assert urlsplit(url).netloc == "127.0.0.1:5173"
    b = pw.chromium.launch(
        channel="msedge", headless=True, args=["--enable-gpu", "--force_high_performance_gpu"]
    )
    gpu = b.new_browser_cdp_session().send("SystemInfo.getInfo")["gpu"]["devices"][0]["deviceString"]
    page = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)[:150]))
    page.on("console", lambda m: errors.append(m.text[:150]) if m.type == "error" else None)
    if backend == "gl":
        page.add_init_script("Object.defineProperty(navigator,'gpu',{value:undefined})")
    page.add_init_script(init)
    start = time.monotonic()
    page.goto(url)
    page.wait_for_selector("#unwrap", timeout=45000)
    page.wait_for_function("document.querySelector('#status').hidden")
    ready = round(time.monotonic() - start, 2)
    actual = page.evaluate(
        "()=>{const c=document.querySelector('body>canvas:not(#comet)');return [c.width,c.height]}"
    )
    print(tag, config, gpu, actual, ready, flush=True)
    for i in range(int(repeats)):
        page.click("#again" if i else "#unwrap")
        page.wait_for_function("capture.frames?.length>200&&!capture.active", polling=150, timeout=95000)
        rec = page.evaluate("capture")
        assert rec["backend"] == backend and not errors, (rec["backend"], errors)
        frames = rec["frames"]
        rec.update(
            ready=ready,
            browser=b.version,
            gpu=gpu,
            viewport=[w, h],
            canvas=actual,
            columns=["filmMs", "intervalMs", "callbackMs", "newPipelines", "queueSampleMs"],
        )
        rec["stats"] = {
            k: stats(frames, a, z)
            for k, a, z in [
                ("film", 0, 55),
                ("flight", 19.45, 27.9),
                ("exit", 27.9, 33.1),
                ("move", 33.1, 38.28),
                ("ink", 37.2, 39.2),
                ("write", 38.2, 48),
                ("finale", 48, 52),
            ]
        }
        path = out / (tag + "-" + backend + "-" + width + "-" + world + "-" + str(i + 1) + ".json")
        path.write_text(json.dumps(rec, separators=(",", ":")))
        print(
            path.name,
            *[k + ":" + str(rec["stats"][k]) for k in ["film", "exit", "move", "ink"]],
            sep="\n",
            flush=True,
        )
    b.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        for arg in sys.argv[2:]:
            run(pw, sys.argv[1], arg)
