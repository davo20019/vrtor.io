// How thrown rocks and kicked dust move on the Moon: a sixth of the Earth's pull, no air at all, and real surfaces to hit.
// No Babylon here, so it can be tested by itself (test/physics.test.js). Metres, seconds, y up.

/** The Moon's pull (m/s²). The Earth's is 9.81. */
export const G = 1.62;
/** A rock's size as it's simulated (a ball, m). */
export const R = 0.048;
/** What's hit: how much speed comes back (bounce), how it rubs, and how soon a rolling rock stops. */
const SOIL = { bounce: 0.12, rub: 0.65, roll: 0.45 };   // powder: it swallows most of a knock
const METAL = { bounce: 0.28, rub: 0.5, roll: 0.12 };   // thin sheet and foil over a frame
const STONE = { bounce: 0.42, rub: 0.6, roll: 0.15 };
const CELL = 0.3;

const cellOf = (v) => Math.floor(v / CELL) + 512;
const inside = (c) => c >= 0 && c < 1024;
const keyOf = (x, y, z) => (x << 20) | (y << 10) | z;

/** The point of triangle `t[o..o+8]` nearest x, y, z, into `out`. (Ericson, Real-Time Collision Detection, 5.1.5) */
function nearest(t, o, x, y, z, out) {
  const ax = t[o], ay = t[o + 1], az = t[o + 2];
  const ux = t[o + 3] - ax, uy = t[o + 4] - ay, uz = t[o + 5] - az, vx = t[o + 6] - ax, vy = t[o + 7] - ay, vz = t[o + 8] - az;
  const at = (u, v) => { out[0] = ax + ux * u + vx * v; out[1] = ay + uy * u + vy * v; out[2] = az + uz * u + vz * v; };
  let px = x - ax, py = y - ay, pz = z - az;
  const d1 = ux * px + uy * py + uz * pz, d2 = vx * px + vy * py + vz * pz;
  if (d1 <= 0 && d2 <= 0) return at(0, 0);
  px -= ux; py -= uy; pz -= uz;
  const d3 = ux * px + uy * py + uz * pz, d4 = vx * px + vy * py + vz * pz;
  if (d3 >= 0 && d4 <= d3) return at(1, 0);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(d1 / (d1 - d3 || 1), 0);
  px += ux - vx; py += uy - vy; pz += uz - vz;
  const d5 = ux * px + uy * py + uz * pz, d6 = vx * px + vy * py + vz * pz;
  if (d6 >= 0 && d5 <= d6) return at(0, 1);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(0, d2 / (d2 - d6 || 1));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6) || 1); return at(1 - w, w); }
  const k = 1 / (va + vb + vc || 1);
  return at(vb * k, vc * k);
}

/** What stands at a stop, for rocks to hit: every face of its models and the stones strewn about. Filled a little at a
 * time by `more()`, so that getting it ready never holds up a frame. `parts`: { positions, indices, world (16), stone };
 * `stones`: [x, y, z, radius]. */
