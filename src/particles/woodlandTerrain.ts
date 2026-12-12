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
  normalWorld,
  positionWorld,
  smoothstep,
  texture,
  uniform,
  varying,
  vec2,
  vec3,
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
  const valley = THREE.MathUtils.smoothstep(-z, 43, 77) * THREE.MathUtils.smoothstep(Math.abs(x), 12, 54);
  // Sheltered snow beside the fences. The level centre stays clear for the opening.
  const fenceX = Math.abs(x) - (11.48 - z * 0.145);
  const driftLine = Math.exp(-fenceX * fenceX * 0.43) * Math.exp(-((z - 1) ** 2) * 0.023);
  const shoulder = driftLine * (0.35 + 0.084 * Math.sin(1.4 * z + 0.3 * x) + 0.055 * Math.cos(2.7 * x));
  const verge = Math.exp(-Math.pow((Math.abs(x) - 10.4) * 0.53, 2) - Math.pow((z - 6.5) * 0.6, 2));
  const dune = meadow * Math.exp(-Math.pow((Math.abs(x) - 13.0) * 0.39, 2) - Math.pow((z + 4) * 0.17, 2));
  const slope =
    shoulder +
    verge * 0.24 +
    dune * (0.37 + 0.16 * Math.sin(1.77 * x + 0.37 * z)) +
    valley * (9 + 2.2 * Math.sin(0.16 * x) + 1.6 * Math.cos(0.21 * z));
  return SNOW_SURFACE_Y + slope + meadow * (0.15 + bank * (0.55 + drift) + hills * (2.6 + drift * 2.8));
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
    shadow: (x: number, z: number, r: number, cinemaOnly = false) => stamp(x, z, r, cinemaOnly ? 3 : 0, 0.82),
    window: (x: number, z: number, r: number) => stamp(x, z, r, 1, 0.86),
    lamp: (x: number, z: number, r: number) => stamp(x, z, r, 2, 1),
  };
}

// Sculpt deposits directly into the ground. Only touch rows and columns
// inside each drift, so their normals and lighting stay continuous at the edges.
function sculptWindrows(geometry: THREE.PlaneGeometry) {
  const pos = geometry.attributes.position;
  const stride = geometry.parameters.widthSegments + 1;
  function drift(x: number, z: number, rx: number, rz: number, height: number) {
    for (let row = 0; row < pos.count; row += stride) {
      const v = (pos.getZ(row) - z) / rz;
      if (Math.abs(v) > 1.22) continue;
      for (let i = row; i < row + stride; i++) {
        const u = (pos.getX(i) - x) / rx;
        if (Math.abs(u) > 1.22) continue;
        const ripple = 0.135 * Math.sin(5 * u + 3 * v + x) + 0.073 * Math.cos(4 * v - z);
        const weight = Math.max(0, 1 - (u * u + v * v) * (1 + ripple));
        pos.setY(i, pos.getY(i) + height * weight * weight);
      }
    }
  }
  for (const side of [-1, 1]) {
    const x = side < 0 ? -10.2 : 10.8;
    const z = side < 0 ? -2.5 : -2.2;
    drift(x, z, 0.78, 0.86, 0.081);
    drift(x - side * 0.86, z + 0.34, 0.57, 0.91, 0.103);
    drift(side * 11.9, -2.2, 1.61, 2.23, 0.31);
    drift(side * 11.35, 0.45, 1.19, 1.85, 0.21);
    drift(side * 10.1, 6.3, 2.22, 1.56, 0.26);
    drift(side * 8.75, 6.6, 1.12, 0.7, 0.22);
    drift(side * 8.2, 5.95, 0.58, 0.51, 0.135);
    drift(side * 14.7, -8.2, 2.58, 2.08, 0.31);
    drift(side * 14.1, -9.3, 1.12, 1.54, 0.34);
    for (let j = 0; j < 8; j++) {
      const cx = side * (21 - j * 1.24);
      drift(cx, -22.5 - j * 2.23, 1.93, 2.35, 0.38 + 0.17 * Math.sin(j * 8 + side));
      drift(cx, 22.5 + j * 2.23, 1.3, 2.15, 0.44);
    }
  }
}

