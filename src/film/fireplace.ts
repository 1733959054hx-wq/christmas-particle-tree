import { attribute, positionLocal, sin, vec3, instanceIndex, float, fract } from 'three/tsl';
import * as T from 'three/webgpu';
import { v, seed, wire, beads } from './geometry';
import {
  paint,
  oak,
  slate,
  cloth,
  brass,
  shine,
  wick,
  part,
  box,
  oval,
  rod,
  contact,
  mist,
  bow,
} from './craft';

const pine = paint(0x17442c),
  laurel = paint(0x36612d),
  ruby = paint(0xbb1019, 0.26),
  fat = paint(0xffddb3),
  wax = paint(0xffd7a3);
const bark = oak(0x4c2517),
  trunk = oak(0xc38853),
  iron = paint(0x281d20, 0.41, 0.51);
const tapestry = cloth(0xb71024);
export function candle(group: T.Group, x: number, y: number, z: number, h: number) {
  rod(group, brass, x, y + 0.035, z, 0.173, 0.07);
  rod(group, wax, x, y + h / 2, z, 0.112, h);
  oval(group, wick, x, y + h + 0.08, z, 0.045, 0.123, 0.045);
  mist(group, x, y + h + 0.1, z + 0.06, 1.35, 1.59, 0.8);
}

function evergreens(group: T.Group) {
  const rng = seed(8711),
    foliage = [pine, laurel, paint(0x122d1a), paint(0x3c6830)];
  const lamps: Parameters<typeof beads>[0] = [];
  function sprig(x: number, y: number, z: number, dir: number, num: number) {
    for (let j = 0; j < num; j++) {
      const r = dir + (rng() - 0.5) * 1.97,
        length = 0.18 + 0.25 * rng();
      const leaf = oval(
        group,
        foliage[j % 4],
        x - Math.sin(r) * 0.08,
        y + Math.cos(r) * 0.08,
        z + 0.12 * rng(),
        0.076,
        length,
        0.061
      );
      leaf.rotation.z = r;
      leaf.rotation.x = (rng() - 0.3) * 0.7;
    }
    if (rng() > 0.69) {
      for (let i = 0; i < 3; i++)
        oval(group, ruby, x + (rng() - 0.5) * 0.21, y + (rng() - 0.5) * 0.18, z + 0.19, 0.078);
    }
  }
  const wreath = part(group, new T.TorusGeometry(1.58, 0.334, 14, 74), pine, 0, 3.62, -0.89);
  for (let i = 0; i < 107; i++) {
    const a = (i * Math.PI * 2) / 107,
      rad = 1.57 + (rng() - 0.5) * 0.47;
    const x = rad * Math.cos(a),
      y = 3.62 + rad * Math.sin(a);
    sprig(x, y, -0.62, a - 0.49, 5);
    if (i % 4 === 0) {
      lamps.push([v(x, y, -0.376), 0.036, new T.Color(6, 2.1, 0.28)]);
      if (i % 12 === 0) mist(group, x, y, -0.32, 0.79, 0.79, 0.51);
    }
    if (i % 9 === 1) oval(group, i % 2 ? ruby : brass, x, y, -0.39, 0.16);
  }
  wreath.scale.y = 0.99;
  bow(group, 0, 2.13, 0.02, 1.15, tapestry);
  for (let j = 0; j < 75; j++) {
    const x = -4 + j * 0.109;
    const y = 0.4 - 0.24 * Math.cos(x * 1.49);
    sprig(x, y, 1, Math.sin(x * 1.4) - 1.18, 5);
    if (j % 3 === 0) {
      lamps.push([v(x, y, 1.22), 0.041, new T.Color(4.4, 1.33, 0.22)]);
      if (j % 6 === 0) mist(group, x, y, 1.26, 0.86, 0.94, 0.48);
    }
  }
  group.add(beads(lamps, 1));
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 3; j++)
      candle(group, sign * (2.39 + j * 0.43), 0.71, 0.28 + (j % 2) * 0.23, [0.7, 1.06, 0.51][j]);
  }
}

