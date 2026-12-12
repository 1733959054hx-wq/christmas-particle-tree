import * as THREE from 'three/webgpu';
import {
  abs,
  attribute,
  exp,
  float,
  length,
  smoothstep,
  uv,
  vec2,
  vec4,
} from 'three/tsl';

export type FireworkStyle = 'willow' | 'chrysanthemum' | 'ice-star' | 'double-ring';

export interface FireworksShowSystem {
  group: THREE.Group;
  start: () => void;
  reset: () => void;
  isActive: () => boolean;
  update: (dt: number, elapsed: number, onBurst?: (intensity: number) => void) => void;
  dispose: () => void;
}

interface FireworkSpark {
  alive: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  drag: number;
  gravity: number;
  size: number;
  r: number;
  g: number;
  b: number;
  strobe: number;
  shedsTrail: boolean;
  trailAccum: number;
}

interface FireworkRocket {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  style: FireworkStyle;
  trailAccum: number;
  scale: number;
}

interface ScheduledShot {
  time: number;
  x: number;
  z: number;
  targetY: number;
  style: FireworkStyle;
  scale: number;
}

const GRAND_FINALE_CHOREOGRAPHY: readonly ScheduledShot[] = [
  { time: 0.05, x: -5.2, z: -15.5, targetY: 8.4, style: 'willow', scale: 1.18 },
  { time: 0.95, x: 7.4, z: -17.0, targetY: 9.2, style: 'chrysanthemum', scale: 1.12 },
  { time: 1.9, x: -9.2, z: -16.5, targetY: 7.4, style: 'ice-star', scale: 1.08 },
  { time: 3.15, x: 1.6, z: -17.5, targetY: 9.8, style: 'double-ring', scale: 1.2 },
  { time: 3.55, x: 10.2, z: -18.5, targetY: 8.6, style: 'willow', scale: 1.12 },
  { time: 5.1, x: -6.8, z: -15.5, targetY: 9.0, style: 'chrysanthemum', scale: 1.18 },
  { time: 6.45, x: 5.2, z: -17.0, targetY: 9.8, style: 'ice-star', scale: 1.16 },
  { time: 6.9, x: -9.8, z: -18.0, targetY: 7.8, style: 'double-ring', scale: 1.1 },
  { time: 7.4, x: 9.8, z: -19.0, targetY: 8.8, style: 'chrysanthemum', scale: 1.12 },
  { time: 9.4, x: -4.2, z: -16.0, targetY: 9.4, style: 'willow', scale: 1.28 },
  { time: 9.85, x: 6.4, z: -17.2, targetY: 9.0, style: 'willow', scale: 1.24 },
];

const ENCORE_STYLES: readonly FireworkStyle[] = ['willow', 'chrysanthemum', 'ice-star', 'double-ring'];

/**
 * 3D GPU-instanced Winter-Night Fireworks Show:
 * - Single draw-call SpriteNodeMaterial with pre-allocated 1,400-spark pool (zero per-frame GC).
 * - Authentic two-stage physics: rising comet shell -> multi-morphology burst (golden willow,
 *   rose-gold chrysanthemum, winter ice-star, festive double-ring) with exponential air drag,
 *   gentle gravity droop, trailing willow glitter & HDR bloom sparkle tips.
 */
