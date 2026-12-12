import type { GestureSnapshot, Point3D, TreeMode } from '../types';

export interface GestureClassifierOptions {
  /** Number of consecutive identical frames required to confirm a gesture transition */
  debounceFrames?: number;
  /** Minimum tip-to-wrist / pip-to-wrist ratio to treat a finger as extended */
  extensionRatio?: number;
  /** Smoothing factor for palm offset when hand is present (0..1) */
  palmSmoothing?: number;
  /** Decay factor per frame for palm offset when no hand is detected (0..1) */
  palmDecay?: number;
}

const WRIST = 0;
const THUMB_TIP = 4;
const INDEX_PIP = 6;
const INDEX_TIP = 8;
const MIDDLE_MCP = 9;
const MIDDLE_PIP = 10;
const MIDDLE_TIP = 12;
const RING_PIP = 14;
const RING_TIP = 16;
const PINKY_PIP = 18;
const PINKY_TIP = 20;

const FINGER_PAIRS: ReadonlyArray<readonly [tip: number, pip: number]> = [
  [INDEX_TIP, INDEX_PIP],
  [MIDDLE_TIP, MIDDLE_PIP],
  [RING_TIP, RING_PIP],
  [PINKY_TIP, PINKY_PIP],
];

export function distance2D(a: Point3D, b: Point3D): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function distance3D(a: Point3D, b: Point3D): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = (a.z ?? 0) - (b.z ?? 0);
  return Math.hypot(dx, dy, dz);
}

/**
 * Counts how many of the 4 main fingers (index, middle, ring, pinky) are extended
 * using the tip-to-wrist / pip-to-wrist distance ratio.
 */
export function countExtendedFingers(
  landmarks: ReadonlyArray<Point3D>,
  extensionRatio = 1.12
): number {
  if (landmarks.length < 21) return 0;
  const wrist = landmarks[WRIST];
  let extended = 0;

  for (const [tipIdx, pipIdx] of FINGER_PAIRS) {
    const tipDist = distance3D(landmarks[tipIdx], wrist);
    const pipDist = distance3D(landmarks[pipIdx], wrist);
    if (pipDist > 1e-4 && tipDist / pipDist >= extensionRatio) {
      extended += 1;
    }
  }

  return extended;
}

/**
 * Classifies a single hand via 3/4 majority vote:
 * - >= 3 extended fingers => SCATTER
 * - <= 1 extended fingers => FORMED
 * - 2 extended fingers => neutral (null)
 */
export function classifySingleHand(
  landmarks: ReadonlyArray<Point3D>,
  extensionRatio = 1.12
): 'FORMED' | 'SCATTER' | null {
  if (landmarks.length < 21) return null;
  const extended = countExtendedFingers(landmarks, extensionRatio);
  if (extended >= 3) return 'SCATTER';
  if (extended <= 1) return 'FORMED';
  return null;
}

/**
 * Detects a two-hand heart gesture with:
 * 1. Palm-scale normalization (wrist -> middle MCP)
 * 2. Close index fingertips & close thumb fingertips
 * 3. Index tips positioned above thumb tips (smaller y in image space)
 * 4. Reasonable inter-wrist spacing (prevents overlapping or duplicate single-hand triggers)
 */
export function isTwoHandHeart(hands: ReadonlyArray<ReadonlyArray<Point3D>>): boolean {
  if (hands.length < 2) return false;
  const handA = hands[0];
  const handB = hands[1];
  if (handA.length < 21 || handB.length < 21) return false;

  const scaleA = distance2D(handA[WRIST], handA[MIDDLE_MCP]);
  const scaleB = distance2D(handB[WRIST], handB[MIDDLE_MCP]);
  const palmScale = (scaleA + scaleB) * 0.5;
  if (palmScale < 0.03) return false;

  const indexTipA = handA[INDEX_TIP];
  const indexTipB = handB[INDEX_TIP];
  const thumbTipA = handA[THUMB_TIP];
  const thumbTipB = handB[THUMB_TIP];
  const wristA = handA[WRIST];
  const wristB = handB[WRIST];

  // Index fingertips must sit visibly above thumb fingertips (y increases downward)
  const avgIndexY = (indexTipA.y + indexTipB.y) * 0.5;
  const avgThumbY = (thumbTipA.y + thumbTipB.y) * 0.5;
  const verticalSpan = avgThumbY - avgIndexY;
  if (indexTipA.y >= thumbTipA.y || indexTipB.y >= thumbTipB.y) return false;
  if (verticalSpan < palmScale * 0.22) return false;

  const indexGap = distance2D(indexTipA, indexTipB) / palmScale;
  const thumbGap = distance2D(thumbTipA, thumbTipB) / palmScale;
  const wristGap = distance2D(wristA, wristB) / palmScale;

  // Normalized proximity & reasonable bilateral wrist separation
  const indexClose = indexGap <= 0.78;
  const thumbClose = thumbGap <= 0.88;
  const wristsSpaced = wristGap >= 0.65 && wristGap <= 3.8;

  return indexClose && thumbClose && wristsSpaced;
}

