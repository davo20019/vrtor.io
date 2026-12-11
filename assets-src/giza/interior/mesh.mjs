// Geometry for the inside of the Great Pyramid: buffers of vertices with everything the stone shader reads (normal,
// tangent, uv, the stone's colour), blocks of masonry with real joints round them, and rough rock from a distance
// field. Used by build.mjs, offline; the browser only loads the result.
import { add, cross, dot, fbm, hash, len, mul, noise2, norm, sub } from '../../../apps/giza/src/geom.js';

export { add, cross, dot, fbm, hash, len, mul, noise2, norm, sub };
export const UP = [0, 1, 0];
export const E = [1, 0, 0];
export const N = [0, 0, 1];
export const neg = (a) => mul(a, -1);
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** A colour from an sRGB triple, as light (linear). */
export const srgb = (r, g, b) => [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));

export class Buf {
  constructor() {
    this.p = [];
    this.n = [];
    this.t = []; // tangent x, y, z and the sign of the bitangent
    this.uv = [];
    this.c = []; // stone colour (linear), and how far it is flaked and stained
    this.e = []; // a lamp's own glow
    this.lit = new Map(); // vertices lit as at another place (grid)
    this.i = [];
  }

  get count() {
    return this.p.length / 3;
  }

  get tris() {
    return this.i.length / 3;
  }

  v(p, n, T, B, uv, c, e = 0) {
    const s = dot(cross(n, T), B) < 0 ? -1 : 1;
    this.p.push(p[0], p[1], p[2]);
    this.n.push(n[0], n[1], n[2]);
    this.t.push(T[0], T[1], T[2], s);
    this.uv.push(uv[0], uv[1]);
    this.c.push(c[0], c[1], c[2], c[3] ?? 0);
    this.e.push(e);
    return this.count - 1;
  }

  P(i) {
    return [this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]];
  }

  Nn(i) {
    return [this.n[i * 3], this.n[i * 3 + 1], this.n[i * 3 + 2]];
  }

  /** A triangle, turned to face the way its vertices' normals point (Babylon's left-handed winding). */
  tri(a, b, c) {
    if (a === b || b === c || a === c) return;
    const A = this.P(a), x = cross(sub(this.P(b), A), sub(this.P(c), A));
    if (len(x) < 1e-9) return;
    const n = add(add(this.Nn(a), this.Nn(b)), this.Nn(c));
    if (dot(x, n) < 0) this.i.push(a, b, c);
    else this.i.push(a, c, b);
  }

  /** Vertices a, b, c, d in order round a quad. */
  quad(a, b, c, d) {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }

  /** A flat quad of four points facing n, its texture laid along T and B at `tile` metres a repeat. */
  flat(pts, n, T, B, tile, col, e = 0) {
    const ids = pts.map((p) => this.v(p, n, T, B, [dot(p, T) / tile, dot(p, B) / tile], typeof col === 'function' ? col(p) : col, e));
    this.quad(...ids);
  }
}

/** A frame for a flat face: P(u, v, w) = O + U u + V v + N w, N towards the viewer. */
export function frame(O, U, V, Nn) {
  return { O, U, V, N: Nn, P: (u, v, w = 0) => [0, 1, 2].map((k) => O[k] + U[k] * u + V[k] * v + Nn[k] * w) };
}

/**
 * A grid of vertices over a face, joined smoothly: at(i, j) gives { u, v, w, c }. The normals come from the grid's own
 * shape, so bevels and bulges shade as they should.
 */
