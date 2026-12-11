// The inside of the Great Pyramid, as masonry: every passage and chamber from survey.js and interior-layout.js, built of
// blocks with real joints between them (refs/interior.md says which joints are measured). Returns buffers by zone and
// stone, for bake.mjs to light and pack.
import { E, N, UP, Buf, bar, block, courses, frame, grid, minus, neg, rock, runJoints, sdBox, smin, smooth, srgb, tube, lerp, clamp, facets, fbm3 } from './mesh.mjs';
import { add, cross, dot, fbm, hash, len, mul, noise2, norm, sub } from '../../../apps/giza/src/geom.js';
import { ANTE, ENTRANCE, GALLERY, KING, PASSAGES, PIT, PLUGS, QUEEN, RELIEVING, TUNNEL } from '../../../apps/giza/src/survey.js';
import { LEVELS } from '../../../apps/giza/src/levels.js';
import { GALLERY_JOINTS, KING_BEAMS, KING_JOINTS, RAMP_HOLES } from '../../../apps/giza/src/measured.js';
import { ante, ascending, deadEnd, descending, gallery, lamps, lower, nfc, tunnel } from '../../../apps/giza/src/interior-layout.js';

const IN = 0.0254;
const zones = {};
const B = (zone, mat) => ((zones[zone] ??= {})[mat] ??= new Buf());
const floors = new Buf();
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);

// The stones' colours, measured off flash photographs (neutral light), refs/interior.md.
const C = {
  upper: srgb(190, 174, 154), // the gallery's walls above the first lap
  lower: srgb(152, 130, 107), // below it: browned and polished by hands
  pale: srgb(206, 192, 174), // fresh stone where it has flaked
  dust: srgb(166, 156, 142),
  soot: srgb(112, 94, 77),
  passage: srgb(186, 172, 152),
  tunnel: srgb(194, 182, 165),
  tunnelFloor: srgb(140, 128, 114),
  granite: srgb(88, 76, 69),
  graniteWarm: srgb(112, 88, 76),
  coffer: srgb(120, 99, 84),
  kingFloor: srgb(138, 130, 119),
  plug: srgb(120, 102, 92),
  queen: srgb(178, 166, 149),
  pit: srgb(180, 168, 150),
  core: srgb(172, 158, 138),
  wood: srgb(180, 164, 142),
  varnish: srgb(146, 108, 78),
  paint: srgb(206, 198, 180),
  steel: srgb(120, 118, 114),
};
const flat = (c) => () => [...c, 0];

// ---------------------------------------------------------------- passages

/** Walls, floor and roof of a sloping passage between s0 and s1 of its line. style(face) → block style; cs: wall courses. */
function passage(buf, ln, w, h, s0, s1, { style, cs = [0, 1], lengths = [1.2, 2.4], holes = {}, seed = 1, faces = 'flrt', lead = 0 }) {
  const hq = h; // square to the floor
  const { dir, side, perp } = ln;
  const A = ln.a;
  const F = {
    f: frame(A, dir, side, perp),
    t: frame(add(A, mul(perp, hq)), dir, side, neg(perp)),
    r: frame(add(A, mul(side, w / 2)), dir, perp, neg(side)),
    l: frame(add(A, mul(side, -w / 2)), dir, perp, side),
  };
  // Walls lead or trail the floor's ends: at an upright end the top of a wall ends further up the slope.
  const over = lead;
  for (const k of faces) {
    const flat2 = k === 'f' || k === 't';
    const levels = flat2 ? [-w / 2, w / 2] : cs.map((x) => x * hq);
    courses(buf, F[k], s0 - over, s1 + over, levels, (c) => runJoints(s0, s1, lengths[0], lengths[1], seed * 97 + c * 13 + k.charCodeAt(0)), { outer: 'v', ...style(k) }, holes[k] ?? []);
  }
}

