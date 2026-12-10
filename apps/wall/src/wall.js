// The wall, built where OpenStreetMap maps it. One stretch is built in full (parapets, notches, loopholes, steps,
// towers); the other 20 km are plain, for the skyline. Sizes: assets-src/wall/spec.md.
import { Mesh, VertexData } from '@babylonjs/core';

export const SIZE = {
  walk: 3.5,        // clear width between the parapets
  thick: 0.42,      // parapet thickness
  rise: 5.2,        // walkway above the ridge
  batter: 0.1,      // how far the faces lean out, per metre down
  sill: 0.92,       // a notch's sill above the walkway
  top: 1.75,        // a merlon's top
  bay: 2.4, notch: 0.5,
  loop: { w: 0.2, lo: 1.02, hi: 1.34 },
  step: 0.2,        // a stair's riser
  tower: { half: 4.6, height: 4.6, t: 1.1 },
};
const TILE_U = 6.16, TILE_V = 3.52;
/** A repeatable 0..1 number for a place on the wall. */
const hash = (...k) => { let h = 2166136261; for (const x of k) h = Math.imul(h ^ Math.round(x * 97), 16777619); h ^= h >>> 13; h = Math.imul(h, 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Staining over metres, so the brick tile doesn't read as a tile: weathered, sooted and sun-bleached stretches. */
const stain = (x, y, z) => {
  const w = Math.sin(x * 0.31 + Math.sin(z * 0.23) * 1.7) + Math.sin(z * 0.37 + y * 0.6) + Math.sin((x + z) * 1.1 + y * 1.9) * 0.6;
  const v = 0.9 + w * 0.075, warm = Math.sin(x * 0.17 - z * 0.21 + y * 0.3) * 0.035;
  return [v + warm, v, v - warm, 1];
};

/** Geometry collector: flat-shaded quads, brick UVs in metres. */
class Build {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  /** Corners a b c d round the quad, facing `n`; uv as four [u, v] in metres. */
  quad(a, b, c, d, n, uv) {
    const k = this.p.length / 3;
    for (const v of [a, b, c, d]) { this.p.push(...v); this.n.push(...n); this.c.push(...stain(...v)); }
    for (const [x, y] of uv) this.u.push(x / TILE_U, y / TILE_V);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  mesh(name, scene, material) {
    if (!this.i.length) return null;
    const data = new VertexData();
    data.positions = this.p; data.normals = this.n; data.uvs = this.u; data.colors = this.c; data.indices = this.i;
    const m = new Mesh(name, scene);
    data.applyToMesh(m);
    m.material = material; m.isPickable = false; m.freezeWorldMatrix();
    return m;
  }
}

/**
 * A wall that stands along `frame(s, h, off)` -> [x, y, z], `t` thick, made of segments
 * { s0, s1, solid: [[lo, hi], ...] } (heights; each may be [lo0, hi0, lo1, hi1] to slope along the segment).
 */
function stand(b, frame, t, segments) {
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  const neg = (v) => v.map((x) => -x);
  for (const { s0, s1, solid, ends = true, arc } of segments) {
    for (const iv of solid) {
      const [l0, h0, l1, h1] = iv.length === 4 ? iv : [iv[0], iv[1], iv[0], iv[1]];
      const at = (s, h, o) => frame(s, h, o * t / 2);
      const side = unit(sub(at(s0, l0, 1), at(s0, l0, -1))), along = unit(sub(at(s1, l1, 0), at(s0, l0, 0)));
      for (const o of [1, -1]) {
        b.quad(at(s0, l0, o), at(s1, l1, o), at(s1, h1, o), at(s0, h0, o), o > 0 ? side : neg(side), [[s0, l0], [s1, l1], [s1, h1], [s0, h0]]);
      }
      b.quad(at(s0, h0, 1), at(s1, h1, 1), at(s1, h1, -1), at(s0, h0, -1), [0, 1, 0], [[s0, 0], [s1, 0], [s1, t], [s0, t]]);
      // Underneath: under an arch, the bricks run through the wall and their courses round the curve.
      const under = unit([along[0] * along[1], along[1] * along[1] - 1, along[2] * along[1]]);
      b.quad(at(s0, l0, 1), at(s1, l1, 1), at(s1, l1, -1), at(s0, l0, -1), under, arc && iv.length === 4 ? [[0, arc[0]], [0, arc[1]], [t, arc[1]], [t, arc[0]]] : [[s0, 0], [s1, 0], [s1, t], [s0, t]]);
      if (ends) {
        b.quad(at(s0, l0, 1), at(s0, l0, -1), at(s0, h0, -1), at(s0, h0, 1), neg(along), [[0, l0], [t, l0], [t, h0], [0, h0]]);
        b.quad(at(s1, l1, 1), at(s1, l1, -1), at(s1, h1, -1), at(s1, h1, 1), along, [[0, l1], [t, l1], [t, h1], [0, h1]]);
      }
    }
  }
}

/** Segments of a wall `w` long and `h` tall (its foot at `lo`), with arched openings { x, w, lo, hi } in it. */
function pierced(w, lo, h, holes) {
  const out = [];
  let x = 0;
  for (const q of [...holes].sort((m, n) => m.x - n.x)) {
    const a = q.x - q.w / 2, r = q.w / 2, spring = q.hi - r, N = 10;
    out.push({ s0: x, s1: a, solid: [[lo, h]] });
    for (let k = 0; k < N; k++) {
      const a0 = Math.PI * k / N, a1 = Math.PI * (k + 1) / N, u0 = -Math.cos(a0), u1 = -Math.cos(a1);
      const y0 = spring + r * Math.sin(a0), y1 = spring + r * Math.sin(a1);
      out.push({ s0: q.x + u0 * r, s1: q.x + u1 * r, ends: false, arc: [a0 * r, a1 * r], solid: [...(q.lo > lo + 0.01 ? [[lo, q.lo]] : []), [y0, h, y1, h]] });
    }
    x = q.x + r;
  }
  out.push({ s0: x, s1: w, solid: [[lo, h]] });
  return out;
}

function smooth(values, sigma) {
  const r = Math.ceil(sigma * 2.5), k = [];
  for (let i = -r; i <= r; i++) k.push(Math.exp(-i * i / (2 * sigma * sigma)));
  return values.map((_, i) => {
    let sum = 0, w = 0;
    for (let j = -r; j <= r; j++) { const q = i + j; if (q < 0 || q >= values.length) continue; sum += values[q] * k[j + r]; w += k[j + r]; }
    return sum / w;
  });
}

/** The wall's line every `step` metres, eased round OSM's corners. `ground(x, z)` is the terrain. */
export function createPath(points, ground, { step = 0.5, towers = [], rise = SIZE.rise } = {}) {
  let xs = [], zs = [], carry = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i], len = Math.hypot(bx - ax, bz - az);
    let d = carry;
    for (; d < len; d += step) { xs.push(ax + (bx - ax) * d / len); zs.push(az + (bz - az) * d / len); }
    carry = d - len;
  }
  xs = smooth(xs, 3 / step); zs = smooth(zs, 3 / step);
  const foot = smooth(xs.map((x, i) => ground(x, zs[i])), 10 / step);
  let ys = foot.map((y) => y + rise);
  // A tower's floor is level, and the walkway meets it.
  const near = (t) => { let best = 0, bd = Infinity; xs.forEach((x, i) => { const d = (x - t.x) ** 2 + (zs[i] - t.z) ** 2; if (d < bd) { bd = d; best = i; } }); return bd < 400 ? best : -1; };
  const placed = towers.map((t) => ({ ...t, i: near(t) })).filter((t) => t.i > 0);
  for (const t of placed) {
    t.s = t.i * step; t.level = ys[t.i];
    const flat = 5.2 / step, ease = 14 / step;
    ys = ys.map((y, i) => {
      const d = Math.abs(i - t.i);
      if (d >= flat + ease) return y;
      const k = d <= flat ? 1 : 1 - (d - flat) / ease;
      return y + (t.level - y) * k * k * (3 - 2 * k);
    });
  }
  const last = xs.length - 1;
  function at(s) {
    const q = Math.max(0, Math.min(last - 1e-6, s / step)), i = Math.floor(q), f = q - i;
    const a = Math.max(0, i - 1), b = Math.min(last, i + 2), tx = xs[b] - xs[a], tz = zs[b] - zs[a], l = Math.hypot(tx, tz) || 1;
    const mix = (v) => v[i] + (v[i + 1] - v[i]) * f;
    return { x: mix(xs), z: mix(zs), y: mix(ys), foot: mix(foot), tx: tx / l, tz: tz / l, slope: (ys[b] - ys[a]) / ((b - a) * step) };
  }
  /** Where (x, z) is along the wall and how far to its side, near `from` if given. */
  function locate(x, z, from = null) {
    let best = 0, bd = Infinity;
    const lo = from === null ? 0 : Math.max(0, Math.floor((from - 8) / step)), hi = from === null ? last : Math.min(last, Math.ceil((from + 8) / step));
    for (let i = lo; i <= hi; i++) { const d = (x - xs[i]) ** 2 + (z - zs[i]) ** 2; if (d < bd) { bd = d; best = i; } }
    const p = at(best * step), along = (x - p.x) * p.tx + (z - p.z) * p.tz, s = best * step + along, q = at(s);
    return { s, off: (x - q.x) * q.tz - (z - q.z) * q.tx };
  }
  return { at, locate, length: last * step, towers: placed, xs, zs, foot, step };
}

/** The stretch of `path` from `from` to `to`, in full. Returns { meshes, floors }. */
export function buildWall(scene, path, from, to, { brick, floor }) {
  const S = SIZE, half = S.walk / 2, meshes = [], floors = [];
  const towers = path.towers.filter((t) => /敌台|楼/.test(t.name ?? '') && t.s > from + 8 && t.s < to - 8);
  const side = (s, off, y) => { const p = path.at(s); return [p.x + p.tz * off, y, p.z - p.tx * off]; };
  const CHUNK = 36;
  for (let c0 = from; c0 < to; c0 += CHUNK) {
    const c1 = Math.min(to, c0 + CHUNK), b = new Build(), fl = new Build(), ramp = new Build();
    for (let s = c0; s < c1 - 1e-6; s += 1) {
      const e = Math.min(c1, s + 1), p = path.at(s), q = path.at(e);
      for (const o of [1, -1]) {
        // The face: leans out to 3 m below the ridge, so no gap shows on a steep hillside.
        const n = [p.tz * o, 0.1, -p.tx * o], out = half + S.thick;
        const lowP = p.foot - 3, lowQ = q.foot - 3, bp = out + (p.y - lowP) * S.batter, bq = out + (q.y - lowQ) * S.batter;
        b.quad(side(s, o * bp, lowP), side(e, o * bq, lowQ), side(e, o * out, q.y), side(s, o * out, p.y), n, [[s, lowP - p.y], [e, lowQ - q.y], [e, 0], [s, 0]]);
        // The string course under the parapet: two courses standing out.
        const so = out + 0.07;
        b.quad(side(s, o * so, p.y - 0.22), side(e, o * so, q.y - 0.22), side(e, o * so, q.y), side(s, o * so, p.y), [p.tz * o, 0, -p.tx * o], [[s, 0], [e, 0], [e, 0.22], [s, 0.22]]);
        b.quad(side(s, o * so, p.y), side(e, o * so, q.y), side(e, o * out, q.y), side(s, o * out, p.y), [0, 1, 0], [[s, 0], [e, 0], [e, 0.07], [s, 0.07]]);
        b.quad(side(s, o * so, p.y - 0.22), side(e, o * so, q.y - 0.22), side(e, o * out, q.y - 0.22), side(s, o * out, p.y - 0.22), [0, -1, 0], [[s, 0], [e, 0], [e, 0.07], [s, 0.07]]);
      }
      // What teleport and the thumbstick stand on: the slope, without its steps.
      // It stops at a tower's face: inside, the floor is the tower's own.
      const t = towers.find((t) => e > t.s - S.tower.half && s < t.s + S.tower.half);
      for (const [a, z] of t ? [[s, t.s - S.tower.half], [t.s + S.tower.half, e]] : [[s, e]]) {
        if (z - a < 1e-6) continue;
        const ya = path.at(a).y + 0.02, yz = path.at(z).y + 0.02, w = half - 0.25;
        ramp.quad(side(a, -w, ya), side(a, w, ya), side(z, w, yz), side(z, -w, yz), [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
    }
    // The walkway: paving on the gentle slopes, steps on the steep ones.
    let s = c0;
    while (s < c1 - 1e-6) {
      const p = path.at(s), steep = Math.abs(p.slope) > 0.2, run = steep ? Math.max(0.22, S.step / Math.abs(p.slope)) : 0.75;
      const e = Math.min(c1, s + run), q = path.at(e), y = (p.y + q.y) / 2;
      const ya = steep ? y : p.y, yb = steep ? y : q.y;
      fl.quad(side(s, -half, ya), side(e, -half, yb), side(e, half, yb), side(s, half, ya), [0, 1, 0], [[0, s], [0, e], [S.walk, e], [S.walk, s]]);
      if (steep) {
        const r = path.at(e + run), next = (q.y + r.y) / 2, up = next > y ? -1 : 1;
        b.quad(side(e, -half, y), side(e, half, y), side(e, half, next), side(e, -half, next), [q.tx * up, 0, q.tz * up], [[0, 0], [S.walk, 0], [S.walk, 0.22], [0, 0.22]].map(([u, v]) => [u + Math.floor(hash(e, 1) * 16) * 0.385, v + Math.floor(hash(e, 2) * 32) * 0.11]));
      }
      s = e;
    }
    // Parapets: a notch, then a merlon with its loophole; courses follow the slope.
    for (const o of [1, -1]) {
      const frame = (d, h, off) => side(d, o * (half + S.thick / 2) + off, path.at(d).y + h);
      for (let d = c0; d < c1 - 1e-6; d += S.bay) {
        const e = Math.min(c1, d + S.bay), t = towers.find((t) => e > t.s - S.tower.half && d < t.s + S.tower.half);
        if (t) {
          // Up to the tower's face, plain.
          for (const [a, z] of [[d, t.s - S.tower.half], [t.s + S.tower.half, e]]) if (z - a > 0.02) stand(b, frame, S.thick, [{ s0: a, s1: z, solid: [[0, S.top]] }]);
          continue;
        }
        const m0 = d + S.notch, mid = (m0 + e) / 2, L = S.loop;
        const segs = [{ s0: d, s1: m0, solid: [[0, S.sill]] }];
        // Most merlons have lost courses, some nearly all of them: their tops end in broken brick steps.
        const luck = hash(d, o), whole = luck > 0.45 && e - m0 > 0.8, course = 0.11, COLS = 5;
        if (whole) segs.push(
          { s0: m0, s1: mid - L.w / 2, solid: [[0, S.top]] },
          { s0: mid - L.w / 2, s1: mid + L.w / 2, solid: [[0, L.lo], [L.hi, S.top]] },
          { s0: mid + L.w / 2, s1: e, solid: [[0, S.top]] });
        else for (let k = 0; k < COLS; k++) {
          const lost = luck < 0.1 ? 6 + Math.floor(hash(d, o, k) * 4) : Math.floor(hash(d, o, k) * (luck < 0.25 ? 6 : 3));
          segs.push({ s0: m0 + (e - m0) * k / COLS, s1: m0 + (e - m0) * (k + 1) / COLS, solid: [[0, S.top - lost * course]] });
        }
        stand(b, frame, S.thick, segs);
        // The coping, a course wider than the merlon.
        if (whole) stand(b, frame, S.thick + 0.08, [{ s0: m0 - 0.03, s1: e + 0.03, solid: [[S.top, S.top + 0.1]] }]);
        // Fallen bricks along the parapet's foot.
        for (let k = 0; k < (whole ? 1 : 5); k++) {
          const r = (j) => hash(d, o, k, j), x = d + r(1) * S.bay, v = o * (half - 0.12 - r(2) ** 2 * 0.75), turn = r(3) * 3, f = path.at(x);
          const lie = (u, h, w) => side(x + u * Math.cos(turn) - w * Math.sin(turn), v + u * Math.sin(turn) + w * Math.cos(turn), f.y + h + (r(4) - 0.5) * 0.05);
          stand(b, (u, h, w) => lie(u, h, w), 0.17, [{ s0: -0.18 * (0.5 + r(5) * 0.5), s1: 0.18, solid: [[-0.02, 0.06 + r(6) * 0.05]] }]);
        }
      }
    }
    for (const [build, name, mat] of [[b, 'wall', brick], [fl, 'walkway', floor]]) { const m = build.mesh(`${name}-${c0}`, scene, mat); if (m) meshes.push(m); }
    const f = ramp.mesh(`floor-${c0}`, scene, null);
    if (f) { f.visibility = 0; f.isPickable = true; floors.push(f); }
  }
  for (const t of towers) {
    meshes.push(buildTower(scene, path, t, brick));
    const f = towerFloor(scene, path, t);
    f.visibility = 0; f.isPickable = true; floors.push(f);
  }
  return { meshes, floors };
}

/** A hollow watchtower across the wall: door to door along the walkway, three windows a side, a crenellated roof. */
function buildTower(scene, path, t, brick) {
  const b = new Build(), T = SIZE.tower, p = path.at(t.s), w = T.half * 2, base = p.foot - 4 - t.level;
  // u along the wall, v across it.
  const put = (u, v, h) => [p.x + p.tx * u + p.tz * v, t.level + h, p.z + p.tz * u - p.tx * v];
  const windows = (xs) => xs.map((x) => ({ x, w: 0.75, lo: 1.0, hi: 2.4 }));
  for (const o of [1, -1]) {
    // Faces across the walkway have the door; those along it, the windows.
    stand(b, (s, h, off) => put(o * (T.half - T.t / 2) + off, s - T.half, h), T.t, pierced(w, base, T.height, [...windows([1.9, w - 1.9]), { x: T.half, w: 1.15, lo: 0, hi: 2.15 }]));
    stand(b, (s, h, off) => put(s - T.half + T.t, o * (T.half - T.t / 2) + off, h), T.t, pierced(w - 2 * T.t, base, T.height, windows([1.3, T.half - T.t, w - 2 * T.t - 1.3])));
    // Two pier walls inside make three vaulted aisles.
    stand(b, (s, h, off) => put(s - T.half + T.t, o * 1.35 + off, h), 0.9, pierced(w - 2 * T.t, 0, 3.4, [1.6, w - 2 * T.t - 1.6].map((x) => ({ x, w: 1.1, lo: 0, hi: 2.2 }))));
    // The roof's parapet.
    for (let x = 0; x < w - 0.5; x += 1.55) {
      const seg = [{ s0: x, s1: Math.min(w, x + 1.1), solid: [[T.height, T.height + 1.5]] }, { s0: Math.min(w, x + 1.1), s1: Math.min(w, x + 1.55), solid: [[T.height, T.height + 0.75]] }];
      stand(b, (s, h, off) => put(o * (T.half - 0.2) + off, s - T.half, h), 0.4, seg);
      stand(b, (s, h, off) => put(s - T.half, o * (T.half - 0.2) + off, h), 0.4, seg);
    }
  }
  const slab = (h, n, r) => b.quad(put(-r, -r, h), put(r, -r, h), put(r, r, h), put(-r, r, h), n, [[0, 0], [2 * r, 0], [2 * r, 2 * r], [0, 2 * r]]);
  slab(3.4, [0, -1, 0], T.half - 0.2); slab(T.height, [0, 1, 0], T.half - 0.1); slab(0.015, [0, 1, 0], T.half - 0.1);
  return b.mesh(`tower-${t.id}`, scene, brick);
}

/** Where you can stand in a tower: through the doors, down the three aisles and through the openings between them. */
function towerFloor(scene, path, t) {
  const b = new Build(), p = path.at(t.s), h = t.level + 0.02, end = SIZE.tower.half;
  const put = (u, v) => [p.x + p.tx * u + p.tz * v, h, p.z + p.tz * u - p.tx * v];
  const area = (u0, u1, v0, v1) => b.quad(put(u0, v0), put(u0, v1), put(u1, v1), put(u1, v0), [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  area(-end - 0.05, end + 0.05, -0.38, 0.38);
  area(-3.25, 3.25, -0.65, 0.65);
  for (const o of [1, -1]) {
    area(-3.25, 3.25, ...[o * 2.05, o * 3.25].sort((m, n) => m - n));
    for (const u of [-1.9, 1.9]) area(u - 0.35, u + 0.35, ...[o * 0.6, o * 2.1].sort((m, n) => m - n));
  }
  return b.mesh(`tower-floor-${t.id}`, scene, null);
}

/** The rest of the mapped wall, plain: a battered body with a solid parapet line, and tower blocks. */
export function buildSkyline(scene, walls, towers, ground, skip, material) {
  const b = new Build();
  for (const w of walls) {
    if (w.points.length < 2) continue;
    const path = createPath(w.points, ground, { step: 4 });
    for (let s = 0; s + 4 <= path.length; s += 4) {
      const p = path.at(s), q = path.at(s + 4);
      if (skip(p.x, p.z) && skip(q.x, q.z)) continue;
      const at = (a, off, y) => [a.x + a.tz * off, y, a.z - a.tx * off];
      for (const o of [1, -1]) {
        b.quad(at(p, o * 3, p.foot - 3), at(q, o * 3, q.foot - 3), at(q, o * 2.15, q.y + 1.5), at(p, o * 2.15, p.y + 1.5), [p.tz * o, 0.1, -p.tx * o], [[s, -8], [s + 4, -8], [s + 4, 1.5], [s, 1.5]]);
        b.quad(at(p, o * 1.75, p.y), at(q, o * 1.75, q.y), at(q, o * 2.15, q.y + 1.5), at(p, o * 2.15, p.y + 1.5), [-p.tz * o, 0, p.tx * o], [[s, 0], [s + 4, 0], [s + 4, 1.5], [s, 1.5]]);
      }
      b.quad(at(p, -1.75, p.y), at(q, -1.75, q.y), at(q, 1.75, q.y), at(p, 1.75, p.y), [0, 1, 0], [[0, s], [0, s + 4], [3.5, s + 4], [3.5, s]]);
    }
  }
  for (const t of towers) {
    if (skip(t.x, t.z)) continue;
    const y0 = ground(t.x, t.z) - 4, y1 = y0 + (/马面/.test(t.name ?? '') ? 10.5 : 15), r = 4.6;
    const c = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([x, z]) => [t.x + x, t.z + z]);
    for (let k = 0; k < 4; k++) {
      const [a, d] = [c[k], c[(k + 1) % 4]], n = [(a[0] + d[0]) / 2 - t.x, 0, (a[1] + d[1]) / 2 - t.z].map((v) => v / r);
      b.quad([a[0], y0, a[1]], [d[0], y0, d[1]], [d[0], y1, d[1]], [a[0], y1, a[1]], n, [[0, 0], [9.2, 0], [9.2, y1 - y0], [0, y1 - y0]]);
    }
    b.quad(...c.map(([x, z]) => [x, y1, z]), [0, 1, 0], [[0, 0], [9.2, 0], [9.2, 9.2], [0, 9.2]]);
  }
  return b.mesh('skyline-wall', scene, material);
}
