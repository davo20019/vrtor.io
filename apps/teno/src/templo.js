// The sacred precinct: the Huei Teocalli (Templo Mayor) and the buildings round it, where they were found under
// today's streets; Moctezuma's palace and Axayacatl's, where the Spaniards were lodged.
//
// Templo Mayor, last stage (VI, about 1500, raised again in VII, 1502 to 1521, of which almost nothing survives):
//   base 84 x 77.2 m (López Luján 2001; taken here as 84 m north-south, the side the two stairs share);
//   about 30 m to the platform and about 45 m with the shrines (López Luján 2001; López Austin and López Luján
//   2017; 60 m in some accounts has no support); 113 steps (Tapia, Torquemada; Gómara "113 or 114");
//   four sloped bodies (Marquina's reconstruction); its east-west lines run at an azimuth of 95.6° to 95.9°
//   (Šprajc 2000), so it faces a little north of west. Huitzilopochtli's shrine is on the south with the sacrificial
//   stone at its door, Tlaloc's on the north with a chacmool (excavated in stage II).
// Estimates, not measurements: the width of the stairs, the heights of each body, the shrines' sizes and roofs, and
// the colours: Tlaloc's in blue and white and Huitzilopochtli's in red and white follow the codices (Durán; the
// Primeros Memoriales); how the last stage's body was painted is not known, and it is left white, as Díaz says the
// city's temples gleamed.
import { Builder } from './builder.js';
import { temple } from './causeway.js';
import { solidMaterial } from './shade.js';
import { GRID_TURN, grid } from './geo.js';

export const PLAZA = 1.5;            // the precinct's floor over the lake
export const PLATFORM = PLAZA + 1.2; // the temple's own platform
export const TOP = PLATFORM + 28.8;  // the top of the four bodies
/** The precinct's walls in city-grid metres from the temple's centre (López Austin and López Luján 2017: 360 x 340 m). */
export const PRECINCT = { u0: -240, u1: 120, v0: -170, v1: 170 };
/** The gates: south (the Iztapalapa causeway), west (Tlacopan), north (Tepeyac), east. */
export const GATES = { south: -127, west: 60, north: -127, east: 0 };

/** Palaces in city-grid metres: [u, v, width, depth, storeys]. */
export const PALACES = { moctezuma: [40, -275, 190, 170, 2], axayacatl: [-300, -40, 100, 90, 1] };

const STUCCO = '#e9e3d5', STAIR = '#dcd5c5', RISER = '#cbc3b1', ALFARDA = '#e2dbcb', FLOOR = '#bdb5a5';

export function buildPrecinct(scene) {
  const g = new Builder();
  const full = new Builder(), lite = new Builder();
  // Far off (past 1.5 km) the same buildings without their steps and merlons, which are then under a pixel.
  lite.lite = true;
  for (const b of [full, lite]) buildings(b, g, b === full);
  const mat = solidMaterial(scene, 'precinct', { detail: true });
  const mesh = full.build(scene, 'precinct', mat);
  mesh.addLODLevel(1500, lite.build(scene, 'precinct-far', mat));
  const floor = g.build(scene, 'precinct-floor', solidMaterial(scene, 'precinct-floor', { ground: true, detail: true }));
  return { mesh, floor };
}

