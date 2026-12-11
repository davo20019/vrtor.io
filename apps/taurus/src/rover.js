// How the Rover drives: four electric wheels, both axles steering, long soft springs, and a sixth of the weight to press it
// to the ground. No Babylon here, so it can be tested by itself (test/rover.test.js). Metres, seconds, y up; yaw clockwise
// from north. Its numbers are Boeing's (LRV Operations Handbook, 1971) unless they say otherwise.
import { G } from './physics.js';

/** Level ground, flat out: 13 km/h. Downhill it runs away a little: Cernan touched 18. */
export const TOP = 3.6;
const BACK = 1.4;                        // backing up (m/s): nobody could see behind
const PULL = 0.62, BRAKE = 0.85;         // speeding up and braking (m/s²), as much as loose soil allows at this weight
const CLIMB = 0.4;                       // what more its motors have to give uphill (m/s²): enough for 30 degrees of slope
const ROLL = 0.22;                       // what the soil takes when nothing drives it (m/s²)
const GRIP = 0.55 * G;                   // sideways, before it slides (m/s²)
export const TURN = 1 / 2.2;             // full lock: round a circle of 2.2 m (wall to wall, 3.1 m either side of its middle)
const LOCK = 2.75;                       // centre to full lock (s)
// Springs: the crew's weight took it down 3 inches, so it rides at about 0.6 Hz, and takes its time to settle.
const SAG = 0.10, W2 = G / SAG, DAMP = 2 * 0.38 * Math.sqrt(W2), STOP = 0.09;
const PITCHES = 0.85, ROLLS = 0.5, HIGH = 0.62;   // how hard it is to tip (radius of gyration squared, m²), and its middle's height
const STEP = 1 / 120;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/**
 * A Rover. `geo`: the sizes in its model's file. `height(x, z)`: the ground. `solids`: [x, z, radius] of what it can't drive
 * through; `bump(x, z)`: how far a stone lifts a wheel there. `reach`: how far from the middle it may go.
 */
