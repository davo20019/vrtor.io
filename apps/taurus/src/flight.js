// Challenger's last 300 feet down, on 11 December 1972, and its first minute back up, on the 14th: where it was, second
// by second, from the crew's own call-outs (the Apollo 17 Lunar Surface Journal, "Landing at Taurus-Littrow" and "Return to
// Orbit"). What the call-outs don't give is worked out from physics and marked as such. Metres, seconds; `h` is the
// height of the footpads (landing) or of the ascent stage (liftoff) above where it rests, `along` how far ahead of there it
// is, out of its windows, and `pitch` how far its top leans forward (radians; back is negative).
export const FT = 0.3048;
const G = 1.62;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** A curve through points that never overshoots them (Fritsch and Carlson): [value, slope] at x. */
export function monotone(xs, ys, fixed = []) {
  const n = xs.length, h = [], s = [], d = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; s[i] = (ys[i + 1] - ys[i]) / h[i]; }
  for (let i = 1; i < n - 1; i++) {
    if (s[i - 1] * s[i] <= 0) continue;
    d[i] = (3 * (h[i - 1] + h[i])) / ((2 * h[i] + h[i - 1]) / s[i - 1] + (h[i] + 2 * h[i - 1]) / s[i]);
  }
  const end = (a, b, sa, sb) => { const v = ((2 * a + b) * sa - a * sb) / (a + b); return Math.sign(v) !== Math.sign(sa) ? 0 : Math.sign(sa) !== Math.sign(sb) && Math.abs(v) > 3 * Math.abs(sa) ? 3 * sa : v; };
  d[0] = end(h[0], h[1], s[0], s[1]);
  d[n - 1] = end(h[n - 2], h[n - 3], s[n - 2], s[n - 3]);
  fixed.forEach((v, i) => { if (v != null) d[i] = v; });
  return (x) => {
    const j = xs.findIndex((v) => v > x), i = j < 0 ? n - 2 : clamp(j - 1, 0, n - 2), t = clamp((x - xs[i]) / h[i], 0, 1), t2 = t * t, t3 = t2 * t;
    const y = (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * d[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * d[i + 1];
    const dy = ((6 * t2 - 6 * t) * ys[i] + (3 * t2 - 4 * t + 1) * h[i] * d[i] + (-6 * t2 + 6 * t) * ys[i + 1] + (3 * t2 - 2 * t) * h[i] * d[i + 1]) / h[i];
    return [y, dy];
  };
}

// ---------------------------------------------------------------- landing
/**
 * Seconds after 113:00:42 mission time, when Harrison Schmitt called 300 feet, and the height he called (feet). The time
 * is when each transmission began, so a call made later in one is placed by where it falls in it.
 */
const DOWN = [[0, 300], [13, 200], [23, 110], [33, 90], [37, 80], [45, 60], [53, 40], [61, 25], [64, 20], [69, 10], [72.5, 9], [76, 5.6]];
/** The probes under three of the footpads were 1.7 m (5.6 ft) long: they touch, "Contact" (113:01:58). */
const PROBE = 1.7;
export const LANDING = {
  name: 'landing',
  /** When it starts, in hours of the mission, and how long it lasts. */
  get: 113 + 42 / 3600, length: 84,
  contact: 76,
  /** Gene Cernan stops the engine a second after contact (a guess: the journal has Schmitt read the checklist at 113:02:03). */
  stop: 77,
  /** Landed weight (kg): about 8 tonnes. Not in the journal; it sets only what the thrust needle reads. */
  mass: 8000,
  /** Forward speed when it starts (m/s). Not called out: "a little forward" at 110 and 90 feet, none by the end. */
  forward: 2,
  calls: [
    [0, 'Schmitt: "300 feet, 15 down."'], [13, 'Schmitt: "200 feet, 9 down." Then "going down at 5".'], [19, 'Schmitt: "Cut the H-dot. Fuel is good."'],
    [23, 'Schmitt: "110 feet. Stand by for some dust."'], [27, 'Schmitt: "Little forward, Gene."'], [33, 'Schmitt: "90 feet. Little forward velocity."'],
    [37, 'Schmitt: "80 feet, 3 down. Getting a little dust."'], [45, 'Schmitt: "60 feet, 2 down. Very little dust."'], [53, 'Schmitt: "40 feet, 3 down."'],
    [61, 'Schmitt: "25 feet, 2 down. Fuel is good."'], [64, 'Schmitt: "20 feet, 2 down."'], [69, 'Schmitt: "10 feet."'], [72.5, 'Schmitt: "10 feet."'],
    [76, 'Schmitt: "Contact." The blue CONTACT lights are on.'], [77, 'Cernan stops the engine. The dust stops dead: there is no air to hold it.'],
    [81, 'Schmitt reads the checklist: "Stop, push. Engine stop."'],
  ],
};
// (The first call's rate, 15 ft/s down, is kept: the rest come from the heights and when they were called.)
const downAt = monotone(DOWN.map(([t]) => t), DOWN.map(([, f]) => f * FT), [-15 * FT]);
{
  // After the engine stops it falls the last metre or so at the Moon's pull.
  const [h, v] = downAt(LANDING.contact), hs = h + v * (LANDING.stop - LANDING.contact);
  LANDING.fall = { h: hs, v, t: (v + Math.sqrt(v * v + 2 * G * hs)) / G };
  LANDING.down = LANDING.stop + LANDING.fall.t;
}
export function landing(t) {
  const { contact, stop, fall, forward: U, mass } = LANDING;
  t = clamp(t, 0, LANDING.length);
  let h, rate, up;
  if (t <= contact) [h, rate] = downAt(t), up = (downAt(t + 0.25)[1] - downAt(t - 0.25)[1]) / 0.5;
  else if (t <= stop) { const v = downAt(contact)[1]; h = PROBE + v * (t - contact); rate = v; up = 0; }
  else {
    const s = Math.min(t - stop, fall.t);
    h = Math.max(0, fall.h + fall.v * s - 0.5 * G * s * s);
    rate = t - stop < fall.t ? fall.v - G * s : 0;
    up = -G;
  }
  // Forward, slowing as (1 - t/T)², so it stops as it lands: it starts U·T/3 short of where it rests.
  const k = Math.max(0, 1 - t / contact), along = (-U * contact * k ** 3) / 3, fwd = U * k * k, brake = (-2 * U * k) / contact;
  // To slow down it leans back, as far as the slowing takes (a couple of degrees).
  const pitch = t < stop ? Math.atan2(brake, G) : 0;
  const firing = t < stop;
  return {
    t, h, rate, along, fwd, pitch, firing,
    thrust: firing ? (mass * (G + up)) / 43900 : 0,
    contact: t >= contact, landed: t >= LANDING.down,
    dust: firing ? 0.12 * smooth(110 * FT, 80 * FT, h) + 0.88 * smooth(80 * FT, 15 * FT, h) : 0,
  };
}

// ---------------------------------------------------------------- liftoff
/**
 * Seconds after 188:01:26. Abort Stage at 188:01:29, Engine Arm to ascent at :30, "99" proceeded at :32, and the engine
 * lights at the time the crew were given for it, 188:01:35.93 (all from the journal). The ascent engine's thrust (3,500 lbf)
 * and burn (311 s specific impulse) are its handbook figures; the weight, 10,900 lb, was read up to the crew.
 */
export const LIFTOFF = {
  name: 'liftoff', get: 188 + 86 / 3600, length: 58, ignition: 9.93,
  thrust: 15569, mass: 10900 * 0.45359, isp: 311,
  /** Straight up for 10 s, as the guidance flew it; "Pitchover!" was called 12 s after ignition. How far it leans then,
   * and how fast it gets there, aren't in the journal: about 50 degrees takes it over Camelot, 1 km west, at the 40 s the
   * crew called it, and through 14,000 feet at the 1 min 55 s they called that. */
  rise: 10, over: 5, lean: 50 * Math.PI / 180,
  calls: [
    [0, 'They are buckled in, standing, suits on, the cabin full of air. The computer counts down to ignition.'],
    [3, 'Schmitt: "Abort stage." The switch cuts the ascent stage free of the descent stage, the base it stands on.'], [4, 'Schmitt: "Engine arm, ascent."'],
    [6, 'Schmitt: "99 proceeded. 3, 2, 1..."'], [10, 'Ignition. It lifts off at once: there is no hold-down, and nothing to wait for.'],
    [13, 'Schmitt: "Ignition."'], [14, 'Cernan: "We\'re on our way, Houston!"'], [17, 'Schmitt: "Rates are good."'],
    [22, 'Both: "Pitchover!" It leans over to fly west, and the ground comes into the windows.'], [25, 'Houston: "You have good thrust."'],
    [36, 'Cernan: "Coming through 1500 feet." Schmitt: "H-dot looks good."'], [50, 'Cernan: "Coming right over the top of Camelot."'],
  ],
};
const UP = (() => {
  const { thrust: F, mass: m0, isp, rise, over, lean, ignition, length } = LIFTOFF, flow = F / (isp * 9.80665), dt = 0.01, out = [];
  let y = 0, z = 0, vy = 0, vz = 0, a = 0;
  for (let t = 0; t <= length - ignition + 1e-9; t += dt) {
    const p = lean * smooth(rise, rise + over, t);
    if (Math.round(t / dt) % 5 === 0) out.push([y, z, vy, vz, p, a]);
    a = F / (m0 - flow * t);
    vy += (a * Math.cos(p) - G) * dt;
    vz += a * Math.sin(p) * dt;
    y += vy * dt;
    z += vz * dt;
  }
  return out;
})();
export function liftoff(t) {
  t = clamp(t, 0, LIFTOFF.length);
  const b = t - LIFTOFF.ignition;
  if (b < 0) return { t, h: 0, along: 0, rate: 0, fwd: 0, pitch: 0, firing: false, accel: 0 };
  const f = b / 0.05, i = Math.min(UP.length - 2, Math.floor(f)), k = f - i, A = UP[i], B = UP[i + 1], mix = (j) => A[j] + (B[j] - A[j]) * k;
  return { t, h: mix(0), along: mix(1), rate: mix(2), fwd: mix(3), pitch: mix(4), firing: true, accel: mix(5) };
}

/** The call-out heard last, by `t`. */
export function called(flight, t) {
  let said = null;
  for (const [at, s] of flight.calls) if (at <= t) said = s;
  return said;
}
