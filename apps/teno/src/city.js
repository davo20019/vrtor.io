// Tenochtitlan and Tlatelolco round the precinct, and the towns round the lake: houses on blocks between canals,
// chinampas at the island's edges, a temple for each calpolli.
//
// What is measured: the island's outline (geo.js), the precinct, the palaces and Tlatelolco's temple. What is
// reconstructed: the canal grid (canals every 180 to 210 m, turned with the temple's grid, as the Nuremberg map and
// the Uppsala map show them in a regular net), the houses (one storey, flat roofs, mostly whitewashed adobe and lime;
// Díaz: "all gleaming white"), their number (about 13,000 compounds: Gómara and others wrote "60,000 houses", modern
// estimates of the people run from 60,000 to 300,000), and the calpolli temples' places.
import { Mesh, MeshBuilder, Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import { Builder } from './builder.js';
import { solidMaterial } from './shade.js';
import { GRID_TURN, ISLAND, PLACES, ROUTE, ROUTE_S, along, grid, inside, project, seeded, ungrid, xz } from './geo.js';
import { PALACES, PRECINCT, templo } from './templo.js';
import { temple, WIDTH } from './causeway.js';
import { hull } from './people.js';

const GROUND = 0.9;
/**
 * Tlatelolco's great temple, drawn as a smaller twin of Tenochtitlan's: Díaz counted 114 steps on it (113 on the
 * other); the size of its last stage is not known. Its plaza, in city-grid metres round it, with the market south.
 */
export const TLATELOLCO = { k: 0.85, y0: 1.5, rect: [-170, -320, 170, 160] };          // the city's blocks over the water
const CHUNK = 420;
const LOD_NEAR = 320, LOD_MID = 1500;
// From the causeway's middle to the middle of the houses that front it.
const FRONT = WIDTH / 2 + 3 + 12;
// The main streets were "half land and half water" (Cortés): a canal runs beside the causeway on its east side, from
// the city's edge past the meeting place, between stone copings. Offsets from the causeway's middle, and its run.
export const SC = { o0: WIDTH / 2 + 2, o1: WIDTH / 2 + 10, s0: ROUTE_S[4] + 30, s1: ROUTE_S[5] + 140 };
const FRONT_C = SC.o1 + 2.5 + 12;
/** Where (x, z) is against the canal: distance along the route and signed offset from the causeway's middle. */
function canalAt(x, z) {
  const { s } = project(x, z), p = along(s);
  return { s, o: (x - p.x) * p.dz - (z - p.z) * p.dx };
}
const inCanal = ({ s, o }) => s > SC.s0 && s < SC.s1 && o > SC.o0 && o < SC.o1;
/** Builder.floor in the grid's frame, with the canal cut out of it (cells halved down to 1.5 m along its edges). */
function floorCut(g, u0, v0, u1, v1, y, hex, step) {
  const [cx, cz] = grid((u0 + u1) / 2, (v0 + v1) / 2);
  const far = project(cx, cz);
  if (far.d > Math.hypot(u1 - u0, v1 - v0) / 2 + SC.o1 + 5 || far.s < SC.s0 - 300 || far.s > SC.s1 + 300) { g.floor(u0, v0, u1, v1, y, hex, step); return; }
  const cell = (a, b, c, d) => {
    const k = [[a, c], [b, c], [b, d], [a, d]].map(([u, v]) => canalAt(...grid(u, v)));
    const os = k.map((q) => q.o), ss = k.map((q) => q.s);
    const away = Math.max(...os) < SC.o0 || Math.min(...os) > SC.o1 || Math.max(...ss) < SC.s0 || Math.min(...ss) > SC.s1;
    if (away) { g.poly([[a, y, c], [b, y, c], [b, y, d], [a, y, d]], hex, 1); return; }
    if (k.every(inCanal)) return;
    if (b - a <= 1.6) { if (!inCanal(canalAt(...grid((a + b) / 2, (c + d) / 2)))) g.poly([[a, y, c], [b, y, c], [b, y, d], [a, y, d]], hex, 1); return; }
    const m = (a + b) / 2, n = (c + d) / 2;
    cell(a, m, c, n); cell(m, b, c, n); cell(a, m, n, d); cell(m, b, n, d);
  };
  const nx = Math.max(1, Math.ceil((u1 - u0) / step)), nz = Math.max(1, Math.ceil((v1 - v0) / step));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) cell(u0 + ((u1 - u0) * i) / nx, u0 + ((u1 - u0) * (i + 1)) / nx, v0 + ((v1 - v0) * j) / nz, v0 + ((v1 - v0) * (j + 1)) / nz);
}

/** Distance from [x, z] to the polyline `line`. */
function distLine(x, z, line) {
  let d = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], L2 = (bx - ax) ** 2 + (bz - az) ** 2;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L2));
    d = Math.min(d, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
  }
  return d;
}
function distEdge(x, z, poly) {
  return distLine(x, z, [...poly, poly[0]]);
}

// Díaz and Cortés: the houses whitewashed with lime, flat-roofed, the lords' houses of stone with flat roofs and
// gardens on them; the commoners' of adobe on stone footings. Doorways without doors, closed by a hanging mat; a
// wooden lintel over each; water spouts of wood or stone out through the parapets.
// Lime plaster, a little short of white (fresh lime is about 0.8 albedo, weathered less).
const WHITE = ['#e0d9cb', '#dbd3c3', '#e3ddd0', '#d6cebd'], ADOBE = ['#c4ad8c', '#b9a07e', '#cdb898'], OCHRE = ['#e3d3b2', '#dccaa4'];
const ROOF = ['#d6cebf', '#d0c7b6', '#c9bfad'];
const DOOR = '#1d1813', TEZONTLE = '#74463a', STONE = '#8d8473', WOOD = '#5a4532', MAT = '#a48a5a';
const CLUTTER = ['#9a5a3a', '#8a4f33', '#b07a4a', '#c9a24a', '#6e5638', '#5f6a3a'];

