"""Capture the actual letter framing and check both renderers with npm run lab."""

import json
from pathlib import Path

from playwright.sync_api import sync_playwright

out = Path(".screenshots/final")
out.mkdir(parents=True, exist_ok=True)
report = {}


def capture(b, backend, k):
    p = b.new_page(viewport={"width": 1600, "height": 900})
    errors = []
    p.on("pageerror", lambda err: errors.append(str(err)[:180]))
    p.on("console", lambda m: errors.append(m.text[:160]) if m.type == "error" else None)
    p.on("response", lambda r: errors.append([r.status, r.url[:100]]) if r.status >= 400 else None)
    p.goto("http://127.0.0.1:5177/?film&world=" + k + ("&webgl" if backend == "WebGL 2" else "") + "#qa")
    try:
        p.wait_for_function("window.cinema!==undefined", timeout=36000)
        assert p.evaluate("cinema.stats().backend") == backend
        assert p.evaluate("cinema.stats().world") == k
        p.add_style_tag(content="#instruments,#again,#world,#beckon{display:none!important}")

        def seek(t):
            p.evaluate("t=>cinema.seek(t)", t)
            p.wait_for_timeout(230)

        prefix = ("gpu" if backend == "WebGPU" else "gl") + "-" + k
        for label, t in [("open", 0), ("flight", 23.3), ("reveal", 33.42), ("wish", 49.98), ("letter", 52.4)]:
            seek(t)
            if label in ["reveal", "letter"] or k == "duet" and label == "flight":
                p.screenshot(path=out / (prefix + "-" + label + ".png"))
            if backend == "WebGPU" and label in ["open", "flight", "wish"]:
                p.screenshot(path=out / (k + "-" + label + ".png"))
        if backend == "WebGPU":
            p.add_style_tag(content="#proof,#screening,#comet{display:none!important}")
            p.screenshot(path=Path("studio/stills") / ("letter-" + k + ".jpg"), quality=95)
        assert not errors, errors
        report[prefix] = {"backend": backend, "world": k, "errors": errors}
        print(prefix, "OK", flush=True)
    finally:
        if errors:
            print(errors, flush=True)
        p.close()


with sync_playwright() as pw:
    b = pw.chromium.launch(
        channel="msedge", headless=True, args=["--enable-gpu", "--force_high_performance_gpu"]
    )
    for backend in ["WebGPU", "WebGL 2"]:
        for k in ["duet", "lake", "hearth"]:
            capture(b, backend, k)
    b.close()
(out / "endings.json").write_text(json.dumps(report, indent=2))
