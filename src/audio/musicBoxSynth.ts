import { DEFAULT_SONG_ID, type SongId } from '../core/giftCodec';

interface MelodyNote {
  /** Melody frequency in Hz (0 = rest) */
  freq: number;
  /** Duration in eighth-note steps */
  steps: number;
  /** Optional warm 65-130 Hz bass root frequency in Hz */
  bass?: number;
  /** Soft bell chord harmony note in Hz */
  harmony?: number;
}

interface SongScore {
  label: string;
  stepSec: number;
  notes: readonly MelodyNote[];
}

// Note frequency table (Hz)
const N = {
  // Warm 65-130 Hz bass accompaniment register (feeds 20-250 Hz bass & beat detector!)
  C2: 65.41,
  D2: 73.42,
  E2: 82.41,
  F2: 87.31,
  G2: 98.0,
  A2: 110.0,
  B2: 123.47,
  C3: 130.81,

  // Mid harmony
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,

  // Crystalline music-box upper melody register
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
  C6: 1046.5,
} as const;

const JINGLE_BELLS_NOTES: readonly MelodyNote[] = [
  { freq: N.E5, steps: 2, bass: N.C2, harmony: N.C4 },
  { freq: N.E5, steps: 2, harmony: N.G4 },
  { freq: N.E5, steps: 4, bass: N.G2, harmony: N.C4 },
  { freq: N.E5, steps: 2, bass: N.C2, harmony: N.C4 },
  { freq: N.E5, steps: 2, harmony: N.G4 },
  { freq: N.E5, steps: 4, bass: N.G2, harmony: N.E4 },
  { freq: N.E5, steps: 2, bass: N.C2, harmony: N.C4 },
  { freq: N.G5, steps: 2, harmony: N.E4 },
  { freq: N.C5, steps: 3, bass: N.G2, harmony: N.G4 },
  { freq: N.D5, steps: 1 },
  { freq: N.E5, steps: 8, bass: N.C3, harmony: N.C4 },
  { freq: N.F5, steps: 2, bass: N.F2, harmony: N.A4 },
  { freq: N.F5, steps: 2, harmony: N.C4 },
  { freq: N.F5, steps: 3, bass: N.C3, harmony: N.A4 },
  { freq: N.F5, steps: 1 },
  { freq: N.F5, steps: 2, bass: N.C2, harmony: N.G4 },
  { freq: N.E5, steps: 2, harmony: N.C4 },
  { freq: N.E5, steps: 2, bass: N.G2, harmony: N.G4 },
  { freq: N.E5, steps: 1 },
  { freq: N.E5, steps: 1 },
  { freq: N.E5, steps: 2, bass: N.D2, harmony: N.A4 },
  { freq: N.D5, steps: 2, harmony: N.F4 },
  { freq: N.D5, steps: 2, bass: N.G2, harmony: N.B4 },
  { freq: N.E5, steps: 2, harmony: N.G4 },
  { freq: N.D5, steps: 4, bass: N.G2, harmony: N.B4 },
  { freq: N.G5, steps: 4, bass: N.G2, harmony: N.D4 },
  // Second phrase ending in tonic resolution
  { freq: N.E5, steps: 2, bass: N.C2, harmony: N.C4 },
  { freq: N.E5, steps: 2, harmony: N.G4 },
  { freq: N.E5, steps: 4, bass: N.G2, harmony: N.C4 },
  { freq: N.E5, steps: 2, bass: N.C2, harmony: N.C4 },
  { freq: N.E5, steps: 2, harmony: N.G4 },
  { freq: N.E5, steps: 4, bass: N.G2, harmony: N.E4 },
  { freq: N.E5, steps: 2, bass: N.C2, harmony: N.C4 },
  { freq: N.G5, steps: 2, harmony: N.E4 },
  { freq: N.C5, steps: 3, bass: N.G2, harmony: N.G4 },
  { freq: N.D5, steps: 1 },
  { freq: N.E5, steps: 8, bass: N.C3, harmony: N.C4 },
  { freq: N.F5, steps: 2, bass: N.F2, harmony: N.A4 },
  { freq: N.F5, steps: 2, harmony: N.C4 },
  { freq: N.F5, steps: 3, bass: N.C3, harmony: N.A4 },
  { freq: N.F5, steps: 1 },
  { freq: N.F5, steps: 2, bass: N.C2, harmony: N.G4 },
  { freq: N.E5, steps: 2, harmony: N.C4 },
  { freq: N.E5, steps: 2, bass: N.G2, harmony: N.G4 },
  { freq: N.E5, steps: 1 },
  { freq: N.E5, steps: 1 },
  { freq: N.G5, steps: 2, bass: N.G2, harmony: N.B4 },
  { freq: N.G5, steps: 2, harmony: N.D4 },
  { freq: N.F5, steps: 2, bass: N.G2, harmony: N.B4 },
  { freq: N.D5, steps: 2, harmony: N.G4 },
  { freq: N.C5, steps: 8, bass: N.C2, harmony: N.E4 },
];

