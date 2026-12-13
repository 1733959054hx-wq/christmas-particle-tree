import * as T from 'three/webgpu';
import { beads, seed, v } from './geometry';

export function shore() {
  const group = new T.Group(),
    random = seed(2134);
  const windows: Parameters<typeof beads>[0] = [];
  for (const [range, count, tone] of [
    [83, 2450, 0x193454],
    [57, 1750, 0x081d36],
  ]) {
    const xyz: number[] = [],
      rgb: number[] = [],
      tri: number[] = [];
    function point(x: number, y: number, z: number, c: T.Color) {
      const index = xyz.length / 3;
      xyz.push(x, y, z);
      rgb.push(c.r, c.g, c.b);
      return index;
    }
    let prev = 0;
    for (let j = 0; j <= count; j++) {
      const a = (j / count) * 2 * Math.PI;
      const r = range + Math.cos(9 * a + range) * 5 + Math.sin(a * 24) * 2;
      const x = r * Math.sin(a),
        z = -r * Math.cos(a);
      const level = 0.26 + (0.5 + 0.5 * Math.sin(a * 16 + range)) * 0.38 + Math.cos(a * 53) * 0.086;
      const foot = new T.Color(tone);
      const top = point(x, level, z, foot.clone().multiplyScalar(1.3));
      point(x, -0.5, z, foot);
      if (j > 0) tri.push(prev, top, prev + 1, prev + 1, top, top + 1);
      prev = top;
      const dark = foot.clone().multiplyScalar(0.61 + random() * 0.58);
      const extent = 0.225 + Math.abs(Math.sin(a * 3.7)) * 0.763;
      const height =
        (0.54 + random() ** 2 * 2.2) *
        extent *
        (1 + Math.sin(a * 15 + range) * 0.37 + Math.sin(a * 58) * 0.21);

      for (let k = 0; k < 4; k++) {
        const tip = point(x, level + height * (0.412 + 0.19 * k), z, foot.clone().multiplyScalar(1.84));
        let first = 0;
        const width = height * (0.213 - k * 0.038);
        for (let i = 0; i < 5; i++) {
          const q = i * Math.PI * 0.5 + a * 11;
          const next = point(
            x + width * Math.cos(q),
            level + height * (k * 0.205 - 0.08 + random() * 0.065),
            z + width * Math.sin(q),
            dark
          );
          if (i) tri.push(tip, first, next);
          first = next;
        }
      }
      if (range === 57 && Math.abs(Math.sin(a * 9 + 0.95)) > 0.95 && random() < 0.35)
        windows.push([
          v(x * 0.98, level + random() * 0.4, z * 0.98),
          0.028 + random() * 0.036,
          new T.Color(2, 0.97, 0.32),
        ]);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    g.setIndex(tri);
    group.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })));
  }
  group.add(beads(windows));
  return group;
}
