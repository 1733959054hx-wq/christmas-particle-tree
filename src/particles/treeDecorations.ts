import * as THREE from 'three/webgpu';
import { SNOW_SURFACE_Y, type OpeningFrameState } from '../core/openingChoreography';
import type { TreeMode } from '../types';
import type { GiftCraftLibrary, WrapPatternId } from './giftCraft';
import { createSeededRandom } from './treeGeometry';

export interface TreeDecorationsSystem {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    mode: TreeMode,
    opening: OpeningFrameState,
    beat: number
  ) => void;
  dispose: () => void;
}

interface HangingItem {
  obj: THREE.Object3D;
  hNorm: number;
  baseScale: number;
  swayPhase: number;
  baseRotZ: number;
  isBell: boolean;
}

interface BaubleSlot {
  pos: THREE.Vector3;
  hNorm: number;
  radius: number;
  swayPhase: number;
}

const TREE_HEIGHT = 9.5;
const BASE_Y = -4.55;
const MAX_RADIUS = 3.8;
const BOUGH_TIERS = 7;

/** Matches treeGeometry.ts scalloped 7-tier pine envelope so ornaments perch right on branch tips */
function sampleBoughTip(hNorm: number, angle: number, pushOut = 1.0): THREE.Vector3 {
  const baseCone = Math.pow(1 - hNorm, 0.94) * MAX_RADIUS;
  const tierPos = hNorm * BOUGH_TIERS;
  const tierFrac = tierPos - Math.floor(tierPos);
  const tierFlare = 0.66 + 0.42 * Math.pow(1 - tierFrac, 0.72);
  const lobeCount = 7 + (Math.floor(tierPos) % 2);
  const boughLobe = 0.88 + 0.16 * Math.cos(angle * lobeCount + Math.floor(tierPos) * 0.95);
  const r = baseCone * tierFlare * boughLobe * pushOut;
  const droop = -0.32 * Math.pow(1 - tierFrac, 1.3) * (1 - hNorm * 0.45);
  return new THREE.Vector3(
    Math.cos(angle) * r,
    BASE_Y + hNorm * TREE_HEIGHT + droop,
    Math.sin(angle) * r
  );
}

const HANGING_PATTERNS: readonly WrapPatternId[] = [
  'crimson-dots',
  'emerald-tartan',
  'sapphire-snow',
  'ivory-stripe',
  'rose-stars',
  'champagne-lattice',
];

const HANGING_RIBBONS: readonly number[] = [
  0xf7d27a,
  0xf6d88e,
  0xffe4a0,
  0xc9253a,
  0xffe8b0,
  0xc9253a,
];

/**
 * Adorns the 7 tiers of the Christmas tree with real hanging 3D treasures:
 * - 18 petite hanging couture miniature gift boxes (boxes + round hatboxes)
 * - 44 mirror-gloss metallic glass baubles with golden caps (InstancedMesh)
 * - 12 glossy striped peppermint candy canes
 * - 14 sculpted miniature golden bells
 * Each item pops out progressively bottom-to-top as the 10s spiral star climbs past its height!
 */
