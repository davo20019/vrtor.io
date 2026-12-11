// Khufu's ship: the royal barque found in 1954 in a pit at the foot of the Great Pyramid's south side, afloat. Built
// from the restorer's own measurements and the offsets taken off his scale model, set to the photographs of the ship in
// its museum (assets-src/giza/ship/spec.md says what is measured and what is estimated).
//
// Ship's frame while building: a = metres to starboard, h = height above the flat of the bottom, s = metres aft of the
// stem's foot. The finished root has its origin on the waterline amidships, +z towards the bow, +x to starboard.
import { TransformNode } from '@babylonjs/core';
import { Geo, add, cross, dot, fbm, hash, mul, norm, sub } from './geom.js';
import { stone } from './world.js';

const MID = 21.5; // s of the root's origin, half way along
const DRAFT = 1.05; // afloat with her own weight, 45 tonnes (spec.md, "Draught")
const P = (a, h, s) => [a, h - DRAFT, MID - s];

// ---------------------------------------------------------------- the lines of the hull

/** A smooth curve through [x, y] points (cubic, no overshoot at the points). */
function curve(pts) {
  const n = pts.length;
  const d = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (p[0] - pts[i][0]));
  const m = pts.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (x) => {
    let i = 0;
    while (i < n - 2 && x > pts[i + 1][0]) i++;
    const w = pts[i + 1][0] - pts[i][0], t = Math.max(0, Math.min(1, (x - pts[i][0]) / w));
    const t2 = t * t, t3 = t2 * t;
    return pts[i][1] * (2 * t3 - 3 * t2 + 1) + m[i] * w * (t3 - 2 * t2 + t) + pts[i + 1][1] * (3 * t2 - 2 * t3) + m[i + 1] * w * (t3 - t2);
  };
}

// The sheer (top edge of the side), the bottom, and their half-breadths, along s.
const SHEER = curve([[3.2, 3.53], [4.2, 3.38], [5.25, 3.17], [7.25, 2.87], [9.24, 2.62], [11.2, 2.4], [13.2, 2.22], [15.2, 2.07], [17.2, 1.95], [19.2, 1.86], [21.2, 1.81], [23.2, 1.81], [25.2, 1.87], [27.2, 1.98], [29.2, 2.16], [31.2, 2.42], [33.2, 2.79], [35.2, 3.3], [37.2, 3.97], [38.9, 4.7], [39.9, 5.15]]);
const BOTTOM = curve([[3.2, 2.7], [5.25, 2.24], [7.25, 1.77], [9.24, 1.34], [11.2, 0.98], [13.2, 0.68], [15.2, 0.44], [17.2, 0.23], [19.2, 0.07], [21.2, 0.005], [23.2, 0], [25.2, 0.06], [27.2, 0.2], [29.2, 0.46], [31.2, 0.84], [33.2, 1.33], [35.2, 1.95], [37.2, 2.75], [38.6, 3.42], [39.5, 3.9]]);
const HALF = curve([[3.2, 0.565], [5.24, 0.81], [7.24, 1.08], [9.23, 1.36], [11.2, 1.66], [13.2, 1.95], [15.2, 2.21], [17.2, 2.47], [19.2, 2.7], [21.2, 2.87], [22.9, 2.95], [25.2, 2.88], [27.2, 2.69], [29.2, 2.41], [31.2, 2.03], [33.2, 1.63], [35.2, 1.23], [37.2, 0.86], [39.15, 0.55]]);
const FLAT = curve([[3.2, 0.12], [5.24, 0.15], [7.24, 0.2], [9.23, 0.3], [11.2, 0.4], [13.2, 0.53], [15.2, 0.66], [17.2, 0.78], [19.2, 0.83], [23.2, 0.85], [25.2, 0.84], [27.2, 0.77], [29.2, 0.62], [31.2, 0.45], [33.2, 0.31], [35.2, 0.2], [37.2, 0.15], [39.15, 0.15]]);
const BULGE = curve([[3.2, 0.05], [9.2, 0.06], [15, 0.1], [21, 0.12], [27, 0.12], [33, 0.06], [39, 0.05]]);

/** A section of the hull: from its bottom corner B to its top edge T, each [s, h], with the half-breadths there. */
const sectionAt = (s) => ({ B: [s, BOTTOM(s)], T: [s, SHEER(s)], hk: FLAT(s), hs: HALF(s), b: BULGE(s) });
const fan = (bs, bh, ts, th, hk, hs, b = 0.05) => ({ B: [bs, bh], T: [ts, th], hk, hs, b });

// Over the hull's ends slide the papyrus-shaped bow and stern, like sleeves; past these the sections fan out to follow
// the ends as they sweep up.
const BOW_SEAM = 4.2, STERN_SEAM = 38.5;
const bowFan = [
  fan(0.03, 4.2, 0.52, 4.21, 0.085, 0.12, 0.2), fan(0.07, 3.95, 0.6, 4.15, 0.09, 0.16, 0.16), fan(0.22, 3.65, 0.76, 4.06, 0.095, 0.21, 0.13),
  fan(0.53, 3.4, 1.06, 3.95, 0.1, 0.265, 0.1), fan(1.12, 3.18, 1.55, 3.82, 0.105, 0.335, 0.08), fan(1.9, 2.98, 2.2, 3.69, 0.11, 0.42),
  fan(3.0, 2.76, 3.1, 3.545, 0.12, 0.54), sectionAt(BOW_SEAM),
];
const sternFan = [
  fan(38.75, 3.52, 38.5, 4.525, 0.15, 0.62), fan(39.36, 3.92, 38.95, 4.72, 0.15, 0.54), fan(39.98, 4.28, 39.5, 4.97, 0.15, 0.465),
  fan(40.6, 4.63, 40.1, 5.24, 0.145, 0.4), fan(41.16, 4.95, 40.65, 5.5, 0.14, 0.35), fan(41.67, 5.28, 41.15, 5.76, 0.135, 0.305),
  fan(42.08, 5.58, 41.55, 5.99, 0.13, 0.27), fan(42.46, 5.9, 41.88, 6.2, 0.125, 0.24), fan(42.76, 6.21, 42.12, 6.38, 0.12, 0.215),
  fan(42.94, 6.48, 42.32, 6.53, 0.11, 0.19), fan(43.0, 6.68, 42.5, 6.66, 0.1, 0.165, 0.08), fan(42.96, 6.82, 42.62, 6.76, 0.085, 0.135, 0.1), fan(42.86, 6.92, 42.68, 6.86, 0.06, 0.095, 0.12), fan(42.74, 6.95, 42.7, 6.93, 0.03, 0.045, 0.15),
];
const mainSections = [];
for (let s = BOW_SEAM, n = 46; mainSections.length <= n;) mainSections.push(sectionAt(s + ((38.4 - s) * mainSections.length) / n));
mainSections[46] = sternFan[0];

/** Points up a section's side at fractions of its girth: [along the section from B to T, 0..1; half-breadth; outward normal]. */
function girth(sec) {
  const L = Math.hypot(sec.T[0] - sec.B[0], sec.T[1] - sec.B[1]) || 0.01;
  const at = (t) => [t, sec.hk + (sec.hs - sec.hk) * (t + sec.b * 4 * t * (1 - t))];
  const N = 20, acc = [0];
  for (let i = 1; i <= N; i++) {
    const p = at((i - 1) / N), q = at(i / N);
    acc.push(acc[i - 1] + Math.hypot((q[0] - p[0]) * L, q[1] - p[1]));
  }
  const total = acc[N];
  return {
    total,
    /** Point g metres up the girth, pushed `off` metres out of the side; `side` is +1 to starboard, -1 to port. */
    point(g, side, off = 0) {
      let i = 0;
      while (i < N - 1 && acc[i + 1] < g) i++;
      const t = (i + (g - acc[i]) / (acc[i + 1] - acc[i])) / N;
      const [, a] = at(t);
      const p = at(Math.max(0, t - 0.01)), q = at(Math.min(1, t + 0.01));
      const dl = (q[0] - p[0]) * L, da = q[1] - p[1], k = Math.hypot(dl, da) || 1;
      const aa = a + (off * dl) / k, tt = t - (off * da) / k / L;
      return P(side * aa, sec.B[1] + (sec.T[1] - sec.B[1]) * tt, sec.B[0] + (sec.T[0] - sec.B[0]) * tt);
    },
  };
}

