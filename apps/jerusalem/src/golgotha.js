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

export const TOMB = { size: [2.8, 2.8], height: 2.0, door: [0.75, 1.25], stone: 0.7, bench: [2.4, 0.8, 0.6] };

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
  // The quarry face: rock either side of the forecourt, and behind and over the chamber.
  const fx = 3.4, fz = 1.75, cw = w / 2;
  for (const s of [-1, 1]) {
    prism(b, 'rock', R(-8, fx, s > 0 ? fz : -22, s > 0 ? 22 : -fz), low, (x, z) => rockUp(x, z) - Math.abs(z - O[1]) * 0.04, { tile: 3, seg: 4 });
    prism(b, 'rock', R(-w - 0.6, 0, s > 0 ? cw : -fz, s > 0 ? fz : -cw), low, rockTop, { tile: 3 });   // the chamber's sides
  }
  prism(b, 'rock', R(-8, -w - 0.6 + 0.0, -fz, fz), low, rockTop, { tile: 3 });                                    // behind the chamber
  prism(b, 'rock', R(-w - 0.6, 0, -cw, cw), floor + H, rockTop, { tile: 3 });                                    // over it
  b.floor('rock', [R(-w - 0.6, 0, -cw, cw)], floor + H, { tile: 3, down: true });
  // The front wall, 0.6 m of rock, with the low door.
  prism(b, 'rock', R(-0.6, 0, -cw, -dw / 2), floor - 0.2, floor + H, { tile: 3, top: false });
  prism(b, 'rock', R(-0.6, 0, dw / 2, cw), floor - 0.2, floor + H, { tile: 3, top: false });
  prism(b, 'rock', R(-0.6, 0, -dw / 2, dw / 2), floor + dh, floor + H, { tile: 3, top: false });
  b.floor('rock', [R(-0.6, 0, -dw / 2, dw / 2)], floor + dh, { tile: 3, down: true });
  // Floors: the chamber, the doorway (a step down into the chamber is common; here level), the forecourt.
  b.floor('rock', [R(-w - 0.6, 0, -cw, cw)], floor, { tile: 3 });
  prism(b, 'rock', R(0, fx, -fz, fz), low, floor, { tile: 3 });
  // Steps down from the forecourt to the garden (est.).
  const gy = ground(O[0] + fx + 2, O[1]);
  if (floor - gy > 0.25) {
    const n = Math.ceil((floor - gy) / 0.2);
    for (let k = 0; k < n; k++) prism(b, 'rock', R(fx + k * 0.35, fx + (k + 1) * 0.35, -1.2, 1.2), low, floor - ((k + 1) * (floor - gy)) / (n + 1), { tile: 3 });
  }
  // The bench along the north wall, 2.4 x 0.8 m, 0.6 m high (Biddle's 2 m bench in a chamber of this size).
  const [bl, bd, bh] = TOMB.bench;
  prism(b, 'rock', R(-0.6 - 0.2 - bl, -0.8, cw - bd, cw), floor, floor + bh, { tile: 2 });
  // The rolling stone, rolled back to the south in its channel in front of the door.
  const stone = { x: O[0] + 0.28, y: floor + TOMB.stone, z: O[1] - 1.05 };
  disc(b, 'rock', stone.x, stone.y, stone.z, TOMB.stone, 0.3);
  // The channel: a shallow groove along the face.
  prism(b, 'rock', R(0.05, 0.55, -fz, fz), floor - 0.15, floor - 0.02, { tile: 2 });

  // Walking: the forecourt, the doorway, the chamber; the bench and the stone are solid.
  grid.paint([R(-w - 0.5, fx + 0.2, -cw + 0.1, cw - 0.1), R(0, fx + 0.2, -fz + 0.15, fz - 0.15)], floor, 5);
  grid.block([R(-0.6, 0, -cw, -dw / 2 + 0.05), R(-0.6, 0, dw / 2 - 0.05, cw)]);
  grid.block([R(-0.6 - 0.2 - bl, -0.8, cw - bd, cw)]);
  grid.blockDisc(stone.x, stone.z, 0.4);
  grid.block([R(-8, fx, fz, 22), R(-8, fx, -22, -fz), R(-8, -w - 0.6, -fz, fz)]);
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
    tomb: { O, floor, door: [O[0], O[1]], cap: (x, z) => (x > O[0] - 7 && x < O[0] + fx + 1 && Math.abs(z - O[1]) < 7 ? floor - 1.4 : Infinity), inside: [O[0] - 0.6 - w / 2, O[1]], benchTop: floor + bh, bench: { x0: O[0] - 0.8 - bl, x1: O[0] - 0.8, z: O[1] + cw - bd / 2 }, stone },
    rock: { x: gx, z: gz, summit, posts }, oliveSpots, plots,
    keepOut: (x, z) => Math.hypot(x - gx, z - gz) < 10 || (Math.abs(x - O[0]) < 12 && Math.abs(z - O[1]) < 24) || plots.some((r) => inside(x, z, r)),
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
