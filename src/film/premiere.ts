import './premiere.css';
import { WORLDS, type World } from '../core/world';
import type { GiftParams } from '../types';
import { isFingerHeart, isTwoHandHeart } from '../vision/gestureClassifier';
import type { LocalHandTracker } from '../vision/handTracker';
import { typeProof } from './proof';
import { calligraphy } from './calligraphy';
import { soundtrack } from './soundtrack';
import { Invitation, invite, cueFlight, duration, type HandMode, tripTime, type Crossing } from './filmScore';
import { ease } from './score';

const icon = (body: string) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + body + '</svg>';
const volume = icon('<path d="M3 9v6h4l5 4V5L7 9zM16 8q4 4 0 8M19 5q7 7 0 14"/>');
const silent = icon('<path d="M3 9v6h4l5 4V5L7 9zM16 9l6 6m0-6-6 6"/>');
const stop = icon('<path d="M9 5v14m6-14v14"/>');
const play = icon('<path d="M7 4v16l12-8z"/>');
const cameraIcon = icon('<rect x="2" y="7" width="14" height="11" rx="3"/><path d="M16 11l6-3v9l-6-3z"/>');
const rotate = icon('<path d="M4 12a8 8 0 1 0 2-5L3 10m0-6v6h6"/>');
const controls = `
  <div id="dedication"><span></span><b><i></i>✦<i></i></b></div>
  <button id="unwrap" type="button">轻触礼盒，开启圣诞夜</button>
  <button id="beckon" type="button" hidden>
    <svg viewBox="0 0 40 40" aria-hidden="true"><circle class="track" cx="20" cy="20" r="18"/>
    <circle id="progress" cx="20" cy="20" r="18" pathLength="100"/>
    <path d="M20 29C18 27 10 22 10 16a5.5 5.5 0 0 1 10-3a5.5 5.5 0 0 1 10 3C30 22 22 27 20 29Z"/></svg>
    <span></span>
  </button>
  <div id="instruments">
    <button id="camera" type="button" aria-label="开启摄像头比心" title="开启摄像头比心" aria-pressed="false">${cameraIcon}</button>
    <button id="pause" type="button" aria-label="暂停" hidden>${stop}</button>
    <button id="volume" type="button" aria-label="静音" title="静音">${volume}</button>
  </div>
  <div id="world" role="group" aria-label="切换落笔画面" hidden></div>
  <button id="again" type="button" hidden>${rotate} 再看一次</button>
  <div id="notice" role="status" hidden></div>
  <video id="camera-feed" playsinline muted aria-hidden="true"></video>
  <div id="rotate">${icon('<rect x="4" y="7" width="16" height="10" rx="2"/><path d="M3 6q5-6 15-3m-3-2 3 2-3 2M21 18q-5 6-15 3m3 2-3-2 3-2"/>')}请横屏打开这份礼物</div>`;

type Renderer = (
  story: number,
  clock: number,
  answered: number,
  charge: number,
  beat: number,
  trip?: Crossing
) => void;

