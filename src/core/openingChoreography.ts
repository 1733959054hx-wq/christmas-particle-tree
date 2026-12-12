export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface RippleEvent {
  x: number;
  z: number;
  /** -1 before touchdown, 0..1 during expansion, and 1 once the snow is lit. */
  progress: number;
}

export interface ClimbingStarState {
  /** Normalized position [0..1] along spiral track */
  t: number;
  pos: Vec3Tuple;
  /** Glow intensity [0..1] (smooth fade in at base & flare near apex) */
  intensity: number;
}

export interface SummonStarState {
  /** 0..1 progress of the dedicated summon climb */
  progress: number;
  pos: Vec3Tuple;
  /** Glow intensity: fades in at the base and flares near the apex */
  intensity: number;
}

export interface OpeningFrameState {
  phase: 'waiting' | 'spiraling' | 'finale' | 'idle';
  /** 0..1 reveal height of the 7-tier tree particles */
  treeGrowth: number;
  /** 0..1 reveal fraction of the persistent golden spiral track */
  spiralReveal: number;
  /** 0..1 scale factor for the 3D gift boxes (with elastic overshoot at 9.2..10s) */
  giftPopScale: number;
  /** 0..1 blend from individual landing pools to the settled ground halo. */
  snowGlow: number;
  /** 0..1 hero star visibility */
  heroVisible: boolean;
  heroPos: Vec3Tuple;
  /** 0..1 peak flash when hero star crowns the apex or climbing star arrives */
  apexFlash: number;
  /** 1.2 -> -0.2 downward light wave sweeping from crown to base when a climbing star arrives */
  crownWaveHeight: number;
  /** Expanding ripples at the four snow contact points. */
  ripples: readonly RippleEvent[];
  /** 4 idle wishing stars climbing from bottom to apex along the persistent spiral track */
  climbingStars: readonly ClimbingStarState[];
  /** Dedicated golden wishing star that climbs to crown the apex and summon Santa's sleigh */
  summonStar: SummonStarState | null;
  /** True for a brief moment when a regular climbing star crowns the apex */
  climbingApexPulse: boolean;
  /** True once the tree is fully lit */
  completed: boolean;
}

export const OPENING_DURATION_SEC = 4.7;
/** 4.7 -> 5.8s: the fully lit tree is admired in silence before the summon star appears */
export const ADMIRE_PAUSE_SEC = 1.1;
/** 5.8 -> 8.4s: a dedicated golden wishing star spirals up to crown the apex */
export const SUMMON_CLIMB_SEC = 2.6;
export const SUMMON_START_SEC = OPENING_DURATION_SEC + ADMIRE_PAUSE_SEC;
export const SUMMON_END_SEC = SUMMON_START_SEC + SUMMON_CLIMB_SEC;
/** Regular wishing stars stay hidden until Santa's sleigh has appeared */
const CLIMB_STARS_FADE_START_SEC = 10.9;
const CLIMB_STARS_FADE_SEC = 1.5;
const SUMMON_TURNS = 3.5;
const SPIRAL_END = 3.95;
const RIPPLE_DURATION_SEC = 1.45;
const HALO_SETTLE_SEC = 0.75;

export const SNOW_SURFACE_Y = -4.72;
const TREE_BASE_Y = -4.55;
export const TREE_APEX_Y = 5.42;
const SPIRAL_TURNS = 5.5;
const CLIMB_CYCLE_SEC = 8.4;
const CLIMB_STAR_COUNT = 4;

/**
 * Evaluates a point along the persistent golden spiral track around the 7-tier tree
 * for normalized progress s in [0..1].
 */
export function evaluateSpiralPoint(s: number, turns = SPIRAL_TURNS): Vec3Tuple {
  const point: Vec3Tuple = { x: 0, y: 0, z: 0 };
  writeSpiralPoint(s, point, turns);
  return point;
}

/**
 * Allocation-free variant of {@link evaluateSpiralPoint} for per-frame trail layout.
 */
export function writeSpiralPoint(
  s: number,
  out: { x: number; y: number; z: number },
  turns = SPIRAL_TURNS
): void {
  const t = Math.max(0, Math.min(1, s));
  const angle = t * Math.PI * 2 * turns;
  // Slightly outside the 7-tier pine silhouette so the golden track hugs gracefully
  const radius = Math.pow(1 - t, 0.92) * 4.25 + 0.14 * (1 - t);
  out.x = Math.cos(angle) * radius;
  out.y = TREE_BASE_Y + t * (TREE_APEX_Y - TREE_BASE_Y);
  out.z = Math.sin(angle) * radius;
}

