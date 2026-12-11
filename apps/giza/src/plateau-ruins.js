// What stands on the plateau and below it: the mastabas, temples and walls (OpenStreetMap's outlines, ODbL; heights
// estimated by size), the three queens' pyramids, the paved roads, and the city's nearest buildings (Microsoft's
// footprints, ODbL). See assets-src/giza/refs/plateau.md.
import { Color3, DynamicTexture, PBRMaterial } from '@babylonjs/core';
import { Geo, fbm, hash, noise2 } from './geom.js';
import { stone } from './world.js';

const TILE = 4; // the masonry scan covers 4 m here: courses of about 0.6 m
const pairs = (flat, from) => {
  const out = [];
  for (let i = from; i + 1 < flat.length; i += 2) out.push([flat[i] / 10, flat[i + 1] / 10]);
  return out;
};

/** A closed outline cut to steps of about `step` m, each point with the outward direction of the walls there. */
function outline(poly, step) {
  const pts = [];
  const n = poly.length;
  const dir = (i) => {
    const a = poly[i], b = poly[(i + 1) % n];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, l];
  };
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const d = dir(i), e = dir((i + n - 1) % n);
    const k = 1 / Math.max(0.35, 1 + d[0] * e[0] + d[1] * e[1]);
    pts.push({ x: a[0], z: a[1], nx: (d[0] + e[0]) * k, nz: (d[1] + e[1]) * k, corner: true });
    const m = Math.max(1, Math.round(d[2] / step));
    for (let j = 1; j < m; j++) pts.push({ x: a[0] + ((b[0] - a[0]) * j) / m, z: a[1] + ((b[1] - a[1]) * j) / m, nx: d[0], nz: d[1] });
  }
  return pts;
}

/** How wide a shape is at its narrowest, roughly: its area over its longer side. */
function breadth(poly) {
  let area = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  poly.forEach(([x, z], i) => {
    const [u, w] = poly[(i + 1) % poly.length];
    area += x * w - u * z;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  });
  return Math.abs(area) / 2 / Math.max(x1 - x0, z1 - z0);
}

/**
 * A mastaba as it stands now: its outer wall of coursed blocks, leaning in, broken along the top, round a core of
 * rubble and sand that has sunk behind it. Walls go to `g`, the top to `top`.
 */
