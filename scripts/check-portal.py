"""Real browser optical regression. Run via npm run lab:check with Python Playwright, Pillow, numpy."""
from io import BytesIO
import json
import os
from pathlib import Path
import sys
import time
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

out=Path('.screenshots/p34/acceptance')
out.mkdir(parents=True,exist_ok=True)
quick='--quick' in sys.argv
playback='--playback' in sys.argv
report={}

def capture(page,name,**state):
    projected=page.evaluate('options=>lab.set(options)',state)
    page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))')
    data=page.screenshot(path=out/(name+'.png'))
    return np.asarray(Image.open(BytesIO(data)).convert('RGB')),projected

def register(image,predicted):
    h,w,_=image.shape
    errors=[]
    for i,pair in enumerate(predicted):
        for u,v in pair:
            cx,cy=u*w,v*h
            dx,dy=round(cx),round(cy)
            pad=round(h*(.051 if i==3 else .024))
            if not (pad<dx<w-pad and pad<dy<h-pad):
                continue
            patch=image[dy-pad:dy+pad,dx-pad:dx+pad,:].astype(float)
            if i==3:
                mask=patch.min(axis=2)>110
            else:
                mask=(patch[:,:,i]-np.max(np.delete(patch,i,axis=2),axis=2))>90
            y,x=np.where(mask)
            assert x.size>4, ('missing star',i,cx,cy)
            residual=np.hypot(x.mean()+dx-pad+.5-cx,y.mean()+dy-pad+.5-cy)
            errors.append(round(float(residual),3))
    red,green,blue=image.transpose(2,0,1)
    assert not ((red>180)&(blue>180)&(green<80)).any(), 'clip plane leaked'
    assert errors and max(errors)<=1.0,errors
    return errors

def measure(page,sign,rate):
    page.evaluate('args=>lab.play(...args)',[sign,rate])
    page.wait_for_function('lab.stats().direction===0',timeout=45000)
    page.evaluate('lab.stop()')
    result=page.evaluate('lab.stats()')
    assert result['at']==(1 if sign>0 else 0),(sign,rate,result['at'],len(result['frames']))
    ticks=np.array(result['frames'])
    assert ticks.size>30 and np.isfinite(ticks).all()
    return dict(frames=int(ticks.size),seconds=round(ticks.sum()/1000,3),
        fps=round(1000/ticks.mean(),1),p95_ms=round(np.percentile(ticks,95),2),
        worst_ms=round(float(ticks.max()),2))

chapters=[('impact',3.6),('birth',6.28),('breath',10.53),('sleigh',20.83)]

def check_letters(page):
    # Use the actual shaped glyph bounds in the production font families.
    checks=0
    for font in ('handwriting','romantic','vintage','luxury','expressive'):
        for color in ('gold','ice','pink','silver'):
            page.evaluate('args=>lab.showProof(...args)',[font,color,True])
            bounds=page.evaluate('''async()=>{
              const sheet=document.getElementById("proof")
              await document.fonts.ready
              const normalize=s=>s.trim().replaceAll('"','').replaceAll("'","")
              const faces=getComputedStyle(sheet).fontFamily.split(',').slice(0,2).map(normalize)
              const loaded=new Set(Array.from(document.fonts).filter(f=>f.status==='loaded')
                                  .map(f=>normalize(f.family)))
              if(!faces.every(f=>loaded.has(f))) throw Error("Missing fonts: "+faces.join(', '))
              const lines=Array.from(sheet.children)
              const fit=lines.every(el=>{
                const r=document.createRange()
                r.selectNodeContents(el)
                const b=r.getBoundingClientRect()
                return b.left>=innerWidth*.50 && b.right<=innerWidth*.98 &&
                       b.top>=innerHeight*.04 && b.bottom<=innerHeight*.96
              })
              return [fit,lines[2].textContent.length,lines[1].textContent.length,
                      lines[3].textContent.length,sheet.dataset.face,sheet.style.opacity]
            }''')
            assert bounds==[True,72,16,17,font,'1'],(font,color,bounds)
            checks+=1
    page.evaluate('lab.showProof()')
    return checks

