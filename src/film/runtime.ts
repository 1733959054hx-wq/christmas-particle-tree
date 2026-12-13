import * as T from 'three/webgpu';
import { createLake } from './lake';
import { createHearth } from './hearth';
import { createPortal, dolly, roomOffset, overscan } from './portal';
import { ease, handover, lakeClock, leave, settle } from './score';
import { fireworks, liftOff, picture, warmupFrames, type Crossing } from './filmScore';
import { keepsake } from './keepsake';
import { filmEffects } from './filmEffects';
import { premiere } from './premiere';
import type { GiftParams } from '../types';

export async function createStage(webgl: boolean) {
  const renderer = new T.WebGPURenderer({
    powerPreference: 'high-performance',
    forceWebGL: webgl,
    antialias: false,
  });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  try {
    await renderer.init();
  } catch (error) {
    renderer.dispose();
    throw error;
  }
  const gpu = !!(renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend;
  const backend = gpu ? 'WebGPU' : 'WebGL 2';
  if (!gpu && !renderer.hasFeature('float32-renderable') && !renderer.hasFeature('float16-renderable')) {
    const gl = renderer.domElement.getContext('webgl2');
    if (!gl?.getExtension('EXT_color_buffer_float') && !gl?.getExtension('EXT_color_buffer_half_float'))
      throw new Error('此设备无法运行半浮点 HDR 渲染');
  }
  const home = await createHearth(renderer);
  const lake = createLake();
  const portal = createPortal(renderer);
  const canvas = renderer.domElement;
  document.body.append(canvas);

  return { renderer, backend, canvas, home, lake, portal };
}

export async function launchFilm(data: GiftParams, webgl: boolean, qa = false) {
  const { renderer, backend, canvas, home, lake, portal } = await createStage(webgl);
  const box = keepsake(lake.scene);
  const effects = filmEffects(lake.scene);
  const lastSpark = fireworks[fireworks.length - 1][0] + 1.68;
  let previous = 0,
    lakeElapsed = 0,
    frozen = false;
  const compact = matchMedia('(pointer: coarse)').matches;
  function size() {
    const pixels = innerWidth * innerHeight;
    const budget = compact ? 1800000 : backend === 'WebGL 2' ? 2560000 : 4096000;
    const ratio = qa
      ? Math.min(devicePixelRatio, 2)
      : Math.min(devicePixelRatio, 2, Math.sqrt(budget / Math.max(1, pixels)));
    const w = Math.max(1, Math.round(innerWidth * ratio)),
      h = Math.max(1, Math.round(innerHeight * ratio));
    renderer.setSize(w, h, false);
    canvas.style.width = '100vw';
    canvas.style.height = '100dvh';
    portal.resize(w, h);
    frozen = false;
  }
  function renderFilm(t: number, clock: number, answer = -100, charge = 0, beat = 0, transition?: Crossing) {
    const { act, p, reading, cabin } = picture(t, data.world, transition);
    const aspect = canvas.width / canvas.height;
    const read = ease(0, 1, reading);
    const fireside = ease(0, 1, cabin);
    const wide = p <= handover;
    if (
      t < previous ||
      (previous < lastSpark && t >= lastSpark) ||
      (previous < liftOff + leave && t >= liftOff + leave)
    )
      frozen = false;
    if (t < previous) lakeElapsed = 0;
    // Reawaken the aurora as we enter the lake, keeping the pose in
    // the miniature on return. An idle letter never accumulates a jump.
    if (t >= liftOff + settle && wide) lakeElapsed += Math.max(0, t - previous) * (1 - ease(0, handover, p));
    previous = t;
    // Keep the reflected miniature still once the glass fills less than the frame.
    if (!frozen || wide || (t >= fireworks[0][0] - 0.67 && t < lastSpark) || transition?.moving) {
      const capture = lakeClock(t - liftOff) + (clock - t) + lakeElapsed;
      lake.frame(
        aspect,
        ease(0, handover, p),
        0,
        0,
        wide ? (0.249 * read) / overscan : 0,
        false,
        capture,
        act,
        beat
      );
      box(lake.camera, t, clock);
      effects(t, answer, charge, beat);
      renderer.setRenderTarget(portal.lake);
      renderer.render(lake.scene, lake.camera);
      frozen = !wide;
    }
    if (!wide) {
      home.frame(
        aspect,
        dolly(p, read, fireside),
        clock,
        roomOffset(p, aspect, read, fireside),
        beat,
        fireside
      );
      renderer.setRenderTarget(portal.room);
      renderer.render(home.scene, home.camera);
    }
    portal.compose(p, clock, true, true, read, fireside);
  }
  size();
  for (const t of warmupFrames) renderFilm(t, t, 16.56);
  const controller = await premiere(canvas, renderFilm, backend, qa, data);
  const cover = document.querySelector<HTMLElement>('#status')!;
  await Promise.all([
    renderer.readRenderTargetPixelsAsync(portal.film, 0, 0, 1, 1),
    controller.prepare(cover),
  ]);
  window.addEventListener('resize', () => {
    size();
    controller.resize();
  });
  window.addEventListener('pagehide', (e) => {
    if (e.persisted) return;
    renderer.setAnimationLoop(null);
    controller.dispose();
    lake.mirror.dispose();
    lake.dispose();
    home.dispose();
    portal.dispose();
    renderer.dispose();
  });

  cover.hidden = true;
  controller.ready();
  renderer.setAnimationLoop(controller.animate);
}
