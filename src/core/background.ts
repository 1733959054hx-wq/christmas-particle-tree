import * as THREE from 'three/webgpu';
import {
  abs,
  color,
  exp,
  float,
  fract,
  length,
  mix,
  mx_noise_float,
  pow,
  screenUV,
  sin,
  smoothstep,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { ForestTheme } from './forestTheme';

export function createChristmasBackground(scene: THREE.Scene, initialTheme: ForestTheme) {
  const clipToWorld = uniform(new THREE.Matrix4());
  const eye = uniform(new THREE.Vector3());
  const starTime = uniform(0);
  const uFlash = uniform(0);
  const uWorldAwake = uniform(0);
  let targetCinema = initialTheme === 'woodland-cabin' ? 1 : 0;
  let currentCinema = targetCinema;
  const uCinemaMode = uniform(currentCinema);

  // --- 3D World-Ray Starry Night Sky + Subtle Aurora ---
  const ndc = vec2(screenUV.x.mul(2).sub(1), float(1).sub(screenUV.y.mul(2)));
  const point = clipToWorld.mul(vec4(ndc, 0.5, 1));
  const ray = point.xyz.div(point.w).sub(eye).normalize();
  const elev = ray.y;

  // Keep the horizon luminous enough to separate the alpine ridges even before the lights come on.
  const twilight = mix(float(0.56), float(1), uWorldAwake);
  const skyGrad = mix(
    color(0x536c97),
    mix(color(0x142547), color(0x040820), smoothstep(0.11, 0.42, elev)),
    smoothstep(-0.045, 0.27, elev),
  ).mul(twilight);

  // A folded, wind-driven veil. Its fine vertical striations move more slowly than the snow.
  const along = ray.x.mul(2.4).add(ray.z.mul(1.3));
  const folds = mx_noise_float(vec2(along.mul(1.35), ray.z.add(starTime.mul(0.024))));
  const curtain = elev.sub(0.243).sub(ray.x.mul(0.15)).add(folds.mul(0.07));
  const streak = mx_noise_float(vec2(along.mul(14).sub(starTime.mul(0.075)), elev.mul(1.8)));
  const veil = exp(curtain.mul(curtain).mul(-72))
    .mul(smoothstep(-0.046, 0.06, curtain))
    .mul(smoothstep(0.1, 0.29, elev))
    .mul(streak.mul(0.28).add(0.72));
  const auroraCol = mix(color(0x43cabb), color(0x6d74cb), smoothstep(0.01, 0.18, curtain));
  const skyWithAurora = skyGrad.add(auroraCol.mul(veil).mul(twilight).mul(0.13));

  // Two offset angular discs keep a slim crescent round at every aspect ratio and orbit angle.
  const moon = vec3(-0.362, 0.261, -1).normalize();
  const lunarDistance = length(ray.sub(moon));
  const earthshine = length(ray.sub(vec3(-0.353, 0.266, -1).normalize()));
  const disc = float(1).sub(smoothstep(0.0175, 0.019, lunarDistance));
  const sunlit = disc.mul(smoothstep(0.017, 0.0185, earthshine));
  const halo = exp(lunarDistance.mul(-15))
    .mul(0.09)
    .add(exp(lunarDistance.mul(-61)).mul(0.18));
  const moonlight = color(0xb5d9ff).mul(halo).add(color(0xffefd1).mul(sunlit).mul(1.35));

  const dome = vec2(ray.x, ray.z).div(elev.max(0.0).add(0.58));
  const starLayer = (cells: number, threshold: number, sharpness: number, bright: boolean) => {
    const grid = dome.mul(cells);
    const cell = grid.floor();
    const seed = fract(sin(cell.dot(vec2(12.9898, 78.233))).mul(43758.5453));
    const seedB = fract(sin(cell.dot(vec2(39.3467, 11.135))).mul(24634.6345));
    const jitter = vec2(seedB, fract(seed.mul(17.31)))
      .sub(0.5)
      .mul(bright ? 0.24 : 0.72);
    const local = grid.sub(cell).sub(0.5).sub(jitter);
    const dot = exp(local.dot(local).mul(-sharpness));
    const twinkle = sin(starTime.mul(0.95).add(seedB.mul(40.0)))
      .mul(0.24)
      .add(0.76);
    const present = smoothstep(threshold, 1.0, seed);
    const energy = bright ? pow(seedB, 6.0).mul(0.95).add(0.38) : seedB.mul(0.32).add(0.22);
    const flare = bright
      ? exp(abs(local.x).mul(-46.0))
          .mul(exp(abs(local.y).mul(-8.5)))
          .add(exp(abs(local.y).mul(-46.0)).mul(exp(abs(local.x).mul(-8.5))))
          .mul(0.45)
      : float(0.0);
    return dot.add(flare).mul(present).mul(twinkle).mul(energy);
  };

  const skyMask = smoothstep(0.02, 0.2, elev);
  const starDust = starLayer(79, 0.939, 140, false);
  const starBright = starLayer(24, 0.976, 66, true);
  // Stars stay crisp & sparkling even in the 15% dark midnight opening!
  const stars = starDust
    .mul(color(0xd4e4ff))
    .add(starBright.mul(color(0xfff3df)))
    .mul(skyMask)
    .mul(mix(float(0.92), float(1.0), uWorldAwake));
  const sky3D = skyWithAurora
    .add(auroraCol.mul(veil).mul(uCinemaMode).mul(0.17))
    .add(stars.mul(float(1).sub(disc)))
    .add(moonlight)
    .add(color(0xffd79b).mul(uFlash.mul(0.07)));

  const background = vec4(sky3D, 1.0);
  scene.backgroundNode = background;

  return {
    setTheme(next: ForestTheme) {
      targetCinema = next === 'woodland-cabin' ? 1 : 0;
    },
    update(dt: number, camera: THREE.PerspectiveCamera, flash: number, worldAwake: number) {
      const safeDt = Math.max(0.0001, Math.min(dt, 0.05));
      currentCinema += (targetCinema - currentCinema) * (1 - Math.exp(-9.0 * safeDt));
      uCinemaMode.value = Math.abs(targetCinema - currentCinema) < 0.002 ? targetCinema : currentCinema;

      uWorldAwake.value = worldAwake;
      camera.updateWorldMatrix(true, false);
      eye.value.setFromMatrixPosition(camera.matrixWorld);
      clipToWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      starTime.value += safeDt;
      uFlash.value = Math.max(0, flash);
    },
    dispose() {
      scene.backgroundNode = null;
      background.dispose();
    },
  };
}