// The deck: the planks' top just under the sheer; the side girders stand this far in from the sheer (measured: 52 cm
// forward, 59 amidships, 48 aft).
const deckH = (s) => SHEER(s) - 0.045;
const gap = curve([[9, 0.52], [22, 0.59], [32, 0.46], [36, 0.46]]);
const girderOut = (s) => HALF(s) - gap(s);
const girderIn = (s) => girderOut(s) - 0.11;
const GIRDER = [9.3, 34.2];

// ---------------------------------------------------------------- pieces

const TU = 1.5, TV = 0.75; // one repeat of the wood along and across the grain, metres
const shade = (tint, k) => [tint[0] * k, tint[1] * k, tint[2] * k];

/** A surface P(i, j) over nu x nv cells with smooth normals; `out` points outward at its middle. `wrap` closes j. */
function sheet(geo, nu, nv, at, out, { wrap = false } = {}) {
  const base = geo.count, pts = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) pts.push(at(i, j));
  const p = (i, j) => pts[i * (nv + 1) + j][0];
  const mi = nu >> 1, mj = nv >> 1;
  const probe = cross(sub(p(Math.min(nu, mi + 1), mj), p(Math.max(0, mi - (mi === nu ? 1 : 0)), mj)), sub(p(mi, Math.min(nv, mj + 1)), p(mi, mj - (mj === nv ? 1 : 0))));
  const flip = dot(probe, out) < 0 ? -1 : 1;
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++) {
      const j0 = j > 0 ? j - 1 : wrap ? nv - 1 : 0, j1 = j < nv ? j + 1 : wrap ? 1 : nv;
      const n = norm(cross(sub(p(Math.min(nu, i + 1), j), p(Math.max(0, i - 1), j)), sub(p(i, j1), p(i, j0))));
      const [q, uv, c] = pts[i * (nv + 1) + j];
      geo.p.push(...q);
      geo.n.push(n[0] * flip, n[1] * flip, n[2] * flip);
      geo.uv.push(uv[0], uv[1]);
      geo.c.push(c[0], c[1], c[2], 1);
    }
  }
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = base + i * (nv + 1) + j, b = a + nv + 1, c = b + 1, d = a + 1;
      if (flip > 0) geo.i.push(a, c, b, a, d, c);
      else geo.i.push(a, b, c, a, c, d);
    }
  }
}

/** A flat four-sided face turned to `out`, its grain along a→b. */
function flat(geo, pts, out, seed, tints) {
  let [a, b, c, d] = pts;
  const t = Array.isArray(tints[0]) ? tints : [tints, tints, tints, tints];
  const lu = Math.hypot(...sub(b, a)) / TU, lv = Math.hypot(...sub(d, a)) / TV;
  const u = hash(seed, 1), v = hash(seed, 2);
  let uv = [[u, v], [u + lu, v], [u + lu, v + lv], [u, v + lv]], col = t;
  if (dot(cross(sub(b, a), sub(d, a)), out) < 0) {
    [a, b, c, d] = [b, a, d, c];
    uv = [uv[1], uv[0], uv[3], uv[2]];
    col = [t[1], t[0], t[3], t[2]];
  }
  geo.quad(a, b, c, d, uv, col);
}

/** A squared timber from a to b, w wide and t deep (`up` is the side its depth is measured along). */
function timber(geo, a, b, w, t, tint, seed, { up = [0, 1, 0], bottom = true, ends = true } = {}) {
  const d = norm(sub(b, a)), side = norm(cross(up, d)), top = cross(d, side);
  const c = (p, i, j) => add(p, add(mul(side, (i * w) / 2), mul(top, (j * t) / 2)));
  const k = shade(tint, 0.86 + 0.28 * hash(seed, 7));
  flat(geo, [c(a, -1, 1), c(b, -1, 1), c(b, 1, 1), c(a, 1, 1)], top, seed, k);
  if (bottom) flat(geo, [c(a, -1, -1), c(b, -1, -1), c(b, 1, -1), c(a, 1, -1)], mul(top, -1), seed + 1, shade(k, 0.6));
  flat(geo, [c(a, 1, -1), c(b, 1, -1), c(b, 1, 1), c(a, 1, 1)], side, seed + 2, shade(k, 0.92));
  flat(geo, [c(a, -1, -1), c(b, -1, -1), c(b, -1, 1), c(a, -1, 1)], mul(side, -1), seed + 3, shade(k, 0.92));
  if (ends) {
    flat(geo, [c(a, -1, -1), c(a, 1, -1), c(a, 1, 1), c(a, -1, 1)], mul(d, -1), seed + 4, shade(k, 0.7));
    flat(geo, [c(b, -1, -1), c(b, 1, -1), c(b, 1, 1), c(b, -1, 1)], d, seed + 5, shade(k, 0.7));
  }
}

/** A round piece through rings [{ c, x, y }] (centre and two half-axes), closed at its ends if asked. */
function round(geo, rings, sides, tint, seed, { caps = [false, false], tile = [TU, TV] } = {}) {
  let len = 0;
  const along = rings.map((r, i) => (len += i ? Math.hypot(...sub(r.c, rings[i - 1].c)) : 0));
  const u0 = hash(seed, 3), v0 = hash(seed, 4), k = shade(tint, 0.86 + 0.28 * hash(seed, 7));
  const girthOf = Math.max(...rings.map((r) => Math.hypot(...r.x))) * 2 * Math.PI;
  const vn = Math.max(1, Math.round(girthOf / tile[1] * 2)) / 2;
  const at = (i, j) => {
    const r = rings[i], t = (j / sides) * 2 * Math.PI;
    const q = r.q ? (Math.abs(Math.cos(t)) ** r.q + Math.abs(Math.sin(t)) ** r.q) ** (-1 / r.q) : 1;
    return [add(r.c, add(mul(r.x, q * Math.cos(t)), mul(r.y, q * Math.sin(t)))), [u0 + along[i] / tile[0], v0 + (j / sides) * vn], shade(k, r.k ?? 1)];
  };
  const m = rings.length >> 1;
  sheet(geo, rings.length - 1, sides, at, sub(at(m, sides >> 1)[0], rings[m].c), { wrap: true });
  caps.forEach((on, e) => {
    if (!on) return;
    const i = e ? rings.length - 1 : 0, r = rings[i], out = e ? sub(r.c, rings[i - 1].c) : sub(r.c, rings[1].c);
    for (let j = 0; j < sides; j += 2) flat(geo, [r.c, at(i, j)[0], at(i, j + 1)[0], at(i, (j + 2) % sides)[0]], out, seed + j, shade(k, (r.k ?? 1) * 0.8));
  });
}

/** A round pole from a to b, tapering. */
function pole(geo, a, b, ra, rb, tint, seed, sides = 8, caps = [false, true]) {
  const d = norm(sub(b, a)), x = norm(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)), y = cross(d, x);
  round(geo, [{ c: a, x: mul(x, ra), y: mul(y, ra) }, { c: b, x: mul(x, rb), y: mul(y, rb) }], sides, tint, seed, { caps });
}

/** A slender column with a papyrus-bud head, standing at `foot`, `len` tall. */
function column(geo, foot, len, r, tint, seed, sides = 7, lean = 0) {
  const prof = [[0, 1.08], [len * 0.5, 1.02], [len - 0.23, 0.92], [len - 0.215, 1.2], [len - 0.19, 1.2], [len - 0.18, 1.5], [len - 0.13, 1.68], [len - 0.06, 1.35], [len, 0.95]];
  round(geo, prof.map(([y, k]) => ({ c: add(foot, [(lean * y) / len, y, 0]), x: [r * k, 0, 0], y: [0, 0, r * k] })), sides, tint, seed);
}