const walkFloor = (O, U, V, u0, u1, v0, v1) => floors.flat([[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => add(add(O, mul(U, u)), mul(V, v))), UP, U, V, 4, [1, 1, 1, 0]);

/** A hollow going back from a face: its floor, roof, sides and end, inside a rectangle r of frame F, d deep. */
function recess(buf, F, r, d, col, { tile = 2, from = 0, end = true, skip = '' } = {}) {
  const P = F.P;
  const f = (name, pts, n, T, Bt) => { if (!skip.includes(name)) buf.flat(pts, n, T, Bt, tile, col); };
  f('b', [P(r.u0, r.v0, -from), P(r.u1, r.v0, -from), P(r.u1, r.v0, -d), P(r.u0, r.v0, -d)], F.V, F.U, F.N);
  f('t', [P(r.u0, r.v1, -from), P(r.u1, r.v1, -from), P(r.u1, r.v1, -d), P(r.u0, r.v1, -d)], neg(F.V), F.U, F.N);
  f('l', [P(r.u0, r.v0, -from), P(r.u0, r.v1, -from), P(r.u0, r.v1, -d), P(r.u0, r.v0, -d)], F.U, F.N, F.V);
  f('r', [P(r.u1, r.v0, -from), P(r.u1, r.v1, -from), P(r.u1, r.v1, -d), P(r.u1, r.v0, -d)], neg(F.U), F.N, F.V);
  if (end) buf.flat([P(r.u0, r.v0, -d), P(r.u1, r.v0, -d), P(r.u1, r.v1, -d), P(r.u0, r.v1, -d)], F.N, F.U, F.V, tile, col);
}

// ---------------------------------------------------------------- the Grand Gallery

function grandGallery() {
  const G = GALLERY, g = gallery;
  const b = B('gallery', 'lime');
  const { dir, side, perp, cos, sin, P } = g;
  const W = G.width, f = G.floor, o = g.lap, lh = g.lapH;
  const lowerCol = (p, u, q) => {
    const v = q / cos;
    const n = fbm(u, v * 1.4, 2.1, 5), m = fbm(u * 2.3, v, 0.9, 6);
    // Browned and shined by two centuries of hands at shoulder height, dusty just over the ramp.
    const hands = smooth(0.8, 1.15, v) * (1 - smooth(1.7, 2.2, v));
    // Brown where hands and soot have left their skin on it, pale where that has come away or salt has crusted over.
    const bare = smooth(0.5, 0.6, fbm(u * 0.8, v * 1.3 + (p[0] > 7.28 ? 40 : 0), 1.3, 9)) * (1 - 0.5 * hands);
    let c = mix(mix(C.upper, C.lower, clamp(0.75 + 0.4 * hands + 0.6 * (n - 0.5))), C.pale, bare * 0.6);
    c = mix(c, C.dust, 0.5 * (1 - smooth(0.62, 0.85, v)));
    const k = 0.86 + 0.24 * m;
    return [c[0] * k, c[1] * k, c[2] * k, 0.75];
  };
  const upperCol = (i) => (p, u, q) => {
    const n = fbm(u + i * 9, q, 1.8, 7), m = fbm(u * 2, q * 2, 0.8, 8);
    const c = mix(C.upper, i > 4 ? C.soot : C.lower, clamp(0.15 + (n - 0.4) * 0.9 + 0.05 * i));
    const k = (0.88 + 0.22 * m) * (1 - 0.02 * i);
    return [c[0] * k, c[1] * k, c[2] * k, 0.6];
  };
  for (const sgn of [-1, 1]) {
    const inward = mul(side, -sgn);
    const wall = (t) => frame(P(0, sgn * t, 0), dir, perp, inward);
    // Below the laps: two courses, the lowest's joints as Smyth measured them along the ramp's top, the other's estimated.
    const F0 = wall(W / 2);
    const q0 = (G.ramp - 0.05) * cos, qm = 1.43 * cos, q1 = G.wall * cos;
    const measured = GALLERY_JOINTS[sgn < 0 ? 'W' : 'E'].map((s) => s + G.ramp * sin);
    const stones = RAMP_HOLES[sgn < 0 ? 'W' : 'E'].filter((h) => h[4]).map((h) => {
      const mid = (h[0] + h[1]) / 2 + G.ramp * sin + 0.1;
      return { u0: mid - 0.165, u1: mid + 0.165, v0: (G.ramp + 0.0) * cos, v1: (G.ramp + 0.457) * cos };
    });
    const lowStyle = { cell: 0.48, bevel: 0.007, depth: 0.005, jut: 0.004, warp: 0.004, chip: 0.06, tile: 2.2, col: lowerCol, vary: 0.05, dark: 0.45, seed: 21 };
    courses(b, F0, q0 * 0.3, g.L + q1 * 0.6, [q0, qm, q1], (c) => (c === 0 ? measured : runJoints(0, g.L, 1.3, 2.6, 300 + sgn)), lowStyle, stones);
    stones.forEach((r, i) => block(b, F0, { u0: r.u0 - 0.012, u1: r.u1 + 0.012, v0: r.v0 - 0.02, v1: r.v1 + 0.012, l: false, r: false, b: false, t: false }, { ...lowStyle, cell: 0.2, jut: 0.004, warp: 0.012, warpScale: 0.2, chip: 0.06, depth: 0.011, vary: 0.2, col: (p, u, q) => mix(lowerCol(p, u, q), C.pale, 0.35).concat(0.2), seed: 5 }, 9000 + i + (sgn + 1) * 50));
    // The seven laps.
    for (let i = 0; i < G.laps; i++) {
      const F = wall(W / 2 - (i + 1) * o);
      const qa = (G.wall + i * lh) * cos, qb = qa + lh * cos;
      const u0 = qa * 0.44 - 0.1, u1 = g.L + qb * 0.5 + 0.1;
      const js = runJoints(u0, u1, 1.3, 2.7, 400 + i * 7 + sgn);
      const us = [u0, ...js, u1];
      const col = upperCol(i);
      for (let k = 0; k < us.length - 1; k++) {
        const id = 2000 + i * 100 + k + (sgn > 0 ? 1000 : 0);
        block(b, F, { u0: us[k], u1: us[k + 1], v0: qa + 0.13, v1: qb, b: false }, { cell: i < 2 ? 0.8 : 1.4, bevel: 0.008, depth: 0.006, jut: 0, warp: 0.004, tile: 2.2, col, vary: 0.08, dark: 0.45, seed: 23 }, id);
        lapEdge(b, F, us[k], us[k + 1], qa, o, i, sgn, col, id);
      }
      // The groove cut along the third lap (P §46), drawn as a sunk band.
      if (i === 2) {
        const a = qa + 0.135 * cos, c = qa + 0.29 * cos;
        for (let u = u0; u < u1; u += 2.5) b.flat([F.P(u, a, 0.004), F.P(Math.min(u1, u + 2.5), a, 0.004), F.P(Math.min(u1, u + 2.5), c, 0.004), F.P(u, c, 0.004)], F.N, F.U, F.V, 2.2, (p) => mul(col(p, u, a).slice(0, 3), 0.5));
      }
    }
    ramps(b, sgn);
  }
  // The floor between the ramps.
  const floorCol = (p) => { const k = 0.85 + 0.25 * fbm(p[2], p[0], 0.8, 31); return [...mul(C.dust, k), 0.15]; };
  courses(b, frame(P(0, 0, 0), dir, side, perp), g.gap, g.sStep, [-f / 2, f / 2], () => runJoints(g.gap, g.sStep, 1.1, 2, 77), { cell: 0.5, bevel: 0.03, depth: 0.01, jut: 0.01, chip: 0.05, col: floorCol, dark: 0.5, tile: 2.2 });
  // Its end over the Queen's passage, 0.5 m of slab, worn round.
  {
    const a = P(g.gap, 0, 0);
    courses(b, frame([a[0], 0, a[2]], E, UP, N), -f / 2, f / 2, [PASSAGES.queens.roof, a[1]], () => [], { outer: 'none', cell: 0.4, bevel: 0.03, depth: 0.02, warp: 0.01, chip: 0.06, col: floorCol, dark: 0.7, tile: 2.2 });
  }
  // The roof: slabs at 28° 11', each hooked a little above the next (P §46).
  const tr = W / 2 - G.overhang;
  const tilt = Math.tan(G.roofSlope) - Math.tan(Math.asin(dir[1]));
  const roofCol = (p) => { const k = 0.8 + 0.3 * fbm(p[2], p[0] * 2, 0.7, 33); return [...mul(mix(C.upper, C.soot, 0.45), k), 0.5]; };
  for (let s = 0, k = 0; s < g.L; s += G.slab, k++) {
    const s1 = Math.min(g.L, s + G.slab);
    const drop = tilt * (s1 - s) * cos + 0.012;
    const O = P(s, 0, G.height), far = P(s1, 0, G.height + drop);
    const U = norm(sub(far, O));
    const V = side, Nn = norm(neg(cross(U, V)[1] > 0 ? cross(U, V) : neg(cross(U, V))));
    block(b, frame(O, U, V, Nn), { u0: 0, u1: len(sub(far, O)), v0: -tr - 0.1, v1: tr + 0.1, lit: [0, 99, -tr + 0.1, tr - 0.1] }, { cell: 1, bevel: 0.02, depth: 0.012, jut: 0.02, chip: 0.06, warp: 0.006, col: roofCol, vary: 0.12, dark: 0.4, tile: 2.2, seed: 41 }, 5000 + k);
    b.flat([far, P(s1, 0, G.height)].flatMap((q, i) => (i ? [add(q, mul(side, tr + 0.1)), add(q, mul(side, -tr - 0.1))] : [add(q, mul(side, -tr - 0.1)), add(q, mul(side, tr + 0.1))])), neg(dir), side, perp, 2.2, (p) => mul(roofCol(p).slice(0, 3), 0.8));
  }
  // The north wall, over the ascending passage's mouth: browned and scratched.
  {
    const z = G.a[2], x = G.a[0], yb = PASSAGES.queens.a[1], hv = PASSAGES.ascending.height / ascending.cos;
    const col = (p) => { const k = 0.8 + 0.3 * fbm(p[0] * 1.5, p[1], 0.9, 35); return [...mul(mix(C.upper, C.lower, 0.7 - 0.06 * (p[1] - 22)), k), 0.7]; };
    const lv = [yb, G.a[1] + hv, 23.9, 24.85, 25.8, 26.7, 27.6, 28.5, 29.4, 30.4, 31.4];
    courses(b, frame([x, 0, z], E, UP, [0, 0, -1]), -W / 2, W / 2, lv, (c) => (c ? runJoints(-W / 2, W / 2, 0.8, 1.5, 60 + c) : []), { cell: 0.4, bevel: 0.016, depth: 0.01, jut: 0.008, warp: 0.004, chip: 0.04, col, vary: 0.09, dark: 0.4, tile: 2.2 }, [{ u0: -f / 2, u1: f / 2, v0: yb - 1, v1: G.a[1] + hv }]);
  }
  greatStep(b);
  // The trough below the gallery's floor: the Queen's passage, open above. Its floor is the passage's (queensChamber).
  {
    const c = (p) => [...mul(mix(C.lower, C.dust, 0.3), 0.75 + 0.3 * fbm(p[2], p[1], 0.7, 36)), 0.5];
    for (const sgn of [-1, 1]) {
      const Fw = frame(P(0, (sgn * f) / 2, 0), dir, perp, mul(side, -sgn));
      const well = sgn < 0 ? [{ u0: G.well - 0.36, u1: G.well + 0.36, v0: -1, v1: 0.5 }] : [];
      courses(b, Fw, -0.6, g.gap + 2, [-2.2, 0], () => runJoints(-0.6, g.gap + 2, 1.2, 1.9, 51 + sgn), { cell: 0.4, bevel: 0.015, depth: 0.01, jut: 0.008, col: c, dark: 0.4, tile: 2.2 }, well);
      if (well.length) recess(b, Fw, well[0], 0.9, (p) => [...mul(C.lower, 0.5), 0]);
    }
  }
  g.modern();
}

/** A lap's lower edge: its underside back to the course below, and the broken line where pieces have come away. */
function lapEdge(b, F, ua, ub, q0, o, i, sgn, col, id) {
  const n = Math.max(1, Math.round((ub - ua) / (i < 2 ? 0.24 : i < 4 ? 0.36 : 0.75)));
  const dn = neg(F.V);
  let prev = null;
  for (let k = 0; k <= n; k++) {
    const u = ua + ((ub - ua) * k) / n;
    // Where the edge is whole, a little rounded; where it has broken, a bite with abrupt ends.
    const bite = smooth(0.56, 0.6, noise2(u + i * 17.3 + sgn * 40, 0, 0.62, 91)) * smooth(0.3, 0.45, noise2(u, i * 3.1, 3.2, 93));
    const br = bite * (0.4 + 0.6 * hash(id, k, 92)) * (i < 5 ? 1 : 0.6);
    const c = 0.008 + 0.062 * br, h = 0.01 + 0.1 * br;
    const jt = k === 0 || k === n ? 0.5 : 1;
    const cc = col(F.P(u, q0), u, q0), k1 = jt * (0.92 + 0.18 * br);
    const under = [...mul(cc.slice(0, 3), 0.8 * jt), 0], face = [...mix(mul(cc.slice(0, 3), k1), mul(C.pale, k1), 0.2 + 0.6 * br), cc[3] * (jt < 1 ? 0 : 1)];
    const P = (w, q) => F.P(u, q, w);
    const bevelN = norm(add(F.N, mul(dn, 0.35 + br)));
    const row = [
      b.v(P(-o - 0.004, q0), dn, F.U, F.N, [u / 2.2, 0], under),
      b.v(P(-c, q0 + h * 0.25), dn, F.U, F.N, [u / 2.2, (o - c) / 2.2], under),
      b.v(P(-c, q0 + h * 0.25), bevelN, F.U, norm(sub(F.V, mul(bevelN, dot(F.V, bevelN)))), [u / 2.2 + ((id * 0.31) % 1), (q0 + h * 0.25) / 2.2], face),
      b.v(P(0, q0 + h + 0.01), F.N, F.U, F.V, [u / 2.2 + ((id * 0.31) % 1), (q0 + h + 0.01) / 2.2], face),
      b.v(P(0, q0 + 0.13), F.N, F.U, F.V, [u / 2.2 + ((id * 0.31) % 1), (q0 + 0.13) / 2.2], face),
    ];
    if (prev) {
      b.quad(prev[0], row[0], row[1], prev[1]);
      b.quad(prev[2], row[2], row[3], prev[3]);
      if (h < 0.115) b.quad(prev[3], row[3], row[4], prev[4]);
    }
    prev = row;
  }
}

/** The ramps along each wall, with Smyth's holes against the wall, their edges worn. */
function ramps(b, sgn) {
  const G = GALLERY, g = gallery, { dir, side, perp, cos, P } = g;
  const f = G.floor, rw = (G.width - f) / 2;
  const measured = RAMP_HOLES[sgn < 0 ? 'W' : 'E'];
  const dust = (p) => { const k = 0.86 + 0.24 * fbm(p[2] * 1.3, p[0] * 2, 0.6, 43); return [...mul(C.dust, k), 0.15]; };
  const sideCol = (p, u, q) => { const c = mix(C.upper, C.lower, 0.2 + 0.6 * fbm(u, q, 0.8, 44)); return [...mul(c, 0.95), 0.8]; };
  const js = runJoints(0, g.sStep, 1.3, 2.2, 500 + sgn);
  courses(b, frame(P(0, (sgn * f) / 2, 0), dir, perp, mul(side, -sgn)), -0.3, g.sStep + 0.4, [0, G.ramp * cos], () => js, { outer: 'none', cell: 0.7, bevel: 0.014, depth: 0.01, jut: 0.01, chip: 0.06, warp: 0.004, col: sideCol, dark: 0.45, tile: 2.2, vary: 0.08, seed: 51 });
  const holes = measured.slice(0, 27).map((h) => ({ u0: h[0], u1: h[1], v0: rw - h[2], v1: rw, depth: h[3] }));
  const F = frame(P(0, (sgn * f) / 2, G.ramp), dir, mul(side, sgn), perp);
  courses(b, F, 0, g.sStep, [0, rw], () => js, { outer: 'none', edges: () => ({ b: 'arris', t: false }), cell: 0.6, bevel: 0.016, depth: 0.012, jut: 0.01, chip: 0.06, warp: 0.006, col: dust, dark: 0.55, tile: 2.2, vary: 0.06, seed: 52 }, holes);
  for (const h of holes) {
    // Upright ends (Smyth), a dusty bottom with the fill that has gathered in it.
    const d = h.depth;
    const dark = (p) => [...mul(C.dust, 0.75), 0];
    const at = (u, v, w) => add(F.P(u, v, 0), mul(UP, -w));
    const q = (pts, n, T, Bt) => b.flat(pts, n, T, Bt, 2.2, dark);
    q([at(h.u0, h.v0, 0.014), at(h.u0, h.v1, 0.014), at(h.u0, h.v1, d), at(h.u0, h.v0, d)], dir, F.V, UP);
    q([at(h.u1, h.v0, 0.014), at(h.u1, h.v1, 0.014), at(h.u1, h.v1, d), at(h.u1, h.v0, d)], neg(dir), F.V, UP);
    q([at(h.u0, h.v0, 0.014), at(h.u1, h.v0, 0.014), at(h.u1, h.v0, d), at(h.u0, h.v0, d)], mul(side, sgn), dir, UP);
    q([at(h.u0, h.v0, d), at(h.u1, h.v0, d), at(h.u1, h.v1, d), at(h.u0, h.v1, d)], UP, dir, F.V);
    q([at(h.u0, h.v1, -0.04), at(h.u1, h.v1, -0.04), at(h.u1, h.v1, d), at(h.u0, h.v1, d)], mul(side, -sgn), dir, UP);
  }
}

/** The great step, the gallery's south end stepping in over it, and the broken doorway to the antechamber. */
function greatStep(b) {
  const G = GALLERY, g = gallery;
  // Beside the step the walls go down to its top, below the line of the ramps.
  for (const sgn of [-1, 1]) {
    const col = (p) => [...mul(mix(C.upper, C.lower, 0.7), 0.85 + 0.25 * fbm(p[2], p[1], 0.8, 63)), 0.6];
    courses(b, frame(g.P(0, (sgn * G.width) / 2, 0), g.dir, g.perp, mul(g.side, -sgn)), g.sStep - 0.4, g.L + 0.9, [-1.1, (G.ramp - 0.05) * g.cos], () => [g.sStep + 0.7], { cell: 0.4, bevel: 0.007, depth: 0.005, col, dark: 0.45, tile: 2.2 });
  }
  const zF = G.step.z, zS = G.b[2], yT = G.step.top, x = G.b[0], W = G.width;
  const yFloor = g.P(g.sStep, 0, 0)[1];
  const brown = (p) => { const k = 0.75 + 0.35 * fbm(p[0] * 1.4, p[1], 0.8, 61); return [...mul(mix(C.lower, C.soot, 0.75 - 0.08 * (p[1] - 43)), k), 0.6]; };
  const top = (p) => [...mul(C.dust, 0.8 + 0.25 * fbm(p[0], p[2], 0.5, 62)), 0.3];
  courses(b, frame([x, 0, zF], E, UP, N), -W / 2, W / 2, [yFloor - 0.05, yT], () => [-0.5, 0.48], { outer: 'none', cell: 0.3, bevel: 0.03, depth: 0.02, jut: 0.015, warp: 0.008, chip: 0.1, col: (p) => mix(brown(p), C.pale, 0.3).concat(0.6), dark: 0.5, tile: 2.2 });
  courses(b, frame([x, yT, 0], E, N, UP), -W / 2, W / 2, [zS, -0.75, zF], (c) => (c ? [-0.35] : [0.4]), { outer: 'none', cell: 0.4, bevel: 0.02, depth: 0.012, jut: 0.01, warp: 0.004, chip: 0.06, col: top, dark: 0.55, tile: 2.2, edges: () => ({ t: 'arris' }) });
  // The end wall steps in lap by lap like the sides, 20.9 in all (P §46).
  const pw = ANTE.passage.width, yd = ANTE.floor + ANTE.passage.height, o = (20.9 * IN) / G.laps;
  const yv = G.b[1]; // the floor line's height at the wall
  // The doorway, with the broken stone over and beside it on the west (photographs).
  const hole = { u0: ante.x - x - pw / 2, u1: ante.x - x + pw / 2, v0: yT - 1, v1: yd };
  const broken = { u0: hole.u0 - 0.2, u1: hole.u0 + 0.62, v0: yd - 0.62, v1: yd + 0.2 };
  const F = frame([x, 0, zS], E, UP, N);
  courses(b, F, -W / 2, W / 2, [yT, yT + 0.72, yv + G.wall], (c) => (c ? [-0.35, 0.55] : []), { cell: 0.3, bevel: 0.014, depth: 0.01, jut: 0.008, chip: 0.05, warp: 0.005, col: brown, dark: 0.42, tile: 2.2 }, [hole, broken]);
  const bd = 0.16;
  {
    // The break's own edges, but for where the doorway is open.
    const q = (pts, n, T, Bt) => b.flat(pts.map(([u, v, w]) => F.P(u, v, w)), n, T, Bt, 2.2, (p) => [...mul(brown(p).slice(0, 3), 0.75), 0.2]);
    q([[broken.u0, broken.v1, 0], [broken.u1, broken.v1, 0], [broken.u1, broken.v1, -bd], [broken.u0, broken.v1, -bd]], neg(UP), E, N);
    q([[broken.u0, broken.v0, 0], [hole.u0, broken.v0, 0], [hole.u0, broken.v0, -bd], [broken.u0, broken.v0, -bd]], UP, E, N);
    q([[broken.u0, broken.v0, 0], [broken.u0, broken.v1, 0], [broken.u0, broken.v1, -bd], [broken.u0, broken.v0, -bd]], E, N, UP);
    q([[broken.u1, hole.v1, 0], [broken.u1, broken.v1, 0], [broken.u1, broken.v1, -bd], [broken.u1, hole.v1, -bd]], neg(E), N, UP);
  }
  for (const r of minus({ u0: broken.u0, u1: broken.u1, v0: broken.v0, v1: broken.v1 }, [hole])) block(b, frame([x, 0, zS - bd], E, UP, N), { ...r, l: false, r: false, b: false, t: false }, { cell: 0.14, bevel: 0.02, depth: 0.01, warp: 0.05, warpScale: 0.25, jut: 0, col: (p) => [...mul(brown(p).slice(0, 3), 0.9), 0.2], dark: 0.7, tile: 2.2 }, 7100);
  for (let i = 0; i < G.laps; i++) {
    const z = zS + (i + 1) * o, y0 = yv + G.wall + i * g.lapH, y1 = y0 + g.lapH;
    const t = W / 2 - i * g.lap;
    courses(b, frame([x, 0, z], E, UP, N), -t, t, [y0, y1], () => runJoints(-t, t, 0.6, 1.1, 70 + i), { cell: 0.6, bevel: 0.014, depth: 0.01, col: brown, dark: 0.42, tile: 2.2 });
    b.flat([[x - t, y0, z], [x + t, y0, z], [x + t, y0, z - o], [x - t, y0, z - o]], [0, -1, 0], E, N, 2.2, (p) => mul(brown(p).slice(0, 3), 0.8));
  }
  // The opening to Davison's chamber, at the top of the east wall (P §62).
  const dv = g.P(g.L - 0.62, W / 2 - G.overhang - 0.002, G.height - 0.86);
  const Fd = frame(dv, g.dir, UP, neg(g.side));
  b.flat([Fd.P(-0.67, 0), Fd.P(0, 0), Fd.P(0, 0.75), Fd.P(-0.67, 0.75)], Fd.N, g.dir, UP, 2, [0.004, 0.003, 0.003, 0]);
}

/** Today's way up the gallery: boards with cleats, handrails on white posts, steps at the foot and over the great step. */
gallery.modern = () => {
  const b = B('modern', 'wood');
  const G = GALLERY, g = gallery, { dir, side, perp, P } = g;
  const deck = (s0, s1, t0, t1, v, cleat = 0.31) => {
    const at = (s, t, w) => add(P(s, t, v), mul(perp, w));
    const nb = Math.max(1, Math.round((t1 - t0) / 0.2));
    for (let k = 0; k < nb; k++) {
      const a = lerp(t0, t1, k / nb) + 0.004, c = lerp(t0, t1, (k + 1) / nb) - 0.004;
      for (let s = s0; s < s1 - 0.05; s += 2.4) {
        const e = Math.min(s1, s + 2.4) - 0.006, col = [...mul(C.wood, 0.75 + 0.35 * hash(k, Math.round(s * 10), 3)), 0];
        bar(b, at((s + e) / 2, (a + c) / 2, 0.028), dir, side, perp, (e - s) / 2, (c - a) / 2, 0.014, col, { skip: 'bfk' + (k ? 'l' : '') + (k < nb - 1 ? 'r' : '') });
      }
    }
    for (let s = s0 + 0.15, k = 0; s < s1; s += cleat, k++) bar(b, at(s, (t0 + t1) / 2, 0.056), dir, side, perp, 0.024, (t1 - t0) / 2, 0.014, [...mul(C.wood, 0.8 + 0.3 * hash(k, 9)), 0], { skip: 'blr' });
  };
  const f = G.floor, sUp = g.gap + 1.6;
  deck(g.gap + 0.9, g.sStep - 0.95, -0.36, 0.36, 0);
  for (const sgn of [-1, 1]) {
    deck(0.75, sUp, ...[f / 2 + 0.05, G.width / 2 - 0.06].map((t) => sgn * t).sort((p, q) => p - q), G.ramp, 0.31);
    // The handrail: a thick varnished rail on white posts bracketed to the ramp's side.
    const t = sgn * (f / 2 - 0.035), rail = 0.98;
    const post = (s, v0) => {
      tube(b, [P(s, t, v0), P(s, t, rail - 0.03)], 0.021, 6, [...C.paint, 1], { caps: false });
      tube(b, [P(s, t, v0 + 0.25), P(s, sgn * (f / 2 + 0.01), v0 + 0.25)], 0.016, 5, [...C.paint, 1], { caps: false });
    };
    for (let s = 0.9; s < g.sStep - 0.4; s += 1.55) post(s, s < g.gap ? 0.25 : 0.02);
    tube(b, [P(0.7, t, rail), P(g.sStep - 0.35, t, rail)], 0.045, 8, [...C.varnish, 0.35], { flatten: 0.8 });
    // Cables along the foot of the ramp's side.
    tube(b, [P(g.gap, sgn * (f / 2 - 0.02), 0.04), P(g.sStep, sgn * (f / 2 - 0.02), 0.04)], 0.013, 4, [0.12, 0.12, 0.12, 1], { caps: false });
  }
  // Steps: from the passage floor up on to each ramp, and from the ramps' boards down to the gallery's.
  const y0 = PASSAGES.queens.a[1], xg = G.a[0];
  for (const sgn of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const z = G.a[2] - 0.5 - i * 0.28, h = 0.24 * (i + 1);
      bar(b, [xg + sgn * (f / 2 - 0.17), y0 + h - 0.02, z], N, E, UP, 0.14, 0.16, 0.02, [...C.wood, 0]);
      bar(b, [xg + sgn * (f / 2 - 0.17), y0 + h / 2 - 0.02, z], N, E, UP, 0.11, 0.02, h / 2 - 0.02, [...mul(C.wood, 0.7), 0]);
    }
    for (let i = 0; i < 2; i++) {
      const s = sUp + 0.18 + i * 0.3;
      bar(b, P(s, sgn * (f / 2 - 0.2), G.ramp - 0.2 * (i + 1)), norm([dir[0], 0, dir[2]]), side, UP, 0.14, 0.18, 0.02, [...C.wood, 0]);
    }
  }
  // Up the great step.
  const yf = P(g.sStep, 0, 0)[1];
  for (let i = 0; i < 6; i++) {
    const z = G.step.z + 0.14 + 0.27 * i, y = G.step.top - 0.225 * (i + 1), under = P((G.a[2] - z) / -dir[2], 0, 0)[1];
    bar(b, [G.b[0], y, z], N, E, UP, 0.135, 0.45, 0.02, [...C.wood, 0]);
    for (const sx of [-0.43, 0.43]) bar(b, [G.b[0] + sx, (y + under) / 2 - 0.05, z], N, E, UP, 0.03, 0.02, (y - under) / 2 + 0.05, [...mul(C.wood, 0.7), 0]);
    walkFloor([G.b[0], y + 0.02, z - 0.135], E, N, -0.5, 0.5, 0, 0.275);
  }
  for (const sx of [-0.55, 0.55]) {
    const px = G.b[0] + sx, yT = G.step.top;
    tube(b, [[px, yT, -0.35], [px, yT + 0.92, -0.35], [px, yT + 0.92, 0.3], [px, yT + 0.92 - 0.27, 0.85], [px, yf - 0.3, 0.85]], 0.021, 6, [...C.paint, 1]);
  }
  // Floors to walk on: the gallery's, its foot, the ramps' boards, the steps.
  walkFloor(G.a, dir, side, g.gap, g.sStep, -f / 2, f / 2);
  for (const sgn of [-1, 1]) {
    walkFloor(add(G.a, mul(UP, G.ramp + 0.03)), dir, mul(side, sgn), 0.7, sUp, f / 2, G.width / 2);
    for (let i = 0; i < 3; i++) walkFloor([xg, y0 + 0.24 * (i + 1), 0], mul(E, sgn), N, f / 2 - 0.34, f / 2 + 0.05, G.a[2] - 0.64 - i * 0.28, G.a[2] - 0.36 - i * 0.28);
    for (let i = 0; i < 2; i++) { const q = P(sUp + 0.18 + i * 0.3, 0, G.ramp - 0.2 * (i + 1)); walkFloor([q[0], q[1], q[2]], mul(E, sgn), N, f / 2 - 0.38, f / 2, -0.15, 0.15); }
  }
  walkFloor([G.b[0], G.step.top, 0], E, N, -G.width / 2, G.width / 2, G.b[2], G.step.z);
};

