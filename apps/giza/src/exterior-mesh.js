// Worn stone as real geometry: a block whose edges are rounded and chipped, whose corners are broken off in flat
// facets and whose faces are lumpy and grooved along their beds; loose stones; and the buffer they collect in.
// The same shape is drawn coarse or fine, so a block keeps its outline as you come up to it.
import { Mesh, VertexData } from '@babylonjs/core';
import { h3, n3 } from './exterior-layout.js';

export const TILE = 2; // metres per repeat of the stone textures (the scan's own size)

/** Vertices with normals, uvs and colours; the colour's alpha is how much dust lies there (exterior-stone.js). */
export class Buf {
  constructor() {
    this.p = [];
    this.n = [];
    this.uv = [];
    this.c = [];
    this.i = [];
  }

  get count() {
    return this.p.length / 3;
  }

  vert(x, y, z, nx, ny, nz, u, v, r, g, b, a) {
    this.p.push(x, y, z);
    this.n.push(nx, ny, nz);
    this.uv.push(u, v);
    this.c.push(r, g, b, a);
  }

  /** A flat quad, its corners counter-clockwise from the front. col(corner) → [r, g, b, dust]. */
  quad(a, b, c, d, uv, cols) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let nx = e[1] * f[2] - e[2] * f[1], ny = e[2] * f[0] - e[0] * f[2], nz = e[0] * f[1] - e[1] * f[0];
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const base = this.count;
    const q = [a, b, c, d];
    for (let k = 0; k < 4; k++) this.vert(q[k][0], q[k][1], q[k][2], nx, ny, nz, uv[k][0], uv[k][1], cols[k][0], cols[k][1], cols[k][2], cols[k][3] ?? 0);
    this.i.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }

  /** As quad, turned to face `facing`, with uv(p) and col(p) worked out per corner. */
  face(pts, facing, uv, col) {
    const [a, b, , d] = pts;
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const s = (e[1] * f[2] - e[2] * f[1]) * facing[0] + (e[2] * f[0] - e[0] * f[2]) * facing[1] + (e[0] * f[1] - e[1] * f[0]) * facing[2];
    if (s < 0) pts = [pts[1], pts[0], pts[3], pts[2]];
    this.quad(pts[0], pts[1], pts[2], pts[3], pts.map(uv), pts.map(col));
  }

  /**
   * A grid of (ni + 1) x (nj + 1) vertices already pushed, rows of i, from vertex `base`: its normals from its own
   * shape, and its triangles.
   */
  grid(base, ni, nj) {
    const { p, n } = this;
    const w = ni + 1;
    for (let j = 0; j <= nj; j++) {
      for (let i = 0; i <= ni; i++) {
        const l = (base + j * w + Math.max(0, i - 1)) * 3, r = (base + j * w + Math.min(ni, i + 1)) * 3;
        const d = (base + Math.max(0, j - 1) * w + i) * 3, u = (base + Math.min(nj, j + 1) * w + i) * 3;
        const ex = p[r] - p[l], ey = p[r + 1] - p[l + 1], ez = p[r + 2] - p[l + 2];
        const fx = p[u] - p[d], fy = p[u + 1] - p[d + 1], fz = p[u + 2] - p[d + 2];
        const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
        const m = Math.hypot(nx, ny, nz) || 1;
        const o = (base + j * w + i) * 3;
        n[o] = nx / m;
        n[o + 1] = ny / m;
        n[o + 2] = nz / m;
      }
    }
    for (let j = 0; j < nj; j++) {
      for (let i = 0; i < ni; i++) {
        const a = base + j * w + i;
        this.i.push(a, a + w + 1, a + 1, a, a + w, a + w + 1);
      }
    }
  }

  mesh(name, scene) {
    const m = new Mesh(name, scene);
    if (!this.count) return m;
    const vd = new VertexData();
    vd.positions = new Float32Array(this.p);
    vd.normals = new Float32Array(this.n);
    vd.uvs = new Float32Array(this.uv);
    vd.colors = new Float32Array(this.c);
    vd.indices = this.count > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i);
    vd.applyToMesh(m);
    return m;
  }
}

// ---------------------------------------------------------------- one worn block

