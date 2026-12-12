import * as THREE from 'three/webgpu';
import { createSeededRandom } from './treeGeometry';
import { VILLAGE_FOOTPRINTS } from './woodlandCabin';
import type { PlacedSpruce, WoodlandPine } from './pineBoughGeometry';

export type { PlacedSpruce };

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();

/** Computes the world transform matrix for a layered 3D spruce crown anchored at `groundY`. */
export function computeSpruceCrownMatrix(
  pine: PlacedSpruce,
  groundY: number,
  out = new THREE.Matrix4()
): THREE.Matrix4 {
  const lean = pine.lean ?? 0;
  const tiltZ = -Math.atan2(lean, Math.max(1, pine.height));
  _euler.set(0, pine.yaw, tiltZ, 'ZXY');
  _quat.setFromEuler(_euler);
  _pos.set(pine.x, groundY - 0.1, pine.z);
  _scale.set(pine.width, pine.height, pine.width);
  return out.compose(_pos, _quat, _scale);
}

/** Computes the world transform matrix for a slim shadowed spruce trunk anchored at `groundY`. */
export function computeSpruceTrunkMatrix(
  pine: WoodlandPine,
  groundY: number,
  out = new THREE.Matrix4()
): THREE.Matrix4 {
  const lean = pine.lean ?? 0;
  const trunkHeight = pine.height * 0.78;
  const tiltZ = -Math.atan2(lean, Math.max(1, pine.height));
  _euler.set(0, 0, tiltZ, 'XYZ');
  _quat.setFromEuler(_euler);
  _pos.set(pine.x + lean * 0.38, groundY - 0.12 + trunkHeight * 0.5, pine.z);
  const trunkRadius = Math.max(0.08, pine.height * 0.022);
  _scale.set(trunkRadius, Math.hypot(lean * 0.78, trunkHeight), trunkRadius);
  return out.compose(_pos, _quat, _scale);
}

export interface ForestLayoutOptions {
  lowSpec: boolean;
  isClear: (x: number, z: number, radius: number) => boolean;
}

/**
 * Generates the snow-laden spruce layout framing the 3D Alpine Christmas Snow Village:
 * - Hero spruces framing left & right edges of the foreground snow village plaza (just like reference!)
 * - Lush pines flanking the opening village-entrance gift glade & S-curve lane
 * - Dense 360° valley slopes behind the cottages climbing toward the V-shaped snow mountains
 * - Strictly clear of every cottage footprint, streetlamp, open central plaza & chase camera!
 */