/** Turns of rope round a pole: along axis a→b, radius r, in ridges. */
function coil(geo, a, b, r, turns, seed) {
  const d = sub(b, a), n = norm(d), x = norm(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)), y = cross(n, x);
  const rings = [];
  for (let i = 0; i <= turns * 2; i++) {
    const end = i === 0 || i === turns * 2;
    const k = end ? r * 0.6 : r + (i % 2 ? 0.012 : 0);
    rings.push({ c: add(a, mul(d, i / (turns * 2))), x: mul(x, k), y: mul(y, k), k: i % 2 ? 1 : 0.55 });
  }
  round(geo, rings, 8, [1, 1, 1], seed, { tile: [0.4, 0.15] });
}

/** A band of rope over a squared timber whose corners (a ring of points) are given, `w` wide along `dir`. */
function band(geo, ring, dir, w, seed) {
  const k = 0.82 + 0.3 * hash(seed, 9);
  let l = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i], b = ring[i + 1], e = mul(dir, w / 2);
    const mid = mul(add(ring[0], ring[ring.length - 1]), 0.5), out = sub(mul(add(a, b), 0.5), mid);
    const L = Math.hypot(...sub(b, a));
    let q = [sub(a, e), sub(b, e), add(b, e), add(a, e)];
    // The scan's strands run along v here, across the band's width five or six turns of rope.
    let uv = [[0, l / 0.3], [0, (l + L) / 0.3], [w / 0.09, (l + L) / 0.3], [w / 0.09, l / 0.3]];
    if (dot(cross(sub(q[1], q[0]), sub(q[3], q[0])), out) < 0) {
      q = [q[1], q[0], q[3], q[2]];
      uv = [uv[1], uv[0], uv[3], uv[2]];
    }
    geo.quad(q[0], q[1], q[2], q[3], uv, k);
    l += L;
  }
}

// ---------------------------------------------------------------- the ship

// Wood tints over the scan's cedar: the outside of the hull, the cabin's paler boards, the worn deck, poles.
const HULL = [0.95, 0.93, 0.92], CABIN = [1.08, 1.0, 0.88], DECK = [0.82, 0.86, 0.92], POLE = [0.96, 0.93, 0.88];
// The rows of planks, as fractions of the girth from the bottom's edge to the sheer, and the pieces each row is made of.
const ROWS = [0, 0.175, 0.415, 0.59, 0.812, 1];
const SCARFS = [[14.2, 27.6], [21.4], [], [24.6], [12.6, 26.4]];

function buildHull(wood) {
  /** The side's planks from section to section, `rows` of them, standing `off` out. */
  const side = (secs, rows, off, tint, seed, scarfs = []) => {
    const gs = secs.map(girth);
    let run = 0;
    const u = secs.map((c, i) => (run += i ? Math.hypot(c.T[0] + c.B[0] - secs[i - 1].T[0] - secs[i - 1].B[0], c.T[1] + c.B[1] - secs[i - 1].T[1] - secs[i - 1].B[1]) / 2 : 0));
    for (const sd of [1, -1]) {
      for (let r = 0; r < rows.length - 1; r++) {
        // Across a plank: sunk and dark at its edges, where the seam is; rounded; flat between.
        const across = [[0, 0, -0.02, 0.22], [0, 0.007, -0.004, 0.6], [0, 0.03, 0, 0.95], [0.5, 0, 0.003, 1], [1, -0.03, 0, 0.95], [1, -0.007, -0.004, 0.6], [1, 0, -0.02, 0.22]];
        const ss = seed + r * 17 + (sd > 0 ? 0 : 500);
        sheet(wood, secs.length - 1, across.length - 1, (i, j) => {
          const [f, d, o, k] = across[j];
          const g0 = rows[r] * gs[i].total, g1 = rows[r + 1] * gs[i].total;
          const edge = Math.min(1, (g1 - g0) / 0.12);
          const g = Math.max(0, Math.min(gs[i].total, g0 + (g1 - g0) * f + d * edge));
          const piece = (scarfs[r] ?? []).filter((x) => x < secs[i].T[0]).length;
          const tone = (0.84 + 0.26 * hash(ss, piece, 3)) * (0.8 + 0.4 * fbm(u[i] * 1.3, g * 4, 2.2, ss));
          // The top and bottom rows' outer edges are the sheer and the corner of the bottom: no seam there.
          const open = (j === 0 && r === 0) || (j === across.length - 1 && r === rows.length - 2);
          return [gs[i].point(g, sd, off + (open ? 0 : o)), [u[i] / TU + hash(ss, 1), (g - g0) / TV + hash(ss, 2)], shade(tint, tone * (open ? 0.9 : k))];
        }, [sd, -0.2, 0]);
      }
    }
    // The flat bottom.
    sheet(wood, secs.length - 1, 2, (i, j) => [gs[i].point(0, j - 1 || 1, off).map((v, x) => (x === 0 ? v * Math.abs(j - 1) : v)), [u[i] / TU, j * 0.4], shade(tint, 0.6)], [0, -1, 0]);
    return { gs, u };
  };
  side(mainSections, ROWS, 0, HULL, 11, SCARFS);
  const sleeves = [[[...bowFan], 71], [sternFan, 91]];
  for (const [secs, seed] of sleeves) {
    const { gs, u } = side(secs, [0, 0.47, 1], 0.045, [HULL[0] * 1.04, HULL[1] * 0.99, HULL[2] * 0.95], seed);
    // Their closed tops.
    sheet(wood, secs.length - 1, 4, (i, j) => {
      const e = gs[i].point(gs[i].total, 1, 0.045);
      return [[e[0] * (j / 2 - 1), e[1], e[2]], [u[i] / TU + 0.3, (e[0] * j) / TV], shade(HULL, 0.9 * (0.85 + 0.3 * fbm(u[i], j, 1.1, seed)))];
    }, [0, 1, 0]);
    // Their open edge, standing proud of the planks they slide over.
    const e = seed === 71 ? secs.length - 1 : 0, sgn = seed === 71 ? -1 : 1;
    for (const sd of [1, -1]) {
      for (let j = 0; j < 8; j++) {
        const q = [j / 8, (j + 1) / 8].map((f) => f * gs[e].total);
        flat(wood, [gs[e].point(q[0], sd, -0.01), gs[e].point(q[1], sd, -0.01), gs[e].point(q[1], sd, 0.045), gs[e].point(q[0], sd, 0.045)], [0, 0, sgn], 5 + j, shade(HULL, 0.45));
      }
    }
  }
  // The top edge of the sides and their inner faces, going down into the dark of the hold.
  const n = mainSections.length - 1;
  for (const sd of [1, -1]) {
    sheet(wood, n, 1, (i, j) => {
      const c = mainSections[i];
      return [P(sd * (c.hs - j * 0.13), c.T[1], c.T[0]), [c.T[0] / TU, j * 0.17 + 0.4], shade(HULL, 1.0 - j * 0.12)];
    }, [0, 1, 0]);
    sheet(wood, n, 3, (i, j) => {
      const c = mainSections[i], t = 1 - j * 0.16;
      return [P(sd * Math.max(0.02, c.hk + (c.hs - c.hk) * (t + c.b * 4 * t * (1 - t)) - 0.13), c.B[1] + (c.T[1] - c.B[1]) * t, c.T[0]), [c.T[0] / TU, j * 0.4], shade(HULL, [0.6, 0.28, 0.14, 0.08][j])];
    }, [-sd, 0.3, 0]);
  }
  sheet(wood, n, 2, (i, j) => {
    const c = mainSections[i], t = 0.5;
    return [P((j - 1) * Math.max(0.02, c.hk + (c.hs - c.hk) * (t + c.b) - 0.1), c.B[1] + (c.T[1] - c.B[1]) * t, c.T[0]), [c.T[0] / TU, j], shade(HULL, 0.07)];
  }, [0, 1, 0]);

  // The hooked scarfs where a row's planks meet end to end: a dark line crossing the row in an S.
  SCARFS.forEach((list, r) => list.forEach((s0, q) => {
    for (const sd of [1, -1]) {
      const path = [[-0.55, 0.02], [-0.42, 0.16], [-0.2, 0.4], [0.02, 0.46], [0.06, 0.54], [0.28, 0.6], [0.44, 0.82], [0.55, 0.98]];
      const w = 0.011;
      sheet(wood, path.length - 1, 1, (i, j) => {
        const s = s0 + path[i][0] * (q % 2 ? -1 : 1), g = girth(sectionAt(s));
        const f = ROWS[r] + (ROWS[r + 1] - ROWS[r]) * path[i][1];
        return [g.point(f * g.total + (j ? w : -w), sd, 0.005), [0, 0], [0.12, 0.11, 0.1]];
      }, [sd, -0.2, 0]);
    }
  }));
  // The curved battens over the rope that ties each sleeve on.
  for (const s0 of [5.0, 37.95]) {
    for (const sd of [1, -1]) {
      const g = [girth(sectionAt(s0 - 0.11)), girth(sectionAt(s0 + 0.11))];
      const lean = s0 < 20 ? -0.18 : 0.3;
      const at = (i, j) => {
        const f = 0.22 + (0.72 * i) / 6, s = s0 + (j < 2 ? -0.1 : 0.1) + lean * (f - 0.58), gg = girth(sectionAt(s));
        return [gg.point(f * gg.total, sd, j === 1 || j === 2 ? 0.075 : -0.01), [i * 0.15, j * 0.15], shade(HULL, (j === 1 || j === 2 ? 1.02 : 0.5) * (i % 6 ? 1 : 0.75))];
      };
      sheet(wood, 6, 3, at, [sd, -0.2, 0]);
      for (const i of [0, 6]) flat(wood, [0, 1, 2, 3].map((j) => at(i, j)[0]), [0, i ? 1 : -1, 0], 8, shade(HULL, 0.5));
    }
  }
}