export function grid(buf, F, nu, nv, at, uvOf) {
  const q = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) q.push(at(i, j));
  const P = q.map((a) => F.P(a.u, a.v, a.w));
  const nn = q.map(() => [0, 0, 0]);
  const acc = (a, b, c) => {
    let x = cross(sub(P[b], P[a]), sub(P[c], P[a]));
    if (dot(x, F.N) < 0) x = neg(x);
    for (const k of [a, b, c]) nn[k] = add(nn[k], x);
  };
  for (let j = 0; j < nv - 1; j++) {
    for (let i = 0; i < nu - 1; i++) {
      const a = j * nu + i;
      acc(a, a + 1, a + nu + 1);
      acc(a, a + nu + 1, a + nu);
    }
  }
  const ids = q.map((a, k) => {
    const n = len(nn[k]) > 1e-9 ? norm(nn[k]) : F.N;
    const { uv, T, B } = uvOf(a.u, a.v, a.w);
    const id = buf.v(P[k], n, T, B, uv, a.c);
    if (a.lit) buf.lit.set(id, F.P(a.lit[0], a.lit[1], a.w));
    return id;
  });
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
    const a = j * nu + i;
    buf.quad(ids[a], ids[a + 1], ids[a + nu + 1], ids[a + nu]);
  }
}

/**
 * The texture for one block: its own piece of the scan, turned end for end on half the blocks, so that no two
 * neighbours match and the repeat doesn't show.
 */
export function blockUv(F, tile, id, seed) {
  const a = hash(id, 11, seed), b = hash(id, 12, seed);
  const s = hash(id, 13, seed) < 0.5 ? 1 : -1, t = hash(id, 14, seed) < 0.5 ? 1 : -1;
  const T = mul(F.U, s), B = mul(F.V, t);
  return (u, v) => ({ uv: [(s * u) / tile + a, (t * v) / tile + b], T, B });
}

/**
 * One block of stone: a slightly uneven face within a worn edge that falls back into the joint. r: { u0, u1, v0, v1 }
 * with l, r, b, t naming each edge: 'joint' (a dark joint, the default), 'arris' (a worn corner, not dark) or false
 * (runs on flush). st: cell (m between vertices), bevel (the worn edge's width), depth (how far the joint falls back),
 * jut (how far blocks stand proud of each other), warp (unevenness), chip (how far corners are knocked off), tile,
 * col(p, u, v) the stone's colour, vary (block to block), dark (the joint's shade), seed.
 */
export function block(buf, F, r, st, id) {
  const { cell = 0.5, bevel = 0.015, depth = 0.006, jut = 0.004, warp = 0.002, chip = 0, tile = 2, col, vary = 0.1, dark = 0.4, seed = 1, warpScale = 0.7 } = st;
  const w = r.u1 - r.u0, h = r.v1 - r.v0;
  if (w < 0.02 || h < 0.02) return;
  const off = jut * (hash(id, 1, seed) - 0.5);
  const tone = 1 + vary * 2 * (hash(id, 2, seed) - 0.5), warm = 1 + vary * 0.4 * (hash(id, 3, seed) - 0.5);
  const edge = (k) => (r[k] === undefined ? 'joint' : r[k]);
  const line = (a, b, e0, e1) => {
    const bw = Math.min(bevel, (b - a) * 0.25);
    const x0 = a + (e0 ? bw : 0), x1 = b - (e1 ? bw : 0);
    const n = Math.max(1, Math.round((x1 - x0) / cell));
    const out = [];
    if (e0) out.push({ x: a, edge: e0 });
    for (let i = 0; i <= n; i++) out.push({ x: x0 + ((x1 - x0) * i) / n, ring: i === 0 && e0 ? 1 : i === n && e1 ? -1 : 0, flush: (i === 0 && !e0) || (i === n && !e1) });
    if (e1) out.push({ x: b, edge: e1 });
    return out;
  };
  const us = line(r.u0, r.u1, edge('l'), edge('r')), vs = line(r.v0, r.v1, edge('b'), edge('t'));
  const uvOf = blockUv(F, tile, id, seed);
  grid(buf, F, us.length, vs.length, (i, j) => {
    const a = us[i], b = vs[j];
    let u = a.x, v = b.x;
    const e = a.edge || b.edge;
    let z;
    if (e) z = -depth;
    else {
      z = off + (a.flush || b.flush ? 0 : warp * 2 * (fbm(u + id * 3.1, v, warpScale, seed) - 0.5));
      if (chip && (a.ring || b.ring)) {
        // The worn edge wanders; here and there a piece has gone, more often at the corners.
        const k = chip * (a.ring && b.ring ? 1.6 : 1) * Math.max(0, noise2(u * 1.7 + id * 7.3, v * 1.7, 0.45, seed + 5) - 0.45) * 2;
        if (a.ring) u += a.ring * k;
        if (b.ring) v += b.ring * k;
        z -= k * 0.35;
      }
    }
    const p = F.P(u, v, z);
    const c = col(p, u, v);
    // A vertex run on behind the next wall is lit as the visible stone beside it.
    const inU = r.lit ? clamp(u, r.lit[0], r.lit[1]) : u, inV = r.lit ? clamp(v, r.lit[2], r.lit[3]) : v;
    const isJoint = a.edge === 'joint' || b.edge === 'joint';
    const k = tone * (isJoint ? dark : e === 'arris' ? 0.9 : 1);
    return { u, v, w: z, c: [c[0] * k * warm, c[1] * k, (c[2] * k) / warm, isJoint ? 0 : c[3] ?? 0], lit: inU !== u || inV !== v ? [inU, inV] : null };
  }, uvOf);
}