export function createHard(parts, stones = []) {
  const count = parts.reduce((s, p) => s + p.indices.length / 3, 0);
  const tris = new Float32Array(count * 9), stony = new Uint8Array(count), cells = new Map();
  const file = (id, lo, hi) => {
    const a = lo.map(cellOf), b = hi.map(cellOf);
    for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) {
      if (!inside(x) || !inside(y) || !inside(z)) continue;
      const k = keyOf(x, y, z), list = cells.get(k);
      if (list) list.push(id);
      else cells.set(k, [id]);
    }
  };
  const work = (function* () {
    for (let i = 0; i < stones.length; i++) {
      const [x, y, z, r] = stones[i];
      file(-1 - i, [x - r, y - r, z - r], [x + r, y + r, z + r]);
      yield;
    }
    let n = 0;
    for (const { positions: p, indices, world: w, stone } of parts) {
      for (let i = 0; i < indices.length; i += 3, n++) {
        const o = n * 9, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
        for (let c = 0; c < 3; c++) {
          const q = indices[i + c] * 3, x = p[q], y = p[q + 1], z = p[q + 2];
          for (let k = 0; k < 3; k++) {
            const v = x * w[k] + y * w[4 + k] + z * w[8 + k] + w[12 + k];
            tris[o + c * 3 + k] = v;
            if (v < lo[k]) lo[k] = v;
            if (v > hi[k]) hi[k] = v;
          }
        }
        stony[n] = stone ? 1 : 0;
        file(n, lo, hi);
        yield;
      }
    }
  })();
  const near = [0, 0, 0], hit = { depth: 0, x: 0, y: 0, z: 0, kind: METAL };
  let ready = false;
  return {
    get ready() { return ready; },
    /** Files up to `n` more. */
    more(n = 1e9) { for (let i = 0; i < n && !ready; i++) ready = !!work.next().done; },
    /** The deepest thing a ball at x, y, z is in: how deep, the way out (a unit vector) and what it is; or null. */
    touch(x, y, z, r) {
      let best = 0;
      const a = cellOf(x - r), b = cellOf(x + r), c = cellOf(y - r), d = cellOf(y + r), e = cellOf(z - r), f = cellOf(z + r);
      for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (let k = e; k <= f; k++) {
        const list = inside(i) && inside(j) && inside(k) && cells.get(keyOf(i, j, k));
        if (!list) continue;
        for (const id of list) {
          let reach = r;
          if (id < 0) {
            const s = stones[-1 - id];
            near[0] = s[0]; near[1] = s[1]; near[2] = s[2];
            reach += s[3];
          } else nearest(tris, id * 9, x, y, z, near);
          const dx = x - near[0], dy = y - near[1], dz = z - near[2], l = Math.hypot(dx, dy, dz);
          if (reach - l <= best || l < 1e-7) continue;
          best = reach - l;
          hit.depth = best; hit.x = dx / l; hit.y = dy / l; hit.z = dz / l;
          hit.kind = id < 0 || stony[id] ? STONE : METAL;
        }
      }
      return best > 0 ? hit : null;
    },
  };
}

/** A rock meets a surface whose way out is n: it bounces, rubs, starts to spin or roll, and slows. */
function strike(b, nx, ny, nz, { bounce, rub, roll }) {
  const { v, w } = b;
  const vn = v.x * nx + v.y * ny + v.z * nz;
  if (vn >= 0) return 0;
  const jn = -(1 + (vn < -0.12 ? bounce : 0)) * vn;
  // How the touching point slides: the rock's own speed and its spin's.
  let ux = v.x - vn * nx - R * (w.y * nz - w.z * ny), uy = v.y - vn * ny - R * (w.z * nx - w.x * nz), uz = v.z - vn * nz - R * (w.x * ny - w.y * nx);
  const u = Math.hypot(ux, uy, uz);
  v.x += nx * jn; v.y += ny * jn; v.z += nz * jn;
  if (u > 1e-6) {
    ux /= u; uy /= u; uz /= u;
    const jt = Math.min(rub * jn, (u * 2) / 7), k = jt / (0.4 * R);
    v.x -= ux * jt; v.y -= uy * jt; v.z -= uz * jt;
    w.x += (ny * uz - nz * uy) * k; w.y += (nz * ux - nx * uz) * k; w.z += (nx * uy - ny * ux) * k;
  }
  // A lumpy rock doesn't roll like a ball.
  const vo = v.x * nx + v.y * ny + v.z * nz;
  const tx = v.x - vo * nx, ty = v.y - vo * ny, tz = v.z - vo * nz, t = Math.hypot(tx, ty, tz);
  const keep = t > 1e-6 ? Math.max(0, 1 - (roll * jn) / t) : 0;
  v.x = tx * keep + vo * nx; v.y = ty * keep + vo * ny; v.z = tz * keep + vo * nz;
  w.x *= keep; w.y *= keep; w.z *= keep;
  return -vn;
}

