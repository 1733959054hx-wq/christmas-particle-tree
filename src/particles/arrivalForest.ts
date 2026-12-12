import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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
  normalWorld,
  positionWorld,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { SNOW_SURFACE_Y, TREE_APEX_Y, type OpeningFrameState } from '../core/openingChoreography';
import type { ForestTheme } from '../core/forestTheme';
import { createSnowLighting, createWoodlandTerrain, vergeVisibility, woodlandHeight } from './woodlandTerrain';
import { createSeededRandom } from './treeGeometry';
import { buildChalet, cottageLayout, type CottagePlacement } from './alpineChalets';
import { buildAlpinePeaks } from './alpinePeaks';
import { buildSpruce, type SpruceDetail } from './alpineSpruce';
import { buildSnowman } from './villageSnowman';

const COTTAGE_SITES: readonly CottagePlacement[] = [
  // Left roadside receding into -Z (all r >= 29.2, safely outside camera maxDistance 28.5)
  { x: -31.1, z: -21.8, style: 0, size: 14.4, hasSmoke: true },
  { x: -21.2, z: -30.0, style: 2, size: 12.4, hasSmoke: true },
  { x: -12.8, z: -40.5, style: 5, size: 10.4, hasSmoke: true },
  { x: -8.2, z: -53.5, style: 3, size: 8.4 },
  { x: -4.8, z: -66.0, style: 6, size: 6.4 },

  // Right roadside receding into -Z (kept slightly lower so upper-right blessing text floats in starry sky 留白)
  { x: 31.1, z: -21.8, style: 1, size: 12.2, hasSmoke: true },
  { x: 20.6, z: -30.2, style: 7, size: 11.0, hasSmoke: true },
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

const VILLAGE_COTTAGES = COTTAGE_SITES.map(cottageLayout);

// Slice the sight lines to the stage at the depth of this spruce. The stage
// moves to camera-left for the letter, so a fixed orbit angle isn't enough.
export function spruceVisibility(
  eye: THREE.Vector3,
  stage: THREE.Vector3,
  root: THREE.Vector3,
  height: number,
  width: number,
) {
  const dx = stage.x - eye.x, dz = stage.z - eye.z;
  const x = root.x - eye.x, z = root.z - eye.z;
  const lengthSq = dx * dx + dz * dz;
  if (lengthSq < 0.001) return 1;
  const t = (x * dx + z * dz) / lengthSq;
  if (t <= 0 || t >= 1) return 1;

  const { lerp, smoothstep } = THREE.MathUtils;
  const bottom = lerp(eye.y, stage.y + SNOW_SURFACE_Y, t);
  const top = lerp(eye.y, stage.y + TREE_APEX_Y, t);
  const overlap = Math.min(root.y + height - bottom, top - root.y);
  const lateral = Math.abs(x * dz - z * dx) / Math.sqrt(lengthSq);
  // Allow for the 4.4-unit skirt at stage depth and the tapering boughs.
  const reach = 4.4 * t + width * 0.2;
  const edge = smoothstep(lateral, Math.max(0, reach - 1.35), reach + 0.15);
  return 1 - (1 - edge) * smoothstep(overlap, -0.35, 0.85);
}

export function createArrivalForest(theme: ForestTheme, lowSpec: boolean) {
  const group = new THREE.Group();
  const cinema = uniform(theme === 'woodland-cabin' ? 1 : 0);
  const snowLight = createSnowLighting();

  const uNearStar = uniform(1);
  const uTime = uniform(0);
  const uWorldAwake = uniform(0);
  const uWaveRadius = uniform(0);
  const uHeroWorld = uniform(new THREE.Vector3(-0.48, -3.5, 6.2));
  const random = createSeededRandom(41426);
  const yards = createSeededRandom(2558);
  const disposables: Array<{ dispose: () => void }> = [];

  // Both camera modes share the village. The cinematic valley has lower,
  // mistier peaks and warmer houses.
  const tint = attribute('alpineTint', 'vec4');
  const range = distance(positionWorld, cameraPosition);
  const wake = float(1).sub(smoothstep(uWaveRadius.sub(14), uWaveRadius.add(4), positionWorld.xz.length()));
  const haze = mix(color(0x132641), color(0x294269), uWorldAwake);
  const peaks = buildAlpinePeaks(lowSpec);
  const mountainMat = new THREE.MeshBasicNodeMaterial();
  const summitLight = smoothstep(75, 134, uWaveRadius).mul(0.46).add(0.64);
  const highMist = mix(color(0x283c63), color(0x516e99), uWorldAwake);
  const aerial = smoothstep(132, 260, range).mul(0.62).add(cinema.mul(0.035));
  const clarity = smoothstep(-2, 13, positionWorld.y).mul(0.76).add(0.24);
  // Break the snow line along steep fissures and tilted rock strata.
  // Keep the detail anchored in world space while orbiting the village.
  const flute = mx_noise_float(positionWorld.mul(vec3(0.71, 0.19, 0.71)));
  const seam = positionWorld.y.add(positionWorld.x.mul(0.34)).add(positionWorld.z.mul(0.23));
  const strata = mx_noise_float(vec3(positionWorld.xz.mul(0.57), seam.mul(1.46).add(flute)));
  const dust = mx_noise_float(positionWorld.mul(2.65));
  const cover = smoothstep(0.59, 0.78, tint.w.add(flute.mul(0.32)).add(strata.mul(0.23)).add(dust.mul(0.15)));
  const ice = tint.rgb.mul(dust.mul(0.19).add(flute.mul(0.15)).add(1));
  const cliff = tint.rgb.mul(strata.mul(0.25).add(0.18)).add(color(0x091429));
  const mountains = mix(cliff, ice, cover).mul(summitLight);
  mountainMat.colorNode = mix(haze, mix(mountains, highMist, aerial), clarity);
  const rangeMesh = new THREE.Mesh(peaks, mountainMat);
  rangeMesh.name = 'Alpine ridgeline';
  group.add(rangeMesh);
  disposables.push(peaks, mountainMat);

  const cottageMat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  // Shade the walls in each house's own coordinates. The roof overhang
  // blocks the skylight, while the windows and the porch spill warm light.
  const cabin = attribute('cabinLocal', 'vec4');
  const p = cabin.xyz;
  const roofGap = cabin.w.sub(p.y).sub(p.x.abs().mul(0.86));
  const underEave = smoothstep(0, 1.25, roofGap).mul(0.75).add(0.25);
  const foot = smoothstep(0.03, 0.96, p.y).mul(0.48).add(0.52);
  const timber = p.x.abs().max(p.z.abs());
  const warp = mx_noise_float(p.mul(vec3(1.4, 3.2, 1.4)));
  const grain = mx_noise_float(p.mul(vec3(2.3, 22, 2.3)).add(warp.mul(1.2)))
    .mul(0.34)
    .add(1);
  const room = p.x.abs().min(p.z.abs());
  const windowX = room.sub(1.91);
  const windowY = p.y.sub(1.48);
  const spill = exp(windowX.mul(windowX).mul(-2.3).sub(windowY.mul(windowY).mul(1.1)));
  const entrance = p.xz.sub(vec2(0, 2.94));
  const porch = exp(entrance.dot(entrance).mul(-0.86).sub(p.y.sub(1.69).pow(2).mul(0.78)));
  const warm = spill
    .mul(0.44)
    .add(porch.mul(0.91))
    .add(exp(roofGap.abs().mul(-2)).mul(0.12));
  const dim = wake.mul(0.57).add(0.43);
  const moonlight = mix(vec3(0.32, 0.41, 0.62), vec3(0.41, 0.48, 0.64), cinema);
  const wall = tint.rgb.mul(grain).mul(underEave).mul(foot);
  const light = moonlight.mul(0.8).add(color(0xffaf63).mul(warm).mul(1.8));
  const siding = wall
    .mul(light)
    .add(warm.mul(color(0xffac57)).mul(0.045))
    .mul(dim);
  const chimneyBase = exp(timber.sub(1.24).pow(2).mul(-4)).mul(smoothstep(3.1, 4.4, p.y));
  const gathered = warp.mul(0.115).add(1).sub(chimneyBase.mul(0.24));
  const moonIce = mix(vec3(0.3, 0.4, 0.68), vec3(0.34, 0.45, 0.68), cinema);
  const cap = tint.rgb.mul(moonIce).mul(gathered).mul(dim);
  const surface = mix(siding, cap, tint.w.negate().max(0));
  const panes = tint.rgb.mul(vec3(2.24, 1.28, 0.68)).mul(dim);
  const lit = mix(surface, panes, tint.w.max(0));
  cottageMat.colorNode = mix(lit, haze, smoothstep(26, 99, range).mul(0.9));
  disposables.push(cottageMat);

  const festoonPoints: number[] = [];
  const smokeSources: number[] = [];
  const puffSeeds: number[] = [];
  const draft = createSeededRandom(982);
  const puffCount = lowSpec ? 12 : 18;

  for (const spec of VILLAGE_COTTAGES) {
    const { geometry, chimney } = buildChalet(spec, festoonPoints, lowSpec || Math.abs(spec.z) > 45);
    const cottage = new THREE.Mesh(geometry, cottageMat);
    cottage.name = 'Chalet ' + spec.style;
    group.add(cottage);
    disposables.push(geometry);
    snowLight.shadow(spec.x, spec.z, spec.size * 0.7);
    const c = Math.cos(spec.yaw),
      s = Math.sin(spec.yaw);
    for (const u of [-2, 0, 2]) {
      snowLight.window(
        spec.x + (c * u + s * 3.8) * spec.scale,
        spec.z + (c * 3.8 - s * u) * spec.scale,
        spec.scale * 4.5,
      );
      for (const side of [-1, 1]) {
        snowLight.window(
          spec.x + (c * side * 3.7 + s * u) * spec.scale,
          spec.z + (c * u - s * side * 3.7) * spec.scale,
          spec.scale * 3.2,
        );
      }
    }
    if (spec.hasSmoke) {
      const phase = draft();
      const speed = 0.19 + 0.066 * draft();
      for (let i = 0; i < puffCount; i++) {
        smokeSources.push(...chimney, spec.scale);
        puffSeeds.push(phase + i / puffCount, speed, phase * 23, draft() - 0.5);
      }
    }
  }

  // The wind is in world space. Each puff starts in the flue, billows out
  // and vanishes before its age wraps, even while waiting to open the gift.
  const flue = attribute('smokeSource', 'vec4');
  const puff = attribute('puffSeed', 'vec4');
  const age = fract(uTime.mul(puff.y).add(puff.x));
  const eddy = uTime.mul(2.5).add(puff.z).sub(age.mul(10.5));
  const wind = sin(uTime.mul(0.86)).mul(0.63).add(2.7);
  const drift = vec3(
    age.mul(wind).add(sin(eddy).mul(0.55)).add(puff.w.mul(0.69)),
    float(5.9).sub(age.mul(0.55)),
    sin(eddy.mul(0.8)).mul(0.53).sub(age.mul(0.92)),
  ).mul(age).mul(flue.w);
  const smokeMat = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  smokeMat.positionNode = flue.xyz.add(drift);
  smokeMat.scaleNode = age.mul(3.5).add(0.94).mul(flue.w).mul(puff.w.mul(0.38).add(1));
  const offset = uv().sub(0.5).mul(2);
  const wisps = mx_noise_float(offset.mul(2.1).add(vec2(puff.z, age.mul(4.5))));
  const soft = float(1).sub(smoothstep(0.04, 0.99, offset.length().add(wisps.mul(0.17))));
  const fade = smoothstep(0, 0.064, age).mul(float(1).sub(smoothstep(0.17, 0.99, age)));
  const smokeAlpha = soft.mul(fade).mul(float(1).sub(age.mul(0.53))).mul(2.9 / puffCount);
  smokeMat.colorNode = vec4(mix(color(0x8da3be), color(0xb6c9e4), uWorldAwake), smokeAlpha);
  const smoke = new THREE.Sprite(smokeMat);
  smoke.name = 'Chimney smoke';
  smoke.geometry = smoke.geometry.clone();
  smoke.geometry.setAttribute('smokeSource', new THREE.InstancedBufferAttribute(new Float32Array(smokeSources), 4));
  smoke.geometry.setAttribute('puffSeed', new THREE.InstancedBufferAttribute(new Float32Array(puffSeeds), 4));
  smoke.count = puffSeeds.length / 4;
  smoke.frustumCulled = false;
  group.add(smoke);
  disposables.push(smokeMat, smoke.geometry);

  const visibility = vergeVisibility();
  const spruceMat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  const starNear = exp(distance(positionWorld, uHeroWorld).pow(2).mul(-0.008)).mul(uNearStar).mul(0.28);
  const skyExposure = normalWorld.dot(vec3(-0.57, 0.78, 0.25)).max(0);
  const branchLight = skyExposure.mul(0.72).add(0.36);
  const frost = mx_noise_float(positionWorld.mul(vec3(9, 16, 9)))
    .mul(0.22)
    .add(1);
  const reflected = wake.mul(0.39).add(0.51).add(starNear);
  const moonSnow = tint.rgb.mul(branchLight).mul(mix(vec3(0.58, 0.72, 0.99), vec3(0.71, 0.81, 1.0), cinema));
  // Only the boughs facing a nearby lantern receive a warm edge.
  const lampDelta = vec3(positionWorld.x.sign().mul(10.5), SNOW_SURFACE_Y + 2.95, -2.4).sub(positionWorld);
  const lambert = normalWorld.dot(lampDelta.normalize()).max(0);
  const bounce = exp(lampDelta.dot(lampDelta).mul(-0.045)).mul(lambert).mul(tint.w);
  const softNeedles = mix(tint.rgb.mul(0.7), moonSnow, tint.w);
  const coldBough = softNeedles.mul(frost).mul(reflected).add(color(0xffbb78).mul(bounce).mul(0.64));
  const treeMist = mix(color(0x0e1c36), color(0x203655), uWorldAwake);
  spruceMat.colorNode = mix(coldBough, treeMist, smoothstep(18, 115, range).mul(0.9).add(0.025));

  // Face the welcome mitten toward the gift, with a warm rim from the right lamp.
  const sx = 8.25, sz = -1.16;
  const sy = woodlandHeight(sx, sz);
  const snowmanGeo = buildSnowman(lowSpec);
  const snowmanMat = new THREE.MeshBasicNodeMaterial({ transparent: true, alphaTest: 0.001 });
  const iceGrain = mx_noise_float(positionWorld.mul(43)).mul(0.12).add(1);
  const fill = mix(vec3(0.18, 0.24, 0.39), vec3(0.61, 0.71, 0.95), skyExposure);
  const reflectedSnow = fill.mul(iceGrain).mul(wake.mul(0.44).add(0.44));
  const lampEdge = color(0xffbf77).mul(lambert).mul(wake.mul(0.6).add(0.45));
  const fabric = vec3(0.91, 0.72, 0.69).mul(skyExposure.mul(0.71).add(0.42)).mul(wake.mul(0.34).add(0.56));
  const footing = smoothstep(sy, sy + 0.47, positionWorld.y).mul(0.55).add(0.45);
  snowmanMat.colorNode = tint.rgb.mul(mix(fabric, reflectedSnow, tint.w).add(lampEdge)).mul(footing);
  // Match the verge shadow as the snowman crosses in front of the tree and
  // summon button. Use one bearing for the whole model, including the mittens.
  const towardSnowman = cameraPosition.xz.normalize().dot(vec2(sx, sz).normalize());
  snowmanMat.opacityNode = float(1).sub(smoothstep(0.68, 0.86, towardSnowman));
  const snowman = new THREE.Mesh(snowmanGeo, snowmanMat);
  snowman.name = 'Village snowman';
  snowman.position.set(sx, sy, sz);
  snowman.rotation.y = -0.57;
  group.add(snowman);
  snowLight.shadow(sx, sz, 1.29);
  snowLight.shadow(sx - 0.47, sz + 0.23, 1.11);
  disposables.push(snowmanGeo, snowmanMat);

  // Blend only the nearest surface during a fade. Otherwise overlapping
  // boughs accumulate alpha and leave a solid core until the end.
  const depthMat = new THREE.MeshBasicNodeMaterial({
    transparent: true, colorWrite: false, depthWrite: true, side: THREE.DoubleSide,
  });
  depthMat.forceSinglePass = true;
  disposables.push(spruceMat, depthMat);
  const updateSpruces: Array<(eye: THREE.Vector3, stage: THREE.Vector3, dt: number) => void> = [];
  let vergeShadow: THREE.Node<'float'> = float(0);

  function addForegroundTree(parent: THREE.Group, geometry: THREE.BufferGeometry, matrix: THREE.Matrix4) {
    const opacity = uniform(1);
    const fadeMat = spruceMat.clone();
    fadeMat.transparent = true;
    fadeMat.forceSinglePass = true;
    fadeMat.depthWrite = false;
    fadeMat.depthFunc = THREE.EqualDepth;
    fadeMat.opacityNode = opacity;
    disposables.push(fadeMat);
    const tree = new THREE.Mesh(geometry, spruceMat);
    tree.name = 'Foreground spruce';
    tree.applyMatrix4(matrix);
    const depth = new THREE.Mesh(geometry, depthMat);
    depth.applyMatrix4(matrix);
    depth.visible = false;
    parent.add(depth, tree);
    updateSpruces.push((eye, center, dt) => {
      const target = spruceVisibility(eye, center, tree.position, tree.scale.y, tree.scale.x);
      // A fast swipe may cross the entire transition band in one frame.
      const alpha = parent.visible
        ? THREE.MathUtils.clamp(target, opacity.value - dt * 9, opacity.value + dt * 6)
        : 0;
      opacity.value = alpha;
      tree.visible = alpha > 0;
      depth.visible = alpha > 0 && alpha < 1;
      tree.material = depth.visible ? fadeMat : spruceMat;
      if (depth.visible) {
        // Draw each depth/color pair together, back to front, after the tree lights.
        depth.renderOrder = 0.9 - eye.distanceTo(tree.position) * 0.004;
        tree.renderOrder = depth.renderOrder + 0.000001;
      }
    });

    // Match the two static shadow stamps, but fade with this exact tree.
    const { x, z } = tree.position;
    const height = tree.scale.y / 0.86;
    const stamp = (cx: number, cz: number, r: number) => {
      const delta = positionWorld.xz.sub(vec2(cx, cz)).div(r);
      const weight = float(1).sub(delta.dot(delta)).max(0);
      return weight.mul(weight).mul(weight);
    };
    const footprint = stamp(x, z, height * 0.52)
      .max(stamp(x + height * 0.21, z + height * 0.095, height * 0.46));
    vergeShadow = vergeShadow.max(footprint.mul(0.82).mul(opacity));
  }

  const isClearForSpruce = (x: number, z: number): boolean => {
    const r = Math.hypot(x, z);
    // Keep camera orbit corridor (15.5..28.5) & central snow lane clear
    if (r < 33.2) return false;
    // Keep winding village road corridor open along BOTH -Z and +Z
    if (z > -74 && z < 64) {
      const roadClearHalfW = Math.max(5.4, 15.5 - Math.abs(z) * 0.14);
      if (Math.abs(x) < roadClearHalfW) return false;
    }
    // Keep distant center mountain-pass vista open so Alpine peaks show over the far lane
    if (z < -52 && Math.abs(x) < 10.5) return false;
    for (const c of VILLAGE_COTTAGES) {
      if (Math.hypot(x - c.x, z - c.z) < c.size * 0.55 + 1.2) return false;
    }
    for (const l of STREETLAMPS) {
      if (Math.hypot(x - l.x, z - l.z) < 2.0) return false;
    }
    return true;
  };

  const cinemaWoods = new THREE.Group();
  cinemaWoods.name = 'Cinema valley forest';
  group.add(cinemaWoods);
  const batches = new Map<
    string,
    { parent: THREE.Group; detail: SpruceDetail; variant: number; isVerge: boolean; trees: THREE.Matrix4[] }
  >();
  const transform = new THREE.Object3D();
  const addSpruce = (x: number, z: number, height: number, parent = group, seed = random) => {
    const radius = Math.hypot(x, z);
    const isVerge = radius < 18;
    const variant = Math.floor(seed() * 4);
    const width = height * (0.76 + seed() * 0.33);
    const detail = isVerge && height > 4 ? 'near' : radius < (lowSpec ? 39 : 54) ? 'grove' : 'ridge';
    // Split the outer forest into sectors so offscreen instances can be culled together.
    const sector = Math.floor((Math.atan2(x, z) * 3) / Math.PI);
    const key = [parent.id, detail, variant, sector, isVerge].join('/');
    let batch = batches.get(key);
    if (!batch) {
      batch = { parent, detail, variant, isVerge, trees: [] };
      batches.set(key, batch);
    }
    transform.position.set(x, woodlandHeight(x, z) - height * 0.03, z);
    transform.scale.set(width, height * 0.86, width);
    transform.rotation.y = x * 53.1 + z * 24.7;
    transform.updateMatrix();
    batch.trees.push(transform.matrix.clone());
    if (isVerge) return;
    snowLight.shadow(x, z, height * 0.52, parent === cinemaWoods);
    snowLight.shadow(x + height * 0.21, z + height * 0.095, height * 0.46, parent === cinemaWoods);
  };

  // Small yard firs mark a few doors. The bulbs share the rail-light
  // batch and the same advancing wave, and are spaced around each crown.
  for (const site of VILLAGE_COTTAGES) {
    if (![1, 3, 7].includes(site.style) || site.size < 8) continue;
    const h = 2.6 * site.scale;
    const side = site.style === 7 ? -1 : 1;
    const dx = side * 2.97,
      dz = 3.86;
    const x = site.x + (Math.cos(site.yaw) * dx + Math.sin(site.yaw) * dz) * site.scale;
    const z = site.z + (Math.cos(site.yaw) * dz - Math.sin(site.yaw) * dx) * site.scale;
    addSpruce(x, z, h, group, yards);
    const base = woodlandHeight(x, z);
    for (let i = 0; i < 32; i++) {
      const a = i * 0.68;
      const t = i / 32;
      const r = h * (0.184 - 0.14 * t);
      festoonPoints.push(x + Math.cos(a) * r, base + h * (0.086 + t * 0.66), z + Math.sin(a) * r, a);
    }
  }

  // Stagger the low saplings on either side of the foreground fence.
  addSpruce(-10.8, 6.85, 6.85);
  addSpruce(-9.6, 5.5, 2.65);
  addSpruce(10.4, 6.75, 5.45);
  addSpruce(9.1, 5.5, 2.36);

  // Hero roadside/hillside spruces tucked right between cottages (outside r >= 29.6)
  for (const [hx, hz, hh] of [
    [-22.7, -21.6, 10.1],
    [-34.4, -33.1, 14.6],
    [-14.5, -32.8, 10.6],
    [-10.4, -47.2, 10.6],
    [22.9, -21.4, 8.2],
    [14.8, -33.4, 8.9],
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

  // A denser hillside and two framing trees recreate the painted valley composition.
  // A belt of smaller firs follows the lower contour in both modes.
  const belt = lowSpec ? 21 : 44;
  const hillside = createSeededRandom(739);
  for (const side of [-1, 1]) {
    for (let i = 0; i < belt; i++) {
      const x = side * (15 + (55 * (i + hillside())) / belt);
      const z = -58 - hillside() * 23;
      if (isClearForSpruce(x, z)) addSpruce(x, z, 5.8 + hillside() * 5.6);
    }
  }
  const density = lowSpec ? 38 : 58;
  for (const side of [-1, 1]) {
    for (let i = 0; i < density; i++) {
      const x = side * (14 + (59 * (i + random())) / density);
      const z = -54 - random() * 27;
      if (isClearForSpruce(x, z)) addSpruce(x, z, 5.8 + random() * 7, cinemaWoods);
    }
    addSpruce(side * 15.3, -8.3, side < 0 ? 8.75 : 7.35, cinemaWoods);
  }

  const models = new Map<string, THREE.BufferGeometry>();
  for (const { parent, detail, variant, trees, isVerge } of batches.values()) {
    const key = detail + variant;
    let geometry = models.get(key);
    if (!geometry) {
      geometry = buildSpruce(variant, detail, lowSpec);
      models.set(key, geometry);
      disposables.push(geometry);
    }
    if (isVerge) {
      for (const matrix of trees) addForegroundTree(parent, geometry, matrix);
      continue;
    }
    const forest = new THREE.InstancedMesh(geometry, spruceMat, trees.length);
    trees.forEach((matrix, i) => forest.setMatrixAt(i, matrix));
    forest.name = 'Snow spruce ' + detail;
    parent.add(forest);
    disposables.push(forest);
  }
  const terrain = createWoodlandTerrain(snowLight.map, vergeShadow);
  group.add(terrain.mesh);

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
    [0.15, -0.07],
    [0.15, 0.1],
    [0.115, 0.13],
    [0.103, 0.33],
    [0.068, 0.39],
    [0.06, 0.43],
    [0.047, 0.46],
    [0.035, 2.33],
    [0.061, 2.36],
    [0.061, 2.42],
    [0.045, 2.44],
    [0.076, 2.53],
    [0.136, 2.59],
    [0.136, 2.62],
  ];
  const postGeo = new THREE.LatheGeometry(
    postProfile.map(([r, y]) => new THREE.Vector2(r, y)),
    10,
  );
  const headGeo = new THREE.CylinderGeometry(0.173, 0.108, 0.35, 6);
  const capGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.22, 2.95),
      new THREE.Vector2(0.25, 2.99),
      new THREE.Vector2(0.085, 3.1),
      new THREE.Vector2(0.035, 3.17),
      new THREE.Vector2(0.045, 3.22),
      new THREE.Vector2(0, 3.29),
    ],
    6,
  );
  // Keep the six tapered lantern ribs, finial, cap and post in one draw.
  const metal: THREE.BufferGeometry[] = [postGeo, capGeo];
  for (let i = 0; i < 6; i++) {
    const phi = (i * Math.PI) / 3;
    const rib = new THREE.CylinderGeometry(0.014, 0.011, 0.377, 5);
    rib.rotateX(0.18);
    rib.translate(0, 2.78, 0.157);
    rib.rotateY(phi);
    metal.push(rib);
  }
  const finial = new THREE.SphereGeometry(0.049, 7, 5);
  finial.translate(0, 3.238, 0);
  metal.push(finial);
  const lanternGeo = mergeGeometries(metal);
  for (const g of metal) g.dispose();
  const lampHaloMat = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  {
    const r = length(uv().sub(0.5).mul(2.0));
    const halo = exp(r.mul(r).mul(-4.2)).mul(float(1.0).sub(smoothstep(0.62, 1.0, r)));
    lampHaloMat.colorNode = vec4(
      color(0xffc978).mul(0.82),
      halo.mul(uWorldAwake.mul(0.19).add(0.23)).mul(visibility),
    );
  }
  disposables.push(ironMat, lanternGeo, headGeo, lampHaloMat);

  const lampNodes: Array<{ r: number; bulbMat: THREE.MeshStandardNodeMaterial; halo: THREE.Sprite }> = [];

  for (const l of STREETLAMPS) {
    const gy = woodlandHeight(l.x, l.z);
    const lg = new THREE.Group();
    lg.position.set(l.x, gy, l.z);
    lg.scale.setScalar(l.scale);

    const frame = new THREE.Mesh(lanternGeo, ironMat);
    frame.renderOrder = 0.15;
    lg.add(frame);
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

    snowLight.lamp(l.x, l.z, 5.6 * l.scale);
    snowLight.shadow(l.x, l.z, 0.94);
    group.add(lg);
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

  const fencePostGeo = new THREE.CylinderGeometry(0.077, 0.094, 1.15, 7);
  const postSnowGeo = new THREE.SphereGeometry(0.105, 8, 6);
  const railGeo = new THREE.BoxGeometry(1, 0.08, 0.07);
  const railSnowGeo = new THREE.CylinderGeometry(0.057, 0.052, 1, 7);
  railSnowGeo.rotateZ(Math.PI / 2);
  disposables.push(woodMat, snowCapMat, fencePostGeo, postSnowGeo, railGeo, railSnowGeo);

  const addFenceLine = (x0: number, z0: number, x1: number, z1: number, segments: number) => {
    const pts: Array<{ x: number; y: number; z: number }> = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      const y = woodlandHeight(x, z);
      pts.push({ x, y, z });
      snowLight.shadow(x, z, 1.17);

      const post = new THREE.Mesh(fencePostGeo, woodMat);
      post.position.set(x, y + 0.48, z);
      group.add(post);

      const cap = new THREE.Mesh(postSnowGeo, snowCapMat);
      cap.scale.set(1, 0.55, 1);
      cap.position.set(x, y + 1.055, z);
      group.add(cap);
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
      const rotation = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(1, 0, 0),
        direction.normalize(),
      );

      for (const railH of [0.38, 0.78]) {
        const rail = new THREE.Mesh(railGeo, woodMat);
        rail.position.set(mx, my + railH, mz);
        rail.scale.set(len, 1, 1);
        rail.quaternion.copy(rotation);
        group.add(rail);

        const rSnow = new THREE.Mesh(railSnowGeo, snowCapMat);
        rSnow.position.set(mx, my + railH + 0.055, mz);
        rSnow.scale.set(len * 0.96, 1, 1);
        rSnow.quaternion.copy(rotation);
        group.add(rSnow);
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
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bulb = attribute('festoon', 'vec4');
  const bulbRadius = length(uv().sub(0.5).mul(2));
  const bulbR2 = bulbRadius.mul(bulbRadius);
  const filament = exp(bulbR2.mul(-32))
    .mul(4)
    .add(exp(bulbR2.mul(-4)).mul(0.38));
  const ignition = smoothstep(bulb.xz.length().sub(6), bulb.xz.length().add(4), uWaveRadius);
  const flicker = sin(uTime.mul(1.9).add(bulb.w)).mul(0.08).add(0.92);
  festoonMat.positionNode = bulb.xyz;
  const windowHalo = bulb.w.lessThan(0);
  festoonMat.scaleNode = windowHalo.select(bulb.w.negate(), float(0.43));
  const halo = exp(bulbR2.mul(-4.7)).mul(0.23);
  const intensity = windowHalo.select(halo, filament.mul(flicker));
  const power = windowHalo.select(ignition.mul(0.57).add(0.43), ignition.mul(0.69).add(0.31));
  festoonMat.colorNode = vec4(color(0xffb86a).mul(intensity), power);
  const lights = new THREE.Sprite(festoonMat);
  lights.geometry = lights.geometry.clone();
  lights.geometry.setAttribute('festoon', new THREE.InstancedBufferAttribute(new Float32Array(festoonPoints), 4));
  lights.count = festoonPoints.length / 4;
  lights.frustumCulled = false;
  group.add(lights);
  disposables.push(festoonMat, lights.geometry);

  // Subtle Opening Fairy-Dust Motes Around Foreground Gift Box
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
    moteBaseAttr.z.add(sin(motePhase.mul(0.55)).mul(0.4)),
  );
  const moteStarDist = distance(positionWorld, uHeroWorld);
  const moteStarCatch = exp(moteStarDist.mul(moteStarDist).mul(-0.05));
  const moteTwinkle = sin(uTime.mul(4.2).add(moteMotionAttr.y.mul(3.0)))
    .mul(0.35)
    .add(0.65);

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
    mMask.mul(moteMotionAttr.w.add(moteStarCatch.mul(0.4))).mul(uNearStar),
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

  function setTheme(next: ForestTheme) {
    cinema.value = next === 'woodland-cabin' ? 1 : 0;
    rangeMesh.scale.y = cinema.value ? 0.91 : 1;
    rangeMesh.position.y = SNOW_SURFACE_Y * (1 - rangeMesh.scale.y);
    cinemaWoods.visible = cinema.value === 1;
  }
  setTheme(theme);

  return {
    group,
    setTheme,
    update(
      seconds: number | null,
      elapsed: number,
      heroWorldPos: THREE.Vector3,
      opening: OpeningFrameState,
      stage: THREE.Group,
      eye: THREE.Vector3,
      worldAwake = 1,
      waveRadius = 160,
    ) {
      const dt = elapsed - uTime.value;
      uTime.value = elapsed;
      uWorldAwake.value = worldAwake;
      uWaveRadius.value = waveRadius;
      uHeroWorld.value.copy(heroWorldPos);
      uNearStar.value = seconds === null ? 0 : 1 - THREE.MathUtils.smoothstep(seconds, 1.1, 1.95);
      forestMotes.visible = uNearStar.value > 0.01;

      for (const update of updateSpruces) update(eye, stage.position, dt);
      terrain.update(heroWorldPos, seconds, cinema.value, opening, stage, worldAwake, waveRadius);

      // Sequential ignition of all 14 streetlamps along the winding lane as the light wave passes!
      for (let i = 0; i < lampNodes.length; i++) {
        const ln = lampNodes[i];
        const on = THREE.MathUtils.smoothstep(waveRadius, ln.r - 4, ln.r + 10);
        ln.bulbMat.emissiveIntensity = 0.75 + on * 1.55;
        const size = 1.95 + on * 1.24;
        ln.halo.scale.set(size, size, 1);
      }
    },
    dispose() {
      group.removeFromParent();
      for (const d of disposables) d.dispose();
      terrain.dispose();
    },
  };
}
