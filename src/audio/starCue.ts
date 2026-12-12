export type StarCue = 'unbox' | 'arrival' | 'crest' | 'fall' | 'land' | 'summon' | 'firework' | 'sleigh';

const noiseBufferCache = new WeakMap<AudioContext, AudioBuffer>();

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const existing = noiseBufferCache.get(ctx);
  if (existing) return existing;
  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.9));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 7919;
  for (let i = 0; i < length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = (seed / 0x100000000) * 2 - 1;
  }
  noiseBufferCache.set(ctx, buffer);
  return buffer;
}

export function playStarCue(ctx: AudioContext, output: AudioNode, cue: StarCue, bounce = 0): void {
  const now = ctx.currentTime;
  const pitch = cue === 'land' ? 2 ** ((bounce * 2) / 12) : 1;
  const strength = cue === 'land' ? 1 - bounce * 0.11 : 1;
  const tone = (
    frequency: number,
    endFrequency: number,
    delay: number,
    duration: number,
    volume: number,
    attack = cue === 'land' ? 0.013 : 0.13
  ) => {
    const start = now + delay;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.frequency.setValueAtTime(frequency * pitch, start);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency * pitch, start + duration);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(volume * strength, start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope).connect(output);
    oscillator.addEventListener(
      'ended',
      () => {
        oscillator.disconnect();
        envelope.disconnect();
      },
      { once: true }
    );
    oscillator.start(start);
    oscillator.stop(start + duration);
  };

  if (cue === 'firework') {
    // Cozy distant winter firework pop + delicate stardust crackle (never drowns out the music!)
    const scale = Math.max(0.75, Math.min(1.25, bounce || 1));
    const noiseBuf = getNoiseBuffer(ctx);

    // 1. Soft low-passed muffled distant thump
    const boomSrc = ctx.createBufferSource();
    boomSrc.buffer = noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220, now);
    lp.frequency.exponentialRampToValueAtTime(78, now + 0.34);
    const boomEnv = ctx.createGain();
    boomEnv.gain.setValueAtTime(0.0001, now);
    boomEnv.gain.exponentialRampToValueAtTime(0.072 * scale, now + 0.014);
    boomEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    boomSrc.connect(lp).connect(boomEnv).connect(output);
    boomSrc.addEventListener(
      'ended',
      () => {
        boomSrc.disconnect();
        lp.disconnect();
        boomEnv.disconnect();
      },
      { once: true }
    );
    boomSrc.start(now);
    boomSrc.stop(now + 0.4);

    // 2. Delicate airy distant sparkle crackle tail
    const crackleSrc = ctx.createBufferSource();
    crackleSrc.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(4200, now + 0.04);
    bp.Q.value = 1.4;
    const crackleEnv = ctx.createGain();
    crackleEnv.gain.setValueAtTime(0.0001, now + 0.03);
    crackleEnv.gain.exponentialRampToValueAtTime(0.018 * scale, now + 0.09);
    crackleEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
    crackleSrc.connect(bp).connect(crackleEnv).connect(output);
    crackleSrc.addEventListener(
      'ended',
      () => {
        crackleSrc.disconnect();
        bp.disconnect();
        crackleEnv.disconnect();
      },
      { once: true }
    );
    crackleSrc.start(now + 0.03);
    crackleSrc.stop(now + 0.65);

    // 3. Whisper-soft high crystalline shimmer overtone
    tone(2093, 2110, 0.05, 0.42, 0.006 * scale, 0.02);
    return;
  }

  if (cue === 'summon') {
    tone(1046.5, 1044, 0, 0.44, 0.051, 0.009);
    tone(2087, 2080, 0, 0.28, 0.018, 0.007);
    return;
  }

  if (cue === 'sleigh') {
    // Airy distant silver sleigh-bell shimmer synchronized with galloping reindeer (never competes with music)
    const clusters: ReadonlyArray<readonly [delay: number, gain: number]> = [
      [0.0, 0.011],
      [0.36, 0.014],
      [0.74, 0.013],
      [1.12, 0.009],
    ];
    for (const [baseDelay, vol] of clusters) {
      tone(2637, 2648, baseDelay, 0.42, vol, 0.012);
      tone(3136, 3150, baseDelay + 0.04, 0.45, vol * 0.85, 0.012);
      tone(3520, 3538, baseDelay + 0.08, 0.48, vol * 0.72, 0.012);
      tone(4186, 4202, baseDelay + 0.12, 0.52, vol * 0.55, 0.014);
    }
    return;
  }

  if (cue === 'unbox') {
    // Crisp tactile lid-pop + joyful ascending crystalline sparkle arpeggio as the star leaps out!
    tone(215, 92, 0.16, 0.14, 0.052, 0.01);
    tone(523.25, 528, 0.19, 0.65, 0.042, 0.016);
    tone(659.25, 665, 0.25, 0.68, 0.045, 0.016);
    tone(783.99, 790, 0.31, 0.72, 0.046, 0.016);
    tone(1046.5, 1054, 0.38, 0.84, 0.042, 0.018);
    tone(1318.5, 1328, 0.46, 0.96, 0.032, 0.02);
    tone(1568.0, 1580, 0.55, 1.05, 0.024, 0.022);
  } else if (cue === 'arrival') {
    tone(880, 932, 0, 1.25, 0.021);
    tone(1319, 1397, 0.14, 1.15, 0.012);
  } else if (cue === 'crest') {
    // Ethereal ascending crystalline wind-chime shimmer as the star breaks over the pine canopy
    tone(987.8, 996, 0, 0.85, 0.024, 0.032);
    tone(1318.5, 1326, 0.09, 0.88, 0.026, 0.028);
    tone(1568.0, 1578, 0.19, 0.92, 0.022, 0.026);
    tone(1975.5, 1988, 0.30, 1.05, 0.017, 0.024);
  } else if (cue === 'fall') {
    tone(1100, 390, 0, 0.90, 0.056);
    tone(1630, 680, 0.08, 0.76, 0.026);
  } else {
    tone(165, 96, 0, 0.15, 0.045);
    tone(659, 654, 0.012, 0.78, 0.062);
    tone(988, 984, 0.045, 0.65, 0.034);
    tone(1319, 1319, 0.088, 0.72, 0.024);
  }
}