// ---------------------------------------------------------------- the antechamber and the King's Chamber

const graniteCol = (base, seed, warmth = 0.35) => (p) => {
  const a = fbm(p[0] + p[2] * 1.3, p[1], 1.3, seed), m = fbm((p[0] - p[2]) * 2, p[1] * 2, 0.5, seed + 1);
  const c = mix(base, C.graniteWarm, clamp((a - 0.45) * 2) * warmth);
  const k = 0.78 + 0.4 * m;
  return [c[0] * k, c[1] * k, c[2] * k, 0];
};

function antechamber() {
  const b = B('king', 'granite');
  const A = ante, x = A.x, y0 = A.y, yT = y0 + ANTE.height, ph = ANTE.passage.height, pw = ANTE.passage.width;
  const gc = graniteCol(mix(C.granite, C.graniteWarm, 0.45), 71, 0.5);
  const st = { cell: 0.45, bevel: 0.01, depth: 0.007, jut: 0.008, warp: 0.004, chip: 0.03, tile: 1, col: gc, vary: 0.12, dark: 0.5, seed: 72 };
  const lime = (p) => { const k = 0.75 + 0.3 * fbm(p[2] * 2, p[1], 0.7, 73); return [...mul(mix(C.lower, C.soot, 0.45), k), 0.4]; };
  const stl = { ...st, tile: 2.2, col: lime };
  const bl = B('king', 'lime');
  // The low passage from the step: limestone, then granite; its roof and sides.
  const low = (zA, zB, buf, s) => {
    const L = zA - zB;
    const ln = { a: [x, y0, zA], dir: [0, 0, -1], side: E, perp: UP };
    passage(buf, ln, pw, ph, 0, L, { style: (k) => ({ ...s, col: k === 'f' ? (p) => [...mul(mix(s.col(p), C.dust, 0.35), 1), 0.2] : s.col }), lengths: [0.7, 1.4], seed: Math.round(zA * 10) + 900 });
    walkFloor([x, y0, zB], E, N, -pw / 2, pw / 2, 0, L);
  };
  low(-61.7 * IN, A.zN, bl, stl);
  low(A.zS, KING.north, b, st);
  // The floor, of granite but for the first foot.
  courses(b, frame([x, y0, 0], E, N, UP), -A.slot, A.slot, [A.zS, -4.1, ANTE.granite, A.zN], () => [0.1], { ...st, col: (p) => [...mix(gc(p), C.dust, 0.3).slice(0, 3), 0.2] });
  walkFloor([x, y0, 0], E, N, -A.half, A.half, A.zS, A.zN);
  // Above the wainscots: limestone, 65 in across.
  const zAt = (d) => A.zN - d;
  for (const sgn of [-1, 1]) {
    const inward = [-sgn, 0, 0];
    const top = y0 + (sgn > 0 ? A.wainscotE : A.wainscotW);
    const upper = frame([x + sgn * A.full, 0, 0], N, UP, inward);
    courses(bl, upper, A.zS, A.zN, [top - 0.3, y0 + 3.2, yT], () => runJoints(A.zS, A.zN, 0.9, 1.5, 81 + sgn), stl);
    // The wainscot's face: pilasters at the passage's width, slots and the leaf's groove cut back to 48.6 in.
    const spans = [];
    let d = 0;
    const L = A.zN - A.zS;
    for (const [a, c] of [A.leaf, ...A.slots]) { spans.push([d, a, A.half, true]); spans.push([a, Math.min(c, L), A.slot, false]); d = c; }
    if (d < L - 0.005) spans.push([d, L, A.half, true]);
    const Ff = (t) => frame([x + sgn * t, 0, 0], N, UP, inward);
    spans.forEach(([a, c, t, pil], i) => {
      const limeEnd = i === 0;
      // The leaf's groove stops under the leaf; the slots run down into the floor.
      courses(limeEnd ? bl : b, Ff(t), zAt(c), zAt(a), [y0, y0 + 1.25, top], () => [], { ...(limeEnd ? stl : st), cell: pil ? 0.3 : 0.35, outer: 'none', edges: () => (pil ? { l: 'arris', r: 'arris' } : { l: 'joint', r: 'joint' }) });
      if (!pil) {
        // The cheeks of the slot, and the half-round hollow at its top on the west (Petrie, Pl. xii).
        for (const [z, n] of [[zAt(a), [0, 0, -1]], [zAt(c), [0, 0, 1]]]) {
          if (z <= A.zS + 0.01) continue;
          b.flat([[x + sgn * A.half, y0, z], [x + sgn * A.slot, y0, z], [x + sgn * A.slot, top, z], [x + sgn * A.half, top, z]], n, [sgn, 0, 0], UP, 1, (p) => mul(gc(p).slice(0, 3), 0.8));
        }
      }
    });
    // The wainscot's top, a ledge; on the west cut by three half-round hollows over the slots for the portcullises' logs.
    b.flat([[x + sgn * A.half, top, A.zS], [x + sgn * A.full, top, A.zS], [x + sgn * A.full, top, A.zN], [x + sgn * A.half, top, A.zN]], UP, E, N, 1, (p) => [...mix(gc(p), C.dust, 0.5).slice(0, 3), 0.2]);
    if (sgn < 0) {
      for (const [a, c] of A.slots) {
        const zm = zAt((a + Math.min(c, L)) / 2), r = 0.2;
        const ring = [];
        for (let k = 0; k <= 8; k++) { const an = Math.PI + (k / 8) * Math.PI; ring.push([zm + Math.cos(an) * r, top + 0.002 + Math.sin(an) * r]); }
        // Seen from the room as a dark half disc on the face of the ledge.
        for (let k = 0; k < 8; k++) b.flat([[x - A.half + 0.004, ring[k][1], ring[k][0]], [x - A.half + 0.004, ring[k + 1][1], ring[k + 1][0]], [x - A.half + 0.004, top, zm], [x - A.half + 0.004, top, zm]], E, N, UP, 1, mul(C.granite, 0.16));
      }
    }
  }
  // North and south walls; the south's four upright grooves over the door.
  const door = { u0: -pw / 2, u1: pw / 2, v0: y0, v1: y0 + ph };
  courses(bl, frame([x, 0, A.zN], E, UP, [0, 0, -1]), -A.full, A.full, [y0, y0 + ph, y0 + 2.4, yT], (c) => (c === 1 ? [0.1] : []), stl, [door]);
  const Fs = frame([x, 0, A.zS], E, UP, N);
  const gr = [0.17, 0.4].flatMap((t) => [-t, t]).map((t) => ({ u0: t - 0.052, u1: t + 0.052, v0: y0 + ph, v1: y0 + 2.6 }));
  courses(b, Fs, -A.full, A.full, [y0, y0 + ph, y0 + 2.62, yT], () => [], st, [door, ...gr]);
  for (const r of gr) recess(b, Fs, r, 0.065, (p) => mul(gc(p).slice(0, 3), 0.7), { tile: 1, skip: 'b' });
  // The roof, and the leaf across the room in its grooves: two stones, rough on top, its boss on the north face.
  courses(bl, frame([x, yT, 0], E, N, [0, -1, 0]), -A.full, A.full, [A.zS, -4.4, A.zN], () => [], stl);
  const zl1 = zAt(A.leaf[0]), zl0 = zAt(A.leaf[1]), leafTop = yT - ANTE.leaf.below, leafMid = y0 + ph + 0.66;
  for (const [z, n] of [[zl1, N], [zl0, neg(N)]]) courses(b, frame([x, 0, z], E, UP, n), -A.slot, A.slot, [y0 + ph, leafMid, leafTop], () => [], { ...st, outer: 'none', cell: 0.3, chip: 0.05 });
  b.flat([[x - A.slot, y0 + ph, zl0], [x + A.slot, y0 + ph, zl0], [x + A.slot, y0 + ph, zl1], [x - A.slot, y0 + ph, zl1]], [0, -1, 0], E, N, 1, gc);
  block(b, frame([x, leafTop, 0], E, N, UP), { u0: -A.slot, u1: A.slot, v0: zl0, v1: zl1 }, { ...st, cell: 0.16, warp: 0.05, warpScale: 0.3, bevel: 0.03, depth: 0.03 }, 7201);
  block(b, frame([x, 0, zl1 + 0.026], E, UP, N), { u0: -0.03, u1: 0.095, v0: leafMid + 0.12, v1: leafMid + 0.205, l: 'arris', r: 'arris', b: 'arris', t: 'arris' }, { ...st, bevel: 0.018, depth: 0.026, jut: 0, cell: 0.05, chip: 0 }, 7202);
}

