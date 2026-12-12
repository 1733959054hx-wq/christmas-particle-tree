import * as THREE from 'three/webgpu';
import { AudioEngine } from './audio/audioAnalyzer';
import type { StarCue } from './audio/starCue';
import { createChristmasBackground } from './core/background';
import type { ForestTheme } from './core/forestTheme';
import { createVillageTextures } from './core/villageTextures';
import {
  evaluateSpiralPoint,
  evaluateOpeningChoreography,
  OPENING_DURATION_SEC,
  OPENING_IMPACT_COUNT,
  SUMMON_END_SEC,
  SUMMON_START_SEC,
  TREE_APEX_Y,
} from './core/openingChoreography';
import { createRendererBundle } from './core/renderer';
import { createSceneBundle } from './core/scene';
import {
  evaluateGiftUnbox,
  evaluateStarArrival,
  GIFT_BOX_POS,
  STAR_ARRIVAL_DURATION_SEC,
  STAR_FOREST_EXIT_SEC,
  UNBOX_DURATION_SEC,
  type CameraPose,
} from './core/starArrival';
import { createArrivalForest } from './particles/arrivalForest';
import { createArrivalGiftBox } from './particles/arrivalGiftBox';
import { createFestiveStage } from './particles/festiveStage';
import { createFireworksShow } from './particles/fireworksShow';
import { createGiftCraftLibrary } from './particles/giftCraft';
import { createSantaSleigh } from './particles/santaSleigh';
import { createSnowParticles, pickSnowParticleCount } from './particles/snowParticles';
import { createTreeDecorations } from './particles/treeDecorations';
import { createTreeParticles, pickTreeParticleCount } from './particles/treeParticles';
import type { AppUrlConfig } from './types';
import { createCeremonyEffects } from './ui/ceremonyEffects';
import { createSvgIcon } from './ui/icons';
import { createPointerSparkles } from './ui/pointerSparkles';
import { createStarWish } from './ui/starWish';
import { createTreeCamera } from './ui/treeCamera';

const SLEIGH_CROWN_LOOP_SEC = 3.2;
const TREE_SLIDE_START_SEC = SUMMON_END_SEC + SLEIGH_CROWN_LOOP_SEC;
const LETTER_GLIDE_SEC = 2.55;
const LETTER_WAKE_SEC = TREE_SLIDE_START_SEC + LETTER_GLIDE_SEC;
const INK_SPARK_FLIGHT_SEC = 0.92;
const DOCK_IDLE_HIDE_MS = 2400;
const SUMMON_GATE_FALLBACK_MS = 4000;
const APEX_LONG_PRESS_MS = 1200;

