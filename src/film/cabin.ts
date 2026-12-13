import { snowfall } from './midwinter';
import * as T from 'three/webgpu';
import { exp, sin, smoothstep, uv, vec3 } from 'three/tsl';
import { v, seed, wire } from './geometry';
import { box, rod, contact, mist, oval, brass, paint, oak, cloth, part, bow } from './craft';
import { candle, fireplace } from './fireplace';

const red = cloth(0xaa1624),
  green = cloth(0x0b4838),
  ivory = cloth(0xffdda6),
  walnut = oak(0x462016),
  honey = oak(0x894326);
const base = -4.18;
function rug() {
  const n = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(512, 512);
  ctx.fillStyle = '#882323';
  ctx.fillRect(-512, -512, 1024, 1024);
  function ring(r: number, t: number, c: string) {
    ctx.strokeStyle = c;
    ctx.lineWidth = t;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  const flax = '#efbd7c',
    blue = '#233140',
    wine = '#63111c';
  ring(481, 49, blue);
  ring(474, 3, flax);
  ring(456, 4, flax);
  ring(422, 62, wine);
  ring(385, 5, flax);
  ring(370, 10, blue);
  ring(241, 11, wine);
  ring(213, 36, blue);
  ring(246, 2, flax);
  ring(160, 66, wine);
  ring(96, 6, flax);
  for (let i = 0; i < 96; i++) {
    ctx.rotate(Math.PI / 48);
    for (const radius of [70, 145, 210, 303, 420, 487]) {
      if (i % (radius > 400 ? 1 : radius > 210 ? 2 : 4)) continue;
      ctx.save();
      ctx.translate(0, radius);
      ctx.fillStyle = i % 2 || radius < 400 ? flax : blue;
      const r = radius === 303 ? 36 : radius === 487 ? 7 : 14;
      for (let j = 0; j < 4; j++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-r * 0.23, r * 0.56);
        ctx.lineTo(0, r);
        ctx.lineTo(r * 0.23, r * 0.56);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const mat = cloth(0xffffff);
  mat.map = map;
  return mat;
}
function woodwork(root: T.Group) {
  const boards = [0x854528, 0x793c22, 0x843f21, 0x6a341e, 0x61301c].map(oak);
  const rng = seed(5);
  for (let i = 0; i < 26; i++) {
    const z = i * 0.79 - 9;
    for (let j = -1; j < 3; j++)
      box(
        root,
        boards[Math.floor(rng() * boards.length)],
        j * 11 + ((i * 3.3) % 11),
        base - 0.063,
        z,
        10.987,
        0.125,
        0.783,
        0.012
      );
  }
  const carpet = part(root, new T.CircleGeometry(6.08, 112), rug(), 4.26, base + 0.018, -2);
  carpet.rotation.x = -Math.PI * 0.5;
  for (const [x, w] of [
    [-5.35, 13.7],
    [13.83, 15.34],
    [23, 5],
  ]) {
    for (let i = 0; i < 23; i++)
      box(root, boards[i % 5], x, base + 0.35 + 0.68 * i, -9.08, w, 0.685, 0.71, 0.065);
  }
  for (const x of [-5.36, 1.35, 6.5, 15.37, 19.1]) box(root, walnut, x, 2, -8.43, 0.492, 13, 0.81, 0.069);
  for (const h of [base + 0.216, 5.88]) box(root, walnut, 5, h, -8.38, 36, 0.468, 0.62, 0.058);
  box(root, honey, 3.83, -3.42, -8.97, 5.6, 1.8, 0.66);
  box(root, honey, 3.83, 6.51, -8.97, 5.6, 4.6, 0.66);
  for (let i = 0; i < 3; i++) {
    const w = 1.62 - i * 0.024;
    box(root, walnut, 16.98, -2.38 + i * 0.69, -7.48, w, 0.132, 1.3, 0.034);
    for (let j = 0; j < 9; j++) {
      const book = box(
        root,
        [red, green, ivory, honey][(j + i) % 4],
        16.3 + j * 0.16,
        -2 + i * 0.69,
        -7.48,
        0.131,
        0.47 + rng() * 0.136,
        0.98,
        0.018
      );
      book.rotation.z = j === 7 ? -0.24 : 0;
    }
  }
  for (const side of [-1, 1]) box(root, honey, 16.98 + 0.866 * side, -2.38, -7.46, 0.2, 3.58, 1.43, 0.018);
  candle(root, 17, -0.92, -7.54, 0.83);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 4 - i; j++) {
      const x = 14 + j * 0.48 + i * 0.24,
        z = -4.04 + Math.cos(i + j) * 0.056;
      const log = rod(root, walnut, x, base + 0.26 + i * 0.41, z, 0.245, 1.72);
      const end = rod(root, honey, x, base + 0.26 + i * 0.41, z + 0.86, 0.203, 0.01);
      log.rotation.x = end.rotation.x = Math.PI * 0.5;
    }
  contact(root, 14.63, base + 0.009, -3.87, 4.3, 3.3);
}
function windowSeat(root: T.Group, clock: T.Node<'float'>) {
  const x = 3.82,
    z = -8.27,
    y = 0.89,
    w = 4.87,
    h = 7.13;
  const trim = oak(0x622819);
  for (const s of [-1, 1]) {
    box(root, trim, x + w * 0.5 * s, y, z, 0.28, h, 0.46, 0.043);
    box(root, trim, x, y + h * 0.5 * s, z, w + 0.44, 0.29, 0.55, 0.054);
    box(root, brass, x + w * 0.484 * s, y, z + 0.257, 0.029, h, 0.02);
  }
  for (let j = 1; j < 3; j++) box(root, walnut, x + (j / 3 - 0.5) * w, y, z, 0.091, h, 0.185);
  for (let j = 1; j < 4; j++) box(root, walnut, x, y + (j / 4 - 0.5) * h, z, w, 0.085, 0.19);
  box(root, honey, x, y - h / 2, z + 0.23, w + 0.83, 0.18, 1.05, 0.044);
  snowfall(root, clock);
  const rail = rod(root, trim, x, 5.4, -7.64, 0.079, 6.61);
  rail.rotation.z = Math.PI / 2;
  for (const sign of [-1, 1]) {
    oval(root, brass, x + 3.3 * sign, 5.4, -7.64, 0.163);
    for (let i = 0; i < 5; i++) {
      part(
        root,
        new T.TorusGeometry(0.165, 0.021, 8, 28),
        brass,
        x + sign * (1.71 + i * 0.202),
        5.363,
        -7.64
      ).rotation.y = 1.23;
    }
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const path = [];
      for (let i = 0; i < 9; i++) {
        const u = i / 8;
        const xx = x + side * (1.9 + j * 0.142 + 0.68 * Math.sin(3 * u - 0.34) + 0.12 * Math.sin(6 * u));
        path.push(v(xx, 5.41 - u * 9.29, -7.72 + Math.sin(j * 2) * 0.18));
      }
      root.add(wire(path, 0.165, red));
    }
    const tuck = x + side * 2.88;
    for (const y of [0.09, 0.147]) {
      const cord = Array.from({ length: 17 }, (_, j) => {
        const a = (j * Math.PI) / 8;
        return v(tuck + 0.55 * Math.cos(a), y + 0.047 * Math.cos(a * 2), -7.72 + 0.38 * Math.sin(a));
      });
      root.add(wire(cord, 0.027, brass));
    }
    root.add(
      wire([v(tuck, 0.08, -7.34), v(tuck + 0.09, -0.24, -7.297), v(tuck + 0.07, -0.36, -7.31)], 0.019, brass)
    );
    oval(root, brass, tuck + 0.07, -0.36, -7.31, 0.061);
    rod(root, brass, tuck + 0.07, -0.51, -7.31, 0.099, 0.211, 0.038);
  }
  candle(root, x + 0.44, -2.55, -7.72, 0.73);
  candle(root, x + 0.84, -2.55, -7.69, 0.42);
  for (let j = 0; j < 4; j++) {
    const book = box(
      root,
      [ivory, red, green, honey][j],
      3.65,
      base + 0.15 + j * 0.256,
      -6.91,
      1.85,
      0.25,
      1.27,
      0.032
    );
    book.rotation.y = j * 0.09;
  }
  mist(root, 3.8, 2, -7.77, 8, 9, 0.24, 0x468aff);
  const moon = new T.PointLight(0x749fff, 26, 10, 2);
  moon.position.set(4.12, 0.7, -6.87);
  root.add(moon);
}
function gifts(root: T.Group) {
  const deepRed = paperPrint(0x9a1022),
    pine = paperPrint(0x1d4734);
  const ribbon = paint(0xffcb75, 0.27, 0.53);
  const berry = paint(0xae111f, 0.38, 0.12);
  for (const [i, [x, z, w, h, yaw]] of [
    [-2.34, -0.37, 1.25, 1.35, 0.28],
    [-1.05, 0.27, 1.41, 0.91, -0.18],
    [0.84, -0.26, 1.6, 1.21, 0.34],
    [2.06, 0.27, 0.92, 0.81, -0.16],
    [2.91, -1.4, 0.68, 1.01, 0.19],
    [-3.35, -1.71, 0.97, 0.65, 0.1],
    [0.07, 1.32, 0.74, 0.58, -0.39],
    [-2.52, 1.16, 0.89, 0.46, 0.31],
  ].entries()) {
    const gift = new T.Group();
    gift.position.set(x, base + 0.027, z);
    gift.rotation.y = yaw;
    root.add(gift);
    const paper = [pine, ivory, deepRed, green, ivory, red, ivory, deepRed][i],
      tie = paper === ivory ? berry : ribbon;
    box(gift, paper, 0, h * 0.48, 0, w, h * 0.96, w * 0.87, 0.035);
    box(gift, paper, 0, h - 0.087, 0, w + 0.044, 0.183, w * 0.87 + 0.044, 0.022);
    box(gift, tie, 0, h * 0.5 + 0.004, 0, w * 0.168, h + 0.02, w * 0.87 + 0.066, 0.017);
    box(gift, tie, 0, h * 0.5 + 0.004, 0, w + 0.067, h + 0.023, w * 0.168, 0.017);
    const knot = bow(gift, 0, h + 0.044, 0, w * 0.32, tie);
    knot.rotation.x = -1.18;
    contact(gift, 0, 0.009, 0, w * 2.27, w * 1.92);
  }
  contact(root, -0.28, base + 0.036, -2.29, 8.4, 7.25);
}

function supper(root: T.Group, clock: T.Node<'float'>) {
  const table = new T.Group();
  table.position.set(8.02, -3.21, 3.31);
  root.add(table);
  const top = oak(0x854129),
    cream = paint(0xfbe3bb),
    berry = paint(0xa20b14, 0.22, 0.16);
  const coffee = paint(0x3a1006, 0.18),
    ginger = paint(0xba5d1f, 0.61);
  rod(table, top, 0, -0.135, 0, 2.69, 0.26);
  rod(table, brass, 0, -0.094, 0, 2.701, 0.023);
  for (let i = 0; i < 2; i++) {
    const book = new T.Group();
    book.position.set(0.97, i * 0.244, -0.41);
    book.rotation.y = 0.32 - i * 0.43;
    table.add(book);
    box(book, ivory, 0, 0.119, 0, 1.66, 0.22, 1.19, 0.052);
    for (const y of [0.015, 0.227]) box(book, i ? red : green, 0, y, 0, 1.721, 0.047, 1.212, 0.02);
    box(book, i ? red : green, 0.83, 0.121, 0, 0.107, 0.25, 1.21, 0.044);
  }
  const cup = new T.Group();
  cup.position.set(-0.82, 0.006, -0.28);
  table.add(cup);
  contact(cup, -0.12, 0.006, -0.1, 2.31, 1.68);
  rod(cup, berry, 0, 0.456, 0, 0.439, 0.886, 0.571);
  rod(cup, coffee, 0, 0.899, 0, 0.549, 0.017);
  function band(y: number, r: number, mat: T.Material, thickness: number) {
    part(cup, new T.TorusGeometry(r, thickness, 10, 64), mat, 0, y, 0).rotation.x = Math.PI * 0.5;
  }
  band(0.909, 0.555, cream, 0.024);
  band(0.853, 0.56, brass, 0.014);
  band(0.102, 0.458, brass, 0.016);
  const handle = part(cup, new T.TorusGeometry(0.273, 0.071, 13, 42), berry, 0.579, 0.48, 0.18);
  handle.rotation.y = -0.31;
  const rng = seed(935);
  for (let i = 0; i < 8; i++) {
    const a = 2.4 * i;
    const sweet = rod(
      cup,
      cream,
      Math.sin(a) * 0.31,
      0.919 + rng() * 0.054,
      Math.cos(a) * 0.29,
      0.104,
      0.146
    );
    sweet.rotation.x = rng() * 1.1;
    sweet.rotation.z = rng();
  }
  for (let i = 0; i < 8; i++) {
    const leaf = oval(cup, ivory, 0, 0.475, 0.507, 0.025, 0.139, 0.023);
    const theta = (i * Math.PI) / 4;
    leaf.position.set(-0.167 * Math.sin(theta) - 0.133, 0.475 + 0.167 * Math.cos(theta), 0);
    leaf.position.z = Math.sqrt((0.439 + leaf.position.y * 0.148) ** 2 - leaf.position.x ** 2);
    leaf.rotation.z = theta;
  }
  // Backlit cocoa steam, curving and thinning as it rises from the lip.
  const steam = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const u = uv().x.sub(0.5),
    y = uv().y;
  const drift = sin(y.mul(8).sub(clock.mul(1.53)))
    .mul(y)
    .mul(0.127)
    .add(y.mul(0.116));
  const w = u.sub(drift).add(y.mul(11).sub(clock.mul(2.17)).cos().mul(0.042));
  const width = y.mul(0.071).add(0.023);
  const plume = exp(w.div(width).pow2().negate()).add(
    exp(w.add(0.102).div(width.mul(0.7)).pow2().negate()).mul(0.73)
  );
  steam.colorNode = vec3(1, 0.754, 0.551)
    .mul(plume)
    .mul(smoothstep(0.008, 0.17, y))
    .mul(smoothstep(0.14, 0.98, y).oneMinus())
    .mul(0.087);
  part(cup, new T.PlaneGeometry(1.39, 1.47), steam, 0, 1.64, -0.045);
  for (let j = 0; j < 3; j++) {
    const cookie = new T.Group();
    cookie.position.set(-1.58 - j * 0.269, 0.029 + j * 0.063, 0.71 - 0.238 * j);
    cookie.rotation.y = j * 0.97;
    table.add(cookie);
    rod(cookie, ginger, 0, 0.016, 0, 0.361, 0.066);
    part(cookie, new T.TorusGeometry(0.299, 0.014, 6, 28), ivory, 0, 0.054, 0).rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++)
      box(cookie, cream, 0, 0.056, 0, 0.026, 0.013, 0.487).rotation.y = (Math.PI * i) / 3;
  }
  const light = new T.PointLight(0xff994c, 13, 5.8);
  light.position.set(-2.72, 1.47, 1.45);
  table.add(light);
}

function paperPrint(rgb: number) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#' + rgb.toString(16).padStart(6, '0');
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#f4d999';
  for (let j = 0; j < 8; j++)
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.translate(i * 64 + 16 + (j % 2) * 32, j * 64 + 32);
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-3, 4);
        ctx.lineTo(0, 13);
        ctx.lineTo(3, 4);
        ctx.closePath();
        ctx.fill();
        ctx.rotate(Math.PI / 2);
      }
      ctx.restore();
    }
  const surface = cloth(0xffffff);
  surface.map = new T.CanvasTexture(c);
  surface.map.colorSpace = T.SRGBColorSpace;
  return surface;
}
export function cabin(group: T.Group, clock: T.Node<'float'>) {
  supper(group, clock);
  woodwork(group);
  windowSeat(group, clock);
  gifts(group);
  return fireplace(group, clock);
}