function buildPosts(wood) {
  // The stem: from a flat foot as wide as the bow's top, tapering to a round neck, then the flare of the papyrus
  // flower, 2.6 m up.
  const stem = [
    [-0.1, 0.275, 0.27, 0.145], [0, 0.275, 0.27, 0.155], [0.14, 0.24, 0.25, 0.157], [0.35, 0.185, 0.22, 0.153], [0.7, 0.11, 0.182, 0.147], [1.15, 0.035, 0.155, 0.142],
    [1.6, -0.04, 0.138, 0.137], [1.93, -0.095, 0.13, 0.13], [1.95, -0.098, 0.119, 0.119], [2.04, -0.113, 0.119, 0.119], [2.055, -0.115, 0.126, 0.126], [2.08, -0.119, 0.118, 0.118],
    [2.105, -0.123, 0.125, 0.125], [2.13, -0.127, 0.117, 0.117], [2.25, -0.148, 0.12, 0.12], [2.38, -0.17, 0.136, 0.136], [2.48, -0.188, 0.16, 0.16], [2.56, -0.204, 0.195, 0.195], [2.585, -0.208, 0.205, 0.205], [2.615, -0.213, 0.2, 0.2],
  ];
  round(wood, stem.map(([y, s, x, w]) => ({ c: P(0, 4.2 + y, s), x: [0, 0, x], y: [w, 0, 0], q: 2 + 2.5 * Math.max(0, 1 - y / 0.9) })), 20, [1.0, 0.93, 0.87], 301, { caps: [false, true] });
  // The stern's stalk: out of the stern's head, forward and up over the deck, to its flower.
  const line = [[42.5, 6.6, 0.22, 0.16], [42.25, 6.66, 0.2, 0.165], [41.95, 6.68, 0.175, 0.16], [41.55, 6.73, 0.155, 0.15], [41.15, 6.84, 0.142, 0.14], [40.78, 6.99, 0.132, 0.13], [40.45, 7.17, 0.122, 0.122], [40.25, 7.3, 0.114, 0.114], [40.235, 7.31, 0.122, 0.122], [40.2, 7.335, 0.114, 0.114], [40.185, 7.345, 0.122, 0.122], [40.15, 7.37, 0.113, 0.113], [40.06, 7.435, 0.12, 0.12], [39.98, 7.5, 0.14, 0.14], [39.91, 7.555, 0.175, 0.175], [39.87, 7.588, 0.2, 0.2], [39.845, 7.608, 0.195, 0.195]];
  round(wood, line.map(([s, h, r, w], i) => {
    const p = line[Math.max(0, i - 1)], q = line[Math.min(line.length - 1, i + 1)];
    const d = norm([0, q[1] - p[1], -(q[0] - p[0])]);
    return { c: P(0, h, s), x: [0, d[2] * r, -d[1] * r], y: [w, 0, 0] };
  }), 14, [1.0, 0.93, 0.87], 302, { caps: [false, true] });
}

