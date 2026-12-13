import { typeProof, readGift } from '../src/film/proof';
import { createStage, launchFilm } from '../src/film/runtime';

import {
  ease,
  leave,
  crossing,
  endOfCut,
  stageAt,
  handover,
  lakeClock,
  settle,
  reachedDestination,
} from '../src/film/score';
import * as T from 'three/webgpu';
import { positionGeometry, vec2, vec4 } from 'three/tsl';
import { closeup, dolly, roomOffset, overscan } from '../src/film/portal';
const get = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector<E>(s)!;
const params = new URLSearchParams(location.search);
const automated = location.hash.includes('qa');
const webgl = params.has('webgl') || location.hash.includes('webgl');
const movie =
  params.has('film') ||
  location.hash.includes('film') ||
  (!automated && !['show', 'quiet', 'letter', 'hearth', 'crown', 'stills'].some((k) => params.has(k)));

async function launch() {
  if (movie) return launchFilm(readGift().gift, webgl, automated);
  const { renderer, backend, canvas, home, lake, portal } = await createStage(webgl);
  const state = {
    p: 0,
    act: leave,
    reading: 0,
    orbit: 0,
    pitch: 0,
    offset: 0,
    test: false,
    bloom: true,
    focus: true,
  };
  const proof = get('#proof');
  let displayText = false,
    inCut = false,
    playing = false,
    playhead = 0;
  async function showProof(
    font = params.get('font') || 'handwriting',
    color = params.get('color') || 'gold',
    longNames = false
  ) {
    await typeProof(font, color, longNames);
    displayText = true;
    ink();
  }
  function ink() {
    const level = displayText && state.p === 1 ? ease(0.71, 0.98, state.reading) : 0;
    proof.style.opacity = String(level);
    proof.setAttribute('aria-hidden', String(level === 0));
  }
  let frozen = false,
    clock = 0,
    captureTime = 0,
    direction = 0,
    speed = 1;
  const slider = get<HTMLInputElement>('input');
  const marks = new T.Group();
  for (const [i, rgb] of [
    [4, 0, 0],
    [0, 2, 0],
    [0, 0, 1.5],
    [0.18, 0.18, 0.18],
  ].entries()) {
    const mat = new T.NodeMaterial();
    mat.depthTest = mat.depthWrite = false;
    mat.vertexNode = vec4(
      positionGeometry.xy
        .mul(0.055)
        .add(vec2(i % 2 ? 0.935 : -0.935, i < 2 ? 0.905 : -0.905))
        .div(overscan),
      0,
      1
    );
    mat.fragmentNode = vec4(rgb[0], rgb[1], rgb[2], 1);
    const tile = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
    tile.frustumCulled = false;
    tile.renderOrder = 100;
    marks.add(tile);
  }
  lake.scene.add(marks);
  function draw() {
    const { p, orbit, pitch, offset, test, bloom, focus } = state;
    const aspect = canvas.width / canvas.height;
    const reading = state.p === 1 ? ease(0, 1, state.reading) : 0;
    if (!frozen || p <= handover) {
      lake.frame(aspect, ease(0, handover, p), orbit, pitch, offset, test, captureTime, state.act);
      marks.visible = test;
      renderer.setRenderTarget(portal.lake);
      renderer.render(lake.scene, lake.camera);
      frozen = p >= handover;
    }
    if (p > handover) {
      home.frame(aspect, dolly(p, reading), clock, roomOffset(p, aspect, reading));
      renderer.setRenderTarget(portal.room);
      renderer.render(home.scene, home.camera);
    }
    portal.compose(p, clock, bloom, focus, reading);

    slider.value = String(inCut ? playhead / endOfCut : p);
    ink();
  }
  function size() {
    const ratio = Math.min(devicePixelRatio, 2);
    const w = Math.max(1, Math.round(innerWidth * ratio)),
      h = Math.max(1, Math.round(innerHeight * ratio));
    renderer.setSize(w, h, false);
    canvas.style.width = '100vw';
    canvas.style.height = '100dvh';
    portal.resize(w, h);
    frozen = false;
  }
  size();
  // Prewarm the branch/cap, reflection, depth and composite paths before handing control to the player.
  // The beacon and its flare have already faded at the sleigh's mid-flight pose.
  for (const act of [2, 3.64, 15.85, 20.6]) {
    state.act = act;
    draw();
  }
  state.act = leave;
  state.p = 1;
  draw();
  state.reading = Number(params.has('letter') || params.has('quiet'));
  state.p = state.reading || params.has('hearth') ? 1 : params.has('crown') ? closeup : 0;
  if (params.has('letter')) await showProof();
  if (params.has('show') && !automated) {
    inCut = playing = true;
    Object.assign(state, stageAt(0));
  }
  draw();
  // Do not start the clock with the GPU still compiling either endpoint.
  // This single pixel fence runs once, never during the transition.
  await renderer.readRenderTargetPixelsAsync(portal.film, 0, 0, 1, 1);
  await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
  const memory = () => ({ ...renderer.info.memory, reflectors: lake.mirror.reflector.renderTargets.size });
  async function sample(target: 'lake' | 'film', x: number, y: number) {
    const rt = portal[target];
    const data = await renderer.readRenderTargetPixelsAsync(
      rt,
      Math.floor(rt.width * x),
      Math.floor(rt.height * (backend === 'WebGPU' ? y : 1 - y)),
      1,
      1
    );
    return Array.from(data as Uint16Array)
      .slice(0, 3)
      .map(T.DataUtils.fromHalfFloat);
  }
  const frames: number[] = [];
  let previous = performance.now();
  function animate(now: number) {
    const dt = Math.max(0, now - previous) * 0.001;
    previous = now;
    if (automated && (direction || playing) && dt > 0) frames.push(dt * 1000);
    const step = Math.min(0.05, dt) * speed;
    const advancingCut = inCut && playing;
    if (advancingCut) {
      playhead = Math.min(playhead + step, endOfCut);
      Object.assign(state, stageAt(playhead));
      if (playhead >= endOfCut) {
        inCut = playing = false;
      }
    }
    if (inCut && !playing) return;
    clock = advancingCut ? playhead : clock + step;
    // The aurora coasts to a stop at the freeze frame and resumes where it
    // stopped on a reverse crossing, even after minutes spent at the hearth.
    captureTime = advancingCut
      ? lakeClock(playhead)
      : captureTime + step * (1 - ease(0.01, handover, state.p));
    if (direction && state.reading > 0) {
      state.reading = T.MathUtils.clamp(state.reading + (direction * step) / (endOfCut - settle), 0, 1);
      if (direction > 0 && state.reading === 1) direction = 0;
    } else if (direction) {
      state.p = T.MathUtils.clamp(state.p + (direction * step) / crossing, 0, 1);
      if (reachedDestination(state.p, direction)) direction = 0;
    }
    draw();
  }
  const set = (options: Partial<typeof state>) => {
    direction = 0;
    if (
      (options.act !== undefined && options.act !== state.act) ||
      (options.test !== undefined && options.test !== state.test) ||
      options.orbit !== undefined ||
      options.offset !== undefined ||
      options.pitch !== undefined
    )
      frozen = false;
    Object.assign(state, options);
    if (automated && !inCut) {
      clock = state.reading ? settle + state.reading * (endOfCut - settle) : state.act + state.p * crossing;
      captureTime = lakeClock(clock);
    }
    draw();
    return lake.markers();
  };
  function seek(seconds: number) {
    direction = 0;
    const t = T.MathUtils.clamp(seconds, 0, endOfCut);
    inCut = true;
    playing = false;
    playhead = t;
    clock = t;
    captureTime = lakeClock(t);
    frozen = false;
    set({ ...stageAt(t), orbit: 0, pitch: 0, offset: 0, test: false });
  }
  function replay() {
    speed = 1;
    frames.length = 0;
    displayText = false;
    seek(0);
    playing = true;
    previous = performance.now();
    if (automated) renderer.setAnimationLoop(animate);
  }
  const play = (sign: number, rate = 1) => {
    playing = inCut = false;
    frames.length = 0;
    direction = sign;
    speed = rate;
    previous = performance.now();
    renderer.setAnimationLoop(animate);
  };
  window.addEventListener('resize', () => {
    size();
    draw();
  });
  window.addEventListener('pagehide', (event) => {
    if (event.persisted) return;
    renderer.setAnimationLoop(null);
    lake.mirror.dispose();
    lake.dispose();
    home.dispose();
    portal.dispose();
    renderer.dispose();
  });
  get('#status').hidden = true;
  if (automated) {
    Object.assign(window, {
      lab: {
        backend,
        set,
        memory,
        showProof,
        seek,
        replay,
        sample,
        play,
        stop: () => renderer.setAnimationLoop(null),
        stats: () => ({ frames, at: state.p, direction, clock, captureTime, playing, playhead }),
      },
    });
    return;
  }
  const nav = get('nav');
  nav.hidden = false;
  get('small').textContent = backend;
  function toggle(key: 'bloom' | 'focus') {
    set({ [key]: !state[key] });
    get('#' + key).setAttribute('aria-pressed', String(state[key]));
  }
  get('#bloom').onclick = () => toggle('bloom');
  get('#focus').onclick = () => toggle('focus');
  const manual = (p: number, reading = 0) => {
    inCut = playing = false;
    set({ p, reading, act: leave, test: false });
  };
  get('#crown').onclick = () => manual(closeup);
  get('#show').onclick = () => {
    get('#speed').textContent = '1×';
    replay();
  };
  get('#letter').onclick = async () => {
    if (state.reading === 1 && displayText) {
      displayText = false;
      ink();
      return;
    }
    await showProof();
    if (state.reading === 1) return;
    if (state.p === 1) {
      seek(settle);
      playing = true;
    } else manual(1, 1);
  };
  get('#speed').onclick = () => {
    speed = speed === 1 ? 0.25 : 1;
    get('#speed').textContent = speed + '×';
  };
  get('#next').onclick = () => {
    if (state.reading > 0) {
      manual(1);
      return;
    }
    if (inCut) manual(state.p);
    direction = 1;
  };
  get('#back').onclick = () => {
    if (inCut) manual(state.p, state.reading);
    direction = -1;
  };
  slider.oninput = () => (inCut ? seek(+slider.value * endOfCut) : manual(+slider.value));
  const flip = () => {
    if (inCut) {
      playing = !playing;
      return;
    }
    direction = direction ? -direction : state.p < 0.5 ? 1 : -1;
  };
  let down = 0;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    down = e.clientX;
  };
  canvas.onpointermove = (e) => {
    if (!inCut && e.buttons && state.p === 0) {
      state.orbit -= e.movementX * 0.003;
    }
  };
  canvas.onpointerup = (e) => {
    if (Math.abs(e.clientX - down) < 5) flip();
  };
  window.onkeydown = (e) => {
    if (e.code === 'Space' && (e.target === document.body || (inCut && e.target === get('#show')))) {
      e.preventDefault();
      flip();
    }
    if (e.key === 'c') {
      inCut = playing = false;
      set({ p: 0, act: leave, reading: 0, test: !state.test, orbit: 0, pitch: 0, offset: 0 });
    }
    if (e.key === 'h') nav.hidden = !nav.hidden;
  };
  let timeout = 0;
  function show() {
    nav.classList.remove('quiet');
    clearTimeout(timeout);
    timeout = window.setTimeout(() => nav.classList.add('quiet'), 2600);
  }
  window.addEventListener('pointermove', show);
  show();
  renderer.setAnimationLoop(animate);
}
launch().catch((e) => {
  get('#status').textContent = String(e);
  console.error(e);
});
