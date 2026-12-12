import * as THREE from 'three/webgpu';
import {
  abs,
  attribute,
  color,
  dot,
  exp,
  float,
  length,
  mix,
  mx_noise_float,
  normalView,
  positionLocal,
  positionViewDirection,
  pow,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import {
  evaluateSpiralPoint,
  evaluateSpiralSpeed,
  OPENING_IMPACT_COUNT,
  SNOW_SURFACE_Y,
  writeSpiralPoint,
  type OpeningFrameState,
} from '../core/openingChoreography';
import type { TreeMode } from '../types';
import type { CoutureGiftSpec, GiftCraftLibrary } from './giftCraft';
import { createSeededRandom } from './treeGeometry';

export interface FestiveStageSystem {
  group: THREE.Group;
  resetOpeningTrail: () => void;
  triggerStarBurst: (x: number, y: number, z: number, count?: number) => void;
  update: (
    dt: number,
    elapsed: number,
    mode: TreeMode,
    opening: OpeningFrameState,
    beat: number,
    camera: THREE.Camera,
    palmWave?: number,
    arrivalProgress?: number,
    heroSpinBoost?: number,
    summonGlow?: number
  ) => void;
  dispose: () => void;
}

interface GroundGiftPlacement extends CoutureGiftSpec {
  x: number;
  z: number;
  yOffset?: number;
  rotY: number;
  delay: number;
}

// 11 petite, jewel-box scaled ground gifts (boxes + Parisian cylindrical hatboxes + dainty stacked pairs)
const GROUND_GIFTS: readonly GroundGiftPlacement[] = [
  { x: -1.95, z: 1.72, shape: 'box', w: 0.68, h: 0.52, d: 0.64, rotY: 0.36, pattern: 'crimson-dots', ribbonColor: 0xf7d27c, withTag: true, delay: 0.0 },
  { x: -1.92, z: 1.7, yOffset: 0.54, shape: 'hatbox', w: 0.42, h: 0.32, d: 0.42, rotY: -0.25, pattern: 'ivory-stripe', ribbonColor: 0xc82038, delay: 0.24 },
  { x: 1.82, z: 1.85, shape: 'hatbox', w: 0.66, h: 0.54, d: 0.66, rotY: -0.4, pattern: 'emerald-tartan', ribbonColor: 0xf7d788, withTag: true, delay: 0.06 },
  { x: 1.15, z: 2.38, shape: 'box', w: 0.52, h: 0.38, d: 0.48, rotY: 0.58, pattern: 'champagne-lattice', ribbonColor: 0xc81e36, delay: 0.12 },
  { x: -0.62, z: 2.55, shape: 'box', w: 0.58, h: 0.42, d: 0.44, rotY: -0.22, pattern: 'sapphire-snow', ribbonColor: 0xffe4a0, withTag: true, delay: 0.16 },
  { x: 0.22, z: 2.72, shape: 'box', w: 0.4, h: 0.34, d: 0.4, rotY: 0.18, pattern: 'rose-stars', ribbonColor: 0xffe8b4, delay: 0.22 },
  { x: 2.55, z: -0.52, shape: 'box', w: 0.62, h: 0.58, d: 0.56, rotY: 0.72, pattern: 'rose-stars', ribbonColor: 0xf8d88a, withTag: true, delay: 0.28 },
  { x: -2.62, z: -0.42, shape: 'hatbox', w: 0.6, h: 0.46, d: 0.6, rotY: -0.58, pattern: 'ivory-stripe', ribbonColor: 0xc62238, delay: 0.34 },
  { x: 1.48, z: -2.28, shape: 'box', w: 0.64, h: 0.48, d: 0.58, rotY: 0.48, pattern: 'sapphire-snow', ribbonColor: 0xf6d27a, delay: 0.4 },
  { x: -1.42, z: -2.22, shape: 'box', w: 0.56, h: 0.46, d: 0.54, rotY: -0.35, pattern: 'emerald-tartan', ribbonColor: 0xf7d88a, withTag: true, delay: 0.45 },
  { x: 2.28, z: 1.22, shape: 'box', w: 0.44, h: 0.32, d: 0.44, rotY: -0.78, pattern: 'crimson-dots', ribbonColor: 0xffe6a8, delay: 0.5 },
];

type FloatUniform = THREE.UniformNode<'float'>;

/**
 * Builds a genuine jewel-cut 3D beveled multi-point star geometry with raised front & back
 * apex ridges and crisp flat-faceted triangles so every facet sparkles under specular light.
 */
function createFacetedStarGeometry(
  points: number,
  outerR: number,
  innerR: number,
  thickness: number
): THREE.BufferGeometry {
  const vertices: number[] = [];
  const totalRing = points * 2;
  const ring: Array<[number, number]> = [];
  for (let i = 0; i < totalRing; i++) {
    const angle = Math.PI / 2 + (i * Math.PI) / points;
    const r = i % 2 === 0 ? outerR : innerR;
    ring.push([Math.cos(angle) * r, Math.sin(angle) * r]);
  }

  for (let i = 0; i < totalRing; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % totalRing];
    // Front crystal facet
    vertices.push(0, 0, thickness, x1, y1, 0, x2, y2, 0);
    // Back crystal facet (reversed winding for outward normal)
    vertices.push(0, 0, -thickness, x2, y2, 0, x1, y1, 0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Translucent Baccarat/Swarovski Clear-Diamond & Champagne Crystal Fresnel material
 * used for the topper's 3D inner crystal core and climbing mini-stars.
 */
function createClearCrystalStarMaterial(uOpacity: FloatUniform): THREE.MeshPhysicalNodeMaterial {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    roughness: 0.03,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.015,
    ior: 2.42,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const ndotv = abs(dot(normalView, positionViewDirection)).clamp(0.0, 1.0);
  const fresnel = pow(float(1.0).sub(ndotv), float(1.85));

  const clearInterior = vec3(0.95, 0.91, 0.84);
  const diamondRim = vec3(1.0, 0.99, 0.95);
  mat.colorNode = mix(clearInterior, diamondRim, fresnel);
  mat.opacityNode = mix(float(0.32), float(0.92), fresnel).mul(uOpacity);

  const warmInner = vec3(0.35, 0.29, 0.19);
  const prismEdge = vec3(1.18, 1.08, 0.88);
  mat.emissiveNode = mix(warmInner, prismEdge, pow(fresnel, float(1.45))).mul(uOpacity);

  return mat;
}

/**
 * Sculpted 3D Crystal-Gold material for the flying hero star:
 * luminous champagne-white inner fire + crisp faceted crystal-gold ridges that gleam up close in the forest!
 */
function createHeroCrystalGoldMaterial(uPulse: FloatUniform): THREE.MeshPhysicalNodeMaterial {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    roughness: 0.08,
    metalness: 0.34,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    ior: 2.35,
  });

  const ndotv = abs(dot(normalView, positionViewDirection)).clamp(0.0, 1.0);
  const fresnel = pow(float(1.0).sub(ndotv), float(1.7));

  const warmGoldBody = vec3(1.0, 0.88, 0.62);
  const diamondHighlight = vec3(1.0, 0.98, 0.92);
  mat.colorNode = mix(warmGoldBody, diamondHighlight, fresnel);

  // Warm radiant heart inside + sharp diamond-champagne rim glow
  const coreGlow = vec3(0.88, 0.72, 0.42).mul(ndotv.mul(0.55).add(0.45));
  const edgeGlint = vec3(1.25, 1.12, 0.84).mul(pow(fresnel, float(1.35)));
  mat.emissiveNode = coreGlow.add(edgeGlint).mul(float(0.92).add(uPulse.mul(0.55)));

  return mat;
}

/**
 * Tight, razor-crisp 4-point diamond diffraction star glint (never a blurry fog cloud).
 */
function createCrispStarGlintMaterial(
  colorHex: number,
  hdrMultiplier: number,
  uOpacity: FloatUniform
): THREE.SpriteNodeMaterial {
  const mat = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const cUv = uv().sub(vec2(0.5, 0.5)).mul(2.0);
  const r = length(cUv);
  const core = exp(r.mul(r).mul(-42.0));
  const halo = exp(r.mul(r).mul(-14.0)).mul(0.24);
  const rayH = exp(abs(cUv.y).mul(-30.0)).mul(exp(abs(cUv.x).mul(-3.9))).mul(0.92);
  const rayV = exp(abs(cUv.x).mul(-30.0)).mul(exp(abs(cUv.y).mul(-3.9))).mul(0.92);
  const edgeFade = float(1.0).sub(smoothstep(float(0.68), float(1.0), r));
  const mask = core.add(halo).add(rayH).add(rayV).mul(edgeFade);

  const c = new THREE.Color(colorHex);
  mat.colorNode = vec4(
    vec3(c.r, c.g, c.b).mul(float(hdrMultiplier)).mul(uOpacity),
    mask.mul(uOpacity)
  );
  return mat;
}

/**
 * Warm-gold 4-point fairy-light topper outline with subtle 3D depth and per-bulb twinkle,
 * cradling the sculpted 3D crystal inner star core.
 */
function createTopperLights(opacity: FloatUniform, uTime: FloatUniform): THREE.Sprite {
  const outline = [
    [0, 0.68], [-0.125, 0.17], [-0.50, 0], [-0.125, -0.15],
    [0, -0.60], [0.125, -0.15], [0.50, 0], [0.125, 0.17],
  ];
  const random = createSeededRandom(1225);
  const lights: number[] = [];
  const phases: number[] = [];
  for (let i = 0; i < outline.length; i++) {
    const [x, y] = outline[i];
    const [nextX, nextY] = outline[(i + 1) % outline.length];
    const count = Math.ceil(Math.hypot(nextX - x, nextY - y) / 0.034);
    for (let j = 0; j < count; j++) {
      const t = j / count;
      const lx = THREE.MathUtils.lerp(x, nextX, t);
      const ly = THREE.MathUtils.lerp(y, nextY, t);
      // Slight 3D bow along front & back of the crystal frame so orbiting shows real volume
      const zDepth = (j % 2 === 0 ? 1 : -1) * (0.028 + random() * 0.026);
      lights.push(lx, ly, zDepth, 0.072 + random() * 0.032);
      phases.push(random() * Math.PI * 2, 2.4 + random() * 2.6, 0, 0);
    }
  }

  const lightAttr = attribute('topperLight', 'vec4');
  const phaseAttr = attribute('topperPhase', 'vec4');
  const twinkle = sin(uTime.mul(phaseAttr.y).add(phaseAttr.x)).mul(0.24).add(0.84);

  const material = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  material.positionNode = lightAttr.xyz;
  material.scaleNode = lightAttr.w.mul(twinkle);

  const cUv = uv().sub(vec2(0.5, 0.5)).mul(2.0);
  const r = length(cUv);
  const mask = exp(r.mul(r).mul(-11.5)).mul(float(1.0).sub(smoothstep(float(0.65), float(1.0), r)));
  const c = new THREE.Color(0xffdfa6);
  material.colorNode = vec4(
    vec3(c.r, c.g, c.b).mul(1.62).mul(twinkle).mul(opacity),
    mask.mul(opacity)
  );

  const sprite = new THREE.Sprite(material);
  sprite.geometry = sprite.geometry.clone();
  sprite.geometry.setAttribute('topperLight', new THREE.InstancedBufferAttribute(new Float32Array(lights), 4));
  sprite.geometry.setAttribute('topperPhase', new THREE.InstancedBufferAttribute(new Float32Array(phases), 4));
  sprite.count = lights.length / 4;
  sprite.frustumCulled = false;
  return sprite;
}

interface SparkParticle {
  alive: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  size: number;
  warmth: number;
}

export function createFestiveStage(craft: GiftCraftLibrary): FestiveStageSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const uStageTime = uniform(0.0);

  // =========================================================================
  // 1. Tree trunk rooted in the snow.
  // =========================================================================
  const trunkGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0, -0.045),
    new THREE.Vector2(0.35, -0.045),
    new THREE.Vector2(0.34, 0.08),
    new THREE.Vector2(0.30, 0.24),
    new THREE.Vector2(0.274, 0.43),
    new THREE.Vector2(0.247, 0.68),
    new THREE.Vector2(0.223, 0.99),
    new THREE.Vector2(0.195, 1.36),
    new THREE.Vector2(0, 1.36),
  ], 42);
  const trunkPositions = trunkGeo.attributes.position;
  for (let i = 0; i < trunkPositions.count; i++) {
    const x = trunkPositions.getX(i);
    const y = trunkPositions.getY(i);
    const z = trunkPositions.getZ(i);
    const angle = Math.atan2(z, x);
    const rootFlare = Math.max(0, 1 - y * 3.4);
    const radius = 1 + Math.cos(angle * 5 + y * 2) * (0.018 + rootFlare * 0.13)
      + Math.sin(angle * 9 - y * 4) * 0.016;
    trunkPositions.setXYZ(i, x * radius + y * y * 0.018, y, z * radius - y * 0.019);
  }
  trunkGeo.computeVertexNormals();
  const trunkMat = new THREE.MeshStandardNodeMaterial({
    roughness: 0.79,
  });
  const uTrunkGlow = uniform(0.0);
  const grain = mx_noise_float(positionLocal.mul(vec3(24, 2.2, 24)));
  const ridges = mx_noise_float(positionLocal.mul(vec3(11, 1.35, 11)));
  const bark = smoothstep(-0.48, 0.48, grain.mul(0.39).add(ridges.mul(0.58)));
  const cedar = mix(color(0x533224), color(0x976443), bark);
  const rootShade = float(1).sub(smoothstep(0.01, 0.33, positionLocal.y)).mul(0.32);
  // Snow settling on the root flare, with a noisy edge so it never reads as a painted band.
  const rootSnowNoise = mx_noise_float(positionLocal.mul(vec3(9, 3.2, 9))).mul(0.12);
  const rootSnow = float(1).sub(smoothstep(0.02, 0.3, positionLocal.y.add(rootSnowNoise)));
  trunkMat.colorNode = mix(
    mix(cedar, color(0x51372b), rootShade),
    color(0xdce8f4),
    rootSnow.mul(0.82)
  );
  // Furrows are slightly smoother than the ridges, which removes the plastic-cylinder look.
  trunkMat.roughnessNode = mix(float(0.94), float(0.65), bark);
  // Restrained warm bounce from the tree lights plus a cool moonlit rim.
  const trunkNdotV = abs(dot(normalView, positionViewDirection)).clamp(0.0, 1.0);
  const trunkRim = pow(float(1.0).sub(trunkNdotV), float(2.4));
  trunkMat.emissiveNode = color(0xffc978)
    .mul(uTrunkGlow.mul(0.2))
    .add(color(0x5c82a6).mul(trunkRim.mul(0.16)));
  const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
  trunkMesh.position.y = SNOW_SURFACE_Y;
  group.add(trunkMesh);
  disposables.push(trunkGeo, trunkMat);

  // =========================================================================
  // 2. 11 Petite Couture 3D Ground Gifts (Boxes + Parisian Hatboxes) + Snow Contact Shadows
  // =========================================================================
  const giftShadowGeo = new THREE.PlaneGeometry(1, 1);
  giftShadowGeo.rotateX(-Math.PI / 2);
  const giftShadowMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
  });
  {
    const r = length(uv().sub(0.5).mul(2.0));
    const falloff = float(1.0).sub(smoothstep(0.18, 1.0, r));
    giftShadowMat.colorNode = vec4(color(0x0a182c), falloff.mul(0.42));
  }
  disposables.push(giftShadowGeo, giftShadowMat);

  const giftsGroup = new THREE.Group();
  const giftMeshes = GROUND_GIFTS.map((spec) => {
    const mesh = craft.buildCoutureGift(spec);
    mesh.position.set(spec.x, SNOW_SURFACE_Y + (spec.yOffset ?? 0), spec.z);
    mesh.rotation.y = spec.rotY;
    mesh.scale.setScalar(0.001);
    mesh.visible = false;
    giftsGroup.add(mesh);

    let shadow: THREE.Mesh | null = null;
    if (!spec.yOffset || spec.yOffset < 0.05) {
      shadow = new THREE.Mesh(giftShadowGeo, giftShadowMat);
      shadow.position.set(spec.x, SNOW_SURFACE_Y + 0.025, spec.z);
      shadow.rotation.y = spec.rotY;
      shadow.scale.set(0.001, 1, 0.001);
      shadow.renderOrder = -0.85;
      shadow.visible = false;
      giftsGroup.add(shadow);
    }

    return { mesh, shadow, spec };
  });
  group.add(giftsGroup);

  // =========================================================================
  // 3. Elevated Warm-Gold 4-Point Fairy-Light Topper + 3D Crystal Star Core!
  // =========================================================================
  const apexStarGroup = new THREE.Group();
  const apex = evaluateSpiralPoint(1);
  apexStarGroup.position.set(apex.x, apex.y, apex.z);
  const cameraLocal = new THREE.Vector3();

  const uTopperOpacity = uniform(0);
  const uTopperCoreOpacity = uniform(0);
  const topperLights = createTopperLights(uTopperOpacity, uStageTime);

  // Sculpted 3D beveled 4-point crystal core (with orthogonal cross-depth so 360° orbit gleams!)
  const topperCrystalGeo = createFacetedStarGeometry(4, 0.46, 0.135, 0.145);
  const topperCrystalMat = createClearCrystalStarMaterial(uTopperCoreOpacity);
  const topperCrystalMain = new THREE.Mesh(topperCrystalGeo, topperCrystalMat);
  topperCrystalMain.scale.set(0.88, 1.24, 1.0);

  // Subtle orthogonal crystal cross-plane rotated 90° on Y for full 3D side-view dimensionality
  const topperCrystalCross = new THREE.Mesh(topperCrystalGeo, topperCrystalMat);
  topperCrystalCross.rotation.y = Math.PI / 2;
  topperCrystalCross.scale.set(0.56, 1.18, 0.72);

  // Delicate crisp crystal facet ridges outlining the inner diamond star
  const topperEdgeGeo = new THREE.EdgesGeometry(topperCrystalGeo, 18);
  const topperEdgeMat = new THREE.LineBasicMaterial({
    color: 0xfff1cf,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const topperCrystalEdges = new THREE.LineSegments(topperEdgeGeo, topperEdgeMat);
  topperCrystalEdges.scale.copy(topperCrystalMain.scale);

  const topperCorePivot = new THREE.Group();
  topperCorePivot.add(topperCrystalMain, topperCrystalCross, topperCrystalEdges);

  const uApexGlintOpacity = uniform(0);
  const apexGlintMat = createCrispStarGlintMaterial(0xfff1cf, 1.5, uApexGlintOpacity);
  const apexGlintSprite = new THREE.Sprite(apexGlintMat);
  apexGlintSprite.position.z = 0.04;
  apexGlintSprite.scale.set(0.95, 1.32, 1);

  apexStarGroup.add(topperCorePivot, topperLights, apexGlintSprite);
  apexStarGroup.scale.setScalar(0.001);
  apexStarGroup.visible = false;
  group.add(apexStarGroup);
  disposables.push(
    topperLights.geometry,
    topperLights.material,
    topperCrystalGeo,
    topperCrystalMat,
    topperEdgeGeo,
    topperEdgeMat,
    apexGlintMat
  );

  // =========================================================================
  // 4. Persistent Glowing Golden Spiral Track (reveals smoothly 4.6s -> 9.2s)
  // =========================================================================
  const uSpiralReveal = uniform(0.0);
  const uSpiralOpacity = uniform(1.0);
  const uSpiralTime = uniform(0.0);
  const uPalmWave = uniform(-1);

  const curveSamples = 260;
  const spiralPoints: THREE.Vector3[] = [];
  for (let i = 0; i <= curveSamples; i++) {
    const p = evaluateSpiralPoint(i / curveSamples);
    spiralPoints.push(new THREE.Vector3(p.x, p.y, p.z));
  }
  const spiralCurve = new THREE.CatmullRomCurve3(spiralPoints);
  const spiralTubeGeo = new THREE.TubeGeometry(spiralCurve, 320, 0.026, 6, false);

  const spiralMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const sU = uv().x;
  const revealMask = float(1.0).sub(
    smoothstep(uSpiralReveal.sub(0.025), uSpiralReveal.add(0.015), sU)
  );
  const travelShimmer = sin(sU.mul(36.0).sub(uSpiralTime.mul(4.5))).mul(0.28).add(0.72);
  const endFade = smoothstep(float(0.0), float(0.04), sU).mul(
    float(1.0).sub(smoothstep(float(0.95), float(1.0), sU))
  );
  const waveDistance = sU.sub(uPalmWave);
  const waveLight = exp(waveDistance.mul(waveDistance).mul(-114));
  const spiralGlow = vec3(1.0, 0.84, 0.48).mul(travelShimmer.add(waveLight.mul(1.75))).mul(1.02);
  spiralMat.colorNode = vec4(
    spiralGlow,
    revealMask.mul(endFade).mul(waveLight.mul(0.4).add(0.54)).mul(uSpiralOpacity)
  );

  const spiralMesh = new THREE.Mesh(spiralTubeGeo, spiralMat);
  group.add(spiralMesh);
  disposables.push(spiralTubeGeo, spiralMat);

  // =========================================================================
  // 5. Sculpted 3D Crystal-Gold Hero Star + Frame-Rate-Independent Silky Comet Ribbon
  // =========================================================================
  const heroGroup = new THREE.Group();
  const heroStarGeo = createFacetedStarGeometry(5, 0.37, 0.145, 0.155);
  const uHeroPulse = uniform(0.0);
  const heroStarMat = createHeroCrystalGoldMaterial(uHeroPulse);
  const heroStarMesh = new THREE.Mesh(heroStarGeo, heroStarMat);

  // Crisp glowing beveled edge highlights on the sculpted 3D hero star
  const heroEdgeGeo = new THREE.EdgesGeometry(heroStarGeo, 15);
  const heroEdgeMat = new THREE.LineBasicMaterial({
    color: 0xfff8e2,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const heroEdgeLines = new THREE.LineSegments(heroEdgeGeo, heroEdgeMat);
  heroStarMesh.add(heroEdgeLines);

  const uHeroOpacity = uniform(1.0);
  const heroGlintMat = createCrispStarGlintMaterial(0xfff4d6, 1.55, uHeroOpacity);
  const heroGlint = new THREE.Sprite(heroGlintMat);
  heroGlint.scale.set(1.62, 1.62, 1);

  heroGroup.add(heroStarMesh, heroGlint);
  heroGroup.visible = false;
  group.add(heroGroup);
  disposables.push(heroStarGeo, heroStarMat, heroEdgeGeo, heroEdgeMat, heroGlintMat);

  // Continuous tapered camera-facing comet ribbon (time-sampled -> identical across 60Hz/120Hz!)
  const RIBBON_SAMPLES = 42;
  const RIBBON_SAMPLE_DT = 0.014; // ~0.57s silky luminous ribbon regardless of refresh rate
  const ribbonHistory: THREE.Vector3[] = Array.from(
    { length: RIBBON_SAMPLES },
    () => new THREE.Vector3(-12, -4, -40)
  );
  let ribbonInitialized = false;
  let ribbonValidCount = 0;
  let ribbonSampleAccum = 0;
  let ribbonFadeTimer = 0;
  let lastHeroVisible = false;

  const ribbonPositions = new Float32Array(RIBBON_SAMPLES * 2 * 3);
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
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      ribbonIndices.push(a, b, c, b, d, c);
    }
  }

  const ribbonGeo = new THREE.BufferGeometry();
  const ribbonPosAttr = new THREE.BufferAttribute(ribbonPositions, 3);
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
  const rAlong = uv().x; // 0 at star head -> 1 at tail end
  const rAcross = abs(uv().y.sub(0.5)).mul(2.0); // 0 at ribbon spine -> 1 at edge
  const rCore = exp(rAcross.mul(rAcross).mul(-11.0));
  const rHalo = exp(rAcross.mul(rAcross).mul(-2.6)).mul(0.46);
  const rShimmer = sin(rAlong.mul(22.0).sub(uStageTime.mul(10.0))).mul(0.14).add(0.92);
  const rLengthFade = smoothstep(float(0.0), float(0.055), rAlong)
    .mul(pow(float(1.0).sub(rAlong), float(1.48)));
  const rRgb = mix(vec3(1.0, 0.97, 0.86), vec3(1.0, 0.78, 0.40), smoothstep(float(0.0), float(0.75), rAlong))
    .mul(rCore.mul(1.55).add(rHalo.mul(0.85)))
    .mul(rShimmer);
  const rAlpha = rCore.add(rHalo).mul(rLengthFade).mul(uRibbonOpacity);
  ribbonMat.colorNode = vec4(rRgb.mul(uRibbonOpacity), rAlpha);

  const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbonMesh.frustumCulled = false;
  ribbonMesh.visible = false;
  group.add(ribbonMesh);
  disposables.push(ribbonGeo, ribbonMat);

  // =========================================================================
  // 6. Pooled Drifting Stardust Wake + 4 Snow-Bounce Gold Sparks (Zero-GC Instanced Sprite)
  // =========================================================================
  const SPARK_POOL_SIZE = 140;
  const sparkPool: SparkParticle[] = Array.from({ length: SPARK_POOL_SIZE }, () => ({
    alive: false,
    age: 0,
    life: 1,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    gravity: 0,
    size: 0.1,
    warmth: 0.5,
  }));
  let sparkCursor = 0;
  let wakeEmitAccum = 0;
  let sparkSeed = 918273;
  const nextSparkRand = (): number => {
    sparkSeed = (sparkSeed * 1664525 + 1013904223) >>> 0;
    return sparkSeed / 0x100000000;
  };

  const spawnSpark = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    gravity: number,
    size: number,
    life: number,
    warmth: number
  ): void => {
    const p = sparkPool[sparkCursor];
    sparkCursor = (sparkCursor + 1) % SPARK_POOL_SIZE;
    p.alive = true;
    p.age = 0;
    p.life = life;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.gravity = gravity;
    p.size = size;
    p.warmth = warmth;
  };

  const sparkPosData = new Float32Array(SPARK_POOL_SIZE * 4);
  const sparkColData = new Float32Array(SPARK_POOL_SIZE * 4);
  const sparkPosAttr = new THREE.InstancedBufferAttribute(sparkPosData, 4);
  const sparkColAttr = new THREE.InstancedBufferAttribute(sparkColData, 4);
  sparkPosAttr.setUsage(THREE.DynamicDrawUsage);
  sparkColAttr.setUsage(THREE.DynamicDrawUsage);

  const sPosNode = attribute('sparkPos', 'vec4');
  const sColNode = attribute('sparkCol', 'vec4');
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
  const spCross = exp(abs(spUv.y).mul(-18.0)).mul(exp(abs(spUv.x).mul(-5.0))).mul(0.55)
    .add(exp(abs(spUv.x).mul(-18.0)).mul(exp(abs(spUv.y).mul(-5.0))).mul(0.55));
  const spMask = spCore.add(spCross).mul(float(1.0).sub(smoothstep(float(0.65), float(1.0), spR)));
  sparkMat.colorNode = vec4(sColNode.rgb.mul(sColNode.a), spMask.mul(sColNode.a));

  const sparkSprite = new THREE.Sprite(sparkMat);
  sparkSprite.geometry = sparkSprite.geometry.clone();
  sparkSprite.geometry.setAttribute('sparkPos', sparkPosAttr);
  sparkSprite.geometry.setAttribute('sparkCol', sparkColAttr);
  sparkSprite.count = SPARK_POOL_SIZE;
  sparkSprite.frustumCulled = false;
  sparkSprite.visible = false;
  group.add(sparkSprite);
  disposables.push(sparkSprite.geometry, sparkMat);

  const triggeredRipples = Array<boolean>(OPENING_IMPACT_COUNT).fill(false);
  let triggeredFinaleBurst = false;

  // =========================================================================
  // 7. 4 Eternal Climbing Faceted Crystal Mini-Stars + Champagne Fairy Tails
  // =========================================================================
  const CLIMB_COUNT = 4;
  // The comet tail is one instanced sprite (4 stars x 48 dots) laid out at a constant
  // world-space arc length, so it reads as a continuous tapering streak all the way up the
  // spiral instead of a dashed line whose gaps widen toward the wide base.
  const CLIMB_TAIL_LEN = 48;
  const TAIL_HEAD_SIZE = 0.24;
  const TAIL_SPACING_RATIO = 0.25;
  const TAIL_INSTANCE_COUNT = CLIMB_COUNT * CLIMB_TAIL_LEN;
  const tailSize = new Float32Array(CLIMB_TAIL_LEN);
  const tailFade = new Float32Array(CLIMB_TAIL_LEN);
  for (let j = 0; j < CLIMB_TAIL_LEN; j++) {
    const frac = (j + 1) / (CLIMB_TAIL_LEN + 1);
    tailSize[j] = TAIL_HEAD_SIZE * (1 - frac * 0.66);
    tailFade[j] = Math.pow(1 - frac, 1.5);
  }

  const climbGemGeo = createFacetedStarGeometry(4, 0.135, 0.052, 0.068);
  const uClimbGemOpacity = uniform(1.0);
  const climbGemMat = createClearCrystalStarMaterial(uClimbGemOpacity);
  disposables.push(climbGemGeo, climbGemMat);

  const tailPosData = new Float32Array(TAIL_INSTANCE_COUNT * 4);
  const tailColData = new Float32Array(TAIL_INSTANCE_COUNT * 4);
  const tailPoint = { x: 0, y: 0, z: 0 };
  const tailPosAttr = new THREE.InstancedBufferAttribute(tailPosData, 4);
  const tailColAttr = new THREE.InstancedBufferAttribute(tailColData, 4);
  tailPosAttr.setUsage(THREE.DynamicDrawUsage);
  tailColAttr.setUsage(THREE.DynamicDrawUsage);

  const tPosNode = attribute('tailPos', 'vec4');
  const tColNode = attribute('tailCol', 'vec4');
  const tailMat = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  tailMat.positionNode = tPosNode.xyz;
  tailMat.scaleNode = tPosNode.w;
  const tUv = uv().sub(vec2(0.5, 0.5)).mul(2.0);
  const tR = length(tUv);
  const tMask = exp(tR.mul(tR).mul(-10.5)).mul(float(1.0).sub(smoothstep(float(0.65), float(1.0), tR)));
  const tailTint = new THREE.Color(0xffe0a0);
  tailMat.colorNode = vec4(
    vec3(tailTint.r, tailTint.g, tailTint.b).mul(1.25).mul(tColNode.a),
    tMask.mul(tColNode.a)
  );

  const tailSprite = new THREE.Sprite(tailMat);
  tailSprite.geometry = tailSprite.geometry.clone();
  tailSprite.geometry.setAttribute('tailPos', tailPosAttr);
  tailSprite.geometry.setAttribute('tailCol', tailColAttr);
  tailSprite.count = TAIL_INSTANCE_COUNT;
  tailSprite.frustumCulled = false;
  tailSprite.visible = false;
  group.add(tailSprite);
  disposables.push(tailSprite.geometry, tailMat);

  const climbingStarRig = Array.from({ length: CLIMB_COUNT }, (_, idx) => {
    const uAlpha = uniform(0.0);
    const starColor = idx % 2 === 0 ? 0xfff8ea : 0xffe4b0;
    const glintMat = createCrispStarGlintMaterial(starColor, 1.45, uAlpha);
    disposables.push(glintMat);

    const headGroup = new THREE.Group();
    const gem = new THREE.Mesh(climbGemGeo, climbGemMat);
    const glint = new THREE.Sprite(glintMat);
    glint.scale.set(0.66, 0.66, 1);
    headGroup.add(gem, glint);
    headGroup.visible = false;
    group.add(headGroup);

    return { headGroup, gem, uAlpha };
  });

  // Pre-allocated scratch vectors for ribbon & flight orientation (zero per-frame allocations)
  const prevHeroPos = new THREE.Vector3();
  const currHeroPos = new THREE.Vector3();
  const heroVelVec = new THREE.Vector3();
  const camLocalPos = new THREE.Vector3();
  const tangentVec = new THREE.Vector3();
  const viewVec = new THREE.Vector3();
  const sideVec = new THREE.Vector3();
  const prevSideVec = new THREE.Vector3(1, 0, 0);
  const heroParentOrientation = new THREE.Quaternion();
  const heroViewOrientation = new THREE.Quaternion();

  let formedVisibility = 1;

  const updateRibbonGeometry = (camera: THREE.Camera, activeCount: number): void => {
    group.worldToLocal(camera.getWorldPosition(camLocalPos));
    let hasPrevSide = false;

    for (let i = 0; i < RIBBON_SAMPLES; i++) {
      const idx = Math.min(i, Math.max(0, activeCount - 1));
      const p = ribbonHistory[idx];

      if (idx === 0 && activeCount > 2) {
        tangentVec.subVectors(ribbonHistory[0], ribbonHistory[2]);
      } else if (idx === 0 && activeCount > 1) {
        tangentVec.subVectors(ribbonHistory[0], ribbonHistory[1]);
      } else if (idx > 0 && idx < activeCount - 1) {
        tangentVec.subVectors(ribbonHistory[idx - 1], ribbonHistory[idx + 1]);
      } else if (idx > 0) {
        tangentVec.subVectors(ribbonHistory[idx - 1], ribbonHistory[idx]);
      } else {
        tangentVec.set(0, 1, 0);
      }

      if (tangentVec.lengthSq() < 1e-8) {
        tangentVec.set(0, 1, 0);
      } else {
        tangentVec.normalize();
      }

      viewVec.subVectors(camLocalPos, p);
      if (viewVec.lengthSq() < 1e-6) {
        viewVec.set(0, 0, 1);
      } else {
        viewVec.normalize();
      }

      sideVec.crossVectors(tangentVec, viewVec);
      if (sideVec.lengthSq() < 1e-4) {
        if (hasPrevSide) {
          sideVec.copy(prevSideVec);
        } else {
          sideVec.set(1, 0, 0);
        }
      } else {
        sideVec.normalize();
        // Enforce sign continuity across adjacent spine segments to eliminate 180° bowtie twists!
        if (hasPrevSide && sideVec.dot(prevSideVec) < 0) {
          sideVec.negate();
        }
      }
      prevSideVec.copy(sideVec);
      hasPrevSide = true;

      const frac = i / (RIBBON_SAMPLES - 1);
      const halfWidth = (0.165 * Math.pow(1 - frac, 1.12) + 0.008) * (i < activeCount ? 1 : 0);

      const base = i * 6;
      ribbonPositions[base] = p.x + sideVec.x * halfWidth;
      ribbonPositions[base + 1] = p.y + sideVec.y * halfWidth;
      ribbonPositions[base + 2] = p.z + sideVec.z * halfWidth;
      ribbonPositions[base + 3] = p.x - sideVec.x * halfWidth;
      ribbonPositions[base + 4] = p.y - sideVec.y * halfWidth;
      ribbonPositions[base + 5] = p.z - sideVec.z * halfWidth;
    }

    ribbonPosAttr.needsUpdate = true;
  };

  const update = (
    dt: number,
    elapsed: number,
    mode: TreeMode,
    opening: OpeningFrameState,
    beat: number,
    camera: THREE.Camera,
    palmWave = -1,
    arrivalProgress = -1,
    heroSpinBoost = 0,
    summonGlow = 0
  ): void => {
    const safeDt = Math.max(0.0001, Math.min(dt, 0.05));
    uStageTime.value = elapsed;

    const targetFormedVis = mode === 'FORMED' ? 1 : 0;
    formedVisibility += (targetFormedVis - formedVisibility) * (1 - Math.exp(-3.8 * safeDt));

    // 1. Reveal the trunk as the tree grows (stay hidden while waiting to unbox).
    uTrunkGlow.value = opening.snowGlow;
    const trunkScale =
      opening.phase === 'waiting' ? 0 : Math.min(1, opening.treeGrowth * 2.2) * formedVisibility;
    trunkMesh.visible = trunkScale > 0.02;
    if (trunkMesh.visible) {
      trunkMesh.scale.set(trunkScale, trunkScale, trunkScale);
    }

    // 2. Petite Couture 3D Ground Gifts + Snow Contact Shadows
    for (let i = 0; i < giftMeshes.length; i++) {
      const { mesh, shadow, spec } = giftMeshes[i];
      const staggeredPop = Math.max(
        0,
        Math.min(1.12, (opening.giftPopScale - spec.delay * 0.45) / (1 - spec.delay * 0.45))
      );
      const finalScale = staggeredPop * formedVisibility;
      if (finalScale < 0.015) {
        mesh.visible = false;
        if (shadow) shadow.visible = false;
      } else {
        mesh.visible = true;
        const beatLift = 1 + beat * 0.028;
        mesh.scale.set(finalScale, finalScale * beatLift, finalScale);
        if (shadow) {
          shadow.visible = true;
          shadow.scale.set(spec.w * 1.55 * finalScale, 1, spec.d * 1.55 * finalScale);
        }
      }
    }

    // 3. Elevated Warm-Gold 4-Point Fairy-Light Topper + 3D Crystal Star Core
    const apexReveal =
      opening.phase === 'idle'
        ? 1
        : opening.phase === 'finale'
          ? Math.min(1, opening.giftPopScale * 1.35)
          : opening.treeGrowth > 0.92
            ? (opening.treeGrowth - 0.92) / 0.08
            : 0;
    const starVis = apexReveal * formedVisibility;
    if (starVis < 0.02) {
      apexStarGroup.visible = false;
    } else {
      apexStarGroup.visible = true;
      const starPulse = 1 + beat * 0.02 + opening.apexFlash * 0.045 + summonGlow * 0.09;
      apexStarGroup.scale.setScalar(starVis * starPulse);
      group.worldToLocal(camera.getWorldPosition(cameraLocal));
      apexStarGroup.rotation.y = Math.atan2(cameraLocal.x, cameraLocal.z) + Math.sin(elapsed * 0.78) * 0.14;
      // Gentle crystalline counter-shimmer on the inner 3D faceted diamond core
      topperCorePivot.rotation.y = Math.sin(elapsed * 1.15) * 0.26;
      topperEdgeMat.opacity = (0.48 + beat * 0.12 + opening.apexFlash * 0.25) * starVis;

      const palmFlash = Math.exp(-((palmWave - 1.03) ** 2) * 74);
      uTopperOpacity.value = (0.68 + beat * 0.08 + opening.apexFlash * 0.18 + palmFlash * 0.24) * starVis;
      uTopperCoreOpacity.value = (0.86 + beat * 0.1 + opening.apexFlash * 0.22 + palmFlash * 0.3) * starVis;
      uApexGlintOpacity.value =
        (0.64 + beat * 0.14 + opening.apexFlash * 0.32 + palmFlash * 0.45 + summonGlow * 0.36) * starVis;
    }

    // 4. Persistent Golden Spiral Track
    uSpiralTime.value = elapsed;
    uPalmWave.value = palmWave;
    uSpiralReveal.value = opening.spiralReveal;
    uSpiralOpacity.value = formedVisibility * (0.82 + beat * 0.3);
    spiralMesh.visible = opening.spiralReveal > 0.005 && formedVisibility > 0.02;

    // 5. Sculpted 3D Crystal-Gold Hero Star + Time-Sampled Silky Comet Ribbon
    const summon = opening.summonStar;
    const heroShouldShow = (opening.heroVisible || summon !== null) && formedVisibility > 0.2;
    const heroSource = summon ? summon.pos : opening.heroPos;
    currHeroPos.set(heroSource.x, heroSource.y, heroSource.z);

    if (heroShouldShow) {
      if (!ribbonInitialized) {
        ribbonInitialized = true;
        ribbonValidCount = 1;
        ribbonSampleAccum = 0;
        prevHeroPos.copy(currHeroPos);
        for (const v of ribbonHistory) v.copy(currHeroPos);
      } else {
        heroVelVec.subVectors(currHeroPos, prevHeroPos).divideScalar(safeDt);

        // Fixed-interval time sampling with linear sub-frame interpolation so even 25–30fps frames
        // never stack duplicate vertices or produce sawtooth notches behind the star head!
        ribbonSampleAccum += safeDt;
        const steps = Math.floor(ribbonSampleAccum / RIBBON_SAMPLE_DT);
        if (steps > 0) {
          ribbonSampleAccum -= steps * RIBBON_SAMPLE_DT;
          const clampedSteps = Math.min(steps, RIBBON_SAMPLES - 1);
          for (let s = 1; s <= clampedSteps; s++) {
            ribbonValidCount = Math.min(RIBBON_SAMPLES, ribbonValidCount + 1);
            for (let i = RIBBON_SAMPLES - 1; i > 0; i--) {
              ribbonHistory[i].copy(ribbonHistory[i - 1]);
            }
            const frac = s / clampedSteps;
            ribbonHistory[0].lerpVectors(prevHeroPos, currHeroPos, frac);
          }
        }
        // Always pin head vertex tightly to exact current hero position
        ribbonHistory[0].copy(currHeroPos);
        prevHeroPos.copy(currHeroPos);
      }

      heroGroup.visible = true;
      heroGroup.position.copy(currHeroPos);

      // Face smoothly toward camera while banking & tumbling gracefully with velocity so crystal facets sparkle!
      group.getWorldQuaternion(heroParentOrientation);
      camera.getWorldQuaternion(heroViewOrientation);
      heroGroup.quaternion.copy(heroParentOrientation.invert()).multiply(heroViewOrientation);
      const bankTilt = THREE.MathUtils.clamp(-heroVelVec.x * 0.045, -0.36, 0.36);
      const pitchTilt = THREE.MathUtils.clamp(heroVelVec.y * 0.032, -0.26, 0.26);
      heroStarMesh.rotation.y = Math.sin(elapsed * 3.1) * 0.42 + bankTilt * 0.6 + heroSpinBoost * 0.45;
      heroStarMesh.rotation.x = Math.cos(elapsed * 2.2) * 0.22 + pitchTilt;
      heroStarMesh.rotation.z = elapsed * 0.85 + bankTilt + heroSpinBoost * 0.55;

      const scaleIn =
        arrivalProgress < 0 ? 1 : 0.56 + 0.44 * THREE.MathUtils.smoothstep(arrivalProgress, 0, 0.22);
      // The summon star reuses the hero crystal star at ~85% size so it reads as a brighter,
      // more precious wishing star without adding new geometry.
      const summonScale = summon ? 0.85 : 1;
      const flareScale = scaleIn * summonScale * (1.0 + opening.apexFlash * 0.65);
      heroGroup.scale.setScalar(flareScale);
      uHeroPulse.value = opening.apexFlash + beat * 0.22;
      uHeroOpacity.value =
        formedVisibility * (0.72 + opening.apexFlash * 0.35) * (summon ? Math.min(1, summon.intensity) : 1);

      ribbonFadeTimer = 0.42;
      ribbonMesh.visible = ribbonValidCount >= 2;
      uRibbonOpacity.value = formedVisibility * (0.92 + opening.apexFlash * 0.25);
      if (ribbonMesh.visible) {
        updateRibbonGeometry(camera, ribbonValidCount);
      }

      // Shed continuous twinkling warm-gold stardust wake behind the flying hero star
      const speed = heroVelVec.length();
      const emitRate = arrivalProgress >= 0 ? 64 : 46;
      wakeEmitAccum += safeDt * emitRate;
      while (wakeEmitAccum >= 1) {
        wakeEmitAccum -= 1;
        const spread = arrivalProgress >= 0 ? 0.16 : 0.12;
        spawnSpark(
          currHeroPos.x + (nextSparkRand() - 0.5) * spread,
          currHeroPos.y + (nextSparkRand() - 0.5) * spread,
          currHeroPos.z + (nextSparkRand() - 0.5) * spread,
          (nextSparkRand() - 0.5) * 0.65 - heroVelVec.x * 0.06,
          0.18 + nextSparkRand() * 0.55 - heroVelVec.y * 0.04,
          (nextSparkRand() - 0.5) * 0.65 - heroVelVec.z * 0.06,
          -0.35,
          (0.08 + nextSparkRand() * 0.11) * (speed > 4 ? 1.15 : 0.95),
          0.45 + nextSparkRand() * 0.55,
          nextSparkRand()
        );
      }
      lastHeroVisible = true;
    } else {
      heroGroup.visible = false;
      // Gracefully dissolve the comet ribbon over 0.42s after crowning the tree!
      if (lastHeroVisible || ribbonFadeTimer > 0) {
        lastHeroVisible = false;
        ribbonFadeTimer = Math.max(0, ribbonFadeTimer - safeDt);
        if (ribbonFadeTimer > 0 && ribbonValidCount >= 2) {
          ribbonMesh.visible = true;
          uRibbonOpacity.value = (ribbonFadeTimer / 0.42) * formedVisibility * 0.85;
          updateRibbonGeometry(camera, ribbonValidCount);
        } else {
          ribbonMesh.visible = false;
          ribbonInitialized = false;
          ribbonValidCount = 0;
        }
      }
    }

    // 6. Trigger Golden Snow-Bounce Spark Bursts (4 touchdowns) & Apex Crown Burst!
    for (let i = 0; i < opening.ripples.length; i++) {
      const r = opening.ripples[i];
      if (!triggeredRipples[i] && r.progress >= 0 && r.progress < 0.25) {
        triggeredRipples[i] = true;
        const burstCount = 20;
        for (let k = 0; k < burstCount; k++) {
          const ang = (k / burstCount) * Math.PI * 2 + (nextSparkRand() - 0.5) * 0.32;
          const horiz = 0.85 + nextSparkRand() * 2.15;
          const up = 1.65 + nextSparkRand() * 2.35;
          spawnSpark(
            r.x + Math.cos(ang) * 0.08,
            SNOW_SURFACE_Y + 0.09,
            r.z + Math.sin(ang) * 0.08,
            Math.cos(ang) * horiz,
            up,
            Math.sin(ang) * horiz,
            -5.2,
            0.10 + nextSparkRand() * 0.13,
            0.55 + nextSparkRand() * 0.48,
            0.35 + nextSparkRand() * 0.65
          );
        }
      }
    }

    if (!triggeredFinaleBurst && opening.phase === 'finale') {
      triggeredFinaleBurst = true;
      for (let k = 0; k < 28; k++) {
        const theta = nextSparkRand() * Math.PI * 2;
        const phi = (nextSparkRand() - 0.42) * Math.PI * 0.85;
        const spd = 1.1 + nextSparkRand() * 2.2;
        spawnSpark(
          apex.x,
          apex.y,
          apex.z,
          Math.cos(theta) * Math.cos(phi) * spd,
          Math.sin(phi) * spd + 0.5,
          Math.sin(theta) * Math.cos(phi) * spd,
          -1.8,
          0.11 + nextSparkRand() * 0.14,
          0.65 + nextSparkRand() * 0.55,
          nextSparkRand()
        );
      }
    }

    // Advance pooled sparks in place (zero per-frame allocations)
    let activeSparks = 0;
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      const p = sparkPool[i];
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
      p.vy += p.gravity * safeDt;
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.z += p.vz * safeDt;
      // Gentle floor bounce clamp on snow surface
      if (p.y < SNOW_SURFACE_Y + 0.03) {
        p.y = SNOW_SURFACE_Y + 0.03;
        p.vy = Math.abs(p.vy) * 0.25;
        p.vx *= 0.65;
        p.vz *= 0.65;
      }

      const lifeU = p.age / p.life;
      const alpha = Math.sin(Math.min(1, lifeU * 5) * (Math.PI / 2)) * Math.pow(1 - lifeU, 1.35);
      const twinkle = 0.72 + 0.28 * Math.sin(elapsed * 18 + i * 2.7);

      sparkPosData[o] = p.x;
      sparkPosData[o + 1] = p.y;
      sparkPosData[o + 2] = p.z;
      sparkPosData[o + 3] = p.size * (1 - lifeU * 0.45);

      // Warm champagne-white to glowing amber-gold tint
      sparkColData[o] = 1.45;
      sparkColData[o + 1] = 1.12 + p.warmth * 0.28;
      sparkColData[o + 2] = 0.62 + p.warmth * 0.52;
      sparkColData[o + 3] = alpha * twinkle * formedVisibility;
      activeSparks++;
    }
    sparkSprite.visible = activeSparks > 0;
    if (activeSparks > 0 || sparkPosAttr.count > 0) {
      sparkPosAttr.needsUpdate = true;
      sparkColAttr.needsUpdate = true;
    }

    // 7. 4 Eternal Climbing Faceted Crystal Mini-Stars along the Persistent Spiral Track
    const showClimbers = opening.climbingStars.length > 0 && formedVisibility > 0.05;
    uClimbGemOpacity.value = formedVisibility;
    let tailVisible = false;
    for (let i = 0; i < CLIMB_COUNT; i++) {
      const rig = climbingStarRig[i];
      const state = opening.climbingStars[i];
      const base = i * CLIMB_TAIL_LEN * 4;
      if (!showClimbers || !state) {
        rig.headGroup.visible = false;
        for (let j = 0; j < CLIMB_TAIL_LEN; j++) tailColData[base + j * 4 + 3] = 0;
        continue;
      }

      rig.headGroup.visible = true;
      rig.headGroup.position.set(state.pos.x, state.pos.y, state.pos.z);
      rig.gem.rotation.y = elapsed * 3.0 + i;
      rig.gem.rotation.x = elapsed * 1.9 + i;
      const headScale = (0.85 + beat * 0.14) * (0.74 + Math.min(1, state.intensity) * 0.35);
      rig.headGroup.scale.setScalar(headScale);
      rig.uAlpha.value = Math.min(1.25, state.intensity) * formedVisibility;

      // Walk back along the spiral by a fixed world-space arc length per dot, scaled by the
      // dot's own size so neighbouring dots always overlap into one continuous streak.
      const tailAlpha = Math.min(1, state.intensity) * formedVisibility * 0.8;
      let s = state.t;
      for (let j = 0; j < CLIMB_TAIL_LEN; j++) {
        const o = base + j * 4;
        s -= (tailSize[j] * TAIL_SPACING_RATIO) / evaluateSpiralSpeed(s);
        if (s < 0 || tailAlpha <= 0) {
          tailColData[o + 3] = 0;
          tailPosData[o + 3] = 0;
          continue;
        }
        writeSpiralPoint(s, tailPoint);
        tailPosData[o] = tailPoint.x;
        tailPosData[o + 1] = tailPoint.y;
        tailPosData[o + 2] = tailPoint.z;
        tailPosData[o + 3] = tailSize[j];
        tailColData[o + 3] = tailFade[j] * tailAlpha;
        tailVisible = true;
      }
    }
    tailSprite.visible = tailVisible;
    if (tailVisible) {
      tailPosAttr.needsUpdate = true;
      tailColAttr.needsUpdate = true;
    }
  };

  const resetOpeningTrail = (): void => {
    ribbonInitialized = false;
    ribbonValidCount = 0;
    ribbonSampleAccum = 0;
    ribbonFadeTimer = 0;
    lastHeroVisible = false;
    ribbonMesh.visible = false;
    triggeredRipples.fill(false);
    triggeredFinaleBurst = false;
    wakeEmitAccum = 0;
    for (const p of sparkPool) p.alive = false;
    sparkSprite.visible = false;
  };

  const dispose = (): void => {
    for (const d of disposables) d.dispose();
    apexGlintSprite.geometry.dispose();
    heroGlint.geometry.dispose();
  };

  const triggerStarBurst = (x: number, y: number, z: number, count = 36): void => {
    for (let k = 0; k < count; k++) {
      const ang = (k / count) * Math.PI * 2 + (nextSparkRand() - 0.5) * 0.35;
      const horiz = 0.75 + nextSparkRand() * 2.4;
      const up = 2.1 + nextSparkRand() * 3.2;
      spawnSpark(
        x + (nextSparkRand() - 0.5) * 0.35,
        y + 0.68 + nextSparkRand() * 0.22,
        z + (nextSparkRand() - 0.5) * 0.35,
        Math.cos(ang) * horiz,
        up,
        Math.sin(ang) * horiz,
        -4.2,
        0.11 + nextSparkRand() * 0.14,
        0.65 + nextSparkRand() * 0.62,
        0.35 + nextSparkRand() * 0.65
      );
    }
  };

  return {
    group,
    resetOpeningTrail,
    triggerStarBurst,
    update,
    dispose,
  };
}