function buildDeck(wood, rope) {
  // Dark under the planks, so the joints between them read as gaps.
  const inner = (s) => (s > GIRDER[0] && s < GIRDER[1] ? girderIn(s) + 0.05 : HALF(s) - 0.15);
  const tone = (s) => (s > CABIN_S[0] && s < CABIN_S[1] ? 0.5 : 1);
  const under = (s0, s1) => sheet(wood, 24, 1, (i, j) => {
    const s = s0 + ((s1 - s0) * i) / 24;
    return [P((j * 2 - 1) * (inner(s) - 0.02), deckH(s) - 0.05, s), [s, j], [0.07, 0.06, 0.06]];
  }, [0, 1, 0]);
  under(4.16, 9.29);
  under(GIRDER[0] + 0.01, GIRDER[1] - 0.01);
  under(GIRDER[1], 38.5);
  /** A hatch of `n` boards side by side from s0 to s1, at height `up` over the deck line. */
  const hatch = (s0, s1, n, seed, up = 0) => {
    const w = Array.from({ length: n }, (_, i) => 0.75 + 0.5 * hash(seed, i));
    const sum = w.reduce((a, b) => a + b, 0);
    let f = -1;
    for (let i = 0; i < n; i++) {
      const f0 = f, f1 = (f += (2 * w[i]) / sum);
      const t = (0.8 + 0.36 * hash(seed, i, 5));
      const lift = up + 0.008 * hash(seed, i, 6), k = [s0 + 0.006 + 0.012 * hash(seed, i, 8), s1 - 0.006 - 0.012 * hash(seed, i, 9)];
      const c = (s, g, d) => P(inner(s) * g + d, deckH(s) + lift, s);
      const e = 0.005;
      flat(wood, [c(k[0], f0, e), c(k[1], f0, e), c(k[1], f1, -e), c(k[0], f1, -e)], [0, 1, 0], seed * 31 + i, shade(DECK, t * tone((s0 + s1) / 2)));
    }
  };
  for (let q = 0; q < 12; q++) {
    const L = (GIRDER[1] - GIRDER[0]) / 12, s0 = GIRDER[0] + q * L;
    hatch(s0, s0 + L, Math.max(6, Math.round((2 * girderIn(s0 + L / 2)) / 0.3)), 400 + q);
  }
  hatch(4.16, 6.75, 5, 430);
  hatch(6.75, 9.28, 7, 431);
  hatch(GIRDER[1], 36.4, 6, 432);
  hatch(36.4, 38.6, 4, 433);

  for (const sd of [1, -1]) {
    // The side girder.
    const n = 30, at = (i) => GIRDER[0] + ((GIRDER[1] - GIRDER[0]) * i) / n;
    const run = (a0, h0, a1, h1, out, k, seed) => sheet(wood, n, 1, (i, j) => {
      const s = at(i);
      return [P(sd * (j ? a1(s) : a0(s)), deckH(s) + (j ? h1 : h0), s), [s / TU + seed * 0.37, j * 0.36 + seed * 0.21], shade(HULL, k * (0.82 + 0.36 * fbm(s, j, 2.4, seed)))];
    }, out);
    run(girderOut, -0.07, girderOut, 0.21, [sd, 0, 0], 0.95, 61);
    run(girderIn, 0.21, girderOut, 0.21, [0, 1, 0], 1.05, 62);
    run(girderIn, -0.07, girderIn, 0.21, [-sd, 0, 0], 0.9, 63);
    for (const [s, z] of [[GIRDER[0], 1], [GIRDER[1], -1]]) {
      flat(wood, [P(sd * girderIn(s), deckH(s) - 0.07, s), P(sd * girderOut(s), deckH(s) - 0.07, s), P(sd * girderOut(s), deckH(s) + 0.21, s), P(sd * girderIn(s), deckH(s) + 0.21, s)], [0, 0, z], 64, shade(HULL, 0.8));
    }
    // The deck beams' ends, between girder and side, and the rope that ties the girder to every second one.
    const beams = 48;
    for (let i = 0; i < beams; i++) {
      const s = GIRDER[0] + 0.3 + ((GIRDER[1] - GIRDER[0] - 0.6) * i) / (beams - 1);
      const t = shade(HULL, 0.8);
      const h = SHEER(s) - 0.12;
      timber(wood, P(sd * (girderOut(s) - 0.05), h, s), P(sd * (HALF(s) - 0.11), h, s), 0.115, 0.115, t, 700 + i, { ends: false });
      if (i % 2 === 0) {
        const g0 = girderIn(s) - 0.012, g1 = girderOut(s) + 0.012, d = deckH(s);
        band(rope, [P(sd * g0, d, s), P(sd * g0, d + 0.222, s), P(sd * g1, d + 0.222, s), P(sd * g1, d - 0.12, s)], [0, 0, 1], 0.07, 800 + i);
      }
      // The short rope-wound stays seen under the beams.
      if (i % 2) pole(rope, P(sd * (girderOut(s) + 0.02), h + 0.12, s + 0.26), P(sd * (girderOut(s) + 0.24), h - 0.1, s + 0.18), 0.022, 0.022, [0.5, 0.48, 0.45], 900 + i, 5, [false, false]);
    }
  }
  // The gangway to starboard, just ahead of the cabin.
  const g0 = 20.6, g1 = 22.68, a0 = girderIn(21.2) - 0.1;
  for (let i = 0; i < 7; i++) {
    const s = g0 + ((g1 - g0) * (i + 0.5)) / 7;
    timber(wood, P(a0 + 0.05 * hash(i, 3), deckH(21.2) + 0.275, s), P(a0 + 1.84 - 0.06 * hash(i, 4), deckH(21.2) + 0.275, s), (g1 - g0) / 7 - 0.012, 0.05, shade(DECK, 1.05), 950 + i, { up: [0, 1, 0] });
  }
  for (const a of [a0 + 0.25, a0 + 1.55]) timber(wood, P(a, deckH(21.2) + 0.215, g0 + 0.05), P(a, deckH(21.2) + 0.215, g1 - 0.05), 0.1, 0.07, shade(HULL, 0.8), 960);
  // The pole across the stern that the steering oars hang from.
  pole(wood, P(-0.86, SHEER(38.75) + 0.075, 38.75), P(0.86, SHEER(38.75) + 0.075, 38.75), 0.07, 0.075, shade(POLE, 0.75), 970, 8, [true, true]);
}

/** The small canopy on the bow: five slender papyrus-bud columns a side on a frame, and a roof of boards. */
function buildCanopy(wood, rope) {
  const s0 = 7.2, s1 = 9.36, w = (s) => 0.56 + ((s - s0) / (s1 - s0)) * 0.08;
  const roof = 4.19;
  for (const sd of [1, -1]) {
    timber(wood, P(sd * w(s0), deckH(s0) + 0.06, s0 - 0.1), P(sd * w(s1), deckH(s1) + 0.06, s1 + 0.1), 0.1, 0.1, shade(POLE, 0.9), 1001 + sd);
    for (let i = 0; i < 5; i++) {
      const s = s0 + ((s1 - s0) * i) / 4, foot = P(sd * w(s), deckH(s) + 0.1, s);
      column(wood, foot, roof - deckH(s) - 0.1, 0.027, POLE, 1010 + i * 2 + sd, 7);
      if (i === 1 || i === 3) {
        const a = w(s - 0.2), y = deckH(s - 0.2);
        band(rope, [P(sd * (a - 0.065), y, s - 0.2), P(sd * (a - 0.062), y + 0.118, s - 0.2), P(sd * (a + 0.062), y + 0.118, s - 0.2), P(sd * (a + 0.065), y, s - 0.2)], [0, 0, 1], 0.05, 1030 + i);
      }
    }
  }
  for (const s of [s0 - 0.08, s1 + 0.08]) timber(wood, P(-w(s), deckH(s) + 0.06, s), P(w(s), deckH(s) + 0.06, s), 0.1, 0.1, shade(POLE, 0.9), 1040);
  // Roof: an arched beam at each end and the middle, boards over them.
  const arch = (a, hw) => 0.11 * (1 - (a / hw) ** 2);
  const e0 = s0 - 0.12, e1 = s1 + 0.12;
  const n = 7;
  for (let j = 0; j < n; j++) {
    const at = (s, f, up) => { const hw = w(s) + 0.06, a = -hw + 2 * hw * f; return P(a, roof + 0.07 + arch(a, hw) + up, s); };
    const f0 = j / n + 0.004, f1 = (j + 1) / n - 0.004, t = 0.85 + 0.3 * hash(j, 77), x0 = e0 - 0.05 * hash(j, 5), x1 = e1 + 0.05 * hash(j, 6);
    flat(wood, [at(x0, f0, 0.035), at(x1, f0, 0.035), at(x1, f1, 0.035), at(x0, f1, 0.035)], [0, 1, 0], 1050 + j, shade(DECK, t));
    flat(wood, [at(x0, f0, 0), at(x1, f0, 0), at(x1, f1, 0), at(x0, f1, 0)], [0, -1, 0], 1060 + j, shade(POLE, t * 0.55));
    flat(wood, [at(x0, f0, 0), at(x0, f1, 0), at(x0, f1, 0.035), at(x0, f0, 0.035)], [0, 0, 1], 1070 + j, shade(POLE, 0.7));
    flat(wood, [at(x1, f0, 0), at(x1, f1, 0), at(x1, f1, 0.035), at(x1, f0, 0.035)], [0, 0, -1], 1070 + j, shade(POLE, 0.7));
    if (j === 0 || j === n - 1) { const f = j ? f1 : f0; flat(wood, [at(x0, f, 0), at(x1, f, 0), at(x1, f, 0.035), at(x0, f, 0.035)], [j ? 1 : -1, 0, 0], 1080, shade(POLE, 0.7)); }
  }
  for (const s of [s0, (s0 + s1) / 2, s1]) archedBeam(wood, s, w(s) + 0.05, roof + 0.035, 0.11, 0.06, 0.06, POLE, 1090 + s);
  for (const sd of [1, -1]) timber(wood, P(sd * w(s0), roof + 0.02, s0 - 0.1), P(sd * w(s1), roof + 0.02, s1 + 0.1), 0.06, 0.05, POLE, 1095 + sd);
}

