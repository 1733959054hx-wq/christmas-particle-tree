import { positionLocal, sin, vec3, instanceIndex, float, fract } from 'three/tsl';
import * as T from 'three/webgpu';
import { v, seed, beads } from './geometry';
import { box, mist, oval, part, shine } from './craft';

// Branch tips sit lower than the collar. The silhouette is built from a
// small number of weight-bearing whorls, each with a separate snowy ridge.
export function conifers(trees: number[][], range: number, shade: number, snow: number) {
  const rng = seed(2117);
  const xyz: number[] = [],
    tint: number[] = [],
    idx: number[] = [];
  const fir = new T.Color(shade),
    white = new T.Color(snow);
  for (const [x, y, z, h] of trees) {
    const n = range === 0 ? 9 : 5;
    const radius = h * (0.166 + rng() * 0.093);
    function point(a: number, dx: number, height: number, c: T.Color) {
      tint.push(...c.toArray());
      xyz.push(x + dx * Math.sin(a), y + height * h, z + dx * Math.cos(a));
      return xyz.length / 3 - 1;
    }
    const lean = 1.64 * rng();
    const ink = fir.clone().multiplyScalar(0.56 + rng() * 0.33);
    const sides = range ? 6 : 13;
    for (let j = 0; j < n; j++) {
      const f = j / n;
      const w = radius * (1 - f) ** 0.84 * (0.88 + rng() * 0.2);
      const Y = f * 0.9;
      const theta = lean + j * 1.94;
      const top = point(theta, 0, Math.min(1, Y + 0.259 + f * 0.028), white.clone().multiplyScalar(0.83));
      const stem = point(theta, 0, Y + 0.055, ink);
      for (let k = 0; k < sides; k++) {
        const q = theta + (k * 2 * Math.PI) / sides;
        const tip = Y - 0.065 + 0.027 * rng() + 0.068 * f;
        const light = 0.46 + 0.27 * Math.sin(q) + 0.19 * rng();
        const flake = white.clone().multiplyScalar(light);
        const end = point(q, w * (0.92 + rng() * 0.21), tip, ink);
        const left = point(q - 0.46, w * 0.67, Y + 0.046, flake);
        const right = point(q + 0.46, w * 0.63, Y + 0.054, flake);
        const crown = point(q, w * 0.89, tip + 0.054, flake);
        idx.push(
          left,
          top,
          crown,
          top,
          right,
          crown,
          left,
          crown,
          end,
          crown,
          right,
          end,
          left,
          end,
          stem,
          stem,
          end,
          right
        );
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
  g.setIndex(idx);
  return new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true }));
}

export function snowfall(root: T.Group, clock: T.Node<'float'>) {
  const rng = seed(52);
  const sky = new T.PlaneGeometry(40, 17);
  const tones = [];
  for (let i = 0; i < 4; i++) tones.push(...new T.Color(i < 2 ? 0x040c26 : 0x456da8).toArray());
  sky.setAttribute('color', new T.Float32BufferAttribute(tones, 3));
  part(root, sky, new T.MeshBasicMaterial({ vertexColors: true }), 6, 0.24, -32);
  const stars: Parameters<typeof beads>[0] = [];
  for (let i = 0; i < 460; i++) {
    const depth = rng();
    const p = v(1 + rng() * 10, 0, -10 - depth * 15);
    stars.push([p, 0.009 + 0.047 * rng() ** 3, new T.Color(0.37, 0.65, 1).multiplyScalar(0.36 + rng())]);
  }
  const snowCloud: T.InstancedMesh<T.BufferGeometry, T.Material> = beads(stars);
  const flake = new T.MeshBasicNodeMaterial();
  const phase = float(instanceIndex).mul(2.399);
  const fall = clock.mul(phase.sin().mul(0.13).add(0.69));
  flake.positionNode = positionLocal.add(
    vec3(sin(phase.add(clock.mul(0.86))).mul(0.37), fract(fall.div(14).add(phase)).mul(-14).add(9), 0)
  );
  snowCloud.material.dispose();
  snowCloud.material = flake;
  snowCloud.frustumCulled = false;
  root.add(snowCloud);
  const trees = [];
  for (let i = 0; i < 44; i++) trees.push([rng() * 14, -4.1, -25 - rng() * 5, 4.17 + 2.66 * rng()]);
  root.add(conifers(trees, 0, 0x102749, 0x33537a));
  const snow = shine(0.079, 0.157, 0.374),
    wood = shine(0.039, 0.037, 0.068),
    night = shine(0.013, 0.02, 0.044);
  const lamps = shine(2.1, 0.93, 0.19);
  oval(root, snow, 6, -5.17, -16, 11, 2.9, 5);
  for (let i = 0; i < 3; i++) {
    const x = 3.11 + 2.38 * i,
      y = -1.89 + 0.29 * Math.sin(i * 4),
      z = -19 - i;
    box(root, wood, x, y, z, 2.18, 1.68, 1.7);
    box(root, wood, x, y + 0.65, z, 1.42, 1.42, 1.65).rotation.z = 0.785;
    for (const sign of [-1, 1]) {
      box(root, night, x + 0.628 * sign, y + 1.09, z, 1.79, 0.186, 2.12).rotation.z = -sign * 0.696;
      box(root, snow, x + 0.641 * sign, y + 1.22, z, 1.836, 0.242, 2.16, 0.079).rotation.z = -sign * 0.696;
      const u = x + 0.54 * sign;
      box(root, lamps, u, y, z + 0.87, 0.354, 0.521, 0.062);
      box(root, wood, u, y, z + 0.92, 0.046, 0.57, 0.02);
      box(root, wood, u, y, z + 0.92, 0.39, 0.047, 0.02);
      mist(root, u, y, z + 0.95, 1.7, 1.7, 0.73, 0xff9c38);
    }
    box(root, wood, x - 0.73, y + 1.33, z, 0.29, 1.13, 0.28);
    box(root, lamps, x, y + 0.99, z + 0.86, 0.26, 0.28, 0.06);
    mist(root, x, y + 0.99, z + 0.91, 1.06, 1.06, 0.51, 0xffbd4e);
  }
  root.add(
    conifers(
      [
        [2.22, -3.8, -13, 7.65],
        [8, -3.5, -14, 8.7],
        [6.63, -4, -14, 4.12],
        [3, -3.6, -13, 4.11],
      ],
      0,
      0x091a38,
      0x6c9edc
    )
  );
}