function buildings(b, g, withFloor) {
  b.push(0, 0, 0, GRID_TURN);
  if (withFloor) g.push(0, 0, 0, GRID_TURN);
  // The plaza floor (on its own, drawn with exact depth) and the wall round it, with four gates.
  const { u0, u1, v0, v1 } = PRECINCT;
  if (withFloor) {
    g.floor(u0, v0, u1, v1, PLAZA, FLOOR, 8);
    g.box((u0 + u1) / 2, (v0 + v1) / 2, -1.5, PLAZA, u1 - u0, v1 - v0, '#a99f8c', { noTop: true, ao: [0.7, 0.9] });
  }
  const WH = PLAZA + 2.6, T = 1.6;
  const wall = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0), along = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    b.box((x0 + x1) / 2, (z0 + z1) / 2, PLAZA - 0.1, WH, along ? L : T, along ? T : L, '#e4ddcd', { ao: [0.75, 1] });
    // Stepped merlons along the top.
    for (let s = 1; s < (b.lite ? 0 : L); s += 2.2) {
      const x = along ? Math.min(x0, x1) + s : x0, z = along ? z0 : Math.min(z0, z1) + s;
      b.box(x, z, WH, WH + 0.7, along ? 1.1 : T, along ? T : 1.1, '#e4ddcd', { ao: [0.9, 1] });
    }
  };
  const gap = 12;
  wall(u0, v0, GATES.south - gap / 2, v0); wall(GATES.south + gap / 2, v0, u1, v0);
  wall(u0, v1, GATES.north - gap / 2, v1); wall(GATES.north + gap / 2, v1, u1, v1);
  wall(u0, v0, u0, GATES.west - gap / 2); wall(u0, GATES.west + gap / 2, u0, v1);
  wall(u1, v0, u1, GATES.east - gap / 2); wall(u1, GATES.east + gap / 2, u1, v1);

  templo(b);
  // Ehecatl-Quetzalcoatl, 184 m west at bearing 277°: a 34 m front facing east and an 18 m round body behind.
  ehecatl(b, -183, 8);
  // The Huei Tzompantli, 124 m west: a platform 35 x 12 m.
  tzompantli(b, -124, 3);
  // The ballcourt (teotlachco), about 50 x 34 m, south of Ehecatl's temple and lined up with Huitzilopochtli's shrine.
  ballcourt(b, -170, -48);
  // The calmecac, the priests' school (under the Centro Cultural de España): rooms round a patio.
  courtyard(b, -150, 75, 44, 34, 4.2, '#e5ddcc');
  // The temple of Tezcatlipoca, 140 m south (under the old Archbishop's palace).
  b.push(18, PLAZA, -128, -Math.PI / 2); temple(b, 0, 0, 30, 6, 0, { h: 2.6 }); b.pop();
  // The Cuauhxicalco, a round platform 16.4 m across at the foot of the temple's north stair.
  b.cylinder(-58, 30, PLAZA, PLAZA + 1.8, 8.2, 8.2, 28, '#ddd5c4', { top: '#d5cdbc' });
  // The Eagle House, just north of the temple.
  courtyard(b, 8, 92, 36, 24, 4.6, '#e2d9c6');
  // Smaller temples in the plaza (Sahagún counts 78 buildings in it; these stand for them).
  for (const [u, v, w, t, y] of [[-205, -120, 16, 4, 0], [-205, 130, 18, 5, 0], [70, 140, 14, 4, Math.PI], [80, -130, 15, 4, Math.PI], [-95, -140, 12, 3, Math.PI / 2], [-95, 145, 12, 3, -Math.PI / 2]]) {
    b.push(u, PLAZA, v, y - Math.PI / 2); temple(b, 0, 0, w, t, 0, { h: 1.5 }); b.pop();
  }
  b.pop(); if (withFloor) g.pop();
  // Moctezuma's palace (the Casas Nuevas, under the Palacio Nacional): two storeys round courtyards.
  palace(b, ...PALACES.moctezuma);
  // Axayacatl's palace (under the Monte de Piedad), where the Spaniards were lodged.
  palace(b, ...PALACES.axayacatl);
}

