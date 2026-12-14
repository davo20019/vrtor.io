// The Temple Mount as Herod rebuilt it, standing in AD 33 (the work went on until about 63).
//
// The platform's walls are today's enclosure (OSM), the levels Warren's (SWP 1884), the arches, gates and steps from
// Warren, Mazar, Reich and Billig and Ritmeyer; the porticoes and the Royal Stoa from Josephus (Ant. 15.410-420,
// War 5.184-247); the courts and the Sanctuary from the Mishnah (Middot) placed as Ritmeyer places them, the Holy of
// Holies on the Rock. Cubits are 0.525 m (site.js). What is reconstructed beyond those texts is marked "est." here and
// listed in assets-src/jerusalem/spec.md.
import { Color3, DynamicTexture, Matrix, MeshBuilder, StandardMaterial, Texture, Vector3 } from '@babylonjs/core';
import { C, LEVEL, PLATFORM, T, TYAW, AX, AN, PLACES } from './site.js';
import { prism, thickWall, flight, rect, columns, ccw, inset } from './shapes.js';
import { seeded } from './builder.js';

const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => { const l = len(a); return [a[0] / l, a[1] / l]; };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const left = ([x, z]) => [-z, x];                        // inward for a CCW ring

/** The Temple frame from world: [u, v] in cubits. */
export const TINV = (x, z) => [(x * AX[0] + z * AX[1]) / C, (x * AN[0] + z * AN[1]) / C];
/** A rectangle in the Temple frame (cubits) as a world ring. */
const TR = (u0, u1, v0, v1) => ccw([T(u0, v0), T(u1, v0), T(u1, v1), T(u0, v1)]);

export const WALL_T = 4.6;      // est.: the enclosure walls' thickness at court level (Warren's soundings: 4.5 to 5 m)
export const PORTICO = 30 * C;  // War 5.190: the porticoes 30 cubits wide
const COL_H = 25 * C;           // War 5.190: columns 25 cubits, monolithic white marble
const PORT_TOP = LEVEL.court + COL_H + 1.6;   // + entablature (est.)
const ANT = { w: 100, d: 45 };  // the Antonia's footprint (est., after Ritmeyer's 50 x 100 m)
const STOA = { aisle: 9.2, nave: 13.8, colH: 8.2, colD: 1.45, aisleH: 15.3, naveH: 30.5 };  // Ant. 15.413-415 (feet to m)