export function createFireworksShow(): FireworksShowSystem {
  const group = new THREE.Group();
  const POOL_SIZE = 1400;

  const pool: FireworkSpark[] = Array.from({ length: POOL_SIZE }, () => ({
    alive: false,
    age: 0,
    life: 1,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    drag: 1.5,
    gravity: -2.0,
    size: 0.2,
    r: 1,
    g: 0.9,
    b: 0.6,
    strobe: 0,
    shedsTrail: false,
    trailAccum: 0,
  }));

  let cursor = 0;
  let randSeed = 20261225;
  const nextRand = (): number => {
    randSeed = (randSeed * 1664525 + 1013904223) >>> 0;
    return randSeed / 0x100000000;
  };

  const spawnSpark = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    drag: number,
    gravity: number,
    size: number,
    life: number,
    r: number,
    g: number,
    b: number,
    strobe = 0,
    shedsTrail = false
  ): void => {
    const p = pool[cursor];
    cursor = (cursor + 1) % POOL_SIZE;
    p.alive = true;
    p.age = 0;
    p.life = life;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.drag = drag;
    p.gravity = gravity;
    p.size = size;
    p.r = r;
    p.g = g;
    p.b = b;
    p.strobe = strobe;
    p.shedsTrail = shedsTrail;
    p.trailAccum = 0;
  };

  const posData = new Float32Array(POOL_SIZE * 4);
  const colData = new Float32Array(POOL_SIZE * 4);
  const posAttr = new THREE.InstancedBufferAttribute(posData, 4);
  const colAttr = new THREE.InstancedBufferAttribute(colData, 4);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);

  const pNode = attribute('fwPos', 'vec4');
  const cNode = attribute('fwCol', 'vec4');
  const mat = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  mat.positionNode = pNode.xyz;
  mat.scaleNode = pNode.w;

  const sUv = uv().sub(vec2(0.5, 0.5)).mul(2.0);
  const r = length(sUv);
  const core = exp(r.mul(r).mul(-16.0));
  const halo = exp(r.mul(r).mul(-4.4)).mul(0.38);
  const rayH = exp(abs(sUv.y).mul(-22.0)).mul(exp(abs(sUv.x).mul(-4.8))).mul(0.55);
  const rayV = exp(abs(sUv.x).mul(-22.0)).mul(exp(abs(sUv.y).mul(-4.8))).mul(0.55);
  const mask = core.add(halo).add(rayH).add(rayV).mul(float(1.0).sub(smoothstep(float(0.66), float(1.0), r)));
  mat.colorNode = vec4(cNode.rgb.mul(cNode.a), mask.mul(cNode.a));

  const sprite = new THREE.Sprite(mat);
  sprite.geometry = sprite.geometry.clone();
  sprite.geometry.setAttribute('fwPos', posAttr);
  sprite.geometry.setAttribute('fwCol', colAttr);
  sprite.count = POOL_SIZE;
  sprite.frustumCulled = false;
  sprite.visible = false;
  group.add(sprite);

  const rockets: FireworkRocket[] = [];
  let active = false;
  let showTime = 0;
  let nextChoreoIndex = 0;
  let nextEncoreTime = 13.4;

  const launchRocket = (shot: {
    x: number;
    z: number;
    targetY: number;
    style: FireworkStyle;
    scale: number;
  }): void => {
    const startY = -4.6;
    const riseH = Math.max(6.5, shot.targetY - startY);
    const rocketGravity = 9.2;
    const vy = Math.sqrt(2 * rocketGravity * riseH);
    const driftX = (nextRand() - 0.5) * 1.1;
    rockets.push({
      x: shot.x - driftX * 0.5,
      y: startY,
      z: shot.z,
      vx: driftX * 0.45,
      vy,
      vz: (nextRand() - 0.5) * 0.5,
      style: shot.style,
      trailAccum: 0,
      scale: shot.scale,
    });
  };

  const detonateRocket = (rocket: FireworkRocket): void => {
    const { x, y, z, style, scale } = rocket;

    // Bright luminous flash core spark at detonation point
    spawnSpark(x, y, z, 0, 0, 0, 1.8, 0, 3.6 * scale, 0.28, 2.2, 2.0, 1.55, 0, false);

    if (style === 'willow') {
      const count = 92;
      for (let i = 0; i < count; i++) {
        const u = nextRand() * 2 - 1;
        const theta = nextRand() * Math.PI * 2;
        const s = Math.sqrt(Math.max(0, 1 - u * u));
        const spd = (5.8 + nextRand() * 3.8) * scale;
        const warmShift = nextRand();
        spawnSpark(
          x,
          y,
          z,
          s * Math.cos(theta) * spd,
          u * spd + 0.8,
          s * Math.sin(theta) * spd,
          1.08,
          -2.4,
          (0.46 + nextRand() * 0.24) * scale,
          2.05 + nextRand() * 0.95,
          1.98,
          1.48 + warmShift * 0.28,
          0.66 + warmShift * 0.38,
          1.0,
          i % 2 === 0
        );
      }
    } else if (style === 'chrysanthemum') {
      const count = 98;
      for (let i = 0; i < count; i++) {
        const u = nextRand() * 2 - 1;
        const theta = nextRand() * Math.PI * 2;
        const s = Math.sqrt(Math.max(0, 1 - u * u));
        const isInner = i < 26;
        const spd = (isInner ? 3.2 + nextRand() * 1.6 : 6.8 + nextRand() * 2.2) * scale;
        // Ruby-red outer petals around a warm-gold heart: the Christmas-red accent of the finale.
        const rCol = isInner ? 2.1 : 2.08;
        const gCol = isInner ? 1.65 : 0.3 + nextRand() * 0.16;
        const bCol = isInner ? 1.05 : 0.36 + nextRand() * 0.14;
        spawnSpark(
          x,
          y,
          z,
          s * Math.cos(theta) * spd,
          u * spd + 0.6,
          s * Math.sin(theta) * spd,
          1.35,
          -1.65,
          (0.42 + nextRand() * 0.22) * scale,
          1.55 + nextRand() * 0.75,
          rCol,
          gCol,
          bCol,
          0.75,
          i % 3 === 0
        );
      }
    } else if (style === 'ice-star') {
      const count = 88;
      for (let i = 0; i < count; i++) {
        const u = nextRand() * 2 - 1;
        const theta = nextRand() * Math.PI * 2;
        const s = Math.sqrt(Math.max(0, 1 - u * u));
        const spd = (6.0 + nextRand() * 3.0) * scale;
        const diamond = nextRand() < 0.45;
        spawnSpark(
          x,
          y,
          z,
          s * Math.cos(theta) * spd,
          u * spd + 0.65,
          s * Math.sin(theta) * spd,
          1.25,
          -1.5,
          (0.42 + nextRand() * 0.24) * scale,
          1.65 + nextRand() * 0.75,
          diamond ? 1.85 : 0.92,
          diamond ? 1.95 : 1.56,
          2.25,
          1.15,
          i % 3 === 0
        );
      }
    } else {
      // Double-Ring Festive Gold & Emerald Crown
      const outerCount = 62;
      const innerCount = 36;
      const tiltX = (nextRand() - 0.5) * 0.65;
      const tiltZ = (nextRand() - 0.5) * 0.55;
      const cosX = Math.cos(tiltX);
      const sinX = Math.sin(tiltX);
      const cosZ = Math.cos(tiltZ);
      const sinZ = Math.sin(tiltZ);

      for (let i = 0; i < outerCount; i++) {
        const a = (i / outerCount) * Math.PI * 2 + (nextRand() - 0.5) * 0.06;
        const spd = (7.4 + nextRand() * 1.1) * scale;
        const rx = Math.cos(a) * spd;
        const ry = (nextRand() - 0.5) * 0.45;
        const rz = Math.sin(a) * spd;
        const y1 = ry * cosX - rz * sinX;
        const z1 = ry * sinX + rz * cosX;
        const x2 = rx * cosZ - y1 * sinZ;
        const y2 = rx * sinZ + y1 * cosZ;
        spawnSpark(
          x,
          y,
          z,
          x2,
          y2 + 0.55,
          z1,
          1.3,
          -1.65,
          0.46 * scale,
          1.7 + nextRand() * 0.55,
          0.74,
          1.92,
          1.34,
          0.85,
          i % 2 === 0
        );
      }
      for (let i = 0; i < innerCount; i++) {
        const u = nextRand() * 2 - 1;
        const theta = nextRand() * Math.PI * 2;
        const s = Math.sqrt(Math.max(0, 1 - u * u));
        const spd = (3.4 + nextRand() * 1.3) * scale;
        spawnSpark(
          x,
          y,
          z,
          s * Math.cos(theta) * spd,
          u * spd + 0.55,
          s * Math.sin(theta) * spd,
          1.35,
          -1.7,
          0.42 * scale,
          1.5 + nextRand() * 0.5,
          2.05,
          1.62,
          0.84,
          0.9,
          false
        );
      }
    }
  };

  let lastAliveCount = 0;

  const reset = (): void => {
    active = false;
    showTime = 0;
    nextChoreoIndex = 0;
    nextEncoreTime = 13.4;
    rockets.length = 0;
    for (const p of pool) p.alive = false;
    lastAliveCount = 0;
    sprite.visible = false;
  };

  const start = (): void => {
    if (active) return;
    reset();
    active = true;
  };

  const update = (dt: number, elapsed: number, onBurst?: (intensity: number) => void): void => {
    const safeDt = Math.max(0.0001, Math.min(dt, 0.05));

    // Nothing is live yet: skip the whole pool sweep until the next launch.
    if (!active && rockets.length === 0 && lastAliveCount === 0) {
      if (sprite.visible) sprite.visible = false;
      return;
    }

    if (active) {
      showTime += safeDt;

      // 1. Trigger choreographed grand finale shots (0..12.5s)
      while (
        nextChoreoIndex < GRAND_FINALE_CHOREOGRAPHY.length &&
        showTime >= GRAND_FINALE_CHOREOGRAPHY[nextChoreoIndex].time
      ) {
        launchRocket(GRAND_FINALE_CHOREOGRAPHY[nextChoreoIndex]);
        nextChoreoIndex++;
      }

      // 2. Peaceful eternal encore solo fireworks after the grand finale
      if (nextChoreoIndex >= GRAND_FINALE_CHOREOGRAPHY.length && showTime >= nextEncoreTime) {
        const style = ENCORE_STYLES[Math.floor(nextRand() * ENCORE_STYLES.length)];
        const side = nextRand() < 0.5 ? -1 : 1;
        launchRocket({
          x: side * (4.2 + nextRand() * 6.4),
          z: -16.0 - nextRand() * 3.5,
          targetY: 7.8 + nextRand() * 2.4,
          style,
          scale: 1.05 + nextRand() * 0.24,
        });
        nextEncoreTime = showTime + 3.2 + nextRand() * 1.8;
      }
    }

    // Advance rising firework shells
    for (let i = rockets.length - 1; i >= 0; i--) {
      const rk = rockets[i];
      rk.vy -= 9.2 * safeDt;
      rk.x += rk.vx * safeDt;
      rk.y += rk.vy * safeDt;
      rk.z += rk.vz * safeDt;

      // Rising warm-gold comet spark tail
      rk.trailAccum += safeDt * 75;
      while (rk.trailAccum >= 1) {
        rk.trailAccum -= 1;
        spawnSpark(
          rk.x + (nextRand() - 0.5) * 0.08,
          rk.y,
          rk.z + (nextRand() - 0.5) * 0.08,
          (nextRand() - 0.5) * 0.35,
          -0.6 - nextRand() * 0.6,
          (nextRand() - 0.5) * 0.35,
          2.6,
          -1.8,
          0.19,
          0.32 + nextRand() * 0.18,
          1.55,
          1.22,
          0.64,
          0,
          false
        );
      }

      if (rk.vy <= 0.65) {
        detonateRocket(rk);
        onBurst?.(rk.scale);
        rockets.splice(i, 1);
      }
    }

    // Advance pooled firework sparks in place (zero per-frame allocations)
    let aliveCount = 0;
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = pool[i];
      const o = i * 4;
      if (!p.alive) {
        posData[o + 3] = 0;
        colData[o + 3] = 0;
        continue;
      }

      p.age += safeDt;
      if (p.age >= p.life) {
        p.alive = false;
        posData[o + 3] = 0;
        colData[o + 3] = 0;
        continue;
      }

      const dragFactor = Math.exp(-p.drag * safeDt);
      p.vx *= dragFactor;
      p.vy = p.vy * dragFactor + p.gravity * safeDt;
      p.vz *= dragFactor;
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.z += p.vz * safeDt;

      // Primary willow/petal embers shed fine drooping micro-glitter trails!
      const lifeU = p.age / p.life;
      if (p.shedsTrail && lifeU < 0.72) {
        p.trailAccum += safeDt * 14;
        if (p.trailAccum >= 1) {
          p.trailAccum -= 1;
          spawnSpark(
            p.x,
            p.y,
            p.z,
            p.vx * 0.12 + (nextRand() - 0.5) * 0.2,
            p.vy * 0.12 - 0.1,
            p.vz * 0.12 + (nextRand() - 0.5) * 0.2,
            3.2,
            -0.9,
            p.size * 0.54,
            0.26 + nextRand() * 0.18,
            p.r * 0.85,
            p.g * 0.82,
            p.b * 0.75,
            0.4,
            false
          );
        }
      }

      const fadeIn = Math.min(1, lifeU * 14);
      const fadeOut = Math.pow(1 - lifeU, 1.55);
      const strobeTwinkle =
        p.strobe > 0 && lifeU > 0.35
          ? 0.62 + 0.38 * Math.sin(elapsed * 18 + i * 3.1)
          : 1.0;

      posData[o] = p.x;
      posData[o + 1] = p.y;
      posData[o + 2] = p.z;
      posData[o + 3] = p.size * (1 - lifeU * 0.42);

      colData[o] = p.r;
      colData[o + 1] = p.g;
      colData[o + 2] = p.b;
      colData[o + 3] = fadeIn * fadeOut * strobeTwinkle;
      aliveCount++;
    }

    lastAliveCount = aliveCount;
    sprite.visible = aliveCount > 0;
    if (aliveCount > 0) {
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }
  };

  const dispose = (): void => {
    group.removeFromParent();
    sprite.geometry.dispose();
    mat.dispose();
  };

  return {
    group,
    start,
    reset,
    isActive: () => active,
    update,
    dispose,
  };
}