/** A rectangle less some holes, as rectangles that remember which of their edges are the block's and which a hole's. */
export function minus(r, holes) {
  const hs = holes
    .map((h) => ({ u0: Math.max(r.u0, h.u0), u1: Math.min(r.u1, h.u1), v0: Math.max(r.v0, h.v0), v1: Math.min(r.v1, h.v1) }))
    .filter((h) => h.u1 > h.u0 + 1e-4 && h.v1 > h.v0 + 1e-4);
  if (!hs.length) return [r];
  const us = [...new Set([r.u0, r.u1, ...hs.flatMap((h) => [h.u0, h.u1])])].sort((a, b) => a - b);
  const out = [];
  const inHole = (u, v) => hs.some((h) => u > h.u0 && u < h.u1 && v > h.v0 && v < h.v1);
  for (let i = 0; i < us.length - 1; i++) {
    const a = us[i], b = us[i + 1], m = (a + b) / 2;
    const cuts = hs.filter((h) => h.u0 <= m && h.u1 >= m).sort((p, q) => p.v0 - q.v0);
    const push = (v0, v1, bh, th) => {
      const vm = (v0 + v1) / 2;
      const side = (u, own, key) => (Math.abs(u - own) < 1e-6 ? (r[key] === undefined ? 'joint' : r[key]) : inHole(u + (key === 'l' ? -1e-3 : 1e-3), vm) ? 'arris' : false);
      out.push({ u0: a, u1: b, v0, v1, l: side(a, r.u0, 'l'), r: side(b, r.u1, 'r'), b: bh ? 'arris' : r.b, t: th ? 'arris' : r.t });
    };
    let v = r.v0, fromHole = false;
    for (const h of cuts) {
      if (h.v0 > v + 1e-4) push(v, h.v0, fromHole, true);
      v = Math.max(v, h.v1);
      fromHole = true;
    }
    if (r.v1 > v + 1e-4) push(v, r.v1, fromHole, false);
  }
  return out;
}

let nextId = 1;

/**
 * A face of one or more courses of blocks: `levels` the courses' heights, joints(c) the places of their upright joints.
 * Its outer edges run on a little behind whatever it meets, so no gap shows in a corner; st.outer 'v' does that only
 * above and below, 'none' not at all (a face whose edges are corners you can see).
 */
