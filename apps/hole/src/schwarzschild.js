// Light round a black hole that doesn't spin (Schwarzschild's solution). Lengths are in rs, the horizon's radius,
// and times in rs/c. No Babylon here: test/schwarzschild.test.mjs checks this file against direct integration.
//
// A ray stays in a plane through the hole. With u = 1/r and θ the angle swept about the hole,
//   (du/dθ)² = 1/b² - u² + u³      (b: the impact parameter, the ray's miss distance if it went straight)
//   d²u/dθ²  = -u + 3u²/2
// so there is one curve u(θ) for each b, coming in from infinity at θ = 0. Where you are on it (u = 1/r) and
// which way you look decide everything you see:
//   θ0 = the angle from infinity in to r       = ∫ du / √(1/b² - u² + u³) from 0 to 1/r
//   looking along a ray going out: it reaches infinity θ0 round the hole
//   looking along a ray going in with b > b_c: it turns back, and reaches infinity 2θ(periapsis) - θ0 round
//   looking along a ray going in with b < b_c: it ends at the horizon: black

/** The impact parameter of the shadow's edge: closer rays never come back. √27/2. */
export const B_CRIT = Math.sqrt(27) / 2;
/** The photon sphere, and the last stable circular orbit. */
export const R_PHOTON = 1.5;
export const R_ISCO = 3;

// ---------------------------------------------------------------- the swept angle, exactly

// Plain numbers rather than little arrays: a plunge works out thousands of these for every frame.

/** The last step of Carlson's R_F, once its arguments are close: `a` their mean, e2 and e3 from how far they're off. */
const series = (a, e2, e3) => (1 - e2 / 10 + e3 / 14 + (e2 * e2) / 24 - (3 * e2 * e3) / 44) / Math.sqrt(a);
const CLOSE = 0.03;

/** Carlson's elliptic integral R_F of three reals. */
function carlson(x, y, z) {
  for (let i = 0; i < 60; i++) {
    const a = (x + y + z) / 3;
    const X = 1 - x / a, Y = 1 - y / a, Z = 1 - z / a;
    if (Math.max(Math.abs(X), Math.abs(Y), Math.abs(Z)) < CLOSE) return series(a, X * Y + X * Z + Y * Z, X * Y * Z);
    const sx = Math.sqrt(x), sy = Math.sqrt(y), sz = Math.sqrt(z);
    const l = sx * sy + sx * sz + sy * sz;
    x = (x + l) / 4;
    y = (y + l) / 4;
    z = (z + l) / 4;
  }
  return NaN;
}

/** The same of a real x and a conjugate pair re ± im·i, which stays real. */
function carlsonPair(x, re, im) {
  for (let i = 0; i < 60; i++) {
    const a = (x + 2 * re) / 3;
    const X = 1 - x / a, Y = 1 - re / a, I = im / a;
    if (Math.max(Math.abs(X), Math.hypot(Y, I)) < CLOSE) {
      const yz = Y * Y + I * I;
      return series(a, 2 * X * Y + yz, X * yz);
    }
    const sx = Math.sqrt(x), m = Math.hypot(re, im);
    const l = 2 * sx * Math.sqrt(Math.max(0, (m + re) / 2)) + m;
    x = (x + l) / 4;
    re = (re + l) / 4;
    im /= 4;
  }
  return NaN;
}

/** The roots of u³ - u² + 1/b²: { u1 } alone, or with the turning point u2 (= 1/periapsis) and u3. */
export function roots(b) {
  const k = 13.5 * (1 / (b * b) - 2 / 27);
  if (k > 1) return { u1: 1 / 3 - (2 / 3) * Math.cosh(Math.acosh(k) / 3), u2: null, u3: null };
  const a = Math.acos(Math.max(-1, Math.min(1, -k))) / 3;
  const w = (n) => 1 / 3 + (2 / 3) * Math.cos(a - (2 * Math.PI * n) / 3);
  const [u1, u2, u3] = [w(0), w(1), w(2)].sort((p, q) => p - q);
  return { u1, u2, u3 };
}

