// The daylight of an eclipse: the sky is the same air as any day's, but each part of it is lit by as much of the Sun as
// shows from there. Inside the Moon's shadow that is nothing, so the blue goes, and what's left is the light that comes
// in from the sky beyond the shadow's edge, all round the horizon. The sky's shader and the sums here for the light on
// the ground work it out the same way: along each line of sight, through the air, step by step.
import { PER_KM, UMBRA, clamp, lightAt } from './eclipse.js';

export const KNOTS = 40;
/** Where the knots are (km from the middle of the shadow): close together near its edge. */
const REACH = 3300;
export const knotAt = (i) => UMBRA - 10 + REACH * (i / (KNOTS - 1)) ** 2;
/** The sunlight at each knot (red, green, blue), and the light that reaches there second hand from all around. */
export const knots = new Float32Array(KNOTS * 4);
const RAYLEIGH = [0.0058, 0.0135, 0.0331], HAZE = 0.026, TALL = 8, LOW = 1.7, EARTH = 6371;
const HUE = [0.82, 1, 1.28];
const SUN = 20, AGAIN = 1.05, SPREAD = 46;
{
  const F = (d) => lightAt(Math.max(0, d) * PER_KM)[1];
  // Second hand: the sunlight round about, less and less with distance.
  const second = (d) => {
    let sum = 0, all = 0;
    for (let i = 0; i < 44; i++) {
      const r = ((i + 0.5) / 44) * SPREAD * 9;
      for (let j = 0; j < 24; j++) {
        const a = (j / 24) * Math.PI * 2, w = r * Math.exp(-r / SPREAD);
        sum += w * F(Math.hypot(d + r * Math.cos(a), r * Math.sin(a)));
        all += w;
      }
    }
    return sum / all;
  };
  for (let i = 0; i < KNOTS; i++) {
    const d = knotAt(i), l = lightAt(d * PER_KM);
    // Deep in the shadow, what comes in has been scattered twice or more, and there is less of it.
    const s = second(d);
    knots.set([...l, (s * s) / (s + 0.04)], i * 4);
  }
}
const inside = (() => { const f = knots[3]; return f; })();
export const SECOND_INSIDE = inside;

/** The air, for a vertex shader: `vec3 air(vec3 v, vec3 sunShown)`, the sky's brightness along v. */
export const AIR = `
uniform vec4 knots[${KNOTS}];
uniform vec3 sunTrue;
uniform vec2 axis;      // the middle of the shadow, km east and north
uniform float deep;     // how deep in the shadow's middle: evens out the second-hand light there
vec4 litAt(float d) {
  float x = sqrt(max(0.0, d - ${(UMBRA - 10).toFixed(2)}) / ${REACH.toFixed(1)}) * ${(KNOTS - 1).toFixed(1)};
  x = min(x, ${(KNOTS - 1.001).toFixed(3)});
  int i = int(x);
  vec4 k = mix(knots[i], knots[i + 1], x - float(i));
  if (d < ${UMBRA.toFixed(2)}) k.rgb = vec3(0.0);
  return k;
}
vec3 air(vec3 v, vec3 sunShown) {
  float el = max(v.y, 0.004);
  float b = ${EARTH.toFixed(1)} * el;
  float reach = -b + sqrt(b * b + 2.0 * ${EARTH.toFixed(1)} * 42.0);
  float c = clamp(dot(v, sunShown), -1.0, 1.0);
  float pr = 0.0597 * (1.0 + c * c);
  float pm = 0.0796 * (1.0 - 0.5776) / pow(max(0.02, 1.0 + 0.5776 - 1.52 * c), 1.5) * 0.8 + 0.0159;
  vec3 br = vec3(${RAYLEIGH.join(', ')}), tau = vec3(0.0), sum = vec3(0.0);
  vec2 flat2 = v.xz, lean = -sunTrue.xz / max(0.2, sunTrue.y);
  float last = 0.0;
  for (int i = 0; i < 22; i++) {
    float u = float(i + 1) / 22.0, s1 = reach * u * u, s = 0.5 * (last + s1), ds = s1 - last;
    last = s1;
    float h = s * el + s * s * (1.0 - el * el) / ${(2 * EARTH).toFixed(1)};
    float dr = exp(-h / ${TALL.toFixed(1)}), dm = ${HAZE} * exp(-h / ${LOW.toFixed(1)});
    vec3 hz = dm * vec3(0.82, 1.0, 1.28), sca = br * dr + hz, t = sca * ds;
    vec3 sun = exp(-(br * ${TALL.toFixed(1)} * dr + dm * ${LOW.toFixed(1)}) / max(0.15, sunTrue.y));
    vec4 lit = litAt(length(flat2 * s + lean * h * -1.0 - axis));
    vec3 src = (br * dr * pr + dm * pm) * sun * lit.rgb + br * dr * lit.a * ${(AGAIN * 0.0796).toFixed(5)};
    sum += exp(-tau) * src / max(sca, vec3(1e-9)) * (1.0 - exp(-t));
    tau += t;
  }
  return sum * ${SUN.toFixed(1)};
}`;