export function courses(buf, F, u0, u1, levels, joints, st, holes = []) {
  for (let c = 0; c < levels.length - 1; c++) {
    const us = [u0, ...joints(c).filter((u) => u > u0 + 0.05 && u < u1 - 0.05).sort((a, b) => a - b), u1];
    for (let i = 0; i < us.length - 1; i++) {
      const id = nextId++;
      const s = typeof st === 'function' ? st(c, (us[i] + us[i + 1]) / 2, us[i], us[i + 1]) : st;
      const r0 = { u0: us[i], u1: us[i + 1], v0: levels[c], v1: levels[c + 1], ...(s.edges?.(c, i, us.length - 1) ?? {}) };
      const outer = s.outer ?? 'all', ext = 0.025 + (s.jut ?? 0) + (s.depth ?? 0);
      const on = (key, at, d, yes) => { if (yes && r0[key] === undefined) { r0[key] = false; r0[at] += d; } };
      if (outer !== 'none') {
        on('b', 'v0', -ext, c === 0);
        on('t', 'v1', ext, c === levels.length - 2);
        on('l', 'u0', -ext, i === 0 && outer === 'all');
        on('r', 'u1', ext, i === us.length - 2 && outer === 'all');
      }
      const m = 0.03, lit = [u0 + m, u1 - m, levels[0] + m, levels.at(-1) - m];
      for (const r of minus(r0, holes)) block(buf, F, { ...r, lit }, s, id);
    }
  }
}

/** Joints along a run, blocks between `lo` and `hi` long. */
export function runJoints(u0, u1, lo, hi, seed) {
  const out = [];
  let u = u0 + (0.35 + 0.65 * hash(seed, 0)) * lo, k = 1;
  while (u < u1 - lo * 0.4) {
    out.push(u);
    u += lerp(lo, hi, hash(seed, k++));
  }
  return out;
}

/** A tube of `sides` round a path of points: handrails, posts, cables. */
export function tube(buf, path, r, sides, col, { tile = 1, e = 0, caps = true, flatten = 1 } = {}) {
  const rings = path.map((p, i) => {
    const t = norm(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]));
    const ref = Math.abs(t[1]) > 0.95 ? E : UP;
    const a = norm(cross(ref, t)), b = norm(cross(t, a));
    return { p, t, a, b };
  });
  let s = 0;
  let prev = null;
  rings.forEach((g, i) => {
    if (i) s += len(sub(g.p, rings[i - 1].p));
    const ids = [];
    for (let k = 0; k <= sides; k++) {
      const an = (k / sides) * Math.PI * 2;
      const d = add(mul(g.a, Math.cos(an)), mul(g.b, Math.sin(an) * flatten));
      const n = norm(add(mul(g.a, Math.cos(an)), mul(g.b, Math.sin(an) / flatten)));
      const p = add(g.p, mul(d, r));
      const B = g.t, T = norm(cross(n, B));
      ids.push(buf.v(p, n, T, B, [((k / sides) * 2 * Math.PI * r) / tile, s / tile], col, e));
    }
    if (prev) for (let k = 0; k < sides; k++) buf.quad(prev[k], prev[k + 1], ids[k + 1], ids[k]);
    prev = ids;
  });
  if (caps) {
    for (const [g, dir] of [[rings[0], -1], [rings.at(-1), 1]]) {
      const n = mul(g.t, dir);
      const c = buf.v(g.p, n, g.a, g.b, [0, 0], col, e);
      const ids = [];
      for (let k = 0; k <= sides; k++) {
        const an = (k / sides) * Math.PI * 2;
        ids.push(buf.v(add(g.p, mul(add(mul(g.a, Math.cos(an)), mul(g.b, Math.sin(an) * flatten)), r)), n, g.a, g.b, [Math.cos(an) * r, Math.sin(an) * r], col, e));
      }
      for (let k = 0; k < sides; k++) buf.tri(c, ids[k], ids[k + 1]);
    }
  }
}

