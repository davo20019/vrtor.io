// The Forum as it stood in October 79: the long paved square, its two-storey colonnades (the west one's northern half
// still being rebuilt after the earthquake of 62), the Temple of Jupiter at the north end with Vesuvius behind it,
// the arches beside the temple, and the statue bases down the middle, placed from Mau's plan (Pompeii, its Life
// and Art, 1899, Plan II) and set on OpenStreetMap's outline of the square.
//
// u runs across the square (east positive), v along it (north positive) from the south colonnade's column line.
import { seeded } from './geo.js';

const O = [30.42, -61.78], A = [-0.40028, 0.9164], E = [0.9164, 0.40028];
export const F = (u, v) => [O[0] + u * E[0] + v * A[0], O[1] + u * E[1] + v * A[1]];
/** Mau's plan was laid on OSM's outline in an earlier frame; his statue bases are placed in it. */
const F0 = (u, v) => [30.2 + u * 0.92132 + v * -0.38879, -62.85 + u * 0.38879 + v * 0.92132];
/** Yaw (about y) that turns local +z onto the square's long axis. */
export const YAW = Math.atan2(A[0], A[1]);
/**
 * The paving. CyArk's scan: 3.05 m higher at the temple than at the south end, over 107.7 m; the south end set at
 * 33.2 m (PBMP). North of the temple platform it rises more gently.
 */
export const pav = (v) => (v < 110.3 ? 33.2 + (0.0283 * (v - 2.67)) : 36.25 + 0.014 * (v - 110.3));

// All from the scan (u across, v along, m): the open paving between the step edges, the steps, the column lines, the
// portico back walls.
const OPEN = { w: -14.3, e: 14.3, s: 2.67, n: 110.3 };
const COLW = -16.85, COLE = 16.95, BACKW = -21.95, BACKE = 25.3, BACKS = -8.65;
const STEP = 0.22, FLOOR = 0.45;
const LOW = { h: 3.76, r0: 0.355, r1: 0.29, ent: 1.26 }, UP = { h: 3.0, r0: 0.2, r1: 0.18, ent: 0.55 };
const TEMPLE = { u0: -6.84, u1: 8.5, v0: 116.37, v1: 147.17, podium: 3.2, cu: 0.83 };


