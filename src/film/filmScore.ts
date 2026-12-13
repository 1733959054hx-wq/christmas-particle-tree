import type { World } from '../core/world';
import { clamp01, crossing, ease, endOfCut, leave, stageAt, takeoff, touch, summit } from './score';
import { createSummonCharge } from '../vision/summonCharge';

export const parcelDistance = 15.96;
export const liftOff = 3.1;
export const cueFlight = liftOff + takeoff - 1.14;
// Wait just before the first beacon frame, including its bell cue.
export const gateFrame = cueFlight - 0.001;
export const invite = cueFlight - 3.5;
export const penDown = liftOff + endOfCut - 0.12;
// Warm the shared room independently of the selected letter. At the
// fireworks cue the lake-only composition no longer touches its shaders.
export const warmupFrames = [
  0,
  0.81,
  5.15,
  6.74,
  17,
  18.95,
  23.7,
  liftOff + leave + crossing * 0.32,
  liftOff + leave + crossing,
  penDown - 1.2,
  49.22,
  0,
] as const;
export const signature = 47.56;
export const duration = 51;
export const fireworks = [
  // burst, x, y, z, radius, colour, pattern
  [48.11, -5.38, 6.04, -5, 2.63, 0xffb659, 0],
  [48.47, 4.81, 5.12, -4, 2.34, 0x8ae7ff, 1],
  [48.96, 2.91, 8.56, -8, 2.63, 0xff856c, 2],
  [49.53, -3.25, 8.27, -7, 2.83, 0xffdd94, 1],
  [49.84, 5.94, 7.31, -6, 2.73, 0xffc884, 0],
  [50.24, 0, 9.21, -8, 3.14, 0xffda92, 2],
] as const;
export const cues = [
  [0, 'unbox'],
  [0.6, 'arrival'],
  [liftOff, 'fall'],
  [liftOff + touch, 'land'],
  [liftOff + touch + 0.72, 'grow'],
  [liftOff + summit, 'crest'],
  [liftOff + summit + 1.2, 'breath'],
  [cueFlight, 'summon'],
  [liftOff + takeoff + 1.2, 'sleigh'],
  [23.39, 'sleigh'],
  [25.2, 'sleigh'],
  [28.73, 'crystal'],
  [31.11, 'hearth'],
  [penDown - 0.83, 'quill'],
  [penDown, 'ink'],
  [signature, 'seal'],
  ...fireworks.map(([t]) => [t, 'firework'] as const),
] as const;
export type Cue = (typeof cues)[number][1];

export interface Crossing {
  from: World;
  to: World;
  elapsed: number;
  moving: boolean;
}

export function tripTime({ from, to }: Pick<Crossing, 'from' | 'to'>) {
  return from === 'lake' || to === 'lake' ? 5.8 : 2.85;
}

// The whole film plays to the wide room before any framing choice takes effect.
// Keep the principal point centred whenever the camera passes the glass.
export function picture(t: number, world: World = 'duet', trip?: Crossing) {
  const stage = stageAt(t - liftOff);
  const act = Math.min(t - liftOff, stage.act);
  let { p, reading } = stage;
  let cabin = world === 'hearth' ? reading : 0;
  if (world === 'lake' && t > penDown - 4.48) {
    p = 1 - clamp01((t - penDown + 4.48) / 3.78);
    reading = clamp01((t - penDown + 1.36) / 1.36);
  }
  if (trip) {
    const { from, to, elapsed } = trip;
    const total = tripTime(trip);
    if (from !== 'lake' && to !== 'lake') {
      const amount = clamp01(elapsed / total);
      return { act, p: 1, reading: 1, cabin: to === 'hearth' ? amount : 1 - amount };
    }
    const pass = clamp01((elapsed - 1.32) / (total - 2.64));
    p = from === 'lake' ? pass : 1 - pass;
    const out = 1 - clamp01(elapsed / 1.32);
    const into = 1 - clamp01((total - elapsed) / 1.32);
    reading = out + into;
    cabin = from === 'hearth' ? out : to === 'hearth' ? into : 0;
  }
  return { act, p, reading, cabin };
}

export type HandMode = 'off' | 'loading' | 'ready';
export type Answer = 'heart' | 'tap' | 'auto';

// Only the interval before the beacon can stretch. The camera, particles,
// score cues and ink all use the same story time. A camera permission
// prompt or dropped landmark frames must never strand the recipient.
export class Invitation {
  private charge = createSummonCharge();
  private extra = 0;
  private protectedUntil = 0;
  private hand = false;
  answer: Answer | null = null;
  at = 0;
  progress = 0;
  reset() {
    this.charge.reset();
    this.hand = false;
    this.extra = this.protectedUntil = this.progress = this.at = 0;
    this.answer = null;
  }
  accept(t: number, kind: Answer) {
    if (this.answer || t < invite || t > cueFlight) return;
    this.answer = kind;
    this.at = t;
    this.progress = 1;
  }
  update(t: number, dt: number, now: number, mode: HandMode, detected: boolean, heart: boolean) {
    const next = t + dt;
    if (next < invite || this.answer) return next;
    const result = this.charge.update(now, heart, mode === 'ready');
    this.progress = result.progress;
    if (mode === 'ready' && detected) this.hand = true;
    if (result.charging) this.protectedUntil = this.extra + 1.6;
    if (result.completed) this.accept(Math.max(invite, t), 'heart');
    if (next < gateFrame || this.answer) return next;
    const allowance = mode === 'off' ? 0 : Math.min(14, Math.max(this.hand ? 9.5 : 6.5, this.protectedUntil));
    const over = Math.max(0, next - gateFrame);
    if (this.extra + over < allowance) {
      this.extra += over;
      return gateFrame;
    }
    this.accept(cueFlight, 'auto');
    return next;
  }
}

export function heartPulse(t: number, at: number) {
  const age = t - at;
  return clamp01(ease(0, 0.27, age) * (1 - ease(0.48, 1.35, age)));
}