function smootherstep(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export async function bootstrap(
  config: AppUrlConfig,
  onSceneError: (error: unknown) => void,
  updateGiftLetter: (elapsed: number) => void,
  getGiftLetterDuration: () => number = () => 0,
  getGiftFirstStroke: () => { x: number; y: number } | null = () => null
): Promise<void> {
  const appRoot = document.getElementById('app');
  const canvasHost = document.getElementById('canvas-host');
  if (!appRoot || !canvasHost) throw new Error('Missing #app or #canvas-host container');

  const textures = createVillageTextures();
  const renderer = await createRendererBundle(canvasHost, config.forceWebGL);
  let activeTheme = config.gift.forestTheme;
  const otherTheme = (): ForestTheme => activeTheme === 'moonlit-clearing' ? 'woodland-cabin' : 'moonlit-clearing';
  if (!(await textures.ready(activeTheme))) {
    activeTheme = otherTheme();
    if (!(await textures.ready(activeTheme))) {
      renderer.dispose();
      throw new Error('雪村图片加载失败，改用静态祝福。');
    }
  }
  const { scene, camera, stageGroup, ...rig } = createSceneBundle(
    renderer.renderer.domElement,
    canvasHost.clientWidth || window.innerWidth,
    canvasHost.clientHeight || window.innerHeight
  );
  renderer.setupEnvironment(scene);
  const maxAnisotropy =
    typeof renderer.renderer.getMaxAnisotropy === 'function'
      ? renderer.renderer.getMaxAnisotropy()
      : 4;
  const lowSpecBackdrop = !renderer.isWebGPU || window.matchMedia('(pointer: coarse)').matches;
  const background = createChristmasBackground(scene, textures.plate, activeTheme);
  const arrivalForest = createArrivalForest(activeTheme, lowSpecBackdrop, textures);
  rig.setSceneMode(activeTheme);
  const arrivalGiftBox = createArrivalGiftBox(config.gift, maxAnisotropy);
  const giftCraft = createGiftCraftLibrary();
  const snow = createSnowParticles(pickSnowParticleCount(renderer.isWebGPU));
  const festiveStage = createFestiveStage(giftCraft);
  const fireworks = createFireworksShow();
  const santaSleigh = createSantaSleigh();
  const ornaments = createTreeDecorations(giftCraft);
  const tree = createTreeParticles(pickTreeParticleCount(renderer.isWebGPU));
  const sparkles = createPointerSparkles(appRoot);
  const hasGift = config.gift.hasCustomParams;
  const starWish = hasGift ? null : createStarWish(appRoot);
  const ceremonyEffects = createCeremonyEffects(appRoot);
  const apex = evaluateSpiralPoint(1);
  const projectedApex = new THREE.Vector3();
  const projectedTrail = new THREE.Vector3();
  const inkOrigin = new THREE.Vector2();
  const parallaxVec = new THREE.Vector2();
  const heroScreenPos = new THREE.Vector3();
  const bgLighting = {
    worldAwake: 0,
    waveProgress: 0,
    boxSpot: 1,
    starSpot: 0,
    heroScreenX: 0.5,
    heroScreenY: 0.72,
  };
  let hasInkOrigin = false;
  ceremonyEffects?.resize(canvasHost.clientWidth, canvasHost.clientHeight);
  scene.add(arrivalForest.group, snow.sprite, fireworks.group, santaSleigh.group);
  stageGroup.add(arrivalGiftBox.group, festiveStage.group, ornaments.group, tree.sprite);
  renderer.setupPostProcessing(scene, camera);
  tree.setLitProgress(1);

  const hud = document.createElement('div');
  hud.className = 'hud-layer is-visible is-waiting-unbox';
  const dock = document.createElement('div');
  dock.className = 'hud-dock glass-surface';
  const music = document.createElement('button');
  music.type = 'button';
  music.className = 'icon-btn';
  const setMusicState = (playing: boolean): void => {
    const label = playing ? '暂停音乐' : '播放音乐';
    music.setAttribute('aria-label', label);
    music.setAttribute('data-tooltip', label);
    music.replaceChildren(createSvgIcon(playing ? 'pause' : 'play', 18));
  };
  setMusicState(false);
  const replay = document.createElement('button');
  replay.type = 'button';
  replay.className = 'icon-btn';
  replay.setAttribute('aria-label', '重播开场与星星音效');
  replay.setAttribute('data-tooltip', '重播开场与星星音效');
  replay.append(createSvgIcon('star', 18));
  replay.disabled = true;
  const sceneToggle = document.createElement('button');
  sceneToggle.type = 'button';
  sceneToggle.className = 'icon-btn';
  const syncSceneButton = (): void => {
    const is2D = activeTheme === 'woodland-cabin';
    const label = is2D ? '切换至 3D 环绕雪村' : '切换至 2D 电影雪村';
    sceneToggle.setAttribute('aria-label', label);
    sceneToggle.setAttribute('data-tooltip', label);
    sceneToggle.setAttribute('aria-pressed', String(is2D));
    sceneToggle.classList.toggle('is-active', is2D);
    sceneToggle.replaceChildren(createSvgIcon('layers', 18));
  };
  syncSceneButton();
  sceneToggle.disabled = true;
  void textures.ready(otherTheme()).then((ready) => {
    sceneToggle.disabled = !ready;
    if (!ready) sceneToggle.remove();
  });
  sceneToggle.addEventListener('click', () => {
    sceneToggle.blur();
    activeTheme = otherTheme();
    background.setTheme(activeTheme);
    arrivalForest.setTheme(activeTheme);
    rig.setSceneMode(activeTheme);
    syncSceneButton();
    wakeDock();
  });
  dock.append(replay, music, sceneToggle);
  const soundHint = document.createElement('div');
  soundHint.className = 'whisper-hint';
  soundHint.setAttribute('aria-hidden', 'true');
  // Gesture gate that holds the ceremony at the summon star until the finger heart is held.
  const summonGate = document.createElement('button');
  summonGate.type = 'button';
  summonGate.className = 'summon-gate glass-surface';
  const summonGateLabel = document.createElement('span');
  summonGateLabel.className = 'summon-gate__label';
  const summonGateCharge = document.createElement('span');
  summonGateCharge.className = 'summon-gate__charge';
  summonGate.append(createSvgIcon('heart', 16), summonGateLabel, summonGateCharge);
  hud.append(dock, soundHint, summonGate);
  appRoot.append(hud);

  const audioEngine = new AudioEngine({ onStateChange: ({ playing }) => setMusicState(playing) }, config.gift.song);
  let unboxOpened = false;
  let waitElapsed = 0;
  let unboxStartPose: CameraPose | undefined;
  let timelineSec = 0;
  let playedUnbox = false;
  let triggeredUnboxBurst = false;
  let triggeredTouchdownBurst = false;
  let playedArrival = false;
  let playedCrest = false;
  let sleighTriggered = false;
  let playedSleigh = false;
  let summonGateReleased = false;
  let summonGateStart = -1;
  let summonGateHeldSec = 0;
  let summonFallbackAllowed = false;
  let summonSeenAt = -Infinity;
  let summonConfirmedAt = -Infinity;
  let playedSummon = false;
  let apexPressStart: number | null = null;
  let summonGateVisible = false;
  let summonGateClickable = false;
  let summonGateCharging = false;
  let summonGateChargeText = '';
  let fireworksStarted = false;
  let fireworkBloomFlash = 0;
  const playedLandings = Array<boolean>(OPENING_IMPACT_COUNT).fill(false);
  const heroWorldPos = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let lastActiveCamera: THREE.Camera = camera;

  let cueAudioAvailable = true;
  let musicRequested = true;
  let musicStarting = false;
  let firstAudioReady = false;
  let soundHintVisible = false;
  let soundHintText = '';
  let palmWaveStart = -Infinity;
  let boxHovered = false;

  // Auto-hide bottom dock smoothly during immersive cinema viewing; wake near bottom edge!
  let dockIdleTimer: number | undefined;
  let pointerInDockZone = false;

  const scheduleDockHide = (delayMs = DOCK_IDLE_HIDE_MS): void => {
    window.clearTimeout(dockIdleTimer);
    if (!unboxOpened || pointerInDockZone) return;
    dockIdleTimer = window.setTimeout(() => {
      if (unboxOpened && !pointerInDockZone) {
        dock.classList.add('is-idle');
      }
    }, delayMs);
  };

  const wakeDock = (delayMs = DOCK_IDLE_HIDE_MS): void => {
    dock.classList.remove('is-idle');
    scheduleDockHide(delayMs);
  };

  dock.addEventListener('pointerenter', () => {
    pointerInDockZone = true;
    window.clearTimeout(dockIdleTimer);
    dock.classList.remove('is-idle');
  });
  dock.addEventListener('pointerleave', () => {
    pointerInDockZone = false;
    scheduleDockHide(DOCK_IDLE_HIDE_MS);
  });

  const syncBoxHover = (): void => {
    const activeHover = !unboxOpened && boxHovered;
    arrivalGiftBox.setHovered(activeHover);
    canvasHost.style.cursor = activeHover ? 'pointer' : '';
  };

  const unlockAudio = (): void => {
    if (!cueAudioAvailable) return;
    try {
      audioEngine.unlockSync();
    } catch (err) {
      cueAudioAvailable = false;
      console.warn('[audio] Opening sound unavailable:', err);
    }
  };
  const tryOpeningCue = (cue: StarCue, bounce = 0): boolean => {
    if (!cueAudioAvailable) return false;
    try {
      return audioEngine.playOpeningCue(cue, bounce);
    } catch (err) {
      cueAudioAvailable = false;
      console.warn('[audio] Opening sound unavailable:', err);
      return false;
    }
  };
  const checkAudioReady = (): boolean => {
    if (!cueAudioAvailable) return false;
    try {
      return audioEngine.canPlaySound();
    } catch (err) {
      cueAudioAvailable = false;
      console.warn('[audio] Audio initialization failed:', err);
      return false;
    }
  };
  const startMusic = (): void => {
    if (!musicRequested || musicStarting || audioEngine.isPlaying()) return;
    musicStarting = true;
    void audioEngine.startDefault().catch((err) => {
      musicRequested = false;
      console.error('[audio] Playback error:', err);
    }).finally(() => {
      musicStarting = false;
    });
  };

  const handCamera = createTreeCamera(dock, hud, {
    onBeforeStart: () => {
      unlockAudio();
      if (unboxOpened) wakeDock();
    },
  });

  const resetPlaybackFlags = (): void => {
    rig.resetStageRotation();
    timelineSec = 0;
    playedUnbox = false;
    triggeredUnboxBurst = false;
    triggeredTouchdownBurst = false;
    playedArrival = false;
    playedCrest = false;
    sleighTriggered = false;
    playedSleigh = false;
    summonGateReleased = false;
    summonGateStart = -1;
    summonGateHeldSec = 0;
    summonFallbackAllowed = false;
    summonSeenAt = -Infinity;
    summonConfirmedAt = -Infinity;
    playedSummon = false;
    hasInkOrigin = false;
    ceremonyEffects?.clear();
    apexPressStart = null;
    fireworksStarted = false;
    fireworkBloomFlash = 0;
    playedLandings.fill(false);
    palmWaveStart = -Infinity;
    replay.disabled = true;
    festiveStage.resetOpeningTrail();
    fireworks.reset();
    santaSleigh.reset();
    starWish?.update(-1);
    rig.frameGift(0);
    if (hasGift) updateGiftLetter(-1);
  };

  const openGiftBox = (): void => {
    if (unboxOpened) return;
    const liveWait = evaluateGiftUnbox(0, false, waitElapsed, undefined, activeTheme === 'woodland-cabin');
    unboxStartPose = { eye: liveWait.eye, target: liveWait.target, fov: liveWait.fov };
    unboxOpened = true;
    boxHovered = false;
    syncBoxHover();
    hud.classList.remove('is-waiting-unbox');
    handCamera.setStage('opening');
    resetPlaybackFlags();
    unlockAudio();
    playedUnbox = tryOpeningCue('unbox');
    startMusic();
    // Show dock briefly on transition, then fade gently away so the winter cinema frame stays pure!
    wakeDock(2200);
  };

  const restartOpening = (): void => {
    unboxStartPose = undefined;
    waitElapsed = 0;
    unboxOpened = true;
    hud.classList.remove('is-waiting-unbox');
    handCamera.setStage('opening');
    resetPlaybackFlags();
    unlockAudio();
    playedUnbox = tryOpeningCue('unbox');
    startMusic();
    wakeDock(1800);
  };

  const releaseSummonGate = (): void => {
    if (summonGateReleased) return;
    summonGateReleased = true;
    summonConfirmedAt = elapsed;
    apexPressStart = null;
  };

  const apexWorld = new THREE.Vector3();
  const isNearApexStar = (clientX: number, clientY: number): boolean => {
    const rect = canvasHost.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return false;
    apexWorld.set(0, TREE_APEX_Y, 0);
    stageGroup.localToWorld(apexWorld);
    apexWorld.project(lastActiveCamera);
    const sx = rect.left + (apexWorld.x * 0.5 + 0.5) * rect.width;
    const sy = rect.top + (1 - (apexWorld.y * 0.5 + 0.5)) * rect.height;
    return Math.hypot(clientX - sx, clientY - sy) <= 64;
  };

  summonGate.addEventListener('click', () => {
    summonGate.blur();
    if (summonFallbackAllowed) releaseSummonGate();
  });

  replay.addEventListener('click', () => {
    replay.blur();
    restartOpening();
  });
  music.addEventListener('click', () => {
    music.blur();
    unlockAudio();
    wakeDock();
    if (musicStarting) return;
    musicRequested = !audioEngine.isPlaying();
    if (!musicRequested) audioEngine.pause();
  });

  const hitTestGiftBox = (clientX: number, clientY: number): boolean => {
    if (unboxOpened) return false;
    const rect = canvasHost.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return false;
    pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(pointerNdc, lastActiveCamera);
    return raycaster.intersectObjects(arrivalGiftBox.hitTargets, false).length > 0;
  };

  const events = new AbortController();
  const { signal } = events;
  window.addEventListener('pointerdown', (evt) => {
    if (!firstAudioReady && unboxOpened && evt.pointerType === 'mouse' && evt.button === 0) unlockAudio();
    if (unboxOpened && evt.clientY >= window.innerHeight * 0.78) {
      wakeDock();
    }
  }, { signal, capture: true });
  window.addEventListener('pointerup', () => {
    if (!firstAudioReady && unboxOpened) unlockAudio();
  }, { signal, capture: true });
  window.addEventListener('click', () => {
    if (!firstAudioReady && unboxOpened) unlockAudio();
  }, { signal, capture: true });
  window.addEventListener('keydown', (evt) => {
    if (!unboxOpened && (evt.key === 'Enter' || evt.key === ' ')) {
      openGiftBox();
      return;
    }
    if (!firstAudioReady && unboxOpened) unlockAudio();
  }, { signal, capture: true });

  let press: { id: number; x: number; y: number; start: number; moved: boolean } | null = null;
  canvasHost.addEventListener('pointerdown', (evt) => {
    if (!evt.isPrimary || evt.button !== 0) return;
    if (!unboxOpened) {
      if (hitTestGiftBox(evt.clientX, evt.clientY)) {
        sparkles.burst(evt.clientX, evt.clientY, 24);
        openGiftBox();
      }
      return;
    }
    if (summonFallbackAllowed && !summonGateReleased && isNearApexStar(evt.clientX, evt.clientY)) {
      apexPressStart = performance.now();
    }
    press = { id: evt.pointerId, x: evt.clientX, y: evt.clientY, start: performance.now(), moved: false };
  }, { signal });
  window.addEventListener('pointermove', (evt) => {
    if (!unboxOpened) {
      const hit = hitTestGiftBox(evt.clientX, evt.clientY);
      if (hit !== boxHovered) {
        boxHovered = hit;
        syncBoxHover();
      }
      return;
    }
    const nearBottom = evt.clientY >= window.innerHeight * 0.78;
    if (nearBottom) {
      wakeDock();
    } else if (!pointerInDockZone && !dock.classList.contains('is-idle') && dockIdleTimer === undefined) {
      scheduleDockHide();
    }
    if (!press || evt.pointerId !== press.id) return;
    press.moved ||= Math.hypot(evt.clientX - press.x, evt.clientY - press.y) > 8;
    if (press.moved) {
      apexPressStart = null;
      sparkles.trail(evt.clientX, evt.clientY);
    }
  }, { signal, passive: true });
  window.addEventListener('pointerup', (evt) => {
    if (!press || evt.pointerId !== press.id) return;
    if (!press.moved && performance.now() - press.start <= 340) sparkles.burst(evt.clientX, evt.clientY, 18);
    press = null;
    apexPressStart = null;
  }, { signal });
  window.addEventListener('pointercancel', (evt) => {
    if (press?.id === evt.pointerId) press = null;
    apexPressStart = null;
  }, { signal });
  canvasHost.addEventListener('contextmenu', (evt) => evt.preventDefault(), { signal });

  window.addEventListener('resize', () => {
    const width = canvasHost.clientWidth || window.innerWidth;
    const height = canvasHost.clientHeight || window.innerHeight;
    renderer.resize(width, height);
    rig.resize(width, height);
    sparkles.resize(width, height);
    starWish?.resize();
    ceremonyEffects?.resize(width, height);
  }, { signal });

  let lastFrameMs = performance.now();
  let elapsed = 0;
  let rafId = 0;
  document.addEventListener('visibilitychange', () => {
    lastFrameMs = performance.now();
    audioEngine.setVisibilityPaused(document.hidden);
    handCamera.setPaused(document.hidden);
    if (document.hidden) {
      press = null;
      apexPressStart = null;
    }
  }, { signal });

  const dispose = (): void => {
    window.clearTimeout(dockIdleTimer);
    cancelAnimationFrame(rafId);
    events.abort();
    audioEngine.dispose();
    snow.dispose();
    festiveStage.dispose();
    fireworks.dispose();
    santaSleigh.dispose();
    ornaments.dispose();
    giftCraft.dispose();
    tree.dispose();
    background.dispose();
    arrivalGiftBox.dispose();
    arrivalForest.dispose();
    sparkles.dispose();
    ceremonyEffects?.dispose();
    starWish?.dispose();
    rig.dispose();
    renderer.dispose();
    hud.remove();
  };
  window.addEventListener('pagehide', (evt) => {
    handCamera.dispose();
    if (!evt.persisted) dispose();
  }, { signal });

  const tick = (now: number): void => {
    rafId = requestAnimationFrame(tick);
    const rawDt = (now - lastFrameMs) / 1000;
    lastFrameMs = now;
    if (document.hidden || appRoot.classList.contains('needs-landscape')) return;

    const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);
    elapsed += dt;
    const audioReady = checkAudioReady();
    if (unboxOpened && audioReady && !firstAudioReady) {
      firstAudioReady = true;
    }

    const preArrivalTime = unboxOpened ? timelineSec - UNBOX_DURATION_SEC : -1;
    const preCeremonyCompleted =
      unboxOpened && preArrivalTime - STAR_ARRIVAL_DURATION_SEC >= OPENING_DURATION_SEC;
    // The ceremony is held at the summon star until the finger heart (or a fallback) releases it.
    const gateHolding =
      unboxOpened &&
      !summonGateReleased &&
      (summonGateStart >= 0 || preArrivalTime - STAR_ARRIVAL_DURATION_SEC >= SUMMON_START_SEC);
    const hand = handCamera.sample(now, preCeremonyCompleted, !unboxOpened, gateHolding);
    if (!unboxOpened && hand.unboxTriggered) {
      openGiftBox();
    }
    if (hand.summon.acquired) summonSeenAt = elapsed;
    if (gateHolding && hand.summon.completed) {
      releaseSummonGate();
    }

    if (gateHolding) {
      // Bank the held time so the ceremony resumes exactly where it paused instead of jumping
      // ahead by however long the gate was waiting.
      summonGateHeldSec += dt;
      if (summonGateStart < 0) summonGateStart = now;
      if (!summonFallbackAllowed && (!hand.active || now - summonGateStart >= SUMMON_GATE_FALLBACK_MS)) {
        summonFallbackAllowed = true;
      }
    }
    let gateCharge = hand.summon.progress;
    if (apexPressStart !== null) {
      const held = now - apexPressStart;
      if (held >= APEX_LONG_PRESS_MS) {
        releaseSummonGate();
      } else {
        gateCharge = Math.max(gateCharge, held / APEX_LONG_PRESS_MS);
      }
    }
    const confirmationAge = elapsed - summonConfirmedAt;
    if (!playedSummon && confirmationAge < 0.3 && audioReady) {
      playedSummon = tryOpeningCue('summon');
    }
    if (gateHolding) {
      const label = !hand.active
        ? '召唤圣诞老人'
        : summonFallbackAllowed
          ? '比心或轻点召唤圣诞老人'
          : '单手比心召唤圣诞老人';
      if (summonGateLabel.textContent !== label) summonGateLabel.textContent = label;
      const chargeText = `scaleX(${gateCharge.toFixed(2)})`;
      if (summonGateChargeText !== chargeText) {
        summonGateChargeText = chargeText;
        summonGateCharge.style.transform = chargeText;
      }
    }
    const gateVisible = gateHolding && !summonGateReleased;
    const gateClickable = gateVisible && summonFallbackAllowed;
    const gateCharging = gateVisible && (hand.summon.charging || gateCharge > 0.02);
    if (gateVisible !== summonGateVisible) {
      summonGateVisible = gateVisible;
      summonGate.classList.toggle('is-visible', gateVisible);
    }
    if (gateClickable !== summonGateClickable) {
      summonGateClickable = gateClickable;
      summonGate.classList.toggle('is-clickable', gateClickable);
    }
    if (gateCharging !== summonGateCharging) {
      summonGateCharging = gateCharging;
      summonGate.classList.toggle('is-charging', gateCharging);
    }

    const nextHint = !unboxOpened
      ? hand.active
        ? '双手拉开，或张开手掌拆开礼盒'
        : ''
      : gateHolding
        ? ''
        : cueAudioAvailable && !firstAudioReady && timelineSec > 0.75
          ? '轻点画面开启声音'
          : '';
    const nextHintVisible = nextHint.length > 0;
    if (soundHintText !== nextHint) {
      soundHintText = nextHint;
      soundHint.textContent = nextHint;
    }
    if (soundHintVisible !== nextHintVisible) {
      soundHintVisible = nextHintVisible;
      soundHint.classList.toggle('is-visible', nextHintVisible);
      soundHint.setAttribute('aria-hidden', String(!nextHintVisible));
    }

    if (unboxOpened) {
      timelineSec += dt;
    } else {
      waitElapsed += dt;
    }

    const inUnbox = !unboxOpened || timelineSec < UNBOX_DURATION_SEC;
    const unbox = inUnbox
      ? evaluateGiftUnbox(timelineSec, unboxOpened, waitElapsed, unboxStartPose, activeTheme === 'woodland-cabin')
      : null;
    const arrivalTime = unboxOpened ? timelineSec - UNBOX_DURATION_SEC : -1;
    const ceremonyTime = arrivalTime - STAR_ARRIVAL_DURATION_SEC - summonGateHeldSec;
    const arrival = !inUnbox && ceremonyTime < 0 ? evaluateStarArrival(arrivalTime) : null;
    const opening = evaluateOpeningChoreography(ceremonyTime, unboxOpened && !inUnbox);

    if (unbox) {
      opening.heroVisible = unbox.starVisible;
      opening.heroPos = unbox.starPos;
    } else if (arrival) {
      opening.heroVisible = true;
      opening.heroPos = arrival.hero;
    }

    if (unbox && unbox.state === 'unboxing' && !triggeredUnboxBurst && timelineSec >= 0.44) {
      triggeredUnboxBurst = true;
      festiveStage.triggerStarBurst(GIFT_BOX_POS.x, GIFT_BOX_POS.y + 0.55, GIFT_BOX_POS.z, 48);
    }

    if (unboxOpened && !inUnbox && !arrival && !triggeredTouchdownBurst && ceremonyTime >= 0) {
      triggeredTouchdownBurst = true;
      festiveStage.triggerStarBurst(4.39, -4.55, 0, 44);
    }

    // The summon star crowns the apex: a starlight burst, and Santa's sleigh condenses out of it.
    if (unboxOpened && !sleighTriggered && ceremonyTime >= SUMMON_END_SEC) {
      sleighTriggered = true;
      festiveStage.triggerStarBurst(0, 5.42, 0, 44);
      santaSleigh.triggerTransition();
    }
    if (sleighTriggered && !playedSleigh && audioReady && ceremonyTime < SUMMON_END_SEC + 1.2) {
      playedSleigh = tryOpeningCue('sleigh');
    }
    // Silent far-sky encore: only when a wishing star crowns the apex and the cooldown has elapsed.
    if (opening.climbingApexPulse && santaSleigh.readyForEncore()) {
      santaSleigh.triggerEncore();
    }

    // Silky tree-to-blessing transition: the tree glides left while Santa's stardust wakes the text.
    const glideRaw = unboxOpened ? (ceremonyTime - TREE_SLIDE_START_SEC) / LETTER_GLIDE_SEC : 0;
    rig.frameGift(smootherstep(glideRaw));
    let letterElapsed = -1;
    if (hasGift) {
      letterElapsed = unboxOpened ? ceremonyTime - LETTER_WAKE_SEC : -1;
      updateGiftLetter(letterElapsed);
    }

    // Launch Grand Finale Fireworks Show right as the final blessing signature finishes writing!
    if (unboxOpened && !fireworksStarted) {
      if (hasGift) {
        const totalLetterSec = getGiftLetterDuration();
        if (letterElapsed >= 0 && totalLetterSec > 0 && letterElapsed >= totalLetterSec + 0.65) {
          fireworksStarted = true;
          fireworks.start();
        }
      } else if (starWish && ceremonyTime - LETTER_WAKE_SEC >= starWish.duration + 0.35) {
        fireworksStarted = true;
        fireworks.start();
      }
    }

    if (unboxOpened && audioReady && unbox && !playedUnbox && timelineSec < 0.5) {
      playedUnbox = tryOpeningCue('unbox');
    }
    if (unboxOpened && audioReady && arrival && !playedArrival && arrivalTime < 0.9) {
      playedArrival = tryOpeningCue('arrival');
    }
    if (
      unboxOpened &&
      audioReady &&
      arrival &&
      !playedCrest &&
      arrivalTime >= STAR_FOREST_EXIT_SEC - 0.35 &&
      arrivalTime < STAR_FOREST_EXIT_SEC + 0.55
    ) {
      playedCrest = tryOpeningCue('crest');
    }
    for (let i = 0; i < opening.ripples.length; i++) {
      const progress = opening.ripples[i].progress;
      if (unboxOpened && audioReady && !playedLandings[i] && progress >= 0 && progress < 0.26) {
        playedLandings[i] = tryOpeningCue('land', i);
      }
    }
    if (unboxOpened && audioReady) startMusic();
    if (opening.completed) {
      handCamera.setStage(gateHolding ? 'summon' : 'tree');
      if (replay.disabled) replay.disabled = false;
    }

    const audio = audioEngine.sample(dt);
    if (hand.lightTree) palmWaveStart = elapsed;
    const waveProgress = (elapsed - palmWaveStart) / 1.65;
    const palmWave = waveProgress <= 1.29 ? waveProgress : -1;

    if (!inUnbox && !arrival) rig.updateCameraRig(dt, audio.mid, hand.offset);
    const activeCamera = rig.frameArrival(arrival, ceremonyTime, unbox);
    lastActiveCamera = activeCamera;

    arrivalGiftBox.update(
      dt,
      elapsed,
      unbox,
      arrival ? arrivalTime : null,
      !unboxOpened ? hand.unboxPull : 0
    );

    if (unbox && !unbox.starVisible) {
      arrivalGiftBox.getLightWorld(heroWorldPos);
    } else if (unbox) {
      heroWorldPos.set(unbox.starPos.x, unbox.starPos.y, unbox.starPos.z);
      stageGroup.localToWorld(heroWorldPos);
    } else if (arrival) {
      heroWorldPos.set(arrival.hero.x, arrival.hero.y, arrival.hero.z);
      stageGroup.localToWorld(heroWorldPos);
    }

    const forestTime = unbox ? 0 : arrival ? arrivalTime : null;
    const plateBlend = !unboxOpened || inUnbox
      ? 0
      : arrival
        ? THREE.MathUtils.smoothstep(arrivalTime, 0.15, 1.35)
        : 1;
    if (plateBlend > 0.01) {
      rig.getParallax(parallaxVec).multiplyScalar(plateBlend);
    } else {
      parallaxVec.set(0, 0);
    }
    // Compute deep-midnight -> moving-starlight -> radial-wave awakening envelope (0 -> 1)
    let worldAwake = 0;
    let lightWaveProgress = 0;
    if (!unboxOpened) {
      worldAwake = 0;
      lightWaveProgress = 0;
    } else if (inUnbox) {
      worldAwake = unbox ? unbox.beamIntensity * 0.09 + unbox.shockwave * 0.06 : 0.08;
      lightWaveProgress = 0;
    } else if (arrival) {
      worldAwake = 0.08 + arrival.progress * 0.08;
      lightWaveProgress = 0;
    } else {
      const spiralU = Math.max(0, Math.min(1, ceremonyTime / OPENING_DURATION_SEC));
      const smoothSpiral = spiralU * spiralU * (3 - 2 * spiralU);
      worldAwake = 0.16 + 0.84 * smoothSpiral;
      lightWaveProgress = Math.min(1, Math.pow(Math.max(0, Math.min(1, ceremonyTime / 4.35)), 1.28));
    }
    const waveRadius = lightWaveProgress * 145.0;
    rig.setWorldLight(worldAwake);

    arrivalForest.update(
      forestTime,
      elapsed,
      heroWorldPos,
      opening,
      stageGroup,
      activeCamera,
      plateBlend,
      parallaxVec,
      worldAwake,
      waveRadius
    );

    fireworkBloomFlash = Math.max(0, fireworkBloomFlash - dt * 1.6);
    fireworks.update(dt, elapsed, (intensity) => {
      // Firework sparks are already HDR (1.9~2.25), so the global bloom only needs a light nudge;
      // a strong lift here bleaches the foreground tree core.
      fireworkBloomFlash = Math.min(0.08, fireworkBloomFlash + 0.06 * intensity);
      if (audioReady) {
        tryOpeningCue('firework', intensity);
      }
    });
    santaSleigh.update(dt, elapsed, activeCamera);

    const recognitionFlash = hand.summon.charging ? Math.max(0, 1 - (elapsed - summonSeenAt) / 0.26) : 0;
    const confirmationFlash = Math.max(0, 1 - confirmationAge / 0.27);
    const summonGlow = Math.max(recognitionFlash, confirmationFlash);
    ceremonyEffects?.clear();
    if (ceremonyEffects && ((gateVisible && hand.summon.charging) || confirmationFlash > 0)) {
      activeCamera.updateMatrixWorld();
      projectedApex.set(apex.x, apex.y, apex.z);
      stageGroup.localToWorld(projectedApex).project(activeCamera);
      const center = {
        x: (projectedApex.x * 0.5 + 0.5) * canvasHost.clientWidth,
        y: (0.5 - projectedApex.y * 0.5) * canvasHost.clientHeight,
      };
      if (confirmationFlash > 0) {
        ceremonyEffects.confirm(center, confirmationFlash);
      } else {
        ceremonyEffects.ring(center, hand.summon.progress, recognitionFlash);
      }
    }

    const inkProgress = (ceremonyTime - LETTER_WAKE_SEC + INK_SPARK_FLIGHT_SEC) / INK_SPARK_FLIGHT_SEC;
    if (ceremonyEffects && inkProgress >= 0 && inkProgress <= 1) {
      if (!hasInkOrigin && santaSleigh.getPrimaryTrailOrigin(projectedTrail)) {
        activeCamera.updateMatrixWorld();
        projectedTrail.project(activeCamera);
        inkOrigin.set(projectedTrail.x * 0.5 + 0.5, 0.5 - projectedTrail.y * 0.5);
        hasInkOrigin = true;
      }
      const stroke = hasGift ? getGiftFirstStroke() : starWish?.getFirstStrokePoint();
      if (hasInkOrigin && stroke) {
        const origin = { x: inkOrigin.x * canvasHost.clientWidth, y: inkOrigin.y * canvasHost.clientHeight };
        ceremonyEffects.carryInk(origin, stroke, smootherstep(inkProgress));
      }
    }

    const unboxBloomBoost =
      (unbox ? unbox.beamIntensity * 0.24 : 0) + (!unboxOpened ? hand.unboxPull * 0.18 : 0);
    renderer.setBloomStrength(
      0.22 + audio.beat * 0.20 + opening.apexFlash * 0.34 + unboxBloomBoost + fireworkBloomFlash
    );
    activeCamera.updateMatrixWorld();
    heroScreenPos.copy(heroWorldPos).project(activeCamera);
    bgLighting.worldAwake = worldAwake;
    bgLighting.waveProgress = lightWaveProgress;
    bgLighting.boxSpot = !unboxOpened ? 1.0 : inUnbox ? Math.max(0, 1 - (unbox?.boxDissolve ?? 1)) : 0.0;
    bgLighting.starSpot =
      unbox && unbox.starVisible
        ? 0.85
        : arrival
          ? 1.0
          : ceremonyTime >= 0 && ceremonyTime < 1.2
            ? 1 - ceremonyTime / 1.2
            : 0.0;
    bgLighting.heroScreenX = heroScreenPos.x * 0.5 + 0.5;
    bgLighting.heroScreenY = 0.5 - heroScreenPos.y * 0.5;
    background.update(dt, activeCamera, plateBlend, parallaxVec, fireworkBloomFlash, bgLighting);
    snow.update(dt, elapsed, false, activeCamera, activeTheme === 'woodland-cabin');
    festiveStage.update(
      dt,
      elapsed,
      'FORMED',
      opening,
      audio.beat,
      activeCamera,
      palmWave,
      unbox ? 0.12 : arrival?.progress,
      unbox ? unbox.starSpinBoost : 0,
      summonGlow
    );
    const treeStageActive = !inUnbox && !arrival;
    if (treeStageActive) {
      ornaments.update(dt, elapsed, 'FORMED', opening, audio.beat);
      ornaments.group.visible = opening.treeGrowth > 0.02;
    } else {
      ornaments.group.visible = false;
    }
    tree.setOpeningVisuals(opening, palmWave);
    tree.sprite.visible = treeStageActive;

    try {
      tree.update(renderer.renderer, dt, elapsed, audio);
      sparkles.update(dt);
      renderer.render(scene, activeCamera);
    } catch (error) {
      handCamera.dispose();
      dispose();
      onSceneError(error);
      return;
    }
    starWish?.update(ceremonyTime - LETTER_WAKE_SEC);
  };
  rafId = requestAnimationFrame(tick);
}