export function createTreeDecorations(craft: GiftCraftLibrary): TreeDecorationsSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const hangingItems: HangingItem[] = [];
  const rand = createSeededRandom(20261224);

  // =========================================================================
  // 1. 18 Petite Hanging Couture Mini-Gifts tucked across the 7 bough tiers
  // =========================================================================
  const MINI_GIFT_COUNT = 18;
  for (let i = 0; i < MINI_GIFT_COUNT; i++) {
    // Golden-angle distribution prevents clustering while placing more gifts on wider lower tiers
    const hNorm = 0.08 + (1 - Math.sqrt(1 - (i + 0.5) / MINI_GIFT_COUNT * 0.86)) * 0.74;
    const angle = i * 2.39996 + 0.4;
    const pos = sampleBoughTip(hNorm, angle, 0.98);

    const patternIdx = i % HANGING_PATTERNS.length;
    const isHatbox = i % 4 === 2;
    const size = 0.25 + rand() * 0.09;

    const gift = craft.buildCoutureGift({
      shape: isHatbox ? 'hatbox' : 'box',
      w: size,
      h: size * (0.86 + rand() * 0.24),
      d: isHatbox ? size : size * (0.9 + rand() * 0.16),
      pattern: HANGING_PATTERNS[patternIdx],
      ribbonColor: HANGING_RIBBONS[patternIdx],
      hanging: true,
    });

    gift.position.copy(pos);
    gift.position.y -= size * 0.45;
    gift.rotation.y = angle + Math.PI * 0.25;
    const baseTilt = (rand() - 0.5) * 0.22;
    gift.rotation.z = baseTilt;
    gift.scale.setScalar(0.001);
    gift.visible = false;
    group.add(gift);

    hangingItems.push({
      obj: gift,
      hNorm,
      baseScale: 1,
      swayPhase: rand() * Math.PI * 2,
      baseRotZ: baseTilt,
      isBell: false,
    });
  }

  // =========================================================================
  // 2. 12 Glossy Peppermint Candy Canes hanging along outer boughs
  // =========================================================================
  const CANE_COUNT = 12;
  for (let i = 0; i < CANE_COUNT; i++) {
    const hNorm = 0.12 + (i / CANE_COUNT) * 0.68;
    const angle = i * 2.39996 + 1.55;
    const pos = sampleBoughTip(hNorm, angle, 1.02);

    const cane = craft.buildCandyCane(0.85 + rand() * 0.2);
    cane.position.copy(pos);
    cane.rotation.y = angle + Math.PI * 0.5;
    const baseTilt = (rand() - 0.5) * 0.24;
    cane.rotation.z = baseTilt;
    cane.scale.setScalar(0.001);
    cane.visible = false;
    group.add(cane);

    hangingItems.push({
      obj: cane,
      hNorm,
      baseScale: 1,
      swayPhase: rand() * Math.PI * 2,
      baseRotZ: baseTilt,
      isBell: false,
    });
  }

  // =========================================================================
  // 3. 14 Sculpted Miniature Golden Bells nestled along tier hems
  // =========================================================================
  const BELL_COUNT = 14;
  for (let i = 0; i < BELL_COUNT; i++) {
    const tier = i % 6;
    const hNorm = Math.min(0.86, Math.max(0.085, (tier + 0.14) / BOUGH_TIERS + (rand() - 0.5) * 0.025));
    const angle = i * 2.39996 + 2.65;
    const pos = sampleBoughTip(hNorm, angle, 0.95);
    pos.y = Math.max(pos.y, SNOW_SURFACE_Y + 0.58);

    const bell = craft.buildGoldenBell(0.92 + rand() * 0.18);
    bell.position.copy(pos);
    bell.rotation.y = angle;
    const baseTilt = (rand() - 0.5) * 0.18;
    bell.rotation.z = baseTilt;
    bell.scale.setScalar(0.001);
    bell.visible = false;
    group.add(bell);

    hangingItems.push({
      obj: bell,
      hNorm,
      baseScale: 1,
      swayPhase: rand() * Math.PI * 2,
      baseRotZ: baseTilt,
      isBell: true,
    });
  }

  // =========================================================================
  // 4. 44 High-Gloss Mirror Glass Baubles + Gold Caps (2 InstancedMeshes!)
  // =========================================================================
  const BAUBLE_COUNT = 44;
  const baubleGeo = new THREE.SphereGeometry(1, 20, 16);
  const baubleMat = new THREE.MeshStandardNodeMaterial({
    color: 0xffffff,
    roughness: 0.12,
    metalness: 0.88,
    emissive: new THREE.Color(0x281c10).multiplyScalar(0.28),
  });
  const capGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.32, 10);
  const capMat = new THREE.MeshStandardNodeMaterial({
    color: 0xf7d683,
    roughness: 0.22,
    metalness: 0.92,
  });
  disposables.push(baubleGeo, baubleMat, capGeo, capMat);

  const baubleInstanced = new THREE.InstancedMesh(baubleGeo, baubleMat, BAUBLE_COUNT);
  const capInstanced = new THREE.InstancedMesh(capGeo, capMat, BAUBLE_COUNT);
  baubleInstanced.frustumCulled = false;
  capInstanced.frustumCulled = false;

  const baublePalette = [
    new THREE.Color(0xd6243d), // Jewel ruby glass
    new THREE.Color(0xf2c567), // Brushed champagne gold
    new THREE.Color(0xf4ead8), // Frost pearl
    new THREE.Color(0x1f9268), // Royal emerald glass
    new THREE.Color(0xe67c95), // Rose champagne
  ];

  const baubleSlots: BaubleSlot[] = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < BAUBLE_COUNT; i++) {
    const hNorm = 0.06 + (1 - Math.sqrt(1 - ((i + 0.4) / BAUBLE_COUNT) * 0.92)) * 0.82;
    const angle = i * 2.39996 + 0.95;
    const pos = sampleBoughTip(hNorm, angle, 0.96 + rand() * 0.08);
    const radius = 0.145 + rand() * 0.065;

    baubleSlots.push({
      pos,
      hNorm,
      radius,
      swayPhase: rand() * Math.PI * 2,
    });

    baubleInstanced.setColorAt(i, baublePalette[i % baublePalette.length]);

    dummy.position.copy(pos);
    dummy.scale.setScalar(0.0001);
    dummy.updateMatrix();
    baubleInstanced.setMatrixAt(i, dummy.matrix);
    capInstanced.setMatrixAt(i, dummy.matrix);
  }
  if (baubleInstanced.instanceColor) baubleInstanced.instanceColor.needsUpdate = true;
  baubleInstanced.instanceMatrix.needsUpdate = true;
  capInstanced.instanceMatrix.needsUpdate = true;

  group.add(baubleInstanced, capInstanced);

  let formedVis = 1;

  const computePop = (hNorm: number, growth: number): number => {
    const raw = (growth - hNorm + 0.04) / 0.12;
    if (raw <= 0) return 0;
    if (raw >= 1) return 1;
    // Snappy elastic pop-out right as the spiral star ascends past the branch!
    const overshoot = 1 + Math.sin(raw * Math.PI) * 0.18;
    return Math.min(1.18, raw * overshoot);
  };

  const update = (
    dt: number,
    elapsed: number,
    mode: TreeMode,
    opening: OpeningFrameState,
    beat: number
  ): void => {
    const safeDt = Math.max(0.0001, Math.min(dt, 0.05));
    const targetVis = mode === 'FORMED' ? 1 : 0;
    formedVis += (targetVis - formedVis) * (1 - Math.exp(-4.0 * safeDt));

    const growth = opening.treeGrowth;
    const isHidden = formedVis < 0.015 || growth < 0.02;
    group.visible = !isHidden;
    if (isHidden) return;

    const beatPulse = 1 + beat * 0.04;

    // 1. Update hanging mini-gifts, candy canes & golden bells
    for (let i = 0; i < hangingItems.length; i++) {
      const item = hangingItems[i];
      const pop = computePop(item.hNorm, growth) * formedVis;
      if (pop < 0.02) {
        item.obj.visible = false;
      } else {
        item.obj.visible = true;
        item.obj.scale.setScalar(item.baseScale * pop * beatPulse);
        // Bells ring wider than the other trinkets and swing harder on every musical beat.
        const swayAmp = item.isBell ? 0.14 * (1 + beat * 1.2) : 0.055;
        const swayFreq = item.isBell ? 1.9 : 1.45;
        item.obj.rotation.z = item.baseRotZ + Math.sin(elapsed * swayFreq + item.swayPhase) * swayAmp;
      }
    }

    // 2. Update 44 mirror-gloss glass baubles + golden caps
    for (let i = 0; i < BAUBLE_COUNT; i++) {
      const slot = baubleSlots[i];
      const pop = computePop(slot.hNorm, growth) * formedVis;
      const r = slot.radius * pop * beatPulse;

      if (r < 0.003) {
        dummy.position.set(0, -100, 0);
        dummy.scale.setScalar(0.0001);
        dummy.updateMatrix();
        baubleInstanced.setMatrixAt(i, dummy.matrix);
        capInstanced.setMatrixAt(i, dummy.matrix);
      } else {
        const swayX = Math.sin(elapsed * 1.3 + slot.swayPhase) * 0.015;
        dummy.position.set(slot.pos.x + swayX, slot.pos.y, slot.pos.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(r);
        dummy.updateMatrix();
        baubleInstanced.setMatrixAt(i, dummy.matrix);

        dummy.position.set(slot.pos.x + swayX, slot.pos.y + r * 0.96, slot.pos.z);
        dummy.scale.setScalar(r);
        dummy.updateMatrix();
        capInstanced.setMatrixAt(i, dummy.matrix);
      }
    }
    baubleInstanced.instanceMatrix.needsUpdate = true;
    capInstanced.instanceMatrix.needsUpdate = true;
  };

  const dispose = (): void => {
    for (const d of disposables) d.dispose();
  };

  return {
    group,
    update,
    dispose,
  };
}