function mastaba(g, top, poly, h, ground, seed, fine) {
  const pts = outline(poly, fine);
  const n = pts.length;
  const wide = breadth(poly);
  const rim = Math.min(2.4, wide * 0.18), lean = h * 0.13;
  const base = pts.map((p) => ground(p.x, p.z) ?? 0);
  const level = base.reduce((s, v) => s + v, 0) / n;
  // Broken most at the corners and in long bites.
  const tops = pts.map((p, i) => {
    const r = 0.62 + 0.5 * fbm(p.x, p.z, 13, seed) + 0.14 * (hash(seed, i, 5) - 0.5) - (p.corner ? 0.1 * hash(seed, i, 6) : 0);
    const stepped = Math.round((h * Math.min(1.05, r)) / 0.72) * 0.72;
    return Math.max(0.35, h > 1.4 ? stepped : h * r);
  });
  // Behind the broken wall the filling has sunk, unevenly.
  const sunk = (i) => Math.min(level + tops[i] - 0.1, level + h * (0.68 + 0.26 * noise2(pts[i].x, pts[i].z, 11, seed + 7)));
  const at = (p, off, y) => [p.x + p.nx * off, y, p.z + p.nz * off];
  let s = hash(seed, 1) * TILE;
  const cx = pts.reduce((v, p) => v + p.x, 0) / n, cz = pts.reduce((v, p) => v + p.z, 0) / n;
  let mid = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, p = pts[i], q = pts[j];
    const l = Math.hypot(q.x - p.x, q.z - p.z);
    const yp = level + tops[i], yq = level + tops[j];
    const bp = Math.min(base[i], yp) - 0.7, bq = Math.min(base[j], yq) - 0.7;
    const t = 1.02 + 0.28 * hash(seed, i, 2), foot = t * 0.62;
    const V = (y) => (y - level) / TILE;
    // Outside, seen from outside: q, p, p top, q top.
    const face = (lo0, lo1, hi0, hi1, o0, o1, c0, c1) => g.quad(at(q, o0, lo1), at(p, o0, lo0), at(p, o1, hi0), at(q, o1, hi1),
      [[s + l, V(lo1)], [s, V(lo0)], [s, V(hi0)], [s + l, V(hi1)]].map(([u, v]) => [u / TILE, v]), [c0, c0, c1, c1]);
    if (fine < 6 && h > 1.4) {
      // Close to the pyramid, where they are walked among: courses of big blocks, each standing back on the last.
      const m = Math.max(2, Math.round(h / 1.3));
      // Set by the corner, not the stretch of wall, so neighbours meet.
      const set = (v, k) => -lean * ((k + 0.35) / m) + 0.55 * (hash(seed, v, k, 21) - 0.65) * (k ? 1 : 0.4);
      const up = (v, k, b) => (k ? level + (tops[v] * k) / m : b);
      for (let k = 0; k < m; k++) {
        const y0p = up(i, k, bp), y0q = up(j, k, bq), y1p = up(i, k + 1), y1q = up(j, k + 1);
        const c = t * (0.84 + 0.3 * hash(seed, i, k, 22));
        const sp = set(i, k), sq = set(j, k);
        // The ledge it leaves on the course below.
        if (k) g.quad(at(q, set(j, k - 1) - 0.06, y0q), at(p, set(i, k - 1) - 0.06, y0p), at(p, sp - 0.02, y0p + 0.02), at(q, sq - 0.02, y0q + 0.02), [[s + l, V(y0q) - 0.04], [s, V(y0p) - 0.04], [s, V(y0p) + 0.1], [s + l, V(y0q) + 0.1]].map(([u, v]) => [u / TILE, v]), [c, c, c * 0.55, c * 0.55]);
        const lowp = k ? c * 0.6 : foot;
        g.quad(at(q, sq, y0q), at(p, sp, y0p), at(p, sp - 0.06, y1p), at(q, sq - 0.06, y1q), [[s + l, V(y0q)], [s, V(y0p)], [s, V(y1p)], [s + l, V(y1q)]].map(([u, v]) => [u / TILE, v]), [lowp, lowp, c, c]);
      }
    } else face(bp, bq, yp, yq, 0, -lean, foot, t);
    const ip = sunk(i), iq = sunk(j);
    const sand = 0.92 + 0.12 * hash(seed, i, 4);
    top.quad(at(q, -lean - (fine < 6 ? -0.1 : 0), yq), at(p, -lean - (fine < 6 ? -0.1 : 0), yp), at(p, -lean - rim, ip), at(q, -lean - rim, iq), [[0, 0], [0, 0], [0, 0], [0, 0]], [sand, sand, sand * 0.86, sand * 0.86]);
    mid += (ip + iq) / 2 / n;
    // Sand and grit banked against the wall's foot.
    const bank = (k) => Math.min(tops[k] * 0.7, (0.12 + 0.55 * noise2(pts[k].x, pts[k].z, 9, seed + 3) ** 2) * Math.min(h, 2.6));
    if (fine < 6) {
      const wp = base[i] + bank(i), wq = base[j] + bank(j), op = bank(i) * 1.7 + 0.25, oq = bank(j) * 1.7 + 0.25;
      const lp = -lean * (bank(i) / h) + 0.02, lq = -lean * (bank(j) / h) + 0.02;
      const fp = at(p, op, 0), fq = at(q, oq, 0);
      fp[1] = (ground(fp[0], fp[2]) ?? 0) - 0.04;
      fq[1] = (ground(fq[0], fq[2]) ?? 0) - 0.04;
      top.quad(fq, fp, at(p, lp, wp), at(q, lq, wq), [[0, 0], [0, 0], [0, 0], [0, 0]], [1, 1, 0.9, 0.9]);
    }
    s += l;
  }
  // The middle: a fan, if the shape is simple enough for one.
  const c = [cx, mid + 0.3, cz];
  const first = top.count;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    top.tri(at(pts[j], -lean - rim, sunk(j)), at(pts[i], -lean - rim, sunk(i)), c, [[0, 0], [0, 0], [0, 0]], [0.9, 0.9, 1]);
  }
  // Lit as one sandy top, not as spokes.
  for (let v = first; v < top.count; v++) {
    top.n[v * 3] = 0;
    top.n[v * 3 + 1] = 1;
    top.n[v * 3 + 2] = 0;
  }
}

