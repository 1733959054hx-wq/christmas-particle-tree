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
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { ForestTheme } from './forestTheme';

const PLATE_ASPECT = 16 / 9;

export interface BackgroundLightingState {
  worldAwake: number;
  waveProgress: number;
  boxSpot: number;
  starSpot: number;
  heroScreenX: number;
  heroScreenY: number;
}

/**
 * Dual-Scene Hot-Swappable Background with Deep-Midnight -> Radial-Wave Awakening:
 * - 'moonlit-clearing' (3D): True 3D World-Ray Starry Sky + Aurora (stars stay crisp in dark opening!)
 * - 'woodland-cabin' (2D): Flat Cinema Masterplate (village-main.jpg) with starry sky preservation,
 *   gift-box warm halo, moving starlight spotlight & expanding radial awakening wave!
 */
export function createChristmasBackground(
  scene: THREE.Scene,
  _lowSpec = false,
  initialTheme: ForestTheme = 'moonlit-clearing'
) {
  const loader = new THREE.TextureLoader();
  const baseUrl = import.meta.env.BASE_URL;

  const configurePlate = (url: string): THREE.Texture => {
    const tex = loader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    return tex;
  };

  const mainTex = configurePlate(`${baseUrl}scenes/village-main.jpg`);

  const clipToWorld = uniform(new THREE.Matrix4());
  const eye = uniform(new THREE.Vector3());
  const starTime = uniform(0);
  const uFlash = uniform(0);
  const uAspect = uniform(PLATE_ASPECT);
  const uParallax = uniform(new THREE.Vector2(0, 0));
  const uZoom = uniform(1.025);
  const uWorldAwake = uniform(0.0);
  const uWaveProgress = uniform(0.0);
  const uHeroScreen = uniform(new THREE.Vector2(0.5, 0.72));
  const uStarSpot = uniform(0.0);
  const uBoxSpot = uniform(1.0);

  let targetCinema = initialTheme === 'woodland-cabin' ? 1 : 0;
  let currentCinema = targetCinema;
  const uCinemaMode = uniform(currentCinema);

  // --- 3D World-Ray Starry Night Sky + Subtle Aurora ---
  const ndc = vec2(screenUV.x.mul(2).sub(1), float(1).sub(screenUV.y.mul(2)));
  const point = clipToWorld.mul(vec4(ndc, 0.5, 1));
  const ray = point.xyz.div(point.w).sub(eye).normalize();
  const elev = ray.y;

  const skyGrad = mix(
    color(0x0e2240),
    mix(color(0x061329), color(0x020714), smoothstep(0.16, 0.72, elev)),
    smoothstep(-0.02, 0.24, elev)
  ).mul(mix(float(0.28), float(1.0), uWorldAwake));

  const auU = ray.x.mul(1.8).add(ray.z.mul(0.9));
  const auV = elev.sub(0.24).add(ray.x.mul(0.22));
  const auWarp = auV.add(mx_noise_float(vec3(auU.mul(1.6), starTime.mul(0.015), ray.z.mul(1.6))).mul(0.09));
  const ribbon1 = exp(auWarp.sub(0.05).pow(2).mul(-52.0));
  const ribbon2 = exp(auWarp.add(0.09).pow(2).mul(-68.0)).mul(0.75);
  const auCurtain = mx_noise_float(vec3(auU.mul(3.2), elev.mul(6.0).sub(starTime.mul(0.02)), ray.z.mul(3.2)))
    .mul(0.5)
    .add(0.5)
    .clamp(0.0, 1.0);
  const auFade = smoothstep(0.06, 0.28, elev).mul(float(1.0).sub(smoothstep(0.45, 0.85, elev)));
  const auroraCol = mix(color(0x278e82), color(0x52c2a4), auCurtain);
  const skyWithAurora = skyGrad.add(
    auroraCol
      .mul(ribbon1.add(ribbon2).mul(auCurtain).mul(auFade).mul(0.135).clamp(0.0, 0.14))
      .mul(mix(float(0.24), float(1.0), uWorldAwake))
  );

  const dome = vec2(ray.x, ray.z).div(elev.max(0.0).add(0.58));
  const starLayer = (cells: number, threshold: number, sharpness: number, bright: boolean) => {
    const grid = dome.mul(cells);
    const cell = grid.floor();
    const seed = fract(sin(cell.dot(vec2(12.9898, 78.233))).mul(43758.5453));
    const seedB = fract(sin(cell.dot(vec2(39.3467, 11.135))).mul(24634.6345));
    const jitter = vec2(seedB, fract(seed.mul(17.31))).sub(0.5).mul(bright ? 0.24 : 0.72);
    const local = grid.sub(cell).sub(0.5).sub(jitter);
    const dot = exp(local.dot(local).mul(-sharpness));
    const twinkle = sin(starTime.mul(0.95).add(seedB.mul(40.0))).mul(0.24).add(0.76);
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
  const starDust = starLayer(88, 0.92, 165, false);
  const starBright = starLayer(28, 0.968, 60, true);
  // Stars stay crisp & sparkling even in the 15% dark midnight opening!
  const stars = starDust
    .mul(color(0xd4e4ff))
    .add(starBright.mul(color(0xfff3df)))
    .mul(skyMask)
    .mul(mix(float(0.92), float(1.0), uWorldAwake));
  const sky3D = skyWithAurora.add(stars).add(color(0xffd79b).mul(uFlash.mul(0.07)));

  // --- 2D Cinema Masterplate with Starry-Sky Preservation & Radial Awakening Wave ---
  const wideScale = vec2(float(1.0), float(PLATE_ASPECT).div(uAspect));
  const tallScale = vec2(uAspect.div(float(PLATE_ASPECT)), float(1.0));
  const coverScale = uAspect.greaterThan(float(PLATE_ASPECT)).select(wideScale, tallScale).div(uZoom);
  const plateUv = screenUV
    .sub(vec2(0.5, 0.5))
    .mul(coverScale)
    .add(vec2(0.5, 0.5))
    .add(uParallax)
    .clamp(0.001, 0.999);
  const sampleUv = vec2(plateUv.x, float(1.0).sub(plateUv.y));
  const rawPlate = texture(mainTex, sampleUv).rgb;
  const plateLum = rawPlate.dot(vec3(0.299, 0.587, 0.114));
  const skyRegion = float(1.0).sub(smoothstep(0.28, 0.48, screenUV.y));
  const starPin = smoothstep(0.22, 0.5, plateLum).mul(skyRegion).mul(0.88);
  const nightPlate = rawPlate.mul(vec3(0.13, 0.15, 0.21));

  const boxDist = length(screenUV.sub(vec2(0.49, 0.72)).mul(vec2(1.15, 1.35)));
  const boxMask = exp(boxDist.mul(boxDist).mul(-12.0)).mul(uBoxSpot).mul(0.58);

  const starDist = length(screenUV.sub(uHeroScreen).mul(vec2(1.4, 1.0)));
  const starMask = exp(starDist.mul(starDist).mul(-18.0)).mul(uStarSpot).mul(0.72);

  const treeDist = length(screenUV.sub(vec2(0.5, 0.62)).mul(vec2(1.15, 1.0)));
  const waveR = uWaveProgress.mul(1.22);
  const waveMask = float(1.0).sub(smoothstep(waveR.sub(0.24), waveR.add(0.06), treeDist));
  const waveCrest = exp(treeDist.sub(waveR).pow(2).mul(-65.0))
    .mul(smoothstep(0.02, 0.15, uWaveProgress))
    .mul(float(1.0).sub(smoothstep(0.78, 1.0, uWaveProgress)))
    .mul(0.18);

  const wakeFactor = waveMask
    .max(uWorldAwake.mul(0.22))
    .max(boxMask)
    .max(starMask)
    .max(starPin)
    .clamp(0.0, 1.0);
  const plate2D = mix(nightPlate, rawPlate, wakeFactor)
    .add(color(0xffd088).mul(waveCrest.add(boxMask.mul(0.14)).add(starMask.mul(0.18))))
    .add(color(0xffd79b).mul(uFlash.mul(0.08)));

  const composed = mix(sky3D, plate2D, uCinemaMode);
  const background = vec4(composed, 1.0);
  scene.backgroundNode = background;

  return {
    setTheme(next: ForestTheme) {
      targetCinema = next === 'woodland-cabin' ? 1 : 0;
    },
    update(
      dt: number,
      camera: THREE.PerspectiveCamera,
      _plateBlend = 1,
      parallax?: THREE.Vector2,
      flash = 0,
      lighting?: BackgroundLightingState
    ) {
      const safeDt = Math.max(0.0001, Math.min(dt, 0.05));
      currentCinema += (targetCinema - currentCinema) * (1 - Math.exp(-9.0 * safeDt));
      uCinemaMode.value = Math.abs(targetCinema - currentCinema) < 0.002 ? targetCinema : currentCinema;

      uWorldAwake.value = lighting ? lighting.worldAwake : 1.0;
      uWaveProgress.value = lighting ? lighting.waveProgress : 1.0;
      uBoxSpot.value = lighting ? lighting.boxSpot : 0.0;
      uStarSpot.value = lighting ? lighting.starSpot : 0.0;
      if (lighting) {
        uHeroScreen.value.set(lighting.heroScreenX, lighting.heroScreenY);
      }

      camera.updateWorldMatrix(true, false);
      eye.value.setFromMatrixPosition(camera.matrixWorld);
      clipToWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      starTime.value += safeDt;
      uFlash.value = Math.max(0, flash);
      uAspect.value = Math.max(0.4, camera.aspect);
      if (parallax) {
        uParallax.value.set(
          THREE.MathUtils.clamp(parallax.x, -0.011, 0.011),
          THREE.MathUtils.clamp(parallax.y, -0.008, 0.008)
        );
      } else {
        uParallax.value.set(0, 0);
      }
    },
    dispose() {
      scene.backgroundNode = null;
      mainTex.dispose();
      background.dispose();
    },
  };
}