/** A beam across the ship at s, arched `rise` at its middle. */
function archedBeam(geo, s, hw, h, rise, w, t, tint, seed, n = 6) {
  const y = (a) => h + rise * (1 - (a / hw) ** 2);
  const k = shade(tint, 0.86 + 0.28 * hash(seed, 7));
  const at = (dh, ds) => (i) => { const a = -hw + (2 * hw * i) / n; return P(a, y(a) + dh, s + ds); };
  const strip = (p, q, out, m) => sheet(geo, n, 1, (i, j) => [(j ? q : p)(i), [((2 * hw) * i) / n / TU + hash(seed), j * 0.12 + hash(seed, 5)], shade(k, m)], out);
  strip(at(t / 2, -w / 2), at(t / 2, w / 2), [0, 1, 0], 1);
  strip(at(-t / 2, -w / 2), at(-t / 2, w / 2), [0, -1, 0], 0.55);
  strip(at(-t / 2, -w / 2), at(t / 2, -w / 2), [0, 0, 1], 0.9);
  strip(at(-t / 2, w / 2), at(t / 2, w / 2), [0, 0, -1], 0.9);
  for (const i of [0, n]) flat(geo, [at(-t / 2, -w / 2)(i), at(-t / 2, w / 2)(i), at(t / 2, w / 2)(i), at(t / 2, -w / 2)(i)], [i ? 1 : -1, 0, 0], seed, shade(k, 0.7));
}

// The cabin: its front and back along s, half-width and height (measured: 9.10 m long; 4.14 m wide and 2.50 high
// forward, 2.75 and 2.17 aft), and the wall inside that makes its antechamber (2.00 m long).
const CABIN_S = [23.15, 32.15], INNER = 25.15;
const cabinK = (s) => (s - CABIN_S[0]) / (CABIN_S[1] - CABIN_S[0]);
const cabinHalf = (s) => 2.07 - 0.76 * cabinK(s);
const cabinH = (s) => 2.5 - 0.33 * cabinK(s);
const eaves = (s) => deckH(s) + cabinH(s);
// Door openings, across the ship (a), starboard positive.
const DOORS = { front: [-1.36, -0.4], inner: [0.45, 1.3], back: [0.18, 1.02] };

function buildCabin(wood) {
  /** A board or rail in a wall: at(u, v, o) gives its points; the outside lit, the inside dark. */
  const piece = (at, u0, u1, v0, v1, o0, o1, tint, seed, across, dark = 0.55) => {
    const k = shade(tint, 0.82 + 0.34 * hash(seed, 7));
    const out = (o) => [at(u0, v0, o), at(u1, v0, o), at(u1, v1, o), at(u0, v1, o)];
    const f = out(o1), b = out(o0), n = sub(f[0], b[0]);
    // Grain along the board: upright boards run up.
    const turn = (q) => (across ? q : [q[0], q[3], q[2], q[1]]);
    flat(wood, turn(f), n, seed, k);
    flat(wood, turn(b), mul(n, -1), seed + 1, shade(k, dark));
    const e = sub(f[1], f[0]), up = sub(f[3], f[0]);
    if (across) {
      flat(wood, [b[3], b[2], f[2], f[3]], up, seed, k);
      flat(wood, [b[0], b[1], f[1], f[0]], mul(up, -1), seed, shade(k, 0.6));
    } else {
      // Between two boards the joint is dark; a frame's edge is not.
      const edge = o1 < 0.02 ? 0.3 : 0.85;
      flat(wood, [b[1], b[2], f[2], f[1]], e, seed, shade(k, edge));
      flat(wood, [b[0], b[3], f[3], f[0]], mul(e, -1), seed, shade(k, edge));
    }
  };
  // The sides: five panels each, of upright boards in a frame with two rails across.
  const L = CABIN_S[1] - CABIN_S[0];
  for (const sd of [1, -1]) {
    for (let p = 0; p < 5; p++) {
      const s0 = CABIN_S[0] + (L * p) / 5, w = L / 5;
      const at = (u, v, o) => { const s = s0 + u * w; return P(sd * (cabinHalf(s) + o), deckH(s) - 0.03 + v * (cabinH(s) + 0.03), s); };
      const id = 1200 + p * 40 + (sd > 0 ? 0 : 400);
      for (let b = 0; b < 4; b++) piece(at, 0.05 + b * 0.225 + 0.003, 0.05 + (b + 1) * 0.225 - 0.004 - 0.005 * hash(id, b), 0.02, 0.98, -0.02, 0.012, CABIN, id + b, false);
      for (const u of [0, 0.945]) piece(at, u + 0.002, u + 0.053, 0, 1, -0.03, 0.022, shade(CABIN, 0.95), id + 10 + u * 4, false);
      for (const [v0, v1] of [[0, 0.04], [0.335, 0.372], [0.655, 0.692], [0.945, 1]]) piece(at, 0.053, 0.945, v0, v1, 0.012, 0.034, shade(CABIN, 0.7), id + 20 + v0 * 10, true);
    }
  }
  // The walls across: front, inner and back, each with its doorway.
  const wall = (s0, out, [d0, d1], seed, { lintel = 0.28, sill = 0.1, mid = null, dark = 0.55, facing = 1 } = {}) => {
    const hw = cabinHalf(s0) + (out ? 0.03 : -0.02), H = cabinH(s0) + 0.03;
    const at = (a, v, o) => P(a, deckH(s0) - 0.03 + v, s0 - o * facing);
    const run = (a0, a1, id) => {
      const n = Math.max(1, Math.round((a1 - a0) / 0.31));
      for (let i = 0; i < n; i++) piece(at, a0 + ((a1 - a0) * i) / n + 0.006, a0 + ((a1 - a0) * (i + 1)) / n - 0.006, 0.03, H - 0.05, -0.02, 0.012, shade(CABIN, dark === 0.55 ? 1 : 0.5), id + i, false, dark);
      piece(at, a0, a1, 0, sill, 0.012, 0.04, shade(CABIN, 0.8), id + 30, true, dark);
      if (mid && a1 - a0 > 1) piece(at, a0, a1, H * 0.5, H * 0.5 + 0.11, 0.012, 0.04, shade(CABIN, 1.1), id + 31, true, dark);
    };
    run(-hw + 0.13, d0 - 0.09, seed);
    run(d1 + 0.09, hw - 0.13, seed + 50);
    for (const [a0, a1] of [[-hw, -hw + 0.13], [hw - 0.13, hw], [d0 - 0.09, d0], [d1, d1 + 0.09]]) piece(at, a0, a1, 0, H - 0.02, -0.03, 0.025, shade(CABIN, dark === 0.55 ? 1 : 0.5), seed + 60 + a0 * 3, false, dark);
    piece(at, -hw - 0.03, hw + 0.03, H - lintel, H + 0.02, -0.05, 0.07, shade(CABIN, dark === 0.55 ? 1.02 : 0.5), seed + 80, true, dark);
  };
  wall(CABIN_S[0], true, DOORS.front, 2100);
  wall(INNER, false, DOORS.inner, 2200, { dark: 0.9 });
  wall(CABIN_S[1], true, DOORS.back, 2300, { facing: -1, mid: true });
  // Door leaves standing open inwards.
  const leaf = (s0, a, dir, w, seed) => {
    const at = (u, v, o) => P(a + o, deckH(s0 + u) + v, s0 + dir * u);
    for (let i = 0; i < 2; i++) piece(at, (w * i) / 2 + 0.003, (w * (i + 1)) / 2 - 0.003, 0.03, 2.08, -0.015, 0.015, shade(CABIN, 0.6), seed + i, false, 0.7);
    for (const v of [0.3, 1.05, 1.8]) piece(at, 0.02, w - 0.02, v, v + 0.08, 0.015, 0.035, shade(CABIN, 0.55), seed + 5, true);
  };
  leaf(CABIN_S[0] + 0.06, DOORS.front[0] - 0.02, 1, 0.48, 2400);
  leaf(CABIN_S[0] + 0.06, DOORS.front[1] + 0.02, 1, 0.48, 2410);
  leaf(CABIN_S[1] - 0.06, DOORS.back[0] - 0.03, -1, 0.82, 2420);
  // The roof: boards fore and aft, arched across the ship, their undersides dark.
  const rise = 0.14;
  const roofAt = (s, f, up) => { const hw = cabinHalf(s) + 0.02; return P(hw * f, eaves(s) + 0.02 + rise * (1 - f * f) + up, s); };
  const n = 14;
  for (let j = 0; j < n; j++) {
    const f0 = -1 + (2 * j) / n, f1 = -1 + (2 * (j + 1)) / n;
    for (let q = 0; q < 4; q++) {
      const s0 = CABIN_S[0] + (L * q) / 4, s1 = CABIN_S[0] + (L * (q + 1)) / 4, t = 0.75 + 0.35 * hash(j, q, 41);
      flat(wood, [roofAt(s0, f0, 0.03), roofAt(s1, f0, 0.03), roofAt(s1, f1 - 0.006, 0.03), roofAt(s0, f1 - 0.006, 0.03)], [0, 1, 0], 2500 + j * 4 + q, shade(DECK, t));
      flat(wood, [roofAt(s0, f0, 0), roofAt(s1, f0, 0), roofAt(s1, f1, 0), roofAt(s0, f1, 0)], [0, -1, 0], 2600 + j * 4 + q, shade(CABIN, t * 0.45));
    }
    // The gables' slim arch over the end walls.
    for (const [s, z] of [[CABIN_S[0], 1], [CABIN_S[1], -1]]) flat(wood, [roofAt(s, f0, -0.02 - rise * (1 - f0 * f0)), roofAt(s, f1, -0.02 - rise * (1 - f1 * f1)), roofAt(s, f1, 0.03), roofAt(s, f0, 0.03)], [0, 0, z], 2700 + j, shade(CABIN, 0.8));
  }
  for (let p = 1; p < 5; p++) {
    const s = CABIN_S[0] + (L * p) / 5;
    archedBeam(wood, s, cabinHalf(s) - 0.02, eaves(s) - 0.05, rise, 0.1, 0.08, shade(CABIN, 0.42), 2750 + p);
  }
  // The ridge beam and the three palm columns under it.
  timber(wood, P(0, eaves(INNER) + rise - 0.14, INNER), P(0, eaves(CABIN_S[1]) + rise - 0.14, CABIN_S[1]), 0.12, 0.12, shade(CABIN, 0.42), 2760, { ends: false });
  for (const s of [26.75, 28.55, 30.35]) {
    const top = eaves(s) + rise - 0.2, len = top - deckH(s);
    const prof = [[0, 0.1], [0.07, 0.1], [0.08, 0.062], [len - 0.47, 0.05], [len - 0.46, 0.056], [len - 0.36, 0.056], [len - 0.35, 0.05], [len - 0.26, 0.056], [len - 0.16, 0.072], [len - 0.07, 0.096], [len - 0.01, 0.12], [len, 0.11]];
    round(wood, prof.map(([y, r]) => ({ c: P(0, deckH(s) + y, s), x: [r, 0, 0], y: [0, 0, r] })), 14, shade(CABIN, 0.75), 2780 + s);
  }
}