function kingsChamber() {
  const K = KING, y0 = K.floor, y1 = K.ceiling;
  const b = B('king', 'granite');
  const gc = graniteCol(C.granite, 101);
  const st = { cell: 0.6, bevel: 0.006, depth: 0.004, jut: 0.004, warp: 0.004, chip: 0.04, tile: 1, col: gc, vary: 0.08, dark: 0.8, seed: 103 };
  const door = { u0: ANTE.x - ANTE.passage.width / 2, u1: ANTE.x + ANTE.passage.width / 2, v0: y0 - 1, v1: y0 + ANTE.passage.height };
  const sh = K.shafts.map((s) => ({ u0: K.east - s.fromEast - s.w, u1: K.east - s.fromEast, v0: y0 + 0.91, v1: y0 + 0.91 + s.h }));
  const levels = [y0 - 0.02, ...[1, 2, 3, 4].map((c) => K.base + c * K.course), y1];
  const FN = frame([0, 0, K.north], E, UP, [0, 0, -1]), FS = frame([0, 0, K.south], E, UP, N);
  courses(b, FN, K.west, K.east, levels, (c) => KING_JOINTS.north[c], st, [door, sh[0]]);
  courses(b, FS, K.west, K.east, levels, (c) => KING_JOINTS.south[c], st, [sh[1]]);
  courses(b, frame([K.east, 0, 0], N, UP, [-1, 0, 0]), K.south, K.north, levels, (c) => KING_JOINTS.east[c], st);
  courses(b, frame([K.west, 0, 0], N, UP, E), K.south, K.north, levels, (c) => KING_JOINTS.west[c], st);
  // The shafts' mouths: level, then dark.
  sh.forEach((r, i) => recess(b, i ? FS : FN, r, 0.9, (p) => mul(C.granite, 0.5), { tile: 1 }));
  // Nine roof beams, each a little askew from its place on the north wall to its place on the south (P §53).
  const xs = [...KING_BEAMS.north.map((n, i) => [n, KING_BEAMS.south[i]])];
  const edges = [[K.east, K.east], ...xs, [K.west, K.west]];
  for (let k = 0; k < edges.length - 1; k++) {
    const [aN, aS] = edges[k], [cN, cS] = edges[k + 1];
    const F = frame([0, y1, 0], E, N, [0, -1, 0]);
    const us = [0, 0.02, 0.35, 0.65, 0.98, 1], nv = 8;
    const uvOf = (u, v) => ({ uv: [u + k * 0.37, v + k * 0.21], T: E, B: N });
    const tone = 0.9 + 0.2 * hash(k, 111);
    grid(b, F, us.length, nv, (i, j) => {
      const v = lerp(K.south, K.north, j / (nv - 1)), t = j / (nv - 1);
      const u = lerp(lerp(cS, cN, t), lerp(aS, aN, t), us[i]);
      const e = us[i] === 0 || us[i] === 1;
      const c = gc([u, y1, v]), q = tone * (e ? 0.5 : 1);
      return { u, v, w: e ? -0.006 : 0, c: [c[0] * q, c[1] * q, c[2] * q, 0] };
    }, uvOf);
    // Every beam is cracked across near the south wall (P §51).
    let px = lerp(cS, aS, 0.02);
    const zc = K.south + 0.3 + 0.25 * hash(k, 112);
    for (let q = 0; q < 6; q++) {
      const nx = lerp(cS, aS, 0.02 + (0.96 * (q + 1)) / 6), za = zc + 0.1 * (hash(k, q, 113) - 0.5), zb = zc + 0.1 * (hash(k, q + 1, 113) - 0.5);
      b.flat([[px, y1 - 0.003, za - 0.004], [nx, y1 - 0.003, zb - 0.004], [nx, y1 - 0.003, zb + 0.004], [px, y1 - 0.003, za + 0.004]], [0, -1, 0], E, N, 1, mul(C.granite, 0.2));
      px = nx;
    }
  }
  // The floor: granite slabs in uneven rows, worn and dusty (layout after photographs, not measured).
  const fc = (p) => {
    const k = 0.82 + 0.3 * fbm(p[0], p[2], 0.7, 121);
    const edge = Math.min(p[0] - K.west, K.east - p[0], p[2] - K.south, K.north - p[2]);
    const c = mix(C.granite, C.kingFloor, 0.55 + 0.45 * smooth(0, 0.9, edge));
    return [...mul(c, k), 0.25];
  };
  const rows = [K.south, -12.35, -11.2, -9.9, K.north];
  courses(b, frame([0, y0, 0], E, N, UP), K.west, K.east, rows, (c) => runJoints(K.west, K.east, 1.3, 2.6, 130 + c), { cell: 0.5, bevel: 0.01, depth: 0.005, jut: 0.006, warp: 0.004, chip: 0.06, tile: 1, col: fc, vary: 0.09, dark: 1.35, seed: 131 });
  walkFloor([0, y0, 0], E, N, K.west, K.east, K.south, K.north);
  coffer(b);
  // The loose granite block that stands by the coffer's north end: from photographs, about 0.75 m.
  {
    const c = [K.west + 2.0, y0 + 0.3, K.north - 0.75];
    const d = (p) => {
      const r = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
      const q = [r[0] * 0.9 + r[2] * 0.43, r[1], -r[0] * 0.43 + r[2] * 0.9];
      return -(sdBox(q, [0, 0, 0], [0.5 - 0.2 * clamp(q[1] + 0.3), 0.4, 0.42 - 0.18 * clamp(q[1] + 0.3)], 0.14) + 0.1 * (fbm3(p, 0.45, 141) - 0.5) + 0.12 * facets(p, 0.4, 143));
    };
    const col = graniteCol(mix(C.granite, C.kingFloor, 0.45), 142, 0.6);
    rock(b, d, [c[0] - 0.72, y0 - 0.1, c[2] - 0.66], [c[0] + 0.72, y0 + 0.95, c[2] + 0.66], 0.09, (p) => col(p), { tile: 1 });
  }
}

/** A loft: rows of points, joined smoothly, facing `out(p)`. */
function loft(buf, rows, out, col, tile, closed = false) {
  const nr = rows.length, nc = rows[0].length;
  const nn = rows.map((r) => r.map(() => [0, 0, 0]));
  const quads = [];
  for (let j = 0; j < nr - 1; j++) for (let i = 0; i < nc - (closed ? 0 : 1); i++) {
    const i1 = (i + 1) % nc;
    quads.push([[j, i], [j, i1], [j + 1, i1], [j + 1, i]]);
    const q = quads.at(-1).map(([a, c]) => rows[a][c]);
    let x = cross(sub(q[2], q[0]), sub(q[3], q[1]));
    const mid = mul(q.reduce(add), 0.25);
    if (dot(x, out(mid, j)) < 0) x = neg(x);
    for (const [a, c] of quads.at(-1)) nn[a][c] = add(nn[a][c], x);
  }
  const ids = rows.map((r, j) => {
    let s = 0;
    return r.map((p, i) => {
      if (i) s += len(sub(p, r[i - 1]));
      const n = norm(nn[j][i]);
      const ax = Math.abs(n[1]) > 0.7 ? 1 : Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2;
      const T0 = ax === 0 ? N : E, B0 = ax === 1 ? N : UP;
      const T = norm(sub(T0, mul(n, dot(T0, n))));
      return buf.v(p, n, T, B0, [dot(p, T0) / tile, dot(p, B0) / tile], col(p, n));
    });
  });
  for (const q of quads) buf.quad(...q.map(([a, c]) => ids[a][c]));
}

/**
 * The coffer (P §58-59): a chocolate-brown granite box, saw-marked, its lid gone, its south-east corner broken away
 * (photographs; the break's shape estimated from them), the west side cut down for the lid to slide over.
 */
