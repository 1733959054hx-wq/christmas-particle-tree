// Absolute segment angles in the sagittal plane, measured forward from
// vertical. At full extension a hind hock bends forwards, a front wrist
// folds back. The distal joint lags the shoulder through recovery.
type Pose = readonly [number, number, number, number];
const fore: Pose[] = [
  [18, 68, 55, 39],
  [12, 50, 47, 43],
  [-7, 25, 18, 28],
  [-28, 1, -13, 4],
  [-41, -7, -43, -62],
  [-35, 34, -81, -102],
  [-9, 75, -53, -85],
  [14, 86, 20, -12],
];
const hind: Pose[] = [
  [-32, -77, -56, -71],
  [-27, -88, -69, -89],
  [5, -85, -29, -53],
  [34, -60, 21, 8],
  [52, -36, 45, 34],
  [43, -27, 31, 28],
  [14, -38, 5, 10],
  [-17, -59, -28, -42],
];

// Periodic cubic interpolation keeps angular velocity continuous at the wrap.
export function stride(phase: number, rear: boolean): Pose {
  const keys = rear ? hind : fore;
  const frame = phase * 8;
  const i = Math.floor(frame);
  const u = frame - i;
  function channel(j: number) {
    const a = keys[(i - 1) & 7][j],
      b = keys[i & 7][j],
      c = keys[(i + 1) & 7][j],
      d = keys[(i + 2) & 7][j];
    const m = (c - a) * 0.5,
      n = (d - b) * 0.5;
    return ((b + u * (m + u * (3 * (c - b) - 2 * m - n + u * (2 * (b - c) + m + n)))) * Math.PI) / 180;
  }
  const a = channel(0),
    b = channel(1),
    c = channel(2),
    d = channel(3);
  return [a, b - a, c - b, d - c];
}