// The light frame over the cabin and the foredeck, that carried matting: columns, long rails, beams across.
const FRAME_FORE = [10.2, 12.15, 14.5, 16.85, 19.2, 21.2];
const railH = (s) => (s > CABIN_S[0] ? eaves(s) + 0.2 : 4.37 + (eaves(CABIN_S[0]) + 0.2 - 4.37) * Math.max(0, 1 - (CABIN_S[0] - s) / 3));
const railA = (s) => (s > CABIN_S[0] ? cabinHalf(s) + 0.13 : Math.min(girderIn(s) - 0.1, 2.2));

/** The lashing of a rail to the head of its column at s: turns round the head, and a strap over the rail. */
function lash(rope, s, sd) {
  const a = sd * railA(s), h = railH(s);
  coil(rope, P(a, h - 0.1, s), P(a, h - 0.04, s), 0.036, 3, s * 7 + sd);
  band(rope, [P(a - 0.043, h - 0.05, s), P(a - 0.043, h + 0.033, s), P(a + 0.043, h + 0.033, s), P(a + 0.043, h - 0.05, s)], [0, 0, 1], 0.05, s * 9 + sd);
}

function buildFrame(wood, rope) {
  for (const sd of [1, -1]) {
    for (let i = 0; i < 18; i++) {
      const s = CABIN_S[0] + 0.12 + ((CABIN_S[1] - CABIN_S[0] - 0.24) * i) / 17;
      const foot = Math.min(cabinHalf(s) + 0.24, girderOut(s) - 0.02);
      column(wood, P(sd * foot, deckH(s), s), railH(s) - 0.1 - deckH(s), 0.034, shade(CABIN, 1.12), 3000 + i * 2 + sd, 6, sd * (railA(s) - 0.02 - foot));
      timber(wood, P(sd * (railA(s) - 0.02), railH(s) - 0.1, s), P(sd * (railA(s) - 0.02), railH(s) - 0.028, s), 0.085, 0.085, shade(CABIN, 0.8), 3060 + i, { up: [0, 0, 1], ends: false });
    }
    for (const [i, s] of FRAME_FORE.entries()) {
      column(wood, P(sd * railA(s), deckH(s), s), railH(s) - 0.035 - deckH(s), 0.033, POLE, 3100 + i * 2 + sd, 8);
      lash(rope, s, sd);
    }
    // The long rails, in lapped lengths.
    const joints = [10.0, 16.9, 20.9, 24.5, 28, CABIN_S[1] + 0.15];
    for (let q = 0; q < joints.length - 1; q++) {
      const s0 = joints[q] - (q ? 0.25 : 0), s1 = joints[q + 1], up = q % 2 ? 0.055 : 0, steps = 3;
      for (let k = 0; k < steps; k++) {
        const x0 = s0 + ((s1 - s0) * k) / steps, x1 = s0 + ((s1 - s0) * (k + 1)) / steps;
        timber(wood, P(sd * railA(x0), railH(x0) + up, x0), P(sd * railA(x1), railH(x1) + up, x1), 0.075, 0.055, POLE, 3200 + q * 5 + k, { ends: k === 0 || k === steps - 1 });
      }
      if (q) coil(rope, P(sd * railA(s0 + 0.08), railH(s0 + 0.08) + 0.015, s0 + 0.06), P(sd * railA(s0 + 0.16), railH(s0 + 0.16) + 0.015, s0 + 0.18), 0.052, 5, 3250 + q);
    }
  }
  // Arched beams over the cabin's roof, one to each pair of columns.
  for (let i = 0; i < 18; i++) {
    const s = CABIN_S[0] + 0.12 + ((CABIN_S[1] - CABIN_S[0] - 0.24) * i) / 17;
    archedBeam(wood, s, railA(s) + 0.07, railH(s) - 0.065, 0.2, 0.09, 0.055, shade(POLE, 0.85), 3300 + i, 6);
  }
  // Over the foredeck: four across, lashed, and a pole down the middle from the cabin's roof.
  for (const [i, s] of [10.6, 13.6, 17.1, 20.0].entries()) {
    archedBeam(wood, s, railA(s) + 0.12, railH(s) + 0.06, 0.1, 0.07, 0.065, POLE, 3400 + i, 6);
    for (const sd of [1, -1]) coil(rope, P(sd * (railA(s) - 0.06), railH(s) + 0.03, s), P(sd * (railA(s) + 0.06), railH(s) + 0.03, s), 0.056, 4, 3420 + i);
    if (s > 15) coil(rope, P(0, railH(s) + 0.17, s - 0.07), P(0, railH(s) + 0.17, s + 0.07), 0.056, 4, 3430 + i);
  }
  timber(wood, P(0.02, railH(16.4) + 0.2, 16.2), P(-0.02, eaves(CABIN_S[0]) + 0.42, CABIN_S[0] + 0.3), 0.07, 0.065, POLE, 3440);
}