export async function premiere(
  canvas: HTMLCanvasElement,
  render: Renderer,
  backend: string,
  qa: boolean,
  gift: GiftParams
) {
  const get = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
  const ui = document.createElement('div');
  ui.id = 'screening';
  ui.dataset.world = gift.world;
  ui.innerHTML = controls;
  document.body.append(ui);
  const proof = get('#proof'),
    name = get('#dedication span'),
    opening = get('#dedication'),
    unwrap = get('#unwrap'),
    camera = get('#camera'),
    video = get<HTMLVideoElement>('#camera-feed'),
    beckon = get('#beckon'),
    instruments = get('#instruments'),
    notice = get('#notice'),
    restart = get('#again'),
    sound = get('#volume'),
    pause = get('#pause');
  const progress = get('#progress'),
    world = get('#world');
  let current = gift.world;
  let trip: Crossing | undefined;
  const destinations = WORLDS.map(({ id, label }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.view = id;
    button.textContent = label;
    button.onclick = () => visit(id);
    world.append(button);
    return button;
  });
  function select(id: World) {
    current = id;
    for (const button of destinations)
      button.setAttribute('aria-pressed', String(button.dataset.view === id));
  }
  select(current);
  function visit(to: World) {
    if (t < duration || trip?.moving || current === to) return;
    trip = { from: current, to, elapsed: 0, moving: true };
    select(to);
    world.hidden = restart.hidden = true;
  }
  name.textContent = /^[a-z .'-]+$/i.test(gift.to) ? 'For ' + gift.to : '致 ' + gift.to;
  if (gift.letterFont === 'luxury' || Array.from(gift.to).length > 8)
    name.style.fontSize = 'min(5.7dvh,3.7vw)';
  await typeProof(gift.letterFont, gift.letterColor, false, gift);
  name.style.fontFamily = proof.style.fontFamily;
  proof.setAttribute('aria-label', '圣诞祝福信');
  await document.fonts.ready;
  const pen = calligraphy(proof, gift);
  const audio = soundtrack(gift.song);
  const gate = new Invitation();
  const portrait = matchMedia('(orientation:portrait)');
  let t = 0,
    clock = 0,
    previous = 0,
    dimAt = 0,
    noticeEnd = 0,
    beat = 0;
  let begun = false,
    paused = false,
    disposed = false,
    still = false;
  let mode: HandMode = 'off',
    tracker: LocalHandTracker | undefined,
    request = 0;
  let lastVideo = -1,
    lastFrame = 0;
  let selected = '',
    prevMode = '';
  const events = new AbortController();
  const on = events.signal;
  function message(text: string) {
    notice.textContent = text;
    notice.hidden = false;
    noticeEnd = performance.now() + 3100;
  }
  function endCamera() {
    request++;
    tracker?.dispose();
    tracker = undefined;
    mode = 'off';
    lastVideo = -1;
    lastFrame = 0;
    camera.setAttribute('aria-pressed', 'false');
    camera.title = '开启摄像头比心';
    camera.setAttribute('aria-label', camera.title);
  }
  async function beginCamera() {
    if (mode !== 'off') {
      endCamera();
      message('已关闭摄像头，可轻点召唤');
      return;
    }
    const id = ++request;
    mode = 'loading';
    camera.setAttribute('aria-pressed', 'true');
    camera.title = '关闭摄像头';
    camera.setAttribute('aria-label', camera.title);
    message('正在准备比心手势，画面仅在本机识别');
    try {
      const { LocalHandTracker } = await import('../vision/handTracker');
      if (id !== request) return;
      const active = new LocalHandTracker(video);
      tracker = active;
      const ok = await active.start();
      if (id !== request) {
        active.dispose();
        return;
      }
      if (ok) {
        mode = 'ready';
        message('摄像头已开启，等爱心出现时比心');
        return;
      }
    } catch (e) {
      console.warn('手势不可用', e);
    }
    if (id === request) {
      endCamera();
      message('摄像头未开启，轻点爱心也能召唤');
    }
  }
  function react(now: number) {
    if (!tracker || mode !== 'ready' || t < invite - 0.35) return { hand: false, heart: false };
    const hands = tracker.detect(now);
    if (video.currentTime !== lastVideo) {
      lastVideo = video.currentTime;
      lastFrame = now;
    }
    const hand = now - lastFrame < 230 && hands.length > 0;
    return { hand, heart: hand && (hands.some(isFingerHeart) || isTwoHandHeart(hands)) };
  }
  let credits = false;
  let pointerCanHover = true;
  let visibleUntil = 0;
  function setImmersive(hidden: boolean) {
    if (ui.classList.contains('immersive') === hidden) return;
    ui.classList.toggle('immersive', hidden);
    canvas.style.cursor = hidden ? 'none' : 'default';
  }
  function wake() {
    const now = performance.now();
    dimAt = now + 2350;
    if (credits || ui.classList.contains('immersive')) {
      dimAt = Math.max(now + 3000, visibleUntil);
      setImmersive(false);
    }
    instruments.classList.remove('dim');
  }
  // On touch, pointerdown can hit the canvas but the synthesized click
  // can be retargeted to the newly visible button under the finger.
  let revealOnly = false;
  function interact(e: PointerEvent) {
    if (e.type === 'pointerdown') revealOnly = ui.classList.contains('immersive');
    pointerCanHover = e.pointerType !== 'touch';
    wake();
  }
  function updateControls(now: number, invitation: boolean) {
    const ended = !restart.hidden;
    if (credits !== ended) {
      credits = ended;
      visibleUntil = ended ? now + 3600 : 0;
      wake();
    }
    if (!ended) {
      instruments.classList.toggle('dim', begun && !invitation && !paused && now > dimAt);
      return;
    }
    if (now < dimAt || ui.classList.contains('immersive')) return;
    if (ui.querySelector('button:focus-visible') || (pointerCanHover && ui.querySelector('button:hover'))) return;
    setImmersive(true);
  }
  function refresh() {
    const blocked = paused || document.hidden || portrait.matches;
    audio.pause(blocked);
    tracker?.setPaused(blocked);
    previous = performance.now();
    pause.innerHTML = paused ? play : stop;
    pause.title = paused ? '继续' : '暂停';
    pause.setAttribute('aria-label', pause.title);
    wake();
  }
  function begin() {
    if (disposed || portrait.matches) return;
    gate.reset();
    trip = undefined;
    select(gift.world);
    paused = false;
    begun = true;
    still = false;
    t = 0;
    try {
      audio.start();
    } catch (e) {
      console.warn('音乐不可用', e);
      message('此浏览器未启用声音');
    }
    canvas.style.cursor = 'default';
    unwrap.hidden = true;
    restart.hidden = true;
    notice.hidden = true;
    pause.hidden = false;
    refresh();
    audio.tick(0);
  }
  function answer() {
    if (t < invite || t > cueFlight || gate.answer || paused) return;
    gate.accept(t, 'tap');
    audio.heart();
    endCamera();
  }
  function toggle() {
    if (!begun || t >= duration) return;
    paused = !paused;
    refresh();
  }
  function action() {
    if (!begun) begin();
    else if (paused) toggle();
    else if (t >= invite && t <= cueFlight) answer();
    else wake();
  }
  function draw(now: number) {
    const invitation = begun && t >= invite && t <= cueFlight && !gate.answer;
    const opacity = 1 - ease(0, 0.49, t);
    opening.style.opacity = String(opacity);
    unwrap.hidden = begun;
    opening.hidden = opacity === 0;
    beckon.hidden = !invitation;
    camera.hidden = t > cueFlight || !!gate.answer;
    pause.hidden = !begun || t >= duration;
    restart.hidden = world.hidden = t < duration || !!trip?.moving;
    if (now > noticeEnd || gate.answer) notice.hidden = true;
    updateControls(now, invitation);
    if (invitation) {
      if (mode !== prevMode || !get('#beckon span').textContent) {
        get('#beckon span').textContent =
          mode === 'ready'
            ? '比心，或轻点召唤圣诞老人'
            : mode === 'loading'
              ? '正在准备手势，也可轻点召唤'
              : '轻点爱心，召唤圣诞老人';
        prevMode = mode;
      }
      progress.style.strokeDashoffset = String(
        100 * (1 - (mode === 'off' ? (t - invite) / (cueFlight - invite) : gate.progress))
      );
    }
    const icon = audio.muted ? silent : volume;
    if (selected !== icon) {
      sound.innerHTML = selected = icon;
      sound.title = audio.muted ? '开启声音' : '静音';
      sound.setAttribute('aria-label', sound.title);
    }
    render(
      t,
      clock,
      gate.answer ? gate.at : -100,
      gate.answer === 'heart' ? 1 - ease(gate.at, gate.at + 0.28, t) : gate.answer ? 0 : gate.progress,
      beat,
      trip
    );
    pen.draw(t);
    if (trip?.moving)
      proof.style.opacity = String(
        1 - ease(0, 0.55, trip.elapsed) + ease(tripTime(trip) - 0.61, tripTime(trip), trip.elapsed)
      );
  }
  function animate(now: number) {
    const dt = Math.min(0.05, Math.max(0, (now - previous) / 1000));
    previous = now;
    if (disposed || document.hidden || portrait.matches || paused || still) return;
    clock += dt;
    if (trip?.moving) {
      trip.elapsed += dt;
      trip.moving = trip.elapsed < tripTime(trip);
    }
    if (begun) {
      const { hand, heart } = react(now);
      const before = gate.answer;
      t = gate.update(t, dt, now, mode, hand, heart);
      if (!before && gate.answer) {
        if (gate.answer === 'heart') audio.heart();
        endCamera();
      }
      beat = audio.tick(t);
    }
    draw(now);
  }
  function resize() {
    pen.resize();
    draw(performance.now());
    if (still) instruments.classList.toggle('dim', begun && beckon.hidden);
  }
  function ready() {
    previous = performance.now();
    canvas.style.cursor = 'pointer';
    unwrap.onclick = restart.onclick = begin;
    canvas.onclick = action;
    camera.onclick = () => void beginCamera();
    sound.onclick = () => {
      audio.toggle();
      wake();
      if (paused) draw(performance.now());
    };
    beckon.onclick = answer;
    pause.onclick = toggle;
    window.addEventListener('pointermove', interact, { signal: on, passive: true });
    window.addEventListener('pointerdown', interact, { signal: on, passive: true });
    window.addEventListener(
      'click',
      (event) => {
        if (revealOnly && event.detail > 0) {
          event.preventDefault();
          event.stopPropagation();
          if (event.target instanceof Element) event.target.closest('button')?.blur();
        }
        revealOnly = false;
        wake();
      },
      { capture: true, signal: on }
    );
    ui.addEventListener('focusin', wake, { signal: on });
    ui.addEventListener('focusout', wake, { signal: on });
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.repeat || !['Space', 'Enter'].includes(e.code) || e.target instanceof HTMLButtonElement) return;
        e.preventDefault();
        if (!begun || t >= duration) begin();
        else if (t >= invite && t <= cueFlight) answer();
        else toggle();
      },
      { signal: on }
    );
    portrait.addEventListener('change', refresh, { signal: on });
    document.addEventListener('visibilitychange', refresh, { signal: on });
    window.addEventListener('pageshow', refresh, { signal: on });
    if (import.meta.env.FILM_LAB && qa) {
      Object.assign(window, {
        cinema: {
          stats: () => ({
            backend,
            world: gift.world,
            t,
            clock,
            mode,
            paused,
            progress: gate.progress,
            answer: gate.answer,
            at: gate.at,
            song: gift.song,
            energy: beat,
            audio: audio.state,
            cues: audio.played,
            muted: audio.muted,
          }),
          seek: (seconds: number) => {
            still = true;
            trip = undefined;
            select(gift.world);
            audio.pause(true);
            gate.reset();
            t = clock = seconds;
            begun = seconds > 0;
            if (t > cueFlight) gate.accept(cueFlight, 'auto');
            // The postprocess reads the preceding frame when scrubbing across
            // shots. Resolve at the new pose before taking a lab still.
            draw(performance.now());
            draw(performance.now());
            instruments.classList.toggle('dim', begun && beckon.hidden);
          },
        },
      });
    }
    draw(previous);
  }
  function dispose() {
    disposed = true;
    events.abort();
    endCamera();
    audio.dispose();
    pen.dispose();
  }
  return { ready, animate, resize, dispose, prepare: pen.prepare };
}
