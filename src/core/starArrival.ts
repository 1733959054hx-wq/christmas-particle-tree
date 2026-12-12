import { SNOW_SURFACE_Y, STAR_FALL_ENTRY_VELOCITY, STAR_FALL_START, type Vec3Tuple } from './openingChoreography';

export const APPROACH_DURATION_SEC = 2.6;
export const UNBOX_DURATION_SEC = 1.95;
export const STAR_ARRIVAL_DURATION_SEC = 2.05;
export const STAR_FOREST_EXIT_SEC = 1.55;
export const STAR_BRANCH_BRUSH_SEC = 0.75;

/** World-local position of the 3D crimson gift box resting on the foreground village snowbank. */
export const GIFT_BOX_POS: Readonly<Vec3Tuple> = {
  x: -0.48,
  y: SNOW_SURFACE_Y,
  z: 6.2,
};

export interface CameraPose {
  eye: Vec3Tuple;
  target: Vec3Tuple;
  fov: number;
}

export interface GiftUnboxFrame {
  state: 'waiting' | 'unboxing' | 'done';
  progress: number;
  ribbonUnwrap: number;
  lidOpen: number;
  lidFlight: number;
  wallBloom: number;
  boxDissolve: number;
  cardFade: number;
  shockwave: number;
  boxBounce: number;
  beamIntensity: number;
  starVisible: boolean;
  starPos: Vec3Tuple;
  starSpinBoost: number;
  eye: Vec3Tuple;
  target: Vec3Tuple;
  fov: number;
}

export interface StarArrivalFrame {
  progress: number;
  hero: Vec3Tuple;
  heroVelocity: Vec3Tuple;
  eye: Vec3Tuple;
  target: Vec3Tuple;
  roll: number;
  fov: number;
}

// Elevated village-lane entrance vantage gliding gently down the snow tracks to the gift box
const INTRO_EYE: Readonly<Vec3Tuple> = { x: -1.1, y: 0.65, z: 18.2 };
const INTRO_TARGET: Readonly<Vec3Tuple> = { x: 0.0, y: -2.55, z: 1.5 };
const INTRO_FOV = 44.0;

// Hero close-up framing of the grounded crimson gift box & parchment card (3D)
const WAIT_EYE: Readonly<Vec3Tuple> = { x: 0.0, y: -2.3, z: 12.25 };
const WAIT_TARGET: Readonly<Vec3Tuple> = { x: 0.16, y: -3.46, z: 6.2 };
const WAIT_FOV = 42.0;

// Grounded static framing for 2D Cinema Masterplate (zero high-to-low glide over static 2D photo,
// placing the gift box & card snugly lower on the foreground snow mound without blocking the lane)
const WAIT_2D_EYE: Readonly<Vec3Tuple> = { x: 0.0, y: -1.92, z: 14.35 };
const WAIT_2D_TARGET: Readonly<Vec3Tuple> = { x: 0.16, y: -2.92, z: 6.2 };
const WAIT_2D_FOV = 42.0;

const ARRIVAL_START_EYE: Readonly<Vec3Tuple> = { x: 0.35, y: -0.95, z: 15.6 };
const ARRIVAL_START_TARGET: Readonly<Vec3Tuple> = { x: -0.35, y: -1.65, z: 2.8 };
const ARRIVAL_START_FOV = 42.8;

const MAIN_STAGE_EYE: Readonly<Vec3Tuple> = { x: 0.0, y: 1.05, z: 24.2 };
const MAIN_STAGE_TARGET: Readonly<Vec3Tuple> = { x: 0.0, y: 0.15, z: 0.0 };

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function ease(from: number, to: number, time: number): number {
  const p = Math.max(0, Math.min(1, (time - from) / (to - from)));
  return p * p * (3 - 2 * p);
}