export function buildForum(b, grid) {
  const rnd = seeded(62);
  const W = (pts) => pts.map(([u, v]) => F(u, v));
  const rect = (u0, v0, u1, v1) => W([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  const floor = (key, ring, dl, tile = 1.8) => {
    b.floor(key, [ring], (x, z) => pav(local(x, z)[1]) + dl, { tile, rot: -YAW });
    grid.paint([ring], (x, z) => pav(local(x, z)[1]) + dl);
  };
  const { w, e, s: so, n } = OPEN, mid = (w + COLW) / 2, mide = (e + COLE) / 2, mids = so / 2;
  // The open square and the ground either side of the temple, at paving level.
  floor('forum', W([[w, so], [e, so], [e, n], [BACKE, n], [BACKE, 150.5], [TEMPLE.u1, 150.5], [TEMPLE.u1, n], [TEMPLE.u0, n], [TEMPLE.u0, 150.5], [BACKW, 150.5], [BACKW, n], [w, n]]), 0, 3.0);
  // Each portico is two steps up, each about a metre deep (the scan: a step of 2.0 to 2.1 m, its tread halfway).
  floor('sidewalk', rect(mid, mids, w, n), STEP, 1.2); floor('sidewalk', rect(e, mids, mide, n), STEP, 1.2); floor('sidewalk', rect(w, mids, e, so), STEP, 1.2);
  floor('portico', rect(BACKW, BACKS, mid, n), FLOOR, 1.5); floor('portico', rect(mide, BACKS, BACKE, n), FLOOR, 1.5); floor('portico', rect(mid, BACKS, mide, mids), FLOOR, 1.5);
  const riser = (u0, v0, u1, v1, lo, hi) => {
    const [x0, z0] = F(u0, v0), [x1, z1] = F(u1, v1);
    b.wall('lava', x0, z0, x1, z1, pav(v0) + lo - 0.02, pav(v1) + lo - 0.02, pav(v0) + hi, pav(v1) + hi, { tile: 1, vy0: 0 });
  };
  riser(w, so, w, n, 0, STEP); riser(e, n, e, so, 0, STEP); riser(e, so, w, so, 0, STEP);
  riser(mid, mids, mid, n, STEP, FLOOR); riser(mide, n, mide, mids, STEP, FLOOR); riser(mide, mids, mid, mids, STEP, FLOOR);
  // The porticoes' north ends, where they meet the ground beside the temple.
  riser(w, n, BACKW, n, 0, FLOOR); riser(BACKE, n, e, n, 0, FLOOR);

  // Columns: the south row (11, 3.04 apart, the corner bay 3.29), the west (2.83 to 3.0 apart: two storeys as far
  // as the middle stretch, one storey at the north, the last bays not yet built), the east (2.81 apart at the south,
  // 2.30 in front of Eumachia's building and on, on plinths), the Macellum's square pillars.
  const cols = [];
  cols.push({ u: COLW, v: 0, kind: 'low', up: false });
  for (let k = 0; k < 11; k++) cols.push({ u: -13.56 + k * 3.04, v: 0, kind: 'low', up: false });
  for (let v = 2.95; v < 108; v += 2.95) cols.push({ u: COLW + v * 0.0068, v, kind: v > 94 ? 'building' : 'low', up: v < 70 });
  for (let v = 2.81; v < 25; v += 2.81) cols.push({ u: COLE, v, kind: 'low', up: false });
  for (let v = 29.9; v < 107.5; v += 2.3) cols.push({ u: COLE + 0.15, v, kind: 'plinth', up: false });
  for (let k = 0; k < 6; k++) cols.push({ u: -16.9 + k * 3.8, v: -4.45, kind: 'low', up: false });
  for (let k = 0; k < 5; k++) cols.push({ u: 21.38, v: -4.6 + k * 4.24, kind: 'low', up: false });
  for (const c of cols) {
    const [x, z] = F(c.u, c.v), y = pav(c.v) + FLOOR;
    grid.blockDisc(x, z, 0.45);
    if (c.kind === 'building') { unfinished(b, x, y, z, rnd); continue; }
    if (c.kind === 'plinth') { plinthColumn(b, x, y, z); continue; }
    doric(b, x, y, z);
    if (c.up) ionic(b, x, y + LOW.h + LOW.ent + 0.25, z);
  }
  for (let k = 0; k < 15; k++) {
    const v = 108.9 + k * 2.457, [x, z] = F(18.6, v), y = pav(v);
    b.box('tufa', x, y + 2.3, z, 0.7, 4.6, 0.7, YAW, { tile: 1 });
    grid.blockDisc(x, z, 0.5);
  }
  // Entablatures, gallery floors, parapets and roofs, a stretch at a time: (u0,v0)->(u1,v1) along the column line,
  // the wall behind each end, and whether it has an upper storey.
  const run = (u0, v0, u1, v1, back0, back1, upper, ent = LOW.ent, lowH = LOW.h) => {
    const [x0, z0] = F(u0, v0), [x1, z1] = F(u1, v1), L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y = pav((v0 + v1) / 2) + FLOOR;
    b.box('stucco', cx, y + lowH + ent / 2, cz, 0.78, ent, L + 0.8, yaw, { tile: 1.2, bottom: true });
    const [bx0, bz0] = F(...back0), [bx1, bz1] = F(...back1), depth = Math.hypot(bx0 - x0, bz0 - z0);
    const ox = (bx0 - x0) / depth, oz = (bz0 - z0) / depth;
    let er = y + lowH + ent;
    if (upper) {
      // Gallery floor from the column line back to the wall: its underside is the colonnade's ceiling.
      const ring = [[x0, z0], [x1, z1], [bx1, bz1], [bx0, bz0]];
      b.floor('wood', [ring], () => er, { tile: 1.2, down: true, col: [0.62, 0.55, 0.48, 1] });
      b.floor('portico', [ring], () => er + 0.25, { tile: 1.5 });
      const y2 = er + 0.25;
      b.box('stucco', cx, y2 + 0.5, cz, 0.22, 1.0, L, yaw, { tile: 1.2 });
      b.box('stucco', cx, y2 + UP.h + UP.ent / 2, cz, 0.55, UP.ent, L + 0.55, yaw, { tile: 1.2, bottom: true });
      er = y2 + UP.h + UP.ent;
    }
    const top = er + depth * 0.27;
    // The back wall above the house fronts, up to the roof.
    b.wall('plaster', bx1, bz1, bx0, bz0, er - 1.2, er - 1.2, top + 0.1, top + 0.1, { tile: 2, cb: [0.9, 0.86, 0.78, 1], ct: [0.86, 0.82, 0.75, 1] });
    const ex0 = x0 - ox * 0.7, ez0 = z0 - oz * 0.7, ex1 = x1 - ox * 0.7, ez1 = z1 - oz * 0.7;
    b.quad('tiles', [ex1, er - 0.15, ez1], [ex0, er - 0.15, ez0], [bx0, top, bz0], [bx1, top, bz1], [[0, 0], [L / 1.6, 0], [L / 1.6, 4], [0, 4]]);
    b.quad('wood', [ex0, er - 0.16, ez0], [ex1, er - 0.16, ez1], [bx1, top - 0.01, bz1], [bx0, top - 0.01, bz0], [[0, 0], [L, 0], [L, 4], [0, 4]], [0.4, 0.34, 0.28, 1]);
    return top;
  };
  run(COLW, 0, COLW + 69 * 0.0068, 69, [BACKW, 0], [BACKW, 69], true);
  run(COLW + 69 * 0.0068, 69, COLW + 94 * 0.0068, 94, [BACKW, 69], [BACKW, 94], false);
  run(COLE, -0.5, COLE, 26.5, [BACKE, -0.5], [BACKE, 26.5], false);
  run(COLE + 0.15, 28.5, COLE + 0.15, 108.5, [BACKE, 28.5], [BACKE, 108.5], false, 0.7, 4.6);
  run(18.6, 107.7, 18.6, 145.2, [BACKE, 107.7], [BACKE, 145.2], false, 0.5, 4.6);
  run(COLW - 0.4, 0, COLE + 0.4, 0, [COLW - 0.4, BACKS], [COLE + 0.4, BACKS], false);
  // Beams over the inner rows (south, and the east's south end).
  const beam = (u0, v0, u1, v1) => {
    const [x0, z0] = F(u0, v0), [x1, z1] = F(u1, v1), y = pav((v0 + v1) / 2) + FLOOR + LOW.h + 0.35;
    b.box('stucco', (x0 + x1) / 2, y, (z0 + z1) / 2, 0.55, 0.7, Math.hypot(x1 - x0, z1 - z0) + 0.6, Math.atan2(x1 - x0, z1 - z0), { tile: 1.2, bottom: true });
  };
  beam(-16.9, -4.45, 21.38, -4.45); beam(21.38, -4.6, 21.38, 12.35);
  // The west colonnade's last bays: the old one taken down, the new one rising (shored with timber).
  scaffold(b, ...F(COLW + 0.65, 97.35), pav(97.35) + FLOOR, rnd);
  scaffold(b, ...F(COLW + 0.7, 103.25), pav(103.25) + FLOOR, rnd);
  for (let k = 0; k < 7; k++) {
    const v = 95 + k * 2, [x, z] = F(-19.4 - (k % 2) * 0.8, v);
    b.box('tufa', x, pav(v) + FLOOR + 0.3, z, 1.1, 0.6, 0.62, YAW + (k % 3) * 0.2, { tile: 1 });
  }

  southHalls(b, grid);
  basilicaFront(b);
  temple(b, grid);
  // The two arches the scan finds: beside the temple's front (west), and into Via del Foro (north-east, skewed 3.7°).
  arch(b, grid, ...F(-10.625, 117.87), pav(117.87), YAW, { W: 6.15, D: 2.1, ow: 3.05, crown: 5.35, H: 7.9, key: 'marble' });
  arch(b, grid, ...F(13.0, 148.3), pav(148.3), YAW + (3.7 * Math.PI) / 180, { W: 10.7, D: 2.7, ow: 4.1, crown: 6.2, H: 9.4, key: 'marble' });
  const statues = bases(b, grid);
  const stalls = market(b, grid, rnd);
  return { statues, stalls };
}

/** Scene (x, z) to the square's (u, v). */
export function local(x, z) {
  const dx = x - O[0], dz = z - O[1];
  return [dx * E[0] + dz * E[1], dx * A[0] + dz * A[1]];
}

/** Lower order (the scan): shaft 0.71 m across at the foot, 0.57 at the top, 3.76 m to the architrave. */
function doric(b, x, y, z) {
  b.cylinder('stucco_col', x, y, z, LOW.r0, LOW.r1, LOW.h - 0.32, { seg: 16, flutes: 20, tile: 1.2 });
  b.cylinder('stucco_col', x, y + LOW.h - 0.32, z, LOW.r1, 0.4, 0.16, { seg: 16, tile: 1.2 });
  b.box('stucco_col', x, y + LOW.h - 0.08, z, 0.86, 0.16, 0.86, YAW, { tile: 1.2, bottom: true });
}
/** Upper order on the west: 0.40 m across, 2.9 to 3.15 m high. */
function ionic(b, x, y, z) {
  b.cylinder('stucco_col', x, y, z, UP.r0 + 0.05, UP.r0 + 0.03, 0.14, { seg: 14, top: true });
  b.cylinder('stucco_col', x, y + 0.14, z, UP.r0, UP.r1, UP.h - 0.36, { seg: 14, flutes: 24, tile: 1.2 });
  b.box('stucco_col', x, y + UP.h - 0.13, z, 0.62, 0.18, 0.4, YAW, { tile: 1.2, bottom: true });
  b.box('stucco_col', x, y + UP.h - 0.02, z, 0.52, 0.05, 0.52, YAW, { tile: 1.2 });
}
/** The east colonnade in front of Eumachia's building: a slimmer shaft (0.57 m) on a plinth 0.9 m high. */
function plinthColumn(b, x, y, z) {
  b.box('marble', x, y + 0.45, z, 0.74, 0.9, 0.74, YAW, { tile: 0.8 });
  b.cylinder('marble', x, y + 0.9, z, 0.285, 0.25, 3.4, { seg: 16, flutes: 20, tile: 1 });
  b.cylinder('capital', x, y + 4.3, z, 0.25, 0.4, 0.3, { seg: 14, tile: 0.6 });
  b.box('marble', x, y + 4.6 - 0.05, z, 0.8, 0.1, 0.8, YAW, { tile: 0.8 });
}

/** A limestone column still going up: drums stacked to some height, more lying by it. */
function unfinished(b, x, y, z, rnd) {
  const n = Math.floor(rnd() * 5);
  const h = [0, 0.9, 1.8, 2.7, LOW.h - 0.36][n];
  b.box('forum', x, y + 0.1, z, 1.05, 0.2, 1.05, YAW, { tile: 1 });
  if (h) b.cylinder('forum', x, y + 0.2, z, 0.43, 0.4, h, { seg: 16, tile: 1, top: true });
  if (n === 4) b.box('forum', x, y + 0.2 + h + 0.12, z, 1.0, 0.24, 1.0, YAW, { tile: 1 });
  if (rnd() < 0.45) {
    const a = rnd() * 6.28, d = 1.6 + rnd();
    const cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
    b.box('forum', cx, y + 0.42, cz, 0.84, 0.84, 0.9, a, { tile: 1 });
  }
}
function scaffold(b, x, z, y, rnd) {
  const poles = [[-1.1, -1.1], [1.1, -1.1], [1.1, 1.1], [-1.1, 1.1]];
  for (const [px, pz] of poles) b.cylinder('wood', x + px, y, z + pz, 0.07, 0.06, 5.6 + rnd() * 0.6, { seg: 6 });
  for (const h of [1.9, 3.8]) {
    b.box('wood', x, y + h, z - 1.1, 2.4, 0.1, 0.1, 0); b.box('wood', x, y + h, z + 1.1, 2.4, 0.1, 0.1, 0);
    b.box('wood', x - 1.1, y + h, z, 0.1, 0.1, 2.4, 0); b.box('wood', x + 1.1, y + h, z, 0.1, 0.1, 2.4, 0);
    b.box('wood', x, y + h + 0.06, z + 0.9, 2.2, 0.05, 0.4, 0);
  }
}


/** The three civic halls behind the south colonnade (the scan: about 8.5, 9.5 and 12.2 m wide; doors unresolved). */
function southHalls(b, grid) {
  const H = 10.5, yb = pav(BACKS) + FLOOR;
  const doors = [[-15.5, -8.5], [-3.6, 4.4], [9.6, 19.8]];
  let u = BACKW;
  const wall = (u0, u1, y0, y1) => {
    const [x0, z0] = F(u1, BACKS), [x1, z1] = F(u0, BACKS);
    b.wall('plaster', x0, z0, x1, z1, yb + y0, yb + y0, yb + y1, yb + y1, { tile: 2, cb: [0.9, 0.86, 0.8, 1], ct: [0.86, 0.83, 0.77, 1] });
  };
  for (const [a, c] of doors) {
    wall(u, a, -0.1, H); wall(a, c, 7.0, H);
    const [x0, z0] = F(c, BACKS - 0.7), [x1, z1] = F(a, BACKS - 0.7);
    b.wall('shade', x0, z0, x1, z1, yb, yb, yb + 7, yb + 7, { cb: [0.12, 0.1, 0.09, 1] });
    for (const uu of [a, c]) {
      const [p0x, p0z] = F(uu, BACKS), [p1x, p1z] = F(uu, BACKS - 0.7);
      uu === a ? b.wall('plaster', p1x, p1z, p0x, p0z, yb, yb, yb + 7, yb + 7, { cb: [0.6, 0.58, 0.55, 1] }) : b.wall('plaster', p0x, p0z, p1x, p1z, yb, yb, yb + 7, yb + 7, { cb: [0.6, 0.58, 0.55, 1] });
    }
    const top = [F(a, BACKS), F(c, BACKS), F(c, BACKS - 0.7), F(a, BACKS - 0.7)];
    b.floor('plaster', [top], () => yb + 7, { down: true, col: [0.4, 0.38, 0.35, 1] });
    u = c;
  }
  wall(u, BACKE, -0.1, H);
  const top = [F(BACKW, -13), F(BACKE, -13), F(BACKE, BACKS), F(BACKW, BACKS)];
  b.floor('tiles', [top], (x, z) => yb + H + 0.4 + (local(x, z)[1] + 13) * 0.08, { tile: 1.6, rot: -YAW });
  grid.block([top]);
}

/** The Basilica's front onto the west colonnade: five doorways (3.30, 3.00, 3.10, 3.10, 3.15 m) between piers. */
export const BASILICA = [-4.5, 19.5];
function basilicaFront(b) {
  const y0 = pav(8) + FLOOR, H = 10.5, D = 5.6;
  const gaps = [];
  let v = -2.7;
  for (const [door, pier] of [[3.3, 1.85], [3.0, 0.9], [3.1, 0.9], [3.1, 1.85], [3.15, 0]]) { gaps.push([v, v + door]); v += door + pier; }
  const pieces = [];
  let at = BASILICA[0];
  for (const [a, c] of gaps) { pieces.push([at, a]); at = c; }
  pieces.push([at, BASILICA[1]]);
  for (const [v0, v1] of pieces) {
    const [x0, z0] = F(BACKW, v0), [x1, z1] = F(BACKW, v1);
    // Outside, Mau ch. VIII: "below, a yellow base with a projecting red border along the upper edge; above, a plain white surface".
    b.wall('plaster', x0, z0, x1, z1, y0 - 0.1, y0 - 0.1, y0 + 1.4, y0 + 1.4, { tile: 2, cb: [0.86, 0.66, 0.36, 1], ct: [0.92, 0.72, 0.4, 1] });
    b.wall('plaster', x0, z0, x1, z1, y0 + 1.4, y0 + 1.4, y0 + 1.58, y0 + 1.58, { tile: 2, cb: [0.68, 0.34, 0.26, 1], ct: [0.68, 0.34, 0.26, 1] });
    b.wall('plaster', x0, z0, x1, z1, y0 + 1.58, y0 + 1.58, y0 + H, y0 + H, { tile: 2, cb: [0.96, 0.94, 0.9, 1], ct: [0.9, 0.88, 0.84, 1] });
  }
  for (const [a, c] of gaps) {
    const [x0, z0] = F(BACKW, a), [x1, z1] = F(BACKW, c);
    b.wall('plaster', x0, z0, x1, z1, y0 + 6.4, y0 + 6.4, y0 + H, y0 + H, { tile: 2 });
    // Through each door: the dim hall, its screen of brick columns 5.6 m in.
    const [d0x, d0z] = F(BACKW - D - 2, a), [d1x, d1z] = F(BACKW - D - 2, c);
    b.wall('shade', d0x, d0z, d1x, d1z, y0, y0, y0 + 6.4, y0 + 6.4, { cb: [0.16, 0.14, 0.12, 1] });
    for (const vv of [a, c]) {
      const [p0x, p0z] = F(BACKW, vv), [p1x, p1z] = F(BACKW - D - 2, vv);
      vv === a ? b.wall('plaster', p0x, p0z, p1x, p1z, y0, y0, y0 + 6.4, y0 + 6.4, { cb: [0.5, 0.47, 0.43, 1], ct: [0.3, 0.28, 0.26, 1] }) : b.wall('plaster', p1x, p1z, p0x, p0z, y0, y0, y0 + 6.4, y0 + 6.4, { cb: [0.5, 0.47, 0.43, 1], ct: [0.3, 0.28, 0.26, 1] });
    }
    const top = [F(BACKW, a), F(BACKW, c), F(BACKW - D - 2, c), F(BACKW - D - 2, a)];
    b.floor('plaster', [top], () => y0 + 6.4, { down: true, col: [0.36, 0.34, 0.31, 1] });
    b.floor('floor', [top], () => y0 + 0.01, { tile: 1.6, col: [0.6, 0.55, 0.5, 1] });
    const [cx, cz] = F(BACKW - D, (a + c) / 2);
    b.cylinder('opus', cx, y0, cz, 0.39, 0.37, 6.4, { seg: 14, col: [0.7, 0.66, 0.6, 1] });
  }
}

/**
 * The Temple of Jupiter, from the scan: podium 15.35 m wide and 3.2 m high, a platform 18.85 x 3.9 m in front of it
 * (1.85 m high, sheer at the front: its side stairs are a reconstruction), six steps up to the porch, six columns
 * across (2.61 m apart, 0.95 m thick) and four deep, the cella 14 m wide with a door 4.2 m wide. The column height
 * (ten diameters) and the roof are reconstructed.
 */
function temple(b, grid) {
  const { u0, u1, v0, v1, podium, cu } = TEMPLE, base = pav(110.3), top = base + podium;
  const [cx, cz] = F(cu + 0.0, (v0 + v1) / 2), Lp = v1 - v0, Wp = u1 - u0;
  b.box('stucco', cx, base + podium / 2 - 0.1, cz, Wp, podium + 0.2, Lp, YAW, { tile: 1.5, col: [0.93, 0.91, 0.87, 1] });
  b.box('stucco', cx, top - 0.12, cz, Wp + 0.3, 0.24, Lp + 0.3, YAW, { tile: 1.5, col: [0.93, 0.91, 0.87, 1] });
  b.box('stucco', cx, base + 0.2, cz, 16.8, 0.4, Lp + 0.7, YAW, { tile: 1.5, col: [0.93, 0.91, 0.87, 1] });
  // The platform, and stairs to it at each end (reconstructed).
  const pv0 = 110.31, pv1 = 114.27, pu0 = -8.65, pu1 = 10.2, ph = 1.85;
  const [px, pz] = F((pu0 + pu1) / 2, (pv0 + pv1) / 2);
  b.box('stucco', px, base + ph / 2 - 0.1, pz, pu1 - pu0, ph + 0.2, pv1 - pv0, YAW, { tile: 1.5, col: [0.93, 0.91, 0.87, 1] });
  b.box('marble', px, base + ph + 0.04, pz, pu1 - pu0 + 0.2, 0.08, pv1 - pv0 + 0.2, YAW, { tile: 1 });
  grid.paint([[F(pu0, pv0), F(pu1, pv0), F(pu1, pv1), F(pu0, pv1)]], () => base + ph + 0.08);
  const flights = [[pu0 + 0.1, pu0 + 1.7], [pu1 - 1.7, pu1 - 0.1]], n1 = 9, r1 = ph / n1, t1 = 0.42;
  for (const [a, c] of flights) {
    for (let k = 0; k < n1; k++) {
      const v = pv0 - (n1 - k) * t1 + t1 / 2, [sx, sz] = F((a + c) / 2, v), h = (k + 1) * r1;
      b.box('marble', sx, base + h / 2, sz, c - a, h, t1, YAW, { tile: 1 });
    }
    const ring = [F(a, pv0 - n1 * t1), F(c, pv0 - n1 * t1), F(c, pv0), F(a, pv0)];
    grid.paint([ring], (x, z) => base + Math.max(0, Math.min(ph, Math.floor((local(x, z)[1] - (pv0 - n1 * t1)) / t1 + 1) * r1)));
  }
  // Six steps from the platform to the porch, 12.2 m wide between cheeks.
  const n2 = 6, r2 = (podium - ph) / n2, t2 = (v0 + 0.1 - pv1) / n2;
  for (let k = 0; k < n2; k++) {
    const v = pv1 + (k + 0.5) * t2, [sx, sz] = F(cu, v), h = ph + (k + 1) * r2;
    b.box('marble', sx, base + h / 2, sz, 12.2, h, t2, YAW, { tile: 1 });
  }
  for (const s of [-1, 1]) {
    const [kx, kz] = F(cu + s * 6.55, (pv1 + v0) / 2);
    b.box('stucco', kx, base + 1.4, kz, 0.9, 2.8, v0 - pv1, YAW, { tile: 1.5 });
  }
  grid.paint([[F(cu - 6.1, pv1), F(cu + 6.1, pv1), F(cu + 6.1, v0 + 0.1), F(cu - 6.1, v0 + 0.1)]], (x, z) => base + ph + Math.max(0, Math.min(podium - ph, Math.floor((local(x, z)[1] - pv1) / t2 + 1) * r2)));
  // The porch floor, walkable up to the cella door.
  const porch = [F(u0 + 0.2, v0 + 0.1), F(u1 - 0.2, v0 + 0.1), F(u1 - 0.2, 127.1), F(u0 + 0.2, 127.1)];
  b.floor('marble', [porch], () => top + 0.01, { tile: 1.2, rot: -YAW });
  grid.paint([porch], () => top + 0.01);
  const H = 9.5, D = 0.95, cols = [];
  for (let k = 0; k < 6; k++) cols.push([-5.73 + k * 2.614, 117.24]);
  for (let k = 1; k < 4; k++) for (const u of [-5.69, 7.37]) cols.push([u, 117.24 + k * 2.65]);
  for (const [u, v] of cols) {
    const [x, z] = F(u, v);
    // Tufa under white stucco (Mau ch. VIII), dulled and patchy after the earthquake: about #d3cec5.
    const dirt = [0.95, 0.93, 0.9, 1];
    b.cylinder('stucco_col', x, top, z, D * 0.6, D * 0.58, 0.18, { seg: 16, top: true, col: dirt });
    b.cylinder('stucco_col', x, top + 0.18, z, D * 0.53, D * 0.5, 0.28, { seg: 16, col: dirt });
    b.cylinder('stucco_col', x, top + 0.46, z, D / 2, D * 0.43, H - 1.56, { seg: 18, flutes: 24, tile: 1.5, col: dirt });
    b.cylinder('capital', x, top + H - 1.1, z, D * 0.43, D * 0.72, 0.96, { seg: 16, tile: 1, col: dirt });
    b.box('stucco_col', x, top + H - 0.07, z, 1.36, 0.14, 1.36, YAW, { tile: 1, col: dirt });
    grid.blockDisc(x, z, 0.58);
  }
  // Still being mended seventeen years after the earthquake: scaffolds at the front corners, and new blocks and drums
  // lying cut on the platform below (Mau found it used as a stonecutters' yard).
  const rt = seeded(62);
  scaffold(b, ...F(-5.73, 117.64), top, rt);
  scaffold(b, ...F(7.34, 117.64), top, rt);
  for (let k = 0; k < 9; k++) {
    const u = -8.2 + rt() * 2.4 + (k > 4 ? 15.6 : 0), v = 110.9 + rt() * 2.6, [x, z] = F(u, v), y = pav(110.31) + 1.85;
    if (k % 3 === 0) b.cylinder('forum', x, y, z, 0.46, 0.46, 0.6 + rt() * 0.3, { seg: 16, top: true });
    else b.box('forum', x, y + 0.3, z, 0.6 + rt() * 0.6, 0.6, 0.9 + rt() * 0.8, YAW + rt() * 0.4, { tile: 1 });
  }
  // Cella: outer 14.0 m wide, walls 1.0 m (the front 0.9), door 4.2 m, antae 1.1 m forward of the front wall.
  const cw0 = cu - 7.0, cw1 = cu + 7.0, cf = 128.3, cb = 146.9;
  const wall = (ua, va, ub, vb, ya, yb2) => { const [x0, z0] = F(ua, va), [x1, z1] = F(ub, vb); b.wall('stucco', x0, z0, x1, z1, top + ya, top + ya, top + yb2, top + yb2, { tile: 1.5 }); };
  wall(cw0, cb, cw0, cf - 1.1, 0, H); wall(cw1, cf - 1.1, cw1, cb, 0, H); wall(cw1, cb, cw0, cb, 0, H);
  wall(cw0, cf - 1.1, cw0 + 1, cf - 1.1, 0, H); wall(cw1 - 1, cf - 1.1, cw1, cf - 1.1, 0, H);
  wall(cw0 + 1, cf - 1.1, cw0 + 1, cf, 0, H); wall(cw1 - 1, cf, cw1 - 1, cf - 1.1, 0, H);
  wall(cw0 + 1, cf, cu - 2.1, cf, 0, H); wall(cu + 2.1, cf, cw1 - 1, cf, 0, H); wall(cu - 2.1, cf, cu + 2.1, cf, 7.6, H);
  const [d0x, d0z] = F(cu - 2.1, cf + 0.9), [d1x, d1z] = F(cu + 2.1, cf + 0.9);
  b.wall('shade', d0x, d0z, d1x, d1z, top, top, top + 7.6, top + 7.6, { cb: [0.07, 0.06, 0.05, 1] });
  wall(cu - 2.1, cf, cu - 2.1, cf + 0.9, 0, 7.6); wall(cu + 2.1, cf + 0.9, cu + 2.1, cf, 0, 7.6);
  grid.block([[F(cw0, cf - 1.1), F(cw1, cf - 1.1), F(cw1, v1), F(cw0, v1)]]);
  // Entablature, the porch's coffered ceiling, pediment and roof.
  const [ex, ez] = F(cu, (v0 + 0.2 + v1) / 2), el = v1 - v0 - 0.2, ew = Wp - 0.1, hu = Wp / 2;
  b.box('marble', ex, top + H + 0.95, ez, ew, 1.9, el, YAW, { tile: 1.5 });
  b.floor('wood', [[F(u0 + 0.1, v0 + 0.2), F(u1 - 0.1, v0 + 0.2), F(u1 - 0.1, cf - 1.1), F(u0 + 0.1, cf - 1.1)]], () => top + H, { down: true, tile: 0.9, col: [0.75, 0.68, 0.6, 1] });
  const rp = top + H + 1.9, ridge = rp + hu * Math.tan((15 * Math.PI) / 180);
  const [fa, fb, fr] = [F(u0 - 0.25, v0 + 0.05), F(u1 + 0.25, v0 + 0.05), F(cu, v0 + 0.05)];
  const [ba, bb, br] = [F(u0 - 0.25, v1 + 0.1), F(u1 + 0.25, v1 + 0.1), F(cu, v1 + 0.1)];
  b.raw('stucco', [[fa[0], rp, fa[1]], [fb[0], rp, fb[1]], [fr[0], ridge, fr[1]]], [0, 1, 2], { uv: [[0, 0], [1, 0], [0.5, 0.3]] });
  b.raw('stucco', [[ba[0], rp, ba[1]], [bb[0], rp, bb[1]], [br[0], ridge, br[1]]], [0, 2, 1], { uv: [[0, 0], [1, 0], [0.5, 0.3]] });
  b.quad('tiles', [ba[0], rp - 0.05, ba[1]], [fa[0], rp - 0.05, fa[1]], [fr[0], ridge, fr[1]], [br[0], ridge, br[1]], [[0, 0], [20, 0], [20, 6], [0, 6]]);
  b.quad('tiles', [fb[0], rp - 0.05, fb[1]], [bb[0], rp - 0.05, bb[1]], [br[0], ridge, br[1]], [fr[0], ridge, fr[1]], [[0, 0], [20, 0], [20, 6], [0, 6]]);
}

/** An honorary arch: piers faced with marble, one opening, an attic. Plan sizes from the scan; heights restored. */
function arch(b, grid, x, z, y, yaw, { W, D, ow, crown, H, key }) {
  const c = Math.cos(yaw), s = Math.sin(yaw), r = ow / 2, spring = crown - r;
  const P = (a, d) => [x + a * c + d * s, z - a * s + d * c];
  for (const k of [-1, 1]) {
    const [px, pz] = P(k * (ow / 2 + (W - ow) / 4), 0);
    b.box(key, px, y + crown / 2, pz, (W - ow) / 2, crown, D, yaw, { tile: 1.5 });
    grid.block([[P(k * ow / 2, -D / 2), P(k * W / 2, -D / 2), P(k * W / 2, D / 2), P(k * ow / 2, D / 2)]]);
  }
  b.box(key, x, y + crown + (H - crown) / 2, z, W, H - crown, D, yaw, { tile: 1.5, bottom: true });
  b.box(key, x, y + H + 0.1, z, W + 0.3, 0.2, D + 0.3, yaw, { tile: 1 });
  // The vault, in six facets; and the spandrels either side of it on both faces.
  for (let k = 0; k < 6; k++) {
    const a0 = (k / 6) * Math.PI, a1 = ((k + 1) / 6) * Math.PI;
    const [ax, az] = P(-Math.cos(a0) * r, -D / 2), [bx, bz] = P(-Math.cos(a1) * r, -D / 2), [cx2, cz2] = P(-Math.cos(a1) * r, D / 2), [dx, dz] = P(-Math.cos(a0) * r, D / 2);
    const ya = y + spring + Math.sin(a0) * r, yb = y + spring + Math.sin(a1) * r;
    b.quad(key, [ax, ya, az], [dx, ya, dz], [cx2, yb, cz2], [bx, yb, bz], [[0, 0], [D, 0], [D, 1], [0, 1]], [0.75, 0.73, 0.7, 1]);
    for (const f of [-1, 1]) {
      const [p0x, p0z] = P(-Math.cos(a0) * r, f * D / 2), [p1x, p1z] = P(-Math.cos(a1) * r, f * D / 2), cornerA = -Math.cos(a0) * r, cornerB = -Math.cos(a1) * r;
      const [q0x, q0z] = P(cornerA, f * D / 2), [q1x, q1z] = P(cornerB, f * D / 2);
      const pts = [[p0x, ya, p0z], [p1x, yb, p1z], [q1x, y + crown, q1z], [q0x, y + crown, q0z]];
      if (f > 0) b.quad(key, pts[0], pts[3], pts[2], pts[1], [[0, 0], [0, 1], [1, 1], [1, 0]]);
      else b.quad(key, pts[0], pts[1], pts[2], pts[3], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
  }
}

/** Statue bases from Mau's plan (Plan II), and what stood on them: the statues are lost; scanned Romans stand in. */
function bases(b, grid) {
  const list = [
    { u: 2.4, v: 8.3, w: 2.4, l: 4.6, h: 2.3, kind: 'equestrian' },
    { u: -6.1, v: 10, w: 2.1, l: 4.1, h: 2.2, kind: 'equestrian' },
    { u: 11.5, v: 6.8, w: 1.9, l: 3.8, h: 2.2, kind: 'equestrian' },
    { u: 2.0, v: 20.9, w: 2.0, l: 4.0, h: 2.2, kind: 'equestrian' },
    { u: -10.6, v: 57.6, w: 5.6, l: 2.2, h: 1.9, kind: 'triple' },
    { u: 0.7, v: 86, w: 4.6, l: 7.6, h: 2.4, kind: 'equestrian' },
    { u: -12.4, v: 81.4, w: 1.3, l: 2.6, h: 1.8, kind: 'togatus' },
    { u: -11.8, v: 64, w: 1.2, l: 1.2, h: 1.9, kind: 'togatus' },
    { u: -11.8, v: 70, w: 1.2, l: 1.2, h: 1.9, kind: 'togatus' },
    { u: -11.8, v: 92, w: 1.2, l: 1.2, h: 1.9, kind: 'standing' },
    { u: -11.8, v: 99, w: 1.2, l: 1.2, h: 1.9, kind: 'togatus' },
  ];
  const out = [];
  for (const s of list) {
    const [x, z] = F0(s.u, s.v), v = local(x, z)[1], y = pav(v);
    b.box('marble', x, y + s.h / 2, z, s.w, s.h, s.l, YAW, { tile: 1.2 });
    b.box('marble', x, y + 0.12, z, s.w + 0.24, 0.24, s.l + 0.24, YAW, { tile: 1.2 });
    b.box('marble', x, y + s.h - 0.1, z, s.w + 0.18, 0.2, s.l + 0.18, YAW, { tile: 1.2 });
    const [u, vv] = local(x, z), hw = s.w / 2 + 0.3, hl = s.l / 2 + 0.3;
    grid.block([[F(u - hw, vv - hl), F(u + hw, vv - hl), F(u + hw, vv + hl), F(u - hw, vv + hl)]]);
    if (s.kind === 'triple') for (const o of [-1.7, 0, 1.7]) { const [tx, tz] = F(u + o, vv); out.push({ x: tx, y: y + s.h, z: tz, yaw: YAW, kind: 'togatus' }); }
    else out.push({ x, y: y + s.h, z, yaw: YAW, kind: s.kind });
  }
  return out;
}

/** Market day: trestle tables under awnings along the east side, by the Macellum's door. */
function market(b, grid, rnd) {
  const cloths = [[0.82, 0.74, 0.6, 1], [0.66, 0.32, 0.22, 1], [0.8, 0.78, 0.7, 1], [0.55, 0.5, 0.38, 1], [0.72, 0.6, 0.38, 1]];
  const out = [];
  for (let k = 0; k < 7; k++) {
    const u = 11.6 - (k % 2) * 0.4, v = 60 + k * 6.3 + rnd() * 1.5, [x, z] = F(u, v), y = pav(v);
    const yaw = YAW + Math.PI / 2 + (rnd() - 0.5) * 0.1, c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (a, d) => [x + a * c + d * s, z - a * s + d * c];
    b.box('wood', x, y + 0.82, z, 2.2, 0.06, 0.85, yaw);
    for (const [a, d] of [[-1, -0.35], [1, -0.35], [1, 0.35], [-1, 0.35]]) { const [px, pz] = P(a, d); b.box('wood', px, y + 0.4, pz, 0.06, 0.8, 0.06, yaw); }
    for (const [a, d] of [[-1.25, -0.9], [1.25, -0.9], [1.25, 0.9], [-1.25, 0.9]]) { const [px, pz] = P(a, d); b.cylinder('wood', px, y, pz, 0.04, 0.035, d < 0 ? 2.25 : 2.0, { seg: 5 }); }
    const col = cloths[k % cloths.length];
    const [a0x, a0z] = P(-1.35, -1.0), [a1x, a1z] = P(1.35, -1.0), [a2x, a2z] = P(1.35, 1.0), [a3x, a3z] = P(-1.35, 1.0);
    b.quad('cloth', [a0x, y + 2.25, a0z], [a1x, y + 2.25, a1z], [a2x, y + 2.0, a2z], [a3x, y + 2.0, a3z], [[0, 0], [1, 0], [1, 1], [0, 1]], col);
    b.quad('cloth', [a1x, y + 2.24, a1z], [a0x, y + 2.24, a0z], [a3x, y + 1.99, a3z], [a2x, y + 1.99, a2z], [[0, 0], [1, 0], [1, 1], [0, 1]], col.map((v, i) => (i < 3 ? v * 0.7 : 1)));
    // Goods: baskets, jars, a heap of something.
    for (let j = 0; j < 5; j++) {
      const [gx, gz] = P(-0.8 + j * 0.4, (rnd() - 0.5) * 0.4);
      if (rnd() < 0.5) b.cylinder('basket', gx, y + 0.85, gz, 0.16, 0.19, 0.16, { seg: 10, top: true, col: [0.9, 0.8, 0.6, 1] });
      else b.cylinder('terracotta', gx, y + 0.85, gz, 0.1, 0.06, 0.26, { seg: 8, top: true });
    }
    for (let j = 0; j < 3; j++) { const [gx, gz] = P(-0.9 + j * 0.9, -0.75); b.cylinder('terracotta', gx, y, gz, 0.18, 0.24, 0.62, { seg: 10, top: true }); }
    grid.block([[P(-1.3, -0.95), P(1.3, -0.95), P(1.3, 0.55), P(-1.3, 0.55)]]);
    out.push([x, z]);
  }
  return out;
}
