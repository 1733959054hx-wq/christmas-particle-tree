import { describe, expect, it } from 'vitest';
import type { AudioMetrics } from '../types';
import { RhythmChoreographer } from './rhythmChoreographer';

const quietAudio: AudioMetrics = {
  bass: 0.1,
  mid: 0.1,
  high: 0.05,
  rawBass: 0.1,
  beat: 0.0,
  beatTriggered: false,
};

const beatAudio: AudioMetrics = {
  bass: 0.65,
  mid: 0.35,
  high: 0.2,
  rawBass: 0.8,
  beat: 0.88,
  beatTriggered: true,
};

function advance(
  choreo: RhythmChoreographer,
  seconds: number,
  audio: AudioMetrics,
  step = 0.05
) {
  let result = { nextMode: null as ReturnType<RhythmChoreographer['update']>['nextMode'], openGreetingCard: false };
  const steps = Math.round(seconds / step);
  for (let i = 0; i < steps; i++) {
    const r = choreo.update(step, audio);
    if (r.nextMode !== null) {
      result = r;
    }
  }
  return result;
}

describe('RhythmChoreographer — opening ceremony and ambient beat loop', () => {
  it('stays idle when disabled', () => {
    const choreo = new RhythmChoreographer('FORMED');
    const r = advance(choreo, 20, beatAudio);
    expect(r.nextMode).toBeNull();
  });

  it('plays opening FORMED -> SCATTER -> HEART+Card once on musical beats, then loops FORMED <-> SCATTER', () => {
    const choreo = new RhythmChoreographer('FORMED', {
      enableOpeningShowcase: true,
      formedMinSec: 5,
      formedMaxSec: 8,
      scatterMinSec: 4,
      scatterMaxSec: 7,
    });
    choreo.setEnabled(true);

    // Before formedMinSec, even a strong beat should not rush transition
    expect(advance(choreo, 4.5, beatAudio).nextMode).toBeNull();

    // After formedMinSec, a beat triggers SCATTER
    const toScatter = advance(choreo, 0.6, beatAudio);
    expect(toScatter.nextMode).toBe('SCATTER');
    expect(toScatter.openGreetingCard).toBe(false);

    // After scatterMinSec, a beat triggers opening HEART + greeting card
    advance(choreo, 3.8, quietAudio);
    const toHeart = advance(choreo, 0.3, beatAudio);
    expect(toHeart.nextMode).toBe('HEART');
    expect(toHeart.openGreetingCard).toBe(true);

    // While card is open, choreographer pauses transitions
    choreo.setCardOpen(true);
    expect(advance(choreo, 15, beatAudio).nextMode).toBeNull();

    // After closing card, gently returns to FORMED on beat
    choreo.setCardOpen(false);
    advance(choreo, 8.2, quietAudio);
    const backToTree = advance(choreo, 0.4, beatAudio);
    expect(backToTree.nextMode).toBe('FORMED');

    // Second cycle loops SCATTER -> FORMED (does NOT pop the greeting card again)
    advance(choreo, 4.9, quietAudio);
    expect(advance(choreo, 0.2, beatAudio).nextMode).toBe('SCATTER');
    advance(choreo, 3.9, quietAudio);
    const secondReturn = advance(choreo, 0.2, beatAudio);
    expect(secondReturn.nextMode).toBe('FORMED');
    expect(secondReturn.openGreetingCard).toBe(false);
  });

  it('falls back to max dwell timer even when audio is muted/quiet', () => {
    const choreo = new RhythmChoreographer('FORMED', {
      enableOpeningShowcase: false,
      formedMinSec: 5,
      formedMaxSec: 7,
    });
    choreo.setEnabled(true);

    const switched = advance(choreo, 7.1, quietAudio);
    expect(switched.nextMode).toBe('SCATTER');
  });
});