export function buildTemple(b, scene, mats, grid, ground, { shadows }) {
  const outer = ccw([PLATFORM.sw, PLATFORM.se, PLATFORM.ne, PLATFORM.nw]);
  const inner = inset(outer, WALL_T);
  const [isw, ise, ine, inw] = inner;
  const court = LEVEL.court;

  // ---------------------------------------------------------------- the enclosure walls and the court
  const wallTop = (side) => (side === 'south' ? court + STOA.aisleH + 0.8 : PORT_TOP + 1.2);
  const sides = [['south', outer[0], outer[1]], ['east', outer[1], outer[2]], ['north', outer[2], outer[3]], ['west', outer[3], outer[0]]];
  for (const [side, A, B] of sides) {
    const L = len(sub(B, A)), d = unit(sub(B, A)), n = left(d), top = wallTop(side);
    const segs = Math.ceil(L / 8);
    for (let k = 0; k < segs; k++) {
      const a = lerp(A, B, k / segs), c = lerp(A, B, (k + 1) / segs);
      const ya = Math.min(court - 2, ground(a[0], a[1]) - 2), yc = Math.min(court - 2, ground(c[0], c[1]) - 2);
      // Outer face (faces out: right of travel along the CCW ring).
      b.wall('ashlar', a[0], a[1], c[0], c[1], ya, yc, top, top, { tile: 12.84, s0: (L * k) / segs });
    }
    // Wall top (a walkway behind the parapet is not modelled: the porticoes' roofs reach it).
    const A2 = add(A, n, WALL_T), B2 = add(B, n, WALL_T);
    b.floor('ashlar', [ccw([A, B, B2, A2])], top, { tile: 6 });
    // Pilasters on the wall above the court, as on Herod's enclosure at Hebron (Conder saw their traces on the
    // Western Wall's north end; widths and spacing est.: 1.4 m wide, 0.35 m out, every 2.8 m).
    const P = Math.floor((L - 6) / 2.8);
    for (let k = 1; k < P; k++) {
      const c = add(lerp(A, B, (3 + k * 2.8) / L), n, -0.17);
      b.box('ashlar', c[0], (court + 1.2 + top - 0.6) / 2, c[1], 1.4, top - 0.6 - court - 1.2, 0.35, Math.atan2(-d[1], d[0]), { tile: 12.84, top: false });
    }
    // A plain cornice along the top.
    const cm = add(lerp(A, B, 0.5), n, 0.2);
    b.box('ashlar', cm[0], top - 0.3, cm[1], L + 0.6, 0.6, 0.9, Math.atan2(-d[1], d[0]), { tile: 6 });
  }
  // The walls' inner faces, above the court.
  for (let k = 0; k < 4; k++) {
    const a = inner[(k + 1) % 4], c = inner[k], top = wallTop(sides[k][0]);
    b.wall('ashlar', a[0], a[1], c[0], c[1], court - 0.2, court - 0.2, top, top, { tile: 12.84 });
  }
  b.floor('paving', [inner], court, { tile: 8 });
  grid.paint([inner], court, 2);
  grid.block([outer, inner]);

  // ---------------------------------------------------------------- porticoes on the west, north and east
  // Double rows of columns, 30 cubits deep, cedar ceilings (War 5.190-192). Intercolumniation est. 10 cubits.
  const spots = [], stoaSpots = [], upperSpots = [];
  const portico = (A, B, depth, { from = 0, to = 0 } = {}) => {
    const d = unit(sub(B, A)), n = left(d), L = len(sub(B, A)) - from - to, A1 = add(A, d, from), B1 = add(A1, d, L);
    const yaw = Math.atan2(-d[1], d[0]);
    // Roof slab with its ceiling.
    const ring = ccw([A1, B1, add(B1, n, depth + 0.6), add(A1, n, depth + 0.6)]);
    prism(b, 'ashlar', ring, PORT_TOP - 1.0, PORT_TOP, { tile: 6, topKey: 'roof' });
    b.floor('coffer', [ring], PORT_TOP - 1.0, { tile: 6, down: true });
    // Entablature on the inner row.
    const mid = add(lerp(A1, B1, 0.5), n, depth);
    b.box('marble', mid[0], PORT_TOP - 1.6, mid[1], L, 1.2, 1.3, yaw, { tile: 4, bottom: true });
    const midm = add(lerp(A1, B1, 0.5), n, depth / 2);
    b.box('marble', midm[0], PORT_TOP - 1.4, midm[1], L, 0.8, 1.1, yaw, { tile: 4, bottom: true });
    const s = 10 * C, N = Math.floor(L / s);
    for (let k = 0; k <= N; k++) for (const r of [depth / 2, depth]) {
      const p = add(add(A1, d, (L - N * s) / 2 + k * s), n, r);
      spots.push([p[0], court, p[1]]); grid.blockDisc(p[0], p[1], 0.75, 8);
    }
  };
  const SD = STOA.aisle * 2 + STOA.nave;   // the Royal Stoa's depth to its front row
  portico(inner[3], inner[0], PORTICO, { from: ANT.d - WALL_T + 0.4, to: SD + 0.6 });   // west, from the Antonia to the Royal Stoa
  portico(inner[2], inner[3], PORTICO, { to: ANT.w - WALL_T + 0.4 });                     // north, from the NE corner to the Antonia
  portico(inner[1], inner[2], PORTICO, { from: SD + 0.6, to: PORTICO });     // east: Solomon's Portico
  columns(scene, 'portico-cols', spots, { d: 1.25, h: COL_H, material: mats.marble, shadows });

  // ---------------------------------------------------------------- the Royal Stoa (Ant. 15.411-416)
  {
    const A = isw, B = ise, d = unit(sub(B, A)), n = left(d), L = len(sub(B, A)), yaw = Math.atan2(-d[1], d[0]);
    const at = (t, r) => add(add(A, d, t), n, r);
    const rows = [STOA.aisle, STOA.aisle + STOA.nave, SD];
    const per = 41, s = (L - 8) / (per - 1);
    for (const r of rows) for (let k = 0; k < per; k++) {
      const p = at(4 + k * s, r);
      stoaSpots.push([p[0], court, p[1]]);
      upperSpots.push([p[0], court + STOA.colH + 1.4, p[1]]);
      grid.blockDisc(p[0], p[1], 0.9, 8);
    }
    // The fourth row, set into the south wall: 39 half-columns (162 in all).
    for (let k = 1; k < per - 1; k++) {
      const p = at(4 + k * s, 0.35);
      b.box('marble', p[0], court + STOA.colH / 2, p[1], 1.4, STOA.colH, 0.7, yaw, { tile: 2 });
    }
    const y1 = court + STOA.colH + 0.2, y2 = court + STOA.aisleH, y3 = court + STOA.naveH;
    for (const r of rows) {
      const m = at(L / 2, r);
      b.box('marble', m[0], y1 + 0.6, m[1], L, 1.2, 1.6, yaw, { tile: 4, bottom: true });           // architrave over the columns
      b.box('marble', m[0], y2 - 0.5, m[1], L, 1.0, 1.1, yaw, { tile: 4, bottom: true });           // over the upper order
    }
    // Aisle roofs and ceilings.
    for (const [r0, r1] of [[0, STOA.aisle], [STOA.aisle + STOA.nave, SD + 0.8]]) {
      const ring = ccw([at(0, r0), at(L, r0), at(L, r1), at(0, r1)]);
      prism(b, 'ashlar', ring, y2, y2 + 0.8, { tile: 6, topKey: 'roof' });
      b.floor('coffer', [ring], y2, { tile: 6, down: true });
    }
    // The nave's clerestory walls with their windows, and its roof, 100 feet up.
    for (const r of [STOA.aisle, STOA.aisle + STOA.nave]) {
      const a = at(0, r), c = at(L, r);
      thickWall(b, 'ashlar', [a, c], 1.2, y2, y3, { tile: 12.84, seg: 0 });
      // Windows: dark openings drawn on both faces (est. 3 x 5 m, one per bay).
      for (let k = 0; k < per - 1; k++) {
        const w = at(4 + (k + 0.5) * s, r);
        for (const f of [-0.62, 0.62]) { const q = add(w, n, f); b.box('dark', q[0], y2 + 8, q[1], 3, 5, 0.04, yaw, { top: false }); }
      }
    }
    const nave = ccw([at(0, STOA.aisle - 0.6), at(L, STOA.aisle - 0.6), at(L, STOA.aisle + STOA.nave + 0.6), at(0, STOA.aisle + STOA.nave + 0.6)]);
    prism(b, 'ashlar', nave, y3, y3 + 1.0, { tile: 6, topKey: 'roof' });
    b.floor('coffer', [nave], y3, { tile: 6, down: true });
    // The floor under the colonnades: opus sectile (est. for this hall; the tiles were found in the Temple Mount's
    // fill, Snyder and Dvira 2016), 3 cm over the court's paving.
    b.floor('sectile', [ccw([at(0, 0.8), at(L, 0.8), at(L, SD + 0.6), at(0, SD + 0.6)])], court + 0.03, { tile: 1.8 });
    // The east and west ends: walls up to the roofs.
    for (const t of [0.3, L - 0.3]) {
      thickWall(b, 'ashlar', [at(t, 0), at(t, STOA.aisle)], 0.9, court, y2, { tile: 12.84, seg: 0 });
      thickWall(b, 'ashlar', [at(t, STOA.aisle), at(t, STOA.aisle + STOA.nave)], 0.9, court, y3, { tile: 12.84, seg: 0 });
      thickWall(b, 'ashlar', [at(t, STOA.aisle + STOA.nave), at(t, SD)], 0.9, court, y2, { tile: 12.84, seg: 0 });
    }
    columns(scene, 'stoa-cols', stoaSpots, { d: STOA.colD, h: STOA.colH, material: mats.marble, shadows, seg: 16 });
    columns(scene, 'stoa-upper', upperSpots, { d: 0.9, h: y2 - 1.0 - (court + STOA.colH + 1.4), material: mats.marble, shadows });
  }

  // ---------------------------------------------------------------- the inner courts (Middot 2; War 5.193-206)
  const inn = buildInner(b, scene, mats, grid, shadows);

  // ---------------------------------------------------------------- the Antonia (War 5.238-246)
  // On the rock at the NW corner, 50 cubits above the ground: a tower-like palace with four corner towers, three of
  // 50 cubits and the SE one of 70. Footprint est. 100 x 45 m (Ritmeyer's expanded Antonia, 50 x 100 m).
  {
    // The rock scarp it stood on is inside today's enclosure, along its north wall (the Omariyya school is on it).
    const nw = PLATFORM.nw, ne = PLATFORM.ne, d = unit(sub(ne, nw)), n = [-left(d)[0], -left(d)[1]];   // n: south, into the platform
    const yaw = Math.atan2(-d[1], d[0]);
    const at = (t, r) => add(add(nw, d, t), n, r);
    const ring = ccw([at(0, 0.3), at(ANT.w, 0.3), at(ANT.w, ANT.d), at(0, ANT.d)]);
    const rock = LEVEL.antonia, top = rock + 40 * C;
    prism(b, 'ashlar', ring, (x, z) => Math.min(court - 4, ground(x, z) - 2), top, { tile: 12.84, topKey: 'roof', seg: 10 });
    grid.block([ring]);
    for (const [t, r, h] of [[6, 6, 50], [94, 6, 50], [6, 39, 50], [94, 39, 70]]) {   // the SE tower the tallest
      const c = at(t, r);
      prism(b, 'ashlar', rect(c[0], c[1], 12, 12, yaw), top - 2, rock + h * C, { tile: 12.84, topKey: 'roof' });
      b.box('ashlar', c[0], rock + h * C + 0.4, c[1], 12.6, 0.8, 12.6, yaw, { tile: 4 });
    }
    grid.paint([ring], top, 2); grid.block([ring]);
  }

  // ---------------------------------------------------------------- the west side: arches, gates and the street
  const west = unit(sub(PLATFORM.sw, PLATFORM.nw)), wn = [-left(west)[0], -left(west)[1]];   // wn points west (out)
  const wyaw = Math.atan2(-west[1], west[0]);
  const onWest = (distFromSW, out) => add(add(PLATFORM.sw, west, -distFromSW), wn, out);
  // Robinson's Arch: 15.2 m wide, 11.9 m from the SW corner, springing 727.7, span 13.1 to 13.4 (Warren); the pier
  // 15.7 x 3.71 m with four small shops (Mazar). Over it the stair turned east into the Royal Stoa; the flight went
  // down south over six vaults (Ritmeyer). Flight width est. 6 m.
  {
    const c = 11.9 + 7.6, span = 13.1, pier = 3.71, w = 15.2;
    const springing = 727.7, top = court;
    const pc = onWest(c, span + pier / 2);
    b.box('ashlar', pc[0], (LEVEL.streetRobinson - 1 + springing) / 2, pc[1], pier, springing - LEVEL.streetRobinson + 1, w + 0.5, wyaw + Math.PI / 2, { tile: 12.84 });
    grid.block([rect(pc[0], pc[1], pier, w + 0.5, wyaw + Math.PI / 2)]);
    // The arch: a barrel vault from the wall to the pier, as segments.
    const segs = 10;
    for (let k = 0; k < segs; k++) {
      const a0 = (k / segs) * Math.PI, a1 = ((k + 1) / segs) * Math.PI;
      const r = span / 2, o0 = span / 2 - Math.cos(a0) * r, o1 = span / 2 - Math.cos(a1) * r, y0 = springing + Math.sin(a0) * r, y1 = springing + Math.sin(a1) * r;
      const m = onWest(c, (o0 + o1) / 2), h = top - (y0 + y1) / 2;
      b.box('ashlar', m[0], (y0 + y1) / 2 + h / 2, m[1], Math.abs(o1 - o0) + 0.05, h, w, wyaw + Math.PI / 2, { tile: 12.84 });
    }
    const deck = onWest(c, span / 2 + pier / 2);
    b.floor('paving', [rect(deck[0], deck[1], span + pier, w, wyaw + Math.PI / 2)], top, { tile: 6 });
    const through = onWest(c, (span + pier - WALL_T - 0.5) / 2);
    grid.paint([rect(through[0], through[1], span + pier + WALL_T + 0.5, 6, wyaw + Math.PI / 2)], top, 2);
    const door = onWest(c, 0.04);
    b.box('dark', door[0], top + 4, door[1], 6, 8, 0.04, wyaw, { top: false });
    // The flight down to the south along the piers: from the deck's SW corner, about 35 m, to the street.
    const fTop = onWest(c - w / 2 + 1, span + pier - 3), fFoot = onWest(c - w / 2 - 36, span + pier - 3);
    const h = flight(b, 'ashlar', fFoot, fTop, 6, LEVEL.streetSW + 0.2, top, 70, { base: LEVEL.streetSW - 1 });
    grid.band([fFoot, fTop], 5.4, h, 3);
  }
  // Wilson's Arch and the causeway to the Upper City: span 12.8 m, 13.1 m broad, springing 728.9 (Warren); in AD 33
  // the bridge was 7.4 m wide, before its doubling between AD 30 and 60 (Regev et al. 2020). Est. 100 m long.
  {
    const dW = (PLACES.wilson[1] - PLATFORM.sw[1]) / -west[1];
    const A = onWest(dW, 0), B = onWest(dW, 100), y0 = court, y1 = court + 3.5;
    const d = unit(sub(B, A)), yaw = Math.atan2(-d[1], d[0]);
    for (let k = 0; k < 10; k++) {
      const a = lerp(A, B, k / 10), c = lerp(A, B, (k + 1) / 10), m = lerp(a, c, 0.5), y = y0 + ((y1 - y0) * (k + 0.5)) / 10;
      const g = ground(m[0], m[1]);
      b.box('ashlar', m[0], (g - 1 + y) / 2, m[1], 10.05, y - g + 1, 7.4, yaw, { tile: 12.84, top: false });
      b.floor('paving', [rect(m[0], m[1], 10.05, 7.4, yaw)], (x, z) => y0 + (y1 - y0) * (((x - A[0]) * d[0] + (z - A[1]) * d[1]) / 100), { tile: 6 });
    }
    grid.band([onWest(dW, -WALL_T - 0.5), B], 6.6, (x, z) => y0 + (y1 - y0) * Math.max(0, Math.min(1, ((x - A[0]) * d[0] + (z - A[1]) * d[1]) / 100)), 3);
    const door = onWest(dW, 0.04);
    b.box('dark', door[0], y0 + 4, door[1], 6, 8, 0.04, wyaw, { top: false });
  }
  // Barclay's Gate (about 80 m from the SW corner; 5.5 m wide, lintel underside 731.0) and Warren's Gate: dark openings.
  for (const [dist, w, y0, y1] of [[80, 5.5, 722.3, 731.0], [238, 5.5, 728.6, 735.5]]) {
    const p = onWest(dist, -0.03);
    b.box('dark', p[0], (y0 + y1) / 2, p[1], w, y1 - y0, 0.04, wyaw, { top: false });
    const l = onWest(dist, -0.05);
    b.box('ashlar', l[0], y1 + 1.0, l[1], w + 2.5, 2.08, 0.06, wyaw, { tile: 4, top: false });
  }
  // The street along the Western Wall: paved, 8.5 to 10 m wide (Reich and Billig; Geva), from the SW corner to
  // Wilson's Arch; it rises 2.4 m northward to Barclay's Gate (Warren).
  {
    const A = onWest(-14, 6), B = onWest(len(sub(PLACES.wilson, PLATFORM.sw)) + 4, 6);
    const lvl = (x, z) => { const t = ((x - A[0]) * (B[0] - A[0]) + (z - A[1]) * (B[1] - A[1])) / len(sub(B, A)) ** 2; return LEVEL.streetSW + Math.max(0, Math.min(1, t)) * (LEVEL.streetWilson - LEVEL.streetSW); };
    const d = unit(sub(B, A)), n = left(d);
    const ring = ccw([onWest(-14, 0.05), onWest(len(sub(PLACES.wilson, PLATFORM.sw)) + 4, 0.05), onWest(len(sub(PLACES.wilson, PLATFORM.sw)) + 4, 10), onWest(-14, 10)]);
    void n;
    prism(b, 'paving', ring, (x, z) => ground(x, z) - 1.5, lvl, { tile: 8, seg: 10 });
    grid.paint([ring], lvl, 3);
  }

  // ---------------------------------------------------------------- the south side: the Huldah Gates and the steps
  {
    const A = PLATFORM.sw, B = PLATFORM.se, d = unit(sub(B, A)), n = [-left(d)[0], -left(d)[1]], yaw = Math.atan2(-d[1], d[0]);   // n: south, out
    const at = (t, r) => add(add(A, d, t), n, r);
    // The plaza along the south wall at the gates' sills, 725.4, and a street below it to the west.
    const plaza = ccw([at(60, 0.2), at(215, 0.2), at(215, 12), at(60, 12)]);
    prism(b, 'paving', plaza, (x, z) => ground(x, z) - 2, LEVEL.huldah, { tile: 8, seg: 10 });
    grid.paint([plaza], LEVEL.huldah, 3);
    // The Double Gate: two 5.49 m passages either side of a 1.83 m pier, 100.6 m from the SW corner.
    for (const t of [100.6 + 2.75, 100.6 + 5.49 + 1.83 + 2.75]) { const p = at(t, 0.03); b.box('dark', p[0], LEVEL.huldah + 3.6, p[1], 5.49, 7.2, 0.04, yaw, { top: false }); }
    // The Triple Gate: three openings of 4.03 m, its west jamb 91.4 m from the SE corner.
    const tw = len(sub(B, A)) - 91.4;
    for (let k = 0; k < 3; k++) { const p = at(tw + 2.0 + k * 5.6, 0.03); b.box('dark', p[0], LEVEL.huldah + 3.3, p[1], 4.03, 6.6, 0.04, yaw, { top: false }); }
    // The southern steps: 30 steps, about 64 m wide, rising 6.7 m (Mazar; Ritmeyer), treads alternating about 0.3
    // and 0.9 m.
    const run = 15 * 0.3 + 15 * 0.9, c0 = 104.6, w = 64;
    let r = 12;
    for (let k = 0; k < 30; k++) {
      const tread = k % 2 ? 0.9 : 0.3, y = LEVEL.huldah - (6.7 * (k + 1)) / 30;
      const ring = ccw([at(c0 - w / 2, r), at(c0 + w / 2, r), at(c0 + w / 2, r + tread), at(c0 - w / 2, r + tread)]);
      prism(b, 'paving', ring, (x, z) => Math.min(y - 0.3, ground(x, z) - 1), y + 6.7 / 30, { tile: 2, seg: 16 });
      r += tread;
    }
    const steps = ccw([at(c0 - w / 2, 12), at(c0 + w / 2, 12), at(c0 + w / 2, 12 + run), at(c0 - w / 2, 12 + run)]);
    grid.paint([steps], (x, z) => { const q = ((x - A[0]) * n[0] + (z - A[1]) * n[1] - 12) / run; return LEVEL.huldah - 6.7 * Math.max(0, Math.min(1, q)); }, 3);
    // Below the steps, a paved square (est.) to meet the street from the Pilgrimage Road.
    const sq = ccw([at(20, 12 + run), at(140, 12 + run), at(140, 12 + run + 14), at(20, 12 + run + 14)]);
    prism(b, 'paving', sq, (x, z) => ground(x, z) - 2, LEVEL.stepsFoot, { tile: 8, seg: 10 });
    grid.paint([sq], LEVEL.stepsFoot, 3);
  }
  // ---------------------------------------------------------------- the east side: the Shushan Gate
  {
    const A = PLATFORM.se, B = PLATFORM.ne, d = unit(sub(B, A)), n = [-left(d)[0], -left(d)[1]], yaw = Math.atan2(-d[1], d[0]);
    const g = add(add(A, d, 321.7), n, 0.03);   // the Golden Gate's place, 321.7 m north of the SE corner
    b.box('dark', g[0], court + 3.5, g[1], 6.0, 7.0, 0.04, yaw, { top: false });
    const tw = add(add(A, d, 321.7), n, 2.5);
    prism(b, 'ashlar', rect(tw[0], tw[1], 18, 6, yaw), (x, z) => Math.min(court, ground(x, z)) - 2, PORT_TOP + 3, { tile: 12.84, topKey: 'roof', seg: 6 });
  }
  return { inner: inn, outer, innerRing: inner };
}