export function createWoodlandTerrain(lightMap: THREE.DataTexture, vergeShadow: THREE.Node<'float'> = float(0)) {
  const geometry = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, 244, 220);
  geometry.rotateX(-Math.PI / 2);
  const vertices = geometry.attributes.position;
  // A gently expanding grid gives the fences and near trees smaller triangles.
  const concentrate = (d: number) => {
    const t = d / (TERRAIN_SIZE / 2);
    return d * (0.205 + 0.795 * t ** 6);
  };
  for (let i = 0; i < vertices.count; i++) {
    const x = concentrate(vertices.getX(i)),
      z = concentrate(vertices.getZ(i));
    vertices.setXYZ(i, x, woodlandHeight(x, z), z);
  }
  sculptWindrows(geometry);
  geometry.computeVertexNormals();
  const material = new THREE.MeshBasicNodeMaterial();
  const star = uniform(new THREE.Vector3());
  const arrivalLight = uniform(1);
  const warmth = uniform(0);
  const cinema = uniform(0);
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
  const wind = mx_noise_float(ground.mul(vec2(0.32, 1.43)).add(drift.mul(1.7)));
  const relief = drift.mul(0.111).add(wind.mul(0.054)).add(crust.mul(0.045)).add(grain.mul(detail).mul(0.048));
  const banks = smoothstep(SNOW_SURFACE_Y, SNOW_SURFACE_Y + 1.1, positionWorld.y);
  const slopeLight = normalWorld.dot(vec3(-0.72, 0.63, 0.29)).sub(0.63);
  const snow = mix(
    color(0x233659),
    color(0xa4bde2),
    banks.mul(0.1).add(0.226).add(relief.mul(0.68)).add(slopeLight.mul(0.58)).clamp(0.02, 0.98),
  );
  const sparkle = smoothstep(0.8, 0.96, grain).mul(detail).mul(0.36);

  // The fine grid around the plaza lets us evaluate nearby shadows per vertex.
  const shadow = lighting.r.max(lighting.a.mul(cinema)).max(varying(vergeShadow));
  const shadedSnow = snow.mul(float(1).sub(shadow.mul(0.83)));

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
  const snowGrounded = mix(shadedSnow, color(0x203756), treeShadow.mul(0.82));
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

  const windowLight = lighting.g.mul(cinema.mul(0.11).add(0.37)).mul(waveFront.mul(0.7).add(0.3));
  const litSlope = normalWorld.y.mul(0.73).add(0.27).add(slopeLight.mul(0.43));
  const contact = float(1).sub(shadow.mul(0.87)).mul(litSlope);
  const lampLight = lighting.b.mul(0.4).mul(waveFront.mul(0.7).add(0.3)).mul(contact);
  const illuminatedSnow = windowLight
    .add(lampLight)
    .add(boxPool)
    .add(starPool)
    .add(floorPool)
    .add(hitLight)
    .add(waveCrest)
    .mul(relief.mul(1.8).add(1));
  const moonTint = mix(color(0xffffff), color(0xe7dce6), cinema);
  const localSnow = snowGrounded
    .mul(snowDim)
    .mul(moonTint)
    .add(color(0xe8f6ff).mul(sparkle))
    .add(color(0xffca8e).mul(illuminatedSnow));
  const fogCol = mix(color(0x183153), color(0x273d61), uWorldAwake);
  material.colorNode = mix(localSnow, fogCol, smoothstep(34, 98, camDistance));

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = '3D moonlit snow village plaza';

  return {
    mesh,
    update(
      hero: THREE.Vector3,
      forestTime: number | null,
      cinemaBlend: number,
      opening: OpeningFrameState,
      stage: THREE.Group,
      worldAwake = 1,
      waveRadius = 160,
    ) {
      cinema.value = cinemaBlend;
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
