import * as THREE from 'three/webgpu';
import {
  cameraPosition,
  color,
  distance,
  exp,
  float,
  mix,
  mx_noise_float,
  positionWorld,
  sin,
  smoothstep,
  uniform,
  vec2,
} from 'three/tsl';
import { OPENING_IMPACT_COUNT, SNOW_SURFACE_Y, type OpeningFrameState } from '../core/openingChoreography';
import type { ForestTheme } from '../core/forestTheme';

export const CABIN_X = -19.1;
export const CABIN_Z = -27.4;

/** Preserved terrain height function for opening camera & unit test compatibility. */
export function woodlandHeight(x: number, z: number): number {
  const meadow = THREE.MathUtils.smoothstep(Math.hypot(x, z), 7, 25);
  const giftGlade = THREE.MathUtils.smoothstep(Math.hypot(x + 11.9, z + 40.5), 2.4, 6);
  const westBank = Math.exp(-(((x + 18) / 12) ** 2 + ((z + 22) / 19) ** 2));
  const eastBank = Math.exp(-(((x - 21) / 17) ** 2 + ((z + 30) / 20) ** 2));
  const drift = Math.sin(x * 0.18 + z * 0.082) * 0.31 + Math.sin(z * 0.21 - x * 0.12) * 0.21;
  const passageX =
    -11.9 - 2.2 * Math.exp(-(((z + 28) / 5.5) ** 2)) + 3.4 * Math.exp(-(((z + 15) / 7) ** 2));
  const passageEdge = THREE.MathUtils.smoothstep(Math.abs(x - passageX), 3.6, 6.5);
  const passageLength =
    THREE.MathUtils.smoothstep(z, -48, -37) * (1 - THREE.MathUtils.smoothstep(z, -15, -6));
  const passageRelief = THREE.MathUtils.lerp(1, passageEdge, passageLength);
  const northBank = Math.exp(-(((x - 5) / 20) ** 2 + ((z - 33) / 12) ** 2));
  return (
    SNOW_SURFACE_Y +
    (0.12 + northBank * 1.25 + westBank * 1.36 + eastBank * 0.8 + drift) * meadow * giftGlade * passageRelief
  );
}

/**
 * True 3D Undulating Moonlit Snow Village Plaza Ground:
 * Bright inviting cool moonlit snow with curving sleigh tracks, micro-frost diamond sparkle,
 * hero star landing ripples, warm Christmas tree floor reflection, and seamless horizon fog (#193252).
 */