/** A wall `t` m thick along a run of points; closed runs make a ring. */
function wall(g, poly, h, t, ground, seed, closed, ragged = 0.3) {
  const n = poly.length;
  let s = 0;
  for (let i = 0; i < n - (closed ? 0 : 1); i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.3) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, ox = (uz * t) / 2, oz = (-ux * t) / 2;
    const m = Math.max(1, Math.round(L / Math.max(4, Math.min(12, h * 3))));
    let prev = null;
    for (let k = 0; k <= m; k++) {
      const x = a[0] + (ux * L * k) / m, z = a[1] + (uz * L * k) / m;
      const y0 = (ground(x, z) ?? 0) - 0.5;
      const y1 = y0 + 0.5 + h * (1 - ragged * hash(seed, i, k));
      const now = { x, z, y0, y1, s: s + (L * k) / m };
      if (prev) {
        const t0 = 0.88 + 0.24 * hash(seed, i, k, 1), f = t0 * 0.66;
        for (const side of [1, -1]) {
          const P = (p, y) => [p.x + ox * side, y, p.z + oz * side];
          const [p, q] = side > 0 ? [now, prev] : [prev, now];
          g.quad(P(p, p.y0), P(q, q.y0), P(q, q.y1), P(p, p.y1), [[p.s / TILE, p.y0 / TILE], [q.s / TILE, q.y0 / TILE], [q.s / TILE, q.y1 / TILE], [p.s / TILE, p.y1 / TILE]], [f, f, t0, t0]);
        }
        const T = (p, side) => [p.x + ox * side, p.y1, p.z + oz * side];
        g.face([T(prev, 1), T(now, 1), T(now, -1), T(prev, -1)], [0, 1, 0], (p) => [p[0] / TILE, p[2] / TILE], () => t0 * 1.02);
        if (!closed && (k === m || k === 1)) {
          const e = k === m ? now : prev, d = k === m ? 1 : -1;
          g.face([[e.x + ox, e.y0, e.z + oz], [e.x - ox, e.y0, e.z - oz], [e.x - ox, e.y1, e.z - oz], [e.x + ox, e.y1, e.z + oz]], [ux * d, 0, uz * d], (p) => [(p[0] + p[2]) / TILE, p[1] / TILE], () => t0 * 0.9);
        }
      }
      prev = now;
    }
    s += L;
  }
}

