// Where the station is. One lap of the Earth, 420 km up, tilted 51.64 degrees to the equator, flying level: its floor
// always towards the ground. The same sums as assets-src/iss/orbit.py, which cut the satellite pictures to fit.
//
// The station's axes (left-handed, as Babylon's): x to starboard, y up (away from the Earth), z the way it flies.
// The Earth's: x to 0 N 0 E, z to the north pole, turning with the ground.
export const RE = 6371, ALT = 420, R = RE + ALT;
const MU = 398600.4418, WE = 7.2921159e-5, INC = (51.64 * Math.PI) / 180;
/** Round the orbit (radians a second), and the seconds a lap takes: 92.8 minutes. */
export const N = Math.sqrt(MU / R ** 3), LAP = (2 * Math.PI) / N;
export const SPEED = N * R;
const U0 = (-115 * Math.PI) / 180, LON0 = (-25 * Math.PI) / 180 + (WE * ((115 * Math.PI) / 180)) / N;
/** The Sun on 18 September 2026: degrees north of the equator, right ascension, and how far east of the place the station crosses the equator. */
const DEC = (1.8 * Math.PI) / 180, RA = (175.9 * Math.PI) / 180, SUN_LON = LON0 + WE * 0 + (14 * Math.PI) / 180;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Everything about the sky at `t` seconds into the lap. */
export function orbit(t) {
  const u = U0 + N * t, L = LON0 - WE * t;
  const cu = Math.cos(u), su = Math.sin(u), cl = Math.cos(L), sl = Math.sin(L), ci = Math.cos(INC), si = Math.sin(INC);
  const up = [cl * cu - sl * su * ci, sl * cu + cl * su * ci, su * si];
  const ahead = [-cl * su - sl * cu * ci, -sl * su + cl * cu * ci, cu * si];
  const right = cross(ahead, up);
  /** The station's axes written in the Earth's: rows. */
  const axes = [right, up, ahead];
  const toStation = (e) => axes.map((a) => dot(a, e));
  // The Sun stands still among the stars; over the turning ground it goes west.
  const sunLon = SUN_LON - WE * t;
  const sun = [Math.cos(DEC) * Math.cos(sunLon), Math.cos(DEC) * Math.sin(sunLon), Math.sin(DEC)];
  // The stars' frame (right ascension, declination) over the Earth's: turned by this much.
  const turn = RA - sunLon, ct = Math.cos(turn), st = Math.sin(turn);
  const starAxes = axes.map((a) => [a[0] * ct - a[1] * st, a[0] * st + a[1] * ct, a[2]]);
  const lat = Math.asin(up[2]), lon = Math.atan2(up[1], up[0]);
  const vs = [ahead[0] * SPEED + WE * up[1] * R, ahead[1] * SPEED - WE * up[0] * R, ahead[2] * SPEED];
  return { t, u, axes, starAxes, sun: toStation(sun), sunEarth: sun, toStation, lat: (lat * 180) / Math.PI, lon: (lon * 180) / Math.PI, groundSpeed: Math.hypot(...vs) * (RE / R) };
}

/** Where the Earth's edge is: this far round the Earth from below you, and this far up from straight down. */
export const EDGE = Math.acos(RE / R), DIP = Math.asin(RE / R);

/** Seconds from `t` until the Sun next comes up (or goes down): when the Earth's edge uncovers (covers) it. */
export function untilSun(t, rising) {
  const shows = (s) => orbit(s).sun[1] > -Math.sin(EDGE);
  let was = shows(t);
  for (let s = 10; s < LAP * 1.2; s += 10) {
    const is = shows(t + s);
    if (is !== was && is === rising) return s;
    was = is;
  }
  return 0;
}
