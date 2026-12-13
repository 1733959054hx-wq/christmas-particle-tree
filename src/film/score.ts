// Seconds from the first hint of starlight on the ice. Independent of render rate.
export const touch = 3.1;
export const summit = 9.15;
export const hold = 12.85;
export const takeoff = 16.35;
export const leave = 24.8;
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export function ease(a: number, b: number, t: number) {
  const u = clamp01((t - a) / (b - a));
  return u * u * u * (10 + u * (6 * u - 15));
}
export function rise(t: number) {
  const u = clamp01((t - touch - 0.19) / (summit - touch - 0.19));
  return u * u * (3 - 2 * u) * 0.72 + u * 0.28;
}
export function lensPath(act: number) {
  const lift = ease(2.85, 10.8, act);
  const glide = ease(0, 3.36, act);
  const vista = ease(14.8, 18.95, act) * (1 - ease(21.2, leave, act));
  return {
    yaw: -0.24 + 0.62 * glide - 0.38 * lift,
    distance: 14.5 - 4.38 * glide + 8.83 * lift + 4.41 * vista,
    height: 1.03 + 0.97 * lift + 0.25 * vista,
    aim: 1.83 - 1.38 * glide + 0.67 * lift - 0.91 * vista,
  };
}
export const crossing = 5.2;
export const handover = 0.165;

// Interpolate magnification rather than metres. Two overlapping distance
// eases made the lens almost stop at the crown, then accelerate a second time.
export function dolly(p: number, reading = 0, cabin = 0) {
  const u = clamp01((p - 0.11) / 0.89);
  const retreat = u * u * (3 - 2 * u - 1.65 * (1 - u) ** 2);
  const wide = 14.772,
    near = 8.357,
    far = 17.007;
  return 1.012 * (wide / 1.012) ** retreat * (near / wide) ** reading * (far / near) ** cabin;
}
export const settle = leave + crossing + 1.48;
export const endOfCut = settle + 3.7;

// The first rAF timestamp can precede the click that requested playback.
// A zero-length step must not finish a trip at its starting endpoint.
export function reachedDestination(progress: number, direction: number) {
  return direction > 0 ? progress >= 1 : direction < 0 && progress <= 0;
}

export function stageAt(seconds: number) {
  return {
    act: Math.min(leave, Math.max(0, seconds)),
    p: seconds >= leave + crossing ? 1 : clamp01((seconds - leave) / crossing),
    reading: clamp01((seconds - settle) / (endOfCut - settle)),
  };
}

// Integral of 1 - smootherstep. A seek lands on the same frozen aurora as a live cut.
export function lakeClock(t: number) {
  const start = leave + crossing * 0.01;
  if (t <= start) return t;
  const span = crossing * (handover - 0.01);
  const u = clamp01((t - start) / span);
  return start + span * (u - u ** 4 * (2.5 - 3 * u + u * u));
}
