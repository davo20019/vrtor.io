// What the Sun, the Moon and the Moon's shadow do at Luxor on 2 August 2027, second by second (from sky.py's tables).
import data from './eclipse.json';

const { rows, t0, step } = data.table;
export const SUN_DEG = data.sunRadius;
export const SUN_POLE = (data.sunPole * Math.PI) / 180;
export const LIGHTS = data.lights;
export const CONTACT = Object.fromEntries(Object.entries(data.contacts).map(([k, v]) => [k, v.ut]));
export const START = CONTACT.C1 - 150;
export const END = CONTACT.C4 + 150;
/** The Moon's skyline by position angle, a quarter of a degree apart, in the Moon's radii over its mean. */
const LIMB = Float32Array.from(data.limb, (v) => v * 1e-5);
export const N_LIMB = LIMB.length;
/** The same as bytes: 0 to 255 for -0.0025 to 0.0035. */
export const limbBytes = Uint8Array.from(LIMB, (v) => Math.round(((v + 0.0025) / 0.006) * 255));

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Luxor's clock (three hours ahead of UT in August 2027). */
export function clock(ut, seconds = true) {
  const s = Math.floor(ut) + 3 * 3600;
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}${seconds ? `:${String(s % 60).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
}

// ---- how much of the Sun's light is left, in red, green and blue: the disc is darker, and redder, towards its edge
const DARK = [0.56, 0.62, 0.70];
/** The colour of the Sun's very edge. */
const EDGE = [1.10, 1, 0.86];
export const RATIO = rows[rows.length >> 1][8];
const S_IN = RATIO - 1, S_OUT = RATIO + 1;
const N = 240;
const table = [];
{
  const rings = 700;
  const full = DARK.map((u) => 1 - u / 3);
  for (let i = 0; i <= N; i++) {
    const s = S_IN + (S_OUT - S_IN) * (i / N) ** 2;
    const f = [0, 0, 0];
    for (let j = 0; j < rings; j++) {
      // Finer towards the edge, which is all that's left near totality.
      const w0 = 1 - (j / rings) ** 2, w1 = 1 - ((j + 1) / rings) ** 2, r = (w0 + w1) / 2;
      const c = clamp((r * r + s * s - RATIO * RATIO) / (2 * r * s), -1, 1);
      const open = 1 - Math.acos(c) / Math.PI;
      const mu = Math.sqrt(1 - r * r);
      for (let k = 0; k < 3; k++) f[k] += 2 * r * (w0 - w1) * open * (1 - DARK[k] * (1 - mu));
    }
    table.push(f.map((v, k) => v / full[k]));
  }
}
/** The share of the Sun's light left when the centres are `s` of the Sun's radii apart. */
export function lightAt(s, out = [0, 0, 0]) {
  const x = Math.sqrt(clamp((s - S_IN) / (S_OUT - S_IN), 0, 1)) * N;
  const i = Math.min(N - 1, Math.floor(x)), u = x - i;
  for (let k = 0; k < 3; k++) out[k] = table[i][k] * (1 - u) + table[i + 1][k] * u;
  return out;
}
/** Centres' separation, in the Sun's radii, for each kilometre from the shadow's middle. */
export const PER_KM = S_OUT / data.penumbra;
export const UMBRA = data.umbra;

// ---- the moment
const now = { t: 0, sun: [0, 1, 0], north: [0, 0, 1], east: [1, 0, 0], moon: [0, 0], ratio: RATIO, axis: [0, 0], sep: 2, light: [1, 1, 1], flux: 1, covered: 0, total: false, beads: [], alt: 80, az: 180 };
const u3 = (row, i, w, r2, out) => { for (let k = 0; k < 3; k++) out[k] = row[i + k] * (1 - w) + r2[i + k] * w; const l = Math.hypot(...out); for (let k = 0; k < 3; k++) out[k] /= l; };
const enu = [0, 0, 0], en2 = [0, 0, 0];
/** Everything at `t` (seconds of 2 August, UT). Directions are the app's: x east, y up, z north. */
export function eclipse(t) {
  const x = clamp((t - t0) / step, 0, rows.length - 1.001), i = Math.floor(x), w = x - i;
  const a = rows[i], b = rows[i + 1];
  u3(a, 0, w, b, enu);
  u3(a, 3, w, b, en2);
  now.t = t;
  now.sun[0] = enu[0]; now.sun[1] = enu[2]; now.sun[2] = enu[1];
  now.north[0] = en2[0]; now.north[1] = en2[2]; now.north[2] = en2[1];
  // East on the sky, in east-north-up: north x sun.
  const e = now.east;
  e[0] = en2[1] * enu[2] - en2[2] * enu[1];
  e[2] = en2[2] * enu[0] - en2[0] * enu[2];
  e[1] = en2[0] * enu[1] - en2[1] * enu[0];
  now.moon[0] = a[6] * (1 - w) + b[6] * w;
  now.moon[1] = a[7] * (1 - w) + b[7] * w;
  now.ratio = a[8] * (1 - w) + b[8] * w;
  now.axis[0] = a[9] * (1 - w) + b[9] * w;
  now.axis[1] = a[10] * (1 - w) + b[10] * w;
  now.alt = (Math.asin(enu[2]) * 180) / Math.PI;
  now.az = ((Math.atan2(enu[0], enu[1]) * 180) / Math.PI + 360) % 360;
  const [mx, my] = now.moon, k = now.ratio;
  const s = (now.sep = Math.hypot(mx, my));
  lightAt(clamp(s + RATIO - k, S_IN, S_OUT), now.light);
  now.covered = s >= 1 + k ? 0 : clamp(1 - now.light[1], 0, 1);
  now.beads.length = 0;
  if (s < k - 1 + 0.03) {
    // Nearly covered: what's left is found along the Moon's real skyline, and that is what shines.
    let flux = 0, cur = null;
    const first = [];
    for (let j = 0; j < N_LIMB; j++) {
      const p = (j * 2 * Math.PI) / N_LIMB, ux = Math.sin(p), uy = Math.cos(p);
      const c = -mx * ux - my * uy;
      const edge = c + Math.sqrt(Math.max(0, 1 - s * s + c * c));
      const thick = edge - k * (1 + LIMB[j]);
      if (thick > 0) {
        const f = (thick * ((k * 2 * Math.PI) / N_LIMB) * (0.4 + 0.6 * Math.sqrt(2 * thick) * 0.67)) / (Math.PI * 0.8);
        flux += f;
        if (!cur) first.push((cur = [0, 0, 0]));
        cur[0] += (mx + ux * edge) * f;
        cur[1] += (my + uy * edge) * f;
        cur[2] += f;
      } else cur = null;
    }
    if (first.length > 1 && cur && k + LIMB[0] > 0) {
      // The run that ends at the last angle carries on at the first.
      const c0 = -my, e0 = c0 + Math.sqrt(Math.max(0, 1 - s * s + c0 * c0));
      if (e0 - k * (1 + LIMB[0]) > 0) { const l = first.pop(); for (let q = 0; q < 3; q++) first[0][q] += l[q]; }
    }
    first.sort((p, q) => q[2] - p[2]);
    for (const f of first.slice(0, 6)) now.beads.push([f[0] / f[2], f[1] / f[2], f[2]]);
    for (let q = 0; q < 3; q++) now.light[q] = flux * EDGE[q];
    now.flux = flux;
    now.total = flux <= 0;
  } else {
    now.flux = now.light[1];
    now.total = false;
    // The middle of the crescent.
    const gap = 1 + s - k;                       // how thick the crescent is
    const at = s > 1e-6 ? 1 - clamp(gap / 2, 0, 1) : 0;
    const back = smooth(1.6, 0.4, gap);
    now.beads.push([s ? (-mx / s) * at * back : 0, s ? (-my / s) * at * back : 0, now.flux]);
  }
  return now;
}

/** When the last bead goes and the first comes back, by the Moon's skyline (seconds UT). */
export const TOTAL = (() => {
  const edge = (a, b) => { // flux > 0 at a, 0 at b
    for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (eclipse(m).flux > 0) a = m; else b = m; }
    return (a + b) / 2;
  };
  return { from: edge(CONTACT.C2 - 20, CONTACT.MAX), to: edge(CONTACT.C3 + 20, CONTACT.MAX) };
})();