/** A doorway on the +z face of a wall ending at z = fz: dark opening, wooden lintel, sometimes a mat hung across. */
function doorway(b, rnd, x, fz, y0, h = 2.0, w = 1.1) {
  b.box(x, fz + 0.01, y0, y0 + h, w, 0.02, DOOR, { noTop: true, faces: [0, 0, 1, 0], ao: [0.3, 0.45] });
  // The walls are thick (adobe or stone, half a metre and more): plastered jambs stand out round the opening and a
  // stone sill is set in it, so the doorway reads as a hole through the wall, dark inside.
  // Jambs handled smooth and grey at hand height, scuffed at the foot.
  for (const sx of [-1, 1]) b.box(x + sx * (w / 2 + 0.14), fz + 0.17, y0, y0 + h, 0.28, 0.34, '#c9bfad', { ao: [0.45, 0.92] });
  b.box(x, fz + 0.2, y0 - 0.02, y0 + 0.08, w + 0.2, 0.4, '#a0978a', { ao: [0.6, 0.9] });
  b.box(x, fz + 0.06, y0 + h, y0 + h + 0.22, w + 0.7, 0.14, WOOD, { ao: [0.7, 0.9] });
  b.box(x, fz + 0.22, y0 + h, y0 + h + 0.12, w + 0.5, 0.3, WOOD, { ao: [0.55, 0.85] });
  if (rnd() < 0.45) b.box(x, fz + 0.04, y0 + h * (0.35 + rnd() * 0.3), y0 + h, w * 0.96, 0.03, MAT, { noTop: true, faces: [0, 0, 1, 0], ao: [0.75, 0.95] });
}

/** A block of rooms rw x rd at (x, z), flat-roofed, with a coped parapet and a spout or two through it. */
function rooms(b, rnd, x, z, rw, rd, h, wall, roof) {
  // The block with its corners rounded off (plaster over adobe wears round), as a prism with chamfered corners.
  const e = 0.14, X = rw / 2, Z = rd / 2;
  b.prism([[x - X + e, z - Z], [x + X - e, z - Z], [x + X, z - Z + e], [x + X, z + Z - e], [x + X - e, z + Z], [x - X + e, z + Z], [x - X, z + Z - e], [x - X, z - Z + e]], 0, h, wall, { ao: [0.66, 1], top: roof });
  // Parapet with a slightly wider coping, round the roof.
  const t = 0.28;
  b.box(x, z + rd / 2 - t / 2, h, h + 0.4, rw, t, wall, { ao: [0.92, 1] });
  b.box(x, z - rd / 2 + t / 2, h, h + 0.4, rw, t, wall, { ao: [0.92, 1] });
  b.box(x + rw / 2 - t / 2, z, h, h + 0.4, t, rd - 2 * t, wall, { ao: [0.92, 1] });
  b.box(x - rw / 2 + t / 2, z, h, h + 0.4, t, rd - 2 * t, wall, { ao: [0.92, 1] });
  b.tier(x, z, h + 0.4, h + 0.48, rw + 0.12, rd + 0.12, rw + 0.12, rd + 0.12, wall, { ao: [0.9, 1], noTop: true });
  // A wooden spout through the parapet, draining the roof to the street side.
  const sx = x + (rnd() - 0.5) * rw * 0.6;
  b.box(sx, z + rd / 2 + 0.3, h + 0.05, h + 0.2, 0.16, 0.6, WOOD, { ao: [0.7, 0.9] });
  // Things on the roof: pots, firewood, maize laid out to dry, a few plants in pots.
  const n = (rnd() * 4) | 0;
  for (let k = 0; k < n; k++) {
    const px = x + (rnd() - 0.5) * (rw - 1.4), pz = z + (rnd() - 0.5) * (rd - 1.4), c = CLUTTER[(rnd() * CLUTTER.length) | 0], q = rnd();
    if (q < 0.4) b.cylinder(px, pz, h, h + 0.35 + rnd() * 0.3, 0.22, 0.28, 7, c, { ao: [0.6, 1] });
    else if (q < 0.65) b.box(px, pz, h, h + 0.3, 1.2, 0.5, '#6e5638', { ao: [0.6, 1] });
    else if (q < 0.85) b.box(px, pz, h, h + 0.06, 1.6, 1.2, '#c9a24a', { ao: [0.8, 1] });
    else { b.cylinder(px, pz, h, h + 0.3, 0.25, 0.28, 7, '#9a5a3a'); b.cylinder(px, pz, h + 0.3, h + 0.9, 0.45, 0.1, 6, '#5f6a3a', { ao: [0.7, 1] }); }
  }
}