// Silent Night (6/8 dreamy lullaby waltz with warm 65-130 Hz bass heartbeat)
const SILENT_NIGHT_NOTES: readonly MelodyNote[] = [
  { freq: N.G5, steps: 3, bass: N.C2, harmony: N.E4 },
  { freq: N.A5, steps: 1 },
  { freq: N.G5, steps: 2, harmony: N.C4 },
  { freq: N.E5, steps: 6, bass: N.G2, harmony: N.C4 },
  { freq: N.G5, steps: 3, bass: N.C2, harmony: N.E4 },
  { freq: N.A5, steps: 1 },
  { freq: N.G5, steps: 2, harmony: N.C4 },
  { freq: N.E5, steps: 6, bass: N.G2, harmony: N.C4 },
  { freq: N.D5, steps: 4, bass: N.G2, harmony: N.B4 },
  { freq: N.D5, steps: 2, harmony: N.G4 },
  { freq: N.B5, steps: 6, bass: N.G2, harmony: N.D4 },
  { freq: N.C6, steps: 4, bass: N.C3, harmony: N.E4 },
  { freq: N.C6, steps: 2, harmony: N.G4 },
  { freq: N.G5, steps: 6, bass: N.C2, harmony: N.E4 },
  { freq: N.A5, steps: 4, bass: N.F2, harmony: N.C4 },
  { freq: N.A5, steps: 2, harmony: N.F4 },
  { freq: N.C6, steps: 3, bass: N.F2, harmony: N.A4 },
  { freq: N.B5, steps: 1 },
  { freq: N.A5, steps: 2, harmony: N.F4 },
  { freq: N.G5, steps: 3, bass: N.C2, harmony: N.E4 },
  { freq: N.A5, steps: 1 },
  { freq: N.G5, steps: 2, harmony: N.C4 },
  { freq: N.E5, steps: 6, bass: N.G2, harmony: N.C4 },
  { freq: N.D5, steps: 4, bass: N.G2, harmony: N.B4 },
  { freq: N.D5, steps: 2, harmony: N.F4 },
  { freq: N.F5, steps: 3, bass: N.G2, harmony: N.B4 },
  { freq: N.D5, steps: 1 },
  { freq: N.B4, steps: 2, harmony: N.G4 },
  { freq: N.C5, steps: 6, bass: N.C2, harmony: N.E4 },
  { freq: N.E5, steps: 6, bass: N.C3, harmony: N.G4 },
  { freq: N.C5, steps: 3, bass: N.G2, harmony: N.G4 },
  { freq: N.G4, steps: 1 },
  { freq: N.E4, steps: 2 },
  { freq: N.G4, steps: 3, bass: N.G2, harmony: N.B4 },
  { freq: N.F4, steps: 1 },
  { freq: N.D4, steps: 2 },
  { freq: N.C4, steps: 8, bass: N.C2, harmony: N.E4 },
];

