// Golgotha and the tomb, outside the Second Wall in a disused quarry (the Church of the Holy Sepulchre today; Corbo,
// Broshi and Barkay, Gibson and Taylor). The rock of Calvary stands about 12 m over the quarry's floor, its top about
// 1.7 x 3.7 m; the tomb is about 40 m to its west-north-west, cut into the quarry's west face, opening east, its
// bench on the north (Biddle 1999). Its shape is that of the region's rolling-stone tombs (Kloner 1999): an open
// forecourt, a low door with a disc-shaped stone in a channel, one chamber with a bench. Garden plots in the quarry:
// Stasolla's excavations under the church (2025) found olive and vine cultivation there.
import { Color3, Mesh, MeshBuilder, StandardMaterial, VertexData } from '@babylonjs/core';
import { PLACES } from './site.js';
import { prism, rect, ccw, inside } from './shapes.js';
import { seeded } from './builder.js';

// The door low and narrow, about 0.7 x 0.88 m, so one stoops to look in (John 20:5; Kloner 1999 on the entrances of
// rolling-stone tombs); the stone 1.4 m across; the bench in an arcosolium, an arched recess, along the north wall.
export const TOMB = { size: [2.8, 2.8], height: 2.0, door: [0.7, 0.88], stone: 0.7, bench: [2.2, 0.75, 0.6], arch: 0.8 };

