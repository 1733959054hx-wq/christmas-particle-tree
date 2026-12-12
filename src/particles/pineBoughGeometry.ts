import * as THREE from 'three/webgpu';
import { createSeededRandom } from './treeGeometry';

export interface WoodlandPine {
  x: number;
  z: number;
  height: number;
  width: number;
  lean?: number;
}

export interface PlacedSpruce extends WoodlandPine {
  variant: 0 | 1 | 2;
  yaw: number;
  tint: number;
  far: boolean;
}

/** Smooth downward sag curve for snow-weighted spruce boughs. */
export function branchSag(t: number): number {
  return -0.11 * t - 0.25 * t * t;
}

/**
 * High-craft 512x512 procedural fine-needle snow-laden spruce bough texture:
 * hundreds of crisp dark evergreen needles radiating from feathered side twigs,
 * crowned with soft, organic, textured moonlit snow cushions.
 */
export function createFineSpruceBoughTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRandom(31415);

  ctx.clearRect(0, 0, W, H);
  ctx.lineCap = 'round';

  // Central woody bough stem (bottom y=496 -> tip y=24)
  ctx.strokeStyle = '#1b2624';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(256, 496);
  ctx.quadraticCurveTo(260, 260, 256, 26);
  ctx.stroke();

  // 14 pairs of feathered evergreen twigs with hundreds of crisp individual needles
  const pairs = 14;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1); // 0 = base, 1 = tip
    const baseY = 474 - t * 428;
    const envelope = Math.pow(1 - t, 0.72) * (0.85 + 0.15 * Math.sin(t * Math.PI));
    const maxSpan = (188 * envelope + 24) * (0.9 + rand() * 0.2);

    for (const side of [-1, 1]) {
      const tipX = 256 + side * maxSpan;
      const tipY = baseY - maxSpan * (0.34 + rand() * 0.14);

      // Twig spine
      ctx.strokeStyle = '#142929';
      ctx.lineWidth = 3.2 * (1 - t * 0.5);
      ctx.beginPath();
      ctx.moveTo(256, baseY);
      ctx.quadraticCurveTo(256 + side * maxSpan * 0.48, baseY - maxSpan * 0.14, tipX, tipY);
      ctx.stroke();

      // Fine radiating needles along each twig
      const needleCount = Math.max(8, Math.round(20 * (1 - t * 0.45)));
      for (let n = 0; n < needleCount; n++) {
        const u = n / needleCount;
        const nx = 256 + side * maxSpan * u;
        const ny = baseY + (tipY - baseY) * u;
        const nLen = (24 + rand() * 18) * (1 - u * 0.35) * (1 - t * 0.3);
        for (const nSide of [-1, 1]) {
          const ang = (side > 0 ? -0.35 : Math.PI + 0.35) + nSide * (0.55 + rand() * 0.35);
          ctx.strokeStyle =
            rand() < 0.45 ? '#0b1e23' : rand() < 0.78 ? '#153437' : '#21484a';
          ctx.lineWidth = 2.6 + rand() * 1.4;
          ctx.beginPath();
          ctx.moveTo(nx, ny);
          ctx.lineTo(nx + Math.cos(ang) * nLen, ny + Math.sin(ang) * nLen);
          ctx.stroke();
        }
      }
    }
  }

  // Soft organic moonlit snow pillows resting along the upper spine & feathered twig tops
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const cy = 445 - t * 395;
    const span = (135 * Math.pow(1 - t, 0.76) + 18) * (0.85 + rand() * 0.25);

    for (const side of [-1, 0, 1]) {
      const sx = 256 + side * span * (0.48 + rand() * 0.22);
      const sy = cy - Math.abs(side) * span * 0.24 - rand() * 10;
      const rx = (28 + rand() * 22) * (1 - t * 0.42);
      const ry = (15 + rand() * 12) * (1 - t * 0.38);

      const snowGrad = ctx.createRadialGradient(sx - rx * 0.2, sy - ry * 0.3, 2, sx, sy, rx * 1.15);
      snowGrad.addColorStop(0, 'rgba(232, 244, 255, 0.96)');
      snowGrad.addColorStop(0.55, 'rgba(186, 212, 236, 0.90)');
      snowGrad.addColorStop(0.88, 'rgba(130, 164, 196, 0.55)');
      snowGrad.addColorStop(1, 'rgba(130, 164, 196, 0.0)');
      ctx.fillStyle = snowGrad;
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, ry, side * -0.28, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds a volumetric 3D layered fine-needle snow spruce geometry normalized in [y: 0.08..1.0, r: ~1.0]:
 * - 8 staggered tiers (6 in lowDetail) of curved drooping 3D bough cards interleaved by golden angle
 * - Natural feathered snow-dusted leader tuft at the crown (ZERO sharp pencil spike!)
 */
export function createLayeredSpruceGeometry(
  variant = 0,
  lowDetail = false
): THREE.BufferGeometry {
  const rand = createSeededRandom(55101 + variant * 1337);
  const tiers = lowDetail ? 6 : 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const appendCurvedBough = (
    rootX: number,
    rootY: number,
    rootZ: number,
    angle: number,
    length: number,
    halfWidth: number,
    droop: number
  ) => {
    const segLen = lowDetail ? 2 : 3;
    const baseIdx = positions.length / 3;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const px = -sa;
    const pz = ca;

    for (let r = 0; r <= segLen; r++) {
      const v = r / segLen; // 0 = trunk root, 1 = outer bough tip
      const dist = v * length;
      const sagY = droop * (v * 0.35 + v * v * 0.65);
      const cupY = 0.03 * length * Math.sin(v * Math.PI);
      const w = halfWidth * (0.72 + 0.28 * Math.sin(v * Math.PI));

      for (let c = 0; c <= 2; c++) {
        const s = c - 1; // -1, 0, +1
        const x = rootX + ca * dist + px * s * w;
        const y = rootY - sagY - Math.abs(s) * cupY;
        const z = rootZ + sa * dist + pz * s * w;
        positions.push(x, y, z);
        uvs.push(c * 0.5, 1.0 - v);
      }
    }

    for (let r = 0; r < segLen; r++) {
      for (let c = 0; c < 2; c++) {
        const a = baseIdx + r * 3 + c;
        const b = a + 1;
        const d = a + 3;
        const e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }
  };

  // 1. Staggered drooping bough tiers (y: 0.14..0.90)
  for (let tier = 0; tier < tiers; tier++) {
    const t = tier / (tiers - 1);
    const baseY = 0.14 + t * 0.76;
    const tierRadius = Math.pow(1 - t * 0.86, 0.92) * (0.94 + (variant === 1 ? 0.1 : 0));
    const boughs = lowDetail ? (t > 0.7 ? 4 : 5) : t > 0.7 ? 5 : 7;
    const phase = tier * 2.39996 + variant * 1.1;

    for (let b = 0; b < boughs; b++) {
      const ang = phase + (b / boughs) * Math.PI * 2 + (rand() - 0.5) * 0.28;
      const len = tierRadius * (0.86 + rand() * 0.24);
      const halfW = len * (0.58 + rand() * 0.16);
      const droop = len * (0.13 + (1 - t) * 0.07);
      appendCurvedBough(0, baseY + (rand() - 0.5) * 0.02, 0, ang, len, halfW, droop);
    }
  }

  // 2. Natural feathered snow-dusted treetop leader (4 crossed upright tufts, y: 0.84..1.00)
  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * Math.PI + variant * 0.4;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const w = 0.16;
    const baseIdx = positions.length / 3;
    positions.push(
      -ca * w, 0.84, -sa * w,
      ca * w, 0.84, sa * w,
      -ca * w * 0.5, 1.0, -sa * w * 0.5,
      ca * w * 0.5, 1.0, sa * w * 0.5
    );
    uvs.push(0.15, 0.95, 0.85, 0.95, 0.25, 0.05, 0.75, 0.05);
    indices.push(baseIdx, baseIdx + 2, baseIdx + 1, baseIdx + 1, baseIdx + 2, baseIdx + 3);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Single graceful 3D curved spruce bough for the close-up star-brushes-branch moment */
export function createHeroSpruceBoughGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let r = 0; r <= 4; r++) {
    const v = r / 4;
    const sag = branchSag(v);
    for (let c = 0; c <= 2; c++) {
      const s = c - 1;
      positions.push(v, sag - Math.abs(s) * 0.06 * Math.sin(v * Math.PI), s * 0.46);
      uvs.push(c * 0.5, 1.0 - v);
    }
  }
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 2; c++) {
      const a = r * 3 + c;
      const b = a + 1;
      const d = a + 3;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