/** One house compound in the current frame, footprint about w x d, its street side +z. Detailed. */
function house(b, rnd, w, d, kind, front = false) {
  const pick = (a) => a[(rnd() * a.length) | 0];
  const r = rnd();
  const wall = kind === 3 || r < 0.72 ? pick(WHITE) : r < 0.92 ? pick(ADOBE) : pick(OCHRE);
  const roof = pick(ROOF);
  const h = 2.8 + rnd() * 0.7;
  // The footing: a course of stone under the whole compound, the yard floor of lime on it.
  b.box(0, 0, -0.05, 0.3, w + 0.3, d + 0.3, kind === 3 ? TEZONTLE : STONE, { ao: [0.6, 0.85], top: '#b3a893' });
  b.push(0, 0.3, 0);
  const H = h - 0.3;
  if (kind === 0) {
    // A single block of rooms on the street, a walled yard behind.
    rooms(b, rnd, 0, d / 2 - 3.6, w * 0.9, 7, H, wall, roof);
    doorway(b, rnd, (rnd() - 0.5) * w * 0.4, d / 2 - 0.1, 0);
    for (const sx of [-1, 1]) b.box(sx * (w * 0.45 - 0.15), -d / 4 + 0.6, 0, 1.6, 0.3, d / 2 - 1.2, wall, { ao: [0.7, 1] });
    b.box(0, -d / 2 + 0.15, 0, 1.6, w * 0.9, 0.3, wall, { ao: [0.7, 1] });
  } else if (kind === 1) {
    // L-shaped: a street wing and a side wing round a yard.
    rooms(b, rnd, 0, d / 2 - 3.5, w * 0.92, 7, H, wall, roof);
    rooms(b, rnd, -w / 2 + 3.5, -1.5, 7, d - 9.2, H, wall, roof);
    doorway(b, rnd, -w * 0.2, d / 2, 0);
    doorway(b, rnd, w * 0.25, d / 2 - 7, 0, 1.9, 1.0);
    b.box(w / 2 - 0.15, -d / 4, 0, 1.6, 0.3, d / 2, wall, { ao: [0.7, 1] });
  } else if (kind === 2) {
    // Rooms round a patio (the commonest plan of a family compound), a tree or a maguey in the middle.
    rooms(b, rnd, 0, d / 2 - 3, w, 6, H, wall, roof); rooms(b, rnd, 0, -d / 2 + 3, w, 6, H, wall, roof);
    rooms(b, rnd, -w / 2 + 3, 0, 6, d - 12, H, wall, roof); rooms(b, rnd, w / 2 - 3, 0, 6, d - 12, H, wall, roof);
    doorway(b, rnd, 0, d / 2, 0, 2.1, 1.3);
    doorway(b, rnd, 0, d / 2 - 6, 0, 2.0, 1.1);
    if (rnd() < 0.6) { b.cylinder(0, 0, 0, 1.6, 0.12, 0.1, 5, '#4a3f30', { noTop: true }); b.cylinder(0, 0, 1.4, 3.6, 1.3, 0.3, 7, '#4f5f34', { ao: [0.6, 1] }); }
    else for (let k = 0; k < 5; k++) { const a = k * 1.26; b.prism([[0, 0], [Math.cos(a) * 0.9, Math.sin(a) * 0.9], [Math.cos(a + 0.2) * 0.9, Math.sin(a + 0.2) * 0.9]], 0, 0.8, '#6c7c58', { ao: [0.6, 1] }); }
  } else {
    // A lord's house: a stone base of tezontle, rooms round a patio, a second storey on the street side with a
    // roof garden, a portico of square piers on the patio.
    b.box(0, 0, 0, 0.6, w, d, TEZONTLE, { ao: [0.6, 0.9], top: '#d9d0bd' });
    b.push(0, 0.6, 0);
    rooms(b, rnd, 0, d / 2 - 3.5, w, 7, H + 0.6, wall, roof);
    b.push(0, H + 0.6, d / 2 - 3.5);
    rooms(b, rnd, 0, 0, w * 0.6, 5.5, 2.7, wall, roof);
    for (let k = 0; k < 3; k++) b.box(-w * 0.4 + 1.6 + k * 1.4, -1.2, 0, 0.45, 1.1, 1.6, '#4c5a32', { ao: [0.7, 1] });
    b.pop();
    rooms(b, rnd, -w / 2 + 3, -2.5, 6, d - 9, H, wall, roof); rooms(b, rnd, w / 2 - 3, -2.5, 6, d - 9, H, wall, roof);
    for (let k = 0; k < 4; k++) b.box(-w / 2 + 7 + k * ((w - 14) / 3), d / 2 - 7.6, 0, H, 0.5, 0.5, wall, { ao: [0.7, 1] });
    b.box(0, d / 2 - 7.6, H - 0.35, H, w - 12, 0.7, WOOD, { ao: [0.7, 0.9] });
    // A painted band under the parapet, red, as on the lords' houses in the codices.
    b.box(0, d / 2 - 3.5, H + 0.2, H + 0.45, w + 0.02, 7.02, '#9b3b2d', { ao: [0.9, 1], noTop: true });
    doorway(b, rnd, 0, d / 2, 0, 2.4, 1.6);
    b.pop();
  }
  if (front) {
    // On the main street the rooms along the front open onto it, each with its own door; a plastered bench runs
    // along the wall's foot here and there, with pots and bundles by the doors.
    const fz = kind === 0 ? d / 2 - 0.1 : d / 2, y0 = kind === 3 ? 0.6 : 0;
    for (const sx of [-1, 1]) {
      const x = sx * w * (0.3 + rnd() * 0.08);
      doorway(b, rnd, x, fz, y0, 1.9 + rnd() * 0.2, 0.95 + rnd() * 0.2);
      if (rnd() < 0.7) b.cylinder(x + sx * (0.9 + rnd() * 0.3), fz + 0.4, y0, y0 + 0.45 + rnd() * 0.2, 0.2, 0.26, 7, CLUTTER[(rnd() * CLUTTER.length) | 0], { ao: [0.55, 1] });
    }
    if (rnd() < 0.6) { const L = w * (0.2 + rnd() * 0.15), x = (rnd() - 0.5) * w * 0.3; b.box(x, fz + 0.24, y0, y0 + 0.42, L, 0.48, wall, { ao: [0.5, 0.9] }); }
  }
  b.pop();
  return { wall, roof, h };
}

/** Lots: [x, z, yaw, w, d, kind, y, seed, platform] for every house, by area. */
function cityLots() {
  const lots = [];
  const rnd = seeded(1519);
  const island = ISLAND;
  const routeIn = ROUTE.slice(4);
  const [tx, tz] = PLACES.tlatelolco;
  const inPrecinct = (u, v, pad) => u > PRECINCT.u0 - pad && u < PRECINCT.u1 + pad && v > PRECINCT.v0 - pad && v < PRECINCT.v1 + pad;
  const inPalace = (u, v) => Object.values(PALACES).some(([pu, pv, w, d]) => Math.abs(u - pu) < w / 2 + 10 && Math.abs(v - pv) < d / 2 + 10);
  // Tlatelolco's precinct and its market.
  const [tu, tv] = ungrid(tx, tz);
  const inTlatelolco = (u, v) => Math.abs(u - tu) < 160 && v > tv - 340 && v < tv + 150;
  const bounds = island.reduce((a, [x, z]) => { const [u, v] = ungrid(x, z); return [Math.min(a[0], u), Math.min(a[1], v), Math.max(a[2], u), Math.max(a[3], v)]; }, [1e9, 1e9, -1e9, -1e9]);
  const CU = 180, CV = 210, U0 = 20, V0 = 85, CANAL = 8;
  const LW = 21, LD = 24;
  for (let cu = Math.floor((bounds[0] - U0) / CU); cu * CU + U0 < bounds[2]; cu++) {
    for (let cv = Math.floor((bounds[1] - V0) / CV); cv * CV + V0 < bounds[3]; cv++) {
      const u0 = U0 + cu * CU + CANAL / 2, u1 = U0 + (cu + 1) * CU - CANAL / 2, v0 = V0 + cv * CV + CANAL / 2, v1 = V0 + (cv + 1) * CV - CANAL / 2;
      // Lots in rows facing the block's long edges (the street and the canal), a lane down the middle.
      for (let u = u0 + LW / 2; u < u1 - LW / 2 + 1; u += LW + 1.5) {
        for (const [vv, yaw] of [...rowSpan(v0, v1, LD)]) {
          const [x, z] = grid(u, vv);
          if (!inside(x, z, island)) continue;
          if (inPrecinct(u, vv, 22) || inPalace(u, vv) || inTlatelolco(u, vv)) continue;
          if (distLine(x, z, routeIn) < FRONT_C + LD / 2 + 4) continue;
          const edge = distEdge(x, z, island);
          const chin = edge < 260;
          if (chin && rnd() < 0.5) { lots.push({ x, z, u, v: vv, chin: true }); continue; }
          const r = rnd();
          const kind = r < 0.3 ? 0 : r < 0.55 ? 1 : r < 0.9 ? 2 : 3;
          if (rnd() < 0.08) continue; // a garden or an empty lot
          lots.push({ x, z, u, v: vv, yaw: GRID_TURN + yaw, w: LW - rnd() * 3, d: LD - rnd() * 3, kind, y: GROUND, seed: (rnd() * 1e9) | 0 });
        }
      }
      lots.push({ block: true, u0, u1, v0, v1 });
    }
  }
  // The houses that front the causeway where it runs on as the city's main street: a continuous row each side, doors
  // onto the street, a strip of packed earth between them and the causeway's stone edge.
  for (let s = ROUTE_S[4] + 40; s < ROUTE_S[6] - 20; s += LW + 1.2) for (const side of [-1, 1]) {
    const p = along(s), canal = side > 0 && s > SC.s0 - 10 && s < SC.s1 + 10, o = side * (canal ? FRONT_C : FRONT);
    const x = p.x + p.dz * o, z = p.z - p.dx * o;
    const [u, v] = ungrid(x, z);
    if (!inside(x, z, island) || inPrecinct(u, v, 22) || inPalace(u, v)) continue;
    if (rnd() < 0.06) continue;
    const r = rnd(), kind = r < 0.25 ? 0 : r < 0.45 ? 1 : r < 0.8 ? 2 : 3;
    lots.push({ x, z, u, v, s, side, front: true, yaw: Math.atan2(-p.dz * side, p.dx * side), w: LW - rnd() * 2, d: LD - rnd() * 3, kind, y: GROUND, seed: (rnd() * 1e9) | 0 });
  }
  return lots;
}
function* rowSpan(v0, v1, LD) {
  // Two rows: one facing south (yaw π), one facing north (yaw 0), back to back with a lane, repeated.
  for (let v = v0 + LD / 2; v < v1 - LD / 2 + 1; v += 2 * LD + 4) {
    yield [v, Math.PI];
    if (v + LD + 2 < v1 - LD / 2 + 1) yield [v + LD + 2, 0];
  }
}

