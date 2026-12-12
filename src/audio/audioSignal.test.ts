import { describe, expect, it } from 'vitest';
import {
  AudioSignalProcessor,
  averageBandEnergy,
  computeBandBins,
  computeRawBandEnergies,
} from './audioSignal';

describe('audioSignal — frequency band partitioning and averaging', () => {
  it('computes non-overlapping ascending bin indices for 20-250, 250-4000, 4000-20000 Hz', () => {
    const bins = computeBandBins(48000, 2048);
    expect(bins.bassStart).toBeGreaterThanOrEqual(1);
    expect(bins.bassEnd).toBeGreaterThan(bins.bassStart);
    expect(bins.midStart).toBe(bins.bassEnd + 1);
    expect(bins.midEnd).toBeGreaterThan(bins.midStart);
    expect(bins.highStart).toBe(bins.midEnd + 1);
    expect(bins.highEnd).toBeGreaterThan(bins.highStart);
    expect(bins.highEnd).toBeLessThan(1024);
  });

  it('averages specific band bins into normalized [0, 1] range', () => {
    const data = new Uint8Array(1024);
    const bins = computeBandBins(48000, 2048);

    // Fill only bass bins with full energy (255), mid with ~50% (128), high with 0
    for (let i = bins.bassStart; i <= bins.bassEnd; i++) data[i] = 255;
    for (let i = bins.midStart; i <= bins.midEnd; i++) data[i] = 128;

    const raw = computeRawBandEnergies(data, bins);
    expect(raw.bass).toBeCloseTo(1.0, 4);
    expect(raw.mid).toBeCloseTo(128 / 255, 3);
    expect(raw.high).toBe(0);
    expect(averageBandEnergy(new Uint8Array(0), 0, 10)).toBe(0);
  });
});

describe('audioSignal — exponential smoothing and beat detection', () => {
  it('converges exponentially with alpha = 0.15 toward constant input', () => {
    const processor = new AudioSignalProcessor(48000, 2048, { smoothingAlpha: 0.15 });
    const bins = processor.getBins();
    const data = new Uint8Array(1024);
    for (let i = bins.midStart; i <= bins.midEnd; i++) data[i] = 255;

    const frame1 = processor.update(data, 1 / 60);
    expect(frame1.mid).toBeCloseTo(0.15, 4);

    const frame2 = processor.update(data, 1 / 60);
    expect(frame2.mid).toBeCloseTo(0.15 + (1 - 0.15) * 0.15, 4);

    let last = frame2;
    for (let i = 0; i < 40; i++) {
      last = processor.update(data, 1 / 60);
    }
    expect(last.mid).toBeGreaterThan(0.99);
  });

  it('triggers beat on sudden low-frequency impulse, respects cooldown, and decays smoothly', () => {
    const processor = new AudioSignalProcessor(48000, 2048, {
      smoothingAlpha: 0.15,
      beatDeltaThreshold: 0.085,
      beatEnergyFloor: 0.12,
      beatCooldownSec: 0.22,
      beatDecayRate: 6.0,
    });
    const bins = processor.getBins();
    const silence = new Uint8Array(1024);
    const kick = new Uint8Array(1024);
    for (let i = bins.bassStart; i <= bins.bassEnd; i++) kick[i] = 220;

    // Warm up on quiet frames
    for (let i = 0; i < 5; i++) {
      const m = processor.update(silence, 1 / 60);
      expect(m.beatTriggered).toBe(false);
      expect(m.beat).toBe(0);
    }

    // Sudden kick spike should trigger beat
    const hit = processor.update(kick, 1 / 60);
    expect(hit.beatTriggered).toBe(true);
    expect(hit.beat).toBeGreaterThan(0.75);

    // Immediate next frame inside cooldown should NOT re-trigger and should start decaying
    const duringCooldown = processor.update(kick, 1 / 60);
    expect(duringCooldown.beatTriggered).toBe(false);
    expect(duringCooldown.beat).toBeLessThan(hit.beat);

    // Subsequent quiet frames should decay beat close to 0
    let decayed = duringCooldown;
    for (let i = 0; i < 30; i++) {
      decayed = processor.update(silence, 0.03);
    }
    expect(decayed.beat).toBeLessThan(0.05);
  });
});
