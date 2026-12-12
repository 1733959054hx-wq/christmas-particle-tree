import * as THREE from 'three/webgpu';
import {
  attribute,
  exp,
  float,
  length,
  mix,
  modelViewMatrix,
  mod,
  sin,
  smoothstep,
  uniform,
  uv,
  varying,
  vec3,
  vec4,
} from 'three/tsl';
import { createSeededRandom } from './treeGeometry';

export interface SnowParticlesSystem {
  count: number;
  sprite: THREE.Sprite;
  update: (
    dt: number,
    elapsed: number,
    constellationView: boolean,
    anchorCamera?: THREE.Camera | null,
    lockToCamera?: boolean
  ) => void;
  dispose: () => void;
}

export function pickSnowParticleCount(isWebGPU: boolean): number {
  const isMobile = typeof window !== 'undefined' &&
    (window.innerWidth < 768 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent));
  return isWebGPU && !isMobile ? 1_150 : 700;
}

export function createSnowParticles(count: number): SnowParticlesSystem {
  const safeCount = Math.max(100, Math.floor(count));
  const rand = createSeededRandom(20260101);
  const starts = new Float32Array(safeCount * 4);
  const motion = new Float32Array(safeCount * 4);
  const halfWidth = 21;
  const height = 29;
  const floor = -11;

  for (let i = 0; i < safeCount; i++) {
    const offset = i * 4;
    // Three depth tiers: 55% far fine snow, 33% mid snow, 12% near soft-focus flakes.
    const tier = rand();
    const nearFlake = tier > 0.88;
    const farFlake = tier < 0.55;
    starts[offset] = (rand() * 2 - 1) * halfWidth;
    starts[offset + 1] = rand() * height;
    starts[offset + 2] = (rand() * 2 - 1) * halfWidth;
    starts[offset + 3] = nearFlake
      ? 0.16 + rand() * 0.095
      : farFlake ? 0.045 + rand() * 0.04 : 0.09 + rand() * 0.055;

    motion[offset] = 0.52 + rand() * 0.91;
    motion[offset + 1] = rand() * Math.PI * 2;
    motion[offset + 2] = 0.25 + rand() * 0.54;
    motion[offset + 3] = nearFlake
      ? 0.16 + rand() * 0.14
      : farFlake ? 0.42 + rand() * 0.2 : 0.55 + rand() * 0.27;
  }

  const time = uniform(0);
  const visibility = uniform(1);
  const start = attribute('snowStart', 'vec4');
  const drift = attribute('snowMotion', 'vec4');
  const phase = time.mul(0.68).add(drift.y);
  // Low-frequency gusts make the fall breathe instead of drifting at a constant speed.
  const gust = sin(time.mul(0.11)).mul(0.6).add(sin(time.mul(0.27).add(1.3)).mul(0.4));
  const x = mod(
    start.x
      .add(sin(phase).mul(drift.z).mul(float(1).add(gust.mul(0.4))))
      .add(time.mul(0.17))
      .add(gust.mul(0.85))
      .add(halfWidth),
    halfWidth * 2,
  ).sub(halfWidth);
  const y = mod(start.y.sub(time.mul(drift.x)), height);
  const z = start.z.add(sin(phase.mul(0.82)).mul(drift.z));
  const position = vec3(x, y.add(floor), z);
  // Flakes drifting close to the tree pick up a little of its warm light.
  const treeWarmth = exp(x.mul(x).add(z.mul(z)).mul(-0.02)).mul(0.45);
  const flakeColor = mix(vec3(0.78, 0.87, 0.98), vec3(1, 0.88, 0.66), treeWarmth);
  const depth = modelViewMatrix.mul(vec4(position, 1)).z.negate();
  const fade = varying(
    smoothstep(1.7, 5.2, depth)
      .mul(smoothstep(0, 2.2, y.min(float(height).sub(y))))
      .mul(smoothstep(0, 2.4, float(halfWidth).sub(x.abs())))
      .mul(drift.w)
  );

  const material = new THREE.SpriteNodeMaterial({ depthWrite: false, transparent: true });
  material.positionNode = position;
  material.scaleNode = start.w;

  const radius = length(uv().sub(0.5).mul(2));
  const crisp = exp(radius.mul(radius).mul(-3.2));
  const soft = exp(radius.mul(radius).mul(-2.1)).mul(0.68);
  const mask = mix(crisp, soft, smoothstep(0.145, 0.18, start.w))
    .mul(float(1).sub(smoothstep(0.58, 1, radius)));
  material.colorNode = vec4(flakeColor, mask.mul(fade).mul(visibility));

  const sprite = new THREE.Sprite(material);
  sprite.geometry = sprite.geometry.clone();
  sprite.geometry.setAttribute('snowStart', new THREE.InstancedBufferAttribute(starts, 4));
  sprite.geometry.setAttribute('snowMotion', new THREE.InstancedBufferAttribute(motion, 4));
  sprite.count = safeCount;
  sprite.frustumCulled = false;
  // Composite flakes over the opaque scene, while depth testing still hides snow behind solid ornaments.
  sprite.renderOrder = 2;

  const camForward = new THREE.Vector3();

  return {
    count: safeCount,
    sprite,
    update(dt, elapsed, constellationView, anchorCamera = null, lockToCamera = false) {
      time.value = elapsed;
      visibility.value = THREE.MathUtils.damp(visibility.value, constellationView ? 0.45 : 1, 4, dt);
      if (lockToCamera && anchorCamera) {
        anchorCamera.getWorldDirection(camForward);
        sprite.position.set(
          anchorCamera.position.x + camForward.x * 22.5,
          0,
          anchorCamera.position.z + camForward.z * 22.5
        );
      } else {
        sprite.position.set(0, 0, 0);
      }
    },
    dispose() {
      sprite.removeFromParent();
      material.dispose();
      sprite.geometry.dispose();
    },
  };
}