function coffer(b) {
  const c = KING.coffer;
  const x0 = KING.west + c.fromWest, x1 = x0 + c.width, z1 = KING.north - c.fromNorth, z0 = z1 - c.length;
  const y0 = KING.floor, y1 = y0 + c.height;
  const tx = (c.width - c.inWidth) / 2, tz = (c.length - c.inLength) / 2;
  const ix0 = x0 + tx, ix1 = x1 - tx, iz0 = z0 + tz, iz1 = z1 - tz, iy = y1 - c.inDepth;
  const top = (p) => {
    // The broken corner: deepest at the south-east, running up along the east side and the south end.
    const a = (x1 - p[0]) / 0.75, d = (p[2] - z0) / 1.15;
    const r = Math.hypot(Math.max(0, a), Math.max(0, d));
    const brk = 0.36 * (1 - smooth(0.05, 1, r + 0.3 * (noise2(p[0], p[2], 0.16, 151) - 0.5)));
    const wear = 0.05 * Math.max(0, noise2(p[0], p[2], 0.11, 152) - 0.42) + 0.03 * Math.max(0, noise2(p[0], p[2], 0.35, 153) - 0.4);
    const lid = p[0] < x0 + tx * 1.05 ? 1.7 * IN : 0;
    return y1 - Math.max(brk, lid) - wear;
  };
  // The rectangle's outline, outer and inner points in step, closer near the corners.
  const outer = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], inner = [[ix0, iz0], [ix1, iz0], [ix1, iz1], [ix0, iz1]];
  const ts = (L) => { const n = Math.round(L / 0.09); return [0, 0.012, ...Array.from({ length: n - 1 }, (_, i) => (i + 1) / n), 0.988]; };
  const ring = (pts, y, inset = 0) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const out = [];
    pts.forEach((p, k) => {
      const q = pts[(k + 1) % 4], o = outer[k], oq = outer[(k + 1) % 4];
      for (const t of ts(Math.hypot(oq[0] - o[0], oq[1] - o[1]))) {
        const x = lerp(p[0], q[0], t), z = lerp(p[1], q[1], t);
        const X = x + Math.sign(cx - x) * Math.min(Math.abs(cx - x), inset * (Math.abs(x - (x < cx ? x0 : x1)) < 0.3 ? 1 : 0));
        const Z = z + Math.sign(cz - z) * Math.min(Math.abs(cz - z), inset * (Math.abs(z - (z < cz ? z0 : z1)) < 0.3 ? 1 : 0));
        const pt = [X, 0, Z];
        pt[1] = typeof y === 'function' ? y(pt, k, t) : y;
        out.push(pt);
      }
    });
    return out;
  };
  const base = graniteCol(C.coffer, 161, 0.15);
  const col = (p, n) => {
    const c2 = base(p);
    const top2 = n[1] > 0.5 ? 1.12 : 1;
    const rub = p[1] > y1 - 0.12 ? 1.1 : 1; // the rim, rubbed by hands
    return [c2[0] * top2 * rub, c2[1] * top2 * rub, c2[2] * top2 * rub, 0.15];
  };
  const inset = (a, z, t) => a.map((p, k) => [lerp(p[0], z[k][0], t), lerp(p[1], z[k][1], t)]);
  const mid = [(x0 + x1) / 2, y0 + 0.5, (z0 + z1) / 2];
  loft(b, [
    ring(outer, y0 - 0.02), ring(outer, y0 + 0.3), ring(outer, y0 + 0.58), ring(outer, (p) => Math.min(y0 + 0.82, top(p) - 0.05)),
    ring(outer, (p) => top(p) - 0.022), ring(inset(outer, inner, 0.12), (p) => top(p) - 0.003), ring(inset(outer, inner, 0.5), (p) => top(p)),
    ring(inset(outer, inner, 0.88), (p) => top(p) - 0.004), ring(inner, (p) => top(p) - 0.022),
    ring(inner, (p) => Math.min(y0 + 0.75, top(p) - 0.06)), ring(inner, y0 + 0.45), ring(inner, iy),
  ], (p, j) => (j < 5 ? [p[0] - mid[0], 0.02, (p[2] - mid[2]) * 0.4] : j < 8 ? UP : [mid[0] - p[0], 0, (mid[2] - p[2]) * 0.4]), col, 1, true);
  b.flat([[ix0, iy, iz0], [ix1, iy, iz0], [ix1, iy, iz1], [ix0, iy, iz1]], UP, E, N, 1, (p) => mix(C.coffer, C.dust, 0.35));
}

// ---------------------------------------------------------------- the Queen's Chamber and its passage

function queens() {
  const b = B('queen', 'lime');
  const Qp = PASSAGES.queens, Q = QUEEN, x = Qp.a[0], w = Qp.width;
  const yF = Qp.a[1], yR = Qp.roof, zA = Qp.a[2], zStep = Qp.step.z, zB = Q.north, yS = Qp.step.floor;
  const zGap = gallery.P(gallery.gap, 0, 0)[2];
  const pc = (p) => { const k = 0.8 + 0.3 * fbm(p[2], p[1] * 2, 0.9, 201); return [...mul(mix(C.passage, C.lower, 0.3), k), 0.5]; };
  const fl = (p) => { const k = 0.8 + 0.3 * fbm(p[2], p[0] * 2, 0.6, 202); return [...mul(mix(C.dust, C.tunnelFloor, 0.5), k), 0.2]; };
  const st = { outer: 'v', cell: 0.8, bevel: 0.009, depth: 0.007, jut: 0.008, warp: 0.004, chip: 0.04, tile: 2.2, col: pc, vary: 0.08, dark: 0.45, seed: 203 };
  courses(b, frame([x, yF, 0], N, E, UP), zStep, zA, [-w / 2, w / 2], () => runJoints(zStep, zA, 1.2, 2.2, 204), { ...st, col: fl, dark: 0.6 });
  courses(b, frame([x, yS, 0], N, E, UP), zB, zStep, [-w / 2, w / 2], () => runJoints(zB, zStep, 1.2, 2.2, 205), { ...st, col: fl, dark: 0.6 });
  courses(b, frame([x, yR, 0], N, E, [0, -1, 0]), zB, zGap, [-w / 2, w / 2], () => runJoints(zB, zGap, 1.2, 2.2, 206), st);
  for (const sgn of [-1, 1]) {
    const Fw = frame([x + (sgn * w) / 2, 0, 0], N, UP, [-sgn, 0, 0]);
    // One course of even blocks, a cubit-ruled wall with a joint at mid-height (photographs).
    courses(b, Fw, zStep, zGap, [yF, (yF + yR) / 2, yR], (c) => runJoints(zStep, zGap, 1.5, 2.1, 207 + c), st);
    courses(b, Fw, zB, zStep, [yS, yF, yR], (c) => runJoints(zB, zStep, 1.5, 2.1, 209 + c), st);
  }
  courses(b, frame([x, 0, zStep], E, UP, [0, 0, -1]), -w / 2, w / 2, [yS, yF], () => [], { ...st, cell: 0.3 });
  walkFloor([x, yF, 0], E, N, -w / 2, w / 2, zStep, zA + 0.2);
  walkFloor([x, yS, 0], E, N, -w / 2, w / 2, zB, zStep);

  // Half a step, in wood.
  bar(B('modern', 'wood'), [x, (yF + yS) / 2 - 0.02, zStep - 0.18], E, N, UP, w / 2 - 0.1, 0.17, 0.02, [...C.wood, 0]);
  walkFloor([x, (yF + yS) / 2, 0], E, N, -w / 2, w / 2, zStep - 0.36, zStep);

  // The chamber: Petrie's courses (§42), its gable roof, the niche.
  const y0 = Q.footing, yW = y0 + Q.wall, yTop = y0 + Q.ridge, zr = 0.008;
  const qc = (p) => {
    const k = 0.84 + 0.26 * fbm(p[0] + p[2], p[1], 0.9, 211);
    // Salt, in pale crusts; and above, the soot of two centuries of torches (photographs).
    const salt = smooth(0.56, 0.66, fbm(p[0] - p[2] * 1.3, p[1] * 1.2, 0.8, 214)) * 0.75 + smooth(0.6, 0, p[1] - y0) * 0.3;
    const soot = 0.6 * smooth(0.45, 0.62, fbm(p[0] + p[2], p[1], 1.4, 215) + 0.06 * (p[1] - y0 - 2));
    const c = mix(mix(C.queen, C.soot, soot), [0.66, 0.6, 0.53], Math.min(0.8, salt));
    return [...mul(c, k), 0.55];
  };
  const qs = { ...st, outer: 'all', cell: 0.8, col: qc, seed: 213, vary: 0.07, dark: 0.5 };
  const lv = [0, 34.13, 67.44, 99.13, 127.13, 156.07, 184.47].map((v) => y0 + v * IN);
  const door = { u0: x - w / 2, u1: x + w / 2, v0: y0 - 1, v1: yR };
  const nz = zr + Q.niche.offset;
  const niche = Q.niche.stages.map(([a, c, wd]) => ({ u0: nz - wd / 2, u1: nz + wd / 2, v0: y0 + a, v1: y0 + c }));
  const shaft = (sh) => ({ u0: Q.east - sh.fromEast - sh.w, u1: Q.east - sh.fromEast, v0: y0 + 1.6, v1: y0 + 1.6 + sh.h });
  const FN = frame([0, 0, Q.north], E, UP, [0, 0, -1]), FS = frame([0, 0, Q.south], E, UP, N), FE = frame([Q.east, 0, 0], N, UP, [-1, 0, 0]), FW = frame([Q.west, 0, 0], N, UP, E);
  const js = (a, c, seed) => (k) => runJoints(a, c, 1.1, 2.1, seed + k);
  courses(b, FN, Q.west, Q.east, lv, js(Q.west, Q.east, 221), qs, [door, shaft(Q.shafts[0])]);
  courses(b, FS, Q.west, Q.east, lv, js(Q.west, Q.east, 231), qs, [shaft(Q.shafts[1])]);
  courses(b, FE, Q.south, Q.north, lv, js(Q.south, Q.north, 241), qs, niche);
  courses(b, FW, Q.south, Q.north, lv, js(Q.south, Q.north, 251), qs);
  recess(b, FN, shaft(Q.shafts[0]), 1.2, mul(C.queen, 0.5));
  recess(b, FS, shaft(Q.shafts[1]), 1.2, mul(C.queen, 0.5));
  // The gables' triangles, and the sloping roof slabs, six a side (their number estimated).
  for (const FF of [FE, FW]) {
    const m = 8;
    for (let k = 0; k < m; k++) {
      const a = lerp(Q.south, Q.north, k / m), c = lerp(Q.south, Q.north, (k + 1) / m);
      const h = (z) => yW + (yTop - yW) * (1 - Math.abs(z - zr) / ((Q.north - Q.south) / 2));
      b.flat([FF.P(a, yW), FF.P(c, yW), FF.P(c, Math.max(yW, h(c))), FF.P(a, Math.max(yW, h(a)))], FF.N, FF.U, FF.V, 2.2, qc);
    }
  }
  for (const [z, s] of [[Q.north, -1], [Q.south, 1]]) {
    const up = norm([0, yTop - yW, zr - z]), L = Math.hypot(yTop - yW, zr - z);
    const n = norm([0, -(Math.abs(zr - z)), s * (yTop - yW)]);
    courses(b, frame([0, yW, z], E, up, n), Q.west, Q.east, [0, L], () => [1, 2, 3, 4, 5].map((k) => lerp(Q.west, Q.east, k / 6)), { ...qs, cell: 0.6, dark: 0.45, edges: () => ({ b: false }) });
  }
  // The niche, each stage back 41 in; a hole dug further back low down by treasure hunters.
  Q.niche.stages.forEach(([a, c, wd], i) => {
    const z0 = nz - wd / 2, z1 = nz + wd / 2, xb = Q.east + Q.niche.depth;
    const s2 = { ...qs, outer: 'v', cell: 0.5, col: (p) => [...mul(qc(p).slice(0, 3), 0.9), 0.4] };
    const dug = i === 0 ? [{ u0: nz - 0.36, u1: nz + 0.4, v0: y0 + 0.02, v1: y0 + 0.86 }] : [];
    courses(b, frame([xb, 0, 0], N, UP, [-1, 0, 0]), z0, z1, [y0 + a, y0 + c], () => [], s2, dug);
    if (dug.length) recess(b, frame([xb, 0, 0], N, UP, [-1, 0, 0]), dug[0], 2.5, mul(C.queen, 0.5), { end: true });
    courses(b, frame([0, 0, z0], E, UP, N), Q.east, xb, [y0 + a, y0 + c], () => [], s2);
    courses(b, frame([0, 0, z1], E, UP, [0, 0, -1]), Q.east, xb, [y0 + a, y0 + c], () => [], s2);
    const next = Q.niche.stages[i + 1]?.[2] ?? 0;
    for (const sg of [-1, 1]) b.flat([[Q.east, y0 + c, nz + (sg * wd) / 2], [xb, y0 + c, nz + (sg * wd) / 2], [xb, y0 + c, nz + (sg * next) / 2], [Q.east, y0 + c, nz + (sg * next) / 2]], [0, -1, 0], E, N, 2.2, qc);
  });
  // The floor, rough and never finished: coarse stone under dust and grit.
  const ff = (p) => { const k = 0.78 + 0.35 * fbm(p[0], p[2], 0.5, 261); return [...mul(mix(C.dust, C.tunnelFloor, 0.35), k), 0.3]; };
  courses(b, frame([0, y0, 0], E, N, UP), Q.west, Q.east + Q.niche.depth, [Q.south, -1.3, 0.2, Q.north], (c) => runJoints(Q.west, Q.east, 1.0, 1.9, 262 + c), { ...st, outer: 'all', cell: 0.5, bevel: 0.04, depth: 0.03, jut: 0.05, warp: 0.02, chip: 0.1, col: ff, dark: 0.6 });
  walkFloor([0, y0, 0], E, N, Q.west, Q.east, Q.south, Q.north);
  walkFloor([0, y0, nz], E, N, Q.east, Q.east + 1, -0.75, 0.75);
}

// ---------------------------------------------------------------- the ways in: descending, ascending, the tunnel