// The queens' pyramids. Sizes as first built (Reisner; Lehner, Complete Pyramids): G1-a 49.5 m, G1-b 49, G1-c 46.25,
// at 52 degrees; centres from OpenStreetMap's outlines, which fit Petrie's two marks on them (refs/neighbours.md). How
// high each still stands, and how ragged, is read off photographs.
export const QUEENS = [
  { name: 'G1-a', centre: [193.2, -33.8], base: 48, stands: 15, seed: 3 },
  { name: 'G1-b', centre: [193.2, -92.2], base: 48, stands: 19, seed: 5 },
  { name: 'G1-c', centre: [192.4, -143.6], base: 45, stands: 22, seed: 9 },
];
function queen(g, cased, { centre: [cx, cz], base, stands, seed }, ground) {
  const tan = Math.tan((52 * Math.PI) / 180), C = 0.78;
  const y0 = (ground(cx + base / 2 + 2, cz) ?? -0.6) - 0.3;
  const N = Math.ceil(stands / C) + 3;
  const faces = [[0, 1, 1, 0], [1, 0, 0, -1], [0, -1, -1, 0], [-1, 0, 0, 1]];
  // How high the masonry still stands at a place in plan: highest at the middle, gnawed away unevenly.
  const ruin = (x, z) => stands * (0.8 + 0.42 * fbm(x + seed * 50, z, 12, seed));
  for (let k = 0; k < N; k++) {
    const lo = k * C, hi = lo + C;
    const half = base / 2 - lo / tan - 1.4;
    if (half < 1.5) break;
    for (let f = 0; f < 4; f++) {
      const [nx, nz, tx, tz] = faces[f];
      const runs = Math.max(2, Math.round((2 * half) / 2.3));
      for (let r = 0; r < runs; r++) {
        const u0 = -half + (2 * half * r) / runs, u1 = -half + (2 * half * (r + 1)) / runs, um = (u0 + u1) / 2;
        const px = nx * half + tx * um, pz = nz * half + tz * um;
        if (hi > ruin(px, pz)) continue;
        const rec = 0.5 * hash(seed, k, f, r) ** 2 + (hash(seed, k, f, r, 1) > 0.88 ? 0.7 : 0);
        const s = half - rec, back = half - C / tan - 1.45;
        const t = 0.96 + 0.3 * hash(seed, k, f, r, 2);
        const drop = 0.14 * hash(seed, k, f, r, 3);
        const P = (u, d, y) => [cx + nx * d + tx * Math.max(-d, Math.min(d, u)), y0 + y, cz + nz * d + tz * Math.max(-d, Math.min(d, u))];
        const uv = (u, v) => [u / TILE + hash(seed, k, f) * 0.3, v / TILE];
        g.quad(P(u0, s, lo), P(u1, s, lo), P(u1, s, hi - drop), P(u0, s, hi - drop), [uv(u0, lo), uv(u1, lo), uv(u1, hi), uv(u0, hi)], [t * 0.6, t * 0.6, t, t]);
        g.quad(P(u0, s, hi - drop), P(u1, s, hi - drop), P(u1, Math.max(0, back), hi - drop), P(u0, Math.max(0, back), hi - drop), [uv(u0, s), uv(u1, s), uv(u1, back), uv(u0, back)], [t, t, t * 0.7, t * 0.7]);
      }
    }
  }
  // Dark behind the gaps where blocks are gone.
  for (let f = 0; f < 4; f++) {
    const [nx, nz, tx, tz] = faces[f], b = base / 2 - 2.6, hi = stands * 0.86, c = b - hi / tan;
    const P = (u, d, y) => [cx + nx * d + tx * u, y0 + y, cz + nz * d + tz * u];
    g.quad(P(-b, b, 0), P(b, b, 0), P(c, c, hi), P(-c, c, hi), [[-b / TILE, 0], [b / TILE, 0], [c / TILE, hi / TILE], [-c / TILE, hi / TILE]], 0.4);
  }
  // A ragged crown over the hollow the treads leave.
  const top = base / 2 - stands / tan;
  for (let i = -3; i < 3; i++) {
    for (let j = -3; j < 3; j++) {
      const w = (top + 3) / 3, x0 = i * w, z0 = j * w;
      const q = [[x0, z0], [x0 + w, z0], [x0 + w, z0 + w], [x0, z0 + w]].map(([x, z]) => [cx + x, y0 + Math.min(stands, ruin(x, z)) - 0.6, cz + z]);
      g.face(q, [0, 1, 0], (p) => [p[0] / TILE, p[2] / TILE], () => 0.95);
    }
  }
  if (seed !== 9) return;
  // G1-c keeps the foot of its casing: a course or two of fine white blocks, best on its south-east (photographs).
  for (let f = 0; f < 4; f++) {
    const [nx, nz, tx, tz] = faces[f];
    for (let r = 0; r < 14; r++) {
      const keep = f === 2 || f === 1 ? hash(seed, f, r, 7) > 0.15 : hash(seed, f, r, 7) > 0.6;
      if (!keep) continue;
      const b = 23.1, u0 = -b + (2 * b * r) / 14 + 0.03, u1 = -b + (2 * b * (r + 1)) / 14 - 0.03;
      const h = hash(seed, f, r, 8) > 0.7 ? 1.9 : 1.0;
      const P = (u, d, y) => [cx + nx * d + tx * u, y0 + y, cz + nz * d + tz * u];
      const t = 0.95 + 0.1 * hash(f, r);
      cased.quad(P(u0, b, 0), P(u1, b, 0), P(u1, b - h / tan, h), P(u0, b - h / tan, h), [[u0 / 3, 0], [u1 / 3, 0], [u1 / 3, h / 3], [u0 / 3, h / 3]], t);
      cased.quad(P(u0, b - h / tan, h), P(u1, b - h / tan, h), P(u1, b - 3, h), P(u0, b - 3, h), [[u0 / 3, 0], [u1 / 3, 0], [u1 / 3, 1], [u0 / 3, 1]], t);
      for (const [u, d] of [[u0, -1], [u1, 1]]) cased.face([P(u, b, 0), P(u, b - h / tan, h), P(u, b - 3, h), P(u, b - 3, 0)], [tx * d, 0, tz * d], (p) => [(p[0] + p[2]) / 3, p[1] / 3], () => t * 0.8);
    }
  }
}