/** The Huei Teocalli in the current frame (x city-east, z city-north): in its own, x north, z west (the front). */
export function templo(b, y0 = PLAZA) {
  b.push(0, y0, 0, -Math.PI / 2);
  // The platform it stands on, reaching further west, where the stairs come down.
  b.box(0, 6, 0, 1.2, 92, 100, '#ddd6c6', { ao: [0.7, 1], top: FLOOR });
  // Four sloped bodies, each 7.2 m, set back 3 m on every side, sloping 1.5 m in.
  for (let k = 0; k < 4; k++) {
    const w = 84 - 9 * k, d = 77.2 - 9 * k, y = 1.2 + 7.2 * k;
    b.tier(0, 0, y, y + 7.2, w, d, w - 3, d - 3, k % 2 ? STUCCO : '#ece6d9', { ao: [0.72, 0.98], top: '#ddd6c6' });
    // A band at each body's top edge (the tablero's lip).
    b.tier(0, 0, y + 6.6, y + 7.2, w - 2.8, d - 2.8, w - 2.9, d - 2.9, '#f0ebe0', { ao: [0.9, 1], noTop: true });
  }
  const top = 1.2 + 28.8, topD = 77.2 - 27 - 3;
  // Two stairs side by side, 113 steps, from the platform to the top; a balustrade (alfarda) each side of each,
  // turning steep near the top (the dado).
  const run = 28, front = topD / 2 + run, SW = 22, AW = 2.4;
  for (const sx of [-1, 1]) {
    const cx = sx * (AW + SW / 2);
    b.stairs(cx, topD / 2 + run / 2, 1.2, top, SW, run, 113, STAIR, { riser: RISER });
    // The solid under the stair.
    b.extrudeX([[front, 1.2], [topD / 2, top], [topD / 2 - 2, top], [topD / 2 - 2, 1.2]], cx - SW / 2, cx + SW / 2, '#d5cebe', { ao: 0.8 });
  }
  const slope = (top - 1.2) / run;
  const zAt = (y) => front - (y - 1.2) / slope;
  const dadoY = top - 4.5;
  const alfarda = [[front + 1.4, 1.2], [front + 1.4, 2.8], [zAt(dadoY) + 1.0, dadoY + 1.4], [zAt(dadoY) + 1.0, top + 1.6], [topD / 2 - 1.0, top + 1.6], [topD / 2 - 3, 1.2]];
  for (const x of [-(2 * AW + SW), -AW, 0, 2 * AW + SW - AW]) b.extrudeX(alfarda, x, x + AW, ALFARDA, { ao: 0.95 });
  // Serpent heads at the foot of the balustrades.
  for (const x of [-(2 * AW + SW) + AW / 2, -AW / 2, AW / 2, 2 * AW + SW - AW / 2]) {
    b.box(x, front + 2.2, 1.2, 2.5, 1.9, 1.8, '#c8bfae', { ao: [0.7, 1], front: '#b9ad97' });
    b.box(x, front + 3.05, 1.35, 1.75, 1.5, 0.1, '#6a2a22', { ao: [0.5, 0.7], noTop: true, faces: [0, 0, 1, 0] });
  }
  // The top: two shrines, each facing west, with room in front of them.
  shrine(b, 12.5, -7, top, 'tlaloc');
  shrine(b, -12.5, -7, top, 'huitzilopochtli');
  // Huitzilopochtli's sacrificial stone (techcatl) at his door; Tlaloc's chacmool at his.
  b.box(-12.5, 6.2, top, top + 0.55, 0.85, 0.55, '#4a4640', { ao: [0.7, 1] });
  chacmool(b, 12.5, 6.6, top);
  b.pop();
}

/**
 * A shrine on the top, as the codices draw them (Florentine Codex Books 2 and 12, Durán, the Codex Ixtlilxochitl
 * and Marquina's reconstruction): a walled room with one wide doorway under a wooden lintel, a painted frieze, and a
 * tall roof crest in receding stages, each crowned with stepped merlons. Huitzilopochtli's in red with rows of
 * white skulls; Tlaloc's in white with blue bands and jade discs.
 */
