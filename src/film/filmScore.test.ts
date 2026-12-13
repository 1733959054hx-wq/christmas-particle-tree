import { stride } from './gallop';
import { describe, expect, it } from 'vitest';
import {
  Invitation,
  cues,
  cueFlight,
  duration,
  gateFrame,
  invite,
  liftOff,
  penDown,
  picture,
  tripTime,
  warmupFrames,
  signature,
  fireworks,
} from './filmScore';
import { leave, stageAt } from './score';

describe('51 second premiere', () => {
  it('passes through the approved camera poses in order and leaves the letter in place', () => {
    expect(picture(0).act).toBe(-liftOff);
    expect(picture(liftOff)).toEqual({ ...stageAt(0), cabin: 0 });
    expect(picture(liftOff + leave).p).toBeCloseTo(0);
    expect(picture(penDown).reading).toBeGreaterThan(0.95);
    expect(picture(duration)).toEqual({ act: leave, p: 1, reading: 1, cabin: 0 });
    expect(picture(duration + 6)).toEqual(picture(duration));
  });
  it('plays every ordered cue before the end, with one cue per burst after the signature', () => {
    expect(cues.every(([t], i) => t < duration && (!i || t > cues[i - 1][0]))).toBe(true);
    expect(cues.filter(([, id]) => id === 'firework').map(([t]) => t)).toEqual(fireworks.map(([t]) => t));
    expect(fireworks[0][0]).toBeGreaterThan(signature);
    expect(cues.find(([, id]) => id === 'summon')![0]).toBeGreaterThan(gateFrame);
  });
  it('continues after 3.5 seconds without requesting a camera', () => {
    const gate = new Invitation();
    for (let step = 0; step < 70; step++)
      gate.update(invite + step * 0.05, 0.05, step * 50, 'off', false, false);
    expect(gate.answer).toBe('auto');
    expect(gate.at).toBe(cueFlight);
    expect(gate.at - invite).toBeCloseTo(3.5);
  });
  it('waits for a late heart, tolerates a short dropout and counts only positive frames', () => {
    const gate = new Invitation();
    let t = gateFrame;
    for (let i = 0; i < 180; i++) t = gate.update(t, 0.05, 50 * i, 'ready', true, false);
    expect(t).toBe(gateFrame);
    for (let i = 0; i <= 13; i++) t = gate.update(t, 0.05, 9000 + i * 50, 'ready', true, i !== 5);
    expect(gate.answer).toBe(null);
    expect(gate.progress).toBeLessThan(1);
    t = gate.update(t, 0.05, 9700, 'ready', true, true);
    expect(gate.answer).toBe('heart');
    expect(t).toBeGreaterThan(cueFlight);
  });
  it('does not double trigger and accepts an immediate touch when permission is pending', () => {
    const gate = new Invitation();
    gate.accept(0, 'tap');
    expect(gate.answer).toBeNull();
    let t = gate.update(gateFrame, 0.04, 0, 'loading', false, false);
    expect(t).toBe(gateFrame);
    gate.accept(t, 'tap');
    gate.accept(t, 'heart');
    expect(gate.answer).toBe('tap');
    expect(gate.update(t, 0.04, 40, 'loading', false, false)).toBeGreaterThan(t);
    gate.reset();
    expect(gate.progress).toBe(0);
    expect(gate.answer).toBeNull();
  });
  it('cannot stall with a missing permission response, a stray hand or intermittent gestures', () => {
    for (const state of ['loading', 'ready'] as const) {
      const gate = new Invitation();
      let t = gateFrame;
      for (let i = 0; i < 295; i++) t = gate.update(t, 0.05, 50 * i, state, true, i % 3 === 1);
      expect(t).toBeGreaterThan(cueFlight);
      expect(gate.answer).toBe('auto');
    }
  });
});

describe('one film, three final compositions', () => {
  const destinations = ['duet', 'lake', 'hearth'] as const;
  it.each(destinations)('prepares both render targets before opening with %s', (world) => {
    const frames = warmupFrames.map((t) => picture(t, world));
    expect(frames.some((pose) => pose.p === 1 && pose.reading === 0)).toBe(true);
    expect(frames[frames.length - 1]).toEqual(picture(0, world));
  });
  it('finishes the full reveal before choosing the final camera', () => {
    for (let t = 0; t <= 33.5; t += 0.125)
      for (const world of destinations) expect(picture(t, world)).toEqual(picture(t));
    expect(picture(33.5).p).toBe(1);
    expect(picture(duration, 'lake').p).toBe(0);
    expect(picture(duration, 'hearth').cabin).toBe(1);
    for (const world of destinations) expect(picture(penDown, world).reading).toBeGreaterThan(0.95);
  });
  for (const from of destinations)
    for (const to of destinations) {
      if (from === to) continue;
      it('carries the same letter from ' + from + ' to ' + to + ', even after a previous visit', () => {
        const total = tripTime({ from, to });
        const at = (elapsed: number) =>
          picture(duration + elapsed, 'duet', { from, to, elapsed, moving: elapsed < total });
        expect(at(0)).toEqual(picture(duration, from));
        expect(at(total + 1)).toEqual(picture(duration, to));
        expect(at(total / 2).p).toBeCloseTo(from === 'lake' || to === 'lake' ? 0.5 : 1);
        for (let t = 0; t < total; t += 1 / 60) {
          const pose = at(t);
          if (pose.p > 0 && pose.p < 1) expect(pose.reading).toBe(0);
          expect(pose.cabin).toBeLessThanOrEqual(pose.reading);
        }
      });
    }
});

describe('flight cycle', () => {
  it.each([true, false])('keeps the hoof moving continuously at each stride boundary (hind %s)', (rear) => {
    for (let key = -8; key <= 8; key++) {
      const u = key / 8;
      const pre = stride(u - 1e-5, rear),
        mid = stride(u, rear),
        post = stride(u + 1e-5, rear);
      expect(mid).toEqual(stride(u + 1, rear));
      for (let j = 0; j < 4; j++) {
        expect(Math.abs(post[j] - pre[j])).toBeLessThan(0.001);
        expect(Math.abs(pre[j] + post[j] - 2 * mid[j])).toBeLessThan(1e-6);
      }
    }
  });
  it('folds the front wrist back and the hind hock forwards in recovery', () => {
    expect(stride(0.625, false)[2]).toBeLessThan(-1);
    expect(stride(0.5, true)[2]).toBeGreaterThan(1);
  });
});