/**
 * Detects the single-hand "finger heart" (单手比心).
 *
 * The stable signature is "thumb and index reach out of the palm while the middle, ring and
 * pinky stay curled" — this covers both popular variants, the crossed V (thumb tip and index
 * tip far apart) and the pinched one (tips touching), and it rejects an open palm, a fist, a
 * pointing index, a peace sign and a thumbs-up.
 */
export function isFingerHeart(landmarks: ReadonlyArray<Point3D>): boolean {
  if (landmarks.length < 21) return false;
  const wrist = landmarks[WRIST];
  const palmScale = distance2D(wrist, landmarks[MIDDLE_MCP]);
  if (palmScale < 0.03) return false;

  const thumbTip = landmarks[THUMB_TIP];
  const indexTip = landmarks[INDEX_TIP];

  // A raised hand: the heart sits above the wrist (image y grows downward).
  if (thumbTip.y >= wrist.y || indexTip.y >= wrist.y) return false;

  // The two digits that form the heart must reach out of the palm. A closed fist tucks the
  // index tip back toward the wrist, and a thumbs-up leaves the index curled.
  if (distance2D(thumbTip, wrist) / palmScale < 0.95) return false;
  if (distance2D(indexTip, wrist) / palmScale < 1.1) return false;

  // The two arms of the heart stay within a couple of palm widths of each other, which rules
  // out a wide "gun" pose.
  if (distance2D(thumbTip, indexTip) / palmScale > 2.4) return false;

  // The remaining three fingers must stay curled. 2D distances are used on purpose: MediaPipe's
  // z estimate is noisy for fingers folded toward the camera and would inflate the ratio.
  for (let i = 1; i < FINGER_PAIRS.length; i++) {
    const [tipIdx, pipIdx] = FINGER_PAIRS[i];
    const pipDist = distance2D(landmarks[pipIdx], wrist);
    if (pipDist > 1e-4 && distance2D(landmarks[tipIdx], wrist) / pipDist >= 1.15) return false;
  }

  return true;
}

/**
 * Computes selfie-mirrored palm offset in [-1, 1] from detected hand(s).
 */
export function computeMirroredPalmOffset(
  hands: ReadonlyArray<ReadonlyArray<Point3D>>
): { x: number; y: number } | null {
  if (hands.length === 0) return null;

  let sumX = 0;
  let sumY = 0;
  let valid = 0;

  for (const hand of hands) {
    if (hand.length < 21) continue;
    const cx = (hand[WRIST].x + hand[MIDDLE_MCP].x) * 0.5;
    const cy = (hand[WRIST].y + hand[MIDDLE_MCP].y) * 0.5;
    sumX += cx;
    sumY += cy;
    valid += 1;
  }

  if (valid === 0) return null;

  const avgX = sumX / valid;
  const avgY = sumY / valid;

  // Selfie mirror flip along X axis, mapped to [-1, 1]
  const mirroredX = Math.max(-1, Math.min(1, (1 - avgX - 0.5) * 2));
  const normalizedY = Math.max(-1, Math.min(1, (avgY - 0.5) * 2));
  return { x: mirroredX, y: normalizedY };
}

/**
 * Classifies a raw frame of 0..2 hands without temporal debouncing.
 */
export function classifyHandsFrame(
  hands: ReadonlyArray<ReadonlyArray<Point3D>>,
  extensionRatio = 1.12
): TreeMode | null {
  if (hands.length === 0) return null;
  if (isTwoHandHeart(hands)) return 'HEART';
  return classifySingleHand(hands[0], extensionRatio);
}

/**
 * Stateful temporal debouncer + edge-triggered manual override arbiter.
 */
export interface GiftUnboxGestureSample {
  /** Normalized 0..1 two-hand pull-apart progress (drives live 3D lid lift!) */
  twoHandPull: number;
  /** True when at least one hand holds >= 3 extended fingers (open palm fallback) */
  openPalm: boolean;
  handsDetected: number;
}

/**
 * Pure gesture evaluator for interactive gift-box unboxing:
 * - Two hands: normalizes inter-palm separation by average palm scale and maps
 *   [1.35 .. 3.40] -> [0 .. 1] so spreading hands apart smoothly lifts the 3D lid.
 * - Single hand: detects an open palm (>= 3 extended fingers) for intuitive 1-hand unboxing.
 */
