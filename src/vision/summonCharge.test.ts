import { describe, expect, it } from 'vitest';
import { createSummonCharge } from './summonCharge';

describe('finger-heart summon charge', () => {
  it('acknowledges the first recognition and completes after 600 ms', () => {
    const charge = createSummonCharge();
    expect(charge.update(0, true, true)).toMatchObject({ acquired: true, charging: true, progress: 0 });
    expect(charge.update(300, true, true)).toMatchObject({ acquired: false, progress: 0.5 });
    expect(charge.update(599, true, true).completed).toBe(false);
    expect(charge.update(600, true, true)).toMatchObject({ completed: true, progress: 1 });
  });

  it('holds the visible progress during a dropout and resumes from that point', () => {
    const charge = createSummonCharge();
    charge.update(0, true, true);
    charge.update(300, true, true);
    expect(charge.update(620, false, true)).toMatchObject({ charging: true, progress: 0.5, completed: false });
    expect(charge.update(650, true, true)).toMatchObject({ acquired: false, progress: 0.5 });
    expect(charge.update(950, true, true)).toMatchObject({ completed: true, progress: 1 });
  });

  it('starts over after the grace period or when summoning is disabled', () => {
    const charge = createSummonCharge();
    charge.update(0, true, true);
    charge.update(300, true, true);
    expect(charge.update(651, false, true)).toMatchObject({ charging: false, progress: 0 });
    expect(charge.update(690, true, true).acquired).toBe(true);
    expect(charge.update(800, true, false)).toMatchObject({ acquired: false, charging: false, progress: 0 });
  });
});
