import type { AudioMetrics, TreeMode } from '../types';

export interface RhythmChoreographerOptions {
  /** Whether to perform the opening Tree -> Nebula -> Heart showcase once */
  enableOpeningShowcase?: boolean;
  /** Minimum dwell time on FORMED before waiting for a musical beat (seconds) */
  formedMinSec?: number;
  /** Maximum dwell time on FORMED if no beat arrives (seconds) */
  formedMaxSec?: number;
  /** Minimum dwell time on SCATTER before waiting for a musical beat (seconds) */
  scatterMinSec?: number;
  /** Maximum dwell time on SCATTER if no beat arrives (seconds) */
  scatterMaxSec?: number;
  /** Beat intensity threshold that triggers an on-beat transition */
  beatThreshold?: number;
}

export interface RhythmTickResult {
  nextMode: TreeMode | null;
  openGreetingCard: boolean;
}

/**
 * Pure music-synchronized choreographer for touch/mouse ambient mode:
 * - Opening act (once): FORMED -> (on beat) -> SCATTER -> (on beat) -> HEART + Greeting Card
 * - Ambient loop: alternates FORMED <-> SCATTER in sync with musical beats/phrases
 * - Automatically yields when camera gesture tracking is active or user pauses auto-rhythm
 */
export class RhythmChoreographer {
  private readonly formedMinSec: number;
  private readonly formedMaxSec: number;
  private readonly scatterMinSec: number;
  private readonly scatterMaxSec: number;
  private readonly beatThreshold: number;

  private enabled: boolean;
  private currentMode: TreeMode;
  private phaseElapsed = 0;
  private openingShowcasePending: boolean;
  private openingStep: 'tree' | 'scatter' | 'done';
  private cardOpen = false;

  constructor(
    initialMode: TreeMode = 'FORMED',
    options: RhythmChoreographerOptions = {}
  ) {
    this.currentMode = initialMode;
    this.enabled = false;
    this.openingShowcasePending = options.enableOpeningShowcase ?? true;
    this.openingStep = this.openingShowcasePending ? 'tree' : 'done';

    this.formedMinSec = options.formedMinSec ?? 9.0;
    this.formedMaxSec = options.formedMaxSec ?? 13.0;
    this.scatterMinSec = options.scatterMinSec ?? 6.5;
    this.scatterMaxSec = options.scatterMaxSec ?? 9.5;
    this.beatThreshold = options.beatThreshold ?? 0.45;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    this.phaseElapsed = 0;
  }

  setCardOpen(open: boolean): void {
    this.cardOpen = open;
    if (!open && this.currentMode === 'HEART') {
      // Give the user comfortable time admiring the 3D heart before gently returning on rhythm
      this.phaseElapsed = 0;
    }
  }

  /**
   * Synchronizes external/manual mode changes without fighting the user.
   */
  notifyModeChanged(mode: TreeMode, isManual: boolean): void {
    this.currentMode = mode;
    this.phaseElapsed = 0;
    if (mode === 'HEART') {
      // User already saw the heart; no need to repeat opening heart surprise
      this.openingShowcasePending = false;
      this.openingStep = 'done';
    } else if (isManual && this.openingStep === 'tree' && mode === 'SCATTER') {
      // If user manually scattered during opening tree, smoothly continue toward heart or ambient
      this.openingStep = 'scatter';
    }
  }

  update(dt: number, audio: AudioMetrics): RhythmTickResult {
    if (!this.enabled || this.cardOpen) {
      return { nextMode: null, openGreetingCard: false };
    }

    const safeDt = Math.max(0, Math.min(dt, 0.05));
    this.phaseElapsed += safeDt;

    const onBeat = audio.beatTriggered || audio.beat >= this.beatThreshold;

    if (this.currentMode === 'FORMED') {
      const readyForBeat = this.phaseElapsed >= this.formedMinSec && onBeat;
      const reachedMax = this.phaseElapsed >= this.formedMaxSec;
      if (readyForBeat || reachedMax) {
        this.currentMode = 'SCATTER';
        this.phaseElapsed = 0;
        if (this.openingShowcasePending && this.openingStep === 'tree') {
          this.openingStep = 'scatter';
        }
        return { nextMode: 'SCATTER', openGreetingCard: false };
      }
      return { nextMode: null, openGreetingCard: false };
    }

    if (this.currentMode === 'SCATTER') {
      const readyForBeat = this.phaseElapsed >= this.scatterMinSec && onBeat;
      const reachedMax = this.phaseElapsed >= this.scatterMaxSec;
      if (readyForBeat || reachedMax) {
        // Complete opening ceremony once by blooming into 3D glowing heart + greeting card
        if (this.openingShowcasePending && this.openingStep === 'scatter') {
          this.openingShowcasePending = false;
          this.openingStep = 'done';
          this.currentMode = 'HEART';
          this.phaseElapsed = 0;
          return { nextMode: 'HEART', openGreetingCard: true };
        }

        // Ongoing ambient rhythm loop: reform back into the Christmas tree
        this.currentMode = 'FORMED';
        this.phaseElapsed = 0;
        return { nextMode: 'FORMED', openGreetingCard: false };
      }
      return { nextMode: null, openGreetingCard: false };
    }

    // HEART (with greeting card closed): hold lovingly for ~8.5s then return to tree on beat
    const heartMin = 8.5;
    const heartMax = 12.0;
    if ((this.phaseElapsed >= heartMin && onBeat) || this.phaseElapsed >= heartMax) {
      this.currentMode = 'FORMED';
      this.phaseElapsed = 0;
      return { nextMode: 'FORMED', openGreetingCard: false };
    }

    return { nextMode: null, openGreetingCard: false };
  }
}