export function evaluateGiftUnboxGesture(
  hands: ReadonlyArray<ReadonlyArray<Point3D>>
): GiftUnboxGestureSample {
  const validHands = hands.filter((h) => h.length >= 21);
  if (validHands.length === 0) {
    return { twoHandPull: 0, openPalm: false, handsDetected: 0 };
  }

  let twoHandPull = 0;
  if (validHands.length >= 2) {
    const a = validHands[0];
    const b = validHands[1];
    const scaleA = distance2D(a[WRIST], a[MIDDLE_MCP]);
    const scaleB = distance2D(b[WRIST], b[MIDDLE_MCP]);
    const palmScale = Math.max(0.04, (scaleA + scaleB) * 0.5);
    const sep = distance2D(a[MIDDLE_MCP], b[MIDDLE_MCP]) / palmScale;
    twoHandPull = Math.max(0, Math.min(1, (sep - 1.35) / (3.4 - 1.35)));
  }

  const openPalm = validHands.some((h) => countExtendedFingers(h) >= 3);
  return {
    twoHandPull,
    openPalm,
    handsDetected: validHands.length,
  };
}

export class GestureStateMachine {
  private readonly debounceFrames: number;
  private readonly extensionRatio: number;
  private readonly palmSmoothing: number;
  private readonly palmDecay: number;

  private activeMode: TreeMode;
  private confirmedGesture: TreeMode | null = null;
  private pendingGesture: TreeMode | null = null;
  private consecutiveCount = 0;
  private palmOffsetX = 0;
  private palmOffsetY = 0;

  constructor(initialMode: TreeMode = 'FORMED', options: GestureClassifierOptions = {}) {
    this.activeMode = initialMode;
    this.debounceFrames = Math.max(1, options.debounceFrames ?? 4);
    this.extensionRatio = options.extensionRatio ?? 1.12;
    this.palmSmoothing = options.palmSmoothing ?? 0.22;
    this.palmDecay = options.palmDecay ?? 0.86;
  }

  getActiveMode(): TreeMode {
    return this.activeMode;
  }

  getConfirmedGesture(): TreeMode | null {
    return this.confirmedGesture;
  }

  getPalmOffset(): { x: number; y: number } {
    return { x: this.palmOffsetX, y: this.palmOffsetY };
  }

  /**
   * Edge-triggered arbitration: manually switching the UI mode updates activeMode immediately,
   * while leaving confirmedGesture intact so the currently held camera gesture does NOT snap it back.
   * Only a *new* debounced gesture transition from the camera will take over again.
   */
  setManualMode(mode: TreeMode): void {
    this.activeMode = mode;
  }

  resetPalmOffset(): void {
    this.palmOffsetX = 0;
    this.palmOffsetY = 0;
  }

  update(hands: ReadonlyArray<ReadonlyArray<Point3D>>): GestureSnapshot {
    const rawGesture = classifyHandsFrame(hands, this.extensionRatio);
    let modeChanged = false;

    if (rawGesture !== null) {
      if (rawGesture === this.pendingGesture) {
        this.consecutiveCount += 1;
      } else {
        this.pendingGesture = rawGesture;
        this.consecutiveCount = 1;
      }

      if (this.consecutiveCount >= this.debounceFrames) {
        if (rawGesture !== this.confirmedGesture) {
          this.confirmedGesture = rawGesture;
          if (this.activeMode !== rawGesture) {
            this.activeMode = rawGesture;
            modeChanged = true;
          }
        }
      }
    } else {
      // Neutral or hands left frame: reset streak, keep confirmedGesture & activeMode intact
      this.pendingGesture = null;
      this.consecutiveCount = 0;
    }

    // Update or decay palm offset smoothly
    const rawOffset = computeMirroredPalmOffset(hands);
    if (rawOffset) {
      this.palmOffsetX += (rawOffset.x - this.palmOffsetX) * this.palmSmoothing;
      this.palmOffsetY += (rawOffset.y - this.palmOffsetY) * this.palmSmoothing;
    } else {
      this.palmOffsetX *= this.palmDecay;
      this.palmOffsetY *= this.palmDecay;
      if (Math.abs(this.palmOffsetX) < 0.001) this.palmOffsetX = 0;
      if (Math.abs(this.palmOffsetY) < 0.001) this.palmOffsetY = 0;
    }

    return {
      rawGesture,
      confirmedGesture: this.confirmedGesture,
      activeMode: this.activeMode,
      modeChanged,
      handsDetected: hands.length,
      palmOffsetX: this.palmOffsetX,
      palmOffsetY: this.palmOffsetY,
    };
  }
}