export function buildGolgotha(b, scene, mats, grid, ground) {
  const rnd = seeded(33);
  // ---------------------------------------------------------------- the rock of Calvary
  const [gx, gz] = PLACES.golgotha, base = ground(gx, gz) - 1.2, summit = 756.0;
  const rings = [[base, 6.2, 3.6], [base + 3, 5.0, 3.0], [summit - 4, 3.6, 2.4], [summit - 1.2, 2.4, 1.4], [summit, 1.85, 0.85]];
  const N = 14, yaw = 0.35, pos = [], idx = [];
  rings.forEach(([y, a, c], j) => {
    for (let k = 0; k < N; k++) {
      const t = (k / N) * Math.PI * 2, wob = j < rings.length - 1 ? 1 + (rnd() - 0.5) * 0.22 : 1;
      const lx = Math.cos(t) * a * wob, lz = Math.sin(t) * c * wob;
      pos.push([gx + lx * Math.cos(yaw) + lz * Math.sin(yaw), y + (j ? (rnd() - 0.5) * 0.5 : 0), gz - lx * Math.sin(yaw) + lz * Math.cos(yaw)]);
    }
  });
  for (let j = 0; j + 1 < rings.length; j++) for (let k = 0; k < N; k++) {
    const a = j * N + k, c = j * N + ((k + 1) % N), d = a + N, e = c + N;
    idx.push(a, c, e, a, e, d);
  }
  const top = pos.length; pos.push([gx, summit + 0.15, gz]);
  for (let k = 0; k < N; k++) idx.push(top, (rings.length - 1) * N + k, (rings.length - 1) * N + ((k + 1) % N));
  b.raw('rock', pos, idx, { uv: pos.map(([x, y, z]) => [(x + z) / 3, y / 3]) });
  grid.blockDisc(gx, gz, 6.6, 14);
  // Three upright posts, empty (the crossbeams went with the bodies): est. 2.6 m, 0.2 m square, along the summit.
  const posts = [];
  for (const s of [-1.25, 0, 1.25]) {
    const x = gx + Math.cos(yaw) * s, z = gz - Math.sin(yaw) * s;
    b.box('wood', x, summit + 1.2, z, 0.2, 2.8, 0.2, yaw + 0.1 * s, { tile: 1 });
    posts.push([x, z]);
  }

  // ---------------------------------------------------------------- the tomb
  // The chamber's middle is the Edicule's; the forecourt and the door are east of it.
  const [ex, ez] = PLACES.edicule, [w, d] = TOMB.size, H = TOMB.height, [dw, dh] = TOMB.door;
  const O = [ex + w / 2 + 0.6, ez];        // the middle of the doorway on the outer face
  const floor = ground(O[0] + 5, O[1]) + 0.15, rockTop = floor + 4.2;
  const R = (x0, x1, z0, z1) => ccw([[O[0] + x0, O[1] + z0], [O[0] + x1, O[1] + z0], [O[0] + x1, O[1] + z1], [O[0] + x0, O[1] + z1]]);
  const low = (x, z) => Math.min(floor, ground(x, z)) - 1.5;
  const rockUp = (x, z) => Math.max(rockTop, ground(x, z) + 0.5);
  // The quarry face: rock either side of the forecourt, and behind and over the chamber, all of it hewn ('quarry':
  // the claw and chisel marks of the Herodian quarries). North of the chamber the rock reaches back far enough to hold
  // the arcosolium.
  const fx = 3.4, fz = 1.75, cw = w / 2, [bl, bd, bh] = TOMB.bench, ah = TOMB.arch, back = cw + bd + 0.3;
  prism(b, 'quarry', R(-18, fx, -22, -fz), low, (x, z) => rockUp(x, z) - Math.abs(z - O[1]) * 0.04, { tile: 3, seg: 4 });
  prism(b, 'quarry', R(-18, -w - 0.6, fz, 22), low, (x, z) => rockUp(x, z) - Math.abs(z - O[1]) * 0.04, { tile: 3, seg: 4 });
  prism(b, 'quarry', R(-w - 0.6, fx, back, 22), low, (x, z) => rockUp(x, z) - Math.abs(z - O[1]) * 0.04, { tile: 3, seg: 4 });
  prism(b, 'quarry', R(0, fx, fz, back), low, rockTop, { tile: 3 });
  prism(b, 'quarry', R(-w - 0.6, 0, -fz, -cw), low, rockTop, { tile: 3 });                                  // the chamber's south side
  // The north side, cut round the arcosolium: the rock either end, under the bench (whose top it is) and above the arch.
  const ax0 = -0.6 - 0.15 - bl, ax1 = -0.6 - 0.15, am = (ax0 + ax1) / 2, aw = (ax1 - ax0) / 2, bTop = floor + bh;
  prism(b, 'quarry', R(-w - 0.6, ax0, cw, back), low, rockTop, { tile: 3 });
  prism(b, 'quarry', R(ax1, 0, cw, back), low, rockTop, { tile: 3 });
  prism(b, 'quarry', R(ax0, ax1, cw, cw + bd), low, bTop, { tile: 2 });
  prism(b, 'quarry', R(ax0, ax1, cw + bd, back), low, rockTop, { tile: 3 });
  prism(b, 'quarry', R(ax0, ax1, cw, cw + bd), bTop + ah - 0.04, rockTop, { tile: 3, top: false });
  prism(b, 'quarry', R(-18, -w - 0.6, -fz, fz), low, (x, z) => Math.max(rockTop, rockUp(x, z) - 0.3), { tile: 3 });                                    // behind the chamber
  prism(b, 'quarry', R(-w - 0.6, 0, -cw, cw), floor + H, rockTop, { tile: 3 });                                    // over it
  // The front wall, 0.6 m of rock, with the low door.
  prism(b, 'quarry', R(-0.6, 0, -cw, -dw / 2), floor - 0.2, floor + H, { tile: 3, top: false });
  prism(b, 'quarry', R(-0.6, 0, dw / 2, cw), floor - 0.2, floor + H, { tile: 3, top: false });
  prism(b, 'quarry', R(-0.6, 0, -dw / 2, dw / 2), floor + dh, floor + H, { tile: 3, top: false });
  b.floor('quarry', [R(-0.6, 0, -dw / 2, dw / 2)], floor + dh, { tile: 3, down: true });
  b.floor('quarry', [R(-0.6, 0, -dw / 2, dw / 2)], floor, { tile: 3 });
  // Inside, a skin of its own ('tombIn') 1 cm in from the rock: lit only by what comes in at the door.
  {
    const e = 0.01, X0 = O[0] - w - 0.6 + e, X1 = O[0] - 0.6 - e, Z0 = O[1] - cw + e, Z1 = O[1] + cw - e, y0 = floor + 0.005, y1 = floor + H - e;
    // Each face both ways (the back one is against the rock and never seen), so no winding can hide it.
    const wall = (ax, az, bx, bz, ya, yb) => { b.wall('tombIn', ax, az, bx, bz, ya, ya, yb, yb, { tile: 2 }); b.wall('tombIn', bx, bz, ax, az, ya, ya, yb, yb, { tile: 2 }); };
    // Quads both ways too, the second pushed 1.5 cm back by `off` so the two never fight.
    const quad = (p, q, r, t, uv, off) => { b.quad('tombIn', p, q, r, t, uv); const o = (v) => off(v); b.quad('tombIn', o(t), o(r), o(q), o(p), [...uv].reverse()); };
    b.floor('tombIn', [ccw([[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]])], y0, { tile: 2 });
    b.floor('tombIn', [ccw([[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]])], y1, { tile: 2, down: true });
    wall(X0, Z1, X0, Z0, y0, y1);                                                   // the back (west), facing east
    wall(X0, Z0, X1, Z0, y0, y1);                                                   // south, facing north
    // The inside of the front wall, with the door.
    const dz0 = O[1] - dw / 2, dz1 = O[1] + dw / 2;
    wall(X1, Z0, X1, dz0, y0, y1); wall(X1, dz1, X1, Z1, y0, y1); wall(X1, dz0, X1, dz1, floor + dh, y1);
    // North: the wall either side of the recess, its bench front, and over the arch; the arch's face in steps.
    const xa = O[0] + ax0, xb = O[0] + ax1;
    wall(X1, Z1, xb, Z1, y0, y1); wall(xa, Z1, X0, Z1, y0, y1);
    wall(xb, Z1, xa, Z1, y0, bTop);
    wall(xb, Z1, xa, Z1, bTop + ah, y1);
    const N = 14, arc = Array.from({ length: N + 1 }, (_, k) => { const a = (k / N) * Math.PI; return [O[0] + am + Math.cos(a) * aw, bTop - 0.03 + Math.sin(a) * (ah + 0.03)]; });
    const out = ([x, y, z]) => [O[0] + am + (x - O[0] - am) * 1.015, bTop + (y - bTop) * 1.02, z], back = (v) => v;
    for (let k = 0; k < N; k++) {
      const [xp, yp] = arc[k], [xq, yq] = arc[k + 1];
      quad([xp, yp, Z1], [xq, yq, Z1], [xq, bTop + ah, Z1], [xp, bTop + ah, Z1], [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], back);   // the spandrels
      // The vault, from the wall's face back into the rock, and its back wall.
      const zb = O[1] + cw + bd;
      quad([xq, yq, Z1], [xp, yp, Z1], [xp, yp, zb + 0.02], [xq, yq, zb + 0.02], [[0, 0], [0.4, 0], [0.4, 0.3], [0, 0.3]], out);
      b.raw('tombIn', [[O[0] + am, bTop, zb - e], [xp, yp, zb - e], [xq, yq, zb - e]], [0, 2, 1], { uv: [[0, 0], [0.5, 0.5], [0.6, 0.5]] });
      b.raw('tombIn', [[O[0] + am, bTop, zb - e], [xp, yp, zb - e], [xq, yq, zb - e]], [0, 1, 2], { uv: [[0, 0], [0.5, 0.5], [0.6, 0.5]] });
    }
    b.floor('tombIn', [ccw([[xa - 0.02, Z1], [xb + 0.02, Z1], [xb + 0.02, O[1] + cw + bd], [xa - 0.02, O[1] + cw + bd]])], bTop + 0.005, { tile: 1 });
  }
  // Floors: the chamber, the forecourt; in front of the door, the channel the stone runs in, 0.5 m wide and 0.12 deep,
  // with a low kerb on its outer side where the stone stands rolled back (Kloner 1999: the tombs of Herod's family and
  // the "Tomb of the Kings" have the same).
  b.floor('quarry', [R(-w - 0.6, -0.6, -cw, cw)], floor, { tile: 3 });
  prism(b, 'quarry', R(0.5, fx, -fz, fz), low, floor, { tile: 3 });
  prism(b, 'quarry', R(0, 0.5, -fz, fz), low, floor - 0.12, { tile: 2 });
  prism(b, 'quarry', R(0.5, 0.72, -fz, -dw / 2 - 0.25), floor, floor + 0.42, { tile: 2 });
  // Steps cut in the quarry face either side, the benches left where blocks were taken out (as in the quarry under the
  // church, Corbo 1981-82; est. heights).
  for (const s of [-1, 1]) for (let k = 1; k <= 2; k++) {
    const zr = s > 0 ? [2.4, 22] : [-22, -2.4];
    prism(b, 'quarry', R(fx + (k - 1) * 1.1, fx + k * 1.1, ...zr), low, (x, z) => Math.max(ground(x, z) + 0.2, rockUp(x, z) - Math.abs(z - O[1]) * 0.04 - k * 1.35), { tile: 3, seg: 4 });
  }
  // Steps down from the forecourt to the garden (est.).
  const gy = ground(O[0] + fx + 2, O[1]);
  if (floor - gy > 0.25) {
    const n = Math.ceil((floor - gy) / 0.2);
    for (let k = 0; k < n; k++) prism(b, 'quarry', R(fx + k * 0.35, fx + (k + 1) * 0.35, -1.2, 1.2), low, floor - ((k + 1) * (floor - gy)) / (n + 1), { tile: 3 });
  }
  // The rolling stone, rolled back to the south in its channel.
  const stone = { x: O[0] + 0.25, y: floor - 0.12 + TOMB.stone, z: O[1] - dw / 2 - TOMB.stone - 0.02 };
  disc(b, 'quarry', stone.x, stone.y, stone.z, TOMB.stone, 0.28);

  // Walking: the forecourt, the doorway, the chamber; the bench and the stone are solid.
  grid.paint([R(-w - 0.5, fx + 0.2, -cw + 0.1, cw - 0.1), R(0, fx + 0.2, -fz + 0.15, fz - 0.15)], floor, 5);
  grid.block([R(-0.6, 0, -cw, -dw / 2 + 0.05), R(-0.6, 0, dw / 2 - 0.05, cw)]);
  grid.blockDisc(stone.x, stone.z, 0.4);
  grid.block([R(-18, fx, fz, 22), R(-18, fx, -22, -fz), R(-18, -w - 0.6, -fz, fz), R(0.5, 0.72, -fz, -dw / 2 - 0.25), R(fx, fx + 2.2, 2.4, 22), R(fx, fx + 2.2, -22, -2.4)]);
  if (floor - gy > 0.25) {
    const n = Math.ceil((floor - gy) / 0.2), L = (n + 0.5) * 0.35;
    grid.paint([R(fx, fx + L, -1.1, 1.1)], (x) => { const k = Math.min(n, Math.floor((x - O[0] - fx) / 0.35) + 1); return floor - (k * (floor - gy)) / (n + 1); }, 5);
  }

  // ---------------------------------------------------------------- the garden
  // Small terraced plots with dry-stone edges between the rock and the tomb (layout est.), olive trees and vines.
  const plots = [];
  for (const [px, pz, a, c] of [[gx - 14, gz + 14, 9, 7], [gx - 15, gz - 2, 8, 9], [gx - 8, gz + 26, 10, 7], [gx - 26, gz - 10, 9, 8]]) {
    const r = rect(px, pz, a, c, 0.1);
    if (r.some(([x, z]) => Math.hypot(x - O[0], z - O[1]) < 6)) continue;
    for (let k = 0; k < 4; k++) {
      const [ax, az] = r[k], [bx, bz] = r[(k + 1) % 4], m = [(ax + bx) / 2, (az + bz) / 2], L = Math.hypot(bx - ax, bz - az);
      if (k === 2) continue;   // a way in
      b.box('rubble', m[0], ground(...m) + 0.15, m[1], L, 0.6, 0.45, Math.atan2(-(bz - az), bx - ax), { tile: 2 });
    }
    b.floor('soil', [r], (x, z) => ground(x, z) + 0.08, { tile: 3 });
    plots.push(r);
  }
  // Vines along the plots: low stocks on the ground (est.), as dark gnarled stumps.
  for (const r of plots) {
    for (let k = 0; k < 10; k++) {
      const t = rnd(), s = rnd(), [ax, az] = r[0], [bx, bz] = r[1], [dx, dz] = r[3];
      const x = ax + (bx - ax) * (0.1 + t * 0.8) + (dx - ax) * (0.15 + s * 0.7), z = az + (bz - az) * (0.1 + t * 0.8) + (dz - az) * (0.15 + s * 0.7);
      b.cylinder('wood', x, ground(x, z), z, 0.06, 0.04, 0.8 + rnd() * 0.3, { seg: 5 });
    }
  }
  const oliveSpots = [[gx - 20, gz + 4], [gx - 6, gz + 18], [gx - 30, gz + 18], [gx - 22, gz - 18]];
  return {
    tomb: { O, floor, door: [O[0], O[1]], cap: (x, z) => (x > O[0] - 17 && x < O[0] + fx + 1 && Math.abs(z - O[1]) < 16 ? floor - 1.4 : Infinity), inside: [O[0] - 0.6 - w / 2, O[1]], benchTop: floor + bh, bench: { x0: O[0] + ax0, x1: O[0] + ax1, z: O[1] + cw + bd / 2 }, stone },
    rock: { x: gx, z: gz, summit, posts }, oliveSpots, plots,
    keepOut: (x, z) => Math.hypot(x - gx, z - gz) < 10 || (x > O[0] - 20 && x < O[0] + 12 && Math.abs(z - O[1]) < 24) || plots.some((r) => inside(x, z, r)),
  };
}

/** An upright stone disc facing east and west (its axis along x), `t` thick. */
function disc(b, key, cx, cy, cz, r, t) {
  const N = 28, ring = (x) => Array.from({ length: N }, (_, k) => { const a = (k / N) * Math.PI * 2; return [x, cy + Math.cos(a) * r, cz + Math.sin(a) * r]; });
  const front = ring(cx + t / 2), back = ring(cx - t / 2);
  // Each face both ways round (one of them is inside the stone and never seen), so its winding can't hide it.
  for (const face of [front, back]) for (const sign of [1, -1]) {
    const pos = [[face[0][0], cy, cz], ...face], idx = [];
    for (let k = 0; k < N; k++) sign > 0 ? idx.push(0, 1 + k, 1 + ((k + 1) % N)) : idx.push(0, 1 + ((k + 1) % N), 1 + k);
    b.raw(key, pos, idx, { uv: pos.map(([, y, z]) => [z / 1.5, y / 1.5]) });
  }
  for (let k = 0; k < N; k++) {
    const j = (k + 1) % N;
    b.quad(key, front[k], front[j], back[j], back[k], [[0, 0], [0.1, 0], [0.1, 0.2], [0, 0.2]]);
  }
}