/** Moves a rock on by dt. `b`: { p, v, w (spin, rad/s), calm, still }. `hard`: createHard's, or null. `onHit(speed, soil)` hears each knock. */
export function fly(b, dt, height, hard, onHit) {
  if (b.still) return;
  const { p, v } = b;
  const n = Math.max(1, Math.min(60, Math.ceil((Math.hypot(v.x, v.y, v.z) * dt) / (R * 0.5)))), h = dt / n;
  for (let i = 0; i < n; i++) {
    p.x += v.x * h;
    p.y += v.y * h - 0.5 * G * h * h;
    p.z += v.z * h;
    v.y -= G * h;
    let rest = false;
    for (let k = 0; hard && k < 2; k++) {
      const t = hard.touch(p.x, p.y, p.z, R);
      if (!t) break;
      const { x, y, z, depth, kind } = t;
      p.x += x * depth; p.y += y * depth; p.z += z * depth;
      const hit = strike(b, x, y, z, kind);
      if (hit > 0.3) onHit?.(hit, false);
      if (y > 0.5) rest = true;
    }
    const g = height(p.x, p.z);
    if (p.y < g + R) {
      const e = 0.1;
      let x = (height(p.x - e, p.z) - height(p.x + e, p.z)) / (2 * e), z = (height(p.x, p.z - e) - height(p.x, p.z + e)) / (2 * e);
      const l = 1 / Math.hypot(x, 1, z);
      x *= l; z *= l;
      const deep = (g + R - p.y) * l;
      if (deep > 0) {
        p.x += x * deep; p.y += l * deep; p.z += z * deep;
        const hit = strike(b, x, l, z, SOIL);
        if (hit > 0.3) onHit?.(hit, true);
        rest = true;
      }
      // Whatever happens, never under the ground.
      const floor = height(p.x, p.z) + R * 0.6;
      if (p.y < floor) p.y = floor;
    }
    b.calm = rest && Math.hypot(v.x, v.y, v.z) < 0.05 ? (b.calm ?? 0) + h : 0;
    if (b.calm > 0.25) {
      b.still = true;
      v.x = v.y = v.z = b.w.x = b.w.y = b.w.z = 0;
      return;
    }
  }
}

/** Two rocks of one weight meet. */
export function knock(a, b) {
  let x = a.p.x - b.p.x, y = a.p.y - b.p.y, z = a.p.z - b.p.z;
  const l = Math.hypot(x, y, z);
  if (l >= 2 * R || l < 1e-6) return false;
  x /= l; y /= l; z /= l;
  const vn = (a.v.x - b.v.x) * x + (a.v.y - b.v.y) * y + (a.v.z - b.v.z) * z, push = (2 * R - l) / 2;
  a.p.x += x * push; a.p.y += y * push; a.p.z += z * push;
  b.p.x -= x * push; b.p.y -= y * push; b.p.z -= z * push;
  if (vn >= 0) return false;
  const j = (-(1 + STONE.bounce) * vn) / 2;
  a.v.x += x * j; a.v.y += y * j; a.v.z += z * j;
  b.v.x -= x * j; b.v.y -= y * j; b.v.z -= z * j;
  if (j > 0.05) { a.still = b.still = false; a.calm = b.calm = 0; }
  return true;
}

/** A rock in the hand, moved from where it was to `to`: it stops at what it meets, as your arm would. Returns whether it's against something. */
export function carry(p, to, height, hard) {
  const dx = to.x - p.x, dy = to.y - p.y, dz = to.z - p.z, far = Math.hypot(dx, dy, dz);
  const n = far > 0.8 || far < R * 0.5 ? 1 : Math.ceil(far / (R * 0.5)) + 1;
  let met = false;
  for (let i = 0; i < n; i++) {
    // From wherever it was pushed to, on toward the hand: never far enough in one go to be through a wall.
    const x = to.x - p.x, y = to.y - p.y, z = to.z - p.z, left = Math.hypot(x, y, z), f = n === 1 ? 1 : Math.min(1, (R * 0.5) / (left || 1));
    p.x += x * f; p.y += y * f; p.z += z * f;
    for (let k = 0; hard && k < 3; k++) {
      const t = hard.touch(p.x, p.y, p.z, R);
      if (!t) break;
      p.x += t.x * t.depth; p.y += t.y * t.depth; p.z += t.z * t.depth;
      met = true;
    }
    const g = height(p.x, p.z) + R;
    if (p.y < g) { p.y = g; met = true; }
  }
  return met && Math.hypot(to.x - p.x, to.y - p.y, to.z - p.z) > R * 0.25;
}

/** How fast a hand was going as it let go: the best straight line through the last few places it was, at its fastest.
 * `track`: [t (ms), x, y, z] rows, oldest first. */
export function release(track) {
  let best = null, most = -1;
  for (let end = track.length; end >= 4 && end > track.length - 5; end--) {
    const rows = track.slice(Math.max(0, end - 5), end), n = rows.length;
    const mean = [0, 1, 2, 3].map((k) => rows.reduce((s, r) => s + r[k], 0) / n);
    let tt = 0;
    const v = [0, 0, 0];
    for (const r of rows) {
      const t = (r[0] - mean[0]) / 1000;
      tt += t * t;
      for (let k = 0; k < 3; k++) v[k] += t * (r[k + 1] - mean[k + 1]);
    }
    if (tt < 1e-6) continue;
    const u = v.map((x) => x / tt), s = Math.hypot(...u);
    if (s > most) { most = s; best = u; }
  }
  return best ?? [0, 0, 0];
}
