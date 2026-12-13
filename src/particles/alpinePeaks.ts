import * as THREE from 'three/webgpu';
import reliefUrl from '../assets/forest/ridges.bin?url&inline';
export const SNOW_SURFACE_Y = -4.72;
function createSeededRandom(seed = 20261225): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Six 129×129 elevation grids, baked by scripts/bake-alpine-relief.mjs.
// Import inline so no texture load, extra request or async terrain swap is needed.
const SIDE = 129;
const RADIUS = (SIDE - 1) / 2;
const relief = atob(reliefUrl.slice(reliefUrl.indexOf(',') + 1));
const { smoothstep, degToRad, lerp } = THREE.MathUtils;
type Summit = [
  bearing: number,
  distance: number,
  height: number,
  halfWidth: number,
  depth: number,
  terrain: number,
  turn: number,
];

// Place the tall ridges to either side of the moon, with lower foothills
// crossing the valley at a different angle. Angles are in degrees.
const peaks: Summit[] = [
  [-42, 172, 37, 67, 50, 1, 150],
  [-29, 184, 45, 74, 62, 0, -132],
  [-23, 216, 43, 68, 60, 4, 163],
  [-16, 171, 32, 64, 51, 2, 171],
  [-10, 217, 36, 68, 57, 5, -77],
  [3, 189, 22, 69, 50, 3, 48],
  [9, 219, 30, 64, 54, 1, -65],
  [15, 179, 31, 67, 50, 0, 160],
  [21, 226, 43, 66, 52, 3, -24],
  [28, 176, 40, 76, 61, 5, -10],
  [43, 172, 38, 64, 54, 2, 124],
  [-26, 126, 23, 58, 43, 3, -63],
  [-14, 135, 18, 53, 40, 5, 110],
  [8, 121, 12, 47, 32, 1, 0],
  [23, 133, 23, 53, 42, 4, 178],
  [37, 116, 16, 44, 34, 0, 55],
  // Lower, distant saddles behind the three broadest passes in the orbit.
  [84, 218, 32, 68, 53, 3, -52],
  [144, 221, 31, 74, 52, 2, 18],
  [207, 225, 34, 68, 53, 4, -95],
];
const rng = createSeededRandom(4837);
for (let a = 58, i = 0; a < 314; a += 19, i++) {
  peaks.push([
    a + rng() * 6,
    163 + rng() * 27,
    27 + rng() * 19,
    60 + rng() * 17,
    50 + rng() * 12,
    i % 6,
    rng() * 360,
  ]);
  peaks.push([
    a - 10 + rng() * 8,
    117 + rng() * 20,
    12 + rng() * 13,
    44 + rng() * 15,
    30 + rng() * 11,
    (i + 3) % 6,
    rng() * 360,
  ]);
}

// Normalised coordinates span the footprint of one mountain. Taper the outer
// slopes below the ground so adjacent mountains intersect without cut edges.
function heightAt(start: number, u: number, v: number, height: number) {
  const uu = u * u,
    vv = v * v;
  const edge4 = uu * uu + vv * vv;
  if (edge4 >= 1) return -5;
  const x = (u + 1) * RADIUS,
    z = (v + 1) * RADIUS;
  const ix = Math.floor(x),
    iz = Math.floor(z);
  const p = start + iz * SIDE + ix;
  const a = lerp(relief.charCodeAt(p), relief.charCodeAt(p + 1), x - ix);
  const b = lerp(relief.charCodeAt(p + SIDE), relief.charCodeAt(p + SIDE + 1), x - ix);
  const raw = (lerp(a, b, z - iz) - 34) / 221;
  const shoulder = 0.24 * (uu + vv);
  const apron = 1 - smoothstep(Math.sqrt(Math.sqrt(edge4)), 0.58, 1);
  return Math.max(-5, (height * (raw - shoulder) + 5) * apron - 5);
}

function segments([bearing, distance, height]: Summit, lowSpec: boolean) {
  if (height < 26 || (distance > 210 && bearing > 45)) return lowSpec ? 22 : 32;
  if (bearing >= -42 && bearing <= 43) return lowSpec ? 44 : 68;
  return lowSpec ? 32 : 48;
}