/** How finely a block is drawn: across its face, up it, in over its top (m, then fractions of its depth), its sides. */
export const FINE = { a: [0, 0.05, 0.14, 0.32, 0.5, 0.68, 0.86, 0.95, 1], y: [0, 0.14, 0.3, 0.47, 0.63, 0.78, 0.9, 0.97, 1], t: [0.05, 0.14, 0.35, 0.65, 1], sa: [0, 0.18, 0.5, 1], sy: [0, 0.3, 0.63, 0.9, 1] };
export const MID = { a: [0, 0.06, 0.35, 0.65, 0.94, 1], y: [0, 0.35, 0.7, 0.93, 1], t: [0.16, 0.5, 1], sa: [0, 0.4, 1], sy: [0, 0.5, 0.93, 1] };
export const COARSE = { a: [0, 0.1, 0.5, 0.9, 1], y: [0, 0.5, 0.88, 1], t: [0.16, 1], sa: [0, 1], sy: [0, 0.88, 1] };

const out = [0, 0, 0, 0];

/** Where the point (a across, y up, d in from the front) of block q's plain box goes on the worn stone → out; out[3]: 1 on a break. */
function worn(q, a, y, d) {
  const { w, h, seed } = q;
  // The edges: rounded, and chipped in places.
  const c = n3(a * 1.3 + seed * 0.37, y * 1.3, d * 1.3, seed);
  let r = q.round * (0.4 + 1.2 * c) + q.chip * Math.max(0, c - 0.5) * 2;
  if (r > q.rmax) r = q.rmax;
  let na = 0, ny = 0, nd = 0;
  const ia = a < r ? r : a > w - r ? w - r : a, iy = y > h - r ? h - r : y, id = d < r ? r : d;
  const da = a - ia, dy = y - iy, dd = d - id;
  const l = Math.sqrt(da * da + dy * dy + dd * dd);
  if (l > 1e-5) {
    na = da / l; ny = dy / l; nd = dd / l;
    a = ia + na * r; y = iy + ny * r; d = id + nd * r;
  }
  // Corners and edges broken off, each along a flat break.
  out[3] = 0;
  for (const f of q.breaks) {
    const s = (a - f[0]) * f[3] + (y - f[1]) * f[4] + (d - f[2]) * f[5];
    if (s > 0) {
      a -= f[3] * s; y -= f[4] * s; d -= f[5] * s;
      na = f[3]; ny = f[4]; nd = f[5];
      out[3] = 1;
    }
  }
  // Lumps, and grooves where the softer beds have weathered back. None at the foot, where the block stands.
  let m = q.lump * (n3(a * 1.6, y * 2.2, d * 1.6, seed + 5) - 0.5) * 2 + q.lump * 0.5 * (n3(a * 5, y * 6, d * 5, seed + 9) - 0.5);
  if (q.groove > 0) {
    const t = n3(a * 0.35, y * 5.5, 0.5, seed + 17);
    m -= q.groove * Math.max(0, t - 0.5) * 2 * (1 - Math.abs(ny));
  }
  out[0] = a + na * m;
  out[1] = y + ny * m;
  out[2] = d + nd * m;
}

/** The wear of a block w x h m: how round, chipped, lumpy and broken, from `wear` 0 (dressed) to 1 and its seed. */
export function blockShape(w, h, wear, seed) {
  const R = (n) => h3(seed, n, 3);
  const q = {
    w, h, seed,
    round: 0.02 + 0.05 * wear,
    chip: 0.06 + 0.2 * wear,
    rmax: Math.min(w, h) * 0.3,
    lump: 0.012 + 0.045 * wear,
    groove: wear > 0.35 && R(1) > 0.35 ? 0.09 * wear * R(2) : 0,
    breaks: [],
    fresh: 0.3 * R(5),
  };
  // Breaks: usually a top corner or two, now and then the whole top edge, and on some a slab off the face.
  const n = R(3) < 0.35 + 0.5 * wear ? (R(4) < 0.25 + 0.5 * wear ? 2 : 1) : 0;
  for (let k = 0; k < n; k++) {
    const left = R(10 + k) < 0.5;
    const kind = R(15 + k);
    const edge = kind < 0.25, face = kind > 0.72;
    let nx = edge ? (R(20 + k) - 0.5) * 0.5 : (left ? -1 : 1) * (0.4 + R(20 + k)) * (face ? 0.45 : 1), ny = (0.4 + R(25 + k)) * (face ? 0.4 : 1), nd = -(0.4 + 0.9 * R(30 + k));
    const l = Math.hypot(nx, ny, nd);
    nx /= l; ny /= l; nd /= l;
    const deep = Math.min(w, h) * (0.08 + 0.26 * R(35 + k) * (0.5 + 0.5 * wear));
    const ca = edge ? w * (0.3 + 0.4 * R(40 + k)) : left ? 0 : w;
    q.breaks.push([ca - nx * deep, h - ny * deep, -nd * deep, nx, ny, nd]);
  }
  return q;
}

