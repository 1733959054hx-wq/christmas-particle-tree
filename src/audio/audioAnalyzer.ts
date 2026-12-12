import { DEFAULT_SONG_ID, type SongId } from '../core/giftCodec';
import type { AudioMetrics, AudioSourceKind } from '../types';
import { AudioSignalProcessor } from './audioSignal';
import { getSongLabel, MusicBoxSynth } from './musicBoxSynth';
import { playStarCue, type StarCue } from './starCue';

export interface AudioEngineCallbacks {
  onStateChange?: (state: { playing: boolean; source: AudioSourceKind; label: string }) => void;
}

function resolveDefaultTrackUrl(): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}audio/jingle-bells.mp3`;
}

export class AudioEngine {
  private readonly callbacks: AudioEngineCallbacks;

  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private frequencyBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(1024));
  private processor: AudioSignalProcessor = new AudioSignalProcessor(48000, 2048);

  private audioElement: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private synth: MusicBoxSynth | null = null;
  private customObjectUrl: string | null = null;

  private songId: SongId;
  private sourceKind: AudioSourceKind = 'synth';
  private trackLabel: string;
  private playing = false;
  private initialized = false;
  private visibilityPaused = false;
  private iosSilentUnlocked = false;
  private weixinHooked = false;

  private readonly emptyMetrics: AudioMetrics = {
    bass: 0,
    mid: 0,
    high: 0,
    rawBass: 0,
    beat: 0,
    beatTriggered: false,
  };

  constructor(callbacks: AudioEngineCallbacks = {}, initialSong: SongId = DEFAULT_SONG_ID) {
    this.callbacks = callbacks;
    this.songId = initialSong;
    this.trackLabel = getSongLabel(initialSong);
    this.registerWeixinBridgeHook();
  }

  private registerWeixinBridgeHook(): void {
    if (this.weixinHooked || typeof document === 'undefined') return;
    this.weixinHooked = true;
    document.addEventListener(
      'WeixinJSBridgeReady',
      () => {
        this.unlockSync();
        if (this.playing) {
          this.audioElement?.play().catch(() => {});
        }
      },
      false
    );
  }

  private ensureGraph(): AudioContext {
    if (this.ctx && this.analyser && this.masterGain) {
      return this.ctx;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.55;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.85;

    const musicGain = ctx.createGain();
    analyser.connect(musicGain);
    musicGain.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Pre-allocate Uint8Array outside render loop (zero per-frame GC)
    this.frequencyBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    this.processor.reconfigure(ctx.sampleRate, analyser.fftSize);

    this.ctx = ctx;
    this.analyser = analyser;
    this.masterGain = masterGain;
    this.musicGain = musicGain;

    return ctx;
  }

  /**
   * Synchronous audio unlock for iOS Safari / Android Chrome / WeChat inside a user gesture.
   * Plays a 1-sample silent buffer on first unlock to reliably wake iOS WebKit audio.
   */
  unlockSync(): void {
    const ctx = this.ensureGraph();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!this.iosSilentUnlocked) {
      this.iosSilentUnlocked = true;
      try {
        const silentBuf = ctx.createBuffer(1, 1, ctx.sampleRate);
        const src = ctx.createBufferSource();
        src.buffer = silentBuf;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
        // ignore if already unlocked
      }
    }
    if (this.audioElement && this.sourceKind !== 'synth' && this.playing) {
      this.audioElement.play().catch(() => {});
    }
  }

  private async probeDefaultMp3(url: string): Promise<boolean> {
    try {
      const res = await fetch(url, { method: 'HEAD' });
      if (!res.ok) return false;
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      // Strictly verify Content-Type is audio/* (prevents SPA 200 text/html fallback false positives)
      return contentType.startsWith('audio/');
    } catch {
      return false;
    }
  }

  private ensureAudioElement(): HTMLAudioElement {
    const ctx = this.ensureGraph();
    if (!this.audioElement) {
      const el = document.createElement('audio');
      el.loop = true;
      el.crossOrigin = 'anonymous';
      el.preload = 'auto';
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', 'true');
      this.audioElement = el;

      this.mediaSource = ctx.createMediaElementSource(el);
      this.mediaSource.connect(this.analyser!);
    }
    return this.audioElement;
  }

  private emitState(): void {
    this.callbacks.onStateChange?.({
      playing: this.playing,
      source: this.sourceKind,
      label: this.trackLabel,
    });
  }

  /**
   * Switches curated music-box song (used by ?maker live preview & encoded ?g= song selection).
   */
  selectCuratedSong(songId: SongId): void {
    this.songId = songId;
    if (this.audioElement) {
      this.audioElement.pause();
    }
    this.sourceKind = 'synth';
    this.trackLabel = getSongLabel(songId);
    if (this.synth) {
      this.synth.setSong(songId);
      if (this.playing) this.synth.start();
    } else if (this.ctx && this.analyser && this.playing) {
      this.synth = new MusicBoxSynth(this.ctx, this.analyser, songId);
      this.synth.start();
    }
    this.emitState();
  }

  /**
   * Boots default audio:
   * - If author explicitly selected Silent Night or We Wish in ?g=, play that curated music-box song immediately.
   * - Otherwise prefer verified audio/* /audio/jingle-bells.mp3 if present, falling back to MusicBoxSynth.
   */
  async startDefault(): Promise<void> {
    this.unlockSync();
    const ctx = this.ensureGraph();

    if (this.initialized) {
      await this.play();
      return;
    }
    this.initialized = true;

    if (this.songId === DEFAULT_SONG_ID) {
      const defaultUrl = resolveDefaultTrackUrl();
      const hasMp3 = await this.probeDefaultMp3(defaultUrl);
      if (this.ctx !== ctx) return;

      if (hasMp3) {
        const el = this.ensureAudioElement();
        el.src = defaultUrl;
        this.sourceKind = 'mp3';
        this.trackLabel = 'Jingle Bells (MP3)';
        this.playing = true;
        try {
          await ctx.resume();
          await el.play();
          if (this.ctx !== ctx) return;
          this.emitState();
          return;
        } catch {
          // Fall back to music box if media playback fails
        }
      }
    }

    if (this.ctx !== ctx) return;
    this.synth = new MusicBoxSynth(ctx, this.analyser!, this.songId);
    this.sourceKind = 'synth';
    this.trackLabel = getSongLabel(this.songId);
    this.playing = true;
    await ctx.resume().catch(() => {});
    this.synth?.start();
    this.emitState();
  }

  async loadCustomFile(file: File): Promise<void> {
    this.unlockSync();
    const ctx = this.ensureGraph();
    this.initialized = true;

    if (this.synth) {
      this.synth.stop();
    }

    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }

    const url = URL.createObjectURL(file);
    this.customObjectUrl = url;

    const el = this.ensureAudioElement();
    el.src = url;
    this.sourceKind = 'custom';
    const cleanName = file.name.replace(/\.[^/.]+$/, '').slice(0, 26);
    this.trackLabel = cleanName || '自定义配乐';
    this.playing = true;

    await ctx.resume().catch(() => {});
    await el.play().catch(() => {});
    this.emitState();
  }

  async play(): Promise<void> {
    if (!this.initialized) {
      await this.startDefault();
      return;
    }
    this.unlockSync();
    const ctx = this.ensureGraph();
    await ctx.resume().catch(() => {});

    this.playing = true;
    if (this.sourceKind === 'synth') {
      if (!this.synth) {
        this.synth = new MusicBoxSynth(ctx, this.analyser!, this.songId);
      }
      this.synth.start();
    } else if (this.audioElement) {
      await this.audioElement.play().catch(() => {});
    }
    this.emitState();
  }

  pause(): void {
    this.playing = false;
    if (this.synth) {
      this.synth.stop();
    }
    if (this.audioElement) {
      this.audioElement.pause();
    }
    this.emitState();
  }

  async togglePlay(): Promise<void> {
    if (this.playing) {
      this.pause();
    } else {
      await this.play();
    }
  }

  setVisibilityPaused(hidden: boolean): void {
    this.visibilityPaused = hidden;
    this.synth?.setVisibilityPaused(hidden);

    if (!hidden && this.playing && this.ctx && this.ctx.state === 'suspended') {
      // iOS Safari suspends AudioContext on screen lock / app switch — resume automatically
      this.ctx.resume().catch(() => {});
    }

    if (!this.audioElement || this.sourceKind === 'synth') return;
    if (hidden) {
      this.audioElement.pause();
    } else if (this.playing) {
      this.audioElement.play().catch(() => {});
    }
  }

  isPlaying(): boolean {
    return this.playing;
  }

  canPlaySound(): boolean {
    return !this.visibilityPaused && this.ensureGraph().state === 'running';
  }

  playOpeningCue(cue: StarCue, bounce = 0): boolean {
    const ctx = this.ensureGraph();
    if (ctx.state !== 'running' || !this.masterGain || this.visibilityPaused) return false;
    playStarCue(ctx, this.masterGain, cue, bounce);
    if (this.musicGain) {
      const now = ctx.currentTime;
      const level = this.musicGain.gain;
      level.cancelScheduledValues(now);
      level.setValueAtTime(level.value, now);
      level.linearRampToValueAtTime(cue === 'land' ? 0.52 : 0.7, now + 0.025);
      level.linearRampToValueAtTime(1, now + (cue === 'land' ? 0.34 : 0.58));
    }
    return true;
  }

  getSourceKind(): AudioSourceKind {
    return this.sourceKind;
  }

  getTrackLabel(): string {
    return this.trackLabel;
  }

  sample(dt: number): AudioMetrics {
    if (!this.analyser || !this.playing || this.visibilityPaused) {
      this.frequencyBuffer.fill(0);
      return this.analyser ? this.processor.update(this.frequencyBuffer, dt) : this.emptyMetrics;
    }

    this.analyser.getByteFrequencyData(this.frequencyBuffer);
    return this.processor.update(this.frequencyBuffer, dt);
  }

  dispose(): void {
    this.pause();
    this.synth?.dispose();
    this.synth = null;
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }
    if (this.audioElement) {
      this.audioElement.src = '';
      this.audioElement = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.analyser = null;
    this.masterGain = null;
    this.musicGain = null;
  }
}
