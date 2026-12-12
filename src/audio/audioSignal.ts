import type { AudioMetrics } from '../types';

export interface FrequencyBandBins {
  bassStart: number;
  bassEnd: number;
  midStart: number;
  midEnd: number;
  highStart: number;
  highEnd: number;
}

export interface AudioSignalOptions {
  /** Exponential moving average alpha (default 0.15) */
  smoothingAlpha?: number;
  /** Minimum positive low-frequency delta required to trigger a beat */
  beatDeltaThreshold?: number;
  /** Minimum raw bass energy floor to avoid silence/noise false triggers */
  beatEnergyFloor?: number;
  /** Refractory cooldown between beat triggers in seconds */
  beatCooldownSec?: number;
  /** Exponential decay rate for beat pulse (per second) */
  beatDecayRate?: number;
}

export function computeBandBins(sampleRate: number, fftSize: number): FrequencyBandBins {
  const binCount = Math.floor(fftSize / 2);
  const hzPerBin = sampleRate / fftSize;
  const maxBin = Math.max(0, binCount - 1);

  const freqToBin = (hz: number): number =>
    Math.max(0, Math.min(maxBin, Math.round(hz / hzPerBin)));

  const bassStart = Math.max(1, freqToBin(20));
  const bassEnd = Math.max(bassStart, freqToBin(250));

  const midStart = Math.min(maxBin, Math.max(bassEnd + 1, freqToBin(250)));
  const midEnd = Math.max(midStart, freqToBin(4000));

  const highStart = Math.min(maxBin, Math.max(midEnd + 1, freqToBin(4000)));
  const highEnd = Math.max(highStart, freqToBin(20000));

  return {
    bassStart,
    bassEnd,
    midStart,
    midEnd,
    highStart,
    highEnd,
  };
}

export function averageBandEnergy(
  frequencyData: Uint8Array,
  startBin: number,
  endBin: number
): number {
  if (frequencyData.length === 0) return 0;
  const start = Math.max(0, Math.min(frequencyData.length - 1, startBin));
  const end = Math.max(start, Math.min(frequencyData.length - 1, endBin));

  let sum = 0;
  const count = end - start + 1;
  for (let i = start; i <= end; i++) {
    sum += frequencyData[i];
  }
  return sum / (count * 255);
}

export function computeRawBandEnergies(
  frequencyData: Uint8Array,
  bins: FrequencyBandBins
): { bass: number; mid: number; high: number } {
  return {
    bass: averageBandEnergy(frequencyData, bins.bassStart, bins.bassEnd),
    mid: averageBandEnergy(frequencyData, bins.midStart, bins.midEnd),
    high: averageBandEnergy(frequencyData, bins.highStart, bins.highEnd),
  };
}

export class AudioSignalProcessor {
  private readonly alpha: number;
  private readonly beatDeltaThreshold: number;
  private readonly beatEnergyFloor: number;
  private readonly beatCooldownSec: number;
  private readonly beatDecayRate: number;

  private bins: FrequencyBandBins;
  private smoothedBass = 0;
  private smoothedMid = 0;
  private smoothedHigh = 0;
  private beat = 0;
  private cooldownRemaining = 0;

  constructor(
    sampleRate = 48000,
    fftSize = 2048,
    options: AudioSignalOptions = {}
  ) {
    this.bins = computeBandBins(sampleRate, fftSize);
    this.alpha = options.smoothingAlpha ?? 0.15;
    this.beatDeltaThreshold = options.beatDeltaThreshold ?? 0.085;
    this.beatEnergyFloor = options.beatEnergyFloor ?? 0.12;
    this.beatCooldownSec = options.beatCooldownSec ?? 0.22;
    this.beatDecayRate = options.beatDecayRate ?? 5.5;
  }

  reconfigure(sampleRate: number, fftSize: number): void {
    this.bins = computeBandBins(sampleRate, fftSize);
  }

  getBins(): FrequencyBandBins {
    return this.bins;
  }

  reset(): void {
    this.smoothedBass = 0;
    this.smoothedMid = 0;
    this.smoothedHigh = 0;
    this.beat = 0;
    this.cooldownRemaining = 0;
  }

  update(frequencyData: Uint8Array, dt: number): AudioMetrics {
    const safeDt = Math.max(0, Math.min(dt, 0.05));
    const raw = computeRawBandEnergies(frequencyData, this.bins);

    // Compare current frame raw bass against previous smoothed baseline
    const bassDelta = raw.bass - this.smoothedBass;

    this.smoothedBass += (raw.bass - this.smoothedBass) * this.alpha;
    this.smoothedMid += (raw.mid - this.smoothedMid) * this.alpha;
    this.smoothedHigh += (raw.high - this.smoothedHigh) * this.alpha;

    this.cooldownRemaining = Math.max(0, this.cooldownRemaining - safeDt);
    let beatTriggered = false;

    if (
      bassDelta >= this.beatDeltaThreshold &&
      raw.bass >= this.beatEnergyFloor &&
      this.cooldownRemaining <= 0
    ) {
      const intensity = Math.min(1, 0.72 + bassDelta * 1.4);
      this.beat = Math.max(this.beat, intensity);
      this.cooldownRemaining = this.beatCooldownSec;
      beatTriggered = true;
    } else {
      this.beat *= Math.exp(-this.beatDecayRate * safeDt);
      if (this.beat < 0.002) this.beat = 0;
    }

    return {
      bass: this.smoothedBass,
      mid: this.smoothedMid,
      high: this.smoothedHigh,
      rawBass: raw.bass,
      beat: this.beat,
      beatTriggered,
    };
  }
}