/** The towns round the lake (and their sizes, from Cortés's and Díaz's descriptions, scaled by guess): */
const TOWNS = [
  ['Iztapalapa', 19.3575, -99.0925, 950, 0.5], ['Mexicaltzinco', 19.3585, -99.1235, 300, 0.5], ['Huitzilopochco', 19.3555, -99.149, 420, 0.45],
  ['Coyoacan', 19.3498, -99.1622, 700, 0.35], ['Culhuacan', 19.333, -99.111, 520, 0.4], ['Tlacopan', 19.4592, -99.188, 700, 0.4],
  ['Azcapotzalco', 19.4847, -99.1844, 800, 0.35], ['Tepeyac', 19.4846, -99.1176, 280, 0.35], ['Tenayuca', 19.53, -99.169, 500, 0.3],
  ['Texcoco', 19.5136, -98.8825, 1500, 0.3], ['Chimalhuacan', 19.421, -98.954, 600, 0.35], ['Ecatepec', 19.602, -99.051, 600, 0.3],
  ['Xochimilco', 19.262, -99.105, 1000, 0.35], ['Cuitlahuac', 19.287, -99.004, 600, 0.4], ['Mixquic', 19.225, -98.964, 450, 0.35],
  ['Chalco', 19.263, -98.897, 800, 0.3], ['Ayotzinco', 19.302, -98.92, 350, 0.3], ['Coatlinchan', 19.448, -98.876, 500, 0.3],
];