/** All the ancient stonework of today, in two meshes: walls, and the sandy tops. */
export function buildRuins(scene, site, ground, tops) {
  // East and west of the pyramid apart, so half is out of view from most places.
  const east = new Geo(), west = new Geo(), top = new Geo(), cased = new Geo();
  site.ruins.forEach((r, i) => {
    const [kind, dm] = r;
    const h = dm / 10, pts = pairs(r, 2);
    const d = Math.min(...pts.map(([x, z]) => Math.hypot(x, z)));
    const g = pts[0][0] < 60 ? west : east;
    if (kind === 0) mastaba(g, top, pts, h, ground, 100 + i, d < 300 ? 5.2 : d < 420 ? 9 : 22);
    else if (kind === 1) wall(g, pts, h * 0.8, 2.6, ground, 100 + i, true, 0.35);
    else if (kind === 2) wall(g, pts, h, h > 6 ? 9 : 0.7, ground, 100 + i, false, h > 6 ? 0.15 : 0.3);
    else mastaba(g, top, pts, h, ground, 100 + i, 40);
  });
  for (const q of QUEENS) queen(east, cased, q, ground);
  const masonry = stone(scene, 'site-masonry', { albedo: 'site_masonry_albedo.jpg', normal: 'site_masonry_normal.jpg', tile: 1, bump: 1.4 });
  const walls = [east.mesh('plateau-ruins-east', scene), west.mesh('plateau-ruins-west', scene)], sand = top.mesh('plateau-ruin-tops', scene), feet = cased.mesh('plateau-queen-casing', scene);
  for (const m of walls) m.material = masonry;
  sand.material = tops;
  return { walls, sand, feet, masonry };
}

/** The paved roads inside the fence, laid on the ground. */
export function buildRoads(scene, site, ground, material) {
  const g = new Geo();
  for (const [w, paved, ...flat] of site.roads) {
    if (!paved) continue;
    const pts = pairs(flat, 0);
    const half = w / 20;
    // Steps of some 13 m, so the road follows the ground.
    const line = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 13));
      for (let k = 0; k < n; k++) line.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    }
    line.push(pts[pts.length - 1]);
    let prev = null;
    line.forEach((p, i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const ox = ((b[1] - a[1]) / l) * half, oz = (-(b[0] - a[0]) / l) * half;
      const q = [-1, 0, 1].map((s) => {
        const x = p[0] + ox * s, z = p[1] + oz * s;
        return [x, (ground(x, z) ?? 0) + (s ? 0.05 : 0.11), z];
      });
      if (prev) {
        for (const s of [0, 1]) {
          // Sand drifts over the edges.
          const e = [0.46, 0.385, 0.3], m = [0.27, 0.245, 0.215];
          const cols = s ? [m, m, e, e] : [e, e, m, m];
          g.face([prev[s], q[s], q[s + 1], prev[s + 1]], [0, 1, 0], (v) => [v[0] / 6, v[2] / 6], (v) => { const c = cols[[prev[s], q[s], q[s + 1], prev[s + 1]].indexOf(v)]; const t = 0.9 + 0.2 * fbm(v[0], v[2], 9, 3); return [c[0] * t, c[1] * t, c[2] * t]; });
        }
      }
      prev = q;
    });
  }
  const m = g.mesh('plateau-roads', scene);
  m.material = material;
  return m;
}

// ---------------------------------------------------------------- the city