function stocking(group: T.Group, x: number, lean: number, mat: T.Material) {
  const root = new T.Group();
  group.add(root);
  root.position.set(x, 0.39, 1.34);
  root.rotation.z = lean;
  const path = [v(), v(0, -0.46), v(0.03, -0.94), v(0.17, -1.19), v(0.58, -1.18)];
  root.add(
    wire(
      [v(0, -0.076, 0.041), v(-0.091, 0.13, -0.03), v(-0.114, 0.154, -0.221), v(0.063, -0.099, -0.11)],
      0.033,
      mat
    )
  );
  root.add(wire(path, 0.275, mat));
  oval(root, mat, 0.34, -1.19, 0, 0.39, 0.31, 0.28);
  oval(root, fat, 0.633, -1.173, 0, 0.205, 0.28, 0.279);
  rod(root, fat, 0, -0.174, 0, 0.333, 0.29);
  for (let j = 0; j < 28; j++) {
    const a = (j * Math.PI) / 14;
    oval(
      root,
      fat,
      0.31 * Math.cos(a),
      -0.251 + 0.012 * Math.cos(3 * a),
      0.31 * Math.sin(a),
      0.05,
      0.086,
      0.054
    );
  }
  for (let j = 0; j < 8; j++) {
    const angle = (j * Math.PI) / 4;
    const leaf = oval(
      root,
      fat,
      0.106 * Math.sin(angle),
      -0.631 + 0.106 * Math.cos(angle),
      0.271,
      0.018,
      0.072,
      0.012
    );
    leaf.rotation.z = -angle;
  }
  for (const y of [-0.459, -0.79]) {
    for (let i = 0; i < 11; i++) {
      const phi = (i - 5) * 0.208;
      const stitch = oval(
        root,
        fat,
        0.012 + 0.275 * Math.sin(phi),
        y + 0.014 * (i % 2),
        0.275 * Math.cos(phi),
        0.017,
        0.023,
        0.012
      );
      stitch.rotation.z = i % 2 ? 0.57 : -0.57;
    }
  }
  for (const y of [-0.41, -0.85])
    part(root, new T.TorusGeometry(0.278, 0.014, 6, 28), fat, 0.016, y, 0).rotation.x = Math.PI / 2;
}