/** A box on a frame: centre-line O, along U, across V, up W (unit vectors), with half sizes; `skip` faces by letter. */
export function bar(buf, c, U, V, W, hu, hv, hw, col, { tile = 1, e = 0, skip = '' } = {}) {
  const P = (a, b, d) => add(add(add(c, mul(U, a)), mul(V, b)), mul(W, d));
  const f = (name, pts, n, T, B) => { if (!skip.includes(name)) buf.flat(pts, n, T, B, tile, col, e); };
  f('t', [P(-hu, -hv, hw), P(hu, -hv, hw), P(hu, hv, hw), P(-hu, hv, hw)], W, V, U);
  f('b', [P(-hu, -hv, -hw), P(hu, -hv, -hw), P(hu, hv, -hw), P(-hu, hv, -hw)], neg(W), V, U);
  f('f', [P(hu, -hv, -hw), P(hu, hv, -hw), P(hu, hv, hw), P(hu, -hv, hw)], U, W, V);
  f('k', [P(-hu, -hv, -hw), P(-hu, hv, -hw), P(-hu, hv, hw), P(-hu, -hv, hw)], neg(U), W, V);
  f('r', [P(-hu, hv, -hw), P(hu, hv, -hw), P(hu, hv, hw), P(-hu, hv, hw)], V, W, U);
  f('l', [P(-hu, -hv, -hw), P(hu, -hv, -hw), P(hu, -hv, hw), P(-hu, -hv, hw)], neg(V), W, U);
}

// ---------------------------------------------------------------- rough rock

/** Smooth 3D value noise, 0 to 1. */
export function noise3(x, y, z, scale, seed = 0) {
  x /= scale; y /= scale; z /= scale;
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const f = (t) => t * t * (3 - 2 * t);
  const sx = f(x - xi), sy = f(y - yi), sz = f(z - zi);
  const h = (a, b, c) => hash(xi + a, yi + b, zi + c, seed);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(h(0, 0, 0), h(1, 0, 0), sx), l(h(0, 1, 0), h(1, 1, 0), sx), sy),
    l(l(h(0, 0, 1), h(1, 0, 1), sx), l(h(0, 1, 1), h(1, 1, 1), sx), sy),
    sz,
  );
}

export const fbm3 = (p, scale, seed) => noise3(p[0], p[1], p[2], scale, seed) * 0.6 + noise3(p[0], p[1], p[2], scale * 0.43, seed + 1) * 0.28 + noise3(p[0], p[1], p[2], scale * 0.19, seed + 2) * 0.12;

/**
 * The skin of a hollow in the rock (surface nets): d(p) is negative in the air, positive in the rock. Normals point
 * into the air. keep(p) drops triangles where the dressed passages take over. Each triangle is textured along the two
 * axes it lies flattest to, vertices being split where that changes.
 */