/**
 * A worn block. `at(a, y, d, o)` puts the block's own (across, up, in) in the world (o = [x, y, z]); `deep` is how far
 * its top runs back; `sides` how far each side shows, [left, right] in m (0: not at all); `shade(kind, a, y, d)`
 * returns [brightness, dust] for kind 'f' front, 't' top, 's' side (its 5th argument how deep that side shows).
 */
export function block(buf, at, q, detail, deep, sides, tone, shade) {
  const { w, h, seed } = q;
  const o = [0, 0, 0];
  // Each stone gets its own part of the photographed surface, turned a quarter or not.
  const ou = h3(seed, 51, 1) * 7, ov = h3(seed, 52, 1) * 7;
  const turn = (seed >> 2) & 3;
  const push = (a, y, d, u, v, s) => {
    worn(q, a, y, d);
    at(out[0], out[1], out[2], o);
    let uu = u, vv = v;
    if (turn === 1) { uu = -v; vv = u; } else if (turn === 2) { uu = -u; vv = -v; } else if (turn === 3) { uu = v; vv = -u; }
    // Fresh stone where it is broken: paler.
    const l = s[0] * (1 + q.fresh * out[3]);
    buf.vert(o[0], o[1], o[2], 0, 1, 0, uu / TILE + ou, vv / TILE + ov, tone[0] * l, tone[1] * l, tone[2] * l, s[1]);
  };
  // Front and top: one sheet, up the face and back over the top.
  let base = buf.count;
  const ni = detail.a.length - 1;
  for (const fy of detail.y) for (const fa of detail.a) push(fa * w, fy * h, 0, fa * w, fy * h, shade('f', fa * w, fy * h, 0));
  for (let k = 0; k < detail.t.length; k++) {
    const last = k >= detail.t.length - (detail.t.length > 2 ? 3 : 1);
    const d = last ? Math.max(0.16, detail.t[k] * deep) : detail.t[k];
    for (const fa of detail.a) push(fa * w, h, d, fa * w, h + d, shade('t', fa * w, h, d));
  }
  buf.grid(base, ni, detail.y.length + detail.t.length - 1);
  // The sides.
  for (let side = 0; side < 2; side++) {
    const reach = sides[side];
    if (!reach) continue;
    base = buf.count;
    const a = side ? w : 0;
    const ns = detail.sa.length - 1;
    for (const fy of detail.sy) {
      for (let k = 0; k <= ns; k++) {
        // Left to right as the side is seen: from the front in on the right-hand side, from the back out on the left.
        const d = (side ? detail.sa[k] : detail.sa[ns - k]) * reach;
        push(a, fy * h, d, w + d, fy * h, shade('s', a, fy * h, d, reach));
      }
    }
    buf.grid(base, ns, detail.sy.length - 1);
  }
}

// ---------------------------------------------------------------- loose stones

const G = (1 + Math.sqrt(5)) / 2, IL = Math.hypot(1, G);
const ICO = [[-1, G, 0], [1, G, 0], [-1, -G, 0], [1, -G, 0], [0, -1, G], [0, 1, G], [0, -1, -G], [0, 1, -G], [G, 0, -1], [G, 0, 1], [-G, 0, -1], [-G, 0, 1]].map((v) => v.map((c) => c / IL));
const ICO_F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
// Wound for Babylon (clockwise from outside in its left-handed frame).
const CLOCKWISE = (() => {
  const [a, b, c] = ICO_F[0].map((k) => ICO[k]);
  const n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
  return n[0] * a[0] + n[1] * a[1] + n[2] * a[2] > 0;
})();