function ways() {
  const D = PASSAGES.descending, A = PASSAGES.ascending;
  const down = B('down', 'lime'), rough = B('down', 'rough'), asc = B('asc', 'lime'), tun = B('tunnel', 'rough');
  const pc = (seed, base = C.passage) => (p) => { const k = 0.78 + 0.34 * fbm(p[2], p[1] * 2 + p[0], 0.8, seed), n = fbm(p[2], p[1], 2.4, seed + 1); return [...mul(mix(base, C.lower, clamp((n - 0.35) * 1.4)), k), 0.6]; };
  const st = { cell: 0.5, bevel: 0.016, depth: 0.011, jut: 0.016, warp: 0.006, chip: 0.06, tile: 2.2, col: pc(301), vary: 0.09, dark: 0.42, seed: 303 };
  const dusty = (f) => (p) => mix(f(p), [...C.dust, 0.2], 0.45);

  // ---- rough rock first: the tunnel, the cavity, the hacked stretch of the ascending passage
  const seg = (p, a, b2, w, h, k = 0.28) => {
    const L = Math.hypot(b2[0] - a[0], b2[2] - a[2]) || 1e-3;
    const hx = (b2[0] - a[0]) / L, hz = (b2[2] - a[2]) / L;
    const s = (p[0] - a[0]) * hx + (p[2] - a[2]) * hz, t = -(p[0] - a[0]) * hz + (p[2] - a[2]) * hx;
    const y = p[1] - lerp(a[1], b2[1], clamp(s / L));
    const q = [Math.abs(s - L / 2) - L / 2 - 0.35 + k, Math.abs(t) - w / 2 + k, Math.abs(y - h / 2) - h / 2 + k];
    return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(Math.max(q[0], q[1], q[2]), 0) - k;
  };
  const way = (p) => {
    let d = 1e9, floor = 1e9;
    const go = (path, w, h) => { for (let i = 0; i < path.length - 1; i++) { const a = path[i], b2 = path[i + 1], e = seg(p, a, b2, w, h); if (e < floor) floor = e; d = d > 1e8 ? e : smin(d, e, 0.5); } };
    go(tunnel.main, TUNNEL.width, TUNNEL.height);
    go(tunnel.cavity, 1.5, 1.95);
    return d;
  };
  const ascBox = (p, grow) => {
    const r = sub(p, A.a);
    const s = dot(r, ascending.dir), t = dot(r, ascending.side), q = dot(r, ascending.perp);
    return { s, t, q, d: Math.max(Math.abs(t) - A.width / 2 - grow, Math.abs(q - A.height / 2) - A.height / 2 - grow) };
  };
  const descBox = (p) => { const r = sub(p, D.a); const t = dot(r, descending.side), q = dot(r, descending.perp); return Math.max(Math.abs(t) - D.width / 2, Math.abs(q - D.height / 2) - D.height / 2); };
  const bump = (p) => {
    // Broken courses: each block stands in or out and tips its own way, so ledges run along the walls at the courses,
    // and its face is broken in facets.
    const wob = 0.12 * (fbm3(p, 0.7, 338) - 0.5);
    const c = LEVELS.findIndex((y) => y > p[1] + wob) * 2 + (hash(Math.floor((p[0] + p[2]) / 3), 339) < 0.5 ? (p[1] % 1 > 0.55 ? 1 : 0) : 0);
    const main = Math.abs(p[0]) < 2;
    const along = (main ? p[2] : p[0] * 0.8 + p[2]) + wob, across = main ? (p[0] > 0 ? 1 : 0) : p[2] > 76 ? 2 : 3;
    const w = 1.1 + 0.5 * hash(c, across, 331);
    const at = along / w + hash(c, across, 334), bl = Math.floor(at), fr = at - bl - 0.5;
    const off = 0.46 * (hash(c, bl, across, 332) - 0.5) + 0.3 * fr * (hash(c, bl, across, 335) - 0.5);
    return off * 0.85 + 0.17 * facets(p, 0.6, 333) + 0.07 * facets(p, 0.3, 337) + 0.05 * (fbm3(p, 0.3, 336) - 0.5);
  };
  const field = (p) => {
    let d = way(p);
    const a = ascBox(p, 0.06);
    // The hacked stretch: rounder and wider than the passage.
    const top = lerp(1.95, 1.3, smooth(tunnel.hacked[0], tunnel.hacked[1], a.s));
    const hk = Math.max(Math.abs(a.t) - lerp(0.74, 0.56, smooth(tunnel.hacked[0], tunnel.hacked[1], a.s)), a.q - top, -0.03 - a.q, tunnel.hacked[0] - a.s, a.s - tunnel.hacked[1] - 0.3);
    const rr = Math.hypot(Math.max(0, Math.abs(a.t) - 0.22) / 0.42, Math.max(0, a.q - top + 0.45) / 0.45) - 1;
    const hd = Math.max(hk, rr * 0.4);
    if (d > 0.9 && hd > 0.9) return Math.min(d, hd);
    const fl = tunFloor(p);
    const rockD = (e, amt) => e + bump(p) * amt * smooth(0.05, 0.45, fl === null ? 1 : p[1] - fl);
    d = rockD(d, 1);
    const h2 = hd + (fbm3(p, 0.7, 341) - 0.5) * 0.16 + facets(p, 0.3, 343) * 0.1;
    d = smin(d, h2, 0.25);
    // The built passage's floor is not undermined where the tunnel comes in over it.
    { const r = sub(p, D.a); d = Math.max(d, Math.min(D.width / 2 + 0.02 - Math.abs(dot(r, descending.side)), -dot(r, descending.perp))); }
    // Level floors, trodden and dusty.
    if (fl !== null) d = Math.max(d, fl + 0.03 * (fbm(p[0], p[2], 0.6, 345) - 0.4) - p[1]);
    return d;
  };
  const tunFloor = (p) => {
    let best = null, bd = 1.6;
    for (const path of [tunnel.main, tunnel.cavity]) for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b2 = path[i + 1];
      const dx = b2[0] - a[0], dz = b2[2] - a[2], L2 = dx * dx + dz * dz;
      const t = clamp(((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / L2);
      const dd = Math.hypot(p[0] - a[0] - dx * t, p[2] - a[2] - dz * t);
      const y = lerp(a[1], b2[1], t);
      if (dd < bd && p[1] > y - 0.8 && p[1] < y + 2.6) { bd = dd; best = y; }
    }
    return best;
  };
  const rockCol = (p, n) => {
    const a = fbm3(p, 1.2, 351), m = fbm3(p, 0.35, 354);
    let c = mix(C.tunnel, C.core, clamp((a - 0.4) * 2));
    c = mix(c, mul(C.soot, 0.9), clamp((fbm3(p, 0.8, 357) - 0.58) * 3) * (n[1] < -0.2 ? 0.9 : 0.35)); // smoked roof
    if (n[1] > 0.6) c = mix(c, C.tunnelFloor, 0.85);
    return [...mul(c, 0.8 + 0.35 * m), 0.1];
  };
  const inAsc = (p) => { const a = ascBox(p, 0); return a.s > tunnel.hacked[1] - 0.02 && a.d < 0.35; };
  const pathMouth = tunnel.mouth;
  rock(tun, (p) => Math.max(field(p), -descBox(p)), [-1.75, TUNNEL.floor - 0.6, 63.9], [8.3, 12.6, pathMouth + 0.2], 0.275, rockCol, {
    tile: 1.9,
    // Open where it comes through the descending passage's wall.
    keep: (p) => p[2] < pathMouth - 0.05 && !inAsc(p) && !(Math.abs(descBox(p)) < 0.07 && dot(sub(p, D.a), descending.perp) < D.height - 0.1),
  });
  // Walking floors along both.
  for (const path of [tunnel.main, tunnel.cavity]) for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], c = path[i + 1], d = norm(sub(c, a)), hd = norm([d[0], 0, d[2]]);
    walkFloor(add(a, mul(UP, 0.02)), d, [-hd[2], 0, hd[0]], -0.9, len(sub(c, a)) + (path === tunnel.main && i === path.length - 2 ? 0 : 0.9), -0.85, 0.85);
  }

  // ---- the descending passage: built of blocks, then cut in the rock; opened on the west where the tunnel breaks in
  const open = (F) => (u, v) => field(F.P(u, v, 0)) < 0.02;
  const hq = D.height;
  const wallW = frame(add(D.a, mul(descending.side, -D.width / 2)), descending.dir, descending.perp, descending.side);
  // The wall the tunnel opens is the west one.
  const jct = 1110.64 * IN; // where the ascending passage leaves its roof (P §38)
  const built = D.builtTo;
  const s0 = descending.from;
  const cut = [tunnel.sDesc - 2.6, tunnel.sDesc + 2.6];
  const faces = { style: (k) => ({ ...st, col: k === 'f' ? dusty(pc(305)) : pc(305) }), cs: [0, 0.5, 1], lengths: [1.2, 2.3] };
  passage(down, descending, D.width, hq, s0, cut[0], { ...faces, seed: 11, holes: { t: [{ u0: jct + 0.1, u1: jct + 1.62, v0: -0.49, v1: 0.49 }] } });
  passage(down, descending, D.width, hq, cut[0], cut[1], { ...faces, seed: 12, faces: 'ftr', holes: { t: [{ u0: jct + 0.1, u1: jct + 1.62, v0: -0.49, v1: 0.49 }] } });
  clipped(down, wallW, cut[0], cut[1], 0, hq, 0.1, (u, v) => field(wallW.P(u, v, 0)) + 0.05, pc(305));
  clipped(tun, wallW, cut[0], cut[1], 0, hq, 0.1, (u, v) => { const f = field(wallW.P(u, v, 0)); return Math.min(f + 0.05, 0.12 - f); }, pc(305));
  // The rock under the passage's floor, seen from the tunnel beside it.
  block(tun, frame(add(D.a, mul(descending.side, -D.width / 2 - 0.01)), descending.dir, descending.perp, neg(descending.side)), { u0: cut[0], u1: cut[1], v0: -1.4, v1: 0.02 }, { cell: 0.3, warp: 0.05, warpScale: 0.4, depth: 0.02, bevel: 0.03, jut: 0, tile: 1.9, dark: 0.8, col: (p) => [...mul(C.tunnel, 0.75 + 0.3 * fbm(p[2], p[1], 0.5, 371)), 0] }, 8050);
  passage(down, descending, D.width, hq, cut[1], built, { ...faces, seed: 13, holes: { t: [{ u0: jct + 0.1, u1: jct + 1.62, v0: -0.49, v1: 0.49 }] } });
  const rs = { ...st, cell: 1.0, jut: 0.05, warp: 0.02, warpScale: 0.6, bevel: 0.05, depth: 0.0, dark: 0.9, vary: 0.04, tile: 1.9, col: pc(307, C.pit) };
  passage(rough, descending, D.width, hq, built, descending.L, { style: (k) => ({ ...rs, col: k === 'f' ? dusty(rs.col) : rs.col }), lengths: [4, 7], seed: 14 });
  passage(rough, lower, PASSAGES.lower.width, PASSAGES.lower.height, 0, lower.L, { style: () => rs, lengths: [4, 7], seed: 15 });
  passage(rough, deadEnd, PASSAGES.deadEnd.width, PASSAGES.deadEnd.height, 0, deadEnd.L, { style: () => ({ ...rs, warp: 0.04 }), lengths: [4, 7], seed: 16 });
  { const e = deadEnd; b2flat(rough, e.b, e.side, PASSAGES.deadEnd.width, PASSAGES.deadEnd.height, neg(e.dir), rs.col); }
  walkFloor(D.a, descending.dir, descending.side, s0, descending.L, -D.width / 2, D.width / 2);
  walkFloor(lower.a, lower.dir, lower.side, 0, lower.L + 0.3, -0.4, 0.4);
  walkFloor(deadEnd.a, deadEnd.dir, deadEnd.side, -0.3, deadEnd.L, -0.35, 0.35);
  // The plug's lower end, red granite, over the junction.
  const plugs = B('asc', 'granite');
  const plugCol = graniteCol(C.plug, 361, 0.7);
  let s = PLUGS.from;
  PLUGS.lengths.forEach((l, i) => {
    const e = Math.min(PLUGS.to, s + l);
    const w = A.width * (i ? 0.98 : 0.92) / 2, h = A.height * 0.985;
    const cP = (u, t, q) => add(add(add(A.a, mul(ascending.dir, u)), mul(ascending.side, t)), mul(ascending.perp, q));
    for (const [u, n] of [[s + 0.005, neg(ascending.dir)], [e, ascending.dir]]) block(plugs, frame(cP(u, 0, 0), ascending.side, ascending.perp, n), { u0: -w, u1: w, v0: 0.01, v1: h }, { cell: 0.2, bevel: 0.03, depth: 0.02, warp: 0.015, warpScale: 0.3, jut: 0, chip: 0.06, tile: 1, col: plugCol, dark: 0.6 }, 8000 + i + (n === ascending.dir ? 10 : 0));
    s = e;
  });
  // The short bore between the descending passage's roof and the plugs.
  {
    const roofQ = (p) => dot(sub(p, D.a), descending.perp) - D.height;
    const bits = new Buf();
    passage(bits, ascending, A.width * 0.93, A.height, 0, PLUGS.from + 0.1, { style: () => ({ ...st, cell: 0.18, col: pc(309) }), lengths: [2, 3], seed: 17, faces: 'lrt' });
    addWhere(asc, bits, (p) => roofQ(p) > -0.02);
  }

  // ---- the ascending passage
  const a0 = tunnel.hacked[1] - 0.15, hA = A.height;
  const ac = pc(311);
  passage(asc, ascending, A.width, hA, a0, ascending.L, { style: (k) => ({ ...st, cell: 0.45, col: k === 'f' ? dusty(ac) : k === 't' ? (p) => mul(ac(p).slice(0, 3), 0.92).concat(0.5) : ac }), cs: [0, 0.52, 1], lengths: [1.1, 2.2], seed: 21 });
  walkFloor(A.a, ascending.dir, ascending.side, PLUGS.to - 0.2, ascending.L + 0.1, -A.width / 2, A.width / 2);
  // The lip where the hacked rock meets the built passage.
  {
    const F = frame(add(A.a, mul(ascending.dir, a0)), ascending.side, ascending.perp, neg(ascending.dir));
    clipped(asc, F, -0.85, 0.85, -0.12, hA + 0.4, 0.12, (u, v) => (Math.abs(u) < A.width / 2 && v > 0 && v < hA ? 1 : -1) * 1, (p) => [...mul(C.passage, 0.8), 0.4], true);
  }
  // Below the break-in: the passage's last dressed stones above the plugs.
  passage(asc, ascending, A.width, hA, PLUGS.to - 0.1, tunnel.hacked[0] + 0.15, { style: () => st, lengths: [2, 3], seed: 22, faces: 'fr' });

  // Today's steps and rails, as in the photographs: a board 0.72 m wide with cleats, a rail on each side.
  const w = B('modern', 'wood');
  const up = (q, s1, t) => add(add(add(A.a, mul(ascending.dir, s1)), mul(ascending.side, t)), mul(ascending.perp, q));
  const s1 = tunnel.breakIn + 0.6, s2 = ascending.L - 0.1;
  for (let k = 0; k < 3; k++) for (let q = s1; q < s2; q += 2.4) {
    const e = Math.min(s2, q + 2.4) - 0.006;
    bar(w, up(0.028, (q + e) / 2, -0.24 + 0.24 * k), ascending.dir, ascending.side, ascending.perp, (e - q) / 2, 0.116, 0.014, [...mul(C.wood, 0.7 + 0.35 * hash(k, Math.round(q * 10), 5)), 0], { skip: 'bfk' });
  }
  for (let q = s1 + 0.1, k = 0; q < s2; q += 0.31, k++) bar(w, up(0.056, q, (hash(k, 7) - 0.5) * 0.02), ascending.dir, ascending.side, ascending.perp, 0.026, 0.37 + 0.04 * hash(k, 8), 0.016, [...mul(C.wood, 0.72 + 0.35 * hash(k, 9)), 0], { skip: 'b' });
  for (const sg of [-1, 1]) {
    const t = sg * 0.42;
    tube(w, [up(0.72, s1 + 0.5, t), up(0.72, s2, t)], 0.043, 8, [...C.varnish, 0.35], { flatten: 0.85 });
    for (let q = s1 + 0.9; q < s2; q += 2.6) tube(w, [up(0.4, q, sg * 0.56), up(0.42, q, t), up(0.69, q, t)], 0.017, 5, [...C.paint, 1], { caps: false });
  }
  // The steel joists over the corner of the tunnel.
  for (const z of [tunnel.zIn + 0.9, tunnel.zIn + 1.5]) bar(w, [0, TUNNEL.floor + 2.0, z], E, N, UP, 1.15, 0.05, 0.06, [...C.paint, 1]);
}