/** An oar from the top of its loom, down `dir`, `len` long, with its leaf-shaped blade edge-on to `wide`. */
function oar(wood, top, dir, len, wide, blade, seed) {
  const tip = add(top, mul(dir, len)), neck = add(top, mul(dir, len - blade));
  const x = norm(wide), y = norm(cross(dir, x));
  const tint = shade(POLE, 0.85);
  const ring = (d, r) => ({ c: add(top, mul(dir, d)), x: mul(x, r), y: mul(y, r) });
  round(wood, [ring(0, 0.034), ring(len * 0.3, 0.043), ring(len - blade - 0.4, 0.054), ring(len - blade + 0.1, 0.048), ring(len - blade * 0.5, 0.028), ring(len - 0.12, 0.01)], 8, tint, seed, { caps: [true, false] });
  // The blade: a long leaf, pointed, thickest down the middle.
  const prof = [[0, 0.035], [0.1, 0.085], [0.22, 0.14], [0.38, 0.185], [0.52, 0.19], [0.68, 0.165], [0.84, 0.1], [0.94, 0.045], [1, 0.004]];
  sheet(wood, prof.length - 1, 4, (i, j) => {
    const [q, w] = prof[i], e = [1, 0, -1, 0, 1][j], t = [0, 1, 0, -1, 0][j] * 0.02 * (1 - q * 0.6);
    return [add(add(neck, mul(sub(tip, neck), q)), add(mul(x, w * e), mul(y, t))), [q * (blade / TU), 0.3 + e * 0.25], shade(tint, j % 2 ? 1 : 0.85)];
  }, y, { wrap: false });
}

function buildOars(wood, rope) {
  // Five pairs forward, lashed to the girders and crossed over the deck as they are in the museum: measured lengths
  // 6.58 m to 8.35 m; which is where is an estimate.
  const row = [[11.8, 6.58], [13.8, 7.1], [15.8, 7.6], [17.7, 8.0], [19.6, 8.35]];
  for (const [i, [s, len]] of row.entries()) {
    for (const sd of [1, -1]) {
      const a = girderOut(s) + 0.07, h = deckH(s) + 0.2;
      const lash = P(sd * a, h, s);
      const dir = norm([sd * 0.585, -0.81, 0.03 * sd + 0.05]);
      const below = 2.2;
      const top = sub(lash, mul(dir, len - below));
      oar(wood, top, dir, len, [0, 0, 1], 1.72, 4000 + i * 2 + sd);
      coil(rope, sub(lash, mul(dir, 0.09)), add(lash, mul(dir, 0.09)), 0.062, 6, 4050 + i);
      // The tie back to the girder.
      const g = P(sd * (girderIn(s) + 0.05), deckH(s) + 0.2, s + 0.14);
      pole(rope, lash, g, 0.035, 0.02, [0.9, 0.9, 0.9], 4060 + i, 5, [false, false]);
      pole(rope, lash, P(sd * (girderOut(s) + 0.02), deckH(s) + 0.02, s - 0.12), 0.03, 0.02, [0.8, 0.8, 0.8], 4070 + i, 5, [false, false]);
      if (sd > 0) {
        const d = a / 0.585, c = sub(lash, mul(dir, d));
        coil(rope, sub(c, mul(dir, 0.07)), add(c, mul(dir, 0.07)), 0.066, 5, 4080 + i);
      }
    }
  }
  // The two steering oars, upright at the pole across the stern: 6.67 and 6.81 m.
  for (const [sd, len] of [[1, 6.67], [-1, 6.81]]) {
    const bar = P(sd * 0.72, SHEER(38.75) + 0.075, 38.66);
    const dir = norm([0.0, -1, -0.07]);
    oar(wood, sub(bar, mul(dir, 2.25)), dir, len, [0, 0, 1], 1.72, 4100 + sd);
    coil(rope, sub(bar, mul(dir, 0.1)), add(bar, mul(dir, 0.1)), 0.055, 7, 4110);
    coil(rope, P(sd * 0.64, SHEER(38.75) + 0.075, 38.74), P(sd * 0.8, SHEER(38.75) + 0.075, 38.74), 0.085, 5, 4112);
  }
}

/**
 * Builds the ship. Returns { root (origin on the waterline amidships, +z to the bow, y up), meshes (two: the wood and
 * the rope), deckFloor (invisible, pickable: the decks and the cabin's floor, with gaps at its walls), stand (places to
 * put a visitor's feet, in the root's frame) }.
 */
export async function buildShip(scene) {
  const wood = new Geo(), rope = new Geo();
  buildHull(wood);
  buildPosts(wood);
  buildDeck(wood, rope);
  buildCanopy(wood, rope);
  buildCabin(wood);
  buildFrame(wood, rope);
  buildOars(wood, rope);

  const root = new TransformNode('khufu-ship', scene);
  const T = (n) => ({ albedo: `ship_${n}_albedo.jpg`, normal: `ship_${n}_normal.jpg` });
  const cedar = stone(scene, 'ship-wood', { ...T('wood'), roughMap: 'ship_wood_rough.jpg', tile: 1, bump: 0.9 });
  const hemp = stone(scene, 'ship-rope', { ...T('rope'), tile: 1, rough: 0.95 });
  cedar.specularIntensity = 0.6;
  hemp.specularIntensity = 0.3;
  const meshes = [[wood, cedar], [rope, hemp]].map(([geo, mat]) => {
    const m = geo.mesh(`khufu-${mat.name}`, scene);
    m.material = mat;
    m.parent = root;
    m.receiveShadows = true;
    m.isPickable = false;
    return m;
  });

  // Where a visitor can walk: between the girders, through the cabin by its doors, and the two ends of the deck.
  const floor = new Geo();
  const pave = (s0, s1, a0, a1) => {
    const n = Math.max(1, Math.ceil((s1 - s0) / 0.8));
    for (let i = 0; i < n; i++) {
      const x0 = s0 + ((s1 - s0) * i) / n, x1 = s0 + ((s1 - s0) * (i + 1)) / n;
      floor.face([P(a0(x0), deckH(x0) + 0.01, x0), P(a1(x0), deckH(x0) + 0.01, x0), P(a1(x1), deckH(x1) + 0.01, x1), P(a0(x1), deckH(x1) + 0.01, x1)], [0, 1, 0], (p) => [p[0], p[2]]);
    }
  };
  const both = (f) => [(s) => -f(s), f];
  const door = ([d0, d1]) => [() => d0 + 0.12, () => d1 - 0.12];
  pave(4.6, GIRDER[0], ...both((s) => HALF(s) - 0.25));
  pave(GIRDER[0], CABIN_S[0] - 0.15, ...both((s) => girderIn(s) - 0.12));
  pave(CABIN_S[0] - 0.15, CABIN_S[0] + 0.15, ...door(DOORS.front));
  pave(CABIN_S[0] + 0.15, INNER - 0.15, ...both((s) => cabinHalf(s) - 0.2));
  pave(INNER - 0.15, INNER + 0.15, ...door(DOORS.inner));
  pave(INNER + 0.15, CABIN_S[1] - 0.15, ...both((s) => cabinHalf(s) - 0.2));
  pave(CABIN_S[1] - 0.15, CABIN_S[1] + 0.15, ...door(DOORS.back));
  pave(CABIN_S[1] + 0.15, 38.2, ...both((s) => Math.min(HALF(s) - 0.2, girderIn(s) - 0.1)));
  const deckFloor = floor.mesh('khufu-ship-floor', scene);
  deckFloor.parent = root;
  deckFloor.isVisible = false;
  deckFloor.isPickable = true;

  const at = (a, s) => P(a, deckH(s) + 0.01, s);
  return { root, meshes, deckFloor, stand: { bow: at(0, 5.6), fore: at(0, 12.1), cabin: at(0.4, 27.2), aft: at(0, 34.2) } };
}