function shrine(b, x, z, y, god) {
  const W = 16, D = 13, H = 6.5;
  const tl = god === 'tlaloc';
  const wall = tl ? '#eeeae1' : '#ece6db', band = tl ? '#2f6f9e' : '#a3312a', deep = tl ? '#244f78' : '#7e231e';
  b.push(x, y, z);
  b.box(0, 0, 0, 0.4, W + 2, D + 2, '#d9d1c1', { ao: [0.8, 1] });
  b.box(0, 0, 0.4, H, W, D, wall, { ao: [0.66, 1] });
  // The doorway: a deep opening, wooden jambs and lintel, a cotton curtain half drawn (Durán: hung with bells).
  b.box(0, D / 2 + 0.01, 0.4, 4.6, 4.2, 0.02, '#16120e', { ao: [0.3, 0.4], noTop: true, faces: [0, 0, 1, 0] });
  for (const sx of [-1, 1]) b.box(sx * 2.2, D / 2 + 0.08, 0.4, 4.7, 0.3, 0.18, '#5a4230', { ao: [0.7, 0.9] });
  b.box(0, D / 2 + 0.1, 4.6, 5.0, 5.0, 0.24, '#5a4230', { ao: [0.75, 0.95] });
  b.box(-1.2, D / 2 + 0.04, 1.8, 4.6, 1.7, 0.03, tl ? '#e6e0d2' : '#d9cdb4', { ao: [0.8, 1], noTop: true, faces: [0, 0, 1, 0] });
  // Painted wall: Tlaloc's vertical blue stripes; Huitzilopochtli's red panels.
  for (let k = 0; k < 7; k++) {
    const bx = -W / 2 + 0.9 + k * ((W - 1.8) / 6);
    if (Math.abs(bx) < 2.9) continue;
    b.box(bx, D / 2 + 0.03, 0.6, H - 0.7, 0.7, 0.05, band, { ao: [0.8, 1], noTop: true, faces: [0, 0, 1, 0] });
  }
  // The frieze round the top of the walls: a band of the god's colour with a row of studs in relief.
  b.box(0, 0, H - 0.9, H, W + 0.12, D + 0.12, band, { ao: [0.85, 1], noTop: true });
  for (let k = 0; k < 18; k++) {
    const fx = -W / 2 + 0.5 + k * ((W - 1) / 17);
    b.box(fx, D / 2 + 0.1, H - 0.68, H - 0.22, 0.34, 0.1, tl ? '#e9e4d8' : '#efe9dc', { ao: [0.85, 1] });
  }
  // The roof, then the crest in three receding stages.
  b.box(0, 0, H, H + 0.4, W + 1.0, D + 1.0, '#d9d1c1', { ao: [0.8, 1] });
  const stages = [[W - 0.8, D - 2.4, 2.4], [W - 2.6, D - 4.0, 2.2], [W - 4.6, D - 5.4, 1.9]];
  let y0 = H + 0.4;
  stages.forEach(([sw, sd, sh], i) => {
    const body = tl ? (i % 2 ? band : '#ebe7de') : (i % 2 ? '#ece6db' : band);
    b.tier(0, -0.6, y0, y0 + sh, sw, sd, sw - 0.3, sd - 0.3, body, { ao: [0.8, 1], top: '#ddd5c4' });
    // The front of each stage: Huitzilopochtli's rows of skulls in relief; Tlaloc's jade discs on a blue band.
    const fz = -0.6 + sd / 2 - 0.1;
    if (tl) {
      b.box(0, fz + 0.06, y0 + sh * 0.3, y0 + sh * 0.7, sw - 0.8, 0.06, band, { ao: [0.85, 1], noTop: true, faces: [0, 0, 1, 0] });
      const n = Math.floor(sw / 1.4);
      for (let k = 0; k < n; k++) { const dx = -sw / 2 + 0.7 + k * ((sw - 1.4) / Math.max(1, n - 1)); b.box(dx, fz + 0.12, y0 + sh * 0.36, y0 + sh * 0.64, 0.5, 0.08, '#2f8a6a', { ao: [0.85, 1] }); }
    } else {
      const n = Math.floor(sw / 0.62);
      for (let row = 0; row < 2; row++) for (let k = 0; k < n; k++) {
        const dx = -sw / 2 + 0.35 + k * ((sw - 0.7) / Math.max(1, n - 1)), yy = y0 + 0.35 + row * sh * 0.45;
        b.box(dx, fz + 0.1, yy, yy + 0.4, 0.34, 0.12, '#ece5d6', { ao: [0.85, 1] });
        b.box(dx - 0.08, fz + 0.17, yy + 0.2, yy + 0.3, 0.08, 0.01, '#3a2a22', { noTop: true, faces: [0, 0, 1, 0] });
        b.box(dx + 0.08, fz + 0.17, yy + 0.2, yy + 0.3, 0.08, 0.01, '#3a2a22', { noTop: true, faces: [0, 0, 1, 0] });
      }
    }
    // Stepped merlons along the stage's top edge, front and back.
    const m = Math.floor(sw / 1.1);
    for (const ez of [-0.6 - sd / 2 + 0.25, -0.6 + sd / 2 - 0.25]) for (let k = 0; k < m; k++) {
      const mx = -sw / 2 + 0.55 + k * ((sw - 1.1) / Math.max(1, m - 1)), top = y0 + sh;
      const mc = tl ? '#f0ece4' : (i % 2 ? '#efe9dc' : '#f0ebe1');
      b.box(mx, ez, top, top + 0.35, 0.7, 0.3, mc, { ao: [0.85, 1] });
      b.box(mx, ez, top + 0.35, top + 0.65, 0.4, 0.3, mc, { ao: [0.9, 1] });
      b.box(mx, ez, top + 0.65, top + 0.85, 0.16, 0.3, mc, { ao: [0.95, 1] });
    }
    y0 += sh;
  });
  b.pop();
}

function chacmool(b, x, z, y) {
  b.push(x, y, z, Math.PI / 2);
  b.box(0, 0, 0, 0.45, 1.3, 0.6, '#8a8174', { ao: [0.7, 1] });
  b.box(-0.45, 0, 0.45, 0.95, 0.4, 0.5, '#8a8174', { ao: [0.7, 1] });
  b.box(0.15, 0, 0.45, 0.6, 0.4, 0.45, '#a84a2c', { ao: [0.7, 1] });
  b.pop();
}