export function createDrive({ geo, height, solids = [], own = null, bump = () => 0, reach = 150 }) {
  const { WB, TR, R } = geo;
  const corners = [[-TR, WB], [TR, WB], [-TR, -WB], [TR, -WB]];
  const s = {
    x: 0, z: 0, yaw: 0, y: 0, pitch: 0, roll: 0,
    /** How fast it goes forward (m/s), how far over the wheel is (-1 to 1), and how far it's gone (m). */
    v: 0, steer: 0, gone: 0,
    vy: 0, vPitch: 0, vRoll: 0, drift: 0, push: 0,
    /** Each wheel: how far up from where it rests (m), how far round, which way it points, and whether it's on the ground. */
    travel: [0, 0, 0, 0], spin: [0, 0, 0, 0], turn: [0, 0, 0, 0], down: [true, true, true, true],
    /** This step's: how hard something stopped it (m/s), how hard a wheel hit its stop, whether it's come to the edge. */
    hit: 0, thump: 0, edge: false, slide: 0,
  };
  const ground = [0, 0, 0, 0], was = [0, 0, 0, 0];
  const wheelAt = (k, out) => {
    const [rx, rz] = corners[k], a = Math.sin(s.yaw), b = Math.cos(s.yaw);
    out[0] = s.x + rx * b + rz * a;
    out[1] = s.z - rx * a + rz * b;
    return out;
  };
  const at = [0, 0];
  function feel() {
    for (let k = 0; k < 4; k++) { wheelAt(k, at); ground[k] = height(at[0], at[1]) + bump(at[0], at[1]); }
  }
  /** Stands it at x, z facing `yaw`, at rest. */
  function put(x, z, yaw) {
    Object.assign(s, { x, z, yaw, v: 0, steer: 0, gone: 0, vy: 0, vPitch: 0, vRoll: 0, drift: 0, hit: 0, thump: 0, slide: 0 });
    s.spin.fill(0);
    feel();
    s.y = (ground[0] + ground[1] + ground[2] + ground[3]) / 4;
    s.pitch = Math.atan((ground[2] + ground[3] - ground[0] - ground[1]) / (4 * WB));
    s.roll = Math.atan((ground[1] + ground[3] - ground[0] - ground[2]) / (4 * TR));
    settleWheels(0);
  }
  function settleWheels(dt) {
    for (let k = 0; k < 4; k++) {
      const [rx, rz] = corners[k], body = s.y + rx * Math.sin(s.roll) - rz * Math.sin(s.pitch);
      const up = ground[k] - body;
      s.down[k] = up > -SAG;
      const to = clamp(up, -SAG, STOP + 0.02);
      s.travel[k] = dt ? s.travel[k] + (to - s.travel[k]) * (1 - Math.exp(-dt * 60)) : to;
      was[k] = ground[k];
    }
  }
  /** Out of what's solid, and no farther than there's ground for. */
  function keepOut() {
    const a = Math.sin(s.yaw), b = Math.cos(s.yaw);
    for (const o of solids) {
      if (o === own) continue;
      const [sx, sz, r] = o;
      if (Math.abs(sx - s.x) > r + 3 || Math.abs(sz - s.z) > r + 3) continue;
      for (const z of [1.0, 0, -1.0]) {
        const dx = s.x + a * z - sx, dz = s.z + b * z - sz, d = Math.hypot(dx, dz), gap = r + 1.0;
        if (d >= gap || d < 1e-4) continue;
        const nx = dx / d, nz = dz / d;
        s.x += nx * (gap - d);
        s.z += nz * (gap - d);
        const into = (a * nx + b * nz) * s.v;
        if (into < 0) { s.hit = Math.max(s.hit, -into); s.v *= Math.max(0, 1 - 1.15 * Math.abs(a * nx + b * nz)); }
      }
    }
    const d = Math.hypot(s.x, s.z);
    s.edge = d > reach;
    if (s.edge) {
      s.x *= reach / d;
      s.z *= reach / d;
      if ((a * s.x + b * s.z) * s.v > 0) s.v *= 0.5;
    }
  }
  /** `go`: -1 to 1, back or on; `turn`: -1 to 1, left or right; `brake`: 0 to 1. */
  function tick(dt, { go = 0, turn = 0, brake = 0 }) {
    s.steer += clamp(turn - s.steer, -dt / LOCK, dt / LOCK);
    feel();
    // ---- the springs
    let up = 0, tip = 0, lean = 0, on = 0;
    for (let k = 0; k < 4; k++) {
      const [rx, rz] = corners[k];
      const c = SAG + ground[k] - (s.y + rx * Math.sin(s.roll) - rz * Math.sin(s.pitch));
      if (c <= 0) continue;
      on++;
      const closing = clamp((ground[k] - was[k]) / dt, -3, 3) - (s.vy + rx * s.vRoll - rz * s.vPitch);
      let f = (W2 / 4) * c + (DAMP / 4) * closing;
      const past = c - SAG - STOP;
      if (past > 0) { f += past * W2 * 4 + Math.max(0, closing) * 3; s.thump = Math.max(s.thump, closing); }
      f = clamp(f, 0, 12);
      up += f;
      tip -= f * rz;
      lean += f * rx;
    }
    const grip = on / 4;
    // ---- along: what drives or brakes it, the slope, and the soil
    const downhill = G * Math.sin(Math.atan((ground[2] + ground[3] - ground[0] - ground[1]) / (4 * WB)));
    let a = 0;
    const against = go * s.v < -0.02;
    const stopping = Math.max(brake, against ? Math.abs(go) : 0);
    if (stopping > 0.02) {
      const most = BRAKE * grip * stopping;
      a = -Math.sign(s.v) * most;
      if (Math.abs(s.v) < 0.05 && Math.abs(downhill) < most) { s.v = 0; a = -downhill; }
    } else if (Math.abs(go) > 0.02) {
      const want = go > 0 ? go * (TOP + 0.25) : go * BACK;
      const most = PULL + clamp(-downhill * Math.sign(go), 0, CLIMB);
      a = Math.min(1, on / 3) * Math.sign(go) * clamp(1.4 * (want - s.v) * Math.sign(go), -0.35, most) - Math.sign(s.v) * 0.06;
    } else {
      a = -Math.sign(s.v) * ROLL * grip;
      // The motors hold it where it stops.
      if (Math.abs(s.v) < 0.06 && Math.abs(downhill) < 0.9) { s.v = 0; a = -downhill; }
    }
    const before = s.v;
    s.v += (a + downhill * grip - Math.sign(s.v) * 0.012 * s.v * s.v * Math.max(0, Math.abs(s.v) - TOP) * 20) * dt;
    if (stopping > 0.02 && before * s.v < 0) s.v = 0;
    if (!go && before * s.v < 0 && Math.abs(downhill) < 0.9) s.v = 0;
    s.push += ((s.v - before) / dt - s.push) * Math.min(1, dt * 10);
    // ---- round: it turns as tight as its wheels point, or as the soil will hold
    const asked = s.steer * TURN, most = GRIP * grip / Math.max(0.01, s.v * s.v), curve = clamp(asked, -most, most);
    s.slide = Math.abs(asked) > 1e-4 ? 1 - Math.abs(curve / asked) : 0;
    s.drift += (-Math.sign(asked) * Math.min(0.28, s.slide * 0.4) * Math.sign(s.v || 1) - s.drift) * Math.min(1, dt * 3);
    const round = s.v * curve;
    s.yaw += round * dt;
    s.x += s.v * Math.sin(s.yaw + s.drift) * dt;
    s.z += s.v * Math.cos(s.yaw + s.drift) * dt;
    s.gone += Math.abs(s.v) * dt;
    // ---- up and down
    for (let k = 0; k < 4; k++) {
      was[k] = ground[k];
      s.spin[k] += ((s.v - round * corners[k][0]) / R) * dt;
      s.turn[k] = Math.abs(asked) < 1e-4 ? 0 : Math.atan(corners[k][1] / (1 / asked - corners[k][0]));
    }
    s.vy += (up - G) * dt;
    s.vPitch += ((tip - s.push * HIGH) / PITCHES) * dt;
    s.vRoll += ((lean + s.v * round * HIGH) / ROLLS) * dt;
    s.y += s.vy * dt;
    s.pitch = clamp(s.pitch + s.vPitch * dt, -0.7, 0.7);
    s.roll = clamp(s.roll + s.vRoll * dt, -0.7, 0.7);
    keepOut();
    settleWheels(dt);
  }
  return {
    s, put, wheelAt,
    step(dt, input = {}) {
      s.hit = s.thump = 0;
      if (!(dt > 0)) return;
      const n = Math.max(1, Math.ceil(dt / STEP));
      for (let i = 0; i < n; i++) tick(dt / n, input);
    },
  };
}