export function buildAlpinePeaks(lowSpec: boolean) {
  const grids = peaks.map((peak) => segments(peak, lowSpec));
  const vertices = grids.reduce((total, n) => total + (n + 1) ** 2, 0);
  const indexCount = grids.reduce((total, n) => total + 6 * n * n, 0);
  const xyz = new Float32Array(vertices * 3);
  const tint = new Float32Array(vertices * 4);
  const indices = vertices < 65536 ? new Uint16Array(indexCount) : new Uint32Array(indexCount);
  let vertex = 0,
    index = 0;
  const stone = new THREE.Color(0x0c1931),
    silver = new THREE.Color(0xa6ccf5);
  const c = new THREE.Color();
  for (const [k, peak] of peaks.entries()) {
    const [bearing, distance, height, width, depth, terrain, turn] = peak;
    const angle = degToRad(bearing);
    const yaw = angle + degToRad(turn);
    const cx = Math.sin(angle) * distance,
      cz = -Math.cos(angle) * distance;
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw);
    const start = terrain * SIDE * SIDE;
    const steps = grids[k];
    // Light from the upper left, transformed to the local elevation grid.
    const lx = -0.99 * cos - 0.14 * sin,
      lz = 0.99 * sin - 0.14 * cos;
    const du = 1 / RADIUS,
      dv = 1 / RADIUS;
    for (let j = 0; j <= steps; j++) {
      for (let i = 0; i <= steps; i++) {
        const u = (2 * i) / steps - 1,
          v = (2 * j) / steps - 1;
        const x = cx + cos * u * width - sin * v * depth;
        const z = cz + sin * u * width + cos * v * depth;
        const h = heightAt(start, u, v, height);
        const p = vertex++;
        xyz[p * 3] = x;
        xyz[p * 3 + 1] = SNOW_SURFACE_Y + h;
        xyz[p * 3 + 2] = z;
        if (i && j) {
          const q = p - steps - 1;
          indices[index++] = q - 1;
          indices[index++] = p - 1;
          indices[index++] = q;
          indices[index++] = q;
          indices[index++] = p - 1;
          indices[index++] = p;
        }
        if (h <= 0) {
          stone.toArray(tint, p * 4);
          continue;
        }

        // Derive exposure from the full-resolution survey on both quality
        // levels. Concave gullies collect snow, exposed buttresses shed it.
        const west = heightAt(start, u - du, v, height);
        const east = heightAt(start, u + du, v, height);
        const north = heightAt(start, u, v - dv, height);
        const south = heightAt(start, u, v + dv, height);
        const nx = (west - east) / (2 * du * width);
        const nz = (north - south) / (2 * dv * depth);
        const ny = 1 / Math.sqrt(1 + nx * nx + nz * nz);
        const hollow = THREE.MathUtils.clamp((west + east + north + south) * 0.25 - h, -0.6, 0.6);
        const snowline = smoothstep(h, 8, 34);
        const deposit = ny + 0.22 * hollow + 0.2 * snowline;

        // Trace a short horizon once at build time. A raised ridge shades the
        // slopes behind it even where their normals would otherwise face the moon.
        let horizon = 0;
        for (let d = 2; d <= 32; d *= 2) {
          const block = heightAt(start, u + (lx * d) / width, v + (lz * d) / depth, height);
          horizon = Math.max(horizon, (block - h) / d);
        }
        const incidence = Math.max(0, (nx * lx + nz * lz + 0.5) * ny * 0.89);
        const exposed = 1 - smoothstep(horizon, 0.32, 0.65);
        // Exposed crests catch skylight even on the dark side of the ridge.
        const sky = ny * (0.09 + 0.1 * exposed) - 0.075 * hollow;
        const diffuse = 0.034 + sky + 0.405 * incidence * exposed;
        c.copy(stone).lerp(silver, diffuse * (0.04 + 0.96 * snowline));
        c.toArray(tint, p * 4);
        tint[p * 4 + 3] = deposit;
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
  geo.setAttribute('alpineTint', new THREE.BufferAttribute(tint, 4));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}
