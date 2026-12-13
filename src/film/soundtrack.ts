import { MusicBoxSynth } from '../audio/musicBoxSynth';
import { playStarCue } from '../audio/starCue';
import type { SongId } from '../types';
import { cues, type Cue } from './filmScore';
import { ease } from './score';
import { seed } from './geometry';

function orchestra(ctx: AudioContext, song: SongId) {
  const mix = ctx.createGain(),
    music = ctx.createGain(),
    sfx = ctx.createGain(),
    meter = ctx.createAnalyser();
  const out = ctx.createGain(),
    verb = ctx.createConvolver(),
    send = ctx.createGain();
  music.gain.value = 0.46;
  sfx.gain.value = 1.13;
  mix.gain.value = 0.88;
  music.connect(mix);
  sfx.connect(mix);
  mix.connect(meter).connect(out).connect(ctx.destination);
  meter.fftSize = 512;
  const data = new Float32Array(meter.fftSize);
  const synth = new MusicBoxSynth(ctx, music, song);
  const rng = seed(310);
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.47), ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const a = impulse.getChannelData(c);
    for (let i = 0; i < a.length; i++) a[i] = (rng() * 2 - 1) * (1 - i / a.length) ** 3;
  }
  verb.buffer = impulse;
  send.gain.value = 0.215;
  mix.connect(send).connect(verb).connect(meter);
  function note(
    hz: number,
    end: number,
    delay: number,
    length: number,
    volume: number,
    pan = 0,
    rise = 0.014
  ) {
    const osc = ctx.createOscillator(),
      amp = ctx.createGain(),
      position = ctx.createStereoPanner();
    const start = ctx.currentTime + delay;
    position.pan.value = pan;
    osc.frequency.setValueAtTime(hz, start);
    osc.frequency.exponentialRampToValueAtTime(end, start + length);
    amp.gain.setValueAtTime(0.00001, start);
    amp.gain.exponentialRampToValueAtTime(volume, start + rise);
    amp.gain.exponentialRampToValueAtTime(0.00001, start + length);
    osc.connect(amp).connect(position).connect(sfx);
    osc.onended = () => {
      osc.disconnect();
      amp.disconnect();
      position.disconnect();
    };
    osc.start(start);
    osc.stop(start + length + 0.01);
  }
  function air(freq: number, end: number, len: number, volume: number) {
    const wind = ctx.createBufferSource(),
      amp = ctx.createGain(),
      lp = ctx.createBiquadFilter();
    wind.buffer = impulse;
    wind.loop = true;
    lp.type = 'bandpass';
    lp.Q.value = 0.78;
    const now = ctx.currentTime;
    lp.frequency.setValueAtTime(freq, now);
    lp.frequency.exponentialRampToValueAtTime(end, now + len);
    amp.gain.setValueAtTime(0.00001, now);
    amp.gain.linearRampToValueAtTime(volume, now + len * 0.1);
    amp.gain.exponentialRampToValueAtTime(0.00001, now + len);
    wind.connect(lp).connect(amp).connect(sfx);
    wind.onended = () => {
      wind.disconnect();
      lp.disconnect();
      amp.disconnect();
    };
    wind.start(now);
    wind.stop(now + len);
  }
  let index = 0,
    energy = 0;
  const played: Cue[] = [];
  function cue(id: Cue) {
    played.push(id);
    const peal = (steps: number[], spacing: number, gain: number) => {
      steps.forEach((f, i) =>
        note(f, f * 1.001, spacing * i, 1.82, gain * (1 - 0.067 * i), Math.sin(i * 1.92) * 0.52)
      );
    };
    switch (id) {
      case 'fall':
        note(1568, 392, 0, 3.16, 0.031, -0.32, 0.24);
        note(2093, 526, 0.13, 3, 0.016, 0.39, 0.27);
        air(6100, 330, 1.21, 0.048);
        break;
      case 'grow':
        peal([392, 523, 659, 784, 1047, 1319, 1568, 2093], 0.646, 0.033);
        break;
      case 'breath':
        air(290, 4400, 1.65, 0.126);
        peal([1319, 1568, 2093], 0.12, 0.019);
        break;
      case 'crystal':
        peal([1047, 1568, 2093, 2637], 0.133, 0.036);
        note(196, 196, 0, 3.62, 0.052, 0, 0.24);
        break;
      case 'hearth':
        peal([262, 330, 392, 523], 0.22, 0.029);
        break;
      case 'quill':
        note(659, 1319, 0, 0.96, 0.025, -0.4, 0.11);
        break;
      case 'ink':
        peal([1047, 1319, 1568], 0.102, 0.019);
        break;
      case 'seal':
        peal([784, 1047, 1568], 0.097, 0.032);
        break;
      case 'firework':
        playStarCue(ctx, sfx, id);
        note(129, 47, 0.035, 0.71, 0.078, rng() - 0.5, 0.025);
        break;
      default:
        playStarCue(ctx, sfx, id);
    }
  }
  return {
    played,
    start() {
      synth.start();
    },
    mute(silent: boolean) {
      out.gain.setTargetAtTime(silent ? 0 : 1, ctx.currentTime, 0.018);
    },
    heart() {
      note(784, 784, 0, 0.48, 0.063);
      note(1174, 1174, 0.12, 0.53, 0.039);
    },
    tick(t: number) {
      if (ctx.state !== 'running') return 0;
      while (index < cues.length && cues[index][0] <= t) cue(cues[index++][1]);
      music.gain.setTargetAtTime(
        0.48 - 0.16 * ease(37.2, 38.3, t) - 0.14 * ease(50, 53, t),
        ctx.currentTime,
        0.24
      );
      meter.getFloatTimeDomainData(data);
      let sum = 0;
      for (const s of data) sum += s * s;
      const value = Math.min(1, Math.sqrt(sum / data.length) * 8);
      energy += (value - energy) * (value > energy ? 0.42 : 0.1);
      return energy;
    },
    dispose() {
      synth.dispose();
      out.disconnect();
      verb.disconnect();
      mix.disconnect();
      meter.disconnect();
    },
  };
}

// Create and resume in the same pointer/keyboard event as the gift opening.
// Muting keeps the score in sync. Pausing instead suspends the audio clock.
export function soundtrack(song: SongId) {
  let ctx: AudioContext | undefined, band: ReturnType<typeof orchestra> | undefined;
  let muted = false,
    paused = false;
  const resume = () => {
    if (!ctx || paused) return;
    if (ctx.state !== 'running')
      void ctx.resume().catch(() => {
        muted = true;
        band?.mute(true);
      });
  };
  return {
    get muted() {
      return muted || (!!ctx && ctx.state !== 'running' && !paused);
    },
    get played() {
      return band?.played ?? [];
    },
    get state() {
      return ctx?.state ?? 'idle';
    },
    start() {
      if (!window.AudioContext) return;
      ctx ??= new AudioContext();
      paused = false;
      resume();
      band?.dispose();
      band = orchestra(ctx, song);
      band.mute(muted);
      band.start();
    },
    toggle() {
      muted = !this.muted;
      if (!muted) resume();
      band?.mute(muted);
    },
    pause(value: boolean) {
      paused = value;
      if (value) void ctx?.suspend().catch(() => {});
      else resume();
    },
    tick(t: number) {
      return band?.tick(t) ?? 0;
    },
    heart() {
      band?.heart();
    },
    dispose() {
      band?.dispose();
      void ctx?.close();
    },
  };
}
