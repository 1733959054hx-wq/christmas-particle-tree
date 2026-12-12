import * as THREE from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  color,
  distance,
  exp,
  float,
  fract,
  length,
  mix,
  mx_noise_float,
  positionWorld,
  sin,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { OPENING_IMPACT_COUNT, SNOW_SURFACE_Y, type OpeningFrameState } from '../core/openingChoreography';
import type { ForestTheme } from '../core/forestTheme';
import { createSnowLighting, createWoodlandTerrain, vergeVisibility, woodlandHeight } from './woodlandTerrain';
import { createSeededRandom } from './treeGeometry';

interface CottagePlacement {
  x: number;
  z: number;
  style: number; // 0..7 index into 4x2 cottages-atlas.png
  size: number;
  hasSmoke?: boolean;
}

/**
 * 20 perspective-converging photorealistic 3D Y-billboard cottages (all 8 styles)
 * lining BOTH curbs of a winding Alpine Christmas village lane receding into the mountain pass (-Z)
 * and continuing smoothly behind (+Z) for 360° exploration. All r >= 21.6 (outside camera maxDistance 20.6).
 */
const VILLAGE_COTTAGES: readonly CottagePlacement[] = [
  // Left roadside receding into -Z (all r >= 29.2, safely outside camera maxDistance 28.5)
  { x: -25.2, z: -14.8, style: 0, size: 14.4, hasSmoke: true },
  { x: -18.8, z: -27.2, style: 2, size: 12.4, hasSmoke: true },
  { x: -12.8, z: -40.5, style: 5, size: 10.4, hasSmoke: true },
  { x: -8.2, z: -53.5, style: 3, size: 8.4 },
  { x: -4.8, z: -66.0, style: 6, size: 6.4 },

  // Right roadside receding into -Z (kept slightly lower so upper-right blessing text floats in starry sky 留白)
  { x: 25.4, z: -14.2, style: 1, size: 12.2, hasSmoke: true },
  { x: 18.2, z: -26.4, style: 7, size: 11.0, hasSmoke: true },
  { x: 12.6, z: -39.6, style: 4, size: 9.4, hasSmoke: true },
  { x: 8.4, z: -52.8, style: 2, size: 7.6 },
  { x: 4.6, z: -65.2, style: 0, size: 6.0 },

  // Flanks & reverse +Z village street (all r >= 29.5)
  { x: -30.4, z: 3.2, style: 6, size: 13.6 },
  { x: 30.4, z: 3.6, style: 4, size: 13.4 },
  { x: -28.6, z: 18.8, style: 7, size: 13.0, hasSmoke: true },
  { x: 28.4, z: 19.2, style: 1, size: 12.8, hasSmoke: true },
  { x: -20.5, z: 31.8, style: 3, size: 11.8 },
  { x: -12.6, z: 44.5, style: 5, size: 10.0 },
  { x: -6.8, z: 57.0, style: 0, size: 8.2 },
  { x: 20.2, z: 32.0, style: 2, size: 11.6 },
  { x: 12.2, z: 44.8, style: 6, size: 9.8 },
  { x: 6.6, z: 57.5, style: 4, size: 7.8 },
];

/** 14 slim metallic vintage streetlamps stepping progressively along BOTH curbs of the winding village lane */
const STREETLAMPS: ReadonlyArray<{ x: number; z: number; scale: number }> = [
  // Near-left & near-right roadside (inside minDistance 15.5)
  { x: -10.2, z: -2.5, scale: 1.0 },
  { x: 10.8, z: -2.2, scale: 1.0 },
  // Left curb receding into -Z (all r >= 29.5)
  { x: -15.4, z: -25.4, scale: 1.06 },
  { x: -10.0, z: -38.8, scale: 0.98 },
  { x: -6.4, z: -51.5, scale: 0.9 },
  { x: -3.6, z: -63.0, scale: 0.84 },
  // Right curb receding into -Z
  { x: 15.2, z: -25.2, scale: 1.06 },
  { x: 10.0, z: -38.5, scale: 0.98 },
  { x: 6.4, z: -51.2, scale: 0.9 },
  { x: 3.6, z: -62.8, scale: 0.84 },
  // Reverse +Z curb receding
  { x: -15.8, z: 27.6, scale: 1.04 },
  { x: 15.8, z: 27.6, scale: 1.04 },
  { x: -9.8, z: 42.0, scale: 0.94 },
  { x: 9.8, z: 42.0, scale: 0.94 },
];

/**
 * True 3D 360° Winding Alpine Christmas Village Street:
 * - Atmospheric 360° Alpine mountain ring peeking over the far valley pass (`alpine-mountains.png`)
 * - 20 perspective-converging roadside cottages (`cottages-atlas.png`) along an S-curving snow lane
 * - 14 slim metallic vintage streetlamps stepping down both curbs of the village road
 * - Lengthwise snow-dusted rustic split-rail wooden fences running parallel to the road
 * - Foreground framing spruces + dense 360° hillside spruce forest (`foreground-spruce.png`)
 */
const PLATE_ASPECT = 16 / 9;
const PLATE_ZOOM = 1.025;

const VILLAGE_GLOW_SPOTS: ReadonlyArray<{ u: number; v: number; size: number; phase: number }> = [
  { u: 0.275, v: 0.515, size: 0.085, phase: 0.0 },
  { u: 0.371, v: 0.525, size: 0.055, phase: 1.2 },
  { u: 0.398, v: 0.535, size: 0.045, phase: 2.4 },
  { u: 0.545, v: 0.522, size: 0.045, phase: 3.1 },
  { u: 0.602, v: 0.525, size: 0.058, phase: 4.3 },
  { u: 0.145, v: 0.525, size: 0.09, phase: 0.8 },
  { u: 0.688, v: 0.56, size: 0.09, phase: 2.1 },
  { u: 0.858, v: 0.56, size: 0.105, phase: 5.0 },
];

