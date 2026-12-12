import * as THREE from 'three/webgpu';
import {
  abs,
  attribute,
  exp,
  float,
  length,
  mix,
  pow,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { createSantaModelLibrary, type ReindeerModel } from './santaModels';

export interface SantaSleighSystem {
  group: THREE.Group;
  triggerTransition: () => void;
  /** Starts the silent far-sky encore pass (main loop decides when). */
  triggerEncore: () => void;
  /** True once the cooldown since the last flight has elapsed. */
  readyForEncore: () => boolean;
  isFlying: () => boolean;
  getPrimaryTrailOrigin: (out: THREE.Vector3) => boolean;
  reset: () => void;
  update: (dt: number, elapsed: number, camera: THREE.PerspectiveCamera) => void;
  dispose: () => void;
}

interface SleighSpark {
  alive: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  warmth: number;
}

interface ReindeerUnit {
  model: ReindeerModel;
  lag: number;
  yOff: number;
  zOff: number;
  phase: number;
  row: 'lead' | 'near' | 'far';
}

function createStarFlareMaterial(
  uOpacity: THREE.UniformNode<'float'>,
  rgb: readonly [number, number, number]
): THREE.SpriteNodeMaterial {
  const mat = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const cUv = uv().sub(vec2(0.5, 0.5)).mul(2.0);
  const r = length(cUv);
  const core = exp(r.mul(r).mul(-18.0));
  const halo = exp(r.mul(r).mul(-4.8)).mul(0.55);
  const cross = exp(abs(cUv.y).mul(-22.0))
    .mul(exp(abs(cUv.x).mul(-5.0)))
    .mul(0.65)
    .add(exp(abs(cUv.x).mul(-22.0)).mul(exp(abs(cUv.y).mul(-5.0))).mul(0.65));
  const mask = core.add(halo).add(cross).mul(float(1.0).sub(smoothstep(float(0.65), float(1.0), r)));
  mat.colorNode = vec4(vec3(rgb[0], rgb[1], rgb[2]).mul(uOpacity), mask.mul(uOpacity));
  return mat;
}

/**
 * True-3D Sculpted 9-Reindeer & Crimson-Gold Santa Sleigh Cinematic Flight:
 * - Phase 1 (0.0 -> 1.45s): Treetop star launches a luminous golden summoning shooting star
 *   arcing high into the upper-left distant starry sky, blooming into a radiant arrival flare.
 * - Phase 2 (1.05 -> 10.6s): Full true-3D 9-reindeer team (4 articulated 3D pairs + glowing-nose
 *   Rudolph) and seated waving 3D Santa in his ornate crimson-gold sleigh sweep majestically
 *   from the far-left sky across a grand arc above the tree crown, showering golden stardust
 *   over "Merry Christmas" & the blessing letter before gliding cleanly past the right edge.
 * - Silently returns as a dreamy distant upper-sky encore every ~36s.
 */
export function createSantaSleigh(): SantaSleighSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const uTime = uniform(0.0);
  const uNoseOpacity = uniform(0.0);
  const uBeaconOpacity = uniform(0.0);
  const uFlareOpacity = uniform(0.0);

  const modelLib = createSantaModelLibrary();
  disposables.push(modelLib);

  const rigRoot = new THREE.Group();
  rigRoot.visible = false;
  group.add(rigRoot);

  // 1. True-3D Seated Waving Santa & Ornate Crimson-Gold Sleigh
  const sleighModel = modelLib.createSleigh();
  sleighModel.group.rotation.order = 'YXZ';
  rigRoot.add(sleighModel.group);

  // 2. 9 Sculpted 3D Articulated Galloping Reindeer (Lead Rudolph + 4 Staggered Pairs)
  const reindeerSpecs: ReadonlyArray<{
    lag: number;
    yOff: number;
    zOff: number;
    phase: number;
    row: 'lead' | 'near' | 'far';
  }> = [
    { lag: 0.0, yOff: 0.08, zOff: 0.0, phase: 0.0, row: 'lead' },
    // Pair 4 (front pair)
    { lag: 1.65, yOff: 0.08, zOff: -0.52, phase: 1.05, row: 'far' },
    { lag: 1.82, yOff: -0.04, zOff: 0.52, phase: 0.55, row: 'near' },
    // Pair 3
    { lag: 3.35, yOff: 0.08, zOff: -0.52, phase: 2.0, row: 'far' },
    { lag: 3.52, yOff: -0.04, zOff: 0.52, phase: 1.5, row: 'near' },
    // Pair 2
    { lag: 5.05, yOff: 0.08, zOff: -0.52, phase: 2.95, row: 'far' },
    { lag: 5.22, yOff: -0.04, zOff: 0.52, phase: 2.45, row: 'near' },
    // Pair 1 (wheel pair closest to sleigh)
    { lag: 6.75, yOff: 0.08, zOff: -0.52, phase: 3.9, row: 'far' },
    { lag: 6.92, yOff: -0.04, zOff: 0.52, phase: 3.4, row: 'near' },
  ];

  const reindeerUnits: ReindeerUnit[] = reindeerSpecs.map((spec) => {
    const model = modelLib.createReindeer(spec.row === 'lead', spec.row === 'far');
    model.group.rotation.order = 'YXZ';
    rigRoot.add(model.group);
    return {
      model,
      lag: spec.lag,
      yOff: spec.yOff,
      zOff: spec.zOff,
      phase: spec.phase,
      row: spec.row,
    };
  });

  // Pulsing HDR red Rudolph nose halo attached directly to Rudolph's 3D nose
  const rudolphHaloMat = createStarFlareMaterial(uNoseOpacity, [2.35, 0.34, 0.42]);
  const rudolphHalo = new THREE.Sprite(rudolphHaloMat);
  rudolphHalo.position.copy(reindeerUnits[0].model.noseLocal);
  rudolphHalo.scale.set(0.62, 0.62, 1);
  reindeerUnits[0].model.group.add(rudolphHalo);
  disposables.push(rudolphHaloMat, rudolphHalo.geometry);

  // Summoning shooting star + far-left sky arrival flare
  const beaconMat = createStarFlareMaterial(uBeaconOpacity, [2.2, 1.75, 0.95]);
  const beaconSprite = new THREE.Sprite(beaconMat);
  beaconSprite.scale.set(1.55, 1.55, 1);
  beaconSprite.visible = false;
  group.add(beaconSprite);
  disposables.push(beaconMat, beaconSprite.geometry);

  const flareMat = createStarFlareMaterial(uFlareOpacity, [2.1, 1.65, 0.9]);
  const flareSprite = new THREE.Sprite(flareMat);
  flareSprite.scale.set(4.2, 4.2, 1);
  flareSprite.visible = false;
  group.add(flareSprite);
  disposables.push(flareMat, flareSprite.geometry);

  // 3. Twin 3D Golden Reins linking Santa's right hand through all 4 pairs to Rudolph
  const REIN_SUBSTEPS = 4;
  const REIN_ANCHORS = 6;
  const REIN_VERTS = (REIN_ANCHORS - 1) * REIN_SUBSTEPS + 1;
  const createReinLine = (opacityScale: number) => {
    const positions = new Float32Array(REIN_VERTS * 3);
    const attr = new THREE.BufferAttribute(positions, 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', attr);
    const mat = new THREE.LineBasicMaterial({
      color: 0xf6d58a,
      transparent: true,
      opacity: opacityScale,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    rigRoot.add(line);
    disposables.push(geo, mat);
    return { positions, attr, mat, opacityScale };
  };
  const nearRein = createReinLine(0.82);
  const farRein = createReinLine(0.62);

  // 4. Silky Continuous Golden Stardust Ribbon trailing behind Santa's sleigh runners
  const RIBBON_SAMPLES = 42;
  const RIBBON_DT = 0.022;
  const ribbonHistory: THREE.Vector3[] = Array.from({ length: RIBBON_SAMPLES }, () => new THREE.Vector3());
  const ribbonVerts = new Float32Array(RIBBON_SAMPLES * 2 * 3);
  const ribbonUvs = new Float32Array(RIBBON_SAMPLES * 2 * 2);
  const ribbonIndices: number[] = [];
  for (let i = 0; i < RIBBON_SAMPLES; i++) {
    const u = i / (RIBBON_SAMPLES - 1);
    ribbonUvs[i * 4] = u;
    ribbonUvs[i * 4 + 1] = 0;
    ribbonUvs[i * 4 + 2] = u;
    ribbonUvs[i * 4 + 3] = 1;
    if (i < RIBBON_SAMPLES - 1) {
      const a = i * 2;
      ribbonIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const ribbonGeo = new THREE.BufferGeometry();
  const ribbonPosAttr = new THREE.BufferAttribute(ribbonVerts, 3);
  ribbonPosAttr.setUsage(THREE.DynamicDrawUsage);
  ribbonGeo.setAttribute('position', ribbonPosAttr);
  ribbonGeo.setAttribute('uv', new THREE.BufferAttribute(ribbonUvs, 2));
  ribbonGeo.setIndex(ribbonIndices);

  const uRibbonOpacity = uniform(0.0);
  const ribbonMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const rAlong = uv().x;
  const rAcross = abs(uv().y.sub(0.5)).mul(2.0);
  const rCore = exp(rAcross.mul(rAcross).mul(-8.5));
  const rHalo = exp(rAcross.mul(rAcross).mul(-2.2)).mul(0.45);
  const rShimmer = sin(rAlong.mul(20.0).sub(uTime.mul(8.5))).mul(0.16).add(0.9);
  const rLength = smoothstep(float(0.0), float(0.06), rAlong).mul(pow(float(1.0).sub(rAlong), float(1.45)));
  const rRgb = mix(vec3(1.0, 0.95, 0.8), vec3(1.0, 0.76, 0.36), smoothstep(float(0.0), float(0.8), rAlong))
    .mul(rCore.mul(1.35).add(rHalo.mul(0.75)))
    .mul(rShimmer);
  ribbonMat.colorNode = vec4(rRgb.mul(uRibbonOpacity), rCore.add(rHalo).mul(rLength).mul(uRibbonOpacity));

  const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbonMesh.frustumCulled = false;
  ribbonMesh.visible = false;
  group.add(ribbonMesh);
  disposables.push(ribbonGeo, ribbonMat);

  // 5. Cascading Golden Stardust Shower (240 pooled instanced sprites, zero GC)
  const SPARK_POOL = 240;
  const sparks: SleighSpark[] = Array.from({ length: SPARK_POOL }, () => ({
    alive: false,
    age: 0,
    life: 1,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    size: 0.16,
    warmth: 0.5,
  }));
  let sparkCursor = 0;
  let sparkEmitAccum = 0;
  let randSeed = 12252026;
  const nextRand = (): number => {
    randSeed = (randSeed * 1664525 + 1013904223) >>> 0;
    return randSeed / 0x100000000;
  };

  const spawnSpark = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number
  ): void => {
    const p = sparks[sparkCursor];
    sparkCursor = (sparkCursor + 1) % SPARK_POOL;
    p.alive = true;
    p.age = 0;
    p.life = life;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.size = size;
    p.warmth = nextRand();
  };

  const sparkPosData = new Float32Array(SPARK_POOL * 4);
  const sparkColData = new Float32Array(SPARK_POOL * 4);
  const sparkPosAttr = new THREE.InstancedBufferAttribute(sparkPosData, 4);
  const sparkColAttr = new THREE.InstancedBufferAttribute(sparkColData, 4);
  sparkPosAttr.setUsage(THREE.DynamicDrawUsage);
  sparkColAttr.setUsage(THREE.DynamicDrawUsage);

  const sPosNode = attribute('sleighSparkPos', 'vec4');
  const sColNode = attribute('sleighSparkCol', 'vec4');
  const sparkMat = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  sparkMat.positionNode = sPosNode.xyz;
  sparkMat.scaleNode = sPosNode.w;

  const spUv = uv().sub(vec2(0.5, 0.5)).mul(2.0);
  const spR = length(spUv);
  const spCore = exp(spR.mul(spR).mul(-16.0));
  const spCross = exp(abs(spUv.y).mul(-20.0))
    .mul(exp(abs(spUv.x).mul(-5.0)))
    .mul(0.6)
    .add(exp(abs(spUv.x).mul(-20.0)).mul(exp(abs(spUv.y).mul(-5.0))).mul(0.6));
  const spMask = spCore.add(spCross).mul(float(1.0).sub(smoothstep(float(0.65), float(1.0), spR)));
  sparkMat.colorNode = vec4(sColNode.rgb.mul(sColNode.a), spMask.mul(sColNode.a));

  const sparkSprite = new THREE.Sprite(sparkMat);
  sparkSprite.geometry = sparkSprite.geometry.clone();
  sparkSprite.geometry.setAttribute('sleighSparkPos', sparkPosAttr);
  sparkSprite.geometry.setAttribute('sleighSparkCol', sparkColAttr);
  sparkSprite.count = SPARK_POOL;
  sparkSprite.frustumCulled = false;
  sparkSprite.visible = false;
  group.add(sparkSprite);
  disposables.push(sparkSprite.geometry, sparkMat);

  // ---- Dynamic Cinematic Flight Paths -----------------------------------------
  const camPos = new THREE.Vector3();
  const ndcProbe = new THREE.Vector3();
  const rayDir = new THREE.Vector3();
  const edgeXAt = (camera: THREE.PerspectiveCamera, ndcX: number, zPlane: number): number => {
    camera.updateMatrixWorld();
    camera.getWorldPosition(camPos);
    ndcProbe.set(ndcX, 0, 0.5).unproject(camera);
    rayDir.copy(ndcProbe).sub(camPos).normalize();
    if (Math.abs(rayDir.z) < 1e-4) return ndcX * 40;
    return camPos.x + rayDir.x * ((zPlane - camPos.z) / rayDir.z);
  };

  const BEACON_DURATION_SEC = 1.35;
  const SLEIGH_START_SEC = 1.05;
  const PRIMARY_FLIGHT_SEC = 9.6;
  const PRIMARY_TOTAL_SEC = SLEIGH_START_SEC + PRIMARY_FLIGHT_SEC;
  const ENCORE_DURATION_SEC = 10.5;
  const ENCORE_INTERVAL_SEC = 36.0;
  const PRIMARY_Z = -10.0;
  const ENCORE_Z = -19.5;
  const SLEIGH_LAG = 9.35;

  let beaconCurve: THREE.CatmullRomCurve3 | null = null;
  let primaryCurve: THREE.CatmullRomCurve3 | null = null;
  let encoreCurve: THREE.CatmullRomCurve3 | null = null;
  let activeCurveLen = 50;
  const flarePos = new THREE.Vector3();

  const buildPrimaryPaths = (camera: THREE.PerspectiveCamera): void => {
    const farLeftX = edgeXAt(camera, -1, -24.0);
    const rightEdgeX = edgeXAt(camera, 1, PRIMARY_Z);

    // Phase 1: Apex star shoots a summoning star into the upper-left distant night sky
    flarePos.set(farLeftX * 0.82, 10.8, -23.5);
    beaconCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 5.45, 0.2),
      new THREE.Vector3(farLeftX * 0.22, 8.6, -6.5),
      new THREE.Vector3(farLeftX * 0.55, 10.4, -15.0),
      flarePos.clone(),
    ]);

    // Phase 2: Majestic far-left sky grand arc sweeping over the tree crown & right sky
    primaryCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(farLeftX - 12.0, 11.4, -26.5),
      new THREE.Vector3(farLeftX * 0.72, 10.2, -19.0),
      new THREE.Vector3(farLeftX * 0.34, 8.8, -12.8),
      new THREE.Vector3(-2.4, 8.0, -9.8),
      new THREE.Vector3(2.8, 7.7, -9.4),
      new THREE.Vector3(rightEdgeX * 0.55, 8.0, -10.4),
      new THREE.Vector3(rightEdgeX * 0.95, 8.5, -11.2),
      new THREE.Vector3(rightEdgeX + 24.0, 9.2, -12.4),
    ]);
    activeCurveLen = Math.max(12, primaryCurve.getLength());
  };

  const buildEncoreCurve = (camera: THREE.PerspectiveCamera): void => {
    const leftEdgeX = edgeXAt(camera, -1, ENCORE_Z);
    const rightEdgeX = edgeXAt(camera, 1, ENCORE_Z);
    encoreCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(leftEdgeX - 18.0, 9.4, -20.5),
      new THREE.Vector3(leftEdgeX * 0.45, 10.8, -19.5),
      new THREE.Vector3(rightEdgeX * 0.35, 11.2, -19.5),
      new THREE.Vector3(rightEdgeX + 24.0, 10.0, -20.5),
    ]);
    activeCurveLen = Math.max(12, encoreCurve.getLength());
  };

  let hasTriggered = false;
  let pendingPrimary = false;
  let pendingEncore = false;
  let flightActive = false;
  let isEncore = false;
  let flightTime = 0;
  let sinceFlightEnd = 0;
  let ribbonValid = 0;
  let ribbonAccum = 0;
  let ribbonFade = 0;
  let beaconSparkAccum = 0;

  const prevPos = new THREE.Vector3();
  const unitPos = new THREE.Vector3();
  const unitTan = new THREE.Vector3();
  const lateralVec = new THREE.Vector3();
  const trailOrigin = new THREE.Vector3();
  const beaconPos = new THREE.Vector3();
  const ribbonUp = new THREE.Vector3(0, 1, 0);
  const nearAnchors = Array.from({ length: REIN_ANCHORS }, () => new THREE.Vector3());
  const farAnchors = Array.from({ length: REIN_ANCHORS }, () => new THREE.Vector3());

  const beginPass = (encore: boolean, camera: THREE.PerspectiveCamera): void => {
    if (encore) buildEncoreCurve(camera);
    else buildPrimaryPaths(camera);
    const curve = encore ? encoreCurve : primaryCurve;
    if (!curve) return;
    flightActive = true;
    isEncore = encore;
    flightTime = 0;
    ribbonValid = 0;
    ribbonAccum = 0;
    ribbonFade = 0;
    beaconSparkAccum = 0;
    curve.getPointAt(0, prevPos);
    for (const v of ribbonHistory) v.copy(prevPos);
    rigRoot.visible = encore;
    beaconSprite.visible = !encore;
    flareSprite.visible = false;
    flareSprite.position.copy(flarePos);
  };

  const triggerTransition = (): void => {
    if (hasTriggered) return;
    hasTriggered = true;
    pendingPrimary = true;
  };

  const triggerEncore = (): void => {
    if (!hasTriggered || flightActive || pendingEncore) return;
    pendingEncore = true;
  };

  const readyForEncore = (): boolean =>
    hasTriggered && !flightActive && !pendingEncore && sinceFlightEnd >= ENCORE_INTERVAL_SEC;

  const reset = (): void => {
    hasTriggered = false;
    pendingPrimary = false;
    pendingEncore = false;
    flightActive = false;
    isEncore = false;
    flightTime = 0;
    sinceFlightEnd = 0;
    ribbonValid = 0;
    ribbonAccum = 0;
    ribbonFade = 0;
    sparkEmitAccum = 0;
    beaconSparkAccum = 0;
    rigRoot.visible = false;
    beaconSprite.visible = false;
    flareSprite.visible = false;
    ribbonMesh.visible = false;
    sparkSprite.visible = false;
    for (const p of sparks) p.alive = false;
  };

  const updateRibbonMesh = (activeCount: number, scale: number): void => {
    for (let i = 0; i < RIBBON_SAMPLES; i++) {
      const idx = Math.min(i, Math.max(0, activeCount - 1));
      const p = ribbonHistory[idx];
      const frac = i / (RIBBON_SAMPLES - 1);
      const halfH = (0.34 * Math.pow(1 - frac, 1.1) + 0.015) * scale * (i < activeCount ? 1 : 0);
      const base = i * 6;
      ribbonVerts[base] = p.x;
      ribbonVerts[base + 1] = p.y + ribbonUp.y * halfH;
      ribbonVerts[base + 2] = p.z;
      ribbonVerts[base + 3] = p.x;
      ribbonVerts[base + 4] = p.y - ribbonUp.y * halfH;
      ribbonVerts[base + 5] = p.z;
    }
    ribbonPosAttr.needsUpdate = true;
  };

  const updateReinCurve = (
    rein: { positions: Float32Array; attr: THREE.BufferAttribute },
    anchors: readonly THREE.Vector3[],
    scale: number,
    elapsed: number
  ): void => {
    let idx = 0;
    for (let s = 0; s < anchors.length - 1; s++) {
      const a = anchors[s];
      const b = anchors[s + 1];
      const count = s === anchors.length - 2 ? REIN_SUBSTEPS + 1 : REIN_SUBSTEPS;
      for (let k = 0; k < count; k++) {
        const f = k / REIN_SUBSTEPS;
        const droop = Math.sin(f * Math.PI) * -0.1 * scale;
        const flutter = Math.sin(f * Math.PI * 2 + elapsed * 7.6 + s) * 0.015 * scale;
        rein.positions[idx * 3] = a.x + (b.x - a.x) * f;
        rein.positions[idx * 3 + 1] = a.y + (b.y - a.y) * f + droop + flutter;
        rein.positions[idx * 3 + 2] = a.z + (b.z - a.z) * f;
        idx++;
      }
    }
    rein.attr.needsUpdate = true;
  };

  const placeOnSpline = (
    curve: THREE.CatmullRomCurve3,
    obj: THREE.Object3D,
    uHead: number,
    lagDist: number,
    yOff: number,
    zOff: number,
    trainScale: number,
    waveY: number,
    gallopBob: number,
    gallopPitch: number
  ): void => {
    const uUnit = THREE.MathUtils.clamp(uHead - (lagDist * trainScale) / activeCurveLen, 0, 1);
    curve.getPointAt(uUnit, unitPos);
    curve.getTangentAt(uUnit, unitTan);
    const horizLen = Math.max(0.001, Math.hypot(unitTan.x, unitTan.z));
    lateralVec.set(-unitTan.z / horizLen, 0, unitTan.x / horizLen);

    obj.position.set(
      unitPos.x + lateralVec.x * zOff * trainScale,
      unitPos.y + waveY + (yOff + gallopBob) * trainScale,
      unitPos.z + lateralVec.z * zOff * trainScale
    );
    const heading = Math.atan2(-unitTan.z, unitTan.x);
    const pitch = Math.atan2(unitTan.y, Math.max(0.25, horizLen));
    obj.rotation.set(
      0,
      heading,
      THREE.MathUtils.clamp(pitch * 0.58, -0.3, 0.32) + gallopPitch
    );
    obj.scale.setScalar(trainScale);
  };

  const update = (dt: number, elapsed: number, camera: THREE.PerspectiveCamera): void => {
    if (!hasTriggered && !flightActive && !sparkSprite.visible && !ribbonMesh.visible) {
      return;
    }

    const safeDt = Math.max(0.0001, Math.min(dt, 0.05));
    uTime.value = elapsed;

    if (pendingPrimary) {
      pendingPrimary = false;
      beginPass(false, camera);
    } else if (pendingEncore) {
      pendingEncore = false;
      beginPass(true, camera);
    } else if (!flightActive && hasTriggered) {
      sinceFlightEnd += safeDt;
    }

    if (flightActive) {
      const totalDur = isEncore ? ENCORE_DURATION_SEC : PRIMARY_TOTAL_SEC;
      flightTime += safeDt;

      // Phase 1 (Primary only): Apex star launches golden summoning shooting star into upper-left sky
      if (!isEncore && beaconCurve) {
        if (flightTime <= BEACON_DURATION_SEC) {
          const bu = Math.min(1, flightTime / BEACON_DURATION_SEC);
          const easedBu = 1 - Math.pow(1 - bu, 2.2);
          beaconCurve.getPointAt(easedBu, beaconPos);
          beaconSprite.position.copy(beaconPos);
          beaconSprite.visible = true;
          const bFade = THREE.MathUtils.smoothstep(bu, 0, 0.12) * (1 - THREE.MathUtils.smoothstep(bu, 0.8, 1.0));
          uBeaconOpacity.value = bFade * 1.15;

          beaconSparkAccum += safeDt * 62;
          while (beaconSparkAccum >= 1) {
            beaconSparkAccum -= 1;
            spawnSpark(
              beaconPos.x + (nextRand() - 0.5) * 0.25,
              beaconPos.y + (nextRand() - 0.5) * 0.25,
              beaconPos.z + (nextRand() - 0.5) * 0.25,
              (nextRand() - 0.5) * 0.7,
              -0.3 - nextRand() * 0.5,
              (nextRand() - 0.5) * 0.4,
              0.16 + nextRand() * 0.18,
              0.7 + nextRand() * 0.55
            );
          }
        } else {
          beaconSprite.visible = false;
        }

        // Arrival starlight flare in upper-left sky as the 3D 9-reindeer team emerges
        const flareAge = flightTime - (BEACON_DURATION_SEC - 0.3);
        if (flareAge >= 0 && flareAge <= 1.25) {
          const fu = flareAge / 1.25;
          flareSprite.visible = true;
          const fAlpha = THREE.MathUtils.smoothstep(fu, 0, 0.25) * (1 - THREE.MathUtils.smoothstep(fu, 0.4, 1.0));
          uFlareOpacity.value = fAlpha * 1.1;
          const fScale = 2.6 + fu * 3.8;
          flareSprite.scale.set(fScale, fScale, 1);
        } else {
          flareSprite.visible = false;
        }
      }

      // Phase 2: True-3D 9-Reindeer & Sleigh Grand Sky Arc
      const sleighTime = isEncore ? flightTime : flightTime - SLEIGH_START_SEC;
      const curve = isEncore ? encoreCurve : primaryCurve;
      if (curve && sleighTime >= 0) {
        if (!rigRoot.visible) {
          rigRoot.visible = true;
          curve.getPointAt(0, prevPos);
          for (const v of ribbonHistory) v.copy(prevPos);
        }
        const passDur = isEncore ? ENCORE_DURATION_SEC : PRIMARY_FLIGHT_SEC;
        const curveU = Math.min(1, sleighTime / passDur);
        const trainScale = isEncore ? 0.55 : 0.95;
        const waveY = Math.sin(elapsed * 3.0) * (isEncore ? 0.08 : 0.14);

        // Animate all 9 articulated 3D reindeer along the spline
        for (let i = 0; i < reindeerUnits.length; i++) {
          const unit = reindeerUnits[i];
          const gPhase = elapsed * 7.8 - unit.phase;
          const gallop = Math.sin(gPhase);
          const bob = gallop * 0.11;
          const gPitch = Math.cos(gPhase) * 0.12;
          placeOnSpline(
            curve,
            unit.model.group,
            curveU,
            unit.lag,
            unit.yOff,
            unit.zOff,
            trainScale,
            waveY,
            bob,
            gPitch
          );

          // Real 3D bounding stag leg articulation (front pair reaches while hind pair kicks)
          const frontSwing = Math.sin(gPhase) * 0.68;
          const frontKnee = Math.max(0, -Math.cos(gPhase)) * 0.85;
          const hindSwing = -Math.sin(gPhase - 0.55) * 0.72;
          const hindKnee = Math.max(0, Math.cos(gPhase - 0.55)) * 0.65;
          unit.model.legs.fl.hip.rotation.z = frontSwing + 0.18;
          unit.model.legs.fl.knee.rotation.z = -frontKnee;
          unit.model.legs.fr.hip.rotation.z = Math.sin(gPhase + 0.35) * 0.68 + 0.18;
          unit.model.legs.fr.knee.rotation.z = -Math.max(0, -Math.cos(gPhase + 0.35)) * 0.85;
          unit.model.legs.bl.hip.rotation.z = hindSwing - 0.16;
          unit.model.legs.bl.knee.rotation.z = hindKnee;
          unit.model.legs.br.hip.rotation.z = -Math.sin(gPhase - 0.2) * 0.72 - 0.16;
          unit.model.legs.br.knee.rotation.z = Math.max(0, Math.cos(gPhase - 0.2)) * 0.65;
        }

        // Place seated waving 3D Santa & crimson-gold sleigh behind Pair 1
        const sleighBob = Math.sin(elapsed * 7.8 + 0.9) * 0.045;
        placeOnSpline(
          curve,
          sleighModel.group,
          curveU,
          SLEIGH_LAG,
          -0.08,
          0.0,
          trainScale,
          waveY,
          sleighBob,
          0
        );
        // Merry waving Santa arm!
        sleighModel.wavingArm.rotation.z = Math.sin(elapsed * 5.6) * 0.32;
        sleighModel.wavingArm.rotation.x = Math.cos(elapsed * 5.6) * 0.12;

        // Update twin 3D golden reins in world space
        sleighModel.group.updateMatrixWorld();
        nearAnchors[0].copy(sleighModel.handAnchorLocal).applyMatrix4(sleighModel.group.matrixWorld);
        farAnchors[0].copy(nearAnchors[0]);
        const nearIdx = [8, 6, 4, 2, 0];
        const farIdx = [7, 5, 3, 1, 0];
        for (let k = 0; k < 5; k++) {
          const nu = reindeerUnits[nearIdx[k]];
          const fu = reindeerUnits[farIdx[k]];
          nu.model.group.updateMatrixWorld();
          fu.model.group.updateMatrixWorld();
          nearAnchors[k + 1].copy(nu.model.collarLocal).applyMatrix4(nu.model.group.matrixWorld);
          farAnchors[k + 1].copy(fu.model.collarLocal).applyMatrix4(fu.model.group.matrixWorld);
        }
        updateReinCurve(nearRein, nearAnchors, trainScale, elapsed);
        updateReinCurve(farRein, farAnchors, trainScale, elapsed);

        const env = THREE.MathUtils.smoothstep(sleighTime, 0, 0.6);
        uNoseOpacity.value = env * (0.86 + 0.28 * Math.sin(elapsed * 5.2));
        nearRein.mat.opacity = env * nearRein.opacityScale;
        farRein.mat.opacity = env * farRein.opacityScale;

        // Trail origin right behind Santa's golden sleigh runners
        trailOrigin.copy(sleighModel.trailAnchorLocal).applyMatrix4(sleighModel.group.matrixWorld);

        ribbonAccum += safeDt;
        const steps = Math.floor(ribbonAccum / RIBBON_DT);
        if (steps > 0) {
          ribbonAccum -= steps * RIBBON_DT;
          const clamped = Math.min(steps, RIBBON_SAMPLES - 1);
          for (let s = 1; s <= clamped; s++) {
            ribbonValid = Math.min(RIBBON_SAMPLES, ribbonValid + 1);
            for (let i = RIBBON_SAMPLES - 1; i > 0; i--) {
              ribbonHistory[i].copy(ribbonHistory[i - 1]);
            }
            ribbonHistory[0].lerpVectors(prevPos, trailOrigin, s / clamped);
          }
        }
        ribbonHistory[0].copy(trailOrigin);
        prevPos.copy(trailOrigin);

        ribbonFade = 0.7;
        ribbonMesh.visible = ribbonValid >= 2;
        uRibbonOpacity.value = env * (isEncore ? 0.5 : 0.85);
        if (ribbonMesh.visible) {
          updateRibbonMesh(ribbonValid, trainScale);
        }

        const emitRate = isEncore ? 30 : 78;
        sparkEmitAccum += safeDt * emitRate * env;
        while (sparkEmitAccum >= 1) {
          sparkEmitAccum -= 1;
          const fromHoof = nextRand() < 0.28;
          if (fromHoof) {
            const rUnit = reindeerUnits[Math.floor(nextRand() * reindeerUnits.length)];
            spawnSpark(
              rUnit.model.group.position.x + (nextRand() - 0.5) * 0.7 * trainScale,
              rUnit.model.group.position.y - 0.55 * trainScale,
              rUnit.model.group.position.z + (nextRand() - 0.5) * 0.4,
              -0.4 - nextRand() * 0.8,
              -0.45 - nextRand() * 0.9,
              (nextRand() - 0.5) * 0.3,
              (0.11 + nextRand() * 0.14) * trainScale,
              0.85 + nextRand() * 0.75
            );
          } else {
            spawnSpark(
              trailOrigin.x + (nextRand() - 0.3) * 1.4 * trainScale,
              trailOrigin.y + (nextRand() - 0.5) * 0.65 * trainScale,
              trailOrigin.z + (nextRand() - 0.5) * 0.6,
              -0.6 - nextRand() * 1.2,
              -0.55 - nextRand() * 1.15,
              (nextRand() - 0.5) * 0.4,
              (0.16 + nextRand() * 0.22) * trainScale,
              1.15 + nextRand() * 1.05
            );
          }
        }
      }

      if (flightTime >= totalDur) {
        flightActive = false;
        sinceFlightEnd = 0;
        rigRoot.visible = false;
        beaconSprite.visible = false;
        flareSprite.visible = false;
      }
    } else if (ribbonFade > 0) {
      ribbonFade = Math.max(0, ribbonFade - safeDt);
      if (ribbonFade > 0 && ribbonValid >= 2) {
        uRibbonOpacity.value = (ribbonFade / 0.7) * (isEncore ? 0.5 : 0.8);
      } else {
        ribbonMesh.visible = false;
      }
    }

    let aliveCount = 0;
    for (let i = 0; i < SPARK_POOL; i++) {
      const p = sparks[i];
      const o = i * 4;
      if (!p.alive) {
        sparkPosData[o + 3] = 0;
        sparkColData[o + 3] = 0;
        continue;
      }
      p.age += safeDt;
      if (p.age >= p.life) {
        p.alive = false;
        sparkPosData[o + 3] = 0;
        sparkColData[o + 3] = 0;
        continue;
      }
      p.vx *= Math.exp(-1.2 * safeDt);
      p.vy -= 0.35 * safeDt;
      p.x += p.vx * safeDt + Math.sin(elapsed * 3.5 + i) * 0.14 * safeDt;
      p.y += p.vy * safeDt;
      p.z += p.vz * safeDt;

      const lifeU = p.age / p.life;
      const alpha = Math.min(1, lifeU * 8) * Math.pow(1 - lifeU, 1.45);
      const twinkle = 0.68 + 0.32 * Math.sin(elapsed * 16 + i * 2.3);

      sparkPosData[o] = p.x;
      sparkPosData[o + 1] = p.y;
      sparkPosData[o + 2] = p.z;
      sparkPosData[o + 3] = p.size * (1 - lifeU * 0.42);

      sparkColData[o] = 1.55;
      sparkColData[o + 1] = 1.24 + p.warmth * 0.26;
      sparkColData[o + 2] = 0.68 + p.warmth * 0.48;
      sparkColData[o + 3] = alpha * twinkle * (isEncore ? 0.72 : 1.0);
      aliveCount++;
    }
    sparkSprite.visible = aliveCount > 0;
    if (aliveCount > 0) {
      sparkPosAttr.needsUpdate = true;
      sparkColAttr.needsUpdate = true;
    }
  };

  const dispose = (): void => {
    group.removeFromParent();
    for (const d of disposables) d.dispose();
  };

  return {
    group,
    triggerTransition,
    triggerEncore,
    readyForEncore,
    isFlying: () => flightActive,
    getPrimaryTrailOrigin(out) {
      if (!flightActive || isEncore || !rigRoot.visible) return false;
      out.copy(trailOrigin);
      return true;
    },
    reset,
    update,
    dispose,
  };
}
