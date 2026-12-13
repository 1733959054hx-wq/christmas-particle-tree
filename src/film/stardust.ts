import * as T from 'three/webgpu';
import { beads, seed, v } from './geometry';
import { ease, leave, takeoff } from './score';

const start = takeoff - 1.14;
const handoff = takeoff + 0.78;
const rate = 465;
const longest = 2.36;

// The flight path is known. Sample the actual runner transform at emission,
// not the current sleigh pose. A seek, replay or skipped frame then gives
// exactly the same cloud in the lake camera and its mirror.
export function emissions(at: (time: number, beacon: boolean) => T.Vector3) {
  const rnd = seed(805);
  const signed = () => 2 * rnd() - 1;
  return Array.from({ length: Math.ceil((leave - start) * rate) }, (_, i) => {
    const birth = start + (i + rnd()) / rate;
    const beacon = birth < handoff;
    const position = at(birth, beacon);
    const scatter = 0.28 + 0.72 * rnd() ** 2;
    const side = rnd() < 0.5 ? -1 : 1;
    position.z += beacon ? 0 : side * 0.43;
    position.y += signed() * 0.057;
    const rare = rnd() < 0.052;
    return {
      birth,
      position,
      rare,
      life: beacon ? 0.39 + 0.58 * rnd() : 0.94 + (longest - 0.94) * rnd(),
      phase: rnd() * Math.PI * 2,
      flicker: 6 + rnd() * 12,
      vx: signed() * 0.34 + 0.29,
      vy: signed() * scatter * 0.9,
      vz: side * scatter * 0.69,
      weight: 0.21 + rnd() * 0.42,
      radius: (rare ? 0.044 : 0.014 + 0.021 * rnd() ** 2) * (beacon ? 0.78 : 1),
      color:
        rnd() < 0.17
          ? new T.Color(1.67, 2.04, 2.62)
          : new T.Color(3.48, 1.41 + rnd() * 1.09, 0.34 + rnd() * 0.69),
    };
  });
}

export function drift(s: ReturnType<typeof emissions>[number], time: number, pos: T.Vector3) {
  const a = time - s.birth;
  if (a < 0 || a >= s.life) return 0;
  const u = a / s.life;
  const flow = Math.sin(s.phase + 3.5 * a);
  const spread = 1 - Math.exp(-2.2 * a);
  pos.copy(s.position);
  pos.x += s.vx * spread + a * (0.09 * flow - 0.17);
  pos.y += s.vy * spread + a * (0.099 * flow - s.weight * a);
  pos.z += s.vz * spread + 0.078 * Math.cos(4.2 * a + s.phase) * a;
  const pulse = 0.5 + 0.5 * Math.sin(a * s.flicker + s.phase);
  return ease(0, 0.038, a) * (1 - ease(0.26, 1, u)) * (0.29 + 1.12 * pulse ** 3);
}

export function stardust(group: T.Group, at: Parameters<typeof emissions>[0]) {
  const particles = emissions(at);
  // One additive batch, with occasional narrow crossed glints. Only live
  // particles are uploaded, with no trail geometry between neighbouring births.
  const capacity = Math.ceil(longest * rate) + 2;
  const dust = beads(
    Array.from({ length: capacity * 3 }, () => [v(), 0, new T.Color()]),
    0
  );
  dust.frustumCulled = false;
  dust.material.transparent = true;
  dust.material.blending = T.AdditiveBlending;
  dust.material.depthWrite = false;
  dust.instanceMatrix.setUsage(T.DynamicDrawUsage);
  dust.instanceColor!.setUsage(T.DynamicDrawUsage);
  group.add(dust);
  const matrix = new T.Matrix4(),
    pos = v(),
    light = new T.Color();
  function add(x: number, y: number, z: number) {
    const index = dust.count++;
    dust.setMatrixAt(index, matrix.makeScale(x, y, z).setPosition(pos));
    dust.setColorAt(index, light);
  }
  return (time: number) => {
    dust.count = 0;
    const horizon = 1 - ease(leave - 0.75, leave, time);
    const end = Math.min(particles.length, Math.ceil((time - start) * rate));
    for (let i = Math.max(0, end - capacity); i < end; i++) {
      const s = particles[i];
      const power = drift(s, time, pos) * horizon;
      if (power < 0.01) continue;
      const radius = s.radius * (0.46 + 0.57 * Math.sqrt(power));
      light.copy(s.color).multiplyScalar(power);
      add(radius, radius, radius);
      if (s.rare && power > 0.52) {
        const ray = radius * (power - 0.52) * 4.6;
        light.multiplyScalar(0.64);
        add(radius * 0.26, ray, radius * 0.26);
        add(ray * 0.72, radius * 0.26, radius * 0.26);
      }
    }
    dust.visible = dust.count > 0;
    if (dust.visible) {
      for (const attr of [dust.instanceMatrix, dust.instanceColor!]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, dust.count * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
  };
}