def measure_cut(page):
    page.evaluate('lab.replay()')
    page.wait_for_function('!lab.stats().playing',timeout=95000)
    page.evaluate('lab.stop()')
    result=page.evaluate('lab.stats()')
    ticks=np.array(result['frames'])
    assert result['at']==1 and result['playhead']>=35 and ticks.size>500
    return dict(seconds=round(ticks.sum()/1000,3),fps=round(1000/ticks.mean(),1),
        p95_ms=round(np.percentile(ticks,95),2),worst_ms=round(float(ticks.max()),2),
        worst_at_s=round(float(ticks[:ticks.argmax()].sum()/1000),3),
        over33ms_at_s=(np.cumsum(ticks)[ticks>33.4]/1000).round(3).tolist())

def verify(page,mode):
    prefix=mode+'-'
    log=report[mode]={}
    errors=[]
    warnings=[]
    loaded={}
    def response(r):
        path=r.url.split('?')[0].split('/')[-1]
        if r.status>=400:
            errors.append([path,r.status])
        elif path.endswith(('.glb','.ktx2','.wasm','cabin-light.png')):
            loaded[path]=r.headers.get('content-type')
    def console(msg):
        if msg.type=='error':
            errors.append(msg.text[:500])
        elif msg.type=='warning' and msg.text[:300] not in warnings:
            warnings.append(msg.text[:300])
    page.on('console',console)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',response)
    start=time.monotonic()
    page.goto(sys.argv[1]+'#qa-'+mode)
    try:
        page.wait_for_function('window.lab!==undefined',timeout=25000)
    except Exception:
        print(errors,warnings)
        raise
    log['ready_ms']=round((time.monotonic()-start)*1000)
    log['backend']=page.evaluate('lab.backend')
    log['assets']=loaded
    assert loaded.get('cabin-light.png')=='image/png'
    assert loaded.get('crown.glb')=='model/gltf-binary'
    assert list(loaded.values()).count('image/ktx2')==3
    assert log['backend']==('WebGPU' if mode=='gpu' else 'WebGL 2')
    print(mode,log,flush=True)
    if not quick:
        for tag,sign,rate in [('cold',1,1),('reverse',-1,1),('slow',1,.25),('slowReverse',-1,.25)]:
            log[tag]=measure(page,sign,rate)
            print(mode,tag,log[tag],flush=True)
    frames={}
    for label,p in [('lake',0),('rim',.41),('through',.56),('crown',.68),('reveal',.85),('hearth',1)]:
        img,_=capture(page,prefix+label,p=p)
        assert img.mean()>6 and img.std()>12, label
        frames[label]=img
    # A stale mip level from the previous camera pose creates a second
    # silhouette only on the first frame after motion.
    repeat,_=capture(page,prefix+'settled',p=1)
    log['settled_mae']=float(np.abs(repeat.astype(float)-frames['hearth']).mean())
    assert log['settled_mae']<.1,log['settled_mae']
    for label,lit,focus in [('no-bloom',False,True),('no-dof',True,False),('raw',False,False)]:
        img,_=capture(page,prefix+label,p=1,bloom=lit,focus=focus)
        delta=np.abs(img.astype(float)-frames['hearth']).mean()
        assert delta>.01,(label,delta)
        log[label]=round(delta,3)
    log['registration_px']={}
    for name,orbit,pitch,offset in [('axis',0,0,0),('left',-.068,.7,.034),('right',.088,-.62,-.033)]:
        img,coords=capture(page,prefix+name,p=0,test=True,orbit=orbit,pitch=pitch,offset=offset)
        log['registration_px'][name]=register(img,coords)
    log['hdr']={}
    for p in [.16499,.16501]:
        page.evaluate('(p)=>lab.set({p,orbit:0,pitch:0,offset:0})',p)
        values=page.evaluate('''async()=>{const a=[];for(const x of [.0325,.9675])for(const y of [.0475,.9525])
           a.push(await lab.sample("film",x,y));return a}''')
        np.testing.assert_allclose(values,[[4,0,0],[0,0,1.5],[0,2,0],[.18]*3],atol=.002)
        log['hdr'][p]=values
    print(mode,log['registration_px'],flush=True)
    a,_=capture(page,prefix+'before',p=.16499,test=False)
    b,_=capture(page,prefix+'after',p=.16501)
    log['handoff_mae']=float(np.mean(np.abs(a.astype(float)-b)))
    assert log['handoff_mae']<.2
    # The first ring of the spiral can still be incomplete on this frame.
    page.evaluate("lab.set({p:0,act:3.30,test:false,focus:true,bloom:true})")
    for label,t in chapters:
        frames[label],_=capture(page,prefix+label,p=0,act=t,test=False,focus=True,bloom=True)
    frames['quiet'],_=capture(page,prefix+'quiet',p=1,act=24.8,reading=1)
    log['desktop_proofs']=check_letters(page)
    frames['letter'],_=capture(page,prefix+'letter',p=1,reading=1)
    assert np.abs(frames['quiet'].astype(float)-frames['letter']).mean()>1
    page.evaluate('lab.set({p:0,reading:0})')
    page.set_viewport_size(dict(width=844,height=390))
    page.wait_for_function('document.querySelector("canvas").width===844 && document.querySelector("canvas").height===390')
    img,coords=capture(page,prefix+'mobile-cal',p=0,test=True)
    log['registration_px']['mobile']=register(img,coords)
    for label,p in [('lake',0),('crown',.68),('hearth',1)]:
        capture(page,prefix+'mobile-'+label,p=p,test=False,focus=True,bloom=True)
    page.evaluate('lab.set({p:1,reading:1})')
    log['mobile_proofs']=check_letters(page)
    capture(page,prefix+'mobile-letter',p=1,reading=1)
    page.evaluate('lab.set({p:0,reading:0})')
    before=page.evaluate('lab.memory()')
    for i in range(12):
        page.evaluate('()=>{for(const p of [.165,.45,.7,1,.56,.25,.165,0]) lab.set({p})}')
    page.evaluate('lab.sample("film",.5,.5)')
    after=page.evaluate('lab.memory()')
    log['resources']={name:[before[name],after[name]] for name in ('textures','geometries','reflectors','programs')}
    assert all(a==b for a,b in log['resources'].values()),log['resources']
    if '--4k' in sys.argv:
        page.set_viewport_size(dict(width=3840,height=2160))
        page.wait_for_function('document.querySelector("canvas").width===3840 && document.querySelector("canvas").height===2160')
        for label,t in chapters:
            img,_=capture(page,prefix+label+'-4k',p=0,act=t)
            assert img.shape==(2160,3840,3) and img.std()>12,label
        for label,p in [('lake',0),('crown',.68),('hearth',1),('letter',1)]:
            img,_=capture(page,prefix+label+'-4k',p=p,act=24.8,reading=int(label=='letter'))
            assert img.shape==(2160,3840,3) and img.mean()>6 and img.std()>12, label
        log['stills_4k']=True
    if not quick or playback:
        page.set_viewport_size(dict(width=1920,height=1080))
        page.wait_for_function('document.querySelector("canvas").width===1920')
        log['show']=measure_cut(page)
        print(mode,'show',log['show'],flush=True)
    log['warnings']=warnings
    log['errors']=errors
    print(mode,log['resources'],warnings,errors[:4],flush=True)
    assert not errors,errors[:3]
    assert not any('index count of 0' in w for w in warnings),warnings
    return frames

with sync_playwright() as tool:
    browser=tool.chromium.launch(channel=os.getenv('LAB_BROWSER','msedge'),headless=True,
        args=['--enable-gpu','--force_high_performance_gpu'])
    info=browser.new_browser_cdp_session().send('SystemInfo.getInfo')['gpu']
    report.update(browser=browser.version,device=info['devices'][0]['deviceString'])
    images={}
    try:
        for mode in ['gpu','webgl']:
            page=browser.new_page(viewport={'width':1920,'height':1080})
            images[mode]=verify(page,mode)
            page.close()
        report['dual_mae']={label:round(abs(frame.astype(float)-images['webgl'][label]).mean(),3)
                            for label,frame in images['gpu'].items()}
        assert max(report['dual_mae'].values())<4,report['dual_mae']
        print(report['dual_mae'])
    finally:
        filename='playback.json' if quick and playback else 'quick.json' if quick else 'report.json'
        (out/filename).write_text(json.dumps(report,indent=2),encoding='utf8')
        browser.close()
