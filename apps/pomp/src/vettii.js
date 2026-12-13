// Inside the House of the Vettii: the entrance passage, the atrium with its basin and the owners' two strongboxes,
// the peristyle garden with its eighteen columns, fountain statues and basins, the painted rooms opening off it,
// and the lararium in the kitchen court. Walls from Mau's plan (vettii-plan.js); paintings in fresco.js.
import { COLUMNS, COMPLUVIUM, ENTRANCE, IMPLUVIUM, LARARIUM, M, PX, ROOMS, WALLS } from './vettii-plan.js';
import { KERB, streetLevel } from './ground.js';
import { seeded } from './geo.js';

/** Floor of the house and of the garden bed (m a.s.l.; 0.8 m under PBMP's, so the door sits a step above the street). */
export const FL = 37.2, GL = 36.9;
const ROOM_H = 6.2, ATRIUM_H = 8.1, COL_H = 4.5;
/** Yaw that lays a box's width along the plan's x and its depth along the plan's y. */
const YX = Math.atan2(-0.017109, 0.03577);

/** The house's outline in plan pixels (the four corners OSM and Mau agree on). */
const OUTLINE = [[119, 48], [933, 58], [918, 982], [925, 975], [119, 1030]];
const PERISTYLE = [[119, 313], [562, 313], [562, 993], [119, 1030]];
const GARDEN = [[210, 418], [458, 418], [458, 895], [210, 895]];

/** What a point of the plan is: a room key, 'out' (the street side) or 'in' (an unnamed service room). */
function roomAt(px, py) {
  const south = 1030 - ((1030 - 977) * (px - 115)) / (765 - 115);
  if (px < 119 || px > 930 || py > south || py < 50) return 'out';
  if (px > 925 && (py < 576 || py > 642)) return 'out';
  let best = null, area = Infinity;
  for (const [k, r] of Object.entries(ROOMS)) {
    const [x0, y0, x1, y1] = r.box;
    if (px >= x0 && px <= x1 && py >= y0 && py <= y1 && (x1 - x0) * (y1 - y0) < area) { best = k; area = (x1 - x0) * (y1 - y0); }
  }
  return best ?? 'in';
}

/** Wall paint by room: [socle, upper] colours (the fresco panels go over these where they're known). */
const PAINT = {
  out: [[0.68, 0.34, 0.26, 1], [0.94, 0.92, 0.88, 1]],
  c: [[0.1, 0.09, 0.08, 1], [0.6, 0.15, 0.1, 1]],
  l: [[0.12, 0.1, 0.09, 1], [0.62, 0.17, 0.11, 1]],
  m: [[0.12, 0.1, 0.09, 1], [0.62, 0.17, 0.11, 1]],
  // Rooms whose walls are photographed (public/fresco): dado, main zone and upper zone as the photographs average,
  // with the dado's top and the main zone's top in metres (room n's scaled to the plan, as its paintings are).
  n: [[0.6, 0.39, 0.38, 1], [0.74, 0.54, 0.32, 1], [0.57, 0.33, 0.13, 1], 0.51, 2.25],
  p: [[0.39, 0.48, 0.55, 1], [0.79, 0.63, 0.47, 1], [0.88, 0.71, 0.5, 1], 0.6, 2.9],
  // White ground framed in red, the paintings in the middle of three walls (Pompeii in Pictures, room x').
  x1: [[0.55, 0.27, 0.2, 1], [0.9, 0.86, 0.78, 1]],
  // q: cinnabar over a black predella that carries the Cupids' frieze, white architecture above (q-north.webp).
  q: [[0.41, 0.36, 0.33, 1], [0.92, 0.28, 0.24, 1], [0.86, 0.82, 0.74, 1], 0.7, 3.3, [[0.2, 0.19, 0.2, 1], 0.8, 1.22]],
  r: [[0.58, 0.18, 0.12, 1], [0.86, 0.82, 0.72, 1]],
  in: [[0.6, 0.56, 0.5, 1], [0.86, 0.83, 0.77, 1]],
  v: [[0.6, 0.56, 0.5, 1], [0.88, 0.85, 0.79, 1]],
  s: [[0.58, 0.18, 0.12, 1], [0.9, 0.87, 0.8, 1]],
};
const paint = (k) => PAINT[k] ?? PAINT.in;

