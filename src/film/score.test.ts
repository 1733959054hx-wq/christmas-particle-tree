import { describe, expect, it } from 'vitest';
import {
  crossing,
  dolly,
  endOfCut,
  handover,
  hold,
  lakeClock,
  leave,
  lensPath,
  reachedDestination,
  rise,
  settle,
  stageAt,
  summit,
  takeoff,
  touch,
} from './score';

describe('winter cut', () => {
  it('keeps the trip alive on a zero-duration first frame in either direction', () => {
    expect(reachedDestination(1, -1)).toBe(false);
    expect(reachedDestination(0, 1)).toBe(false);
    expect(reachedDestination(0, -1)).toBe(true);
    expect(reachedDestination(1, 1)).toBe(true);
  });

  it('keeps the tree under the leading star and leaves time for the flight', () => {
    expect(rise(touch)).toBe(0);
    expect(rise(touch + 0.18)).toBe(0);
    expect(rise(summit)).toBeCloseTo(1);
    expect(rise(hold)).toBe(1);
    expect(takeoff - hold).toBeCloseTo(3.5);
    expect(leave - takeoff).toBeGreaterThan(7);
    expect(lensPath(leave).yaw).toBeCloseTo(0);
  });

  it('moves continuously through the crown with a single peak in optical speed', () => {
    const speed = Array.from({ length: 82 }, (_, i) => {
      const p = 0.17 + i / 100;
      return Math.log(dolly(p + 0.01) / dolly(p));
    });
    const peak = speed.indexOf(Math.max(...speed));
    expect(Math.min(...speed)).toBeGreaterThan(0);
    for (let i = 1; i < speed.length; i++) {
      if (i <= peak) expect(speed[i]).toBeGreaterThanOrEqual(speed[i - 1]);
      else expect(speed[i]).toBeLessThanOrEqual(speed[i - 1]);
    }
    expect(dolly(1)).toBeCloseTo(14.772, 8);
    expect(dolly(1, 1)).toBeCloseTo(8.357, 8);
    expect(dolly(1, 1, 1)).toBeCloseTo(17.007, 8);
  });

  it('finishes the lake before crossing and holds the full room before the final push', () => {
    expect(stageAt(-1)).toEqual({ act: 0, p: 0, reading: 0 });
    expect(stageAt(leave)).toEqual({ act: leave, p: 0, reading: 0 });
    expect(stageAt(leave + crossing)).toEqual({ act: leave, p: 1, reading: 0 });
    expect(stageAt(settle)).toEqual({ act: leave, p: 1, reading: 0 });
    expect(stageAt(endOfCut + 1)).toEqual({ act: leave, p: 1, reading: 1 });
  });

  it('arrives at the same aurora phase at a seek, the handover, and the last frame', () => {
    const freeze = leave + handover * crossing;
    expect(lakeClock(leave)).toBe(leave);
    expect(lakeClock(freeze)).toBeCloseTo(leave + (handover + 0.01) * crossing * 0.5);
    expect(lakeClock(freeze - 0.0001)).toBeCloseTo(lakeClock(endOfCut), 9);
    for (let t = leave; t < freeze; t += 1 / 60) {
      const dt = lakeClock(t + 1 / 60) - lakeClock(t);
      expect(dt).toBeGreaterThanOrEqual(-1e-12);
      expect(dt).toBeLessThanOrEqual(1 / 60 + 1e-12);
    }
  });
});