/** θ0: the angle a ray of impact parameter b sweeps from infinity in to 1/u (before any turning point). */
export function swept(b, u) {
  if (b < 1e-5 || u <= 0) return b * u;
  const { u1, u2, u3 } = roots(b);
  if (u2 !== null) {
    const x = Math.min(u, u2);
    const X1 = Math.sqrt(x - u1), X2 = Math.sqrt(Math.max(0, u2 - x)), X3 = Math.sqrt(Math.max(0, u3 - x));
    const Y1 = Math.sqrt(-u1), Y2 = Math.sqrt(u2), Y3 = Math.sqrt(u3);
    const sq = (v) => (v / x) ** 2;
    return 2 * carlson(sq(X1 * X2 * Y3 + Y1 * Y2 * X3), sq(X1 * X3 * Y2 + Y1 * Y3 * X2), sq(X2 * X3 * Y1 + Y2 * Y3 * X1));
  }
  // One real root: the other two are a conjugate pair z, z*.
  const re = (1 - u1) / 2, im = Math.sqrt(Math.max(0, u1 * (u1 - 1) - re * re));
  const X1 = Math.sqrt(u - u1), Y1 = Math.sqrt(-u1);
  // X2 = √(u - z), Y2 = √(-z) with z = re + im·i, and U12 = (X1 X2 Y2* + Y1 Y2 X2*) / u.
  const x2 = Math.hypot(u - re, im), y2 = Math.hypot(re, im);
  const xr = Math.sqrt(Math.max(0, (x2 + u - re) / 2)), xi = -Math.sqrt(Math.max(0, (x2 - u + re) / 2));
  const yr = Math.sqrt(Math.max(0, (y2 - re) / 2)), yi = -Math.sqrt(Math.max(0, (y2 + re) / 2));
  const same = xr * yr + xi * yi, cross = xi * yr - xr * yi;
  const ur = ((X1 + Y1) * same) / u, ui = ((X1 - Y1) * cross) / u;
  const U23 = (x2 * Y1 + y2 * X1) / u;
  return 2 * carlsonPair(U23 * U23, ur * ur - ui * ui, 2 * ur * ui);
}

/** How far a ray that escapes is bent from straight, all told (rad). */
export const deflection = (b) => 2 * swept(b, roots(b).u2) - Math.PI;

// ---------------------------------------------------------------- what an observer sees

/**
 * An observer at r, either hovering ('hover', r > 1) or falling freely from rest far away ('fall', any r > 0).
 * Looking at an angle `a` from straight out: the ray's impact parameter, its energy far away for each unit you see
 * (so a far source's light reaches you at 1/energy times its frequency), and whether it runs outward from you.
 * Falling: in Gullstrand and Painlevé's coordinates, which run smoothly through the horizon, you drop at
 * β = √(1/r) and the light you see along d has energy 1 + β cos a.
 */
export function look(r, frame, a) {
  const c = Math.cos(a), s = Math.sin(a);
  if (frame === 'fall') {
    const beta = 1 / Math.sqrt(r);
    const energy = 1 + beta * c;
    return { energy, b: energy > 0 ? (r * s) / energy : Infinity, outward: beta + c > 0 };
  }
  const energy = Math.sqrt(1 - 1 / r);
  return { energy, b: (r * s) / energy, outward: c > 0 };
}

/** The angle from straight out at which the shadow begins. */
export function shadowEdge(r, frame) {
  if (frame === 'hover') {
    const s = Math.min(1, (B_CRIT * Math.sqrt(1 - 1 / r)) / r);
    return r > R_PHOTON ? Math.PI - Math.asin(s) : Math.asin(s);
  }
  // r sin a = B (1 + β cos a): the hovering answer, seen by someone falling past.
  const beta = 1 / Math.sqrt(r);
  // r sin a - Bβ cos a = B  ->  R sin(a - p) = B
  const R = Math.hypot(r, B_CRIT * beta), p = Math.atan2(B_CRIT * beta, r);
  const q = Math.asin(Math.min(1, B_CRIT / R));
  // Two answers; the shadow's edge is the one whose light is on its way out past the photon sphere the right way.
  return r > R_PHOTON ? Math.PI - q + p : p + q;
}

/** Off any scale: a ray that meets nothing. */
export const NOTHING = -100;

