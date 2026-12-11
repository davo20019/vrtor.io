// The sea by depth, off California: how hard it presses, how warm it is, how much daylight is left.
/** Times the air's pressure at the surface (Saunders's formula for sea water at 36 degrees north). */
export function pressure(z) {
  const s = Math.sin((36 * Math.PI) / 180), c1 = 5.92e-3 + s * s * 5.25e-3;
  const dbar = ((1 - c1) - Math.sqrt((1 - c1) ** 2 - 8.84e-6 * z)) / 4.42e-6;
  return 1 + dbar / 10.1325;
}
const TEMP = [[0, 14.5], [50, 12], [100, 10], [200, 8.6], [400, 6.8], [600, 5.4], [845, 4.4], [1000, 3.9], [1500, 2.8], [2000, 2.1], [3200, 1.6], [4500, 1.5]];
export function temperature(z) {
  let i = 1;
  while (i < TEMP.length - 1 && TEMP[i][0] < z) i++;
  const [a, b] = [TEMP[i - 1], TEMP[i]], k = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0])));
  return a[1] + (b[1] - a[1]) * k;
}
/** Daylight's colour and strength as your opening eyes would see it (linear rgb), and how much is really left (0 to 1). */
export function daylight(z) {
  const kd = [0.32, 0.066, 0.030];
  const e = kd.map((k) => Math.exp(-k * z));
  const top = Math.max(...e), seen = 0.62 * Math.pow(top, 0.19) * (z > 600 ? Math.max(0, 1 - (z - 600) / 400) : 1), hue = [0.012, 0.15, 1];
  return { rgb: e.map((x, i) => Math.max(Math.pow(x / top, 0.8), hue[i]) * seen), left: e[2] };
}