/** Four storeys of four bays of a Cairo block's side: bare brick between concrete, small windows, some lit at night. */
function facade(scene) {
  const t = new DynamicTexture('site-facade', { width: 512, height: 512 }, scene, true), n = new DynamicTexture('site-facade-lit', { width: 512, height: 512 }, scene, true);
  const c = t.getContext(), l = n.getContext();
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 512, 512);
  l.fillStyle = '#000';
  l.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    for (let x = 0; x < 512; x += 4) {
      const v = 226 + 26 * hash(x, y, 1);
      c.fillStyle = `rgb(${v},${v * 0.985},${v * 0.96})`;
      c.fillRect(x, y, 4, 2);
    }
  }
  for (let f = 0; f < 4; f++) {
    const y = f * 128;
    c.fillStyle = 'rgba(95,90,84,.45)';
    c.fillRect(0, y, 512, 9);
    for (let b = 0; b < 4; b++) {
      const x = b * 128, r = hash(f, b, 3);
      c.fillStyle = 'rgba(105,100,92,.35)';
      c.fillRect(x, y, 8, 128);
      const w = r > 0.75 ? 70 : 40, h = r > 0.75 ? 74 : 52, wx = x + 64 - w / 2, wy = y + 34;
      c.fillStyle = r > 0.75 ? '#3b362f' : '#4b463e';
      c.fillRect(wx, wy, w, h);
      c.fillStyle = 'rgba(0,0,0,.35)';
      c.fillRect(wx, wy, w, 8);
      if (r < 0.3) { c.fillStyle = '#9d9788'; c.fillRect(wx, wy + 8, w / 2, h - 8); }
      if (r > 0.75) { c.fillStyle = 'rgba(205,196,180,.95)'; c.fillRect(wx - 10, wy + h - 26, w + 20, 26); }
      // Streaks of dust under the sills.
      c.fillStyle = 'rgba(120,108,90,.25)';
      c.fillRect(wx, wy + h, w, 22);
      const lit = hash(f, b, 8);
      if (lit > 0.62) { l.fillStyle = lit > 0.9 ? '#b9c9d8' : '#d49a55'; l.fillRect(wx, wy, w * (lit > 0.8 ? 1 : 0.5), h); }
    }
  }
  t.update();
  n.update();
  for (const x of [t, n]) x.anisotropicFilteringLevel = 4;
  return { t, n };
}

export function buildCity(scene, site, groundAt, inPicture) {
  const g = new Geo(), roofs = new Geo();
  const c = site.city;
  const shades = [[0.36, 0.29, 0.22], [0.42, 0.36, 0.29], [0.47, 0.43, 0.36], [0.31, 0.22, 0.16], [0.55, 0.49, 0.4], [0.5, 0.38, 0.28]];
  for (let i = 0; i < c.length; i += 6) {
    const x = c[i], z = c[i + 1], w = c[i + 2] / 20, d = c[i + 3] / 20, a = c[i + 4] / 1000, h = c[i + 5] / 10;
    const y = groundAt(x, z);
    const ux = Math.cos(a), uz = Math.sin(a);
    const at = (p, q) => [x + ux * p - uz * q, z + uz * p + ux * q];
    const ring = [at(-w, -d), at(w, -d), at(w, d), at(-w, d)];
    const col = shades[Math.floor(hash(i, 1) * shades.length)], v = 0.82 + 0.36 * hash(i, 2);
    const shade = [col[0] * v, col[1] * v, col[2] * v], foot = shade.map((s) => s * 0.6);
    let s = Math.floor(hash(i, 3) * 4) * 3;
    for (let k = 0; k < 4; k++) {
      const p = ring[k], q = ring[(k + 1) % 4];
      // From the plateau the far sides of the buildings beyond it are never seen.
      if (x * x + z * z > 1.2e6 && (q[1] - p[1]) * x - (q[0] - p[0]) * z > 350 * Math.hypot(q[0] - p[0], q[1] - p[1])) continue;
      const l = k % 2 ? d * 2 : w * 2;
      const bays = Math.max(1, Math.round(l / 3)) / 4, u0 = s / 12;
      g.quad([q[0], y - 3, q[1]], [p[0], y - 3, p[1]], [p[0], y + h, p[1]], [q[0], y + h, q[1]], [[u0 + bays, -3 / 12.4], [u0, -3 / 12.4], [u0, h / 12.4], [u0 + bays, h / 12.4]], [foot, foot, shade, shade]);
      s += Math.round(l / 3) * 3;
    }
    const roof = inPicture(x, z) ? roofs : g;
    const lift = roof === roofs ? 1 : [0.42, 0.37, 0.3];
    roof.face(ring.map((p) => [p[0], y + h, p[1]]), [0, 1, 0], () => [0.02, 0.2], () => lift);
  }
  const { t, n } = facade(scene);
  const m = new PBRMaterial('site-city', scene);
  m.albedoTexture = t;
  m.metallic = 0;
  m.roughness = 1;
  m.specularIntensity = 0.2;
  m.environmentIntensity = 0.5;
  m.emissiveTexture = n;
  m.emissiveColor = Color3.Black();
  const walls = g.mesh('city-walls', scene), tops = roofs.mesh('city-roofs', scene);
  walls.material = m;
  return { walls, roofs: tops, material: m };
}
