import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { ForestTheme } from './forestTheme';
import type { GiftUnboxFrame, StarArrivalFrame } from './starArrival';

export interface SceneBundle {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  stageGroup: THREE.Group;
  resize: (width: number, height: number) => void;
  setSceneMode: (theme: ForestTheme) => void;
  setWorldLight: (level: number) => void;
  frameArrival: (
    shot: StarArrivalFrame | null,
    ceremonyTime: number,
    unbox?: GiftUnboxFrame | null
  ) => THREE.PerspectiveCamera;
  frameGift: (progress: number) => void;
  getParallax: (out: THREE.Vector2) => THREE.Vector2;
  resetStageRotation: () => void;
  updateCameraRig: (
    dt: number,
    audioMid: number,
    palm: { x: number; y: number } | null
  ) => void;
  dispose: () => void;
}

export function createSceneBundle(
  domElement: HTMLElement,
  width: number,
  height: number
): SceneBundle {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020614);

  // Warm-champagne & crystal-white studio jewelry lighting harmonizing tree, gifts & crystal star
  const hemiLight = new THREE.HemisphereLight(0xc2dcff, 0x1c1426, 1.15);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.85);
  keyLight.position.set(-7, 11, 9);
  scene.add(keyLight);

  const rimFillLight = new THREE.DirectionalLight(0xd8e8ff, 1.15);
  rimFillLight.position.set(8, 6, 8);
  scene.add(rimFillLight);

  const treeWarmLight = new THREE.PointLight(0xffcb80, 3.2, 18, 1.45);
  treeWarmLight.position.set(0, -1.4, 2.4);
  scene.add(treeWarmLight);

  let activeTheme: ForestTheme = 'moonlit-clearing';

  const computeIdealDistance = (w: number, h: number): number => {
    const aspect = Math.max(1, w) / Math.max(1, h);
    const desktopBase = activeTheme === 'woodland-cabin' ? 22.5 : 22.1;
    const maxDist = activeTheme === 'woodland-cabin' ? 30.5 : 28.5;
    if (aspect >= 0.85) return desktopBase;
    return Math.min(maxDist, desktopBase * (0.86 / Math.max(0.46, aspect)));
  };

  const initialZ = computeIdealDistance(width, height);
  const camera = new THREE.PerspectiveCamera(44, Math.max(1, width) / Math.max(1, height), 0.1, 220);
  const arrivalCamera = new THREE.PerspectiveCamera(42, camera.aspect, 0.1, 220);
  const arrivalTarget = new THREE.Vector3();
  camera.position.set(0, 1.05, initialZ);

  const controls = new OrbitControls(camera, domElement);
  controls.target.set(0, 0.15, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.enablePan = false;
  controls.minDistance = 15.5;
  controls.maxDistance = 28.5;
  controls.minPolarAngle = Math.PI * 0.38;
  controls.maxPolarAngle = Math.PI * 0.502;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 0.85;
  controls.update();

  const stageGroup = new THREE.Group();
  scene.add(stageGroup);

  let yawSpeed = 0.13;
  let autoSpinAngle = 0;
  let lastAspectPortrait = width < height;
  let viewportWidth = Math.max(1, width);
  let viewportHeight = Math.max(1, height);
  let letterProgress = 0;
  let framedDistance = initialZ;
  const viewDirection = new THREE.Vector3();
  const shiftDir = new THREE.Vector3(-1, 0, 0);
  let hasShiftDir = false;

  const updateFraming = (adjustDistance: boolean, updateOrbit = false): void => {
    const aspect = viewportWidth / viewportHeight;
    const base = computeIdealDistance(viewportWidth, viewportHeight);
    const maxDist = activeTheme === 'woodland-cabin' ? 30.5 : 28.5;
    const giftDistance = Math.max(base, Math.min(maxDist, 34.0 / Math.max(0.85, aspect)));
    const wantedDistance = THREE.MathUtils.lerp(base, giftDistance, letterProgress);
    controls.target.y = 0.15;
    if (adjustDistance && Math.abs(wantedDistance - framedDistance) > 1e-5) {
      viewDirection.copy(camera.position).sub(controls.target);
      const orbitDistance = (viewDirection.length() * wantedDistance) / framedDistance;
      viewDirection.setLength(THREE.MathUtils.clamp(orbitDistance, controls.minDistance, controls.maxDistance));
      camera.position.copy(controls.target).add(viewDirection);
      if (updateOrbit) controls.update();
    }
    framedDistance = wantedDistance;
    camera.aspect = aspect;

    // Shift ONLY the Christmas tree stageGroup to screen-left so 3D & 2D backgrounds stay stationary!
    if (letterProgress <= 1e-4) {
      hasShiftDir = false;
      stageGroup.position.set(0, 0, 0);
    } else {
      if (!hasShiftDir) {
        const fx = controls.target.x - camera.position.x;
        const fz = controls.target.z - camera.position.z;
        const len = Math.hypot(fx, fz);
        if (len > 1e-4) {
          shiftDir.set(fz / len, 0, -fx / len);
        } else {
          shiftDir.set(-1, 0, 0);
        }
        hasShiftDir = true;
      }
      const halfW = wantedDistance * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * aspect;
      const shiftMag = aspect >= 1.2 ? Math.min(3.5, halfW * 0.185) * letterProgress : 0;
      stageGroup.position.set(shiftDir.x * shiftMag, 0, shiftDir.z * shiftMag);
    }
    treeWarmLight.position.set(stageGroup.position.x, -1.4, stageGroup.position.z + 2.4);
  };

  const frameGift = (progress: number): void => {
    const clamped = Math.max(0, Math.min(1, progress));
    if (Math.abs(clamped - letterProgress) < 1e-6) return;
    letterProgress = clamped;
    updateFraming(true, false);
  };

  const frameArrival = (
    shot: StarArrivalFrame | null,
    _ceremonyTime: number,
    unbox: GiftUnboxFrame | null = null
  ): THREE.PerspectiveCamera => {
    controls.enabled = !shot && !unbox;
    if (unbox && unbox.state !== 'done') {
      stageGroup.updateWorldMatrix(true, false);
      arrivalCamera.position.set(unbox.eye.x, unbox.eye.y, unbox.eye.z);
      stageGroup.localToWorld(arrivalCamera.position);
      arrivalTarget.set(unbox.target.x, unbox.target.y, unbox.target.z);
      stageGroup.localToWorld(arrivalTarget);
      arrivalCamera.lookAt(arrivalTarget);
      arrivalCamera.fov = unbox.fov;
      arrivalCamera.updateProjectionMatrix();
      return arrivalCamera;
    }

    if (!shot) {
      return camera;
    }

    const pullBack = THREE.MathUtils.smoothstep(shot.progress, 0.45, 1);
    stageGroup.updateWorldMatrix(true, false);
    arrivalCamera.position.set(shot.eye.x, shot.eye.y, shot.eye.z);
    stageGroup.localToWorld(arrivalCamera.position);
    arrivalTarget.set(shot.target.x, shot.target.y, shot.target.z);
    stageGroup.localToWorld(arrivalTarget);
    arrivalCamera.lookAt(arrivalTarget);
    arrivalCamera.fov = shot.fov;
    arrivalCamera.updateProjectionMatrix();
    if (pullBack > 0) {
      arrivalCamera.position.lerp(camera.position, pullBack);
      arrivalCamera.quaternion.slerp(camera.quaternion, pullBack);
      arrivalCamera.fov = THREE.MathUtils.lerp(shot.fov, camera.fov, pullBack);
      arrivalCamera.updateProjectionMatrix();
    }
    return arrivalCamera;
  };

  const resize = (nextW: number, nextH: number): void => {
    viewportWidth = Math.max(1, nextW);
    viewportHeight = Math.max(1, nextH);
    arrivalCamera.aspect = viewportWidth / viewportHeight;
    arrivalCamera.updateProjectionMatrix();
    const nowPortrait = viewportWidth < viewportHeight;
    updateFraming(letterProgress > 0 || nowPortrait !== lastAspectPortrait, true);
    lastAspectPortrait = nowPortrait;
  };

  const updateCameraRig = (
    dt: number,
    audioMid: number,
    palm: { x: number; y: number } | null
  ): void => {
    // Horizontal spin only: the tree never tilts toward or away from the viewer.
    const horizontal = palm?.x ?? 0;
    const steer = THREE.MathUtils.smoothstep(Math.abs(horizontal), 0.09, 0.63) * Math.sign(horizontal);
    const targetSpeed = palm ? steer * 2.3 : 0.13 + audioMid * 0.36;
    yawSpeed += (targetSpeed - yawSpeed) * (1 - Math.exp(-9 * dt));
    autoSpinAngle += dt * yawSpeed;
    stageGroup.rotation.y = autoSpinAngle;
    controls.update();
  };

  const dispose = (): void => {
    controls.dispose();
  };

  const getParallax = (out: THREE.Vector2): THREE.Vector2 => {
    const az = controls.getAzimuthalAngle();
    const pol = controls.getPolarAngle();
    return out.set(
      Math.sin(az) * 0.024,
      THREE.MathUtils.clamp((pol - Math.PI * 0.485) * 0.2, -0.012, 0.012)
    );
  };

  const setSceneMode = (theme: ForestTheme): void => {
    activeTheme = theme;
    if (theme === 'woodland-cabin') {
      controls.minAzimuthAngle = -0.34;
      controls.maxAzimuthAngle = 0.34;
      controls.minDistance = 16.0;
      controls.maxDistance = 30.5;
      controls.minPolarAngle = Math.PI * 0.445;
      controls.maxPolarAngle = Math.PI * 0.515;
      const az = controls.getAzimuthalAngle();
      if (Math.abs(az) > 0.36) {
        camera.position.set(0, 1.05, framedDistance);
      }
      updateFraming(true, true);
    } else {
      controls.minAzimuthAngle = -Infinity;
      controls.maxAzimuthAngle = Infinity;
      controls.minDistance = 15.5;
      controls.maxDistance = 28.5;
      controls.minPolarAngle = Math.PI * 0.38;
      controls.maxPolarAngle = Math.PI * 0.502;
      updateFraming(true, true);
    }
  };

  const setWorldLight = (level: number): void => {
    const t = THREE.MathUtils.clamp(level, 0, 1);
    hemiLight.intensity = THREE.MathUtils.lerp(0.22, 1.15, t);
    keyLight.intensity = THREE.MathUtils.lerp(0.28, 1.85, t);
    rimFillLight.intensity = THREE.MathUtils.lerp(0.22, 1.15, t);
    treeWarmLight.intensity = THREE.MathUtils.lerp(0.0, 3.2, t);
  };

  return {
    scene,
    camera,
    controls,
    stageGroup,
    resize,
    setSceneMode,
    setWorldLight,
    frameArrival,
    frameGift,
    getParallax,
    resetStageRotation() {
      autoSpinAngle = 0;
      yawSpeed = 0.13;
      stageGroup.rotation.y = 0;
      stageGroup.position.set(0, 0, 0);
      hasShiftDir = false;
      treeWarmLight.position.set(0, -1.4, 2.4);
    },
    updateCameraRig,
    dispose,
  };
}