// We Wish You a Merry Christmas (joyful 3/4 waltz with warm 65-130 Hz bass)
const WE_WISH_NOTES: readonly MelodyNote[] = [
  { freq: N.G4, steps: 2, harmony: N.D4 },
  { freq: N.C5, steps: 2, bass: N.C2, harmony: N.E4 },
  { freq: N.C5, steps: 1 },
  { freq: N.D5, steps: 1 },
  { freq: N.C5, steps: 1 },
  { freq: N.B4, steps: 1 },
  { freq: N.A4, steps: 2, bass: N.F2, harmony: N.C4 },
  { freq: N.A4, steps: 2, harmony: N.F4 },
  { freq: N.A4, steps: 2, bass: N.D2, harmony: N.F4 },
  { freq: N.D5, steps: 2, bass: N.G2, harmony: N.B4 },
  { freq: N.D5, steps: 1 },
  { freq: N.E5, steps: 1 },
  { freq: N.D5, steps: 1 },
  { freq: N.C5, steps: 1 },
  { freq: N.B4, steps: 2, bass: N.G2, harmony: N.D4 },
  { freq: N.G4, steps: 2, harmony: N.B4 },
  { freq: N.G4, steps: 2, bass: N.E2, harmony: N.B4 },
  { freq: N.E5, steps: 2, bass: N.A2, harmony: N.C4 },
  { freq: N.E5, steps: 1 },
  { freq: N.F5, steps: 1 },
  { freq: N.E5, steps: 1 },
  { freq: N.D5, steps: 1 },
  { freq: N.C5, steps: 2, bass: N.F2, harmony: N.A4 },
  { freq: N.A4, steps: 2, harmony: N.F4 },
  { freq: N.G4, steps: 1, bass: N.G2 },
  { freq: N.G4, steps: 1 },
  { freq: N.A4, steps: 2, bass: N.D2, harmony: N.F4 },
  { freq: N.D5, steps: 2, bass: N.G2, harmony: N.B4 },
  { freq: N.B4, steps: 2, harmony: N.G4 },
  { freq: N.C5, steps: 6, bass: N.C2, harmony: N.E4 },
];

const SONG_SCORES: Record<SongId, SongScore> = {
  'jingle-bells': {
    label: '八音盒 · Jingle Bells',
    stepSec: 0.215,
    notes: JINGLE_BELLS_NOTES,
  },
  'silent-night': {
    label: '八音盒 · 平安夜',
    stepSec: 0.265,
    notes: SILENT_NIGHT_NOTES,
  },
  'we-wish': {
    label: '八音盒 · Merry Christmas',
    stepSec: 0.225,
    notes: WE_WISH_NOTES,
  },
};

export function getSongLabel(songId: SongId): string {
  return SONG_SCORES[songId]?.label ?? SONG_SCORES[DEFAULT_SONG_ID].label;
}

/**
 * Polyphonic Web Audio music-box synthesizer supporting 3 curated festive melodies,
 * each with warm 65-130 Hz bass accompaniment so bass & beat reactivity stay rich without MP3.
 */
export class MusicBoxSynth {
  private readonly ctx: AudioContext;
  private readonly output: GainNode;
  private readonly bassFilter: BiquadFilterNode;

  private songId: SongId;
  private timerId: number | null = null;
  private running = false;
  private visibilityPaused = false;
  private noteIndex = 0;
  private nextNoteTime = 0;

  constructor(ctx: AudioContext, destination: AudioNode, songId: SongId = DEFAULT_SONG_ID) {
    this.ctx = ctx;
    this.songId = songId;
    this.output = ctx.createGain();
    this.output.gain.value = 0.72;
    this.output.connect(destination);

    this.bassFilter = ctx.createBiquadFilter();
    this.bassFilter.type = 'lowpass';
    this.bassFilter.frequency.value = 210;
    this.bassFilter.Q.value = 1.2;
    this.bassFilter.connect(this.output);
  }

  getSongId(): SongId {
    return this.songId;
  }

  setSong(songId: SongId): void {
    if (this.songId === songId) return;
    this.songId = songId;
    this.noteIndex = 0;
    if (this.running) {
      this.nextNoteTime = this.ctx.currentTime + 0.06;
    }
  }

  isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.nextNoteTime = this.ctx.currentTime + 0.06;
    if (!this.visibilityPaused) {
      this.startTimer();
    }
  }

  stop(): void {
    this.running = false;
    this.stopTimer();
  }

  setVisibilityPaused(hidden: boolean): void {
    this.visibilityPaused = hidden;
    if (hidden) {
      this.stopTimer();
    } else if (this.running) {
      this.nextNoteTime = this.ctx.currentTime + 0.08;
      this.startTimer();
    }
  }

  private startTimer(): void {
    if (this.timerId !== null) return;
    this.timerId = window.setInterval(() => this.schedulerTick(), 45);
    this.schedulerTick();
  }

  private stopTimer(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private schedulerTick(): void {
    if (!this.running || this.visibilityPaused || this.ctx.state !== 'running') return;

    const score = SONG_SCORES[this.songId] ?? SONG_SCORES[DEFAULT_SONG_ID];
    const lookAheadSec = 0.16;
    while (this.nextNoteTime < this.ctx.currentTime + lookAheadSec) {
      const note = score.notes[this.noteIndex % score.notes.length];
      const dur = note.steps * score.stepSec;
      this.scheduleNote(note, this.nextNoteTime, dur);

      this.nextNoteTime += dur;
      this.noteIndex = (this.noteIndex + 1) % score.notes.length;
    }
  }

  private scheduleNote(note: MelodyNote, startTime: number, duration: number): void {
    if (note.freq > 0) {
      const oscMain = this.ctx.createOscillator();
      const oscOvertone = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      const overtoneGain = this.ctx.createGain();

      oscMain.type = 'sine';
      oscMain.frequency.setValueAtTime(note.freq, startTime);

      oscOvertone.type = 'triangle';
      oscOvertone.frequency.setValueAtTime(note.freq * 2, startTime);
      overtoneGain.gain.setValueAtTime(0.16, startTime);

      const release = Math.min(1.5, duration + 0.7);
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(0.24, startTime + 0.014);
      env.gain.exponentialRampToValueAtTime(0.0008, startTime + release);

      oscMain.connect(env);
      oscOvertone.connect(overtoneGain);
      overtoneGain.connect(env);
      env.connect(this.output);

      oscMain.start(startTime);
      oscOvertone.start(startTime);
      oscMain.stop(startTime + release + 0.03);
      oscOvertone.stop(startTime + release + 0.03);
    }

    if (note.harmony) {
      const harmOsc = this.ctx.createOscillator();
      const harmEnv = this.ctx.createGain();
      harmOsc.type = 'sine';
      harmOsc.frequency.setValueAtTime(note.harmony, startTime);

      const harmRelease = Math.min(1.2, duration + 0.45);
      harmEnv.gain.setValueAtTime(0.0001, startTime);
      harmEnv.gain.linearRampToValueAtTime(0.11, startTime + 0.02);
      harmEnv.gain.exponentialRampToValueAtTime(0.0008, startTime + harmRelease);

      harmOsc.connect(harmEnv);
      harmEnv.connect(this.output);

      harmOsc.start(startTime);
      harmOsc.stop(startTime + harmRelease + 0.03);
    }

    // Warm 65-130 Hz bass accompaniment + gentle beat sub-pulse
    if (note.bass) {
      const bassOsc = this.ctx.createOscillator();
      const bassSub = this.ctx.createOscillator();
      const bassEnv = this.ctx.createGain();

      bassOsc.type = 'triangle';
      bassOsc.frequency.setValueAtTime(note.bass, startTime);

      bassSub.type = 'sine';
      bassSub.frequency.setValueAtTime(Math.min(130, note.bass * 1.35), startTime);
      bassSub.frequency.exponentialRampToValueAtTime(Math.max(65, note.bass), startTime + 0.09);

      const bassRelease = Math.min(0.9, duration + 0.35);
      bassEnv.gain.setValueAtTime(0.0001, startTime);
      bassEnv.gain.linearRampToValueAtTime(0.56, startTime + 0.015);
      bassEnv.gain.exponentialRampToValueAtTime(0.001, startTime + bassRelease);

      bassOsc.connect(bassEnv);
      bassSub.connect(bassEnv);
      bassEnv.connect(this.bassFilter);

      bassOsc.start(startTime);
      bassSub.start(startTime);
      bassOsc.stop(startTime + bassRelease + 0.03);
      bassSub.stop(startTime + bassRelease + 0.03);
    }
  }

  dispose(): void {
    this.stop();
    this.output.disconnect();
    this.bassFilter.disconnect();
  }
}