/** A loose stone: an angular lump at (x, y, z), half-sizes sx, sy, sz, turned. Flat-faced, so it looks broken. */
export function rubble(buf, x, y, z, sx, sy, sz, seed, tone, dark = 0.6) {
  const ca = Math.cos(seed), sa = Math.sin(seed);
  const pts = ICO.map((v, k) => {
    const m = 0.72 + 0.5 * h3(seed, k, 5);
    const vx = v[0] * m * sx, vz = v[2] * m * sz;
    return [x + vx * ca - vz * sa, y + v[1] * m * sy, z + vx * sa + vz * ca, v[1]];
  });
  for (let f = 0; f < 20; f++) {
    const [ia, ib, ic] = ICO_F[f];
    const a = pts[ia], b = pts[ib], c = pts[ic];
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const l = (Math.hypot(nx, ny, nz) || 1) * (CLOCKWISE ? 1 : -1);
    nx /= l; ny /= l; nz /= l;
    if (ny < -0.75) continue; // underneath
    const base = buf.count;
    for (const v of [a, b, c]) {
      const s = dark + (1.08 - dark) * Math.max(0, Math.min(1, v[3] * 0.5 + 0.6));
      const u = Math.abs(ny) > 0.6 ? v[0] : v[0] + v[2], t = Math.abs(ny) > 0.6 ? v[2] : v[1];
      buf.vert(v[0], v[1], v[2], nx, ny, nz, u / TILE + seed * 0.1, t / TILE, tone[0] * s, tone[1] * s, tone[2] * s, 0.15);
    }
    if (CLOCKWISE) buf.i.push(base, base + 2, base + 1);
    else buf.i.push(base, base + 1, base + 2);
  }
}

// ---------------------------------------------------------------- single stones

/**
 * A single worn stone standing free: x0..x1, y0..y1, its front at z = `z` (facing north), `depth` back from there.
 * opts: wear, seed, tone, detail, dust; yaw (about its middle), roll (leaning sideways), lean (its face sloping back,
 * m per m of height), foot (how dark its foot is), skin (how smooth its face is, 0 to 1), turn (quarter turns: 1 faces east, 2 south, 3 west; then x0..x1 and z
 * are measured along and out from that face, as seen from outside, on the same axes).
 */
export function stone(buf, x0, x1, y0, y1, z, depth, opts = {}) {
  const { wear = 0.3, seed = Math.round((x0 * 131 + y0 * 977 + z * 37) * 100), tone = [1, 1, 1], detail = MID, dust = 0.35, yaw = 0, roll = 0, lean = 0, turn = 0, foot = 0.6, round = null, dark = 1, skin = 0 } = opts;
  const w = x1 - x0, h = y1 - y0;
  const q = blockShape(w, h, wear, seed & 0xfffffff);
  if (round != null) q.round = round;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll);
  const [nx, nz, tx, tz] = [[0, 1, 1, 0], [1, 0, 0, -1], [0, -1, -1, 0], [-1, 0, 0, 1]][turn];
  const xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
  const at = (a, y, d, o) => {
    let u = a - w / 2, v = y - h / 2;
    const u2 = u * cr - v * sr;
    v = u * sr + v * cr;
    u = u2;
    let s = z - d - (v + h / 2) * lean;
    const dm = depth / 2 - d;
    u = u * cy + dm * sy;
    s += -(u2 * sy) + dm * (cy - 1);
    u += xm;
    o[0] = nx * s + tx * u;
    o[1] = ym + v;
    o[2] = nz * s + tz * u;
  };
  const shade = (kind, a, y, d) => {
    const t = Math.min(1, y / Math.max(0.3, h * 0.6));
    if (kind === 'f') return [dark * (foot + (1 - foot) * t), skin];
    if (kind === 't') return [dark * 1.05, dust];
    return [dark * (foot * 0.8 + (0.95 - foot * 0.8) * t) * (1 - 0.25 * Math.min(1, d)), 0];
  };
  block(buf, at, q, detail, depth, [depth, depth], tone, shade);
}
