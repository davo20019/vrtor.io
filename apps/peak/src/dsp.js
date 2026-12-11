// Short sounds worked out once, sample by sample, from how the thing makes them: snow under a crampon is hundreds of grains
// breaking, stones knock, cloth cracks. Each comes in several takes, so no two steps sound the same.
const rnd = Math.random, TAU = Math.PI * 2;

/** Noise whose lows are stronger: `tilt` 0 white, 1 pink-ish, 2 brown. */
export function noise(n, tilt = 0) {
  const d = new Float32Array(n);
  if (tilt === 0) { for (let i = 0; i < n; i++) d[i] = rnd() * 2 - 1; return d; }
  let b0 = 0, b1 = 0, b2 = 0, peak = 0;
  for (let i = 0; i < n; i++) {
    const w = rnd() * 2 - 1;
    if (tilt === 1) { b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; d[i] = b0 + b1 + b2 + w * 0.1848; }
    else { b0 = 0.997 * b0 + w * 0.06; d[i] = b0; }
    peak = Math.max(peak, Math.abs(d[i]));
  }
  for (let i = 0; i < n; i++) d[i] /= peak;
  return d;
}
/** Makes a stretch of sound loop without a click. */
export function loop(d, over) {
  const n = d.length - over;
  for (let i = 0; i < over; i++) { const k = i / over; d[i] = d[i] * Math.sqrt(k) + d[n + i] * Math.sqrt(1 - k); }
  return d.subarray(0, n);
}
/** One burst: noise rung through a resonance at `f`, dying away. */
function grain(out, at, f, q, length, loud) {
  const r = Math.exp(-Math.PI * f / q / R), c = 2 * r * Math.cos((TAU * f) / R), n = Math.min(out.length - at, length | 0);
  let a = 0, b = 0;
  for (let i = 0; i < n; i++) {
    const k = i / length, x = (rnd() * 2 - 1) * (1 - k) ** 2 * Math.min(1, i / 12), y = x + c * a - r * r * b;
    b = a; a = y;
    out[at + i] += y * loud * (1 - r);
  }
}
let R = 48000;
export const rate = (r) => { R = r; };
function level(d, to) { let p = 0; for (const v of d) p = Math.max(p, Math.abs(v)); if (p) for (let i = 0; i < d.length; i++) d[i] *= to / p; return d; }

