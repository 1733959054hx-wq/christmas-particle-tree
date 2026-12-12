import * as THREE from 'three/webgpu';
import { createSeededRandom } from './treeGeometry';

export type SpruceDetail = 'near' | 'grove' | 'ridge';

// Normalised to one metre. Every spray starts on its parent branch, including
// the tiny exposed tips beneath the scalloped edge of the snow.
export function buildSpruce(variant: number, detail: SpruceDetail, lowSpec = false) {
  const random = createSeededRandom(1273 + 3947 * variant);
  const near = detail === 'near',
    far = detail === 'ridge';
  const xyz: number[] = [],
    tint: number[] = [],
    indices: number[] = [];
  const pine = new THREE.Color(0x15313b),
    bark = new THREE.Color(0x493635);
  const ice = new THREE.Color(0x53729d),
    powder = new THREE.Color(0xbdd6f4);
  const col = new THREE.Color();
  const fringes = createSeededRandom(651 + variant * 118);
  const lean = (random() - 0.5) * 0.044;
  function node(x: number, y: number, z: number, c: THREE.Color, light: number, snow = 0) {
    xyz.push(x + lean * y * y, y, z);
    tint.push(c.r * light, c.g * light, c.b * light, snow);
    return xyz.length / 3 - 1;
  }

  for (let j = 0; j < 2; j++) {
    const r = j ? 0.0018 : 0.019;
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * i) / 4;
      node(Math.cos(a) * r, j ? 1 : -0.055, Math.sin(a) * r, j ? ice : bark, 0.65);
      if (j) {
        const k = (i + 1) % 8;
        indices.push(i, i + 8, k, k, i + 8, k + 8);
      }
    }
  }

  // Closed cross-sections follow the weight of the snow. The upper arc carries
  // a continuous cap. A sharper lower arc is kept dark under adjacent boughs.
  function spray(
    x: number,
    y: number,
    z: number,
    angle: number,
    length: number,
    width: number,
    depth: number,
    fall: number,
    exposure: number,
    branch: boolean,
  ) {
    const ca = Math.cos(angle),
      sa = Math.sin(angle);
    const steps = branch ? (far ? 3 : near ? 8 : 4) : 3;
    const sides = branch ? (far ? 6 : near ? 14 : 10) : near ? 8 : 6;
    const phase = random() * Math.PI * 2;
    const bend = (random() - 0.5) * width * 0.55;
    const base = xyz.length / 3;
    const snowLine = branch ? 0.87 + random() * 0.09 : 0.55 + random() * 0.29;
    const height = (t: number) => y + Math.sin(t * Math.PI) * depth * 0.28 - fall * t ** 1.48;
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      const span = Math.sin((0.12 + 0.88 * t) * Math.PI) ** 0.64;
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const side = Math.cos(a),
          up = Math.sin(a);
        const lobe = Math.sin(phase + 16 * t + side * 3.2);
        const extent = width * span * (1 + 0.095 * lobe + 0.04 * random());
        const forward = length * (t + 0.04 * lobe * span);
        const cross = bend * t * t + side * extent;
        const droop = side * side * (0.56 + 0.14 * lobe);
        const h = height(t) + depth * span * (up - droop + 0.085 * lobe);
        const cover =
          THREE.MathUtils.smoothstep(up + 0.19 * lobe, 0.025, 0.39) *
          THREE.MathUtils.smoothstep(snowLine - t, 0, 0.2);
        const light = exposure * (branch ? 0.24 + 0.76 * t : 0.8 + 0.2 * t);
        col
          .copy(ice)
          .lerp(powder, Math.max(0, up) * 0.88)
          .lerp(pine, 1 - cover);
        node(x + ca * forward - sa * cross, h, z + sa * forward + ca * cross, col, light, cover);
        if (j) {
          const p = base + j * sides + i,
            q = base + j * sides + ((i + 1) % sides);
          indices.push(p - sides, p, q - sides, p, q, q - sides);
        }
      }
    }
    const tip = node(x + ca * length - sa * bend, height(1), z + sa * length + ca * bend, pine, exposure * 0.65);
    for (let i = 0; i < sides; i++) indices.push(tip - sides + i, tip, tip - sides + ((i + 1) % sides));
    for (let i = 1; i < sides - 1; i++) indices.push(base, base + i, base + i + 1);

    // Hanging green tips interrupt the silhouette underneath the curled snow.
    // Keep them in the nearest models only, where they cover multiple pixels.
    if (near && !branch && length > 0.03) {
      for (let i = 0; i < (lowSpec ? 3 : 5); i++) {
        const t = 0.49 + fringes() * 0.36;
        const d = length * t;
        const side = (i % 2 ? -1 : 1) * width * (0.19 + fringes() * 0.46);
        const anchor = bend * t * t + side;
        const h = height(t) - depth * 0.38;
        const reach = (0.11 + fringes() * 0.19) * length;
        const dx = x + ca * d - sa * anchor,
          dz = z + sa * d + ca * anchor;
        const bx = sa * width * 0.23,
          bz = -ca * width * 0.23;
        const shade = 0.36 + fringes() * 0.56;
        const start = node(dx + bx, h, dz + bz, pine, shade);
        node(dx - bx, h, dz - bz, pine, shade);
        node(dx + ca * reach * 0.8, h + depth * 0.27, dz + sa * reach * 0.8, pine, shade * 1.27);
        node(
          dx + ca * reach - sa * side,
          h - depth * (0.9 + fringes() * 0.62),
          dz + sa * reach + ca * side,
          pine,
          0.45,
        );
        indices.push(start, start + 1, start + 3, start + 1, start + 2, start + 3, start + 2, start, start + 3);
      }
    }
    if (!branch || far) return;
    // Fan out pairs of short, snow-weighted side shoots. Their stems start
    // inside the central spray, even when the parent has a strong sideways bend.
    const pairs = near ? (lowSpec ? 3 : 4) : 1;
    for (let j = 0; j < pairs; j++) {
      for (const sign of [-1, 1]) {
        const t = (near ? 0.16 + j * (0.51 / (pairs - 1)) : 0.36) + 0.04 * random();
        const len = length * (0.58 - t * 0.36) * (0.83 + 0.29 * random());
        const px = x + ca * length * t - sa * bend * t * t,
          pz = z + sa * length * t + ca * bend * t * t;
        spray(
          px,
          height(t) - depth * 0.16,
          pz,
          angle + sign * (0.92 - 0.71 * t),
          len,
          width * (0.62 - t * 0.32),
          depth * (0.73 - t * 0.24),
          fall * (0.47 + 0.2 * t) + depth * 0.34,
          exposure * (0.57 + t * 0.48),
          false,
        );
      }
    }
  }

  // Stagger whorls and vary the crown from a tall slender spire to a broad fir.
  const tiers = (far ? 8 : 11) + (variant % 3);
  const broad = [1, 0.91, 1.13, 0.95][variant % 4];
  for (let j = 0; j < tiers; j++) {
    const t = j / tiers,
      y = 0.13 + t * 0.84;
    const branches = Math.round((far ? 6 : 8) - t * 3);
    const spread = (0.235 * (1 - t) ** 0.86 + 0.017) * broad * (0.88 + random() * 0.24);
    const offset = j * 2.4 + 0.55 * random();
    for (let k = 0; k < branches; k++) {
      const angle = offset + ((k + random() * 0.32) * Math.PI * 2) / branches;
      const len = spread * (0.78 + random() * 0.36);
      const h = y + (random() - 0.5) * (0.053 - t * 0.032);
      const thick = (far ? 0.015 : 0.0065) + len * (far ? 0.132 : 0.102);
      const fall = len * (0.255 + random() * 0.18) * (1 - t * 0.19) + t * (far ? 0.036 : 0.016);
      const width = len * ((far ? 0.43 : near ? 0.245 : 0.3) + 0.085 * t);
      spray(0, h, 0, angle, len, width, thick, fall, 0.68 + random() * 0.32, j < tiers - 2 || far);
    }
  }
  for (let i = 0; i < 9; i++) {
    const len = 0.052 - i * 0.0048;
    spray(0, 0.899 + i * 0.011, 0, 2.4 * i, len, len * 0.33, 0.006, len * 0.32, 0.96, false);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('alpineTint', new THREE.Float32BufferAttribute(tint, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