/** The hel, the soreg, the courts, the gates, the altar and the Sanctuary, in the Temple's frame. */
function buildInner(b, scene, mats, grid, shadows) {
  const L = LEVEL, H = 67.5;            // the courts are 135 cubits north to south
  const wallTop = L.hel + 40 * C;       // War 5.196: 40 cubits outside
  // The hel: a terrace 10 cubits wide round the inner wall, up 12 steps (Middot 2:3), and the soreg at its foot.
  const E0 = -43, E1 = 294, V0 = H + 5;   // outer faces of the enclosure (cubits)
  for (let k = 0; k < 12; k++) {
    const o = 10 + 6 - k * 0.5;     // each step half a cubit deep and high
    const ring = TR(E0 - o, E1 + o, -V0 - o, V0 + o);
    prism(b, 'paving', ring, L.court - 0.3, L.court + (k + 1) * 0.5 * C, { tile: 2, topTile: 8 });
  }
  grid.paint([TR(E0 - 16, E1 + 16, -V0 - 16, V0 + 16)], (x, z) => {
    const [u, v] = tinv(x, z), d = Math.max(E0 - 10 - u, u - E1 - 10, Math.abs(v) - V0 - 10, 0);
    return L.hel - Math.min(12, Math.ceil(d / 0.5)) * 0.5 * C;
  }, 4);
  // The soreg: a stone lattice 10 handbreadths high (Middot 2:3), with gaps at the 13 breaches' main ones (est.),
  // and stelae with the warning in Greek at intervals (War 5.193-194; the two copies found in 1871 and 1935).
  const S = 18, soregH = 10 * (C / 6);
  const ring = [T(E0 - S, -V0 - S), T(E1 + S, -V0 - S), T(E1 + S, V0 + S), T(E0 - S, V0 + S)];
  const gateU = [-10, 40, 90, 221];    // the north and south gates' middles along u (est.); 221 = the Women's court
  const gaps = [[E1 + S, 0], ...gateU.flatMap((g) => [[g, -V0 - S], [g, V0 + S]])];
  const stelae = [];
  for (let k = 0; k < 4; k++) {
    const a = ring[k], c = ring[(k + 1) % 4], Ltot = Math.hypot(c[0] - a[0], c[1] - a[1]), dd = [(c[0] - a[0]) / Ltot, (c[1] - a[1]) / Ltot];
    const parts = Math.ceil(Ltot / 3);
    for (let p = 0; p < parts; p++) {
      const m = [a[0] + dd[0] * (p + 0.5) * Ltot / parts, a[1] + dd[1] * (p + 0.5) * Ltot / parts], [mu, mv] = tinv(...m);
      if (gaps.some(([gu, gv]) => Math.hypot(mu - gu, mv - gv) < 6)) continue;
      b.box('lattice', m[0], L.court + soregH / 2, m[1], Ltot / parts - 0.05, soregH, 0.22, Math.atan2(-dd[1], dd[0]), { tile: 1 });
      grid.blockDisc(m[0], m[1], 0.4, 6);
    }
    for (let p = 1; p < 6; p++) {
      const m = [a[0] + (dd[0] * p * Ltot) / 6, a[1] + (dd[1] * p * Ltot) / 6], [mu, mv] = tinv(...m);
      if (gaps.some(([gu, gv]) => Math.hypot(mu - gu, mv - gv) < 8)) continue;
      // Each stela 0.6 m wide and about 1 m high on its base (the 1871 block is about 0.6 m wide; est.).
      const out = [-dd[1], dd[0]];   // left of travel round this ring: inward
      stelae.push({ x: m[0] - out[0] * 0.45, z: m[1] - out[1] * 0.45, yaw: Math.atan2(-dd[1], dd[0]), nx: -out[0], nz: -out[1] });
    }
  }
  // The enclosure walls: the Court of the Women (u 154 to 289) and the inner court (u -38 to 149), 5 cubits thick,
  // with gates 10 cubits wide (Middot 2:3), gatehouses over them (War 5.202: over 40 cubits, est. 45).
  const blocks = [], later = [];
  const paintLater = (...a) => later.push(a);
  const wall = (pts, y0) => {
    thickWall(b, 'ashlar', pts.map(([u, v]) => T(u, v)), 5 * C, y0, wallTop, { tile: 12.84, seg: 0 });
    const [[u0, v0], [u1, v1]] = pts;
    blocks.push(u0 === u1 ? TR(u0 - 2.5, u0 + 2.5, Math.min(v0, v1), Math.max(v0, v1)) : TR(Math.min(u0, u1), Math.max(u0, u1), v0 - 2.5, v0 + 2.5));
  };
  const seg = (v) => { const out = []; let u0 = E0; for (const g of gateU) { out.push([[u0, v], [g - 5, v]]); u0 = g + 5; } out.push([[u0, v], [E1, v]]); return out; };
  for (const v of [-H - 2.5, H + 2.5]) for (const s of seg(v)) wall(s, L.hel);
  wall([[E0 + 2.5, -H - 5], [E0 + 2.5, H + 5]], L.hel);                       // west wall
  wall([[E1 - 2.5, -H - 5], [E1 - 2.5, -5]], L.hel); wall([[E1 - 2.5, 5], [E1 - 2.5, H + 5]], L.hel);   // east, with its gate
  wall([[151.5, -H], [151.5, -5]], L.women); wall([[151.5, 5], [151.5, H]], L.women);   // the Nicanor wall
  // A gate: a passage 10 cubits wide and 20 high through a gatehouse (two piers 5 cubits wide, a block over them up
  // to 5 cubits above the wall), with the steps up from the hel inside it (est. after Ritmeyer). `o` is the centre of
  // the wall it opens in, [du, dv] the outward direction.
  const gate = (o, [du, dv], floor) => {
    const P = (along, across) => [o[0] + du * along + dv * across, o[1] + dv * along + du * across];
    const R2 = (a0, a1, c0, c1) => { const p = P(a0, c0), q = P(a1, c1); return TR(Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1])); };
    for (const side of [-1, 1]) { const r = R2(-2.5, 12.5, side * 5, side * 10); prism(b, 'ashlar', r, L.hel - 0.2, wallTop + 5 * C, { tile: 12.84, topKey: 'roof' }); blocks.push(r); }
    prism(b, 'ashlar', R2(-2.5, 12.5, -5, 5), floor + 20 * C, wallTop + 5 * C, { tile: 12.84, topKey: 'roof' });
    b.floor('dark', [R2(-2.5, 12.5, -5, 5)], floor + 20 * C, { down: true });
    const n = Math.max(1, Math.round((floor - L.hel) / (0.5 * C)));
    if (n > 1) {
      const h = flight(b, 'paving', T(...P(12.5, 0)), T(...P(0, 0)), 10 * C, L.hel, floor, n, { base: L.hel - 0.2 });
      paintLater([R2(0, 13, -4.6, 4.6)], h, 4);
    }
    prism(b, 'paving', R2(-2.6, 0, -5, 5), L.hel - 0.2, floor, { tile: 8 });
    paintLater([R2(-3, 0, -4.6, 4.6)], floor, 4);
  };
  for (const g of gateU) for (const sg of [-1, 1]) gate([g, sg * (H + 2.5)], [0, sg], g > 150 ? L.women : L.israel);
  gate([E1 - 2.5, 0], [1, 0], L.women);
  // Floors.
  b.floor('paving', [TR(154, E1 - 5, -H, H)], L.women, { tile: 8 });
  grid.paint([TR(154, E1 - 5, -H, H)], L.women, 4);
  b.floor('paving', [TR(138, 149, -H, H)], L.israel, { tile: 8 });
  prism(b, 'paving', TR(E0 + 5, 138, -H, H), L.israel - 0.2, L.priests, { tile: 8 });
  grid.paint([TR(138, 149, -H, H)], L.israel, 4);
  grid.paint([TR(E0 + 5, 138, -H, H)], L.priests, 4);
  // The duchan: three steps from the Court of Israel up to the Priests' (est.).
  { const h = flight(b, 'paving', T(140, 0), T(137, 0), 120 * C, L.israel, L.priests, 3, { base: L.israel - 0.2 }); grid.paint([TR(136.5, 140.5, -60, 60)], h, 4); }
  // The Court of the Women's four corner chambers, 40 cubits square and open to the sky (Middot 2:5), walls est. 12 cubits.
  for (const [u, v] of [[174, -H + 20], [174, H - 20], [E1 - 25, -H + 20], [E1 - 25, H - 20]]) {
    const r = TR(u - 20, u + 20, v - 20, v + 20);
    prism(b, 'ashlar', r, L.women, L.women + 12 * C, { tile: 12.84, topKey: 'ashlar', top: false });
    b.floor('ashlar', [r], L.women + 12 * C, { tile: 6 });
    blocks.push(r);
  }
  // The Nicanor Gate: bronze doors (Yoma 38a; Middot 2:3), its gatehouse 50 cubits high (War 5.204, the "Corinthian"
  // gate), and fifteen semicircular steps down into the Court of the Women (Middot 2:5).
  {
    for (const side of [-1, 1]) { const [px, pz] = T(151.5, side * 12.5); b.box('ashlar', px, (L.women + L.women + 50 * C) / 2, pz, 10 * C, 50 * C, 15 * C, TYAW, { tile: 12.84 }); }
    const [x, z] = T(151.5, 0);
    b.box('ashlar', x, L.israel + 20 * C + (L.women + 50 * C - L.israel - 20 * C) / 2, z, 10 * C, L.women + 50 * C - L.israel - 20 * C, 10 * C + 0.02, TYAW, { tile: 12.84 });
    for (const s of [-1, 1]) { const [dx, dz] = T(153.6, s * 2.6); b.box('bronze', dx, L.israel + 10 * C, dz, 0.15, 20 * C, 5 * C, TYAW + s * 0.9, { tile: 1 }); }
    paintLater([TR(149, 154.5, -4.6, 4.6)], L.israel, 4);
    for (const side of [-1, 1]) blocks.push(TR(146.5, 156.5, side * 12.5 - 7.5, side * 12.5 + 7.5));
    for (let k = 0; k < 15; k++) {
      const r0 = 8 + (15 - k) * 0.6, y = L.women + (k + 1) * 0.5 * C, pts = [];
      for (let a = 0; a <= 16; a++) { const t = -Math.PI / 2 + (a / 16) * Math.PI; pts.push(T(154 + Math.cos(t) * r0, Math.sin(t) * r0)); }
      prism(b, 'paving', pts, L.women - 0.1, y, { tile: 2 });
    }
    paintLater([(() => { const p = []; for (let a = 0; a <= 16; a++) { const t = -Math.PI / 2 + (a / 16) * Math.PI; p.push(T(154 + Math.cos(t) * 17, Math.sin(t) * 17)); } return p; })()], (x, z) => {
      const [u, v] = tinv(x, z), r = Math.hypot(u - 154, v), k = Math.max(0, Math.min(15, Math.ceil((17 - r) / 0.6)));
      return r < 8 ? L.israel : L.women + k * 0.5 * C;
    }, 4);
  }

  // ---------------------------------------------------------------- the altar (Middot 3:1-4)
  {
    const u = 111, v = 3.5;   // est. across the axis from Middot 5:2's widths
    const tiers = [[32, 1], [30, 5], [28, 3]];
    let y = L.priests;
    for (const [s, h] of tiers) { prism(b, 'altar', TR(u - s / 2, u + s / 2, v - s / 2, v + s / 2), L.priests - 0.1, y + h * C, { tile: 3 }); y += h * C; }
    for (const [du, dv] of [[-13.5, -13.5], [13.5, -13.5], [-13.5, 13.5], [13.5, 13.5]]) prism(b, 'altar', TR(u + du - 0.5, u + du + 0.5, v + dv - 0.5, v + dv + 0.5), y, y + C, { tile: 1 });
    // The fire on the hearth, low (a glow; est.).
    { const [x, z] = T(u - 4, v); b.box('ember', x, y + 0.2, z, 3, 0.4, 3, TYAW, { tile: 1 }); }
    // The ramp on the south, 32 cubits long and 16 wide, up to the ledge.
    const r0 = v - 16, r1 = r0 - 32;
    b.raw('altar', [T(u - 8, r1), T(u + 8, r1), T(u + 8, r0), T(u - 8, r0)].map(([x, z], i) => [x, i < 2 ? L.priests : L.priests + 9 * C, z]).concat(
      [T(u - 8, r1), T(u + 8, r1), T(u + 8, r0), T(u - 8, r0)].map(([x, z]) => [x, L.priests - 0.1, z])),
    [0, 1, 2, 0, 2, 3, 4, 7, 3, 4, 3, 0, 1, 5, 6, 1, 6, 2, 3, 2, 6, 3, 6, 7]);
    blocks.push(TR(u - 16, u + 16, v - 16, v + 16));
    paintLater([TR(u - 8, u + 8, r1, r0)], (x, z) => { const [, vv] = tinv(x, z); return L.priests + 9 * C * Math.max(0, Math.min(1, (vv - r1) / 32)); }, 4);
    paintLater([TR(u - 13, u + 13, v - 13, v + 13)], L.priests + 9 * C, 4);
    // The laver (kiyor) between the porch and the altar, a little south (Middot 3:6).
    const [lx, lz] = T(88, -10);
    b.cylinder('bronze', lx, L.priests, lz, 1.0, 1.4, 1.6, { seg: 20, top: true });
    later.push(['disc', lx, lz, 1.5]);
    // The slaughter area to the north: eight short pillars with cedar beams and hooks, marble tables (Middot 3:5).
    for (let k = 0; k < 8; k++) { const [px, pz] = T(100 + (k % 4) * 6, 34 + Math.floor(k / 4) * 6); b.box('ashlar', px, L.priests + 0.9, pz, 0.5, 1.8, 0.5, TYAW, { tile: 1 }); b.box('wood', px, L.priests + 1.85, pz, 2.6, 0.18, 0.25, TYAW, { tile: 1 }); }
    for (let k = 0; k < 8; k++) { const [px, pz] = T(100 + (k % 4) * 6, 48 + Math.floor(k / 4) * 3); b.box('marble', px, L.priests + 0.45, pz, 1.4, 0.9, 0.8, TYAW, { tile: 1 }); }
  }

  // ---------------------------------------------------------------- the Sanctuary (Middot 4:6-7; War 5.207-226)
  const S0 = L.priests, top = S0 + 100 * C, floor = L.sanctuary;
  const spikes = [];
  {
    // The foundation, 6 cubits: the twelve steps' height. The body behind (70 wide) and the porch (100 wide).
    prism(b, 'temple', TR(-27, 57, -35, 35), S0 - 0.2, floor, { tile: 6, topKey: 'paving' });
    prism(b, 'temple', TR(57, 73, -50, 50), S0 - 0.2, floor, { tile: 6, topKey: 'paving' });
    // Steps from the porch down to the court: 12, half a cubit high, a cubit deep (Middot 3:6).
    const h = flight(b, 'paving', T(85, 0), T(73, 0), 60 * C, S0, floor, 12, { base: S0 - 0.2 });
    paintLater([TR(72.5, 85, -30, 30)], h, 4);
    // The body: walls to the top, white stone (War 5.223).
    prism(b, 'temple', TR(-27, 51, -35, 35), floor, top - 3 * C, { tile: 12.84, topKey: 'roof' });
    prism(b, 'temple', TR(51, 57, -45, 45), floor, top - 3 * C, { tile: 12.84, topKey: 'roof' });
    // The porch's side and back walls (the shoulders), and its front wall with the doorway, 20 x 40 cubits, no doors.
    const fy = floor + 40 * C;
    prism(b, 'temple', TR(51, 73, -50, -45), floor, top - 3 * C, { tile: 12.84, topKey: 'roof' });
    prism(b, 'temple', TR(51, 73, 45, 50), floor, top - 3 * C, { tile: 12.84, topKey: 'roof' });
    // The porch's front wall: white stone (War 5.223) faced with plates of gold (War 5.207-208, 222), drawn as gilt
    // panels with the stone showing between them (est.: how the plates were laid is not recorded).
    prism(b, 'temple', TR(68, 73, -45, -10), floor, top - 3 * C, { tile: 12.84, topKey: 'roof' });
    prism(b, 'temple', TR(68, 73, 10, 45), floor, top - 3 * C, { tile: 12.84, topKey: 'roof' });
    prism(b, 'temple', TR(68, 73, -10, 10), fy, top - 3 * C, { tile: 12.84, topKey: 'roof' });
    b.floor('temple', [TR(68, 73, -10, 10)], fy, { down: true, tile: 6 });
    const face = (v, y, w, h, key = 'gold', out = 0.06) => { const [px, pz] = T(73 + out / C / 2, v); b.box(key, px, y, pz, out, h, w, TYAW, { tile: 2 }); };
    // Read from far off as Josephus saw it: white stone (War 5.223), the middle of the front sheathed in great plates of
    // gold round the doorway (War 5.207-208, 222; est. how far they ran: the three middle bays, as in Avi-Yonah's
    // model), framed by four pilasters (est.); the shoulders, 15 cubits each side wider than the house, left white.
    // Each plate field is one surface; the hammered sheets and their seams are in the 'gold' texture, not in geometry.
    for (const v of [-35, -23.5, -11.5, 11.5, 23.5, 35]) face(v, floor + 47 * C, 2.4 * C, 94 * C, 'temple', Math.abs(v) > 30 ? 0.4 : 0.75);
    for (const sd of [-1, 1]) face(sd * 17.5, floor + 47.5 * C, 9.6 * C, 91 * C);
    face(0, floor + 70 * C, 20.6 * C, 50 * C);
    // The opening, 20 cubits wide and 40 high, no doors (Middot 3:7; War 5.208), framed in gold; over it five beams,
    // each a cubit longer at both ends than the one below (Middot 3:7).
    for (const sd of [-1, 1]) face(sd * 10.75, floor + 20 * C, 1.5 * C, 40 * C, 'gold', 0.12);
    for (let k = 0; k < 5; k++) face(0, fy + (k + 0.5) * C, (22 + 2 * k) * C, C * 0.95, 'gold', 0.2 + k * 0.04);
    // Inside the porch little daylight reaches: its walls, ceiling and floor drawn in shade ('shade'), so the doorway
    // reads as deep from far off, with the vine's gold and the veil inside.
    {
      const e = 0.03, yA = floor + 0.01, yB = top - 13 * C - e;
      const wall2 = (a, c, ya, yb) => { const [ax, az] = T(a[0], a[1]), [cx, cz] = T(c[0], c[1]); b.wall('shade', ax, az, cx, cz, ya, ya, yb, yb, { tile: 6 }); b.wall('shade', cx, cz, ax, az, ya, ya, yb, yb, { tile: 6 }); };
      const ue = e / C;
      wall2([57 + ue, -45 + ue], [57 + ue, 45 - ue], yA, yB);                               // the house's front
      wall2([57 + ue, -45 + ue], [68 - ue, -45 + ue], yA, yB); wall2([57 + ue, 45 - ue], [68 - ue, 45 - ue], yA, yB);
      wall2([68 - ue, -45 + ue], [68 - ue, -10], yA, yB); wall2([68 - ue, 10], [68 - ue, 45 - ue], yA, yB); wall2([68 - ue, -10], [68 - ue, 10], fy, yB);
      b.floor('shade', [TR(57.05, 68, -44.9, 44.9)], floor + 0.012, { tile: 6 });
    }
    // A gilt cornice under the parapet.
    face(0, top - 3.6 * C, 100 * C, 1.2 * C, 'gold', 0.3);
    prism(b, 'temple', TR(57, 68, -45, 45), top - 13 * C, top - 3 * C, { tile: 12.84, topKey: 'roof' });   // porch roof (est. 10 cubits thick)
    b.floor('dark', [TR(57, 68, -45, 45)], top - 13 * C, { down: true });
    blocks.push(TR(-27, 57, -35, 35), TR(51, 57, -45, 45), TR(51, 73, -50, -45), TR(51, 73, 45, 50), TR(68, 73, -50, -10), TR(68, 73, 10, 50));
    // The parapet (3 cubits) and its row of golden spikes against the birds (Middot 4:6; War 5.224) as a gilt crest.
    prism(b, 'temple', TR(-27, 73, -50, 50), top - 3 * C, top - 3 * C + 0.01, { tile: 6, sides: false, topKey: 'roof' });
    for (const [u0, u1, v0, v1] of [[-27, 73, -50, -49], [-27, 73, 49, 50], [-27, -26, -50, 50], [72, 73, -50, 50]]) {
      prism(b, 'temple', TR(u0, u1, v0, v1), top - 3 * C, top, { tile: 3 });
      // The spikes: sharp gilt rods a cubit high along the top, set close (War 5.224), every 0.6 m (est.); a gilt
      // coping under them, so far off, where a rod is thinner than a pixel and is no longer drawn, the crest still reads.
      const L = Math.max(u1 - u0, v1 - v0) * C, n = Math.floor(L / 0.6);
      for (let k = 0; k <= n; k++) {
        const t = k / n, [sx, sz] = T(u1 - u0 > v1 - v0 ? u0 + (u1 - u0) * t : (u0 + u1) / 2, v1 - v0 > u1 - u0 ? v0 + (v1 - v0) * t : (v0 + v1) / 2);
        spikes.push(sx, top + C / 2, sz);
      }
      prism(b, 'gold', TR(u0, u1, v0, v1), top - 0.05, top + 0.12, { tile: 2 });
    }
    // The stone's coursing in relief: each block's face a boss standing 5 cm proud within a drafted margin (as on the
    // Herodian stones of the Temple Mount's walls), courses 5 cubits high and blocks 12 to 30 cubits long, set in a
    // bond (War 5.224 gives stones of 45 x 5 x 6 cubits; lengths here est.). Drawn as their own mesh ('courses', the
    // same white stone), gone from 260 m off where the margins would be under a pixel; there the wall is plain.
    {
      const cr = seeded(19), M = 0.2, D = 0.05;
      const course = (u0, v0, u1, v1, y0, y1, n, skip = () => false) => {   // a wall face from (u0,v0) to (u1,v1), normal n = [nu, nv]
        const Lc = Math.hypot(u1 - u0, v1 - v0), H = 5 * C;
        for (let j = 0, y = y0; y < y1 - 0.5; j++, y += H) {
          const h = Math.min(H, y1 - y);
          for (let a = (j % 2 ? -cr() * 10 : 0); a < Lc;) {
            const len = 12 + cr() * 18, a0 = Math.max(0, a), a1 = Math.min(Lc, a + len); a += len;
            if ((a1 - a0) * C < 2 * M + 0.4 || h < 2 * M + 0.3) continue;
            const t = (a0 + a1) / 2 / Lc, uc = u0 + (u1 - u0) * t, vc = v0 + (v1 - v0) * t;
            if (skip(uc, vc, y + h / 2)) continue;
            const [px, pz] = T(uc + n[0] * D / 2 / C, vc + n[1] * D / 2 / C), along = (a1 - a0) * C - 2 * M;
            if (n[0]) b.box('courses', px, y + h / 2, pz, D, h - 2 * M, along, TYAW, { tile: 6 });
            else b.box('courses', px, y + h / 2, pz, along, h - 2 * M, D, TYAW, { tile: 6 });
          }
        }
      };
      const yTop = top - 3 * C;
      // The porch front, where it is stone: the shoulders, outside the gold and the pilasters.
      const gilt = (u, v, y) => Math.abs(v) < 24.9 || Math.abs(Math.abs(v) - 35) < 1.8;
      course(73, -50, 73, 50, floor, yTop, [1, 0], (u, v, y) => gilt(u, v, y));
      course(73, -50, 73, 50, S0 - 0.2, floor, [1, 0], (u, v) => Math.abs(v) < 31);   // the foundation either side of the steps
      for (const sd of [-1, 1]) {
        course(51, sd * 50, 73, sd * 50, S0 - 0.2, yTop, [0, sd]);                         // the porch's ends
        course(-27, sd * 35, 51, sd * 35, S0 - 0.2, yTop, [0, sd]);                        // the house's sides
        course(51, sd * 35, 51, sd * 50, S0 - 0.2, yTop, [-1, 0]);                          // the shoulders' backs
      }
      course(-27, -35, -27, 35, S0 - 0.2, yTop, [-1, 0]);                                  // the back
    }
    // Inside the porch: the Hekhal's doorway, 10 x 20 cubits (Middot 4:1), gilded doors folded back, the golden vine
    // above it (Middot 3:8; War 5.210), and the veil hung before it (War 5.212-214).
    for (const sd of [-1, 1]) { const [gx, gz] = T(57.15, sd * 7.5); b.box('gold', gx, floor + 10 * C, gz, 0.3, 20 * C, 5 * C, TYAW, { tile: 2 }); }
    const [dx, dz] = T(57.02, 0);
    b.box('dark', dx, floor + 10 * C, dz, 0.04, 20 * C, 10 * C, TYAW, { top: false });
    // The golden vine over the doorway, trained along its beam (Middot 3:8), "clusters of grapes hanging from it as tall
    // as a man" (War 5.210): a stem winding along a gilt beam, its shoots and leaves, and grape clusters 1.6 m long.
    const [vx, vz] = T(57.3, 0);
    b.box('gold', vx, floor + 23.6 * C, vz, 0.3, 0.6 * C, 22 * C, TYAW, { tile: 1 });
    const vr = seeded(77);
    for (let k = 0; k < 44; k++) {
      const v = -11 + k * 0.5, yv = floor + 22.6 * C + Math.sin(k * 0.55) * 0.45, [gx, gz] = T(57.75, v);
      b.box('gold', gx, yv, gz, 0.3, 0.3, 0.5 * C + 0.05, TYAW, { tile: 1 });                          // the stem
      if (k % 2 === 0) { const [lx, lz] = T(57.9 + vr() * 0.3, v + (vr() - 0.5) * 0.6); b.box('gold', lx, yv + (vr() - 0.3) * 0.9, lz, 0.08, 0.55, 0.6, TYAW + (vr() - 0.5) * 0.8, { tile: 1 }); }
      if (k % 5 === 2) { const [cx, cz] = T(57.95, v); b.cylinder('gold', cx, yv - 1.75, cz, 0.05, 0.36, 1.6, { seg: 8 }); b.cylinder('gold', cx, yv - 0.2, cz, 0.36, 0.12, 0.25, { seg: 8 }); }
    }
  }
  {
    const sp = MeshBuilder.CreateCylinder('spikes', { diameterTop: 0.008, diameterBottom: 0.09, height: C, tessellation: 4 }, scene);
    sp.material = mats.gold; sp.isPickable = false;
    const M = new Float32Array((spikes.length / 3) * 16);
    for (let k = 0; k < spikes.length / 3; k++) Matrix.Translation(spikes[k * 3], spikes[k * 3 + 1], spikes[k * 3 + 2]).copyToArray(M, k * 16);
    sp.thinInstanceSetBuffer('matrix', M, 16, true); sp.thinInstanceRefreshBoundingInfo(false);
    sp.addLODLevel(160, null);
  }
  const veil = makeVeil(scene, T(57.9, 0), floor);
  // Walking: the floors are painted above; now the walls come out of them, then the passages go back through.
  for (const r of blocks) grid.block([r]);
  for (const a of later) { if (a[0] === 'disc') grid.blockDisc(a[1], a[2], a[3]); else grid.paint(...a); }
  grid.paint([TR(57, 68, -45, 45)], floor, 5);
  grid.paint([TR(68, 73.5, -10, 10)], floor, 5);
  return { stelae, veil, wallTop, top, floorSanct: floor };
}