function fire(parent: T.Group, clock: T.Node<'float'>) {
  const rng = seed(462);
  const ember = shine(3.8, 0.26, 0.006);
  const flames = new T.Group();
  parent.add(flames);
  // Curled translucent flame volumes with hot inner tongues.
  const fireColors = [
    new T.Color(3.4, 1.25, 0.156),
    new T.Color(2.63, 0.48, 0.033),
    new T.Color(1.4, 0.063, 0.004),
    new T.Color(0.37, 0.018, 0.002),
  ];
  const plume: number[] = [];
  const xyz: number[] = [],
    rgb: number[] = [],
    idx: number[] = [];
  for (let i = 0; i < 26; i++) {
    const x = (rng() - 0.5) * 2.76,
      z = rng() * 0.84 - 0.69;
    const size = 0.4 + (1.6 - Math.abs(x) * 0.76) * rng();
    const phase = rng() * Math.PI * 2,
      base = xyz.length / 3;
    for (let j = 0; j <= 12; j++) {
      const p = j / 12,
        rad = (1 - p) ** 0.97 * (0.046 + 0.121 * Math.sin(Math.PI * p));
      const col = fireColors[Math.floor(p * 2.99)]
        .clone()
        .lerp(fireColors[1 + Math.floor(p * 2.99)], (p * 2.99) % 1);
      col.multiplyScalar((1 - p) ** 0.42 * 0.83);
      for (let k = 0; k < 7; k++) {
        const a = (2 * Math.PI * k) / 7;
        xyz.push(
          x + rad * Math.cos(a) + p * (0.28 * Math.sin(p * 7 + phase) - x * 0.22),
          -3.47 + size * p,
          z + rad * 0.66 * Math.sin(a)
        );
        plume.push(p, phase);
        rgb.push(...col.toArray());
        if (j) {
          const f = base + j * 7 + k,
            g = base + j * 7 + ((k + 1) % 7);
          idx.push(f, f - 7, g, g, g - 7, f - 7);
        }
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  geo.setIndex(idx);
  geo.setAttribute('plume', new T.Float32BufferAttribute(plume, 2));
  const uv = attribute('plume', 'vec2');
  const hot = new T.MeshBasicNodeMaterial({
    vertexColors: true,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const sway = sin(clock.mul(5.3).add(uv.y).sub(uv.x.mul(5)))
    .mul(0.131)
    .add(sin(clock.mul(2.6)).mul(0.063));
  const rise = sin(clock.mul(6.46).add(uv.y.mul(4)))
    .mul(0.235)
    .add(sin(clock.mul(13.4).sub(uv.x)).mul(0.075));
  hot.positionNode = positionLocal.add(vec3(sway, rise, sway.mul(0.4)).mul(uv.x));
  flames.add(new T.Mesh(geo, hot));
  mist(parent, 0, -2.71, 0.74, 6.57, 5.3, 0.38, 0xff6b04);
  mist(parent, -0.17, -3.06, 1, 5.08, 2.85, 0.43, 0xff8704);
  const sparks: Parameters<typeof beads>[0] = [];
  for (let j = 0; j < 87; j++)
    sparks.push([v(rng() * 2.46 - 1.23, -3.48, 0.19), 0.014 + rng() * 0.017, new T.Color(3.8, 1.01, 0.031)]);
  const ash: T.InstancedMesh<T.BufferGeometry, T.Material> = beads(sparks, 0);
  const mat = new T.MeshBasicNodeMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const phase = float(instanceIndex).mul(3.173);
  const life = fract(clock.mul(phase.sin().mul(0.13).add(0.51)).add(phase));
  const height = life.mul(phase.mul(17).sin().mul(0.73).add(1.68));
  mat.positionNode = positionLocal.add(vec3(sin(clock.mul(3.54).add(phase)).mul(0.14), height, 0));
  mat.opacityNode = life.oneMinus().pow2();
  ash.material.dispose();
  ash.material = mat;
  ash.frustumCulled = false;
  parent.add(ash);
  for (let j = 0; j < 6; j++) {
    const piece = new T.Group();
    parent.add(piece);
    piece.position.set((j % 2 ? 1 : -1) * 0.38, -3.5 + j * 0.061, -0.46 + j * 0.17);
    piece.rotation.z = 1.57 + (j % 2 ? 0.143 : -0.23);
    piece.rotation.y = (j % 2 ? 1 : -1) * 0.54;
    rod(piece, bark, 0, 0, 0, 0.162, 1.99, 0.179);
    for (const sign of [-1, 1]) rod(piece, trunk, 0, sign, 0, 0.13, 0.013);
    for (let k = 0; k < 20; k++) oval(piece, ember, 0.136, rng() * 1.9 - 0.95, 0.08, 0.016, 0.064, 0.013);
  }
  for (const x of [-1.6, -0.8, 0, 0.8, 1.6]) {
    rod(parent, iron, x, -3.481, 0.73, 0.042, 0.71);
    oval(parent, brass, x, -3.126, 0.73, 0.062);
  }
  box(parent, iron, 0, -3.47, 0.73, 3.34, 0.062, 0.062);
}

export function fireplace(scene: T.Group, clock: T.Node<'float'>) {
  const group = new T.Group();
  group.position.set(10.95, 0, -6.5);
  scene.add(group);
  const stone = [0x86614d, 0x755447, 0x946a52, 0x714633, 0x715349].map(slate);
  const rng = seed(190);
  const mantle = oak(0x794028);
  const joint = slate(0x38232a);
  box(group, joint, 0, 3.7, -1.69, 6.15, 7, 1.1, 0.08);
  for (let j = 0; j < 10; j++) {
    const count = j % 2 ? 4 : 5;
    const width = 6.15 / count;
    for (let k = 0; k < count; k++)
      box(
        group,
        stone[(j * 5 + k) % 4],
        (k - (count - 1) / 2) * width,
        0.99 + j * 0.632,
        -1.135,
        width - 0.017,
        0.631,
        0.36 + rng() * 0.1,
        0.056
      );
  }
  for (const sign of [-1, 1]) {
    box(group, joint, sign * 2.96, -1.82, -0.87, 1.45, 4.36, 2.6, 0.05);
    for (let j = 0; j < 8; j++) {
      const w = 1.55 + rng() * 0.113;
      box(
        group,
        stone[Math.floor(rng() * 5)],
        sign * 2.96,
        -3.69 + j * 0.546,
        -0.84,
        w,
        0.539,
        2.64 + rng() * 0.25,
        0.112
      );
    }
  }
  box(group, joint, 0, -1.89, -2.06, 4.93, 4.36, 0.42);
  box(group, joint, 0, 0.07, -0.91, 6.6, 0.45, 2.74, 0.035);
  for (let i = 0; i < 15; i++) {
    const a = (i - 7) * 0.158;
    const tile = box(
      group,
      stone[i % 5],
      Math.sin(a) * 2.53,
      -2.44 + Math.cos(a) * 2.41,
      0.089,
      0.436,
      0.943,
      1.06,
      0.05
    );
    tile.rotation.z = -a;
  }
  for (let j = 0; j < 13; j++)
    for (let k = 0; k < 9; k++)
      box(
        group,
        bark,
        (k - 4) * 0.593 + (j % 2 ? 0.27 : 0),
        -3.71 + j * 0.32,
        -1.81,
        0.576,
        0.296,
        0.21,
        0.022
      );
  box(group, mantle, 0, 0.494, -0.575, 8.17, 0.421, 3.22, 0.074);
  box(group, brass, 0, 0.431, 1.03, 8.08, 0.036, 0.029);
  box(group, stone[1], 0, -3.92, -0.16, 8.11, 0.45, 3.26, 0.065);
  contact(group, 0, -4.168, 0.92, 11, 4.91);
  fire(group, clock);
  evergreens(group);
  stocking(group, -2.53, -0.24, tapestry);
  stocking(group, -1.26, -0.128, cloth(0x165b46));
  stocking(group, 1.62, 0.22, tapestry);
  const light = new T.PointLight(0xff6821, 32, 12.5, 2);
  light.position.set(0.15, -2.51, 0.03);
  group.add(light);
  const up = new T.PointLight(0xff9c43, 32, 10, 2);
  up.position.set(-1.71, 2.01, 2.07);
  group.add(up);
  return light;
}
