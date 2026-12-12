import * as THREE from 'three/webgpu';
import {
  Fn,
  cos,
  exp,
  float,
  instancedArray,
  instanceIndex,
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
import type { OpeningFrameState } from '../core/openingChoreography';
import type { AudioMetrics, TreeMode, ZodiacId } from '../types';
import { buildTreeGeometryBuffers, PARTICLE_ROLE } from './treeGeometry';
import { DEFAULT_ZODIAC_ID } from './zodiacData';

export interface TreeParticlesSystem {
  count: number;
  sprite: THREE.Group;
  setMode: (mode: TreeMode) => void;
  setZodiac: (zodiacId: ZodiacId) => void;
  setLitProgress: (lit: number) => void;
  setOpeningVisuals: (opening: OpeningFrameState, palmWave?: number) => void;
  update: (
    renderer: THREE.WebGPURenderer,
    dt: number,
    elapsed: number,
    audio: AudioMetrics
  ) => void;
  dispose: () => void;
}

export function pickTreeParticleCount(isWebGPU: boolean): number {
  const isMobile =
    typeof window !== 'undefined' &&
    (window.innerWidth < 768 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent));
  if (!isWebGPU || isMobile) {
    return 20_000;
  }
  return 56_000;
}

export function createTreeParticles(
  count: number,
  initialZodiac: ZodiacId = DEFAULT_ZODIAC_ID
): TreeParticlesSystem {
  const geo = buildTreeGeometryBuffers(count, 20261225, initialZodiac);

  // Strictly vec4-packed storage buffers (avoids WGSL/GLSL vec3 alignment pitfalls)
  // Only positionBuffer & velocityBuffer are writable in compute; read-only buffers use .setPBO(true).toReadOnly().
  const positionBuffer = instancedArray(geo.count, 'vec4');
  const velocityBuffer = instancedArray(geo.count, 'vec4');

  const formedBuffer = instancedArray(geo.count, 'vec4').setPBO(true).toReadOnly();
  const scatterBuffer = instancedArray(geo.count, 'vec4').setPBO(true).toReadOnly();
  const heartBuffer = instancedArray(geo.count, 'vec4').setPBO(true).toReadOnly();
  const colorBuffer = instancedArray(geo.count, 'vec4').setPBO(true).toReadOnly();

  (positionBuffer.value.array as Float32Array).set(geo.initialPosition);
  (velocityBuffer.value.array as Float32Array).fill(0);
  (formedBuffer.value.array as Float32Array).set(geo.formed);
  (scatterBuffer.value.array as Float32Array).set(geo.scatter);
  (heartBuffer.value.array as Float32Array).set(geo.heart);
  (colorBuffer.value.array as Float32Array).set(geo.color);

  const uDt = uniform(0.016);
  const uTime = uniform(0.0);
  const uFormedW = uniform(1.0);
  const uScatterW = uniform(0.0);
  const uHeartW = uniform(0.0);
  const uAudioBass = uniform(0.0);
  const uAudioMid = uniform(0.0);
  const uAudioHigh = uniform(0.0);
  const uAudioBeat = uniform(0.0);
  const uLit = uniform(0.35);
  const uTreeGrowth = uniform(1.0);
  const uSnowGlow = uniform(0);
  const uApexFlash = uniform(0.0);
  const uCrownWave = uniform(-1.0);

  // Dual-backend compatible compute shader (no workgroupArray / textureStore / atomics)
  const computeUpdate = Fn(() => {
    const posEntry = positionBuffer.element(instanceIndex);
    const velEntry = velocityBuffer.element(instanceIndex);

    const formedEntry = formedBuffer.element(instanceIndex);
    const scatterEntry = scatterBuffer.element(instanceIndex);
    const heartEntry = heartBuffer.element(instanceIndex);

    const curPos = posEntry.xyz;
    const sizeScale = posEntry.w;
    const curVel = velEntry.xyz;

    const role = formedEntry.w;
    const seed = scatterEntry.w;
    const heartPhase = heartEntry.w;

    // 1. FORMED: gentle living tree with fairy-light trails shimmering upward
    const isRibbonOrTrail = smoothstep(float(0.5), float(1.0), role).mul(
      smoothstep(float(1.6), float(1.1), role)
    );
    const trailAngle = uTime.mul(0.24).mul(isRibbonOrTrail);
    const tCos = cos(trailAngle);
    const tSin = sin(trailAngle);
    const formedPos = vec3(
      formedEntry.x.mul(tCos).sub(formedEntry.z.mul(tSin)),
      formedEntry.y.add(sin(uTime.mul(1.8).add(seed.mul(6.2831))).mul(0.06).mul(isRibbonOrTrail)),
      formedEntry.x.mul(tSin).add(formedEntry.z.mul(tCos))
    );

    // 2. SCATTER: Crisp 3D Zodiac Constellation — keep foreground stars & lines sharp and steady
    //    while gentle background Milky Way dust drifts slowly behind it!
    const isZodiacCore = smoothstep(float(0.34), float(0.42), seed);
    const bgDriftAngle = uTime.mul(0.06).mul(float(1.0).sub(isZodiacCore));
    const sCos = cos(bgDriftAngle);
    const sSin = sin(bgDriftAngle);
    const zodiacShimmer = sin(uTime.mul(1.3).add(seed.mul(14.0))).mul(0.035);
    const scatterPos = vec3(
      scatterEntry.x.mul(sCos).sub(scatterEntry.z.mul(sSin)),
      scatterEntry.y.add(zodiacShimmer),
      scatterEntry.x.mul(sSin).add(scatterEntry.z.mul(sCos))
    );

    // 3. HEART: pulsing dual-layer crystal heart + orbiting golden halo & rising wish sparks
    const isHeartHaloOrSpark = smoothstep(float(0.84), float(0.87), heartPhase);
    const haloAngle = uTime.mul(0.55).mul(isHeartHaloOrSpark);
    const hCos = cos(haloAngle);
    const hSin = sin(haloAngle);
    const rotatedHeart = vec3(
      heartEntry.x.mul(hCos).sub(heartEntry.z.mul(hSin)),
      heartEntry.y.add(sin(uTime.mul(1.6).add(seed.mul(6.2831))).mul(0.22).mul(isHeartHaloOrSpark)),
      heartEntry.x.mul(hSin).add(heartEntry.z.mul(hCos))
    );

    const beatWave = sin(uTime.mul(2.9).sub(heartPhase.mul(6.0))).mul(0.5).add(0.5);
    const heartPulse = float(1.0)
      .add(uAudioBeat.mul(0.095))
      .add(beatWave.mul(0.036).mul(float(1.0).sub(isHeartHaloOrSpark)));
    const heartPos = rotatedHeart.mul(heartPulse);

    // Blend 3 morph targets seamlessly
    const baseTarget = formedPos
      .mul(uFormedW)
      .add(scatterPos.mul(uScatterW))
      .add(heartPos.mul(uHeartW));

    // Audio-driven wind sway (restrained in SCATTER so zodiac constellation stays razor crisp!)
    const swayPhase = uTime.mul(float(1.4).add(uAudioMid.mul(1.7))).add(seed.mul(6.2831));
    const swayAmp = float(0.026)
      .add(uAudioMid.mul(0.11).mul(float(1.0).sub(uScatterW.mul(0.75))));
    const windOffset = vec3(
      sin(swayPhase.add(baseTarget.y.mul(0.45))).mul(swayAmp),
      cos(swayPhase.mul(0.85).add(baseTarget.x.mul(0.35))).mul(swayAmp.mul(0.52)),
      cos(swayPhase.add(baseTarget.y.mul(0.45))).mul(swayAmp)
    );

    // Radial beat pulse strongest on ornaments, fairy trails, star & heart
    const isAccent = smoothstep(float(0.5), float(1.0), role);
    const radialScale = float(1.0).add(
      uAudioBeat.mul(float(0.032).add(isAccent.mul(0.052)).add(uHeartW.mul(0.04)))
    );
    const targetPos = baseTarget.mul(radialScale).add(windOffset);

    // Critically damped spring integration (dt clamped <= 0.05)
    const stiffness = float(15.5).add(uFormedW.mul(5.0)).add(uHeartW.mul(7.0));
    const damping = exp(float(-6.6).mul(uDt));
    const nextVel = curVel.add(targetPos.sub(curPos).mul(stiffness.mul(uDt))).mul(damping);
    const nextPos = curPos.add(nextVel.mul(uDt));

    const energy = uAudioBeat
      .mul(float(0.52).add(isAccent.mul(0.52)))
      .add(uAudioBass.mul(0.24))
      .add(uHeartW.mul(beatWave).mul(0.65));

    posEntry.assign(vec4(nextPos, sizeScale));
    velEntry.assign(vec4(nextVel, energy));
  })().compute(geo.count);

  // Single draw-call procedural glowing sprite material (no external texture)
  const material = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const posAttr = positionBuffer.element(instanceIndex);
  const velAttr = velocityBuffer.element(instanceIndex);
  const formedAttr = formedBuffer.element(instanceIndex);
  const scatterAttr = scatterBuffer.element(instanceIndex);
  const heartAttr = heartBuffer.element(instanceIndex);
  const colAttr = colorBuffer.element(instanceIndex);

  material.positionNode = posAttr.xyz;

  const baseSize = posAttr.w;
  const beatBoost = velAttr.w;
  const role = formedAttr.w;
  const seed = scatterAttr.w;
  const heartPhase = heartAttr.w;

  const starFlag = smoothstep(float(3.5), float(4.0), role);
  const topperDust = starFlag.mul(uFormedW);
  const groundRing = float(1).sub(role.sub(PARTICLE_ROLE.GROUND_RING).abs().min(1));
  const groundVisibility = mix(float(1), uSnowGlow.mul(0.38), groundRing.mul(uFormedW));
  const twinkle = sin(uTime.mul(float(2.6).add(seed.mul(4.8))).add(seed.mul(22.0)))
    .mul(0.5)
    .add(0.5);

  // Density compensation for additive blending (keeps 56k WebGPU jewel-crisp without whiteout)
  const densityRatio = Math.min(1.0, 20_000 / geo.count);
  const sizeCompensation = Math.pow(densityRatio, 0.28);
  const energyCompensation = Math.pow(densityRatio, 0.62);

  // Progressive bottom-to-top tree growth during 10s spiral ceremony (only gates FORMED mode)
  const hNorm = formedAttr.y.add(4.82).div(10.6).clamp(0.0, 1.0);
  const formedGrowthMask = float(1.0).sub(
    smoothstep(uTreeGrowth.sub(0.07), uTreeGrowth.add(0.05), hNorm)
  );
  // Active morph states (SCATTER / HEART) always show 100% of particles
  const growthScaleMask = mix(float(1.0), formedGrowthMask, uFormedW);

  // Shimmering golden edge right where the ascending spiral star awakens new pine tiers
  const isGrowing = smoothstep(float(0.02), float(0.08), uTreeGrowth).mul(
    float(1.0).sub(smoothstep(float(0.94), float(0.995), uTreeGrowth))
  );
  const growthEdgeGlow = exp(
    hNorm.sub(uTreeGrowth).mul(hNorm.sub(uTreeGrowth)).mul(-110.0)
  )
    .mul(isGrowing)
    .mul(uFormedW);

  // Downward golden breathing wave sweeping from apex when climbing stars arrive at top
  const crownWaveActive = smoothstep(float(-0.2), float(0.0), uCrownWave);
  const crownWaveMask = exp(
    hNorm.sub(uCrownWave).mul(hNorm.sub(uCrownWave)).mul(-34.0)
  )
    .mul(crownWaveActive)
    .mul(uFormedW);

  // Give the garlands a fine thread and let the individual jewel lights carry the highlights.
  const fairyBulb = float(1).sub(role.sub(PARTICLE_ROLE.ORNAMENT).abs().min(1)).mul(uFormedW);
  const particleScale = baseSize
    .mul(float(1).sub(fairyBulb.mul(0.24)))
    .mul(float(0.088 * sizeCompensation).add(uScatterW.mul(0.028)).add(uHeartW.mul(0.016)))
    .mul(
      float(1.0)
        .add(beatBoost.mul(0.13))
        .add(starFlag.mul(twinkle).mul(0.32))
        .add(starFlag.mul(uApexFlash).mul(0.65))
        .add(growthEdgeGlow.mul(0.55))
        .add(crownWaveMask.mul(0.10))
    )
    .mul(growthScaleMask)
    .mul(float(1).sub(topperDust.mul(0.24)));
  material.scaleNode = particleScale;

  // Procedural crisp jewel core + delicate soft bokeh halo
  const centeredUv = uv().sub(vec2(0.5, 0.5)).mul(2.0);
  const r2 = length(centeredUv);
  const softHalo = exp(r2.mul(r2).mul(-5.2)).mul(smoothstep(float(1.0), float(0.72), r2));
  const brightCore = exp(r2.mul(r2).mul(-18.5));
  const shapeMask = softHalo.mul(0.45).add(brightCore.mul(0.66));

  // === Palette blending across all 3 fairy-tale states ===
  const baseRgb = colAttr.rgb;
  const baseHdr = colAttr.a;

  // SCATTER: Organized Zodiac Star-Map Palette
  //   [0..0.34] dim deep sapphire Milky Way dust
  //   [0.36..0.64] shimmering silver-ice constellation filaments
  //   [0.66..0.90] brilliant crystal diamond-white major zodiac stars
  //   [0.92..1.00] glowing ruby-amber giant stars (e.g. Scorpio's Antares!)
  const isConstellationLine = smoothstep(float(0.34), float(0.4), seed);
  const isMajorZodiacStar = smoothstep(float(0.64), float(0.7), seed);
  const isWarmGiantStar = smoothstep(float(0.91), float(0.94), seed);

  const bgDustCol = vec3(0.28, 0.45, 0.78);
  const filamentCol = vec3(0.62, 0.84, 1.0);
  const majorStarCol = vec3(0.94, 0.98, 1.0);
  const antaresCol = vec3(1.0, 0.44, 0.28);

  const zCol1 = mix(bgDustCol, filamentCol, isConstellationLine);
  const zCol2 = mix(zCol1, majorStarCol, isMajorZodiacStar);
  const scatterRgb = mix(zCol2, antaresCol, isWarmGiantStar);

  // HEART: Dual-layer rose-quartz & warm champagne crystal heart + golden halo ring & sparks
  const isHeartHalo = smoothstep(float(0.84), float(0.87), heartPhase);
  const heartSweep = sin(uTime.mul(3.1).sub(heartPhase.mul(7.0))).mul(0.5).add(0.5);
  const roseQuartz = vec3(1.0, 0.3, 0.48);
  const peachChampagne = vec3(1.0, 0.78, 0.56);
  const goldHaloColor = vec3(1.0, 0.86, 0.44);
  const heartBodyRgb = mix(
    mix(roseQuartz, peachChampagne, heartPhase.mul(0.88).add(0.12)),
    vec3(1.0, 0.94, 0.8),
    heartSweep.mul(0.38)
  );
  const heartRgb = mix(heartBodyRgb, goldHaloColor, isHeartHalo);

  const blendedRgb = baseRgb
    .mul(uFormedW)
    .add(scatterRgb.mul(uScatterW))
    .add(heartRgb.mul(uHeartW))
    .add(vec3(1.0, 0.86, 0.5).mul(growthEdgeGlow.mul(0.95).add(crownWaveMask.mul(0.45))));

  // Strict HDR stratification:
  // Pine foliage is rendered in Pass 1 (NormalBlending) so it stays deep velvety emerald even
  // over bright moonlit snow; in Pass 2 (AdditiveBlending) pine particles only contribute rare
  // pinpoint diamond twinkles + growth-edge / crown-wave shimmer so they never wash out white!
  const isAccentOrStar = smoothstep(float(0.5), float(1.0), role);
  const isPine = float(1.0).sub(isAccentOrStar);
  const pineSparkleOnly = pow(twinkle, float(6.0))
    .mul(0.16)
    .add(growthEdgeGlow.mul(0.65))
    .add(crownWaveMask.mul(0.32));
  const pineAdditiveWeight = mix(float(1.0), pineSparkleOnly, isPine.mul(uFormedW));

  const lowDensityFoliageScale = densityRatio >= 0.999 ? 0.85 : 1.0;
  const roleAdditiveScale = mix(
    mix(float(0.44 * lowDensityFoliageScale), float(0.72), isAccentOrStar),
    float(0.36),
    starFlag
  );
  const sparkleGain = float(1.0).add(
    twinkle
      .mul(float(0.16).add(uAudioHigh.mul(0.52)))
      .mul(float(0.28).add(isAccentOrStar.mul(0.9)))
  );

  // Traveling shimmer along fairy ribbons & garlands in FORMED
  const ribbonWave = sin(uTime.mul(3.4).sub(formedAttr.y.mul(1.25))).mul(0.5).add(0.5);
  const isRibbon = smoothstep(float(0.5), float(1.0), role).mul(
    smoothstep(float(1.6), float(1.1), role)
  );
  const formedRibbonBoost = uFormedW.mul(isRibbon).mul(ribbonWave).mul(0.32);

  const heartHdrBoost = uHeartW.mul(
    float(0.36)
      .add(heartSweep.mul(0.42))
      .add(isHeartHalo.mul(0.34))
      .add(uAudioBeat.mul(0.35))
  );
  const scatterHdrBoost = uScatterW.mul(
    float(0.12)
      .add(isConstellationLine.mul(0.16))
      .add(isMajorZodiacStar.mul(0.42))
      .add(isWarmGiantStar.mul(0.38))
  );

  const finalHdr = baseHdr
    .mul(roleAdditiveScale)
    .mul(pineAdditiveWeight)
    .mul(float(1.0).sub(uHeartW.mul(0.56)).sub(uScatterW.mul(0.82)))
    .add(formedRibbonBoost)
    .add(heartHdrBoost)
    .add(scatterHdrBoost)
    .add(starFlag.mul(uApexFlash).mul(1.35))
    .add(crownWaveMask.mul(0.38))
    .add(growthEdgeGlow.mul(0.85))
    .add(uAudioBeat.mul(isAccentOrStar).mul(0.42))
    .mul(sparkleGain)
    .mul(float(energyCompensation))
    .mul(uLit)
    .mul(growthScaleMask);

  material.colorNode = vec4(
    blendedRgb.mul(finalHdr).mul(mix(vec3(1), vec3(1, 0.81, 0.58), uFormedW.mul(isRibbon))),
    shapeMask
      .mul(growthScaleMask)
      .mul(float(1).sub(topperDust.mul(0.57)))
      .mul(groundVisibility)
      .mul(mix(float(1.0), pineSparkleOnly.clamp(0.0, 1.0), isPine.mul(uFormedW)))
  );

  // Pass 1: Velvety Deep-Emerald Pine Body (NormalBlending, depthTest: true, depthWrite: false)
  // Renders indices 0..pineCount-1 (all PARTICLE_ROLE.PINE) so bright snow behind the lower tree
  // is softly occluded by feathery emerald boughs while staying strictly LDR (< 0.82) to avoid Bloom.
  const foliageMaterial = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
  });
  foliageMaterial.positionNode = posAttr.xyz;
  foliageMaterial.scaleNode = baseSize
    .mul(float(0.181 * sizeCompensation))
    .mul(float(1.0).add(beatBoost.mul(0.12)).add(growthEdgeGlow.mul(0.35)))
    .mul(growthScaleMask)
    .mul(uFormedW);

  const fMask = exp(r2.mul(r2).mul(-2.8)).mul(smoothstep(float(1.0), float(0.45), r2));
  const isFrost = smoothstep(float(0.18), float(0.35), baseRgb.r);
  const emeraldRgb = baseRgb.mul(vec3(0.29, 0.195, 0.26)).mul(mix(float(0.76), float(1.12), hNorm));
  const emeraldWarm = emeraldRgb.add(
    vec3(0.005, 0.006, 0.004).mul(uLit).mul(float(1.0).sub(hNorm.mul(0.5)))
  );
  const frostRgb = vec3(0.22, 0.38, 0.48);
  const foliageRgb = mix(emeraldWarm, frostRgb, isFrost).add(
    vec3(0.42, 0.34, 0.14).mul(growthEdgeGlow.mul(0.55).add(crownWaveMask.mul(0.28)))
  );
  const foliageBaseAlpha = densityRatio >= 0.999 ? 0.68 : 0.54;
  const foliageAlpha = fMask.mul(foliageBaseAlpha).mul(growthScaleMask).mul(uFormedW);
  foliageMaterial.colorNode = vec4(foliageRgb.mul(uLit.clamp(0.4, 1.0)), foliageAlpha);

  const foliageSprite = new THREE.Sprite(foliageMaterial);
  foliageSprite.count = geo.roleCounts[PARTICLE_ROLE.PINE];
  foliageSprite.frustumCulled = false;
  foliageSprite.renderOrder = 0.1;

  const glowSprite = new THREE.Sprite(material);
  glowSprite.count = geo.count;
  glowSprite.frustumCulled = false;
  glowSprite.renderOrder = 0.6;

  const sprite = new THREE.Group();
  sprite.add(foliageSprite, glowSprite);

  let targetMode: TreeMode = 'FORMED';
  let curFormed = 1;
  let curScatter = 0;
  let curHeart = 0;
  let targetLit = 0.35;
  let currentLit = 0.35;

  const setMode = (mode: TreeMode): void => {
    targetMode = mode;
  };

  const setZodiac = (zodiacId: ZodiacId): void => {
    const nextGeo = buildTreeGeometryBuffers(geo.count, 20261225, zodiacId);
    (scatterBuffer.value.array as Float32Array).set(nextGeo.scatter);
    scatterBuffer.value.needsUpdate = true;
    const pbo = (scatterBuffer.value as unknown as { pbo?: THREE.DataTexture }).pbo;
    if (pbo) {
      pbo.needsUpdate = true;
    }
  };

  const setLitProgress = (lit: number): void => {
    targetLit = Math.max(0.1, Math.min(1.2, lit));
  };

  const setOpeningVisuals = (opening: OpeningFrameState, palmWave = -1): void => {
    uTreeGrowth.value = Math.max(0, Math.min(1, opening.treeGrowth));
    uSnowGlow.value = opening.snowGlow;
    uApexFlash.value = Math.max(0, opening.apexFlash);
    uCrownWave.value = palmWave >= 0 ? palmWave : opening.crownWaveHeight;
  };

  const update = (
    renderer: THREE.WebGPURenderer,
    dt: number,
    elapsed: number,
    audio: AudioMetrics
  ): void => {
    const safeDt = Math.max(0.0001, Math.min(dt, 0.05));
    const blendFactor = 1 - Math.exp(-3.4 * safeDt);

    const tgtFormed = targetMode === 'FORMED' ? 1 : 0;
    const tgtScatter = targetMode === 'SCATTER' ? 1 : 0;
    const tgtHeart = targetMode === 'HEART' ? 1 : 0;

    curFormed += (tgtFormed - curFormed) * blendFactor;
    curScatter += (tgtScatter - curScatter) * blendFactor;
    curHeart += (tgtHeart - curHeart) * blendFactor;

    const sum = Math.max(1e-4, curFormed + curScatter + curHeart);
    uFormedW.value = curFormed / sum;
    uScatterW.value = curScatter / sum;
    uHeartW.value = curHeart / sum;

    currentLit += (targetLit - currentLit) * (1 - Math.exp(-2.8 * safeDt));
    uLit.value = currentLit;

    uDt.value = safeDt;
    uTime.value = elapsed;
    uAudioBass.value = audio.bass;
    uAudioMid.value = audio.mid;
    uAudioHigh.value = audio.high;
    uAudioBeat.value = audio.beat;

    renderer.compute(computeUpdate);
  };

  const dispose = (): void => {
    material.dispose();
    foliageMaterial.dispose();
    foliageSprite.geometry.dispose();
    glowSprite.geometry.dispose();
  };

  return {
    count: geo.count,
    sprite,
    setMode,
    setZodiac,
    setLitProgress,
    setOpeningVisuals,
    update,
    dispose,
  };
}