const CHIMNEY_SPOTS_2D: ReadonlyArray<{ u: number; v: number; scale: number }> = [
  { u: 0.118, v: 0.365, scale: 1.0 },
  { u: 0.305, v: 0.432, scale: 0.72 },
  { u: 0.72, v: 0.44, scale: 0.82 },
  { u: 0.908, v: 0.405, scale: 0.95 },
];

export function createArrivalForest(theme: ForestTheme, lowSpec: boolean) {
  const group = new THREE.Group();
  const village3dGroup = new THREE.Group();
  const village2dGroup = new THREE.Group();
  group.add(village3dGroup, village2dGroup);

  let activeTheme: ForestTheme = theme;
  village3dGroup.visible = activeTheme === 'moonlit-clearing';
  village2dGroup.visible = activeTheme === 'woodland-cabin';

  const snowLight = createSnowLighting();
  const terrain = createWoodlandTerrain(snowLight.map);
  village3dGroup.add(terrain.mesh);

  const uNearStar = uniform(1);
  const uTime = uniform(0);
  const uWorldAwake = uniform(0);
  const uWaveRadius = uniform(0);
  const uHeroWorld = uniform(new THREE.Vector3(-0.48, -3.5, 6.2));
  const random = createSeededRandom(41426);
  const loader = new THREE.TextureLoader();
  const baseUrl = import.meta.env.BASE_URL;
  const disposables: Array<{ dispose: () => void }> = [];

  // =========================================================================
  // 1. 360° Atmospheric Alpine Mountain Ring (peeking over the valley pass)
  // =========================================================================
  const mountainTex = loader.load(`${baseUrl}scenes/alpine-mountains.png`);
  mountainTex.colorSpace = THREE.SRGBColorSpace;
  mountainTex.wrapS = THREE.MirroredRepeatWrapping;
  mountainTex.wrapT = THREE.ClampToEdgeWrapping;
  mountainTex.minFilter = THREE.LinearFilter;
  mountainTex.magFilter = THREE.LinearFilter;
  disposables.push(mountainTex);

  const mountainGeo = new THREE.CylinderGeometry(124, 124, 36, 64, 1, true);
  const mountainMat = new THREE.MeshBasicNodeMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
  });
  {
    const mUv = uv();
    const mTex = texture(mountainTex, vec2(mUv.x.mul(3).add(0.07), mUv.y));
    const bottomFade = smoothstep(0.12, 0.65, mUv.y);
    const mWave = smoothstep(75.0, 134.0, uWaveRadius);
    const mBright = mix(float(0.65), float(1.0), mWave.max(uWorldAwake.mul(0.45)).clamp(0.0, 1.0));
    const fogM = mix(color(0x243e61), color(0x456086), uWorldAwake);
    const hazedPeak = mix(mTex.rgb.mul(1.48).mul(mBright), fogM, 0.22);
    const mistTint = mix(fogM, hazedPeak, bottomFade);
    mountainMat.colorNode = vec4(mistTint, mTex.a);
  }
  const mountainRing = new THREE.Mesh(mountainGeo, mountainMat);
  mountainRing.position.set(0, SNOW_SURFACE_Y + 13.8, 0);
  mountainRing.renderOrder = -2;
  mountainRing.name = '360° Photorealistic Alpine Mountain Ring';
  village3dGroup.add(mountainRing);
  disposables.push(mountainGeo, mountainMat);

  // =========================================================================
  // 2. 20 Perspective-Converging Roadside 3D Y-Billboard Cottages
  // =========================================================================
  const cottageTex = loader.load(`${baseUrl}scenes/cottages-atlas.png`);
  cottageTex.colorSpace = THREE.SRGBColorSpace;
  cottageTex.minFilter = THREE.LinearMipmapLinearFilter;
  cottageTex.magFilter = THREE.LinearFilter;
  disposables.push(cottageTex);

  const cottageMat = new THREE.MeshBasicNodeMaterial({
    transparent: false,
    alphaTest: 0.16,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
  {
    const cUv = uv();
    const cTex = texture(cottageTex, cUv);
    const cellV = fract(cUv.y.mul(2.0));
    const pDist = positionWorld.xz.length();
    const wake = float(1).sub(smoothstep(uWaveRadius.sub(14), uWaveRadius.add(4), pDist));
    // Separate warm window panes from moonlit roofs in the atlas's linear colour space.
    const panes = smoothstep(0.08, 0.45, cTex.r.sub(cTex.b)).mul(smoothstep(0.12, 0.68, cTex.r));
    const roof = cTex.rgb.mul(vec3(0.28, 0.39, 0.58)).mul(wake.mul(0.55).add(0.45));
    const windowGlow = cTex.rgb.mul(vec3(1.85, 1.36, 0.86)).mul(wake.mul(0.65).add(0.35));
    const lit = mix(roof, windowGlow, panes);
    const base = float(1).sub(smoothstep(0.03, 0.135, cellV));
    const rooted = mix(lit, color(0x52698d).mul(wake.mul(0.5).add(0.5)), base.mul(0.75));
    const distFog = smoothstep(35, 102, distance(positionWorld, cameraPosition)).mul(0.76);
    const haze = mix(color(0x162945), color(0x2e496e), uWorldAwake);
    cottageMat.colorNode = vec4(mix(rooted, haze, distFog), cTex.a);
  }
  disposables.push(cottageMat);

  const poolGeo = new THREE.PlaneGeometry(1, 1);
  poolGeo.rotateX(-Math.PI / 2);
  disposables.push(poolGeo);

  const billboards: Array<{ mesh: THREE.Mesh; x: number; z: number }> = [];
  // Chimney tops in the local UVs of each cottage cutout.
  const chimneys = [
    [0.48, 0.78], [0.57, 0.66], [0.52, 0.70], [0.64, 0.68],
    [0.39, 0.66], [0.47, 0.66], [0.65, 0.59], [0.59, 0.68],
  ];
  const plumeGeo = new THREE.PlaneGeometry(1, 1);
  plumeGeo.translate(0, 0.5, 0);
  const plumeMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  {
    const height = uv().y;
    const time = uTime.mul(0.17);
    const swirl = mx_noise_float(vec2(positionWorld.x.mul(0.7), height.mul(3).sub(time)));
    const axis = uv().x.sub(0.5).sub(height.mul(0.2)).add(swirl.mul(height).mul(0.28));
    const across = axis.div(height.mul(0.23).add(0.035));
    const falloff = float(1).sub(smoothstep(0.02, 1, height));
    const density = exp(across.mul(across).mul(-2.2)).mul(falloff).mul(smoothstep(0, 0.09, height));
    plumeMat.colorNode = vec4(color(0x9ab6d8), density.mul(0.16).mul(uWorldAwake.mul(0.65).add(0.35)));
  }
  disposables.push(plumeGeo, plumeMat);

  for (const spec of VILLAGE_COTTAGES) {
    const gy = woodlandHeight(spec.x, spec.z);
    const col = spec.style % 4;
    const row = Math.floor(spec.style / 4);
    const geo = new THREE.PlaneGeometry(spec.size, spec.size);
    geo.translate(0, spec.size * 0.5, 0);
    const u0 = col * 0.25 + 0.002;
    const u1 = (col + 1) * 0.25 - 0.002;
    const vTop = 1.0 - row * 0.5 - 0.002;
    const vBot = 1.0 - (row + 1) * 0.5 + 0.002;
    const uvAttr = geo.attributes.uv;
    uvAttr.setXY(0, u0, vTop);
    uvAttr.setXY(1, u1, vTop);
    uvAttr.setXY(2, u0, vBot);
    uvAttr.setXY(3, u1, vBot);
    uvAttr.needsUpdate = true;
    disposables.push(geo);

    const mesh = new THREE.Mesh(geo, cottageMat);
    mesh.position.set(spec.x, gy - 0.34, spec.z);
    village3dGroup.add(mesh);
    billboards.push({ mesh, x: spec.x, z: spec.z });

    snowLight.shadow(spec.x, spec.z, spec.size * 0.7);
    snowLight.window(spec.x * 0.87, spec.z * 0.87, spec.size * 0.65);

    if (spec.hasSmoke) {
      const [u, v] = chimneys[spec.style];
      const plume = new THREE.Mesh(plumeGeo, plumeMat);
      plume.position.set((u - 0.5) * spec.size, v * spec.size, 0.03);
      plume.scale.set(spec.size * 0.32, spec.size * 0.39, 1);
      mesh.add(plume);
    }
  }

  // =========================================================================
  // 3. Roadside Framing Spruces + Dense 360° Valley Hillside Spruce Forest
  // =========================================================================
  const visibility = vergeVisibility();
  const spruceTex = loader.load(`${baseUrl}scenes/foreground-spruce.png`);
  spruceTex.colorSpace = THREE.SRGBColorSpace;
  spruceTex.minFilter = THREE.LinearMipmapLinearFilter;
  spruceTex.magFilter = THREE.LinearFilter;
  disposables.push(spruceTex);

  const spruceMat = new THREE.MeshBasicNodeMaterial({
    transparent: false,
    alphaTest: 0.44,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
  {
    const sTex = texture(spruceTex, uv());
    const pDist = positionWorld.xz.length();
    const sWave = float(1.0).sub(smoothstep(uWaveRadius.sub(14.0), uWaveRadius.add(4.0), pDist));
    const starNear = exp(distance(positionWorld, uHeroWorld).pow(2).mul(-0.008)).mul(uNearStar).mul(0.28);
    const sBright = mix(float(0.30), float(0.83), sWave.max(uWorldAwake.mul(0.22)).add(starNear).clamp(0.0, 1.0));
    const camDist = distance(positionWorld, cameraPosition);
    const distFog = smoothstep(28, 96, camDist).mul(0.91);
    const fogS = mix(color(0x142744), color(0x304d77), uWorldAwake);
    spruceMat.colorNode = vec4(mix(sTex.rgb.mul(sBright).mul(vec3(0.53, 0.66, 0.81)), fogS, distFog), sTex.a);
  }
  // Only the four saplings inside the orbit can pass in front of the hero.
  const vergeMat = spruceMat.clone();
  vergeMat.transparent = true;
  vergeMat.depthWrite = false;
  vergeMat.side = THREE.FrontSide;
  vergeMat.alphaTest = 0.01;
  vergeMat.opacityNode = visibility;
  disposables.push(spruceMat, vergeMat);

  const spruceGeo = new THREE.PlaneGeometry(0.75, 1.0);
  spruceGeo.translate(0, 0.5, 0);
  disposables.push(spruceGeo);

  const isClearForSpruce = (x: number, z: number): boolean => {
    const r = Math.hypot(x, z);
    // Keep camera orbit corridor (15.5..28.5) & central snow lane clear
    if (r < 29.6) return false;
    // Keep winding village road corridor open along BOTH -Z and +Z
    if (z > -74 && z < 64) {
      const roadClearHalfW = Math.max(5.4, 15.5 - Math.abs(z) * 0.14);
      if (Math.abs(x) < roadClearHalfW) return false;
    }
    // Keep distant center mountain-pass vista open so Alpine peaks show over the far lane
    if (z < -52 && Math.abs(x) < 10.5) return false;
    for (const c of VILLAGE_COTTAGES) {
      if (Math.hypot(x - c.x, z - c.z) < c.size * 0.38) return false;
    }
    for (const l of STREETLAMPS) {
      if (Math.hypot(x - l.x, z - l.z) < 2.0) return false;
    }
    return true;
  };

  const addSpruce = (x: number, z: number, height: number) => {
    const gy = woodlandHeight(x, z);
    const mesh = new THREE.Mesh(spruceGeo, Math.hypot(x, z) < 16 ? vergeMat : spruceMat);
    const flip = random() < 0.5 ? -1 : 1;
    const widthScale = height * (0.76 + random() * 0.39);
    // The spruce cutout has 10.8% transparent padding below its lowest branch.
    mesh.position.set(x, gy - height * 0.128, z);
    snowLight.shadow(x, z, height * 0.42);
    mesh.scale.set(widthScale * flip, height, 1);
    village3dGroup.add(mesh);
    billboards.push({ mesh, x, z });
  };

  // Stagger the low saplings on either side of the foreground fence.
  addSpruce(-10.2, 6.55, 6.4);
  addSpruce(-9.45, 5.1, 2.75);
  addSpruce(10.1, 6.2, 5.1);
  addSpruce(11.2, 7.85, 3.05);

  // Hero roadside/hillside spruces tucked right between cottages (outside r >= 29.6)
  for (const [hx, hz, hh] of [
    [-21.2, -21.8, 11.3],
    [-28.4, -20.2, 14.6],
    [-15.6, -34.2, 12.2],
    [-10.4, -47.2, 10.6],
    [21.6, -21.2, 8.2],
    [15.6, -33.8, 10.0],
    [10.8, -46.8, 9.2],
  ]) {
    addSpruce(hx, hz, hh);
  }

  // Dense 360° Valley Hillside Spruce Rings flanking the village street up to the Alpine peaks
  const rings = lowSpec
    ? [
        { rMin: 29.8, rMax: 48, count: 48, hMin: 9.8, hMax: 14.5 },
        { rMin: 49.0, rMax: 84, count: 56, hMin: 11.6, hMax: 18.0 },
      ]
    : [
        { rMin: 29.8, rMax: 44, count: 58, hMin: 10.0, hMax: 14.8 },
        { rMin: 45.0, rMax: 66, count: 60, hMin: 11.4, hMax: 16.8 },
        { rMin: 67.0, rMax: 88, count: 62, hMin: 12.6, hMax: 19.0 },
      ];

  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const a = ((i + 0.12 + random() * 0.76) / ring.count) * Math.PI * 2;
      const r = ring.rMin + random() * (ring.rMax - ring.rMin);
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      if (!isClearForSpruce(x, z)) continue;
      let h = (ring.hMin + random() * (ring.hMax - ring.hMin)) * (0.62 + random() * 0.38);
      if (x > 5 && z < -12 && r < 48) {
        h = Math.min(h, 7.2 + random() * 2.2);
      }
      addSpruce(x, z, h);
    }
  }

  // =========================================================================
  // 4. 14 Slim Metallic Vintage Wrought-Iron Streetlamps Along Both Curbs
  // =========================================================================
  const ironMat = new THREE.MeshStandardNodeMaterial({
    color: 0x16202e,
    roughness: 0.45,
    metalness: 0.72,
  });
  ironMat.transparent = true;
  ironMat.depthWrite = false;
  ironMat.opacityNode = visibility;
  const postProfile = [
    [0.15, -0.07], [0.15, 0.1], [0.115, 0.13], [0.103, 0.33], [0.068, 0.39],
    [0.06, 0.43], [0.047, 0.46], [0.035, 2.33], [0.061, 2.36], [0.061, 2.42],
    [0.045, 2.44], [0.076, 2.53], [0.136, 2.59], [0.136, 2.62],
  ];
  const postGeo = new THREE.LatheGeometry(postProfile.map(([r, y]) => new THREE.Vector2(r, y)), 10);
  const headGeo = new THREE.CylinderGeometry(0.185, 0.12, 0.36, 6);
  const capGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.22, 2.95), new THREE.Vector2(0.25, 2.99),
    new THREE.Vector2(0.085, 3.10), new THREE.Vector2(0.035, 3.17),
    new THREE.Vector2(0.045, 3.22), new THREE.Vector2(0, 3.29),
  ], 6);
  const lampHaloMat = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  {
    const r = length(uv().sub(0.5).mul(2.0));
    const halo = exp(r.mul(r).mul(-4.2)).mul(float(1.0).sub(smoothstep(0.62, 1.0, r)));
    lampHaloMat.colorNode = vec4(color(0xffc978).mul(0.82), halo.mul(uWorldAwake.mul(0.25).add(0.24)).mul(visibility));
  }
  disposables.push(ironMat, postGeo, headGeo, capGeo, lampHaloMat);

  const lampNodes: Array<{ r: number; bulbMat: THREE.MeshStandardNodeMaterial; halo: THREE.Sprite }> = [];

  for (const l of STREETLAMPS) {
    const gy = woodlandHeight(l.x, l.z);
    const lg = new THREE.Group();
    lg.position.set(l.x, gy, l.z);
    lg.scale.setScalar(l.scale);

    lg.add(new THREE.Mesh(postGeo, ironMat), new THREE.Mesh(capGeo, ironMat));
    const perBulbMat = new THREE.MeshStandardNodeMaterial({
      color: 0x162234,
      emissive: 0xffc668,
      emissiveIntensity: 0,
      roughness: 0.25,
    });
    perBulbMat.transparent = true;
    perBulbMat.depthWrite = false;
    perBulbMat.opacityNode = visibility;
    disposables.push(perBulbMat);

    const bulb = new THREE.Mesh(headGeo, perBulbMat);
    bulb.position.y = 2.78;
    lg.add(bulb);

    const halo = new THREE.Sprite(lampHaloMat);
    halo.position.y = 2.78;
    halo.scale.set(0.01, 0.01, 1);
    halo.renderOrder = 0.3;
    lg.add(halo);
    disposables.push(halo.geometry);

    snowLight.lamp(l.x, l.z, 4.2 * l.scale);
    snowLight.shadow(l.x, l.z, 0.7);
    village3dGroup.add(lg);
    lampNodes.push({ r: Math.hypot(l.x, l.z), bulbMat: perBulbMat, halo });
  }

  // =========================================================================
  // 5. Lengthwise Snow-Dusted Rustic Split-Rail Wooden Fences Along Both Curbs
  // =========================================================================
  const woodMat = new THREE.MeshStandardNodeMaterial({
    color: 0x392c2d,
    roughness: 0.88,
    metalness: 0.04,
  });
  const snowCapMat = new THREE.MeshStandardNodeMaterial({
    color: 0x647d99,
    roughness: 0.72,
    metalness: 0.02,
  });
  const festoonPoints: number[] = [];
  const fencePostGeo = new THREE.CylinderGeometry(0.065, 0.08, 1.05, 6);
  const postSnowGeo = new THREE.SphereGeometry(0.085, 6, 4);
  const railGeo = new THREE.BoxGeometry(1, 0.08, 0.07);
  const railSnowGeo = new THREE.BoxGeometry(1, 0.045, 0.075);
  disposables.push(woodMat, snowCapMat, fencePostGeo, postSnowGeo, railGeo, railSnowGeo);

  const addFenceLine = (x0: number, z0: number, x1: number, z1: number, segments: number) => {
    const pts: Array<{ x: number; y: number; z: number }> = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      const y = woodlandHeight(x, z);
      pts.push({ x, y, z });

      const post = new THREE.Mesh(fencePostGeo, woodMat);
      post.position.set(x, y + 0.48, z);
      village3dGroup.add(post);

      const cap = new THREE.Mesh(postSnowGeo, snowCapMat);
      cap.scale.set(1, 0.55, 1);
      cap.position.set(x, y + 1.01, z);
      village3dGroup.add(cap);
    }

    for (let i = 0; i < segments; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const mx = (p0.x + p1.x) * 0.5;
      const my = (p0.y + p1.y) * 0.5;
      const mz = (p0.z + p1.z) * 0.5;
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      // Small pendant lights between snowy posts. Bake the catenary once for the whole village.
      for (let j = 0; j < 9; j++) {
        const t = j / 9;
        const drop = 0.23 * 4 * t * (1 - t);
        festoonPoints.push(p0.x + dx * t, p0.y + (p1.y - p0.y) * t + 0.96 - drop, p0.z + dz * t, j * 0.7);
      }
      const direction = new THREE.Vector3(dx, p1.y - p0.y, dz);
      const len = direction.length() + 0.06;
      const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), direction.normalize());

      for (const railH of [0.38, 0.78]) {
        const rail = new THREE.Mesh(railGeo, woodMat);
        rail.position.set(mx, my + railH, mz);
        rail.scale.set(len, 1, 1);
        rail.quaternion.copy(rotation);
        village3dGroup.add(rail);

        const rSnow = new THREE.Mesh(railSnowGeo, snowCapMat);
        rSnow.position.set(mx, my + railH + 0.055, mz);
        rSnow.scale.set(len * 0.96, 1, 1);
        rSnow.quaternion.copy(rotation);
        village3dGroup.add(rSnow);
      }
    }
  };

  // Near-roadside lengthwise fences (r = 12.6..13.0, inside minDistance 15.5)
  addFenceLine(-10.8, 7.2, -12.2, -3.2, 4);
  addFenceLine(11.0, 6.5, 12.4, -3.2, 4);
  // Mid-roadside lengthwise fences (r >= 29.8, outside maxDistance 28.5)
  addFenceLine(-20.8, -21.2, -14.8, -32.8, 4);
  addFenceLine(20.8, -21.0, 14.8, -32.5, 4);
  // Reverse +Z roadside lengthwise fences (r >= 30.5)
  addFenceLine(-21.2, 22.2, -15.2, 34.0, 3);
  addFenceLine(21.2, 22.2, 15.2, 34.0, 3);

  // =========================================================================
  // A single batch for all of the fairy lights on both sides of the road.
  const festoonMat = new THREE.SpriteNodeMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const bulb = attribute('festoon', 'vec4');
  const bulbRadius = length(uv().sub(0.5).mul(2));
  const bulbR2 = bulbRadius.mul(bulbRadius);
  const filament = exp(bulbR2.mul(-32)).mul(4).add(exp(bulbR2.mul(-4)).mul(0.38));
  const ignition = smoothstep(bulb.xz.length().sub(6), bulb.xz.length().add(4), uWaveRadius);
  const flicker = sin(uTime.mul(1.9).add(bulb.w)).mul(0.08).add(0.92);
  festoonMat.positionNode = bulb.xyz;
  festoonMat.scaleNode = float(0.29);
  festoonMat.colorNode = vec4(color(0xffbd63).mul(filament).mul(flicker), ignition);
  const lights = new THREE.Sprite(festoonMat);
  lights.geometry = lights.geometry.clone();
  lights.geometry.setAttribute('festoon', new THREE.InstancedBufferAttribute(new Float32Array(festoonPoints), 4));
  lights.count = festoonPoints.length / 4;
  lights.frustumCulled = false;
  village3dGroup.add(lights);
  disposables.push(festoonMat, lights.geometry);

  // 6. 2D Cinema Masterplate 2.5D FX Stage (village2dGroup)
  // =========================================================================
  const uPlateBlend2d = uniform(0);
  const catcherGeo2d = new THREE.PlaneGeometry(42, 42, 1, 1);
  catcherGeo2d.rotateX(-Math.PI / 2);
  catcherGeo2d.translate(0, SNOW_SURFACE_Y + 0.02, 0);
  const catcherMat2d = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const star2d = uniform(new THREE.Vector3());
  const arrivalLight2d = uniform(1);
  const warmth2d = uniform(0);
  const treeCenter2d = uniform(new THREE.Vector2(0, 0));
  const impacts2d = Array.from({ length: OPENING_IMPACT_COUNT }, () => uniform(new THREE.Vector3(0, 0, -1)));
  const point2d = new THREE.Vector3();
  {
    const g2 = positionWorld.xz;
    const under2 = g2.sub(star2d.xz);
    const sPool2 = exp(under2.dot(under2).mul(-0.22))
      .mul(exp(star2d.y.sub(positionWorld.y).max(0).mul(-0.45)))
      .mul(arrivalLight2d)
      .mul(0.24);
    const stDist2 = g2.sub(treeCenter2d).mul(vec2(0.88, 1.15));
    const fPool2 = exp(stDist2.dot(stDist2).mul(-0.075)).mul(warmth2d).mul(0.24);
    let hit2: typeof fPool2 = float(0);
    for (const imp of impacts2d) {
      const d2 = g2.sub(imp.xy);
      const rad2 = d2.dot(d2).sqrt();
      const age2 = imp.z.max(0);
      const onset2 = smoothstep(0, 0.045, age2);
      const w2 = exp(rad2.sub(age2.mul(2.2)).pow(2).mul(-22))
        .mul(float(1).sub(smoothstep(0.12, 1, age2)))
        .mul(0.28);
      const c2 = exp(rad2.pow(2).mul(-3.0))
        .mul(float(1).sub(smoothstep(0.03, 0.35, age2)))
        .mul(0.42);
      hit2 = hit2.add(c2.add(w2).mul(onset2));
    }
    const tot2 = sPool2.add(fPool2).add(hit2);
    catcherMat2d.colorNode = vec4(color(0xffcc86).mul(tot2), tot2.clamp(0.0, 0.85));
  }
  const catcherMesh2d = new THREE.Mesh(catcherGeo2d, catcherMat2d);
  catcherMesh2d.renderOrder = -0.5;
  village2dGroup.add(catcherMesh2d);
  disposables.push(catcherGeo2d, catcherMat2d);

  // Subtle grounded snow shadow disc under the tree on the 2D snow plaza
  const treeShadow2dMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
  });
  {
    const sr2 = length(uv().sub(0.5).mul(2.0));
    const sh2 = exp(sr2.mul(sr2).mul(-2.8)).mul(float(1.0).sub(smoothstep(0.68, 1.0, sr2)));
    treeShadow2dMat.colorNode = vec4(color(0x132642), sh2.mul(0.48).mul(warmth2d));
  }
  const treeShadow2d = new THREE.Mesh(poolGeo, treeShadow2dMat);
  treeShadow2d.position.set(0, SNOW_SURFACE_Y + 0.015, 0);
  treeShadow2d.scale.set(9.2, 1, 9.2);
  treeShadow2d.renderOrder = -0.88;
  village2dGroup.add(treeShadow2d);
  disposables.push(treeShadow2dMat);

  // Camera-locked 2.5D FX rig (foreground parallax spruces + streetlamp halos + chimney smoke)
  const fxGroup2d = new THREE.Group();
  village2dGroup.add(fxGroup2d);

  const spruce2dGeo = new THREE.PlaneGeometry(1, 1);
  const spruce2dMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
  });
  {
    const ts2 = texture(spruceTex, uv());
    spruce2dMat.colorNode = vec4(ts2.rgb.mul(mix(float(0.15), float(1.0), uWorldAwake)), ts2.a.mul(uPlateBlend2d));
  }
  const leftSpruce2d = new THREE.Mesh(spruce2dGeo, spruce2dMat);
  const rightSpruce2d = new THREE.Mesh(spruce2dGeo, spruce2dMat);
  leftSpruce2d.renderOrder = 2.5;
  rightSpruce2d.renderOrder = 2.5;
  fxGroup2d.add(leftSpruce2d, rightSpruce2d);
  disposables.push(spruce2dGeo, spruce2dMat);

  const glow2dMat = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  {
    const gr2 = length(uv().sub(0.5).mul(2.0));
    const h2 = exp(gr2.mul(gr2).mul(-4.2)).mul(float(1.0).sub(smoothstep(0.62, 1.0, gr2)));
    glow2dMat.colorNode = vec4(
      color(0xffc978).mul(0.58),
      h2.mul(0.28).mul(uPlateBlend2d).mul(smoothstep(0.2, 0.9, uWorldAwake))
    );
  }
  disposables.push(glow2dMat);
  const glowSprites2d = VILLAGE_GLOW_SPOTS.map((spot) => {
    const sp = new THREE.Sprite(glow2dMat);
    sp.renderOrder = 0.2;
    fxGroup2d.add(sp);
    disposables.push(sp.geometry);
    return { sprite: sp, spot };
  });

  const smoke2dMat = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
  });
  {
    const smr2 = length(uv().sub(0.5).mul(2.0));
    const smp2 = exp(smr2.mul(smr2).mul(-3.2)).mul(float(1.0).sub(smoothstep(0.6, 1.0, smr2)));
    smoke2dMat.colorNode = vec4(
      color(0xa9c3dd),
      smp2.mul(0.14).mul(uPlateBlend2d).mul(smoothstep(0.2, 0.9, uWorldAwake))
    );
  }
  disposables.push(smoke2dMat);
  const puffs2dPerChimney = lowSpec ? 4 : 7;
  const smokePuffs2d: Array<{ sprite: THREE.Sprite; chimney: { u: number; v: number; scale: number }; offset: number }> = [];
  for (let c = 0; c < CHIMNEY_SPOTS_2D.length; c++) {
    const chimney = CHIMNEY_SPOTS_2D[c];
    for (let i = 0; i < puffs2dPerChimney; i++) {
      const sp = new THREE.Sprite(smoke2dMat);
      sp.renderOrder = 0.1;
      fxGroup2d.add(sp);
      disposables.push(sp.geometry);
      smokePuffs2d.push({ sprite: sp, chimney, offset: (i + c * 0.37) / puffs2dPerChimney });
    }
  }

  // =========================================================================
  // 7. Subtle Opening Fairy-Dust Motes Around Foreground Gift Box
  // =========================================================================
  const MOTE_COUNT = lowSpec ? 70 : 120;
  const moteBase = new Float32Array(MOTE_COUNT * 4);
  const moteMotion = new Float32Array(MOTE_COUNT * 4);
  for (let i = 0; i < MOTE_COUNT; i++) {
    const o = i * 4;
    moteBase[o] = -8 + random() * 16;
    moteBase[o + 1] = SNOW_SURFACE_Y + 0.35 + random() * 8.0;
    moteBase[o + 2] = -2 + random() * 12;
    moteBase[o + 3] = 0.04 + random() * 0.08;

    moteMotion[o] = 0.4 + random() * 0.85;
    moteMotion[o + 1] = random() * Math.PI * 2;
    moteMotion[o + 2] = 0.32 + random() * 0.65;
    moteMotion[o + 3] = 0.3 + random() * 0.42;
  }
  const moteBaseAttr = attribute('moteBase', 'vec4');
  const moteMotionAttr = attribute('moteMotion', 'vec4');
  const motePhase = uTime.mul(moteMotionAttr.x).add(moteMotionAttr.y);
  const moteFallY = fract(moteBaseAttr.y.sub(SNOW_SURFACE_Y).sub(uTime.mul(0.24)).div(8.0))
    .mul(8.0)
    .add(SNOW_SURFACE_Y + 0.35);
  const moteLocalPos = vec3(
    moteBaseAttr.x.add(sin(motePhase).mul(moteMotionAttr.z)),
    moteFallY,
    moteBaseAttr.z.add(sin(motePhase.mul(0.55)).mul(0.4))
  );
  const moteStarDist = distance(positionWorld, uHeroWorld);
  const moteStarCatch = exp(moteStarDist.mul(moteStarDist).mul(-0.05));
  const moteTwinkle = sin(uTime.mul(4.2).add(moteMotionAttr.y.mul(3.0))).mul(0.35).add(0.65);

  const moteMat = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  moteMat.positionNode = moteLocalPos;
  moteMat.scaleNode = moteBaseAttr.w.mul(float(1.0).add(moteStarCatch.mul(0.8)));
  const mR = length(uv().sub(0.5).mul(2.0));
  const mMask = exp(mR.mul(mR).mul(-4.8)).mul(float(1.0).sub(smoothstep(0.62, 1.0, mR)));
  const moteColor = mix(color(0xa6cef0), color(0xffe19c), moteStarCatch);
  moteMat.colorNode = vec4(
    moteColor.mul(float(0.65).add(moteStarCatch.mul(1.15))).mul(moteTwinkle),
    mMask.mul(moteMotionAttr.w.add(moteStarCatch.mul(0.4))).mul(uNearStar)
  );
  const forestMotes = new THREE.Sprite(moteMat);
  forestMotes.geometry = forestMotes.geometry.clone();
  forestMotes.geometry.setAttribute('moteBase', new THREE.InstancedBufferAttribute(moteBase, 4));
  forestMotes.geometry.setAttribute('moteMotion', new THREE.InstancedBufferAttribute(moteMotion, 4));
  forestMotes.count = MOTE_COUNT;
  forestMotes.frustumCulled = false;
  forestMotes.renderOrder = 1;
  group.add(forestMotes);
  disposables.push(moteMat, forestMotes.geometry);

  const camPos = new THREE.Vector3();
  const forward2d = new THREE.Vector3();

  return {
    group,
    setTheme(next: ForestTheme) {
      activeTheme = next;
      village3dGroup.visible = activeTheme === 'moonlit-clearing';
      village2dGroup.visible = activeTheme === 'woodland-cabin';
    },
    update(
      seconds: number | null,
      elapsed: number,
      heroWorldPos: THREE.Vector3,
      opening: OpeningFrameState,
      stage: THREE.Group,
      activeCamera?: THREE.PerspectiveCamera,
      _plateBlend = 1,
      parallax?: THREE.Vector2,
      worldAwake = 1,
      waveRadius = 160
    ) {
      uTime.value = elapsed;
      uWorldAwake.value = worldAwake;
      uWaveRadius.value = waveRadius;
      uHeroWorld.value.copy(heroWorldPos);
      uNearStar.value = seconds === null ? 0 : 1 - THREE.MathUtils.smoothstep(seconds, 1.1, 1.95);
      forestMotes.visible = uNearStar.value > 0.01;

      if (activeTheme === 'moonlit-clearing') {
        terrain.update(heroWorldPos, seconds, 1, opening, stage, worldAwake, waveRadius);

        // Sequential ignition of all 14 streetlamps along the winding lane as the light wave passes!
        for (let i = 0; i < lampNodes.length; i++) {
          const ln = lampNodes[i];
          const on = THREE.MathUtils.smoothstep(waveRadius, ln.r - 4, ln.r + 10);
          ln.bulbMat.emissiveIntensity = 0.75 + on * 1.55;
          const size = 2.2 + on * 1.35;
          ln.halo.scale.set(size, size, 1);
        }

        if (activeCamera) {
          activeCamera.getWorldPosition(camPos);
          for (let i = 0; i < billboards.length; i++) {
            const b = billboards[i];
            b.mesh.rotation.y = Math.atan2(camPos.x - b.x, camPos.z - b.z);
          }
        }

        return;
      }

      // 2D Cinema Masterplate 2.5D FX update (always on flat village-main.jpg from t = 0)
      uPlateBlend2d.value = 1;
      star2d.value.copy(heroWorldPos);
      arrivalLight2d.value = seconds === null ? 0 : 1 - THREE.MathUtils.smoothstep(seconds, 1.2, 2.05);
      warmth2d.value = opening.snowGlow;
      treeCenter2d.value.set(stage.position.x, stage.position.z);
      treeShadow2d.position.set(stage.position.x, SNOW_SURFACE_Y + 0.015, stage.position.z);
      for (const [i, impact] of opening.ripples.entries()) {
        point2d.set(impact.x, SNOW_SURFACE_Y, impact.z);
        stage.localToWorld(point2d);
        impacts2d[i].value.set(point2d.x, point2d.z, impact.progress);
      }

      if (!activeCamera) return;
      const showFx = uPlateBlend2d.value > 0.01;
      fxGroup2d.visible = showFx;
      if (!showFx) return;

      const d = 12.0;
      activeCamera.getWorldDirection(forward2d);
      fxGroup2d.position.copy(activeCamera.position).addScaledVector(forward2d, d);
      fxGroup2d.quaternion.copy(activeCamera.quaternion);

      const fovRad = THREE.MathUtils.degToRad(activeCamera.fov);
      const frustumH = 2 * d * Math.tan(fovRad * 0.5);
      const frustumW = frustumH * activeCamera.aspect;
      const scaleX = (activeCamera.aspect > PLATE_ASPECT ? 1.0 : activeCamera.aspect / PLATE_ASPECT) / PLATE_ZOOM;
      const scaleY = (activeCamera.aspect > PLATE_ASPECT ? PLATE_ASPECT / activeCamera.aspect : 1.0) / PLATE_ZOOM;
      const px = parallax ? THREE.MathUtils.clamp(parallax.x, -0.011, 0.011) : 0;
      const py = parallax ? THREE.MathUtils.clamp(parallax.y, -0.008, 0.008) : 0;
      const plateToLocalX = (u: number) => ((u - 0.5 - px) / scaleX) * frustumW;
      const plateToLocalY = (v: number) => -((v - 0.5 - py) / scaleY) * frustumH;

      const spruceH = frustumH * 0.58;
      const spruceW = spruceH * (960 / 1280);
      const fgShiftX = -px * 2.2 * frustumW;
      const fgShiftY = py * 1.4 * frustumH;
      leftSpruce2d.scale.set(spruceW, spruceH, 1);
      leftSpruce2d.position.set(-frustumW * 0.52 + fgShiftX, -frustumH * 0.5 + spruceH * 0.44 + fgShiftY, 0.25);
      rightSpruce2d.scale.set(-spruceW * 0.94, spruceH * 0.94, 1);
      rightSpruce2d.position.set(frustumW * 0.52 + fgShiftX, -frustumH * 0.5 + spruceH * 0.41 + fgShiftY, 0.25);

      for (const { sprite, spot } of glowSprites2d) {
        const pulse = 0.9 + 0.12 * Math.sin(elapsed * 2.1 + spot.phase);
        const s = spot.size * frustumH * pulse;
        sprite.position.set(plateToLocalX(spot.u), plateToLocalY(spot.v), -0.1);
        sprite.scale.set(s, s, 1);
      }

      for (let i = 0; i < smokePuffs2d.length; i++) {
        const p = smokePuffs2d[i];
        const phase = ((elapsed * 0.2 + p.offset) % 1 + 1) % 1;
        const driftU = phase * 0.018 + Math.sin(elapsed * 1.0 + i) * 0.004 * phase;
        const riseV = -phase * 0.075 * p.chimney.scale;
        const size = (0.018 + phase * 0.048) * p.chimney.scale * frustumH;
        p.sprite.position.set(plateToLocalX(p.chimney.u + driftU), plateToLocalY(p.chimney.v + riseV), -0.05);
        p.sprite.scale.set(size, size * 0.85, 1);
      }
    },
    dispose() {
      group.removeFromParent();
      for (const d of disposables) d.dispose();
      terrain.dispose();
    },
  };
}