function townLots(heightAt, levelAt) {
  const lots = [];
  const rnd = seeded(8111519);
  for (const [name, la, lo, r, dens] of TOWNS) {
    const [cx, cz] = xz(la, lo);
    const step = 26;
    for (let x = cx - r; x <= cx + r; x += step) for (let z = cz - r; z <= cz + r; z += step) {
      const d = Math.hypot(x - cx, z - cz) / r;
      if (d > 1 || rnd() > dens * (1.15 - d * 0.7)) continue;
      const jx = x + (rnd() - 0.5) * 8, jz = z + (rnd() - 0.5) * 8;
      const h = heightAt(jx, jz), lv = levelAt(jx, jz);
      if (h > lv + 120) continue; // not up the mountain
      const wet = h < lv + 0.5;
      const r2 = rnd();
      lots.push({ x: jx, z: jz, yaw: (rnd() < 0.5 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.3, w: 15 + rnd() * 6, d: 16 + rnd() * 6, kind: r2 < 0.4 ? 0 : r2 < 0.65 ? 1 : r2 < 0.95 ? 2 : 3, y: wet ? lv + 0.8 : h + 0.05, platform: wet ? lv : null, seed: (rnd() * 1e9) | 0, town: name });
    }
  }
  return lots;
}

export function buildCity(scene, land) {
  const mat = solidMaterial(scene, 'houses', { detail: true });
  const groundMat = solidMaterial(scene, 'city-ground', { ground: true, detail: true });
  const lots = [...cityLots(), ...townLots(land.heightAt, land.levelAt)];
  const all = lots.filter((l) => l.kind !== undefined);
  // A temple for each calpolli, spaced through the city and the towns, in place of a house.
  const t = new Builder();
  const rnd = seeded(77);
  const placed = [];
  // In chunks of their own: whole near, without their stairs and crests far off.
  const tchunks = new Map();
  for (const l of all) {
    if (rnd() > 0.02) continue;
    if (placed.some(([x, z]) => Math.hypot(x - l.x, z - l.z) < (l.town ? 260 : 330))) continue;
    placed.push([l.x, l.z]);
    const k = `${Math.floor(l.x / 1500)},${Math.floor(l.z / 1500)}`;
    if (!tchunks.has(k)) tchunks.set(k, [new Builder(), new Builder()]);
    const [tn, tf] = tchunks.get(k);
    const w = 13 + rnd() * 10, tiers = 4 + ((rnd() * 4) | 0), h = 1.9 + rnd() * 0.6;
    for (const [b, lite] of [[tn, false], [tf, true]]) { b.push(l.x, l.y, l.z, l.yaw); temple(b, 0, 0, w, tiers, 0, { h, lite }); b.pop(); }
    l.temple = true;
  }
  const houses = all.filter((l) => !l.temple);
  // Chunks with three levels of detail.
  const chunks = new Map();
  const key = (x, z) => `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
  for (const l of houses) { const k = key(l.x, l.z); if (!chunks.has(k)) chunks.set(k, []); chunks.get(k).push(l); }
  // Canoes tied up along the blocks' stone edges, nose to tail in places, a few with cargo (the canals were the city's
  // streets for goods: Cortés, Díaz).
  const moored = new Map();
  {
    const r = seeded(4242);
    for (const l of lots) {
      if (!l.block) continue;
      const [mx, mz] = grid((l.u0 + l.u1) / 2, (l.v0 + l.v1) / 2);
      if (!inside(mx, mz, ISLAND) || distEdge(mx, mz, ISLAND) < 300) continue;
      for (const [ua, va, ub, vb, out] of [[l.u0, l.v0, l.u1, l.v0, -1], [l.u0, l.v1, l.u1, l.v1, 1]]) {
        for (let u = ua + 4 + r() * 20; u < ub - 4; u += 7 + r() * 30) {
          const [x, z] = grid(u, va + out * 1.1);
          const k = key(x, z);
          if (!moored.has(k)) moored.set(k, []);
          moored.get(k).push({ x, z, yaw: GRID_TURN + Math.PI / 2 + (r() - 0.5) * 0.12, cargo: r() < 0.45, y: land.levelAt(x, z) - 0.12 });
        }
      }
    }
  }
  const meshes = [], front = [];
  for (const k of moored.keys()) if (!chunks.has(k)) chunks.set(k, []);
  for (const [k, list] of chunks) {
    const near = new Builder(), mid = new Builder(), far = new Builder();
    for (const c of moored.get(k) ?? []) {
      near.push(c.x, c.y, c.z, c.yaw); hull(near, c.cargo); near.pop();
      mid.push(c.x, c.y, c.z, c.yaw); mid.box(0, 0, 0, 0.32, 0.66, 5.6, '#4a3826', { ao: [0.6, 0.9], top: '#2e231a' }); mid.pop();
    }
    list.forEach((l, n) => {
      const rnd = seeded(l.seed);
      near.push(l.x, l.y, l.z, l.yaw);
      if (l.platform !== null && l.platform !== undefined) near.box(0, 0, l.platform - 1.6 - l.y, 0, l.w + 3, l.d + 3, '#8a7d68', { ao: [0.6, 0.9], top: '#9d8f78' });
      const { wall, roof, h } = house(near, rnd, l.w, l.d, l.kind, !!l.front);
      if (l.front) front.push({ x: l.x, z: l.z, yaw: l.yaw, s: l.s, side: l.side, w: l.w, d: l.d, roof: l.y + 0.3 + h - 0.3 + (l.kind === 3 ? 0.6 : 0), y: l.y + 0.3 });
      near.pop();
      mid.push(l.x, l.y, l.z, l.yaw);
      if (l.platform !== null && l.platform !== undefined) mid.box(0, 0, l.platform - 1.6 - l.y, 0, l.w + 3, l.d + 3, '#8a7d68', { ao: [0.6, 0.9], top: '#9d8f78', faces: [1, 1, 1, 1] });
      // Mid distance: the blocks of rooms with their parapets, the patio open.
      const blk = (x, z, w, d, hh = h) => { mid.box(x, z, 0, hh + 0.45, w, d, wall, { ao: [0.66, 1], top: roof }); };
      if (l.kind === 0) blk(0, l.d / 2 - 3.6, l.w * 0.9, 7);
      else if (l.kind === 1) { blk(0, l.d / 2 - 3.5, l.w * 0.92, 7); blk(-l.w / 2 + 3.5, -1.5, 7, l.d - 9.2); }
      else { blk(0, l.d / 2 - 3, l.w, 6, l.kind === 3 ? h + 0.9 : h); blk(0, -l.d / 2 + 3, l.w, 6); blk(-l.w / 2 + 3, 0, 6, l.d - 12); blk(l.w / 2 - 3, 0, 6, l.d - 12); }
      mid.box(0, l.d / 2 + 0.01, 0.3, 2.3, 1.2, 0.02, DOOR, { noTop: true, faces: [0, 0, 1, 0], ao: [0.3, 0.45] });
      // What breaks up the roofs seen from a height: a tree in the patio, a lord's roof garden, maize or chillies
      // laid out to dry, pots.
      if (l.kind === 2 && rnd() < 0.55) mid.cylinder(0, 0, 1.2, 4.5 + rnd() * 2.5, 1.6 + rnd(), 0.3, 6, rnd() < 0.5 ? '#4f5f34' : '#5d6b3a', { ao: [0.6, 1] });
      if (l.kind === 3) mid.box(0, l.d / 2 - 3.5, h + 3.4, h + 3.8, l.w * 0.5, 3, '#4c5a32', { ao: [0.7, 1] });
      if (rnd() < 0.35) mid.box((rnd() - 0.5) * l.w * 0.5, l.d / 2 - 3.5, h + 0.02, h + 0.08, 2.2, 1.6, rnd() < 0.6 ? '#c9a24a' : '#a43a2a', { ao: [0.8, 1] });
      mid.pop();
      // Far: every other compound, a little larger, so the white mass of the city holds together.
      if (n % 2 === 0) {
        far.push(l.x, l.y, l.z, l.yaw);
        far.box(0, 0, 0, h + 0.6, l.w * 1.3, l.d * 1.3, wall, { ao: [0.85, 1], top: roof, faces: [1, 1, 1, 1] });
        far.pop();
      }
    });
    const mNear = near.build(scene, `houses-${k}`, mat), mMid = mid.build(scene, `houses-${k}-mid`, mat), mFar = far.build(scene, `houses-${k}-far`, mat);
    mNear.addLODLevel(LOD_NEAR, mMid);
    mNear.addLODLevel(LOD_MID, mFar);
    meshes.push(mNear);
  }

  // The ground: each block of Tenochtitlan a raised platform between canals; chinampas at the edges.
  const gch = new Map();
  for (const l of lots) {
    if (!l.block) continue;
    // Clip roughly to the island: keep the block if its middle or most of its corners are on it.
    const corners = [[l.u0, l.v0], [l.u1, l.v0], [l.u1, l.v1], [l.u0, l.v1]].map(([u, v]) => grid(u, v));
    const on = corners.filter(([x, z]) => inside(x, z, ISLAND)).length;
    const [mx, mz] = grid((l.u0 + l.u1) / 2, (l.v0 + l.v1) / 2);
    if (on < 2 && !inside(mx, mz, ISLAND)) continue;
    const chin = distEdge(mx, mz, ISLAND) < 300 && on < 4;
    if (chin) continue;
    const k = key(mx, mz);
    if (!gch.has(k)) gch.set(k, [new Builder(), new Builder()]);
    const [g, gf] = gch.get(k);
    g.push(0, 0, 0, GRID_TURN);
    floorCut(g, l.u0, l.v0, l.u1, l.v1, GROUND, '#a08c6e', 24);
    // Stone-faced sides down into the canal.
    g.box((l.u0 + l.u1) / 2, (l.v0 + l.v1) / 2, -1.6, GROUND, l.u1 - l.u0, l.v1 - l.v0, '#6f6656', { noTop: true, ao: [0.55, 0.85] });
    g.pop();
    // Far off: the block in one piece.
    gf.push(0, 0, 0, GRID_TURN);
    gf.box((l.u0 + l.u1) / 2, (l.v0 + l.v1) / 2, -1.6, GROUND, l.u1 - l.u0, l.v1 - l.v0, '#6f6656', { top: '#a08c6e', ao: [0.55, 0.85] });
    gf.pop();
  }
  // The canal beside the street: dressed-stone copings each side, its ends walled, steps down to the water here and
  // there, canoes tied up along it (some with goods). Drawn within 1.5 km.
  // In 150 m pieces, each simpler past 120 m (long coping stones, plain hulls).
  const pieces = new Map();
  const piece = (s) => { const k = Math.floor((s - SC.s0) / 150); if (!pieces.has(k)) pieces.set(k, [new Builder(), new Builder()]); return pieces.get(k); };
  {
    const r = seeded(1519 * 3);
    const STONE = ['#8f8676', '#9a9181', '#867d6d'];
    for (let s = SC.s0; s < SC.s1; s += 2.4) {
      const p = along(s + 1.2), yaw = Math.atan2(p.dx, p.dz), [cb, cf] = piece(s);
      for (const o of [SC.o0, SC.o1]) {
        const x = p.x + p.dz * o, z = p.z - p.dx * o;
        cb.push(x, 0, z, yaw);
        cb.box(0, 0, -1.6, GROUND + 0.12, 2.2, 2.42, STONE[(r() * 3) | 0], { ao: [0.45, 1], top: '#a39a8a' });
        cb.pop();
      }
      if (Math.round((s - SC.s0) / 2.4) % 5 === 0) {
        const q = along(Math.min(SC.s1 - 6, s + 6));
        for (const o of [SC.o0, SC.o1]) { cf.push(q.x + q.dz * o, 0, q.z - q.dx * o, yaw); cf.box(0, 0, -1.6, GROUND + 0.12, 2.2, 12.05, STONE[1], { ao: [0.45, 1], top: '#a39a8a' }); cf.pop(); }
      }
      // Now and then a flight of steps down to the water, cut into the coping.
      if (r() < 0.04) {
        const o = r() < 0.5 ? SC.o0 + 1.1 : SC.o1 - 1.1, sd = o < (SC.o0 + SC.o1) / 2 ? 1 : -1;
        cb.push(p.x + p.dz * o, 0, p.z - p.dx * o, yaw + (sd > 0 ? -Math.PI / 2 : Math.PI / 2));
        cb.stairs(0, -0.9, 0.1, GROUND + 0.12, 1.4, 1.8, 5, '#9d9484', { riser: '#7f7667' });
        cb.pop();
      }
    }
    for (const s of [SC.s0, SC.s1]) {
      const p = along(s), yaw = Math.atan2(p.dx, p.dz), o = (SC.o0 + SC.o1) / 2;
      for (const b of piece(Math.min(s, SC.s1 - 1))) {
        b.push(p.x + p.dz * o, 0, p.z - p.dx * o, yaw);
        b.box(0, 0, -1.6, GROUND + 0.12, SC.o1 - SC.o0 + 2.2, 1.2, '#8f8676', { ao: [0.45, 1], top: '#a39a8a' });
        b.pop();
      }
    }
    for (let s = SC.s0 + 8; s < SC.s1 - 8; s += 6.6 + r() * 14) {
      const side = r() < 0.5 ? 0 : 1, o = side ? SC.o1 - 1.55 : SC.o0 + 1.55, p = along(s), [cb, cf] = piece(s);
      const yaw = Math.atan2(p.dx, p.dz) + (r() - 0.5) * 0.06, x = p.x + p.dz * o, z = p.z - p.dx * o;
      cb.push(x, -0.12, z, yaw); hull(cb, r() < 0.5); cb.pop();
      cf.push(x, -0.12, z, yaw); cf.box(0, 0, -0.1, 0.3, 0.66, 5.6, '#4a3826', { ao: [0.6, 0.9], top: '#2e231a' }); cf.pop();
    }
  }
  const canal = [...pieces.values()].map(([n, f], i) => {
    const m = n.build(scene, `street-canal-${i}`, mat);
    m.addLODLevel(120, f.build(scene, `street-canal-${i}-far`, mat));
    m.addLODLevel(1500, null);
    return m;
  });
  // The precinct sits on a block of its own.
  const ground = [...gch.values()].map(([g, gf], i) => {
    const m = g.build(scene, `city-ground-${i}`, groundMat);
    m.addLODLevel(LOD_NEAR + 200, gf.build(scene, `city-ground-${i}-far`, groundMat));
    return m;
  });

  // Chinampas: long narrow beds between ditches, willows (ahuejotes) along their edges; a few houses among them.
  const chin = chinampas(scene, lots, land);
  // Tlatelolco's twin temple.
  const [tx, tz] = PLACES.tlatelolco;
  const { k: TK, y0: TY0, rect: [ra, rb, rc, rd] } = TLATELOLCO;
  const tl = new Builder();
  tl.lite = true;
  for (const b of [t, tl]) {
    b.push(tx, 0, tz, GRID_TURN, TK);
    b.floor(ra / TK, rb / TK, rc / TK, rd / TK, TY0 / TK, '#a99f8e', 12);
    templo(b, TY0 / TK);
    b.pop();
  }
  // Tlatelolco's market south of its temple (Cortés: twice the size of Salamanca's square, more than 60,000 people a
  // day; Díaz: each kind of goods in its own place). Stalls under awnings of woven mats or cotton on poles, goods
  // laid out on mats on the ground, wider lanes between the trades.
  // Each section near and far (past 220 m: no poles, no goods but the heap in front).
  const mk = new Builder(), secs = new Map();
  for (const lite of [false, true]) market(lite ? new Builder() : mk, (su, sv) => {
    const k = `${su},${sv}`;
    if (!secs.has(k)) { const f = new Builder(); f.lite = true; secs.set(k, [new Builder(), f]); }
    return secs.get(k)[lite ? 1 : 0];
  }, tx, tz);
  const templeMat = solidMaterial(scene, 'temples', { detail: true });
  const temples = t.build(scene, 'tlatelolco-temple', templeMat);
  temples.addLODLevel(1500, tl.build(scene, 'tlatelolco-temple-far', templeMat));
  const calpolli = [...tchunks.values()].map(([tn, tf], i) => {
    const m = tn.build(scene, `calpolli-temples-${i}`, templeMat), f = tf.build(scene, `calpolli-temples-${i}-far`, templeMat);
    m.addLODLevel(1500, f);
    return m;
  });
  // The stalls are small: past 1.8 km they are not drawn at all.
  const stalls = mk.build(scene, 'market-arcades', templeMat);
  stalls.addLODLevel(1800, null);
  const sections = [...secs.values()].map(([n, f], i) => {
    const m = n.build(scene, `market-stalls-${i}`, templeMat);
    m.addLODLevel(220, f.build(scene, `market-stalls-${i}-far`, templeMat));
    m.addLODLevel(1800, null);
    return m;
  });
  return { houses: meshes, front, ground, canal, chinampas: chin, temples, calpolli, stalls, sections, count: houses.length };
}

/** Chinampa beds round the island's edge and along the causeway's approach, with ahuejote willows. */
function chinampas(scene, lots, land) {
  const trees = [];
  const rnd = seeded(5);
  // In chunks: each bed near, one block for a lot's beds far off.
  const ch = new Map();
  for (const l of lots) {
    if (!l.chin) continue;
    const key = `${Math.floor(l.x / 600)},${Math.floor(l.z / 600)}`;
    if (!ch.has(key)) ch.set(key, [new Builder(), new Builder()]);
    const [b, bf] = ch.get(key);
    { const [x, z] = grid(l.u, l.v - 1); bf.push(x, 0, z, GRID_TURN); bf.box(0, 0, -0.4, 0.45, 21, 22, '#4e4130', { ao: [0.6, 0.85], top: '#636040' }); bf.pop(); }
    // Each lot of the edge becomes a few beds, 4 to 7 m wide, about 21 m long here (whole beds ran to 100 m).
    const n = 3;
    for (let k = 0; k < n; k++) {
      const [x, z] = grid(l.u, l.v - 9 + k * 8);
      const w = 5 + rnd() * 1.5;
      b.push(x, 0, z, GRID_TURN);
      const green = rnd();
      b.box(0, 0, -1.2, 0.45, 21, w, '#4e4130', { ao: [0.55, 0.85], top: green < 0.45 ? '#55603a' : green < 0.75 ? '#6b5b3c' : '#7c8048' });
      b.pop();
      if (rnd() < 0.12) trees.push([...grid(l.u - 10 + rnd() * 20, l.v - 9 + k * 8 + w / 2), 0.45]);
    }
  }
  // Willows along the causeway's last kilometre too, where gardens came up to it.
  const mat = solidMaterial(scene, 'chinampas', { ground: true });
  const meshes = [...ch.values()].map(([b, bf], i) => {
    const m = b.build(scene, `chinampas-${i}`, mat);
    m.addLODLevel(1200, bf.build(scene, `chinampas-${i}-far`, mat));
    return m;
  });
  return { meshes, trees: willows(scene, trees) };
}

/** Ahuejotes (Salix bonplandiana): tall, narrow, columnar willows, as thin instances. */
function willows(scene, spots) {
  const b = new Builder();
  b.cylinder(0, 0, 0, 2.5, 0.16, 0.12, 3, '#4a3f30', { noTop: true });
  b.cylinder(0, 0, 1.8, 6.5, 0.9, 1.3, 5, '#3f4d2c', { noTop: true, ao: [0.6, 0.85] });
  b.cylinder(0, 0, 6.5, 11, 1.3, 0.2, 5, '#4a5a33', { noTop: true, ao: [0.85, 1] });
  const m = b.build(scene, 'ahuejotes', solidMaterial(scene, 'ahuejotes', { instanced: true }));
  m.unfreezeWorldMatrix();
  const buf = new Float32Array(spots.length * 16), tint = new Float32Array(spots.length * 4).fill(1);
  const rnd = seeded(9), mm = new Matrix();
  spots.forEach(([x, z, y], k) => {
    const s = 0.75 + rnd() * 0.5;
    Matrix.ComposeToRef(new Vector3(s, s * (0.85 + rnd() * 0.4), s), Quaternion.RotationYawPitchRoll(rnd() * 6, 0, 0), new Vector3(x, y, z), mm);
    mm.copyToArray(buf, k * 16);
  });
  m.thinInstanceSetBuffer('matrix', buf, 16, true);
  m.thinInstanceSetBuffer('tint', tint, 4, true);
  m.thinInstanceRefreshBoundingInfo(false);
  return m;
}

/** The trades in the market, each with the colours of its goods (Díaz's list, in order: gold, silver and feathers;
 * cloth; cacao; maize and beans; chillies; turkeys and game; fruit and vegetables; pottery; mats and seats; salt;
 * obsidian blades; dyes and herbs; firewood and pine torches; paper; reeds and timber). */
const TRADES = [
  ['#c9a142', '#2f7a4a', '#d8d2c2'], ['#e8e2d2', '#b04232', '#2f5f8f', '#d6b45c'], ['#5a3a28', '#6b4630'], ['#d6b45a', '#e2c36a', '#3a2c24', '#8a5a3a'],
  ['#b0362a', '#c4542e', '#8a2a22'], ['#3a3026', '#6b5a44', '#2a2420'], ['#6f8a3a', '#c98a2e', '#a43a2a', '#5f7a2a'], ['#a8603a', '#9a5034', '#7a4a32'],
  ['#b8a070', '#a08860'], ['#efece6', '#dcd6ca'], ['#1e1e22', '#3a3a40'], ['#3a5a8a', '#b03a5a', '#d0a040', '#6a8a3a'],
  ['#6e5638', '#5a4630'], ['#e9e4d6', '#d8d0bc'], ['#8a7a4a', '#6a5a38'],
];
// Mats of palm and tule in their natural colours, cotton cloth white or dyed (red with cochineal, blue with indigo,
// yellow), some striped.
const AWNING = ['#c2a774', '#b89a64', '#cdb586', '#e6dfcf', '#a88c5c', '#d6c49a', '#c9b07a', '#ede7da', '#b4513a', '#4a6a92', '#d4a84a', '#9c7a4a', '#e2d2b0', '#8f4a3a'];

/** The arcades into `arc`, and each trade's section of stalls into `section(su, sv)` (a builder, maybe `lite`). */
function market(arc, section, tx, tz) {
  let t = arc;
  const [tu, tv] = ungrid(tx, tz);
  // Arcades round the square (Cortés: "all round it are porticoes"), on the west, south and east: a back wall with
  // doorways into store rooms, a flat beamed roof on square piers, a painted band along the eave.
  t.push(0, TLATELOLCO.y0, 0, GRID_TURN);
  const D = 5.5, H = 3.8, P = 3.6, W0 = tu - 170, W1 = tu + 170, S0 = tv - 320, N1 = tv - 40;
  const run = (u0, v0, u1, v1, inx, inz) => {
    const L = Math.hypot(u1 - u0, v1 - v0), ex = (u1 - u0) / L, ez = (v1 - v0) / L, n = Math.round(L / P);
    const cx = (u0 + u1) / 2, cz = (v0 + v1) / 2, along = Math.abs(ex) > 0.5;
    const bw = along ? L : 0.7, bd = along ? 0.7 : L, rw = along ? L : D, rd = along ? D : L;
    t.box(cx, cz, 0, H + 0.5, bw, bd, '#e4dccd', { ao: [0.6, 1] });
    t.box(cx + inx * D / 2, cz + inz * D / 2, H, H + 0.45, rw, rd, '#ddd4c3', { ao: [0.55, 1] });
    t.box(cx + inx * (D - 0.02), cz + inz * (D - 0.02), H, H + 0.45, along ? L : 0.08, along ? 0.08 : L, '#9b3b2d', { ao: [0.85, 1], noTop: true });
    for (let k = 0; k <= n; k++) {
      const u = u0 + ex * k * P + inx * (D - 0.4), v = v0 + ez * k * P + inz * (D - 0.4);
      t.box(u, v, 0, H, 0.6, 0.6, '#e8e1d3', { ao: [0.5, 1] });
      if (k < n && k % 2 === 0) t.box(u0 + ex * (k + 0.5) * P + inx * 0.37, v0 + ez * (k + 0.5) * P + inz * 0.37, 0, 2.2, along ? 1.3 : 0.02, along ? 0.02 : 1.3, '#1f1a15', { noTop: true, ao: [0.3, 0.4] });
    }
  };
  run(W0, S0, W1, S0, 0, 1);
  run(W0, S0 + 0.35, W0, N1, 1, 0);
  run(W1, S0 + 0.35, W1, N1, -1, 0);
  t.pop();
  // Lanes of stalls in sections, one trade to a section, 6 x 5 sections.
  for (let su = 0; su < 6; su++) for (let sv = 0; sv < 5; sv++) {
    t = section(su, sv);
    const trade = TRADES[(su * 5 + sv * 7) % TRADES.length];
    const u0 = tu - 140 + su * 47, v0 = tv - 104 - sv * 44;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      // (One generator a stall, so the near and far versions agree.)
      const r = seeded(1112 + su * 977 + sv * 131 + i * 17 + j * 3);
      if (r() < 0.12) continue;
      const u = u0 + i * 10 + (r() - 0.5) * 1.5, v = v0 - j * 9.5 + (r() - 0.5) * 1.5;
      const [x, z] = grid(u, v);
      const w = 2.6 + r() * 1.6, d = 2.2 + r() * 1.2, h = 1.9 + r() * 0.5, tilt = (r() - 0.5) * 0.3;
      t.push(x, 1.5, z, GRID_TURN + (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 0.12);
      // Poles and the awning, sloping a little to shed rain.
      if (!t.lite) for (const [px, pz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) t.box(px, pz, 0, h + (pz > 0 ? 0.25 : 0), 0.08, 0.08, '#5a4632', { ao: [0.7, 1] });
      const aw = AWNING[(r() * AWNING.length) | 0];
      t.poly([[-w / 2 - 0.2, h + 0.27, d / 2 + 0.2], [w / 2 + 0.2, h + 0.27, d / 2 + 0.2], [w / 2 + 0.2, h - 0.02 + tilt * 0.3, -d / 2 - 0.2], [-w / 2 - 0.2, h - 0.02 + tilt * 0.3, -d / 2 - 0.2]].reverse(), aw, 1);
      t.poly([[-w / 2 - 0.2, h + 0.27, d / 2 + 0.2], [w / 2 + 0.2, h + 0.27, d / 2 + 0.2], [w / 2 + 0.2, h - 0.02 + tilt * 0.3, -d / 2 - 0.2], [-w / 2 - 0.2, h - 0.02 + tilt * 0.3, -d / 2 - 0.2]], aw, 0.6);
      // A mat on the ground, goods in heaps, baskets and pots on it.
      if (t.lite) { t.cylinder(0, d / 2 + 0.7, 0.02, 0.4, 0.7, 0.12, 5, trade[0], { ao: [0.7, 1] }); t.pop(); continue; }
      t.box(0, 0.2, 0, 0.02, w * 0.9, d * 0.7, '#b39a68', { ao: [0.9, 1] });
      // A heap set out in front, where buyers see it first.
      if (r() < 0.7) t.cylinder((r() - 0.5) * w * 0.4, d / 2 + 0.7, 0.02, 0.32 + r() * 0.2, 0.55 + r() * 0.3, 0.12, 8, trade[(r() * trade.length) | 0], { ao: [0.7, 1] });
      const n = 3 + ((r() * 5) | 0);
      for (let k = 0; k < n; k++) {
        const gx = (r() - 0.5) * w * 0.75, gz = 0.2 + (r() - 0.5) * d * 0.5, c = trade[(r() * trade.length) | 0], q = r();
        if (q < 0.45) t.cylinder(gx, gz, 0.02, 0.22 + r() * 0.18, 0.3 + r() * 0.15, 0.04, 7, c, { ao: [0.75, 1] });
        else if (q < 0.75) t.cylinder(gx, gz, 0.02, 0.3, 0.22, 0.26, 7, '#8a6a42', { ao: [0.7, 1], top: c });
        else t.box(gx, gz, 0.02, 0.12 + r() * 0.2, 0.4 + r() * 0.4, 0.3 + r() * 0.3, c, { ao: [0.75, 1] });
      }
      t.pop();
    }
  }
}
