import * as THREE from 'three/webgpu';
import {
  cameraPosition,
  color,
  distance,
  dot,
  exp,
  float,
  mix,
  mx_noise_float,
  positionWorld,
  sin,
  smoothstep,
  texture,
  uniform,
  vec2,
} from 'three/tsl';
import { OPENING_IMPACT_COUNT, SNOW_SURFACE_Y, type OpeningFrameState } from '../core/openingChoreography';
import { GIFT_BOX_POS } from '../core/starArrival';

export const CABIN_X = -19.1;
export const CABIN_Z = -27.4;

// Keep the central snow pad level, then bank the snow along the edges of the lane.
export function woodlandHeight(x: number, z: number): number {
  const meadow = THREE.MathUtils.smoothstep(Math.hypot(x, z), 7.5, 24);
  const bank = THREE.MathUtils.smoothstep(Math.abs(x), 4, 20);
  const hills = THREE.MathUtils.smoothstep(Math.hypot(x, z), 34, 78);
  const drift = Math.sin(x * 0.16 + z * 0.072) * 0.36 + Math.sin(z * 0.19 - x * 0.11) * 0.21;
  return SNOW_SURFACE_Y + meadow * (0.15 + bank * (0.55 + drift) + hills * (2.6 + drift * 2.8));
}

const TERRAIN_SIZE = 216;

// Fade the near verge as it moves between the camera and the tree. The far side of
// the same road stays visible, and the light pools follow the props around the bend.
export function vergeVisibility() {
  const radius = positionWorld.xz.length();
  const facing = dot(positionWorld.xz, cameraPosition.xz).div(radius.mul(cameraPosition.xz.length()).max(0.01));
  const foreground = float(1).sub(smoothstep(16, 22, radius));
  return float(1).sub(smoothstep(0.68, 0.86, facing).mul(foreground));
}

// Bake static footprints once. Sampling this map on the rolling snow keeps light and
// shadow attached to the drifts, including when looking across them at a grazing angle.
export function createSnowLighting() {
  const size = 512;
  const scale = size / TERRAIN_SIZE;
  const pixels = new Uint8Array(size * size * 4);
  const map = new THREE.DataTexture(pixels, size, size);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;

  function stamp(x: number, z: number, radius: number, channel: number, strength: number) {
    const cx = x * scale + size / 2;
    const cz = z * scale + size / 2;
    const r = radius * scale;
    for (let j = Math.max(0, Math.floor(cz - r)); j < Math.min(size, cz + r); j++) {
      for (let i = Math.max(0, Math.floor(cx - r)); i < Math.min(size, cx + r); i++) {
        const d2 = ((i + 0.5 - cx) ** 2 + (j + 0.5 - cz) ** 2) / (r * r);
        if (d2 >= 1) continue;
        const index = (j * size + i) * 4 + channel;
        pixels[index] = Math.max(pixels[index], Math.round(255 * strength * (1 - d2) ** 3));
      }
    }
  }
  return {
    map,
    shadow: (x: number, z: number, r: number) => stamp(x, z, r, 0, 0.72),
    window: (x: number, z: number, r: number) => stamp(x, z, r, 1, 0.86),
    lamp: (x: number, z: number, r: number) => stamp(x, z, r, 2, 1),
  };
}

