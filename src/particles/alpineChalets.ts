import * as THREE from 'three/webgpu';
import { woodlandHeight } from './woodlandTerrain';

export interface CottagePlacement {
  x: number;
  z: number;
  style: number;
  size: number;
  hasSmoke?: boolean;
}

type Point = [number, number, number];

// The eight silhouettes follow the two rows of cottages-atlas. Local +Z is the entrance.
// Fixed yaw, including at the back of the village, lets the camera see around corners.
export function cottageLayout(site: CottagePlacement) {
  const { x, z, style, size } = site;
  const scale = size / 10.9;
  const yaw = Math.atan2(-x, -z) + Math.sign(x * z) * (0.31 + 0.057 * (style % 4));
  // The old cutouts had zero depth. Leave room for the eaves and porch at full zoom out.
  const r = Math.hypot(x, z);
  const push = Math.max(1, (29.8 + 5.7 * scale) / r);
  return { ...site, x: x * push, z: z * push, yaw, scale };
}

// All solid parts of one house share an indexed mesh. The fourth channel marks glass
// so that windows brighten independently of the reflected moonlight on wood and snow.
export function buildChalet(site: ReturnType<typeof cottageLayout>, bulbs: number[], simple: boolean) {
  const { style, yaw, scale, x, z } = site;
  const base = woodlandHeight(x, z);
  const phase = x * 12.31 + z * 0.735;
  const timber = [0, 3, 5, 7].includes(style);
  const balcony = style === 2 || style === 6;
  const tall = style === 0 || style === 2;
  const eave = tall ? 4.46 : 2.98;
  const rise = [2.7, 2.62, 2.32, 3.04, 2.25, 2.86, 2.2, 2.52][style];
  const half = 3.04,
    depth = 2.64,
    peak = eave + rise;
  const wood = 0x472f29,
    beam = 0x30232a,
    board = 0x795143;
  const plaster = style === 7 ? 0xc6a786 : 0xa09a96;
  const snow = 0xadcdf3,
    ice = 0x6683af,
    stone = 0x585565;
  const local: number[] = [];
  const xyz: number[] = [],
    tint: number[] = [],
    indices: number[] = [];
  const col = new THREE.Color();
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw);
  function world([u, v, w]: Point): Point {
    return [x + scale * (cos * u + sin * w), base + scale * v, z + scale * (cos * w - sin * u)];
  }
  function vertex(p: Point, paint: number, light: number, glass = 0) {
    const n = xyz.length / 3;
    col.setHex(paint).multiplyScalar(light);
    xyz.push(...world(p));
    local.push(...p, peak);
    // The signed material tag separates snow, timber and emissive glass.
    tint.push(col.r, col.g, col.b, paint === snow || paint === ice ? -1 : glass);
    return n;
  }
  function face(points: Point[], paint: number, light = 1, glass = 0) {
    const n = xyz.length / 3;
    const top = Math.max(...points.map((p) => p[1]));
    for (const p of points) vertex(p, paint, light * (glass && p[1] === top ? 0.37 : 1), glass);
    indices.push(n, n + 1, n + 2);
    if (points.length === 4) indices.push(n, n + 2, n + 3);
  }
  // Rectangular beams can be pitched in the gable plane, or turned onto a side wall.
  function beamBox(
    u: number,
    y: number,
    w: number,
    width: number,
    height: number,
    length: number,
    paint: number,
    angle = 0,
    side = false,
    glass = 0,
  ) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const corners: Point[] = [];
    for (let i = 0; i < 8; i++) {
      const a = i & 1 ? width / 2 : -width / 2;
      const b = i & 2 ? height / 2 : -height / 2;
      const horizontal = u + a * c - b * s,
        outward = w + (i & 4 ? length / 2 : -length / 2);
      corners.push(side ? [outward, y + a * s + b * c, -horizontal] : [horizontal, y + a * s + b * c, outward]);
    }
    const [a, b, d, e, f, g, h, j] = corners;
    face([f, g, j, h], paint, 1, glass);
    face([b, a, d, e], paint, 0.8, glass);
    face([a, f, h, d], paint, 0.72, glass);
    face([g, b, e, j], paint, 0.54, glass);
    face([h, j, e, d], paint, 1.18, glass);
    face([a, b, g, f], paint, 0.32, glass);
  }
  function light(p: Point) {
    bulbs.push(...world(p), bulbs.length * 0.19);
  }
  function roof(
    cx: number,
    top: number,
    cz: number,
    run: number,
    slope: number,
    len: number,
    thick: number,
    side = false,
  ) {
    const pitch = Math.atan(slope);
    for (const sign of [-1, 1]) {
      const mid = cx + (sign * run) / 2,
        level = top - (run * slope) / 2;
      const span = run / Math.cos(pitch);
      beamBox(mid, level, cz, span + 0.12, thick * 0.62, len, beam, -sign * pitch, side);

      if (run > 2) {
        for (let i = 1; i <= 21; i++) {
          const t = i / 21;
          light([sign * run * t, top - run * t * slope - 0.14 - Math.sin(t * Math.PI) * 0.055, len / 2 + 0.025]);
          light([
            sign * (run + 0.035),
            top - run * slope - 0.12 - 0.19 * Math.abs(Math.sin(t * Math.PI * 2)),
            len * (t - 0.5),
          ]);
        }
      }
    }
    // One continuous snow blanket. Round the ridge and tuck the perimeter
    // under the overhang, so the snow has a lip when viewed from below.
    const main = run > 2;
    const steps = main ? (simple ? 8 : 16) : 4;
    const edge = main ? 0.16 : 0.065;
    const sample = (i: number, max: number) => {
      const d = Math.min(i, steps + 4 - i);
      const at =
        d === 0
          ? max - 0.015
          : d === 1
            ? max + edge
            : d === 2
              ? max + edge * 0.76
              : (max - edge) * Math.abs(((i - 2) * 2) / steps - 1);
      return [i < (steps + 4) / 2 ? -at : at, d === 0 ? 0.16 : d === 1 ? 0.65 : d === 2 ? 1.21 : 1.56];
    };
    const stride = steps + 5;
    for (let i = 0; i < stride; i++) {
      const [u, sideBand] = sample(i, run);
      for (let j = 0; j < stride; j++) {
        const [w, endBand] = sample(j, len / 2);
        const lip = Math.min(sideBand, endBand);
        const ripple = Math.sin(u * 2.48 + w * 0.82 + phase) * 0.056 + Math.sin(w * 4.17 - u * 1.33) * 0.034;
        const h =
          top - Math.sqrt(u * u + edge * edge) * slope + thick * (lip + ripple + 0.2 * Math.exp(-u * u * 0.8));
        const p: Point = side ? [cz + w, h, -(cx + u)] : [cx + u, h, cz + w];
        const lit = (0.78 - 0.19 * Math.tanh(4 * u) + ripple) * (0.29 + 0.46 * lip);
        const n = vertex(p, snow, lit);
        if (i && j) indices.push(n - stride - 1, n - stride, n, n - stride - 1, n, n - 1);
      }
    }
  }

  beamBox(0, -0.38, 0, 6.26, 1.76, 5.42, stone);
  beamBox(0, (eave + 0.38) / 2, 0, half * 2, eave - 0.38, depth * 2, timber ? plaster : wood);
  for (const sign of [-1, 1]) {
    const w = sign * depth;
    face(
      [
        [-half, eave, w],
        [half, eave, w],
        [0, peak, w],
      ],
      timber ? plaster : board,
      0.84,
    );
    for (const k of [-1, 1]) beamBox(k * half, eave / 2, w, 0.2, eave, 0.22, beam);
    beamBox(0, eave - 0.05, w, 6.2, 0.2, 0.2, beam);
    for (const k of [-1, 1]) {
      beamBox(k * 1.05, eave + rise * 0.31, w, 0.13, rise * 0.65, 0.18, beam);
      if (timber) beamBox(k * 1.91, eave + rise * 0.2, w, 0.15, rise * 0.47, 0.14, wood, -k * 0.58);
    }
  }
  for (const side of [true, false]) {
    for (const sign of [-1, 1]) {
      const w = sign * (side ? half : depth);
      const width = side ? depth : half;
      if (timber || balcony) {
        for (const dx of [-1, 1]) beamBox(dx * width * 0.35, eave / 2, w, 0.135, eave, 0.14, beam, 0, side);
        if (tall) beamBox(0, 2.45, w, width * 2, 0.22, 0.2, beam, 0, side);
      } else if (!simple) {
        for (let h = 0.57; h < eave; h += 0.265) beamBox(0, h, w, width * 2 + 0.27, 0.19, 0.14, 0x634338, 0, side);
      }
      function windowAt(u: number, y: number, size = 1) {
        const offset = (d: number) => w + d * sign;
        // Negative size selects a soft pool of light in the eave-light batch.
        const center: Point = side ? [offset(0.29), y, -u] : [u, y, offset(0.29)];
        const fire = 0.74 + 0.24 * Math.sin(phase + y * 7 + u * 4 + sign);
        bulbs.push(...world(center), -3.05 * size * scale * fire);
        beamBox(u, y, offset(0.1), size * 0.97, size * 1.36, 0.15, beam, 0, side);
        beamBox(u, y, offset(0.19), size * 0.72, size * 1.06, 0.055, 0xffb769, 0, side, fire);
        beamBox(u, y, offset(0.23), 0.055, size * 1.09, 0.04, wood, 0, side);
        beamBox(u, y + size * 0.14, offset(0.23), size * 0.76, 0.055, 0.04, wood, 0, side);
        beamBox(u, y - size * 0.64, offset(0.22), size * 1.1, 0.09, 0.29, ice, 0, side);
        if (!simple) {
          beamBox(u, y - size * 0.19, offset(0.23), size * 0.76, 0.032, 0.04, wood, 0, side);
          beamBox(u, y - size * 0.62, offset(0.21), size * 1.17, 0.14, 0.26, board, 0, side);
          if (!side && sign > 0 && (y < 2 || style === 7)) {
            beamBox(u, y - size * 0.53, offset(0.31), size * 0.98, 0.115, 0.16, 0x19533f);
            for (let k = -1; k <= 1; k++)
              beamBox(u + size * k * 0.32, y - size * 0.55, offset(0.4), 0.11, 0.1, 0.08, 0xbb2534);
          }
        }
        if (!simple && timber)
          for (const k of [-1, 1]) {
            beamBox(u + k * size * 0.59, y, offset(0.105), size * 0.22, size * 1.13, 0.08, 0x28433f, 0, side);
          }
      }
      for (const k of [-1, 1]) {
        windowAt(k * width * 0.65, 1.46);
        if (tall) windowAt(k * width * 0.65, 3.44, 0.89);
      }
      if (!side) windowAt(0, eave + rise * 0.39, 0.92);
      if (tall) windowAt(0, 3.44);
    }
  }
  roof(0, peak, 0, 3.51, rise / half, 6.53, 0.28);
  if ([0, 2, 5].includes(style)) {
    const flank = Math.sign(x * z) > 0 ? -1 : 1;
    for (const k of [-1, 1]) {
      const level = peak - rise * 0.62 + 0.16;
      beamBox(k, level, flank * 2.12, 1.22, 1.19, 1.3, wood, 0, true);
      beamBox(k, level, flank * 2.78, 0.51, 0.74, 0.06, 0xffbc6b, 0, true, 0.84);
      beamBox(k, level, flank * 2.82, 0.054, 0.75, 0.04, wood, 0, true);
      beamBox(k, level, flank * 2.82, 0.53, 0.054, 0.04, wood, 0, true);
      face(
        [
          [flank * 2.78, level + 0.59, -k - 0.61],
          [flank * 2.78, level + 0.59, -k + 0.61],
          [flank * 2.78, level + 1.1, -k],
        ],
        board,
      );
      roof(k, level + 1.12, flank * 2.12, 0.78, 0.85, 1.63, 0.14, true);
    }
  }
  // Porch, stair treads and a garland on the front door.
  beamBox(0, 1.26, 2.76, 1.36, 2.5, 0.19, beam);
  beamBox(0, 1.24, 2.88, 1.04, 2.19, 0.1, style === 0 ? 0x234539 : board);
  for (let i = 0; i < 3; i++) beamBox(0, 0.1 - i * 0.11, 3.12 + i * 0.32, 1.87, 0.32, 0.51, stone);
  if (!simple && style !== 0 && style !== 6 && style !== 4) {
    for (let i = 0; i < 12; i++) {
      const t = (Math.PI * i) / 6;
      beamBox(
        Math.cos(t) * 0.325,
        1.64 + Math.sin(t) * 0.325,
        2.96,
        0.19,
        0.22,
        0.12,
        i === 3 ? 0xbc2430 : 0x255039,
        t,
      );
    }
  }
  // Door panels, brass hardware, wall lantern and a small pool of porch light.
  beamBox(0.36, 1.13, 2.98, 0.098, 0.21, 0.09, 0xf5a448);
  for (const k of [-1, 1]) beamBox(k * 0.22, 0.72, 2.942, 0.34, 0.68, 0.043, wood);
  const lantern = style % 2 ? -0.83 : 0.83;
  beamBox(lantern, 1.83, 2.94, 0.22, 0.31, 0.18, 0xffc16f, 0, false, 1);
  beamBox(lantern, 2.02, 2.94, 0.31, 0.071, 0.24, beam);
  beamBox(lantern, 1.65, 2.94, 0.26, 0.052, 0.22, beam);
  bulbs.push(...world([lantern, 1.83, 3.06]), -2.28 * scale);
  if (balcony || style === 0) {
    const level = tall ? 2.48 : 2.64;
    beamBox(0, level, 3.13, 5.68, 0.21, 1.12, wood);
    beamBox(0, level + 0.87, 3.65, 5.77, 0.14, 0.2, snow);
    for (let i = -9; i <= 9; i++) {
      beamBox(i * 0.3, level + 0.44, 3.65, 0.087, 0.86, 0.13, wood);
      const drape = level + 0.64 - 0.18 * Math.cos(i * 0.71);
      beamBox(i * 0.3, drape, 3.75, 0.36, 0.16, 0.14, 0x22513b, 0.35 * Math.sin(i * 0.71));
      if (i % 6 === 0) beamBox(i * 0.3, drape - 0.04, 3.84, 0.2, 0.25, 0.095, 0xbe2835);
      light([i * 0.3, drape - 0.06, 3.87]);
    }
    for (const k of [-1, 1]) beamBox(k * 2.66, level / 2, 3.56, 0.18, level, 0.21, wood);
  } else {
    roof(0, 2.95, 3.19, 1.02, 0.48, 1.11, 0.14);
  }
  // Split logs stacked against the porch, with exposed end grain.
  if (!simple && !timber) {
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 6 - row; i++) {
        const u = 1.48 + 0.209 * i + row * 0.102,
          v = 0.31 + row * 0.183;
        const end = 3.66 + 0.055 * Math.sin(phase + i * 11 + row);
        for (let k = 0; k < 6; k++) {
          const point = (index: number, w: number): Point => [
            u + 0.109 * Math.cos((index * Math.PI) / 3),
            v + 0.109 * Math.sin((index * Math.PI) / 3),
            w,
          ];
          face([point(k, 2.98), point(k + 1, 2.98), point(k + 1, end), point(k, end)], wood, 0.83);
          face([point(k, end), point(k + 1, end), [u, v, end]], 0xb78057, 0.91);
        }
      }
    }
    beamBox(2.01, 0.77, 3.31, 0.89, 0.089, 0.7, snow);
  }
  if (!simple) {
    // Short icicles grow along the downhill eaves, below the snow overhang.
    for (const sign of [-1, 1]) {
      for (let j = 0; j < 15; j++) {
        const w = 0.41 * (j - 7) + 0.09 * Math.sin(j * 4 + phase);
        const h = peak - (3.53 * rise) / half;
        const u = sign * 3.59;
        const tip: Point = [u, h - 0.14 - 0.28 * Math.pow(Math.cos(j * 0.74 + phase), 6), w];
        const a: Point = [u - 0.043, h + 0.112, w],
          b: Point = [u + 0.035, h + 0.112, w + 0.044],
          c: Point = [u + 0.035, h + 0.112, w - 0.044];
        face([a, b, tip], ice, 0.72);
        face([b, c, tip], snow, 0.66);
        face([c, a, tip], ice, 0.53);
      }
    }
  }
  const chimneyX = style % 2 ? 1.19 : -1.26;
  const chimneyZ = style === 0 ? -1.4 : -0.68;
  beamBox(chimneyX, peak - 0.38, chimneyZ, 0.68, 2.54, 0.73, stone);
  if (!simple) {
    for (let i = 0; i < 10; i++) {
      beamBox(chimneyX, peak - 1.11 + i * 0.19, chimneyZ, 0.715, 0.164, 0.775, i % 3 === 0 ? 0x684c49 : 0x43373a);
    }
  }
  beamBox(chimneyX, peak + 0.84, chimneyZ, 0.87, 0.24, 0.91, beam);
  beamBox(chimneyX, peak + 1, chimneyZ, 0.93, 0.14, 0.97, snow);
  // Uneven snow banks at the foot of the masonry with a rolled sunlit edge.
  for (const sign of [-1, 1]) {
    const edge = (sign > 0 && !timber ? 3.17 : 2.64) * sign;
    const steps = simple ? 8 : 16;
    for (let i = 0; i <= steps; i++) {
      const a = (Math.PI * 2 * i) / steps;
      const crinkle = 0.13 * Math.sin(3 * a + phase) + 0.083 * Math.cos(5 * a);
      for (let j = 0; j <= 4; j++) {
        const r = j / 4;
        const h = 0.44 * Math.sqrt(1 - r * r) + crinkle * r - 0.45 * r ** 8;
        const light = 0.48 + 0.23 * (1 - r) - 0.13 * Math.cos(a) + crinkle;
        const n = vertex([edge + Math.cos(a) * r * 1.62, h, 2.73 + Math.sin(a) * r * 1.19], snow, light);
        if (i && j) indices.push(n - 6, n - 5, n, n - 6, n, n - 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('alpineTint', new THREE.Float32BufferAttribute(tint, 4));
  geometry.setAttribute('cabinLocal', new THREE.Float32BufferAttribute(local, 4));
  geometry.setIndex(indices);
  return { geometry, chimney: world([chimneyX, peak + 1.07, chimneyZ]) };
}