export function buildVettii(b, grid) {
  const rnd = seeded(7);
  const W = (ring) => ring.map(([x, y]) => M(x, y));
  const box = ([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const outline = W(OUTLINE);
  // Floors: the house at one level, the garden bed below it.
  b.floor('floor', [outline, W(GARDEN), W(box(IMPLUVIUM.rim))], () => FL, { tile: 1.6 });
  grid.paint([outline], () => FL);
  b.floor('soil', [W(GARDEN)], () => GL, { tile: 2 });
  grid.paint([W(GARDEN)], () => GL);
  // The garden's edge: a stylobate the columns stand on, stepped down to the bed.
  const g = W(GARDEN);
  for (let k = 0; k < 4; k++) {
    const [x0, z0] = g[k], [x1, z1] = g[(k + 1) % 4];
    b.wall('lava', x0, z0, x1, z1, GL - 0.02, GL - 0.02, FL, FL, { tile: 1, cb: [0.9, 0.88, 0.85, 1] });
  }

  // Walls.
  for (const [x1, y1, x2, y2, t] of WALLS) {
    if (t === 0) { pier(b, grid, x1, y1, x2, y2); continue; }
    wallSeg(b, grid, x1, y1, x2, y2, t);
  }
  // Lintels over the doorways: any gap of under 3 m between two walls in line.
  const ends = [];
  for (const [x1, y1, x2, y2, t] of WALLS) if (t) { ends.push({ p: [x1, y1], q: [x2, y2], t }); ends.push({ p: [x2, y2], q: [x1, y1], t }); }
  const seen = new Set();
  for (const a of ends) for (const c of ends) {
    if (a === c || a.q === c.p) continue;
    const dx = a.p[0] - a.q[0], dy = a.p[1] - a.q[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    const gx = c.p[0] - a.p[0], gy = c.p[1] - a.p[1], along = gx * ux + gy * uy, off = Math.abs(gx * uy - gy * ux);
    const cx = c.q[0] - c.p[0], cy = c.q[1] - c.p[1], cl = Math.hypot(cx, cy);
    if (along < 15 || along > 3.0 / PX || off > 6 || (cx * ux + cy * uy) / cl < 0.95) continue;
    const key = [a.p, c.p].map(String).sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    const tall = roomAt((a.p[0] + c.p[0]) / 2 + uy * 20, (a.p[1] + c.p[1]) / 2 - ux * 20) === 'c' || roomAt((a.p[0] + c.p[0]) / 2 - uy * 20, (a.p[1] + c.p[1]) / 2 + ux * 20) === 'c';
    const top = isAtrium(a.p[0], a.p[1], c.p[0], c.p[1]) ? ATRIUM_H : ROOM_H, h = along * PX > 2.2 ? 3.6 : 2.9;
    const [ax, az] = M(...a.p), [bx, bz] = M(...c.p), yaw = Math.atan2(bx - ax, bz - az);
    b.box('plaster', (ax + bx) / 2, FL + (h + top) / 2, (az + bz) / 2, Math.min(a.t, c.t) * PX, top - h, along * PX + 0.02, yaw, { bottom: true, col: tall ? paint('c')[1] : [0.86, 0.83, 0.77, 1] });
  }

  // Columns of the peristyle: fluted, stuccoed white, the lowest third painted red; a beam over them all round.
  for (const [px, py] of COLUMNS) {
    const [x, z] = M(px, py);
    b.cylinder('stucco_col', x, FL, z, 0.25, 0.25, 1.4, { seg: 14, col: [0.62, 0.18, 0.12, 1] });
    b.cylinder('stucco_col', x, FL + 1.4, z, 0.25, 0.21, COL_H - 1.75, { seg: 14, flutes: 20, tile: 1.2 });
    b.cylinder('stucco_col', x, FL + COL_H - 0.35, z, 0.21, 0.3, 0.2, { seg: 14 });
    b.box('stucco_col', x, FL + COL_H - 0.08, z, 0.66, 0.16, 0.66, YX, { bottom: true });
    grid.blockDisc(x, z, 0.36);
  }
  for (let k = 0; k < 4; k++) {
    const [x0, z0] = M(...GARDEN[k]), [x1, z1] = M(...GARDEN[(k + 1) % 4]), L = Math.hypot(x1 - x0, z1 - z0);
    b.box('stucco', (x0 + x1) / 2, FL + COL_H + 0.25, (z0 + z1) / 2, 0.5, 0.5, L + 0.5, Math.atan2(x1 - x0, z1 - z0), { bottom: true, col: [0.9, 0.86, 0.78, 1] });
  }

  // Roofs and ceilings. Rooms: flat ceilings under a tiled roof. Atrium: sloping in to the opening over the basin.
  // Peristyle: a lean-to from the walls down to the beam over the columns.
  const atrium = ROOMS.c.box, A = [[atrium[0], atrium[1]], [atrium[2], atrium[1]], [atrium[2], atrium[3]], [atrium[0], atrium[3]]];
  const holes = [W(A), W(PERISTYLE), W(box(ROOMS.s.open)), W(box(ROOMS.v.open))];
  b.floor('plaster', [outline, ...holes], () => FL + 5.6, { down: true, col: [0.86, 0.83, 0.76, 1] });
  b.floor('tiles', [outline, ...holes], () => FL + ROOM_H + 0.25, { tile: 1.6, rot: 0.44 });
  const level = (ring, outer, inner) => { const set = new Set(W(ring).map(String)); return ([x, z]) => (set.has(`${x},${z}`) ? inner : outer); };
  const comp = box(COMPLUVIUM);
  const atriumY = level(comp, FL + ATRIUM_H + 0.05, FL + 7.0);
  b.floor('wood', [W(A), W(comp)], (x, z) => atriumY([x, z]) - 0.2, { down: true, tile: 1, col: [0.55, 0.42, 0.32, 1] });
  b.floor('tiles', [W(A), W(comp)], (x, z) => atriumY([x, z]), { tile: 1.6, rot: 0.44 });
  // Terracotta gutter round the opening.
  const cw = W(comp);
  for (let k = 0; k < 4; k++) {
    const [x0, z0] = cw[k], [x1, z1] = cw[(k + 1) % 4];
    b.wall('terracotta', x0, z0, x1, z1, FL + 6.75, FL + 6.75, FL + 7.05, FL + 7.05, { tile: 0.5 });
  }
  const periY = level(GARDEN, FL + 5.9, FL + COL_H + 0.45);
  b.floor('wood', [W(PERISTYLE), W(GARDEN)], (x, z) => periY([x, z]) - 0.15, { down: true, tile: 1, col: [0.6, 0.48, 0.36, 1] });
  b.floor('tiles', [W(PERISTYLE), W(GARDEN)], (x, z) => periY([x, z]) + 0.05, { tile: 1.6, rot: 0.44 });

  // The impluvium: a marble-lined basin, a little water in it from the last rain.
  const rim = W(box(IMPLUVIUM.rim)), basin = W(box(IMPLUVIUM.basin));
  b.floor('marble', [rim, basin], () => FL + 0.12, { tile: 0.8 });
  for (let k = 0; k < 4; k++) {
    const [x0, z0] = rim[k], [x1, z1] = rim[(k + 1) % 4];
    b.wall('marble', x1, z1, x0, z0, FL, FL, FL + 0.12, FL + 0.12, { tile: 0.8 });
    const [a0, c0] = basin[k], [a1, c1] = basin[(k + 1) % 4];
    b.wall('marble', a0, c0, a1, c1, FL - 0.25, FL - 0.25, FL + 0.12, FL + 0.12, { tile: 0.8 });
  }
  b.floor('marble', [basin], () => FL - 0.25, { tile: 0.8, col: [0.8, 0.8, 0.78, 1] });
  b.floor('water', [basin], () => FL - 0.12);
  grid.block([rim]);
  // A marble table at the basin's far end, as stood in many atria.
  const [tx, tz] = M(717, 680), yaw = YX;
  b.box('marble', tx, FL + 0.82, tz, 1.5, 0.1, 0.7, yaw, { tile: 0.6 });
  for (const s of [-1, 1]) { const [lx, lz] = M(717 + s * 16, 680); b.box('marble', lx, FL + 0.4, lz, 0.14, 0.78, 0.6, yaw, { tile: 0.6 }); }
  grid.block([[M(695, 670), M(740, 670), M(740, 692), M(695, 692)]]);
  // The two strongboxes, iron-bound, on masonry plinths either side of the atrium.
  for (const [px, py] of [[600, 525], [600, 685]]) {
    const [x, z] = M(px, py);
    b.box('plaster', x, FL + 0.15, z, 1.6, 0.3, 1.1, yaw, { col: [0.55, 0.52, 0.48, 1] });
    b.box('chest', x, FL + 0.3 + 0.48, z, 1.4, 0.96, 0.9, yaw, { tile: 0.7 });
    b.box('bronze', x, FL + 0.3 + 0.98, z, 1.42, 0.06, 0.92, yaw);
    grid.block([[M(px - 22, py - 15), M(px + 22, py - 15), M(px + 22, py + 15), M(px - 22, py + 15)]]);
  }

  garden(b, grid, rnd);
  lararium(b, grid);

  // The entrance: a lava threshold, and the passage floor ramping gently up from the street.
  const [ex, ez] = M(...ENTRANCE[0]), side = streetLevel(ex + 1.2, ez - 0.4) + KERB;
  const door = [M(918, 580), M(945, 580), M(945, 638), M(918, 638)];
  b.floor('lava', [door], (x, z) => side + (FL - side) * Math.max(0, Math.min(1, (x - door[1][0]) / (door[0][0] - door[1][0]))), { tile: 0.9 });
  grid.paint([door], (x, z) => side + (FL - side) * Math.max(0, Math.min(1, (x - door[1][0]) / (door[0][0] - door[1][0]))));
  // Its two street fronts, for the notices painted on them (blocks.js).
  const front = (p, q, t, dir) => {
    const [ax, az] = M(...p), [cx, cz] = M(...q), L = Math.hypot(cx - ax, cz - az), o = (t / 2) * PX + 0.01;
    const sx = ax + dir[0] * o, sz = az + dir[1] * o, tx2 = (cx - ax) / L, tz2 = (cz - az) / L;
    const P = (s) => [sx + tx2 * s, sz + tz2 * s];
    return { P, L, out: dir, level: (s) => streetLevel(...P(s)) + KERB, H: ROOM_H, e: { s: 'front', props: [] }, rnd };
  };
  const fronts = [front([918, 982], [933, 58], 15, [0.902, 0.431]), front([115, 1030], [765, 977], 15, [0.431, -0.902])];
  fronts[0].holes = [[13.0, 16.6]];
  return {
    fronts,
    entrance: M(940, 609), atrium: M(705, 609), garden: M(334, 656), outline,
    rooms: Object.fromEntries(Object.entries(ROOMS).map(([k, r]) => [k, { ...r, centre: M((r.box[0] + r.box[2]) / 2, (r.box[1] + r.box[3]) / 2) }])),
    fountains: FOUNTAINS.map(([px, py]) => M(px, py)),
    statuettes: STATUETTES,
  };
}

const isAtrium = (x1, y1, x2, y2) => {
  const [a0, b0, a1, b1] = ROOMS.c.box, near = (v, w) => Math.abs(v - w) < 12;
  if (near(x1, x2) && (near(x1, a0) || near(x1, a1))) return Math.max(y1, y2) > b0 + 2 && Math.min(y1, y2) < b1 - 2;
  if (near(y1, y2) && (near(y1, b0) || near(y1, b1))) return Math.max(x1, x2) > a0 + 2 && Math.min(x1, x2) < a1 - 2;
  return false;
};

/** One wall: both faces (each painted for the room it faces, socle and upper), its top and its ends. */
function wallSeg(b, grid, x1, y1, x2, y2, t) {
  const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux, h = t / 2;
  // Run each wall half a thickness past its ends, so corners close.
  const p = [x1 - ux * h, y1 - uy * h], q = [x2 + ux * h, y2 + uy * h];
  const top = FL + (isAtrium(x1, y1, x2, y2) ? ATRIUM_H : ROOM_H);
  const outer = roomAt((x1 + x2) / 2 + nx * (h + 8), (y1 + y2) / 2 + ny * (h + 8)) === 'out' || roomAt((x1 + x2) / 2 - nx * (h + 8), (y1 + y2) / 2 - ny * (h + 8)) === 'out';
  for (const s of [1, -1]) {
    const k = roomAt((x1 + x2) / 2 + nx * s * (h + 8), (y1 + y2) / 2 + ny * s * (h + 8)), [soc, up] = paint(k);
    // Face on side s: the plan's y is south, so its left/right is the scene's mirrored; order so it faces out.
    const a = M(p[0] + nx * s * h, p[1] + ny * s * h), c = M(q[0] + nx * s * h, q[1] + ny * s * h);
    const [f0, f1] = s > 0 ? [a, c] : [c, a];
    const base = k === 'out' ? Math.min(FL, streetLevel(...f0) + KERB) - 0.1 : (k === 'm' ? GL : FL) - 0.02;
    const base1 = k === 'out' ? Math.min(FL, streetLevel(...f1) + KERB) - 0.1 : base;
    const scheme = paint(k), sh = k === 'out' ? 1.6 : scheme[3] ?? 1.0, sb = k === 'out' ? Math.max(base, base1) + sh : FL + sh;
    b.wall('plaster', f0[0], f0[1], f1[0], f1[1], base, base1, sb, sb, { tile: 2, cb: soc.map((v, i) => (i < 3 ? v * 0.8 : 1)), ct: soc, vy0: 0 });
    if (scheme[2]) {
      const mt = Math.min(top - 0.2, FL + scheme[4]);
      const band = scheme[5];
      if (band) {
        const [bc, b0, b1] = band;
        b.wall('plaster', f0[0], f0[1], f1[0], f1[1], sb, sb, FL + b0, FL + b0, { tile: 2, cb: up, ct: up });
        b.wall('plaster', f0[0], f0[1], f1[0], f1[1], FL + b0, FL + b0, FL + b1, FL + b1, { tile: 2, cb: bc, ct: bc });
        b.wall('plaster', f0[0], f0[1], f1[0], f1[1], FL + b1, FL + b1, mt, mt, { tile: 2, cb: up, ct: up });
      } else b.wall('plaster', f0[0], f0[1], f1[0], f1[1], sb, sb, mt, mt, { tile: 2, cb: up, ct: up });
      b.wall('plaster', f0[0], f0[1], f1[0], f1[1], mt, mt, top, top, { tile: 2, cb: scheme[2], ct: scheme[2].map((v, i) => (i < 3 ? v * 0.85 : 1)) });
    } else b.wall('plaster', f0[0], f0[1], f1[0], f1[1], sb, sb, top, top, { tile: 2, cb: up, ct: up.map((v, i) => (i < 3 ? v * (outer && k === 'out' ? 0.95 : 0.88) : 1)) });
  }
  const c = [M(p[0] + nx * h, p[1] + ny * h), M(q[0] + nx * h, q[1] + ny * h), M(q[0] - nx * h, q[1] - ny * h), M(p[0] - nx * h, p[1] - ny * h)];
  b.floor('plaster', [c], () => top, { col: [0.7, 0.68, 0.64, 1] });
  // Ends: plain plaster (most are hidden in other walls; the free ones are door jambs).
  // An end inside another wall is skipped: its face would lie in that wall's face and flicker.
  for (const [e0, e1, end] of [[c[3], c[0], [x1, y1]], [c[1], c[2], [x2, y2]]]) if (!buried(end, x1, y1, x2, y2)) b.wall('plaster', e0[0], e0[1], e1[0], e1[1], FL - 0.1, FL - 0.1, top, top, { tile: 2, cb: [0.8, 0.78, 0.74, 1] });
  grid.block([c]);
}

/** Whether a wall's end point lies inside another wall (a corner or a T). */
function buried([ex, ey], ax, ay, bx, by) {
  return WALLS.some(([x1, y1, x2, y2, t]) => {
    if (!t || (x1 === ax && y1 === ay && x2 === bx && y2 === by)) return false;
    const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy, u = ((ex - x1) * dx + (ey - y1) * dy) / L2;
    if (u < -0.02 || u > 1.02) return false;
    return Math.hypot(x1 + dx * u - ex, y1 + dy * u - ey) < t / 2 + 2;
  });
}

function pier(b, grid, x0, y0, x1, y1) {
  const [cx, cz] = M((x0 + x1) / 2, (y0 + y1) / 2), w = (x1 - x0) * PX, d = (y1 - y0) * PX;
  b.box('plaster', cx, FL + ATRIUM_H / 2 - 0.05, cz, w, ATRIUM_H + 0.1, d, YX, { col: paint('c')[1] });
  grid.block([[M(x0, y0), M(x1, y0), M(x1, y1), M(x0, y1)]]);
}

/** Fountain statues round the garden, each spouting into a basin (the house had a dozen such jets, fed by a lead
 * pipe from the street's water tower: the bronze and marble statuettes are in Naples now). */
const STATUETTES = [];
const FOUNTAINS = [[232, 440], [436, 440], [232, 873], [436, 873], [232, 656], [436, 656], [334, 470], [334, 843]];
function garden(b, grid, rnd) {
  // Round basins at the corners, oblong ones at the sides, with a jet from a small statue on a pillar into each.
  for (const [k, [px, py]] of FOUNTAINS.entries()) {
    const [x, z] = M(px, py), round = k < 4;
    if (round) b.cylinder('marble', x, GL, z, 0.72, 0.72, 0.34, { seg: 20, tile: 0.8 });
    else b.box('marble', x, GL + 0.17, z, k < 6 ? 0.8 : 1.6, 0.34, k < 6 ? 1.6 : 0.8, YX, { tile: 0.8 });
    if (round) b.cylinder('water', x, GL + 0.28, z, 0.62, 0.62, 0.01, { seg: 20, top: true });
    else b.box('water', x, GL + 0.29, z, k < 6 ? 0.64 : 1.44, 0.02, k < 6 ? 1.44 : 0.64, YX);
    // The statue pillar just behind the basin, toward the garden's middle.
    const [mx, mz] = M(334, 656), dx = mx - x, dz = mz - z, d = Math.hypot(dx, dz), sx = x + (dx / d) * 1.0, sz = z + (dz / d) * 1.0;
    b.box('marble', sx, GL + 0.55, sz, 0.36, 1.1, 0.36, YX, { tile: 0.6 });
    STATUETTES.push({ x: sx, y: GL + 1.1, z: sz, yaw: Math.atan2(x - sx, z - sz) + Math.PI, kind: 'goose' });
    grid.blockDisc(x, z, round ? 0.85 : 0.9);
    grid.blockDisc(sx, sz, 0.35);
  }
  // Low box hedges along the paths and round the beds, and roses and shrubs in them (the garden was replanted from
  // its root cavities).
  const beds = [[250, 480, 320, 630], [348, 480, 418, 630], [250, 682, 320, 830], [348, 682, 418, 830]];
  for (const [x0, y0, x1, y1] of beds) {
    for (const [a, c] of [[[x0, y0], [x1, y0]], [[x1, y0], [x1, y1]], [[x1, y1], [x0, y1]], [[x0, y1], [x0, y0]]]) {
      const [ax, az] = M(...a), [cx, cz] = M(...c), L = Math.hypot(cx - ax, cz - az);
      b.box('hedge', (ax + cx) / 2, GL + 0.22, (az + cz) / 2, 0.36, 0.44, L, Math.atan2(cx - ax, cz - az), { tile: 0.6 });
    }
    grid.block([[M(x0 - 4, y0 - 4), M(x1 + 4, y0 - 4), M(x1 + 4, y1 + 4), M(x0 - 4, y1 + 4)]]);
  }
}

function lararium(b, grid) {
  // Against the west wall (x0), facing east into the court: podium, two half-columns, a pediment; the painting
  // behind is a photograph (frescoes.js).
  const [x0, y0, x1, y1] = LARARIUM, [cx, cz] = M((x0 + x1) / 2, (y0 + y1) / 2), yaw = YX;
  const w = (y1 - y0) * PX, d = (x1 - x0) * PX;
  b.box('stucco', cx, FL + 0.6, cz, d, 1.2, w, yaw, { col: [0.92, 0.88, 0.8, 1] });
  for (const s of [-1, 1]) {
    const [px, pz] = M(x1 - 3, (y0 + y1) / 2 + s * (w / PX / 2 - 4));
    b.cylinder('stucco_col', px, FL + 1.2, pz, 0.09, 0.08, 1.5, { seg: 10 });
  }
  const [tx, tz] = M(x0 + 7, (y0 + y1) / 2);
  b.box('stucco', tx, FL + 2.8, tz, 0.55, 0.2, w + 0.1, yaw, { col: [0.92, 0.88, 0.8, 1] });
  grid.block([[M(x0 - 4, y0), M(x1, y0), M(x1, y1), M(x0 - 4, y1)]]);
}