function ehecatl(b, u, v) {
  b.push(u, PLAZA, v, Math.PI / 2); // faces east
  // The front body, 34 m wide, and the round body behind it, 18 m across.
  b.tier(0, 4, 0, 7, 34, 14, 31, 11, STUCCO, { ao: [0.75, 1] });
  b.cylinder(0, -7, 0, 7, 9, 8.2, 28, STUCCO, { ao: [0.75, 1], top: '#ddd6c6' });
  b.stairs(0, 15, 0, 7, 10, 8, 26, STAIR, { riser: RISER });
  // The round shrine with its conical thatch.
  b.cylinder(0, -7, 7, 11.5, 4.2, 4.2, 24, '#e8e1d2', { ao: [0.75, 1], noTop: true });
  b.cylinder(0, -7, 11.5, 16, 5.0, 0.3, 24, '#8a7550', { ao: [0.8, 1], noTop: true });
  b.box(0, -2.9, 7, 10, 2.4, 0.05, '#1c1814', { noTop: true, faces: [0, 0, 1, 0], ao: [0.3, 0.4] });
  b.pop();
}

function tzompantli(b, u, v) {
  b.push(u, PLAZA, v);
  b.box(0, 0, 0, 0.6, 12, 35, '#d9d1c0', { ao: [0.75, 1] });
  // Racks: posts and five rows of poles, each pole threaded with skulls (stage VI, 1486 to 1502).
  for (const x of [-3, 3]) for (let z = -16; z <= 16; z += 2.5) b.box(x, z, 0.6, 5.2, 0.22, 0.22, '#4b3a2a', { ao: [0.7, 1] });
  for (let z = -16; z < 16; z += 2.5) for (let r = 0; r < 5; r++) {
    const y = 1.3 + r * 0.8;
    b.box(0, z + 1.25, y, y + 0.06, 6, 0.06, '#5a4632', { ao: [0.8, 1] });
    for (let k = 0; k < 10; k++) b.box(-2.7 + k * 0.6, z + 1.25, y - 0.18, y + 0.02, 0.16, 0.18, '#d8d0bf', { ao: [0.6, 0.9] });
  }
  b.pop();
}

function ballcourt(b, u, v) {
  b.push(u, PLAZA, v, Math.PI / 2);
  // I-shaped: a long alley between sloping walls, end zones across it.
  for (const sx of [-1, 1]) {
    b.tier(sx * 7.5, 0, 0, 4, 7, 34, 5, 34, STUCCO, { ao: [0.7, 1] });
    b.cylinder(sx * 4.2, 0, 2.6, 3.2, 0.5, 0.5, 12, '#bdb3a1');
  }
  for (const sz of [-1, 1]) b.box(0, sz * 20, 0, 3.2, 24, 6, STUCCO, { ao: [0.7, 1] });
  b.pop();
}

/** Rooms round a patio: a low building of `h` m, w x d. */
function courtyard(b, u, v, w, d, h, col) {
  b.push(u, PLAZA, v);
  const t = 6;
  b.box(0, (d - t) / 2, 0, h, w, t, col, { ao: [0.7, 1] });
  b.box(0, -(d - t) / 2, 0, h, w, t, col, { ao: [0.7, 1] });
  b.box((w - t) / 2, 0, 0, h, t, d - 2 * t, col, { ao: [0.7, 1] });
  b.box(-(w - t) / 2, 0, 0, h, t, d - 2 * t, col, { ao: [0.7, 1] });
  b.box(0, 0, h, h + 0.4, w + 0.4, d + 0.4, '#d6cdb9', { ao: [0.9, 1], noTop: false, faces: [1, 1, 1, 1] });
  b.pop();
}