function smootherstep(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function elasticOut(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  if (c === 0 || c === 1) return c;
  return 1 + Math.pow(2, -8.5 * c) * Math.sin((c * 9.5 - 0.75) * ((2 * Math.PI) / 3)) * 0.28;
}

interface PathKey {
  time: number;
  position: Vec3Tuple;
  velocity: Vec3Tuple;
}

// Express 2.05s sweeping village swoop directly from the blooming gift box into the spiral base!
const HORIZON: PathKey = {
  time: 0,
  position: { x: -1.15, y: -1.55, z: 4.85 },
  velocity: { x: -3.2, y: 2.0, z: -3.8 },
};

const MID_SWOOP: PathKey = {
  time: 1.02,
  position: { x: -3.4, y: 1.25, z: -1.2 },
  velocity: { x: 4.8, y: -0.4, z: -0.5 },
};

const HANDOFF: PathKey = {
  time: STAR_ARRIVAL_DURATION_SEC,
  position: STAR_FALL_START,
  velocity: STAR_FALL_ENTRY_VELOCITY,
};

function evalHermite(first: PathKey, last: PathKey, t: number): { pos: Vec3Tuple; vel: Vec3Tuple } {
  const span = last.time - first.time;
  const s = (t - first.time) / span;
  const s2 = s * s;
  const s3 = s2 * s;

  const posAxis = (axis: keyof Vec3Tuple): number =>
    (2 * s3 - 3 * s2 + 1) * first.position[axis] +
    (s3 - 2 * s2 + s) * span * first.velocity[axis] +
    (-2 * s3 + 3 * s2) * last.position[axis] +
    (s3 - s2) * span * last.velocity[axis];

  const velAxis = (axis: keyof Vec3Tuple): number =>
    ((6 * s2 - 6 * s) * first.position[axis] +
      (3 * s2 - 4 * s + 1) * span * first.velocity[axis] +
      (-6 * s2 + 6 * s) * last.position[axis] +
      (3 * s2 - 2 * s) * span * last.velocity[axis]) /
    span;

  return {
    pos: { x: posAxis('x'), y: posAxis('y'), z: posAxis('z') },
    vel: { x: velAxis('x'), y: velAxis('y'), z: velAxis('z') },
  };
}

const UNBOX_HOVER: PathKey = {
  time: 1.18,
  position: { x: -0.58, y: SNOW_SURFACE_Y + 2.55, z: 5.9 },
  velocity: { x: -0.65, y: 0.7, z: -1.35 },
};

const UNBOX_LAUNCH: PathKey = {
  time: UNBOX_DURATION_SEC,
  position: HORIZON.position,
  velocity: HORIZON.velocity,
};

export function evaluateGiftUnbox(
  seconds: number,
  opened: boolean,
  waitElapsed = APPROACH_DURATION_SEC,
  startPose?: CameraPose,
  is2D = false
): GiftUnboxFrame {
  if (!opened) {
    if (is2D) {
      return {
        state: 'waiting',
        progress: 0,
        ribbonUnwrap: 0,
        lidOpen: 0,
        lidFlight: 0,
        wallBloom: 0,
        boxDissolve: 0,
        cardFade: 0,
        shockwave: 0,
        boxBounce: 0,
        beamIntensity: 0,
        starVisible: false,
        starPos: { x: GIFT_BOX_POS.x, y: GIFT_BOX_POS.y + 0.45, z: GIFT_BOX_POS.z },
        starSpinBoost: 0,
        eye: { ...WAIT_2D_EYE },
        target: { ...WAIT_2D_TARGET },
        fov: WAIT_2D_FOV,
      };
    }

    const approach = smootherstep(waitElapsed / APPROACH_DURATION_SEC);
    const breathTime = Math.max(0, waitElapsed - APPROACH_DURATION_SEC);
    const breathFade = Math.min(1, breathTime / 1.2);
    const breathX = Math.sin(breathTime * 0.65) * 0.05 * breathFade;
    const breathY = Math.sin(breathTime * 0.9) * 0.025 * breathFade;

    return {
      state: 'waiting',
      progress: 0,
      ribbonUnwrap: 0,
      lidOpen: 0,
      lidFlight: 0,
      wallBloom: 0,
      boxDissolve: 0,
      cardFade: 0,
      shockwave: 0,
      boxBounce: 0,
      beamIntensity: 0,
      starVisible: false,
      starPos: { x: GIFT_BOX_POS.x, y: GIFT_BOX_POS.y + 0.45, z: GIFT_BOX_POS.z },
      starSpinBoost: 0,
      eye: {
        x: mix(INTRO_EYE.x, WAIT_EYE.x, approach) + breathX,
        y: mix(INTRO_EYE.y, WAIT_EYE.y, approach) + breathY,
        z: mix(INTRO_EYE.z, WAIT_EYE.z, approach),
      },
      target: {
        x: mix(INTRO_TARGET.x, WAIT_TARGET.x, approach),
        y: mix(INTRO_TARGET.y, WAIT_TARGET.y, approach),
        z: mix(INTRO_TARGET.z, WAIT_TARGET.z, approach),
      },
      fov: mix(INTRO_FOV, WAIT_FOV, approach),
    };
  }

  const t = Math.max(0, Math.min(UNBOX_DURATION_SEC, seconds));
  const progress = t / UNBOX_DURATION_SEC;

  let boxBounce = 0;
  if (t < 0.42) {
    boxBounce = -Math.sin((t / 0.42) * Math.PI) * 0.14;
  } else if (t < 0.76) {
    const u = (t - 0.42) / 0.34;
    boxBounce = Math.sin(u * Math.PI * 1.5) * Math.exp(-u * 3.8) * 0.13;
  }

  const ribbonUnwrap = ease(0.0, 0.48, t);
  const lidOpen = t < 0.42 ? 0 : elasticOut((t - 0.42) / 0.45);
  const lidFlight = ease(0.42, 1.25, t);
  const shockwave = ease(0.42, 1.35, t);
  const beamIntensity = ease(0.42, 0.66, t) * (1 - ease(1.1, 1.85, t));
  const cardFade = ease(0.25, 1.05, t);
  const wallBloom = ease(0.85, 1.85, t);
  const boxDissolve = ease(0.95, 1.9, t);

  const starVisible = t >= 0.46;
  let starPos: Vec3Tuple = { x: GIFT_BOX_POS.x, y: GIFT_BOX_POS.y + 0.5, z: GIFT_BOX_POS.z };
  let starSpinBoost = 0;

  if (t >= 0.46 && t < UNBOX_HOVER.time) {
    const u = (t - 0.46) / (UNBOX_HOVER.time - 0.46);
    const popArc = 1 - Math.pow(1 - u, 2.7);
    const overshoot = Math.sin(u * Math.PI) * 0.28;
    starPos = {
      x: mix(GIFT_BOX_POS.x, UNBOX_HOVER.position.x, u) + Math.sin(u * Math.PI) * 0.12,
      y: mix(GIFT_BOX_POS.y + 0.5, UNBOX_HOVER.position.y, popArc) + overshoot,
      z: mix(GIFT_BOX_POS.z, UNBOX_HOVER.position.z, u * u),
    };
    starSpinBoost = Math.sin(u * Math.PI) * 5.2;
  } else if (t >= UNBOX_HOVER.time) {
    const seg = evalHermite(UNBOX_HOVER, UNBOX_LAUNCH, t);
    starPos = seg.pos;
    starSpinBoost = (1 - (t - UNBOX_HOVER.time) / (UNBOX_DURATION_SEC - UNBOX_HOVER.time)) * 2.2;
  }

  const fromEye = startPose?.eye ?? (is2D ? WAIT_2D_EYE : WAIT_EYE);
  const fromTarget = startPose?.target ?? (is2D ? WAIT_2D_TARGET : WAIT_TARGET);
  const fromFov = startPose?.fov ?? (is2D ? WAIT_2D_FOV : WAIT_FOV);
  const camGlide = ease(0.42, UNBOX_DURATION_SEC, t);
  const eye: Vec3Tuple = {
    x: mix(fromEye.x, ARRIVAL_START_EYE.x, camGlide),
    y: mix(fromEye.y, ARRIVAL_START_EYE.y, camGlide),
    z: mix(fromEye.z, ARRIVAL_START_EYE.z, camGlide),
  };
  const target: Vec3Tuple = {
    x: mix(fromTarget.x, ARRIVAL_START_TARGET.x, camGlide),
    y: mix(fromTarget.y, ARRIVAL_START_TARGET.y, camGlide),
    z: mix(fromTarget.z, ARRIVAL_START_TARGET.z, camGlide),
  };
  const fov = mix(fromFov, ARRIVAL_START_FOV, camGlide);

  return {
    state: seconds >= UNBOX_DURATION_SEC ? 'done' : 'unboxing',
    progress,
    ribbonUnwrap,
    lidOpen,
    lidFlight,
    wallBloom,
    boxDissolve,
    cardFade,
    shockwave,
    boxBounce,
    beamIntensity,
    starVisible,
    starPos,
    starSpinBoost,
    eye,
    target,
    fov,
  };
}

export function evaluateStarArrival(seconds: number): StarArrivalFrame {
  const progress = Math.max(0, Math.min(1, seconds / STAR_ARRIVAL_DURATION_SEC));
  const t = progress * STAR_ARRIVAL_DURATION_SEC;
  const [first, last] = t < MID_SWOOP.time ? [HORIZON, MID_SWOOP] : [MID_SWOOP, HANDOFF];
  const { pos: hero, vel: heroVelocity } = evalHermite(first, last, t);

  // Smooth, steady, zero-wobble monotonic pull-back from foreground snowbank -> main village vista
  const pull = ease(0.0, STAR_ARRIVAL_DURATION_SEC, t);
  return {
    progress,
    hero,
    heroVelocity,
    eye: {
      x: mix(ARRIVAL_START_EYE.x, MAIN_STAGE_EYE.x, pull) + Math.sin(pull * Math.PI) * 0.45,
      y: mix(ARRIVAL_START_EYE.y, MAIN_STAGE_EYE.y, pull),
      z: mix(ARRIVAL_START_EYE.z, MAIN_STAGE_EYE.z, pull),
    },
    target: {
      x: mix(ARRIVAL_START_TARGET.x, MAIN_STAGE_TARGET.x, pull),
      y: mix(ARRIVAL_START_TARGET.y, MAIN_STAGE_TARGET.y, pull),
      z: mix(ARRIVAL_START_TARGET.z, MAIN_STAGE_TARGET.z, pull),
    },
    roll: 0,
    fov: mix(ARRIVAL_START_FOV, 44.0, pull),
  };
}
