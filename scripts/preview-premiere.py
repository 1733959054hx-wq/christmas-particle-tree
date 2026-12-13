"""Render the P5 signed browser path frame by frame, including the DOM letter.
Use the most recent uninterrupted WebGPU audio take from check-premiere.py.
"""

import json
import os
import subprocess
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

out = Path(".screenshots/p5")
take = out / "acceptance"
report = json.loads((take / "report.json").read_text())["gpu"]
audio = take / "gpu-mix.webm"
assert not report["errors"] and report["answer"] == "auto" and audio.is_file()
assert len(report["cues"]) == 22 and min(report["audio_peaks"]) > 0.0001
fps = 30
with sync_playwright() as api:
    browser = api.chromium.launch(
        channel=os.getenv("LAB_BROWSER", "msedge"),
        headless=True,
        args=["--enable-gpu", "--force_high_performance_gpu"],
    )
    page = browser.new_page(viewport={"width": 1920, "height": 1080})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(sys.argv[1] + "#qa-film-gpu")
    page.wait_for_function("window.cinema!==undefined", timeout=35000)
    assert page.evaluate("cinema.stats().backend") == "WebGPU"
    page.add_style_tag(content="#instruments,#unwrap,#again,#beckon{display:none!important}")
    page.evaluate("cinema.seek(0)")
    page.wait_for_timeout(300)
    args = [
        os.getenv("FFMPEG_BIN", "ffmpeg"),
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-f",
        "image2pipe",
        "-framerate",
        str(fps),
        "-vcodec",
        "mjpeg",
        "-i",
        "pipe:0",
        "-i",
        str(audio),
        "-map",
        "0:v:0",
        "-map",
        "1:a:0",
        "-pix_fmt",
        "yuv420p",
        "-c:v",
        "libx264",
        "-crf",
        "16",
        "-preset",
        "veryfast",
        "-threads",
        "6",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-af",
        "afade=t=out:st=50.3:d=0.7",
        "-t",
        "51",
        "-movflags",
        "+faststart",
        str(out / "Christmas.mp4"),
    ]
    start = time.perf_counter()
    with subprocess.Popen(args, stdin=subprocess.PIPE) as film:
        for i in range(fps * 51):
            page.evaluate("t=>cinema.seek(t)", i / fps)
            film.stdin.write(page.screenshot(type="jpeg", quality=97, timeout=15000))
            if i % (fps * 3) == 0:
                print(f"{i // fps}/51s at {time.perf_counter() - start:.1f}s", flush=True)
            assert not errors, errors
        film.stdin.close()
        assert film.wait() == 0
    browser.close()
print("Premiere exported", out / "Christmas.mp4")