// ---------------------------------------------------------------- its parts
/** How many parts move: 4 each of wheels, what carries them, lower and upper arms, steering rods and dampers; and the controller. */
export const PARTS = 26;

/** Writes where every part is into `out` (PARTS x 16, column by column), for a Rover `s` with its controller tipped `stick` [side, on]. */
export function pose(geo, s, stick, out) {
  const { WB, TR, HUB, PIN, ARM: [inner, outer], LOW, UP, ROD, DAMP: DAMPS, GRIP: PIVOT, PARTS: [WHEEL, KNUCKLE, LOWER, UPPER, RODS, DAMPERS, STICK] } = geo;
  /** Part n: turned by the columns x, y, z about the point p, which goes to q. */
  const set = (n, x, y, z, p, q) => {
    const o = n * 16;
    out.set([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0], o);
    for (let i = 0; i < 3; i++) out[o + 12 + i] = q[i] - (x[i] * p[0] + y[i] * p[1] + z[i] * p[2]);
    out[o + 15] = 1;
  };
  const still = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  set(0, ...still, [0, 0, 0], [0, 0, 0]);
  /** A rod from a to b, now from c to d. */
  const rod = (n, a, b, c, d) => {
    const l0 = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l1 = Math.hypot(d[0] - c[0], d[1] - c[1], d[2] - c[2]);
    const u = a.map((v, i) => (b[i] - v) / l0), w = c.map((v, i) => (d[i] - v) / l1);
    const k = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], e = u[0] * w[0] + u[1] * w[1] + u[2] * w[2];
    const turn = (p) => {
      // Longer or shorter along itself, then turned from u to w.
      const g = (l1 / l0 - 1) * (p[0] * u[0] + p[1] * u[1] + p[2] * u[2]), q = p.map((v, i) => v + g * u[i]);
      const f = (k[0] * q[0] + k[1] * q[1] + k[2] * q[2]) / (1 + e);
      return [0, 1, 2].map((i) => q[i] * e + k[(i + 1) % 3] * q[(i + 2) % 3] - k[(i + 2) % 3] * q[(i + 1) % 3] + k[i] * f);
    };
    set(n, turn([1, 0, 0]), turn([0, 1, 0]), turn([0, 0, 1]), a, c);
  };
  for (let k = 0; k < 4; k++) {
    const sx = k % 2 ? 1 : -1, sz = k < 2 ? 1 : -1, pz = sz * WB, t = s.travel[k], span = outer - inner;
    /** An arm swung up until its end is t higher: how far it swings, and where its end goes. */
    const arm = (n, [y0, y1]) => {
      const l = Math.hypot(span, y1 - y0), rise = clamp(y1 - y0 + t, -l * 0.95, l * 0.95), a = Math.asin(rise / l) - Math.asin((y1 - y0) / l);
      const c = Math.cos(a), b = Math.sin(a) * sx, p = [sx * inner, y0, pz];
      set(n, [c, b, 0], [-b, c, 0], [0, 0, 1], p, p);
      return Math.sqrt(l * l - rise * rise) - span;
    };
    const dx = sx * arm(LOWER + k, LOW);
    arm(UPPER + k, UP);
    // What carries the wheel goes up with the arms and turns about its pivot; the wheel rolls on that.
    const a = Math.sin(s.turn[k]), b = Math.cos(s.turn[k]), pin = [sx * PIN, HUB, pz], to = [pin[0] + dx, HUB + t, pz];
    set(KNUCKLE + k, [b, 0, -a], [0, 1, 0], [a, 0, b], pin, to);
    const off = sx * (TR - PIN), hub = [to[0] + off * b, to[1], to[2] - off * a], c = Math.cos(s.spin[k]), d = Math.sin(s.spin[k]);
    set(WHEEL + k, [b, 0, -a], [d * a, c, d * b], [c * a, -d, c * b], [sx * TR, HUB, pz], hub);
    const turned = (x, y, z) => [to[0] + x * b + z * a, to[1] + y, to[2] - x * a + z * b];
    const inn = [sx * ROD[0][0], ROD[0][1], pz - sz * ROD[0][2]], end = [sx * ROD[1][0], ROD[1][1], pz - sz * ROD[1][2]];
    rod(RODS + k, inn, end, inn, turned(end[0] - pin[0], end[1] - pin[1], end[2] - pin[2]));
    const top = [sx * DAMPS[0][0], DAMPS[0][1], pz + sz * DAMPS[0][2]], low = [sx * DAMPS[1][0], DAMPS[1][1], pz + sz * DAMPS[1][2]];
    const share = (DAMPS[1][0] - inner) / span;
    rod(DAMPERS + k, top, low, top, [low[0] + dx * share, low[1] + t * share, low[2]]);
  }
  // The hand controller: tipped sideways to steer, on to go.
  const [side, on] = stick, c = Math.cos(on * 0.22), d = Math.sin(on * 0.22), e = Math.cos(side * 0.2), f = Math.sin(side * 0.2);
  set(STICK, [e, -f, 0], [f * c, e * c, d], [-f * d, -e * d, c], PIVOT, PIVOT);
  return out;
}

/** The point p as part n leaves it. */
export function moved(m, n, [x, y, z]) {
  const o = n * 16;
  return [0, 1, 2].map((i) => m[o + i] * x + m[o + 4 + i] * y + m[o + 8 + i] * z + m[o + 12 + i]);
}
