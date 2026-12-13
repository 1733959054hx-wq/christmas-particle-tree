import type { Point3D } from '../types';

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