/**
 * World-space speed |dP/ds| of the spiral track at normalized progress s.
 * Converts a desired arc length into a step in s, so trails can be laid out at a constant
 * world-space spacing instead of a constant parameter step (which stretches ~13x between the
 * wide base and the tight apex).
 */
export function evaluateSpiralSpeed(s: number, turns = SPIRAL_TURNS): number {
  const t = Math.max(0, Math.min(1, s));
  const radius = Math.pow(1 - t, 0.92) * 4.25 + 0.14 * (1 - t);
  const dr = -0.92 * 4.25 * Math.pow(Math.max(1e-4, 1 - t), -0.08) - 0.14;
  const tangential = radius * Math.PI * 2 * turns;
  return Math.hypot(tangential, dr, TREE_APEX_Y - TREE_BASE_Y);
}

function easeOutCubic(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutSine(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

function elasticPop(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  if (t === 0 || t === 1) return t;
  return 1 + Math.pow(2, -9 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) * 0.45;
}

const SPIRAL_START = evaluateSpiralPoint(0);
export const STAR_FALL_START: Readonly<Vec3Tuple> = { ...SPIRAL_START };

const TOUCHDOWNS: ReadonlyArray<{ time: number; x: number; z: number }> = [
  { time: 0.0, x: SPIRAL_START.x, z: SPIRAL_START.z }, // meets start of spiral (s=0 -> x=4.39, z=0)
  { time: 0.12, x: 0.0, z: 0.0 }, // expanding snow halo ripple under the tree center
];
export const OPENING_IMPACT_COUNT = TOUCHDOWNS.length;
export const STAR_FALL_ENTRY_VELOCITY: Readonly<Vec3Tuple> = {
  x: -2.2,
  y: 0.35,
  z: 4.8,
};

/**
 * Pure deterministic evaluator for the express snow-ring touchdown -> spiral-tree-growth
 * ceremony AND the eternal idle climbing-stars animation.
 */
export function evaluateOpeningChoreography(
  elapsedSinceStart: number,
  started: boolean
): OpeningFrameState {
  const t = Math.max(0, elapsedSinceStart);
  const ripples: RippleEvent[] = TOUCHDOWNS.map(({ time, x, z }) => ({
    x,
    z,
    // The camera flies in at negative ceremony times. Clamping these to zero
    // would consume the first landing cue while the star is still airborne.
    progress: started && elapsedSinceStart >= time ? Math.min(1, (t - time) / RIPPLE_DURATION_SEC) : -1,
  }));

  if (!started) {
    // Before user clicks splash: dim tranquil preview tree waiting to be lit
    return {
      phase: 'waiting',
      treeGrowth: 0.18,
      spiralReveal: 0,
      giftPopScale: 0,
      snowGlow: 0,
      heroVisible: false,
      heroPos: { x: -5.8, y: 8.5, z: -2.0 },
      apexFlash: 0,
      crownWaveHeight: -1,
      ripples,
      climbingStars: [],
      summonStar: null,
      climbingApexPulse: false,
      completed: false,
    };
  }

  if (t < SPIRAL_END) {
    // 0.0 - 3.95s: Star immediately spirals up 5.5 turns leaving golden track & blooming 7-tier tree bottom-to-top
    const rawU = t / SPIRAL_END;
    const s = easeInOutSine(rawU);
    const pos = evaluateSpiralPoint(s);
    const earlyGift = rawU > 0.86 ? ((rawU - 0.86) / 0.14) * 0.25 : 0;

    return {
      phase: 'spiraling',
      treeGrowth: Math.min(1, s * 1.02),
      spiralReveal: s,
      giftPopScale: earlyGift,
      snowGlow: easeInOutSine(t / HALO_SETTLE_SEC),
      heroVisible: true,
      heroPos: pos,
      apexFlash: rawU > 0.94 ? ((rawU - 0.94) / 0.06) * 0.6 : 0,
      crownWaveHeight: -1,
      ripples,
      climbingStars: [],
      summonStar: null,
      climbingApexPulse: false,
      completed: false,
    };
  }

  if (t < OPENING_DURATION_SEC) {
    // 9.2 - 10.0s: Crown apex burst + full fairy lights flare + 3D gift boxes elastically pop up
    const u = (t - SPIRAL_END) / (OPENING_DURATION_SEC - SPIRAL_END);
    const burst = Math.sin(u * Math.PI);
    const pop = elasticPop(u);

    return {
      phase: 'finale',
      treeGrowth: 1,
      spiralReveal: 1,
      giftPopScale: Math.max(0.25, pop),
      snowGlow: 1,
      heroVisible: u < 0.55,
      heroPos: { x: 0, y: TREE_APEX_Y, z: 0 },
      apexFlash: burst,
      crownWaveHeight: 1.05 - easeOutCubic(u) * 1.25,
      ripples,
      climbingStars: [],
      summonStar: null,
      climbingApexPulse: false,
      completed: false,
    };
  }

  // >= 10.0s: Eternal fairy-tale idle — persistent spiral track with 4 wishing stars climbing bottom -> apex!
  const idleT = t - OPENING_DURATION_SEC;
  const climbingStars: ClimbingStarState[] = [];
  let maxArrivalFlash = 0;
  let newestArrivalAge = Infinity;
  // The regular wishing stars stay hidden while the summon star climbs and the sleigh appears.
  const climbFade = Math.max(
    0,
    Math.min(1, (t - CLIMB_STARS_FADE_START_SEC) / CLIMB_STARS_FADE_SEC)
  );

  for (let i = 0; i < CLIMB_STAR_COUNT; i++) {
    const phaseOffset = (i / CLIMB_STAR_COUNT) * CLIMB_CYCLE_SEC;
    const cycleTime = (idleT + phaseOffset) % CLIMB_CYCLE_SEC;
    const s = cycleTime / CLIMB_CYCLE_SEC;
    const pos = evaluateSpiralPoint(s);

    // Soft fade in at bottom [0..0.08], bright along climb, radiant flare arriving at apex [0.92..1]
    const fadeIn = Math.min(1, s / 0.08);
    const apexBoost = s > 0.92 ? 1 + ((s - 0.92) / 0.08) * 0.65 : 1;
    climbingStars.push({
      t: s,
      pos,
      intensity: fadeIn * apexBoost * climbFade,
    });

    // Track arrival pulse right after crossing s = 0 (wraparound from 1.0 -> 0.0)
    if (cycleTime < 1.35) {
      newestArrivalAge = Math.min(newestArrivalAge, cycleTime);
      const pulse = Math.exp(-cycleTime * 3.8);
      maxArrivalFlash = Math.max(maxArrivalFlash, pulse);
    }
  }

  // Dedicated summon star: 3.5 turns, slow start then a final sprint into the apex star.
  let summonStar: SummonStarState | null = null;
  if (t >= SUMMON_START_SEC && t < SUMMON_END_SEC) {
    const u = (t - SUMMON_START_SEC) / SUMMON_CLIMB_SEC;
    const s = easeInOutSine(u) * 0.84 + Math.pow(u, 5) * 0.16;
    const fadeIn = Math.min(1, u / 0.1);
    const apexBoost = u > 0.9 ? 1 + ((u - 0.9) / 0.1) * 0.8 : 1;
    summonStar = { progress: u, pos: evaluateSpiralPoint(s, SUMMON_TURNS), intensity: fadeIn * apexBoost };
  }

  // The summon star crowns the apex: a strong flash plus a top-to-bottom light wave.
  const summonAge = t - SUMMON_END_SEC;
  const summonFlash = summonAge >= 0 && summonAge < 1.8 ? Math.exp(-summonAge * 2.6) * 0.85 : 0;
  const summonWave = summonAge >= 0 && summonAge < 1.35 ? 1.08 - (summonAge / 1.35) * 1.28 : -1;

  // Top-to-bottom golden breathing wave sweeping down the 7 tiers on each star arrival
  const regularWave =
    climbFade > 0 && newestArrivalAge < 1.35 ? 1.08 - (newestArrivalAge / 1.35) * 1.28 : -1;

  return {
    phase: 'idle',
    treeGrowth: 1,
    spiralReveal: 1,
    giftPopScale: 1,
    snowGlow: 1,
    heroVisible: false,
    heroPos: { x: 0, y: TREE_APEX_Y, z: 0 },
    apexFlash: Math.max(maxArrivalFlash * 0.72 * climbFade, summonFlash),
    crownWaveHeight: summonWave >= 0 ? summonWave : regularWave,
    ripples,
    climbingStars,
    summonStar,
    climbingApexPulse: climbFade > 0.5 && newestArrivalAge < 0.12,
    completed: true,
  };
}