export function createWoodlandTerrain(lightMap: THREE.DataTexture) {
  const geometry = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, 120, 120);
  geometry.rotateX(-Math.PI / 2);
  const vertices = geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    vertices.setY(i, woodlandHeight(vertices.getX(i), vertices.getZ(i)));
  }

  const material = new THREE.MeshBasicNodeMaterial();
  const star = uniform(new THREE.Vector3());
  const arrivalLight = uniform(1);
  const warmth = uniform(0);
  const uWorldAwake = uniform(0);
  const uWaveRadius = uniform(0);
  const treeCenter = uniform(new THREE.Vector2(0, 0));
  const impacts = Array.from({ length: OPENING_IMPACT_COUNT }, () => uniform(new THREE.Vector3(0, 0, -1)));
  const point = new THREE.Vector3();

  const ground = positionWorld.xz;
  const lighting = texture(lightMap, ground.div(TERRAIN_SIZE).add(0.5)).mul(vergeVisibility());
  const camDistance = distance(positionWorld, cameraPosition);
  const detail = float(1).sub(smoothstep(12, 40, camDistance));
  const drift = mx_noise_float(ground.mul(vec2(0.24, 0.49)));
  const crust = mx_noise_float(ground.mul(vec2(1.25, 2.4)));
  const grain = mx_noise_float(ground.mul(16));
  const relief = drift.mul(0.13).add(crust.mul(0.06)).add(grain.mul(detail).mul(0.06));
  const banks = smoothstep(SNOW_SURFACE_Y, SNOW_SURFACE_Y + 1.1, positionWorld.y);
  const snow = mix(color(0x344d79), color(0xa3c4e3), banks.mul(0.19).add(0.24).add(relief).clamp(0, 1));
  const sparkle = smoothstep(0.8, 0.96, grain).mul(detail).mul(0.36);

  // The two shallow runner tracks bend around the tree and disappear up the pass.
  const track = ground.x.add(sin(ground.y.mul(0.105).add(0.34)).mul(3.25))
    .add(drift.mul(0.08)).abs().sub(0.95);
  const rut = exp(track.mul(track).mul(-50));
  const lip = track.sub(0.19);
  const trackFade = float(1).sub(smoothstep(26, 58, camDistance));
  const tracks = exp(lip.mul(lip).mul(-42)).mul(0.13).sub(rut.mul(0.25)).mul(trackFade);
  const snowWithRoad = snow.mul(tracks.add(1)).mul(float(1).sub(lighting.r.mul(0.83)));

  const boxDelta = ground.sub(vec2(GIFT_BOX_POS.x, GIFT_BOX_POS.z));
  const boxPool = exp(boxDelta.dot(boxDelta).mul(-0.95)).mul(arrivalLight).mul(0.16);

  const underStar = ground.sub(star.xz);
  const starPool = exp(underStar.dot(underStar).mul(-0.68))
    .mul(exp(star.y.sub(positionWorld.y).max(0).mul(-0.44)))
    .mul(arrivalLight)
    .mul(0.21);

  const treeR2 = ground.dot(ground);
  const distFromTree = treeR2.sqrt();
  const treeDelta = ground.sub(treeCenter);
  const treeLocalR2 = treeDelta.dot(treeDelta);
  const stageDistance = treeDelta.mul(vec2(0.92, 1.12));
  const waveFront = float(1.0).sub(smoothstep(uWaveRadius.sub(16.0), uWaveRadius.add(4.0), distFromTree));
  const snowDim = mix(float(0.49), float(1.0), waveFront.max(uWorldAwake.mul(0.28)).clamp(0.0, 1.0));
  const waveCrest = exp(distFromTree.sub(uWaveRadius).pow(2).mul(-0.022))
    .mul(smoothstep(0.8, 6.0, uWaveRadius))
    .mul(float(1.0).sub(smoothstep(95.0, 138.0, uWaveRadius)))
    .mul(0.095);

  const treeShadow = exp(treeLocalR2.mul(-0.088)).mul(warmth);
  const snowGrounded = mix(snowWithRoad, color(0x203756), treeShadow.mul(0.82));
  const floorPool = exp(stageDistance.dot(stageDistance).mul(-0.068)).mul(warmth).mul(0.22);

  let hitLight: typeof floorPool = float(0);
  for (const impact of impacts) {
    const delta = ground.sub(impact.xy);
    const radius = delta.dot(delta).sqrt();
    const age = impact.z.max(0);
    const onset = smoothstep(0, 0.045, age);
    const wave = exp(radius.sub(age.mul(2.2)).pow(2).mul(-24))
      .mul(float(1).sub(smoothstep(0.12, 1, age)))
      .mul(0.18);
    const contact = exp(radius.pow(2).mul(-3.2))
      .mul(float(1).sub(smoothstep(0.03, 0.35, age)))
      .mul(0.3);
    hitLight = hitLight.add(contact.add(wave).mul(onset));
  }

  const windowLight = lighting.g.mul(0.26).mul(waveFront.mul(0.7).add(0.3));
  const lampLight = lighting.b.mul(0.34).mul(waveFront.mul(0.7).add(0.3));
  const illuminatedSnow = windowLight.add(lampLight).add(boxPool).add(starPool)
    .add(floorPool).add(hitLight).add(waveCrest).mul(relief.mul(1.8).add(1));
  const localSnow = snowGrounded.mul(snowDim)
    .add(color(0xe8f6ff).mul(sparkle))
    .add(color(0xffbe80).mul(illuminatedSnow));
  const fogCol = mix(color(0x183153), color(0x354f78), uWorldAwake);
  material.colorNode = mix(localSnow, fogCol, smoothstep(28, 94, camDistance));

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = '3D moonlit snow village plaza';

  return {
    mesh,
    update(
      hero: THREE.Vector3,
      forestTime: number | null,
      _cabinBlend: number,
      opening: OpeningFrameState,
      stage: THREE.Group,
      worldAwake = 1,
      waveRadius = 160
    ) {
      star.value.copy(hero);
      arrivalLight.value = forestTime === null ? 0 : 1 - THREE.MathUtils.smoothstep(forestTime, 1.4, 2.05);
      warmth.value = opening.snowGlow;
      uWorldAwake.value = worldAwake;
      uWaveRadius.value = waveRadius;
      treeCenter.value.set(stage.position.x, stage.position.z);
      for (const [i, impact] of opening.ripples.entries()) {
        point.set(impact.x, SNOW_SURFACE_Y, impact.z);
        stage.localToWorld(point);
        impacts[i].value.set(point.x, point.z, impact.progress);
      }
    },
    dispose() {
      lightMap.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