// ---- the same, here, in a few directions, for the light on the ground
const lit = [0, 0, 0, 0];
function litAt(d) {
  const x = Math.min(KNOTS - 1.001, Math.sqrt(Math.max(0, d - (UMBRA - 10)) / REACH) * (KNOTS - 1));
  const i = Math.floor(x), u = x - i;
  for (let k = 0; k < 4; k++) lit[k] = knots[i * 4 + k] * (1 - u) + knots[i * 4 + 4 + k] * u;
  if (d < UMBRA) lit[0] = lit[1] = lit[2] = 0;
}
const tau = [0, 0, 0];
function ray(v, sun, axis, out, N = 14) {
  const el = Math.max(v[1], 0.004), b = EARTH * el, reach = -b + Math.sqrt(b * b + 2 * EARTH * 42);
  const c = v[0] * sun[0] + v[1] * sun[1] + v[2] * sun[2];
  const pr = 0.0597 * (1 + c * c), pm = (0.0796 * (1 - 0.5776)) / Math.max(0.02, 1.5776 - 1.52 * c) ** 1.5 * 0.8 + 0.0159;
  tau.fill(0); out.fill(0);
  let last = 0;
  for (let i = 0; i < N; i++) {
    const u = (i + 1) / N, s1 = reach * u * u, s = 0.5 * (last + s1), ds = s1 - last;
    last = s1;
    const h = s * el + (s * s * (1 - el * el)) / (2 * EARTH), dr = Math.exp(-h / TALL), dm = HAZE * Math.exp(-h / LOW);
    litAt(Math.hypot(v[0] * s + (sun[0] / sun[1]) * h - axis[0], v[2] * s + (sun[2] / sun[1]) * h - axis[1]));
    for (let k = 0; k < 3; k++) {
      const sca = RAYLEIGH[k] * dr + dm * HUE[k], t = sca * ds;
      const through = Math.exp(-(RAYLEIGH[k] * TALL * dr + dm * LOW) / Math.max(0.15, sun[1]));
      const src = (RAYLEIGH[k] * dr * pr + dm * pm) * through * lit[k] + RAYLEIGH[k] * dr * lit[3] * AGAIN * 0.0796;
      out[k] += (Math.exp(-tau[k]) * src / Math.max(sca, 1e-9)) * (1 - Math.exp(-t));
      tau[k] += t;
    }
  }
  for (let k = 0; k < 3; k++) out[k] *= SUN;
}
/** The sky's brightness along `v`, with the eclipse `e`. */
export const airAlong = (v, e, out) => ray(v, e.sun, e.axis, out);
// Where to look: rows of directions, and what share of the half of the sky above each stands for.
const LOOKS = [[0.02, 16, 0.05], [0.16, 12, 0.22], [0.42, 10, 0.36], [0.72, 8, 0.28], [0.95, 4, 0.09]].flatMap(([y, n, w]) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2, h = Math.sqrt(1 - y * y);
  return { v: [Math.sin(a) * h, y, Math.cos(a) * h], w: w / n, rim: y < 0.1 ? 1 / n : 0 };
}));
const c = [0, 0, 0];
/**
 * The light on the ground: `sun` (direct, rgb), and the sky as what it sends from every side: `sky[0]` plus `sky[1..3]`
 * times a direction's x, y, z (rgb each); `rim` the same for the horizon (mean, east, north). `bright`: by a bright day's.
 */
export const light = { sun: [0, 0, 0], sky: Array.from({ length: 4 }, () => [0, 0, 0]), rim: Array.from({ length: 3 }, () => [0, 0, 0]), bright: 1, up: [0, 0, 0] };
const sky = Array.from({ length: 4 }, () => [0, 0, 0]), rim = Array.from({ length: 3 }, () => [0, 0, 0]);
let next = 0;
/** `share`: how much of it to work out this time; the answer changes when the whole of it has been. */
export function measure(e, share = 1) {
  const { sun, axis } = e;
  if (share >= 1) next = 0;
  const stop = Math.min(LOOKS.length, next + Math.ceil(LOOKS.length * share));
  if (!next) for (const a of [...sky, ...rim]) a.fill(0);
  for (; next < stop; next++) {
    const { v, w, rim: r } = LOOKS[next];
    ray(v, sun, axis, c);
    for (let k = 0; k < 3; k++) {
      const q = c[k] * w;
      sky[0][k] += q * 0.5;
      for (let m = 0; m < 3; m++) sky[m + 1][k] += q * v[m];
      if (r) { rim[0][k] += c[k] * r; rim[1][k] += 2 * c[k] * v[0] * r; rim[2][k] += 2 * c[k] * v[2] * r; }
    }
  }
  if (next === LOOKS.length) {
    next = 0;
    for (let k = 0; k < 3; k++) {
      for (let m = 0; m < 4; m++) light.sky[m][k] = sky[m][k];
      for (let m = 0; m < 3; m++) light.rim[m][k] = rim[m][k];
    }
  }
  const through = (k) => Math.exp(-(RAYLEIGH[k] * TALL + HAZE * LOW) / Math.max(0.15, sun[1]));
  for (let k = 0; k < 3; k++) {
    light.sun[k] = SUN * e.light[k] * through(k) / Math.PI;
    // What the ground sends back up.
    const down = light.sun[k] * sun[1] + light.sky[0][k] + light.sky[2][k];
    light.up[k] = down * [0.36, 0.29, 0.21][k];
  }
  // As the eye takes it: by green mostly.
  light.bright = (light.sun[1] * sun[1] + light.sky[0][1] + light.sky[2][1] * 0.7) / 4.6;
  return light;
}
export const exposureFor = (bright) => 0.55 * Math.pow(clamp(bright, 1e-6, 10), -0.70);