/**
 * S(a): for a ray that escapes, the angle round the hole at which it reaches infinity; for one that is caught,
 * minus the angle θ0 it has already come. Either way the ray is at 1/r = u_b(|S - φ|) after sweeping φ more.
 *
 * With it in `pair`: a caught or turning ray's θ0, for where it cuts the disk on its way in (u_b(θ0 + φ)): near the
 * shadow's edge S runs off to infinity, and this doesn't. A ray going out has no way in: its S, which is never the
 * smaller choice.
 */
export function sweepOf(r, frame, a, pair = [0, 0]) {
  const { b, outward } = look(r, frame, a);
  if (!Number.isFinite(b) || (outward ? r < R_PHOTON && b >= B_CRIT : r <= R_PHOTON || (b <= B_CRIT && r <= R_ISCO))) {
    pair[0] = NOTHING;
    pair[1] = -NOTHING;
  } else {
    const s = pair[1] = swept(b, 1 / r);
    pair[0] = outward ? s : b <= B_CRIT ? -s : 2 * swept(b, roots(b).u2) - s;
  }
  return pair[0];
}

/** The table's finest step in angle, next to the shadow's edge (rad). */
export const EDGE = 1e-5;

/**
 * The view's table for the shader: S against angle, crowded logarithmically towards the shadow's edge (where S runs
 * off to infinity as a logarithm). Row 0 is the sky side of the edge, row 1 the shadow side. Rows 3 and 4: θ0 (row 2
 * is the stars', below).
 */
export function viewTable(r, frame, n, out = new Float32Array(n * 5)) {
  const edge = shadowEdge(r, frame);
  const k = [Math.log(1 + edge / EDGE), Math.log(1 + (Math.PI - edge) / EDGE)];
  const pair = [0, 0];
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    const d0 = Math.max(1e-7, EDGE * (Math.exp(k[0] * x) - 1));
    const d1 = Math.max(1e-7, EDGE * (Math.exp(k[1] * x) - 1));
    const a0 = Math.max(0, edge - d0), a1 = Math.min(Math.PI, edge + d1);
    out[i] = sweepOf(r, frame, a0, pair);
    out[3 * n + i] = pair[1];
    out[n + i] = sweepOf(r, frame, a1, pair);
    out[4 * n + i] = pair[1];
  }
  return { edge, k, data: out };
}

/** The same read backwards, for drawing stars: the angle at which you see light from `S` round, S in [0, 2π]. */
export function inverseTable(table, n, m, out = new Float32Array(m)) {
  const angle = (i) => Math.max(0, table.edge - EDGE * (Math.exp((table.k[0] * i) / (n - 1)) - 1));
  // Walk from straight out (the far end of row 0, S = 0) to the edge (S large).
  let i = n - 1;
  for (let j = 0; j < m; j++) {
    const want = (2 * Math.PI * j) / (m - 1);
    while (i > 0 && table.data[i - 1] < want) i--;
    if (i === 0) {
      out[j] = table.edge;
      continue;
    }
    const s0 = table.data[i], s1 = table.data[i - 1];
    const t = s1 > s0 ? Math.max(0, (want - s0) / (s1 - s0)) : 0;
    out[j] = angle(i) + (angle(i - 1) - angle(i)) * t;
  }
  return out;
}

// ---------------------------------------------------------------- the curves u_b(θ), for where a ray meets the disk

/** The table's extent: θ to 3.5π (three crossings of the disk), b to 40, finest step in b next to b_c. */
export const CURVES = { width: 384, height: 512, thetaMax: 3.5 * Math.PI, bMax: 40, fine: 3e-4 };
const LOW = Math.log(1 + B_CRIT / CURVES.fine), HIGH = Math.log(1 + (CURVES.bMax - B_CRIT) / CURVES.fine);
export const CURVE_LOGS = [LOW, HIGH];
const rowB = (v) => (v < 0.5
  ? B_CRIT - CURVES.fine * (Math.exp((0.5 - v) * 2 * LOW) - 1)
  : B_CRIT + CURVES.fine * (Math.exp((v - 0.5) * 2 * HIGH) - 1));
