"""Optional fixed-time browser render for review. No encoder is shipped with the gift."""
import base64
import os
from pathlib import Path
import shutil
import subprocess
import sys
from playwright.sync_api import sync_playwright

destination=Path('.screenshots/p34')
destination.mkdir(parents=True,exist_ok=True)
tools=Path(os.getenv('LOCALAPPDATA','.'))/'ms-playwright'
ffmpeg=os.getenv('FFMPEG_BIN') or shutil.which('ffmpeg') or next(tools.glob('ffmpeg-*/ffmpeg-win64.exe'))
with sync_playwright() as tool:
    browser=tool.chromium.launch(channel=os.getenv('LAB_BROWSER','msedge'),headless=True,
                                 args=['--enable-gpu','--force_high_performance_gpu'])
    page=browser.new_page(viewport={'width':1600,'height':900})
    page.goto(sys.argv[1]+'#qa-gpu')
    page.wait_for_function('window.lab!==undefined')
    assert page.evaluate('lab.backend')=='WebGPU'
    with subprocess.Popen([str(ffmpeg),'-hide_banner','-loglevel','error','-y',
            '-f','image2pipe','-framerate','30','-vcodec','mjpeg','-i','pipe:0',
            '-pix_fmt','yuv420p','-c:v','libvpx-vp9','-b:v','0','-crf','15',
            '-deadline','good','-cpu-used','4','-threads','6','-row-mt','1',
            str(destination/'winter.webm')],stdin=subprocess.PIPE) as recorder:
        for i in range(1056):
            jpeg=page.evaluate('''p=>{
                lab.seek(p);
                return document.querySelector("canvas").toDataURL("image/jpeg",.975).split(",")[1];
            }''',i/30)
            recorder.stdin.write(base64.b64decode(jpeg))
        recorder.stdin.close()
        assert recorder.wait()==0
    browser.close()