export function rock(buf, d, [x0, y0, z0], [x1, y1, z1], h, col, { tile = 1.3, keep = null, snap = null } = {}) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1;
  const at = (i, j, k) => [x0 + i * h, y0 + j * h, z0 + k * h];
  const val = new Float32Array(nx * ny * nz);
  const ix = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) val[ix(i, j, k)] = d(at(i, j, k));
  const cellV = new Map();
  const pts = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    const c = [];
    for (let m = 0; m < 8; m++) {
      const v = val[ix(i + (m & 1), j + ((m >> 1) & 1), k + (m >> 2))];
      c.push(v);
      if (v < 0) mask |= 1 << m;
    }
    if (mask === 0 || mask === 255) continue;
    let s = [0, 0, 0], n = 0;
    for (const [a, b] of EDGES) {
      const va = c[a], vb = c[b];
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb);
      const pa = [a & 1, (a >> 1) & 1, a >> 2], pb = [b & 1, (b >> 1) & 1, b >> 2];
      s = add(s, pa.map((q, x) => q + (pb[x] - q) * t));
      n++;
    }
    cellV.set(ix(i, j, k), pts.length);
    pts.push([x0 + (i + s[0] / n) * h, y0 + (j + s[1] / n) * h, z0 + (k + s[2] / n) * h]);
  }
  // Settle each vertex on the surface itself, and take the normal from the field.
  const g = (p) => { const q = 0.09; return norm([0, 1, 2].map((a) => { const e = [0, 0, 0]; e[a] = q; return d(sub(p, e)) - d(add(p, e)); })); };
  const nrm = pts.map((p, k) => {
    const n = g(p);
    const v = d(p);
    pts[k] = add(p, mul(n, clamp(v, -h * 0.2, h * 0.2)));
    return n;
  });
  // Where a passage cuts through, the skin is trimmed along it rather than left in teeth.
  const inside = pts.map((p, k) => { const q = snap?.(p); if (q) pts[k] = q; return !!q; });
  const tris = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = val[ix(i, j, k)] < 0;
    const q = (A, B, C, D) => {
      const v = [A, B, C, D].map((o) => cellV.get(ix(...o)));
      if (v.some((x) => x === undefined)) return;
      tris.push([v[0], v[1], v[2]], [v[0], v[2], v[3]]);
    };
    if (j > 0 && k > 0 && a !== val[ix(i + 1, j, k)] < 0) q([i, j, k], [i, j - 1, k], [i, j - 1, k - 1], [i, j, k - 1]);
    if (i > 0 && k > 0 && a !== val[ix(i, j + 1, k)] < 0) q([i, j, k], [i - 1, j, k], [i - 1, j, k - 1], [i, j, k - 1]);
    if (i > 0 && j > 0 && a !== val[ix(i, j, k + 1)] < 0) q([i, j, k], [i - 1, j, k], [i - 1, j - 1, k], [i, j - 1, k]);
  }
  const made = new Map();
  for (const t of tris) {
    const mid = mul(add(add(pts[t[0]], pts[t[1]]), pts[t[2]]), 1 / 3);
    if ((keep && !keep(mid)) || t.every((k) => inside[k])) continue;
    const n = cross(sub(pts[t[1]], pts[t[0]]), sub(pts[t[2]], pts[t[0]])).map(Math.abs);
    const ax = n[1] > n[0] && n[1] > n[2] ? 1 : n[0] > n[2] ? 0 : 2;
    const T = ax === 0 ? N : E, B = ax === 1 ? N : UP;
    const ids = t.map((k) => {
      const key = k * 3 + ax;
      if (!made.has(key)) {
        // The tangent square to the normal, as the shader expects.
        const tt = norm(sub(T, mul(nrm[k], dot(T, nrm[k]))));
        made.set(key, buf.v(pts[k], nrm[k], tt, B, [dot(pts[k], T) / tile + ax * 0.37, dot(pts[k], B) / tile + ax * 0.61], col(pts[k], nrm[k])));
      }
      return made.get(key);
    });
    buf.tri(...ids);
  }
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

/** Distance fields: negative inside. */
export const sdBox = (p, c, h, r = 0) => {
  const q = [0, 1, 2].map((k) => Math.abs(p[k] - c[k]) - h[k] + r);
  return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(Math.max(q[0], q[1], q[2]), 0) - r;
};
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

/**
 * Broken stone: flat facets meeting at edges, each a little in or out and tipped its own way, about `size` across.
 * Roughly -0.5 to 0.5.
 */
export function facets(p, size, seed) {
  const q = p.map((v) => v / size), c = q.map(Math.floor);
  let bd = 1e9, b = null, bi = null;
  for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const id = hash(c[0] + i, c[1] + j, c[2] + k, seed) * 1e6;
    const f = [c[0] + i + hash(id, 1), c[1] + j + hash(id, 2), c[2] + k + hash(id, 3)];
    const d2 = (f[0] - q[0]) ** 2 + (f[1] - q[1]) ** 2 + (f[2] - q[2]) ** 2;
    if (d2 < bd) { bd = d2; b = f; bi = id; }
  }
  const tip = [4, 5, 6].map((k) => hash(bi, k) - 0.5);
  return 0.7 * (hash(bi, 7) - 0.5) + (tip[0] * (q[0] - b[0]) + tip[1] * (q[1] - b[1]) + tip[2] * (q[2] - b[2])) * 0.9;
}