export const curveV = (b) => (b < B_CRIT
  ? 0.5 - (0.5 * Math.log(1 + (B_CRIT - b) / CURVES.fine)) / LOW
  : 0.5 + (0.5 * Math.log(1 + (b - B_CRIT) / CURVES.fine)) / HIGH);

/** One Runge-Kutta step of u'' = -u + 3u²/2. */
export function step(y, h) {
  const f = (u) => -u + 1.5 * u * u;
  const [u, v] = y;
  const k1u = v, k1v = f(u);
  const k2u = v + (h / 2) * k1v, k2v = f(u + (h / 2) * k1u);
  const k3u = v + (h / 2) * k2v, k3v = f(u + (h / 2) * k2u);
  const k4u = v + h * k3v, k4v = f(u + h * k3u);
  y[0] = u + (h / 6) * (k1u + 2 * k2u + 2 * k3u + k4u);
  y[1] = v + (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
  return y;
}

/** u for each θ (across) and b (down), from 0 (far away) up to 1.5 (through the horizon). */
export function curveTable() {
  const { width, height, thetaMax } = CURVES;
  const out = new Float32Array(width * height);
  const h = thetaMax / (width - 1) / 3;
  for (let j = 0; j < height; j++) {
    const b = Math.max(1e-3, rowB((j + 0.5) / height));
    const y = [0, 1 / b];
    let done = null;
    for (let i = 0; i < width; i++) {
      out[j * width + i] = done ?? y[0];
      for (let s = 0; s < 3 && done === null; s++) {
        step(y, h);
        if (y[0] > 1.5) done = 1.5;
        else if (y[0] < -0.2) done = -0.2;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- a beam, for the model on the table

/**
 * A ray sent in from r with impact parameter b: points { x, y, t } in rs (the hole at 0,0, the start at (-r, 0), y up
 * on the side it passes), t the time by a far clock. `end` is 'caught' or 'away'.
 */
export function beam(r, b, { reach = r * 1.05, h = 0.01, turns = 4 } = {}) {
  const u0 = 1 / r;
  const v2 = 1 / (b * b) - u0 * u0 * (1 - u0);
  const y = [u0, Math.sqrt(Math.max(0, v2))];
  const points = [];
  let t = 0;
  for (let phi = 0, i = 0; phi < turns * 2 * Math.PI; phi += h, i++) {
    const u = y[0];
    const d = 1 / u;
    points.push({ x: -d * Math.cos(phi), y: d * Math.sin(phi), t });
    if (u > 0.985) return { points, end: 'caught', swept: phi };
    if (i > 2 && d > reach && y[1] < 0) return { points, end: 'away', swept: phi };
    t += h / (b * u * u * (1 - u));
    step(y, h);
    if (y[0] <= 1e-3) return { points, end: 'away', swept: phi };
  }
  return { points, end: 'caught', swept: turns * 2 * Math.PI };
}

// ---------------------------------------------------------------- clocks and numbers

/** How fast your clock runs against a far one: hovering, or in a circular orbit. */
export const hoverRate = (r) => Math.sqrt(Math.max(0, 1 - 1 / r));
export const orbitRate = (r) => Math.sqrt(Math.max(0, 1 - 1.5 / r));
/** An orbit's speed as a hovering observer measures it, in c. */
export const orbitSpeed = (r) => Math.sqrt(0.5 / (r - 1));
/** The time, by your own watch, from r to the middle when falling from rest far away (in rs/c). */
export const fallTime = (r) => (2 / 3) * r ** 1.5;

const G = 6.674e-11, LIGHT = 299792458, SUN = 1.98847e30;
function hole(suns) {
  const rs = (2 * G * suns * SUN) / LIGHT ** 2;
  return { suns, rs, crossing: rs / LIGHT };
}
/** The holes the cards talk about: rs in metres, rs/c in seconds. */
export const SGR_A = hole(4.3e6);
export const M87 = hole(6.5e9);
/** Where the tide between your head and feet (2 m) reaches ten times Earth's gravity, in rs. */
export const tideRadius = (h, length = 2, pull = 98) => Math.cbrt((LIGHT ** 2 * length * h.rs) / pull) / h.rs;