const tinv = (x, z) => [(x * AX[0] + z * AX[1]) / C, (x * AN[0] + z * AN[1]) / C];

/** The Babylonian curtain before the Hekhal's doors: blue, scarlet, linen and purple, embroidered with the heavens. */
function makeVeil(scene, [x, z], floor) {
  const t = new DynamicTexture('veil', { width: 512, height: 1024 }, scene, true);
  const g = t.getContext();
  const bands = ['#2b3d7a', '#9b2230', '#e8e0cc', '#5a2a63'];
  for (let k = 0; k < 16; k++) { g.fillStyle = bands[k % 4]; g.fillRect(0, k * 64, 512, 64); }
  let s = 9; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.globalAlpha = 0.35;
  for (let k = 0; k < 600; k++) { g.fillStyle = r() < 0.5 ? '#f3e3b0' : '#c9d4ff'; const q = 2 + r() * 5; g.fillRect(r() * 512, r() * 1024, q, q); }
  t.update(true); t.anisotropicFilteringLevel = 8;
  const m = new StandardMaterial('veil', scene); m.diffuseTexture = t; m.specularColor = Color3.Black(); m.backFaceCulling = false;
  const p = MeshBuilder.CreatePlane('veil', { width: 10 * C, height: 20 * C }, scene);
  p.position.set(x, floor + 10 * C, z); p.rotation.y = TYAW + Math.PI / 2; p.material = m; p.isPickable = false;
  return p;
}
