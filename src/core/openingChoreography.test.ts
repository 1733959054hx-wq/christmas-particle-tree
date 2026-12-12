import { describe, expect, it } from 'vitest';
import {
  evaluateOpeningChoreography,
  evaluateSpiralPoint,
  evaluateSpiralSpeed,
  OPENING_DURATION_SEC,
  SUMMON_CLIMB_SEC,
  SUMMON_END_SEC,
  SUMMON_START_SEC,
} from './openingChoreography';

describe('openingChoreography — spiral arc-length speed', () => {
  it('matches the finite-difference derivative of the track so trails can be spaced by arc length', () => {
    for (const s of [0.05, 0.3, 0.6, 0.9]) {
      const h = 1e-4;
      const a = evaluateSpiralPoint(s - h);
      const b = evaluateSpiralPoint(s + h);
      const numeric = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / (2 * h);
      expect(evaluateSpiralSpeed(s)).toBeCloseTo(numeric, 0);
    }
  });

  it('runs far faster at the wide base than at the tight apex', () => {
    expect(evaluateSpiralSpeed(0)).toBeGreaterThan(evaluateSpiralSpeed(0.5) * 1.5);
    expect(evaluateSpiralSpeed(0.5)).toBeGreaterThan(evaluateSpiralSpeed(0.95) * 2);
  });
});

describe('openingChoreography — express spiral growth, snow burst & climbing stars', () => {
  it('progresses cleanly through waiting -> spiraling -> finale -> idle', () => {
    expect(evaluateOpeningChoreography(0, false).phase).toBe('waiting');
    expect(evaluateOpeningChoreography(0.4, true).phase).toBe('spiraling');
    expect(evaluateOpeningChoreography(4.2, true).phase).toBe('finale');

    const idle = evaluateOpeningChoreography(OPENING_DURATION_SEC + 0.5, true);
    expect(idle.phase).toBe('idle');
    expect(idle.completed).toBe(true);
    expect(idle.treeGrowth).toBe(1);
    expect(idle.spiralReveal).toBe(1);
    expect(idle.giftPopScale).toBe(1);
  });

  it('keeps both landing cues pending until the end of the fly-in', () => {
    const impacts = (t: number) => evaluateOpeningChoreography(t, true).ripples.map(r => r.progress);
    expect(impacts(-2.05)).toEqual([-1, -1]);
    expect(impacts(-0.001)).toEqual([-1, -1]);
    expect(impacts(0)).toEqual([0, -1]);
    expect(impacts(0.119)[1]).toBe(-1);
    expect(impacts(0.12)[1]).toBe(0);
  });

  it('triggers snow impact ripples at touchdown and ramps snowGlow into the ground halo', () => {
    const waiting = evaluateOpeningChoreography(0, false);
    expect(waiting.snowGlow).toBe(0);
    expect(waiting.ripples.every((r) => r.progress === -1)).toBe(true);

    const touchdown = evaluateOpeningChoreography(0, true);
    expect(touchdown.ripples[0].progress).toBe(0);
    expect(touchdown.ripples[0].x).toBeCloseTo(touchdown.heroPos.x);
    expect(touchdown.ripples[0].z).toBeCloseTo(touchdown.heroPos.z);

    const midRamp = evaluateOpeningChoreography(0.35, true);
    expect(midRamp.snowGlow).toBeGreaterThan(0);
    expect(midRamp.snowGlow).toBeLessThan(1);
    expect(midRamp.ripples[0].progress).toBeGreaterThan(0);
    expect(evaluateOpeningChoreography(1.0, true).snowGlow).toBe(1);
    expect(evaluateOpeningChoreography(2.0, true).ripples[0].progress).toBe(1);
  });

  it('grows the tree and spiral track monotonically from 0s to 3.95s', () => {
    const earlySpiral = evaluateOpeningChoreography(0.8, true);
    const midSpiral = evaluateOpeningChoreography(2.0, true);
    const lateSpiral = evaluateOpeningChoreography(3.6, true);

    expect(midSpiral.treeGrowth).toBeGreaterThan(earlySpiral.treeGrowth);
    expect(lateSpiral.treeGrowth).toBeGreaterThan(midSpiral.treeGrowth);
    expect(midSpiral.spiralReveal).toBeGreaterThan(earlySpiral.spiralReveal);
    expect(lateSpiral.heroPos.y).toBeGreaterThan(earlySpiral.heroPos.y);
  });

  it('keeps 4 climbing wishing stars ascending along the spiral track in idle and pulses apex on arrival', () => {
    const hidden = evaluateOpeningChoreography(OPENING_DURATION_SEC + 0.2, true);
    expect(hidden.climbingStars.length).toBe(4);
    expect(hidden.climbingStars.every((star) => star.intensity === 0)).toBe(true);
    expect(hidden.apexFlash).toBe(0);

    // 13.15s is right after the first regular star wraps around at the apex (4.7 + 8.4 = 13.1s).
    const arrival = evaluateOpeningChoreography(OPENING_DURATION_SEC + 8.45, true);
    const later = evaluateOpeningChoreography(OPENING_DURATION_SEC + 9.5, true);
    expect(arrival.climbingStars.some((star) => star.intensity > 0)).toBe(true);
    expect(later.climbingStars[0].t).toBeGreaterThan(arrival.climbingStars[0].t);
    expect(arrival.apexFlash).toBeGreaterThan(0.2);
    expect(arrival.crownWaveHeight).toBeGreaterThan(0.5);
    expect(arrival.climbingApexPulse).toBe(true);
  });

  it('summons Santa with a dedicated star that climbs 3.5 turns to crown the apex', () => {
    expect(evaluateOpeningChoreography(SUMMON_START_SEC - 0.05, true).summonStar).toBeNull();

    const start = evaluateOpeningChoreography(SUMMON_START_SEC + 0.05, true).summonStar;
    const mid = evaluateOpeningChoreography(SUMMON_START_SEC + SUMMON_CLIMB_SEC * 0.5, true).summonStar;
    const end = evaluateOpeningChoreography(SUMMON_END_SEC - 0.02, true).summonStar;

    expect(start).not.toBeNull();
    expect(mid).not.toBeNull();
    expect(end).not.toBeNull();
    expect(mid!.pos.y).toBeGreaterThan(start!.pos.y);
    expect(end!.pos.y).toBeGreaterThan(mid!.pos.y);
    expect(end!.pos.y).toBeGreaterThan(5.3);
    expect(end!.progress).toBeGreaterThan(0.95);

    expect(evaluateOpeningChoreography(SUMMON_END_SEC + 0.05, true).apexFlash).toBeGreaterThan(0.6);
    const settled = evaluateOpeningChoreography(SUMMON_END_SEC + 2.5, true);
    expect(settled.summonStar).toBeNull();
    expect(settled.apexFlash).toBeLessThan(0.05);
  });

  it('holds back the regular wishing stars while the summon star climbs', () => {
    const duringSummon = evaluateOpeningChoreography(SUMMON_START_SEC + 0.8, true);
    expect(duringSummon.climbingStars.every((star) => star.intensity === 0)).toBe(true);
  });
});