export function generateForestLayout({ lowSpec, isClear }: ForestLayoutOptions): PlacedSpruce[] {
  const random = createSeededRandom(41426);
  const spruces: PlacedSpruce[] = [];

  const makeSpruce = (pine: WoodlandPine, far: boolean): PlacedSpruce => ({
    ...pine,
    variant: Math.floor(random() * 3) as 0 | 1 | 2,
    yaw: random() * Math.PI * 2,
    tint: random(),
    far,
  });

  const hitsVillage = (x: number, z: number, radius: number): boolean => {
    for (const fp of VILLAGE_FOOTPRINTS) {
      if (Math.hypot(x - fp.x, z - fp.z) < fp.radius + radius * 0.75) {
        return true;
      }
    }
    return false;
  };

  const tryAdd = (pine: WoodlandPine, far: boolean, minSpacing = 2.3): boolean => {
    if (hitsVillage(pine.x, pine.z, pine.width)) return false;
    if (!isClear(pine.x, pine.z, pine.width * 1.05)) return false;
    for (const existing of spruces) {
      if (existing.far === far && Math.hypot(existing.x - pine.x, existing.z - pine.z) < minSpacing) {
        return false;
      }
    }
    spruces.push(makeSpruce(pine, far));
    return true;
  };

  // 1. Signature foreground framing spruces flanking left & right edges of the snow village plaza
  const heroPines: WoodlandPine[] = [
    // Left plaza edge framing spruces
    { x: -20.5, z: -1.5, height: 10.2, width: 2.6, lean: 0.18 },
    { x: -23.2, z: -8.5, height: 11.4, width: 2.8, lean: -0.14 },
    { x: -24.5, z: -17.5, height: 10.6, width: 2.6, lean: 0.16 },
    // Right plaza edge framing spruces (staying cleanly outside/below the upper-right blessing letter!)
    { x: 20.6, z: -1.8, height: 9.6, width: 2.5, lean: -0.16 },
    { x: 22.8, z: -9.6, height: 10.8, width: 2.6, lean: 0.14 },
    { x: 23.6, z: -18.4, height: 10.2, width: 2.5, lean: -0.12 },
    // Opening gift-box village-entrance framing spruces
    { x: -16.4, z: -44.2, height: 8.8, width: 2.2, lean: 0.2 },
    { x: -12.4, z: -47.6, height: 9.6, width: 2.3, lean: -0.15 },
    { x: -8.6, z: -46.8, height: 8.8, width: 2.1, lean: -0.22 },
    { x: -19.2, z: -37.2, height: 9.2, width: 2.2, lean: 0.18 },
  ];
  for (const pine of heroPines) {
    tryAdd(pine, false, 2.0);
  }

  // 2. Mid-ground 360° valley slopes behind the village cottages (radius 22m..42m)
  const midRings = lowSpec
    ? [
        { rMin: 22.5, rMax: 31.5, count: 32, hMin: 6.5, hMax: 9.8 },
        { rMin: 32.0, rMax: 42.5, count: 40, hMin: 7.4, hMax: 11.4 },
      ]
    : [
        { rMin: 22.5, rMax: 31.5, count: 44, hMin: 6.5, hMax: 10.2 },
        { rMin: 32.0, rMax: 42.5, count: 56, hMin: 7.4, hMax: 11.8 },
      ];

  for (const ring of midRings) {
    for (let i = 0; i < ring.count; i++) {
      const a = ((i + 0.15 + random() * 0.7) / ring.count) * Math.PI * 2;
      const radius = ring.rMin + random() * (ring.rMax - ring.rMin);
      const x = Math.sin(a) * radius;
      const z = Math.cos(a) * radius;
      // Keep the central village street vista open straight ahead (-Z) so distant pass & cottages shine!
      if (z < -12 && Math.abs(x) < 9.5) continue;
      const height = ring.hMin + random() * (ring.hMax - ring.hMin);
      const width = height * (0.24 + random() * 0.06);
      tryAdd({ x, z, height, width, lean: (random() - 0.5) * 0.4 }, false, 2.4);
    }
  }

  // 3. Far 360° mountainside spruce sea (radius 43m..82m)
  const farRandom = createSeededRandom(80029);
  const farBands = lowSpec
    ? [
        { rMin: 43, rMax: 60, count: 52, hMin: 7.2, hMax: 11.4 },
        { rMin: 61, rMax: 80, count: 64, hMin: 8.2, hMax: 13.2 },
      ]
    : [
        { rMin: 43, rMax: 58, count: 78, hMin: 7.2, hMax: 11.6 },
        { rMin: 58.5, rMax: 82, count: 96, hMin: 8.4, hMax: 13.8 },
      ];

  for (const band of farBands) {
    for (let i = 0; i < band.count; i++) {
      const a = ((i + 0.1 + farRandom() * 0.8) / band.count) * Math.PI * 2;
      const radius = band.rMin + farRandom() * (band.rMax - band.rMin);
      const x = Math.sin(a) * radius;
      const z = Math.cos(a) * radius;
      const height = band.hMin + farRandom() * (band.hMax - band.hMin);
      const width = height * (0.24 + farRandom() * 0.06);
      tryAdd({ x, z, height, width, lean: (farRandom() - 0.5) * 0.5 }, true, 2.2);
    }
  }

  return spruces;
}
