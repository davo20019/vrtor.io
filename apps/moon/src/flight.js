// Where everything was during the flyby: Orion's real track from JPL Horizons (track.json, made by
// assets-src/moon/prepare_track.py), turned into the visitor's frame. Times are minutes UTC after
// 2026-04-06 00:00.
//
// The visitor's frame keeps the Moon straight ahead (+Z) with its north up (+Y): the crew's windows were kept
// on the Moon for the flyby, so this is how it looked. Directions here are left-handed, as Babylon's are:
// x is to the right, seen facing the Moon.
import track from './track.json';

export const START = track.start;
export const END = track.end;
export const MOON_R = 1737.4;
export const EARTH_R = 6371;
const SUN_R = 695700;
export const KM_PER_MILE = 1.609344;
export const PLANETS = track.planets;

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function bracket(tab, t) {
  let lo = 0, hi = tab.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (tab[mid][0] <= t) lo = mid; else hi = mid;
  }
  return lo;
}

/** Position (km) and velocity (km/s) at a time, from a table of [minute, x, y, z, vx, vy, vz]. */
function at(tab, t) {
  const i = bracket(tab, t);
  const a = tab[i], b = tab[i + 1];
  const h = (b[0] - a[0]) * 60, u = (t - a[0]) / (b[0] - a[0]);
  const u2 = u * u, u3 = u2 * u;
  const p = [], v = [];
  for (let k = 1; k <= 3; k++) {
    p.push((2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * h * a[k + 3] + (-2 * u3 + 3 * u2) * b[k] + (u3 - u2) * h * b[k + 3]);
    v.push(a[k + 3] + (b[k + 3] - a[k + 3]) * u);
  }
  return { p, v };
}

/** A body's axes (rows: prime meridian, 90 E, north) in ICRF: turned evenly between the hourly ones. */
function turned(tab, t) {
  const i = bracket(tab, t);
  const a = tab[i], b = tab[i + 1];
  const u = (t - a[0]) / (b[0] - a[0]);
  const north = [a[7], a[8], a[9]];
  const x0 = [a[1], a[2], a[3]], y0 = [a[4], a[5], a[6]];
  const x1 = [b[1], b[2], b[3]];
  const w = Math.atan2(dot(x1, y0), dot(x1, x0)) * u;
  const c = Math.cos(w), s = Math.sin(w);
  return [x0.map((x, k) => x * c + y0[k] * s), y0.map((y, k) => y * c - x0[k] * s), north];
}

/** Everything the scene needs at a time. */
export function flight(t) {
  const orion = at(track.orion, t);
  const earth = at(track.earth, t);
  const sun = at(track.sun, t);
  const d = len(orion.p);
  const f = unit(orion.p.map((x) => -x));
  const moonAxes = turned(track.moonFrame, t);
  const n = moonAxes[2];
  const k = dot(n, f);
  const up = unit(n.map((x, i) => x - f[i] * k));
  const right = cross(f, up);
  const V = [right, up, f];
  const view = (v) => [dot(v, right), dot(v, up), dot(v, f)];
  /** Rows of the matrix taking a visitor-frame direction to a body's own. */
  const toBody = (axes) => axes.map((row) => [dot(row, right), dot(row, up), dot(row, f)]);

  const e = sub(earth.p, orion.p), s = sub(sun.p, orion.p);
  const eDist = len(e), sDist = len(s);
  const eDir = view(unit(e)), sDir = view(unit(s));
  const limb = Math.asin(MOON_R / d);
  const eAng = Math.acos(clamp(eDir[2], -1, 1)), sAng = Math.acos(clamp(sDir[2], -1, 1));
  const eRad = Math.asin(EARTH_R / eDist), sRad = Math.asin(SUN_R / sDist);
  return {
    t, d, V, limb, eAng, sAng, eRad, sRad, eDist, sDist, eDir, sDir,
    moonToBody: toBody(moonAxes),
    earthToBody: toBody(turned(track.earthFrame, t)),
    sunFromMoon: view(unit(sun.p)),
    earthFromMoon: view(unit(earth.p)),
    /** How much of the Sun, and of Earth, the Moon leaves showing (0..1). */
    sunShows: clamp((sAng - limb + sRad) / (2 * sRad), 0, 1),
    earthShows: clamp((eAng - limb + eRad) / (2 * eRad), 0, 1),
    /** The face of the Moon you see: how much of it is lit. */
    lit: (1 - sDir[2] * Math.cos(limb * 0)) / 2,
    altitude: d - MOON_R,
    earthAltitude: eDist - EARTH_R,
    speed: len(orion.v),
    silent: eAng < limb,
  };
}

/** "Mon 6 Apr, 6:41:30 p.m." in the mission's own (US Eastern) time. */
export function clock(t, seconds = false) {
  let m = t - 240;
  const day = m >= 1440 ? 'Apr 7' : 'Apr 6';
  m = ((m % 1440) + 1440) % 1440;
  const whole = Math.floor(m);
  const h = Math.floor(whole / 60);
  const mm = String(whole % 60).padStart(2, '0');
  const ss = seconds ? `:${String(Math.floor((m - whole) * 60)).padStart(2, '0')}` : '';
  return `${day}, ${h % 12 || 12}:${mm}${ss} ${h < 12 ? 'a.m.' : 'p.m.'} EDT`;
}
export { smooth, clamp };