/** A flat end wall of a passage. */
function b2flat(buf, at, side, w, h, n, col) {
  block(buf, frame(at, side, UP, n), { u0: -w / 2, u1: w / 2, v0: 0, v1: h }, { cell: 0.25, warp: 0.05, warpScale: 0.3, bevel: 0.05, depth: 0, jut: 0, dark: 0.9, col, tile: 1.9 }, 8100);
}

/** Copies the triangles of one buffer whose middles pass `test` into another. */
function addWhere(to, from, test) {
  const map = new Map();
  for (let t = 0; t < from.i.length; t += 3) {
    const v = [from.i[t], from.i[t + 1], from.i[t + 2]];
    if (!test(mul(v.map((k) => from.P(k)).reduce(add), 1 / 3))) continue;
    for (const k of v) {
      if (!map.has(k)) {
        map.set(k, to.count);
        to.p.push(...from.p.slice(k * 3, k * 3 + 3));
        to.n.push(...from.n.slice(k * 3, k * 3 + 3));
        to.t.push(...from.t.slice(k * 4, k * 4 + 4));
        to.uv.push(...from.uv.slice(k * 2, k * 2 + 2));
        to.c.push(...from.c.slice(k * 4, k * 4 + 4));
        to.e.push(from.e[k]);
        if (from.lit.has(k)) to.lit.set(to.count - 1, from.lit.get(k));
      }
      to.i.push(map.get(k));
    }
  }
}

/** The part of a flat face where f(u, v) > 0, its edge cut along f = 0 (marching squares): a wall with a broken opening. */
function clipped(buf, F, u0, u1, v0, v1, h, f, col, invert = false) {
  const nu = Math.ceil((u1 - u0) / h), nv = Math.ceil((v1 - v0) / h);
  const sg = invert ? -1 : 1;
  const at = (i, j) => [u0 + ((u1 - u0) * i) / nu, v0 + ((v1 - v0) * j) / nv];
  const val = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) val.push(sg * f(...at(i, j)) + (invert ? 0 : 0.03));
  const V = (i, j) => val[j * (nu + 1) + i];
  const cache = new Map();
  const vert = (u, v) => {
    const key = `${u.toFixed(4)},${v.toFixed(4)}`;
    if (!cache.has(key)) { const p = F.P(u, v, 0); cache.set(key, buf.v(p, F.N, F.U, F.V, [u / 2.2, v / 2.2], col(p))); }
    return cache.get(key);
  };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
    const poly = [];
    for (let k = 0; k < 4; k++) {
      const a = c[k], d = c[(k + 1) % 4], va = V(...a), vd = V(...d);
      if (va > 0) poly.push(at(...a));
      if (va > 0 !== vd > 0) { const t = va / (va - vd), pa = at(...a), pd = at(...d); poly.push([lerp(pa[0], pd[0], t), lerp(pa[1], pd[1], t)]); }
    }
    for (let k = 1; k < poly.length - 1; k++) buf.tri(vert(...poly[0]), vert(...poly[k]), vert(...poly[k + 1]));
  }
}

// ---------------------------------------------------------------- the subterranean chamber

function subterranean() {
  const b = B('down', 'rough'), p0 = PIT;
  const cx = (p0.east + p0.west) / 2, cz = (p0.north + p0.south) / 2;
  const W = (p0.east - p0.west) / 2, D = (p0.north - p0.south) / 2, H = (p0.roof - p0.floor) / 2;
  // The floor's height: the sunk eastern half; the western mass, left a couple of feet from the roof and cut by the
  // quarrymen's trenches into fins and humps (Petrie §37; Edgar's photographs of 1909, refs/interior.md).
  const ground = (x, z) => {
    const t = p0.east - x; // from the east wall
    const n = (fbm(x, z, 0.9, 401) - 0.5) * 0.28 + (fbm(x, z, 0.35, 402) - 0.5) * 0.1;
    let y = p0.floor + n * 0.6;
    const mass = smooth(6.6, 7.3, t + 0.5 * (noise2(z, 0, 0.9, 403) - 0.5));
    if (mass > 0) {
      const back = smooth(7, 12.5, t);
      let top = p0.floor + 1.75 + 1.45 * back + (fbm(x, z, 1.1, 404) - 0.5) * 0.9;
      // Trenches east to west, where stone was being cut away, and one across.
      const tr = (c, w) => 1 - smooth(w * 0.5, w, Math.abs(z - c - 0.15 * Math.sin(x * 1.3)));
      const cutTo = p0.floor + 0.75 + 1.5 * back;
      top = lerp(top, Math.min(top, cutTo), Math.max(tr(-4.3, 0.75), tr(-7.6, 0.55) * 0.8, (1 - smooth(0.35, 0.6, Math.abs(t - 9.4))) * 0.7));
      top = lerp(top, Math.min(top, p0.floor + 0.2 + 1.2 * back), tr(-1.3, 0.6)); // along the north wall
      y = lerp(y, Math.min(top, p0.roof - 0.28), mass);
    }
    return y;
  };
  const hl = p0.hole;
  const c = Math.cos(hl.turn), s = Math.sin(hl.turn);
  const L = PASSAGES.lower, De = PASSAGES.deadEnd;
  const d = (p) => {
    let room = sdBox(p, [cx, p0.roof - H, cz], [W, H, D], 0.05);
    const inW = smooth(0.3, 0, Math.abs(p[1] - p0.roof)); // the roof is dressed flat: little roughness
    if (room < 0.6) room += (facets(p, 0.8, 411) * 0.14 + (fbm3(p, 0.28, 414) - 0.5) * 0.06) * (1 - 0.75 * inW);
    let air = Math.max(room, (ground(p[0], p[2]) - p[1]) * 0.6);
    const u = (p[0] - hl.x) * c + (p[2] - hl.z) * s, v = -(p[0] - hl.x) * s + (p[2] - hl.z) * c;
    const hole = Math.max(Math.abs(u) - hl.side / 2, Math.abs(v) - hl.side / 2, p[1] - p0.floor - 0.6, p0.floor - hl.depth - p[1]) + (fbm3(p, 0.6, 421) - 0.5) * 0.14;
    air = Math.min(air, hole);
    const doorN = Math.max(Math.abs(p[0] - L.b[0]) - L.width / 2, L.b[1] - 0.05 - p[1], p[1] - L.b[1] - L.height, Math.abs(p[2] - p0.north) - 0.35);
    const doorNs = Math.max(Math.abs(p[0] - L.b[0]) - L.width / 2 - 0.1, p0.floor - p[1], p[1] - L.b[1] - L.height, p0.north - 0.1 - p[2], p[2] - p0.north - 0.12);
    const doorS = Math.max(Math.abs(p[0] - De.a[0]) - De.width / 2, De.a[1] - p[1], p[1] - De.a[1] - De.height, Math.abs(p[2] - p0.south) - 0.35);
    return Math.min(air, doorN, doorNs, doorS);
  };
  const col = (p, n) => {
    const a = fbm3(p, 1.6, 431), m = fbm3(p, 0.4, 434);
    let k = mix(C.pit, C.core, clamp((a - 0.4) * 1.6));
    if (n[1] > 0.6) k = mix(k, C.dust, 0.6);
    // Beds in the rock, faint bands along the walls.
    const bed = 0.92 + 0.12 * noise2(p[1] * 1, 0, 0.16, 437);
    return [...mul(k, (0.78 + 0.36 * m) * bed), 0.1];
  };
  rock(b, d, [p0.west - 0.6, p0.floor - hl.depth - 0.5, p0.south - 0.6], [p0.east + 0.6, p0.roof + 0.5, p0.north + 0.6], 0.39, col, { tile: 1.9, keep: (p) => !(p[2] > p0.north + 0.3 || p[2] < p0.south - 0.3) || Math.abs(p[0] - 7.2) > 0.6 });
  // Walking: the sunk floor, a strip round the pit.
  const x0 = p0.east - 6.6;
  const step = 0.6;
  for (let x = x0; x < p0.east - 0.05; x += step) for (let z = p0.south; z < p0.north - 0.05; z += step) {
    const xb = Math.min(p0.east, x + step), zb = Math.min(p0.north, z + step);
    const u = ((x + xb) / 2 - hl.x) * c + ((z + zb) / 2 - hl.z) * s, v = -((x + xb) / 2 - hl.x) * s + ((z + zb) / 2 - hl.z) * c;
    if (Math.abs(u) < hl.side / 2 + 0.1 && Math.abs(v) < hl.side / 2 + 0.1) continue;
    const q = [[x, z], [xb, z], [xb, zb], [x, zb]].map(([a, e]) => floors.v([a, Math.max(p0.floor - 0.05, ground(a, e)), e], UP, E, N, [0, 0], [1, 1, 1, 0]));
    floors.quad(...q);
  }
  // From the passage's floor down to the chamber's, steps today.
  for (let i = 0; i < 3; i++) walkFloor([L.b[0], lerp(p0.floor, L.b[1], (3 - i) / 4), p0.north], E, N, -0.45, 0.45, -0.3 * (i + 1), -0.3 * i);
}

// ---------------------------------------------------------------- closed to visitors: the relieving chambers, the corridor