export function createWoodlandTerrain(_theme: ForestTheme) {
  const geometry = new THREE.PlaneGeometry(216, 216, 120, 120);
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
  const drift = mx_noise_float(ground.mul(vec2(0.14, 0.22)));
  const driftX = mx_noise_float(ground.add(vec2(0.6, 0.0)).mul(vec2(0.14, 0.22)));
  const driftZ = mx_noise_float(ground.add(vec2(0.0, 0.6)).mul(vec2(0.14, 0.22)));
  const slopeLight = driftX
    .sub(drift)
    .mul(0.85)
    .add(driftZ.sub(drift).mul(0.65))
    .mul(2.4)
    .clamp(-0.35, 0.42);
  const fine = mx_noise_float(ground.mul(2.8));
  const moonbank = smoothstep(-4.6, -3.27, positionWorld.y);
  const moonRim = exp(positionWorld.y.add(3.59).abs().mul(-5)).mul(0.18);

  const snow = mix(
    color(0x4d6b8e),
    color(0xadc6de),
    moonbank.mul(0.42).add(moonRim).add(slopeLight).add(0.36).clamp(0, 1)
  ).mul(drift.mul(0.08).add(fine.mul(0.045)).add(1));
  const diamondSparkle = smoothstep(0.90, 0.99, mx_noise_float(ground.mul(6.2))).mul(0.16);

  // Continuous S-curving snow village lane running along Z from +48 through (0,0) into the distant valley (-58)
  const roadT = float(14.0).sub(ground.y).div(72.0).clamp(0.0, 1.0);
  const roadCenterX = float(-4.0)
    .mul(exp(roadT.mul(-4.5)))
    .add(sin(roadT.mul(3.9)).mul(1.85).mul(smoothstep(0.08, 0.45, roadT)));
  const roadHalfW = mix(float(2.4), float(1.05), smoothstep(0.05, 0.88, roadT));
  const distToRoad = ground.x.sub(roadCenterX);
  const rutOffset = roadHalfW.mul(0.42);
  const rut1 = exp(distToRoad.sub(rutOffset).pow(2).mul(-5.6));
  const rut2 = exp(distToRoad.add(rutOffset).pow(2).mul(-5.6));
  const rutRim = exp(distToRoad.abs().sub(roadHalfW.mul(0.95)).pow(2).mul(-4.2));
  const roadWindow = smoothstep(-58.0, -46.0, ground.y).mul(
    float(1.0).sub(smoothstep(38.0, 50.0, ground.y))
  );
  const snowWithRoad = mix(snow, color(0x314a6a), rut1.add(rut2).mul(0.42).mul(roadWindow)).add(
    color(0xcde0f4).mul(rutRim.mul(0.09).mul(roadWindow))
  );

  // Warm amber roadside curb glow flanking both sides of the winding lane + opening gift-box contact glow
  const curbDist = distToRoad.abs().sub(roadHalfW.mul(2.1));
  const roadsideWarm = exp(curbDist.mul(curbDist).mul(-0.045)).mul(0.11).mul(roadWindow);
  const boxDelta = ground.sub(vec2(-0.48, 6.2));
  const boxPool = exp(boxDelta.dot(boxDelta).mul(-0.18)).mul(arrivalLight).mul(0.34);

  const underStar = ground.sub(star.xz);
  const starPool = exp(underStar.dot(underStar).mul(-0.22))
    .mul(exp(star.y.sub(positionWorld.y).max(0).mul(-0.44)))
    .mul(arrivalLight)
    .mul(0.48);

  const treeR2 = ground.dot(ground);
  const distFromTree = treeR2.sqrt();
  const treeDelta = ground.sub(treeCenter);
  const treeLocalR2 = treeDelta.dot(treeDelta);
  const stageDistance = treeDelta.mul(vec2(0.92, 1.12));
  const waveFront = float(1.0).sub(smoothstep(uWaveRadius.sub(16.0), uWaveRadius.add(4.0), distFromTree));
  const snowDim = mix(float(0.15), float(1.0), waveFront.max(uWorldAwake.mul(0.28)).clamp(0.0, 1.0));
  const waveCrest = exp(distFromTree.sub(uWaveRadius).pow(2).mul(-0.022))
    .mul(smoothstep(0.8, 6.0, uWaveRadius))
    .mul(float(1.0).sub(smoothstep(95.0, 138.0, uWaveRadius)))
    .mul(0.24);

  const treeShadow = exp(treeLocalR2.mul(-0.088)).mul(warmth);
  const snowGrounded = mix(snowWithRoad, color(0x203756), treeShadow.mul(0.56));
  const floorPool = exp(stageDistance.dot(stageDistance).mul(-0.055)).mul(warmth).mul(0.16);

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

  const localSnow = snowGrounded
    .add(color(0xdcf0ff).mul(diamondSparkle))
    .add(color(0xf5b662).mul(roadsideWarm))
    .mul(snowDim)
    .add(color(0xf5b662).mul(boxPool))
    .add(color(0xffcd90).mul(starPool.add(floorPool).add(hitLight).add(waveCrest)));
  const fogCol = mix(color(0x020714), color(0x0e2240), uWorldAwake);
  material.colorNode = mix(localSnow, fogCol, smoothstep(48, 108, distance(positionWorld, cameraPosition)));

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
      geometry.dispose();
      material.dispose();
    },
  };
}
