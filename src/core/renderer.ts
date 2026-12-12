import * as THREE from 'three/webgpu';
import { float, pass, screenUV, smoothstep, vec2 } from 'three/tsl';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import type { BackendKind } from '../types';

function getPixelRatio(): number {
  const limit = window.matchMedia('(pointer: coarse)').matches ? 1.5 : 2;
  return Math.min(window.devicePixelRatio || 1, limit);
}

export interface RendererBundle {
  renderer: THREE.WebGPURenderer;
  backend: BackendKind;
  isWebGPU: boolean;
  bloomEnabled: boolean;
  setupEnvironment: (scene: THREE.Scene) => void;
  setupPostProcessing: (scene: THREE.Scene, camera: THREE.PerspectiveCamera) => void;
  setBloomStrength: (strength: number) => void;
  render: (scene: THREE.Scene, camera: THREE.PerspectiveCamera) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

async function createAndInitRenderer(
  host: HTMLElement,
  forceWebGL: boolean
): Promise<THREE.WebGPURenderer> {
  const renderer = new THREE.WebGPURenderer({
    antialias: true,
    alpha: false,
    forceWebGL,
    powerPreference: 'high-performance',
  });

  const initialWidth = Math.max(1, host.clientWidth || window.innerWidth || 1280);
  const initialHeight = Math.max(1, host.clientHeight || window.innerHeight || 720);

  renderer.setPixelRatio(getPixelRatio());
  renderer.setSize(initialWidth, initialHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;

  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  host.appendChild(renderer.domElement);

  try {
    // Explicitly initialize WebGPURenderer once before the first frame (r187 guardrail)
    await renderer.init();
    return renderer;
  } catch (err) {
    renderer.dispose();
    if (renderer.domElement.parentElement === host) {
      host.removeChild(renderer.domElement);
    }
    throw err;
  }
}

export async function createRendererBundle(
  host: HTMLElement,
  forceWebGL: boolean
): Promise<RendererBundle> {
  let renderer: THREE.WebGPURenderer;
  try {
    renderer = await createAndInitRenderer(host, forceWebGL);
  } catch (initErr) {
    if (forceWebGL) throw initErr;
    // Seamless iOS/Android mobile WebView recovery: if WebGPU init throws, fall back to WebGL 2
    console.warn('[renderer] WebGPU init failed; transparently falling back to WebGL 2:', initErr);
    renderer = await createAndInitRenderer(host, true);
  }

  const backendObj = renderer.backend as { isWebGPUBackend?: boolean } | undefined;
  const isWebGPU = Boolean(backendObj?.isWebGPUBackend);
  const backend: BackendKind = isWebGPU ? 'WebGPU' : 'WebGL 2';

  let renderPipeline: THREE.RenderPipeline | null = null;
  let scenePass: ReturnType<typeof pass> | null = null;
  let bloomPass: ReturnType<typeof bloom> | null = null;
  let bloomEnabled = false;
  let envRenderTarget: THREE.RenderTarget | null = null;

  const setupEnvironment = (scene: THREE.Scene): void => {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRenderTarget.texture;
      scene.environmentIntensity = 0.82;
      roomEnv.dispose();
      pmrem.dispose();
    } catch (err) {
      console.warn('[renderer] PMREM environment map skipped:', err);
    }
  };

  const setupPostProcessing = (scene: THREE.Scene, camera: THREE.PerspectiveCamera): void => {
    try {
      const pipeline = new THREE.RenderPipeline(renderer);
      const passNode = pass(scene, camera);
      const scenePassColor = passNode.getTextureNode('output');
      const bloomNode = bloom(scenePassColor, 0.22, 0.25, 1.04);
      const frame = screenUV.sub(0.5).mul(vec2(1.12, 1));
      const edge = smoothstep(0.065, 0.52, frame.dot(frame));
      pipeline.outputNode = scenePassColor.add(bloomNode).mul(float(1).sub(edge.mul(0.38)));

      renderPipeline = pipeline;
      scenePass = passNode;
      bloomPass = bloomNode;
      bloomEnabled = true;
    } catch (err) {
      console.warn('[renderer] RenderPipeline + bloom unavailable, falling back to direct render:', err);
      renderPipeline = null;
      bloomPass = null;
      bloomEnabled = false;
    }
  };

  const setBloomStrength = (strength: number): void => {
    if (bloomPass) {
      bloomPass.strength.value = strength;
    }
  };

  const render = (scene: THREE.Scene, camera: THREE.PerspectiveCamera): void => {
    // Guard against 0x0 hidden/unlaid-out tabs so Dawn never creates empty swapchain/depthBuffer textures
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (w < 2 || h < 2) {
      return;
    }

    if (bloomEnabled && renderPipeline && scenePass) {
      try {
        scenePass.camera = camera;
        renderPipeline.render();
        return;
      } catch (err) {
        console.warn('[renderer] RenderPipeline failed at runtime; degrading to direct render:', err);
        bloomEnabled = false;
        bloomPass = null;
      }
    }
    renderer.render(scene, camera);
  };

  const resize = (width: number, height: number): void => {
    if (width < 2 || height < 2) return;
    renderer.setPixelRatio(getPixelRatio());
    renderer.setSize(width, height);
  };

  const dispose = (): void => {
    if (envRenderTarget) {
      envRenderTarget.dispose();
      envRenderTarget = null;
    }
    if (renderPipeline) {
      renderPipeline.dispose();
      renderPipeline = null;
    }
    scenePass?.dispose();
    scenePass = null;
    bloomPass = null;
    renderer.dispose();
    if (renderer.domElement.parentElement === host) {
      host.removeChild(renderer.domElement);
    }
  };

  return {
    renderer,
    backend,
    isWebGPU,
    get bloomEnabled() {
      return bloomEnabled;
    },
    setupEnvironment,
    setupPostProcessing,
    setBloomStrength,
    render,
    resize,
    dispose,
  };
}