function relieving() {
  const R = RELIEVING;
  const Cm = R.chambers[4], z = R.z;
  const x1 = R.east, x0 = R.east - Cm.length, half = Cm.width / 2;
  const b = B('campbell', 'rough'), g = B('campbell', 'granite');
  // The gable: eleven limestone slabs a side (Vyse I, p. 277), meeting at the ridge with a gap that has opened there.
  const lime = (p) => { const k = 0.8 + 0.34 * fbm(p[0] * 1.2, p[2] + p[1], 0.7, 501), n = fbm(p[0], p[2], 2, 502); return [...mul(mix([0.62, 0.57, 0.49], C.upper, n * 0.7), k), 0.35]; };
  const L = Math.hypot(half, Cm.apex - Cm.spring);
  for (const sg of [-1, 1]) {
    const O = [0, Cm.spring, z + sg * half], up = norm([0, Cm.apex - Cm.spring, -sg * half]);
    const n = norm([0, -half, -sg * (Cm.apex - Cm.spring)]);
    const js = []; for (let k = 1; k < 11; k++) js.push(x0 + ((x1 - x0) * (k + 0.25 * (hash(k, sg + 2, 503) - 0.5))) / 11);
    courses(b, frame(O, E, up, n), x0, x1, [0, L - 0.014], () => js, { edges: () => ({ t: false }), cell: 0.9, bevel: 0.014, depth: 0.012, jut: 0.035, warp: 0.008, chip: 0.05, tile: 1.9, col: lime, vary: 0.08, dark: 0.35, seed: 504 });
    // The low wall they stand on, down to the beams.
    courses(b, frame([0, 0, z + sg * half], E, UP, [0, 0, -sg]), x0, x1, [Cm.floor - 0.75, Cm.spring], () => runJoints(x0, x1, 0.7, 1.5, 505 + sg), { cell: 0.5, bevel: 0.04, depth: 0.04, jut: 0.06, warp: 0.03, warpScale: 0.4, chip: 0.1, tile: 1.9, col: lime, dark: 0.35, vary: 0.12 });
  }
  // The gap along the ridge: an inch to an inch and a half (P §63).
  b.flat([[x0, Cm.apex - 0.012, z - 0.02], [x1, Cm.apex - 0.012, z - 0.02], [x1, Cm.apex - 0.012, z + 0.02], [x0, Cm.apex - 0.012, z + 0.02]], [0, -1, 0], E, N, 2, [0.01, 0.009, 0.008, 0]);
  // The ends: rough core masonry (P §63).
  for (const [x, n, id] of [[x1, [-1, 0, 0], 1], [x0, E, 2]]) {
    const F = frame([x, 0, z], N, UP, n);
    const lv = [60.9, 61.7, 62.35, 62.95, 63.5, 64.2];
    for (let k = 0; k < lv.length - 1; k++) {
      const hAt = (y) => (y <= Cm.spring ? half : half * (1 - (y - Cm.spring) / (Cm.apex - Cm.spring)));
      const us = [-half, ...runJoints(-half, half, 0.8, 1.6, 510 + k + id * 7), half];
      const bits = new Buf();
      for (let i = 0; i < us.length - 1; i++) block(bits, F, { u0: us[i], u1: us[i + 1], v0: lv[k], v1: lv[k + 1] }, { cell: 0.2, bevel: 0.05, depth: 0.06, jut: 0.1, warp: 0.04, warpScale: 0.35, chip: 0.12, tile: 1.9, col: (p) => mix(lime(p), [...C.core, 0.1], 0.5), dark: 0.35, vary: 0.14, seed: 511 }, 8300 + k * 10 + i + id * 100);
      addWhere(b, bits, (p) => Math.abs(p[2] - z) < hAt(p[1]) + 0.3);
    }
  }
  // The floor: the rough tops of eight granite beams, each a rounded hump at its own height (levels within the 2024 survey's range).
  const gc = graniteCol(C.granite, 521, 0.8);
  const nb = 8, bw = (x1 - x0) / nb;
  for (let k = 0; k < nb; k++) {
    const h0 = Cm.floor + (hash(k, 523) - 0.5) * 0.55;
    const nx = 9, nz = 15;
    const uvOf = blockUvPlain(k, x0 + bw * (k + 0.5));
    grid(g, frame([0, 0, 0], E, N, UP), nx, nz, (i, j) => {
      const t = [0, 0.015, 0.1, 0.25, 0.5, 0.75, 0.9, 0.985, 1][i], u = x0 + bw * (k + t), v = z + lerp(-half - 0.05, half + 0.05, j / (nz - 1));
      const e = Math.min(t, 1 - t);
      const y = e < 0.01 ? Cm.floor - 0.5 : h0 - 0.26 * (1 - smooth(0.05, 0.3, e)) + 0.24 * (fbm(u, v, 0.8, 524) - 0.5) + 0.07 * (fbm(u, v, 0.3, 525) - 0.5);
      const c2 = mix(gc([u, y, v]), [...mul(C.dust, 0.9), 0.1], 0.35 + 0.3 * fbm(u, v, 0.6, 526));
      const q = e < 0.01 ? 0.45 : 1;
      return { u, v, w: y, c: [c2[0] * q, c2[1] * q, c2[2] * q, 0.1] };
    }, uvOf);
    walkFloor([0, h0 + 0.02, z], E, N, x0 + bw * k, x0 + bw * (k + 1), -half + 0.5, half - 0.5);
  }
  quarryMarks(x0, x1, L);

  // Davison's chamber: a metre high, the rough tops of the King's Chamber's beams under a smooth granite roof.
  {
    const Dv = R.chambers[0], gd = B('davison', 'granite'), hd = Dv.width / 2, xa = R.east - Dv.length;
    const gc2 = graniteCol(mix(C.granite, C.graniteWarm, 0.3), 531, 0.6);
    const stD = { cell: 0.7, bevel: 0.01, depth: 0.008, jut: 0.02, warp: 0.004, chip: 0.04, tile: 1, col: gc2, vary: 0.12, dark: 0.45, seed: 532 };
    courses(gd, frame([0, Dv.ceiling, z], E, N, [0, -1, 0]), xa, R.east, [-hd, hd], () => [1, 2, 3, 4, 5, 6, 7].map((k) => lerp(xa, R.east, k / 8)), stD);
    for (const sg of [-1, 1]) courses(gd, frame([0, 0, z + sg * hd], E, UP, [0, 0, -sg]), xa, R.east, [Dv.floor - 0.35, Dv.ceiling], () => runJoints(xa, R.east, 0.9, 1.9, 533 + sg), { ...stD, jut: 0.05 });
    for (const [x, n] of [[R.east, [-1, 0, 0]], [xa, E]]) courses(gd, frame([x, 0, z], N, UP, n), -hd, hd, [Dv.floor - 0.35, Dv.ceiling], () => runJoints(-hd, hd, 0.9, 1.6, 535), { ...stD, jut: 0.05, col: (p) => mix(C.upper, C.lower, fbm(p[2], p[1], 0.8, 536)).concat(0.2) });
    for (let k = 0; k < 9; k++) {
      const h0 = Dv.floor + (hash(k, 541) - 0.5) * 0.3, w = (R.east - xa) / 9;
      grid(gd, frame([0, 0, 0], E, N, UP), 7, 7, (i, j) => {
        const t = [0, 0.02, 0.2, 0.5, 0.8, 0.98, 1][i], u = xa + w * (k + t), v = z + lerp(-hd, hd, j / 6), e = Math.min(t, 1 - t);
        const y = e < 0.01 ? Dv.floor - 0.35 : h0 - 0.14 * (1 - smooth(0.05, 0.3, e)) + 0.14 * (fbm(u, v, 0.8, 542) - 0.5);
        const c2 = mix(gc2([u, y, v]), [...mul(C.dust, 0.8), 0], 0.4);
        const q = e < 0.01 ? 0.5 : 1;
        return { u, v, w: y, c: [c2[0] * q, c2[1] * q, c2[2] * q, 0] };
      }, blockUvPlain(k + 20, xa + w * (k + 0.5)));
      walkFloor([0, h0 + 0.02, z], E, N, xa + w * k, xa + w * (k + 1), -hd + 0.2, hd - 0.2);
    }
  }
}
// mid: the beam's middle, so that its sides take their texture down their height.
const blockUvPlain = (k, mid = null) => (u, v, w) => ({ uv: [u + k * 0.31 - (mid === null ? 0 : Math.sign(u - mid) * w), v + k * 0.17], T: E, B: N });

/** The builders' painted marks (marks.mjs draws them): flat pieces a hair above the stone, in Campbell's chamber. */
function quarryMarks(x0, x1, L) {
  const R = RELIEVING, Cm = R.chambers[4], z = R.z, half = Cm.width / 2;
  const m = B('campbell', 'marks');
  const face = (sg) => {
    const up = norm([0, Cm.apex - Cm.spring, -sg * half]);
    return frame([0, Cm.spring, z + sg * half], E, up, norm([0, -half, -sg * (Cm.apex - Cm.spring)]));
  };
  const put = (F, u, v, w, h, cell, turn = 0) => {
    const [a0, b0, a1, b1] = cell;
    const uv = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]];
    const c = Math.cos(turn), s = Math.sin(turn);
    const pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([p, q]) => F.P(u + p * c - q * s, v + p * s + q * c, 0.03));
    const ids = pts.map((p, k) => m.v(p, F.N, F.U, F.V, uv[k], [1, 1, 1, 0]));
    m.quad(...ids);
  };
  MARKS.forEach((k) => put(face(k.side === 'south' ? -1 : 1), lerp(x0, x1, k.at), k.up * L, k.w, k.h, k.cell, k.turn ?? 0));
}
export const MARKS = [
  // The gang "Friends of Khufu", the king's name in its ring: turned on its side, as the slab was when it was set.
  { side: 'south', at: 0.5, up: 0.45, w: 1.8, h: 0.45, cell: [0, 0.5, 1, 1], turn: Math.PI / 2 },
  { side: 'north', at: 0.5, up: 0.3, w: 2.6, h: 0.55, cell: [0, 0, 1, 0.5] },
];

function corridor() {
  const b = B('nfc', 'rough');
  const { x, y, zN, zS, half, height } = nfc;
  // Walls of roughly dressed blocks, a roof of gabled beams, a floor of flat stones (the 2023 endoscope pictures); the
  // section, 2.02 by 2.18 m, is measured to the ridge, the height where the beams spring estimated.
  const spring = 1.22;
  const col = (p) => { const k = 0.76 + 0.36 * fbm(p[2] + p[0], p[1], 0.6, 601); return [...mul(mix(C.upper, C.core, fbm(p[2], p[1] + p[0], 1.7, 602)), k), 0.1]; };
  const st = { cell: 0.4, bevel: 0.035, depth: 0.035, jut: 0.07, warp: 0.025, warpScale: 0.35, chip: 0.12, tile: 1.9, col, vary: 0.13, dark: 0.32, seed: 603 };
  const Lz = zN - zS;
  for (const sg of [-1, 1]) {
    const F = frame([x + sg * half, y, zS], N, UP, [-sg, 0, 0]);
    courses(b, F, 0, Lz, [0, 0.66, spring], (c) => runJoints(0, Lz, 0.9, 1.7, 604 + c * 3 + sg), st);
    const rise = height - spring, U = norm([-sg * half, rise, 0]), n = norm([-sg * rise, -half, 0]);
    courses(b, frame([x + sg * half, y + spring, zS], N, U, n), 0, Lz, [0, Math.hypot(half, rise)], () => runJoints(0, Lz, 1.1, 1.6, 620), { ...st, jut: 0.05, bevel: 0.02, depth: 0.015, dark: 0.4 });
  }
  courses(b, frame([x, y, zS], E, N, UP), -half, half, [0, 0.9, 2.1, 3.2, 4.4, 5.6, 6.7, 7.9, Lz], (c) => (c % 2 ? [-0.2] : [0.25]), { ...st, jut: 0.05, col: (p) => mix(col(p), [...C.dust, 0], 0.5) });
  for (const [z, n, s] of [[zN, [0, 0, -1], 1], [zS, N, 2]]) {
    const bits = new Buf();
    courses(bits, frame([x, y, z], E, UP, n), -half, half, [0, 0.8, 1.45, height + 0.02], (c) => runJoints(-half, half, 0.7, 1.2, 630 + c + s), { ...st, cell: 0.24 });
    addWhere(b, bits, (p) => Math.abs(p[0] - x) < (p[1] - y < spring ? half : half * (1 - (p[1] - y - spring) / (height - spring))) + 0.3);
  }
  walkFloor([x, y + 0.01, zS], E, N, -half, half, 0, Lz);
}

// ---------------------------------------------------------------- lamp fittings

function fittings() {
  const b = B('modern', 'wood');
  for (const l of lamps) {
    const U = norm(l.axis), W = norm(sub(l.aim, mul(U, dot(l.aim, U)))), V = norm(cross(W, U));
    const at = (u, v, w) => add(add(add(l.p, mul(U, u)), mul(V, v)), mul(W, w));
    const white = [...C.paint, 1];
    if (l.kind === 'small') {
      // A bulkhead lamp: a short drum with a bright glass.
      tube(b, [at(0, 0, -0.06), at(0, 0, -0.01)], 0.05, 8, [...C.steel, 1], { caps: false });
      tube(b, [at(0, 0, -0.012), at(0, 0, 0.0)], 0.04, 8, [1, 1, 1, 1], { e: 1 });
    } else {
      // A tube in a shallow reflector, lying on the floor or the ramp.
      const hl = l.kind === 'batten' ? 0.3 : 0.2;
      bar(b, at(0, 0, -0.045), U, V, W, hl, 0.05, 0.012, white);
      tube(b, [at(-hl + 0.02, 0, -0.015), at(hl - 0.02, 0, -0.015)], 0.018, 6, [1, 1, 1, 1], { e: 1 });
      for (const sv of [-1, 1]) bar(b, at(0, sv * 0.05, -0.02), U, W, V, hl, 0.025, 0.003, white);
    }
  }
}

grandGallery();
antechamber();
kingsChamber();
queens();
ways();
subterranean();
relieving();
corridor();
fittings();

export { zones, floors, lamps };
