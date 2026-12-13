import { describe, expect, it } from 'vitest';
import type { Point3D } from '../types';
import { isFingerHeart, isTwoHandHeart } from './gestureClassifier';

function makeHand(options: {
  extended?: [boolean, boolean, boolean, boolean];
  wrist?: Point3D;
  scale?: number;
  indexTip?: Point3D;
  thumbTip?: Point3D;
}): Point3D[] {
  const wrist = options.wrist ?? { x: 0.5, y: 0.7, z: 0 };
  const scale = options.scale ?? 0.16;
  const extended = options.extended ?? [true, true, true, true];

  const pts: Point3D[] = Array.from({ length: 21 }, () => ({ ...wrist }));
  pts[0] = { ...wrist };
  // Middle MCP defines palm scale
  pts[9] = { x: wrist.x, y: wrist.y - scale, z: 0 };
  // Thumb tip default
  pts[4] = options.thumbTip ?? { x: wrist.x - scale * 0.5, y: wrist.y - scale * 0.7, z: 0 };

  const fingerDefs: ReadonlyArray<[tip: number, pip: number, xOffset: number]> = [
    [8, 6, -0.35],
    [12, 10, -0.1],
    [16, 14, 0.15],
    [20, 18, 0.38],
  ];

  fingerDefs.forEach(([tipIdx, pipIdx, xOff], i) => {
    const pipDist = scale * 1.1;
    const tipDist = extended[i] ? scale * 1.65 : scale * 0.82;
    pts[pipIdx] = {
      x: wrist.x + xOff * scale,
      y: wrist.y - pipDist,
      z: 0,
    };
    pts[tipIdx] = {
      x: wrist.x + xOff * scale,
      y: wrist.y - tipDist,
      z: 0,
    };
  });

  if (options.indexTip) {
    pts[8] = options.indexTip;
  }
  return pts;
}

function makeTwoHandHeartPair(scale = 0.16): [Point3D[], Point3D[]] {
  const left = makeHand({
    wrist: { x: 0.34, y: 0.72, z: 0 },
    scale,
    indexTip: { x: 0.485, y: 0.42, z: 0 },
    thumbTip: { x: 0.488, y: 0.54, z: 0 },
  });
  const right = makeHand({
    wrist: { x: 0.66, y: 0.72, z: 0 },
    scale,
    indexTip: { x: 0.515, y: 0.42, z: 0 },
    thumbTip: { x: 0.512, y: 0.54, z: 0 },
  });
  return [left, right];
}

/** Thumb and index reach out of the palm (crossed V), other three fingers curled. */
function makeFingerHeart(scale = 0.16, wrist = { x: 0.5, y: 0.7, z: 0 }): Point3D[] {
  const hand = makeHand({ wrist, scale, extended: [true, false, false, false] });
  hand[4] = { x: wrist.x - scale * 0.55, y: wrist.y - scale * 1.55, z: 0 };
  return hand;
}

describe('gestureClassifier — two-hand heart geometry', () => {
  it('detects a valid palm-scale-normalized two-hand heart', () => {
    const pair = makeTwoHandHeartPair(0.16);
    expect(isTwoHandHeart(pair)).toBe(true);
  });

  it('remains invariant when hands are closer or further from camera (palm scale)', () => {
    // Smaller hands (further away)
    const farLeft = makeHand({
      wrist: { x: 0.42, y: 0.62, z: 0 },
      scale: 0.08,
      indexTip: { x: 0.49, y: 0.48, z: 0 },
      thumbTip: { x: 0.492, y: 0.54, z: 0 },
    });
    const farRight = makeHand({
      wrist: { x: 0.58, y: 0.62, z: 0 },
      scale: 0.08,
      indexTip: { x: 0.51, y: 0.48, z: 0 },
      thumbTip: { x: 0.508, y: 0.54, z: 0 },
    });
    expect(isTwoHandHeart([farLeft, farRight])).toBe(true);
  });

  it('rejects heart when index fingertips are below thumb fingertips', () => {
    const [left, right] = makeTwoHandHeartPair(0.16);
    // Swap Y so index is lower (larger y) than thumb
    left[8].y = 0.6;
    right[8].y = 0.6;
    expect(isTwoHandHeart([left, right])).toBe(false);
  });

  it('rejects heart when wrists are overly overlapped (duplicate detection)', () => {
    const [left, right] = makeTwoHandHeartPair(0.16);
    left[0] = { x: 0.49, y: 0.72, z: 0 };
    right[0] = { x: 0.51, y: 0.72, z: 0 };
    expect(isTwoHandHeart([left, right])).toBe(false);
  });

  it('rejects heart when index or thumb tips are far apart', () => {
    const [left, right] = makeTwoHandHeartPair(0.16);
    left[8].x = 0.25;
    right[8].x = 0.75;
    expect(isTwoHandHeart([left, right])).toBe(false);
  });
});

describe('gestureClassifier — single-hand finger heart (summon gate)', () => {
  it('detects the crossed-V heart: thumb + index out, other three fingers curled', () => {
    expect(isFingerHeart(makeFingerHeart())).toBe(true);
  });

  it('also detects the pinched variant where the two tips touch', () => {
    const pinched = makeFingerHeart();
    pinched[4] = { x: 0.5 - 0.16 * 0.4, y: 0.7 - 0.16 * 1.65, z: 0 };
    expect(isFingerHeart(pinched)).toBe(true);
  });

  it('stays invariant when the hand moves closer to or further from the camera', () => {
    expect(isFingerHeart(makeFingerHeart(0.08))).toBe(true);
    expect(isFingerHeart(makeFingerHeart(0.26))).toBe(true);
  });

  it('rejects an open palm, a fist, a pointing index, a peace sign and a thumbs-up', () => {
    expect(isFingerHeart(makeHand({ extended: [true, true, true, true] }))).toBe(false);
    expect(isFingerHeart(makeHand({ extended: [false, false, false, false] }))).toBe(false);
    expect(isFingerHeart(makeHand({ extended: [true, false, false, false] }))).toBe(false);
    expect(isFingerHeart(makeHand({ extended: [true, true, false, false] }))).toBe(false);

    const thumbsUp = makeHand({ extended: [false, false, false, false] });
    thumbsUp[4] = { x: 0.5 - 0.16 * 0.55, y: 0.7 - 0.16 * 1.55, z: 0 };
    expect(isFingerHeart(thumbsUp)).toBe(false);
  });

  it('rejects a heart whose two arms are spread wider than two palm widths', () => {
    const spread = makeFingerHeart();
    spread[4] = { x: 0.5 - 0.16 * 3.2, y: 0.7 - 0.16 * 0.9, z: 0 };
    expect(isFingerHeart(spread)).toBe(false);
  });
});
