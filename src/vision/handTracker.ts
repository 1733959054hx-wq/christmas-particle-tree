import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type { CameraStatus, Point3D } from '../types';

export interface HandTrackerCallbacks {
  onStatusChange?: (status: CameraStatus, message?: string) => void;
}

const MIN_INFERENCE_INTERVAL_MS = 55; // ~18 fps inference throttle

function resolveAssetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanRel = relativePath.replace(/^\/+/, '');
  return `${normalizedBase}${cleanRel}`;
}

export class LocalHandTracker {
  private readonly video: HTMLVideoElement;
  private readonly callbacks: HandTrackerCallbacks;

  private landmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private status: CameraStatus = 'idle';
  private delegate: 'GPU' | 'CPU' | 'OFF' = 'OFF';
  private lastInferenceMs = 0;
  private lastVideoTime = -1;
  private paused = false;
  private disposed = false;
  private startingPromise: Promise<boolean> | null = null;
  private latestHands: Point3D[][] = [];

  constructor(videoElement: HTMLVideoElement, callbacks: HandTrackerCallbacks = {}) {
    this.video = videoElement;
    this.callbacks = callbacks;

    // Ensure full iOS Safari / WeChat WebView compatibility attributes
    this.video.muted = true;
    this.video.autoplay = true;
    this.video.playsInline = true;
    this.video.setAttribute('playsinline', '');
    this.video.setAttribute('webkit-playsinline', 'true');
    this.video.setAttribute('muted', '');
    this.video.setAttribute('autoplay', '');
  }

  getStatus(): CameraStatus {
    return this.status;
  }

  getDelegate(): 'GPU' | 'CPU' | 'OFF' {
    return this.delegate;
  }

  isActive(): boolean {
    return this.status === 'active' && Boolean(this.stream) && Boolean(this.landmarker);
  }

  /**
   * Call synchronously inside user click / WeixinJSBridgeReady handlers so mobile WebViews unlock video playback.
   */
  primeVideoPlay(): void {
    if (this.video.srcObject) {
      this.video.play().catch(() => {});
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.latestHands = [];
    }
  }

  private setStatus(status: CameraStatus, message?: string): void {
    if (this.disposed) return;
    this.status = status;
    this.callbacks.onStatusChange?.(status, message);
  }

  private async verifyLocalModelExists(modelUrl: string): Promise<boolean> {
    try {
      const res = await fetch(modelUrl, { method: 'HEAD' });
      if (!res.ok) return false;
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      // Reject SPA HTML fallback responses
      if (contentType.includes('text/html')) return false;
      const contentLength = Number(res.headers.get('content-length') || '0');
      if (contentLength > 0 && contentLength < 1024 * 100) return false;
      return true;
    } catch {
      return false;
    }
  }

  private async ensureLandmarker(): Promise<HandLandmarker | null> {
    if (this.landmarker) return this.landmarker;

    const wasmUrl = resolveAssetUrl('mediapipe/wasm');
    const modelUrl = resolveAssetUrl('mediapipe/hand_landmarker.task');

    const modelReady = await this.verifyLocalModelExists(modelUrl);
    if (this.disposed) return null;
    if (!modelReady) {
      this.setStatus(
        'missing-model',
        '未检测到本地手势模型（public/mediapipe/hand_landmarker.task），已切换为触控/快捷按钮模式'
      );
      return null;
    }

    const vision = await FilesetResolver.forVisionTasks(wasmUrl);

    // Attempt GPU delegate first; automatically fall back to CPU delegate if unavailable
    try {
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: modelUrl,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.52,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      this.delegate = 'GPU';
      return this.landmarker;
    } catch (gpuErr) {
      console.warn('[handTracker] GPU delegate failed, falling back to CPU delegate:', gpuErr);
    }

    try {
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: modelUrl,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.52,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      this.delegate = 'CPU';
      return this.landmarker;
    } catch (cpuErr) {
      console.warn('[handTracker] HandLandmarker initialization failed:', cpuErr);
      this.delegate = 'OFF';
      this.setStatus('unavailable', '手势引擎初始化失败，已自动切换为触控与快捷按钮模式');
      return null;
    }
  }

  async start(): Promise<boolean> {
    if (this.disposed) return false;
    if (this.isActive()) return true;
    if (this.startingPromise) return this.startingPromise;

    this.startingPromise = (async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        this.setStatus('unavailable', '当前浏览器不支持摄像头访问，请使用触控/鼠标与快捷按钮');
        return false;
      }

      this.setStatus('loading', '正在启动摄像头与本地手势识别...');

      // Request webcam stream first inside/near user gesture context
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: 'user',
          },
          audio: false,
        });
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          this.setStatus('denied', '已跳过摄像头授权，可随时点击右下角重新开启手势控制');
        } else {
          this.setStatus('unavailable', '未检测到可用摄像头，已切换为触控/鼠标模式');
        }
        return false;
      }

      if (this.disposed) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }

      this.stream = stream;
      this.video.srcObject = stream;
      await this.video.play().catch(() => {});

      const landmarker = await this.ensureLandmarker();
      if (this.disposed) {
        this.dispose();
        return false;
      }
      if (!landmarker) {
        this.stopStreamOnly();
        return false;
      }

      this.lastInferenceMs = 0;
      this.lastVideoTime = -1;
      this.setStatus('active', `手势识别已就绪（${this.delegate}）`);
      return true;
    })().finally(() => {
      this.startingPromise = null;
    });

    return this.startingPromise;
  }

  /**
   * Runs throttled (~18 fps) hand landmark detection. Returns latest detected hands.
   */
  detect(nowMs: number): Point3D[][] {
    if (
      this.paused ||
      !this.isActive() ||
      !this.landmarker ||
      this.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
    ) {
      return [];
    }

    if (nowMs - this.lastInferenceMs < MIN_INFERENCE_INTERVAL_MS) {
      return this.latestHands;
    }

    const currentVideoTime = this.video.currentTime;
    if (currentVideoTime === this.lastVideoTime) {
      return this.latestHands;
    }

    this.lastInferenceMs = nowMs;
    this.lastVideoTime = currentVideoTime;

    try {
      const result = this.landmarker.detectForVideo(this.video, nowMs);
      this.latestHands = (result.landmarks ?? []).map((hand) =>
        hand.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z }))
      );
    } catch (err) {
      console.warn('[handTracker] detectForVideo transient error:', err);
      this.latestHands = [];
    }

    return this.latestHands;
  }

  private stopStreamOnly(): void {
    const stream = this.stream;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      if (this.video.srcObject === stream) {
        this.video.pause();
        this.video.srcObject = null;
      }
    }
    this.stream = null;
    this.latestHands = [];
  }

  stop(): void {
    this.stopStreamOnly();
    this.delegate = 'OFF';
    if (!this.disposed) {
      this.setStatus('idle', '手势追踪已关闭');
    }
  }

  dispose(): void {
    this.disposed = true;
    this.stopStreamOnly();
    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch {
        // ignore close error on teardown
      }
      this.landmarker = null;
    }
    this.delegate = 'OFF';
  }
}
