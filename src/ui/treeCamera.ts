import type { CameraStatus } from '../types';
import {
  computeMirroredPalmOffset,
  countExtendedFingers,
  evaluateGiftUnboxGesture,
  isFingerHeart,
} from '../vision/gestureClassifier';
import { LocalHandTracker } from '../vision/handTracker';
import { createSummonCharge } from '../vision/summonCharge';
import { createSvgIcon } from './icons';

export type CameraPromptStage = 'unbox' | 'opening' | 'summon' | 'tree';

export interface TreeCameraOptions {
  onBeforeStart?: () => void;
}

export function createTreeCamera(
  dock: HTMLElement,
  hud: HTMLElement,
  options: TreeCameraOptions = {}
) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-btn camera-btn';
  button.append(createSvgIcon('camera', 18));

  const preview = document.createElement('aside');
  preview.className = 'camera-widget glass-surface';
  const caption = document.createElement('div');
  caption.className = 'camera-header';
  const frame = document.createElement('div');
  frame.className = 'camera-preview-frame';
  const video = document.createElement('video');
  video.className = 'camera-video';
  frame.append(video);
  preview.append(caption, frame);

  const notice = document.createElement('div');
  notice.className = 'toast-banner glass-surface';
  notice.setAttribute('role', 'status');
  dock.append(button);
  hud.append(preview, notice);

  let tracker: LocalHandTracker | null = null;
  let noticeTimer: number | undefined;
  let currentStatus: CameraStatus = 'idle';
  let promptStage: CameraPromptStage = 'unbox';

  // Tree-lighting palm gesture latch
  let openSince: number | null = null;
  let closedSince: number | null = null;
  let palmLatched = false;

  // Gift-unboxing gesture trackers (two-hand pull apart OR single-hand open palm charge)
  let twoHandHighSince: number | null = null;
  let singleOpenSince: number | null = null;

  // Finger-heart charge that summons Santa's sleigh
  const heartCharge = createSummonCharge();

  const syncLabels = (): void => {
    const active = currentStatus === 'active';
    const loading = currentStatus === 'loading';
    const label = active
      ? '关闭摄像头手势'
      : loading
        ? '正在启动摄像头'
        : promptStage === 'unbox'
          ? '开启摄像头 · 手势拆礼'
          : '开启摄像头手势';
    button.setAttribute('aria-label', label);
    button.setAttribute('data-tooltip', label);
    button.setAttribute('aria-pressed', String(active));
    button.classList.toggle('is-cam-on', active);
    button.disabled = loading;
    preview.classList.toggle('is-visible', loading || active);
    caption.textContent = loading
      ? '正在启动本地手势识别…'
      : promptStage === 'unbox'
        ? '双手向两侧拉开 · 或张开手掌拆开礼盒'
        : promptStage === 'opening'
          ? '礼盒已开启 · 静赏流星点亮圣诞树'
          : promptStage === 'summon'
            ? '单手比心 ♥ 召唤圣诞老人 · 画面仅在本机识别'
            : '手掌左右移动转动视角 · 张开手掌涌起流光';
  };

  const setStatus = (status: CameraStatus): void => {
    currentStatus = status;
    syncLabels();

    window.clearTimeout(noticeTimer);
    notice.classList.remove('is-visible');
    if (status === 'denied' || status === 'unavailable' || status === 'missing-model') {
      const reason = status === 'denied' ? '摄像头未授权' : '摄像头暂不可用';
      notice.textContent = promptStage === 'unbox' ? `${reason} · 轻点礼盒` : reason;
      notice.classList.add('is-visible');
      noticeTimer = window.setTimeout(() => notice.classList.remove('is-visible'), 4200);
    }
  };
  setStatus('idle');

  button.addEventListener('click', async () => {
    button.blur();
    // Synchronously unlock Web Audio on this click so gesture-triggered unboxing plays full sound!
    options.onBeforeStart?.();
    const current = (tracker ??= new LocalHandTracker(video, { onStatusChange: setStatus }));
    if (current.isActive()) {
      current.stop();
      return;
    }

    current.primeVideoPlay();
    try {
      await current.start();
    } catch (err) {
      if (tracker !== current) return;
      current.stop();
      setStatus('unavailable');
      console.warn('[camera] Hand tracking unavailable:', err);
    }
  });

  return {
    setStage(stage: CameraPromptStage) {
      if (promptStage === stage) return;
      promptStage = stage;
      if (stage !== 'unbox') {
        twoHandHighSince = null;
        singleOpenSince = null;
        notice.classList.remove('is-visible');
      }
      if (stage !== 'summon') heartCharge.reset();
      syncLabels();
    },
    isActive() {
      return Boolean(tracker?.isActive());
    },
    sample(now: number, canLightTree: boolean, canUnbox = false, canSummon = false) {
      const active = Boolean(tracker?.isActive());
      const hands = active ? tracker!.detect(now) : [];

      let unboxPull = 0;
      let unboxTriggered = false;
      if (canUnbox && active) {
        const g = evaluateGiftUnboxGesture(hands);
        if (g.handsDetected >= 2) {
          singleOpenSince = null;
          unboxPull = g.twoHandPull;
          if (g.twoHandPull >= 0.8) {
            twoHandHighSince ??= now;
            if (now - twoHandHighSince >= 120) {
              unboxTriggered = true;
            }
          } else {
            twoHandHighSince = null;
          }
        } else if (g.handsDetected === 1 && g.openPalm) {
          twoHandHighSince = null;
          singleOpenSince ??= now;
          const elapsedOpen = now - singleOpenSince;
          unboxPull = Math.min(1, elapsedOpen / 360);
          if (elapsedOpen >= 360) {
            unboxTriggered = true;
          }
        } else {
          twoHandHighSince = null;
          singleOpenSince = null;
        }
      } else {
        twoHandHighSince = null;
        singleOpenSince = null;
      }

      const openPalm = canLightTree && hands.some((hand) => countExtendedFingers(hand) === 4);
      let lightTree = false;
      if (openPalm) {
        closedSince = null;
        openSince ??= now;
        if (!palmLatched && now - openSince >= 320) {
          palmLatched = true;
          lightTree = true;
        }
      } else {
        openSince = null;
        closedSince ??= now;
        if (!canLightTree || now - closedSince >= 230) palmLatched = false;
      }

      const summon = heartCharge.update(now, canSummon && active && hands.some(isFingerHeart), canSummon && active);

      return {
        offset: computeMirroredPalmOffset(hands),
        lightTree,
        unboxPull,
        unboxTriggered,
        summon,
        active,
      };
    },
    setPaused(paused: boolean) {
      tracker?.setPaused(paused);
      if (paused) {
        openSince = null;
        twoHandHighSince = null;
        singleOpenSince = null;
        heartCharge.reset();
      }
    },
    dispose() {
      tracker?.dispose();
      tracker = null;
      setStatus('idle');
    },
  };
}
