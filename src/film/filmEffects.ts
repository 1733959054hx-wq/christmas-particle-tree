import * as T from 'three/webgpu';
import { mist } from './craft';
import { beads, seed, v } from './geometry';
import { ease } from './score';
import { fireworks, heartPulse } from './filmScore';

// The finale lives behind the frost tree. The same trails pass through the
// reflection camera, the glass and its edge refraction before tone mapping.
export function filmEffects(scene: T.Scene) {
  const random = seed(784),
    matrix = new T.Matrix4(),
    glow = new T.Color();
  const bursts = fireworks.map(([time, x, y, z, r, hex, style]) => {
    const sparks = Array.from({ length: style === 0 ? 73 : 93 }, (_, i) => {
      const a = i * 2.39996,
        depth = random() * 2 - 1;
      const radius =
        style === 1 ? (i % 3 ? 0.99 : 0.62) : (0.55 + 0.56 * random()) * Math.sqrt(1 - depth * depth);
      const color = new T.Color(i % 6 ? hex : 0xffeaca).multiplyScalar(2.86 + random() * 3.32);
      return {
        vx: r * radius * Math.sin(a),
        vy: r * radius * Math.cos(a),
        vz: r * depth * 0.68,
        color,
        fade: 0.88 + random() * 0.49,
        phase: random() * 6.28,
      };
    });
    const flash = mist(scene, x, y, z, 5.8, 5.8, 0, hex);
    return { x, y, z, time, sparks, style, flash };
  });
  const capacity = bursts.reduce((n, b) => n + b.sparks.length * 9 + 18, 0);
  function cloud(n: number) {
    const points = beads(
      Array.from({ length: n }, () => [v(), 0.01, new T.Color(1, 1, 1)]),
      0
    );
    points.instanceMatrix.setUsage(T.DynamicDrawUsage);
    points.instanceColor!.setUsage(T.DynamicDrawUsage);
    points.frustumCulled = false;
    scene.add(points);
    return points;
  }
  const shells = cloud(capacity),
    heart = cloud(182);
  const warm = new T.Color(4.1, 1.63, 0.26),
    pink = new T.Color(4.6, 0.47, 0.23);
  function place(mesh: typeof shells, x: number, y: number, z: number, r: number, c: T.Color) {
    if (r < 0.002) return;
    const i = mesh.count++;
    mesh.setMatrixAt(i, matrix.makeScale(r, r, r).setPosition(x, y, z));
    mesh.setColorAt(i, c);
  }
  function commit(mesh: typeof shells) {
    mesh.visible = mesh.count > 0;
    if (mesh.visible) mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
  }
  return (t: number, answer: number, charge: number, beat: number) => {
    shells.count = heart.count = 0;
    const pulse = heartPulse(t, answer);
    if (pulse > 0 || charge > 0) {
      const k = ease(0.44, 1.33, t - answer);
      for (let i = 0; i < 182; i++) {
        const a = (Math.PI * 2 * i) / 181;
        if (i / 181 > charge && !pulse) break;
        const s = (1.14 + 0.13 * beat + 0.24 * pulse) * (1 - k);
        const x = Math.sin(a) ** 3 * 1.86 * s;
        const y =
          (13 * Math.cos(a) - 5 * Math.cos(a * 2) - 2 * Math.cos(a * 3) - Math.cos(a * 4)) * 0.103 * s;
        place(
          heart,
          x,
          3.52 + 2.71 * k + y,
          2.08 * s,
          0.031 * Math.max(charge, pulse) * (0.89 + 0.47 * Math.sin(i * 2.1 + t * 6)),
          i % 4 ? pink : warm
        );
      }
    }
    commit(heart);
    for (const b of bursts) {
      const u = t - b.time;
      b.flash.visible = u >= 0 && u < 0.61;
      if (b.flash.visible) b.flash.material.opacity = 0.78 * Math.exp(-8 * u);
      if (u < -0.67 || u > 1.68) continue;
      for (let j = 0; j < 18; j++) {
        const a = u - j * 0.008;
        if (a > 0 || a < -0.67) continue;
        const k = (a + 0.67) / 0.67;
        place(
          shells,
          b.x - 0.42 * (1 - k),
          0.38 + (b.y - 0.38) * k * (1.45 - 0.45 * k),
          b.z,
          0.068 * (1 - j / 18),
          warm
        );
      }
      if (u < 0) continue;
      for (const p of b.sparks) {
        for (let j = 0; j < 9; j++) {
          const a = u - j * 0.019;
          if (a <= 0 || a >= p.fade) continue;
          const q = 1 - Math.exp(-3.51 * a);
          const life = (1 - ease(0.44, p.fade, a)) * (1 - j * 0.103);
          const fallen = a * a * (b.style === 0 ? 1.76 : 0.85);
          const twinkle = 1 + 0.31 * Math.cos(21 * a + p.phase);
          place(
            shells,
            b.x + q * p.vx + 0.16 * a * a,
            b.y + q * p.vy - fallen,
            b.z + q * p.vz,
            (0.074 + j * -0.0028) * life * twinkle,
            glow.copy(p.color).multiplyScalar(0.37 + life)
          );
        }
      }
    }
    commit(shells);
  };
}