/** A palace at city-grid (u, v): wings of rooms round courtyards, `storeys` high, white with a red band at the top. */
function palace(b, u, v, w, d, storeys) {
  const [x, z] = grid(u, v);
  b.push(x, PLAZA - 0.3, z, GRID_TURN);
  const h = 4.2 * storeys, t = 12, col = '#e6dfcf';
  const nx = Math.max(1, Math.round(w / 60)), nz = Math.max(1, Math.round(d / 60));
  // Outer wings.
  b.box(0, d / 2 - t / 2, 0, h, w, t, col, { ao: [0.7, 1] });
  b.box(0, -d / 2 + t / 2, 0, h, w, t, col, { ao: [0.7, 1] });
  b.box(w / 2 - t / 2, 0, 0, h, t, d - 2 * t, col, { ao: [0.7, 1] });
  b.box(-w / 2 + t / 2, 0, 0, h, t, d - 2 * t, col, { ao: [0.7, 1] });
  // Inner wings between the courtyards.
  for (let i = 1; i < nx; i++) b.box(-w / 2 + (w * i) / nx, 0, 0, h, t * 0.8, d - 2 * t, col, { ao: [0.7, 1] });
  for (let j = 1; j < nz; j++) b.box(0, -d / 2 + (d * j) / nz, 0, h * (storeys > 1 ? 0.5 : 1), w - 2 * t, t * 0.8, col, { ao: [0.7, 1] });
  // The red band along the roof's edge, a parapet with a coping above it.
  b.box(0, 0, h - 0.5, h - 0.1, w + 0.05, d + 0.05, '#9b3b2d', { noTop: true, ao: [0.9, 1] });
  for (const [cx, cz, ww, dd] of [[0, d / 2 - 0.2, w, 0.4], [0, -d / 2 + 0.2, w, 0.4], [w / 2 - 0.2, 0, 0.4, d], [-w / 2 + 0.2, 0, 0.4, d]]) b.box(cx, cz, h, h + 0.7, ww, dd, col, { ao: [0.85, 1] });
  // Each courtyard: a polished stucco floor, a colonnade of square piers on all four sides under a flat beamed roof
  // ("great courts... with rooms all round, and colonnades": Cortés and the Anonymous Conqueror), a tree or two.
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x0 = -w / 2 + (w * i) / nx + (i ? t * 0.4 : t), x1 = -w / 2 + (w * (i + 1)) / nx - (i < nx - 1 ? t * 0.4 : t);
    const z0 = -d / 2 + (d * j) / nz + (j ? t * 0.4 : t), z1 = -d / 2 + (d * (j + 1)) / nz - (j < nz - 1 ? t * 0.4 : t);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, pw = x1 - x0, pd = z1 - z0, P = 3.2, ph = 3.4;
    b.floor(x0, z0, x1, z1, 0.03, '#ddd4c2', 12);
    // The portico roof: a ring 3.2 m deep, the open court in the middle left open.
    for (const [rx, rz, rw, rd] of [[cx, z0 + P / 2, pw, P], [cx, z1 - P / 2, pw, P], [x0 + P / 2, cz, P, pd - 2 * P], [x1 - P / 2, cz, P, pd - 2 * P]]) {
      b.box(rx, rz, ph, ph + 0.45, rw, rd, '#e2dacb', { ao: [0.6, 1] });
    }
    if (b.lite) continue;
    for (let x = x0 + P; x <= x1 - P + 0.01; x += P) for (const z of [z0 + P, z1 - P]) b.box(x, z, 0, ph, 0.55, 0.55, col, { ao: [0.55, 1] });
    for (let z = z0 + 2 * P; z <= z1 - 2 * P + 0.01; z += P) for (const x of [x0 + P, x1 - P]) b.box(x, z, 0, ph, 0.55, 0.55, col, { ao: [0.55, 1] });
    // The painted band under the portico's eave.
    for (const [rx, rz, rw, rd] of [[cx, z0 + P, pw - 2 * P, 0.06], [cx, z1 - P, pw - 2 * P, 0.06], [x0 + P, cz, 0.06, pd - 2 * P], [x1 - P, cz, 0.06, pd - 2 * P]]) b.box(rx, rz, ph, ph + 0.45, rw + 0.6, rd + 0.6, '#9b3b2d', { noTop: true, ao: [0.8, 1] });
    // Doorways in the back walls of the portico.
    for (let x = x0 + P * 1.5; x < x1 - P; x += P * 3) for (const [z, f] of [[z0 + 0.01, [0, 0, 1, 0]], [z1 - 0.01, [1, 0, 0, 0]]]) b.box(x, z, 0, 2.4, 1.5, 0.02, '#1f1a15', { noTop: true, faces: f, ao: [0.3, 0.4] });
  }
  // Doorways along the long sides (Durán: twenty entrances to the Casas Nuevas).
  for (let k = 0; k < Math.round(w / 12); k++) {
    const px = -w / 2 + 6 + k * 12;
    b.box(px, -d / 2 - 0.01, 0, 2.6, 1.8, 0.02, '#1f1a15', { noTop: true, faces: [1, 0, 0, 0], ao: [0.3, 0.4] });
    b.box(px, d / 2 + 0.01, 0, 2.6, 1.8, 0.02, '#1f1a15', { noTop: true, faces: [0, 0, 1, 0], ao: [0.3, 0.4] });
  }
  b.pop();
}