/** A step on cold, wind-packed snow in crampons: the points bite, the crust breaks, the snow under it squeaks as it packs. */
export function snowStep() {
  const d = new Float32Array(R * 0.62 | 0), heel = 0.012 * R, roll = (0.13 + rnd() * 0.05) * R, part = new Float32Array(d.length);
  // the points
  for (let i = 0; i < 5; i++) grain(d, heel + rnd() * 0.018 * R, 2600 + rnd() * 3800, 9, 0.02 * R, 0.5);
  // grains: thick and fast as the weight comes on, a second wave as the foot rolls
  for (let i = 0; i < 230; i++) {
    const second = rnd() < 0.42, t = second ? roll + (rnd() + rnd()) * 0.5 * 0.16 * R : heel + Math.abs(rnd() + rnd() - 1) * 0.13 * R, f = 700 + 4200 * rnd() ** 1.7;
    grain(part, t | 0, f, 1.6 + rnd() * 3, (0.004 + 0.016 * rnd()) * R, (second ? 0.5 : 0.9) * (0.15 + rnd() ** 3));
  }
  for (let i = 0; i < d.length; i++) d[i] += part[i];
  // dry snow squeaks under about -10 degrees: a short rough note, sliding up
  const f0 = 780 + rnd() * 420, from = (heel + 0.03 * R) | 0, len = (0.09 + rnd() * 0.07) * R | 0;
  let ph = 0, gate = 0;
  for (let i = 0; i < len; i++) {
    if (i % 60 === 0) gate = 0.4 + 0.6 * rnd();
    ph += (f0 * (1 + 0.5 * (i / len)) * (1 + 0.04 * (rnd() - 0.5))) / R;
    d[from + i] += ((ph % 1) * 2 - 1) * 0.05 * gate * Math.sin((Math.PI * i) / len) ** 1.3;
  }
  // the weight
  for (let i = 0; i < 0.1 * R; i++) d[(heel | 0) + i] += Math.sin((TAU * 62 * i) / R) * 0.20 * Math.exp(-i / (0.022 * R));
  return level(d, 0.9);
}
/** A step on frost-shattered stones. */
export function stoneStep() {
  const d = new Float32Array(R * 0.6 | 0);
  for (let i = 0; i < 46; i++) { const late = rnd() < 0.4, t = (late ? 0.15 + rnd() * 0.2 : rnd() ** 2 * 0.13) * R; grain(d, (t + 0.01 * R) | 0, 500 + 2600 * rnd() ** 1.4, 4 + rnd() * 9, (0.008 + 0.02 * rnd()) * R, 0.2 + rnd() ** 2); }
  for (let i = 0; i < 2 + rnd() * 2; i++) clack(d, (0.02 + rnd() * 0.25) * R | 0, 0.25 + rnd() * 0.4);
  for (let i = 0; i < 0.1 * R; i++) d[(0.01 * R | 0) + i] += Math.sin((TAU * 70 * i) / R) * 0.25 * Math.exp(-i / (0.02 * R));
  return level(d, 0.9);
}
function clack(d, at, loud) {
  const base = 900 + rnd() * 1300;
  for (const [m, q] of [[1, 1], [1.58, 0.7], [2.41, 0.5], [3.3, 0.3]]) {
    const f = base * m * (0.97 + 0.06 * rnd()), tau = (0.010 / Math.sqrt(m)) * R;
    for (let i = 0; i < tau * 6 && at + i < d.length; i++) d[at + i] += Math.sin((TAU * f * i) / R) * Math.exp(-i / tau) * loud * q * 0.5;
  }
  grain(d, at, 2500, 1.2, 0.004 * R, loud);
}
/** Stone on stone. */
export function knock() { const d = new Float32Array(R * 0.25 | 0); clack(d, 4, 1); if (rnd() < 0.5) clack(d, (0.03 + rnd() * 0.06) * R | 0, 0.4); return level(d, 0.9); }
/** A handful of snow breaking on snow. */
export function thump() {
  const d = new Float32Array(R * 0.35 | 0);
  for (let i = 0; i < 90; i++) grain(d, (rnd() ** 2 * 0.14 * R) | 0, 400 + 2400 * rnd() ** 2, 1.5, (0.006 + 0.02 * rnd()) * R, rnd() ** 2);
  for (let i = 0; i < 0.12 * R; i++) d[i] += Math.sin((TAU * (95 - 200 * (i / R)) * i) / R) * 0.5 * Math.exp(-i / (0.025 * R));
  return level(d, 0.9);
}
/** Cloth cracking in the wind: `heavy` 0 a prayer flag, 1 a tent's wall. */
export function snap(heavy = 0) {
  const d = new Float32Array(R * (0.16 + 0.2 * heavy) | 0), f = (heavy ? 210 : 950) * (0.7 + rnd() * 0.8);
  const len = (0.02 + 0.035 * rnd() + 0.08 * heavy) * R;
  grain(d, 0, f, 1.1, len, 1);
  grain(d, (0.004 * R) | 0, f * 2.7, 1.3, len * 0.6, 0.5 - 0.3 * heavy);
  // it folds back on itself: one or two lesser cracks after
  for (let i = 0; i < 1 + rnd() * 2; i++) grain(d, (0.02 + rnd() * 0.08) * R | 0, f * (1.2 + rnd()), 1.2, len * 0.7, 0.35 * rnd());
  return level(d, 0.9);
}
/** Ice crystals ticking on a hood: seconds of them. */
export function ticks(seconds, per) {
  const d = new Float32Array(R * seconds | 0);
  for (let i = 0; i < seconds * per; i++) grain(d, (rnd() * (d.length - 400)) | 0, 3500 + 5000 * rnd(), 2 + rnd() * 5, (0.0015 + 0.003 * rnd()) * R, 0.1 + rnd() ** 4);
  return level(d, 0.8);
}
