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
  const floor = ground(O[0] + 5, O[1]) + 0.15;
  const R = (x0, x1, z0, z1) => ccw([[O[0] + x0, O[1] + z0], [O[0] + x1, O[1] + z0], [O[0] + x1, O[1] + z1], [O[0] + x0, O[1] + z1]]);
  // The quarry's west face with the tomb cut into it, the forecourt, the channel and the rolling stone are one model
  // hewn and weathered in Blender (assets-src/jerusalem/scarp.py, models/scarp.glb), loaded by world.js; inside it the
  // chamber (tomb.py, models/tomb.glb). Here: where one can walk, and the cut in the land for the forecourt and chamber.
  const fx = 3.4, fz = 1.75, cw = w / 2, [bl, bd, bh] = TOMB.bench;
  const ax0 = -0.6 - 0.15 - bl, ax1 = -0.6 - 0.15;
  const gm = ground(O[0] + 3.7, O[1]) - 0.02, s1 = gm / 2 + floor / 2;   // the garden at the forecourt's mouth; the step
  const stone = { x: O[0] + 0.25, y: floor - 0.12 + TOMB.stone, z: O[1] - dw / 2 - TOMB.stone - 0.02 };
  // Walking: the chamber, the doorway, the forecourt and the two steps up out of it; the bench, the stone, the kerb and
  // the rock either side are solid. The face stands at fx (wandering a little away from the forecourt), its benches
  // 2.2 m in front of it from 2.4 m either side out to 13 m, then it turns back west.
  grid.block([R(-19, fx + 2.3, fz, 13.5), R(-19, fx + 2.3, -13.5, -fz), R(-19, fx - 0.4, -17, 17)]);
  grid.paint([R(-w - 0.5, -0.6, -cw + 0.1, cw - 0.1), R(-0.6, fx + 0.6, -dw / 2 + 0.08, dw / 2 - 0.08), R(0, fx + 0.6, -fz + 0.15, fz - 0.15), R(3.15, fx + 0.6, -2.3, 2.3)],
    (x) => (x < O[0] + 2.75 ? floor : x < O[0] + 3.15 ? s1 : gm), 5);
  grid.block([R(0.5, 0.72, -fz, -dw / 2 - 0.25)]);
  grid.blockDisc(stone.x, stone.z, 0.4);

  // ---------------------------------------------------------------- the garden
  // Small terraced plots with dry-stone edges between the rock and the tomb (layout est.), olive trees and vines.
  const plots = [];
  for (const [px, pz, a, c] of [[gx - 12, gz + 16.7, 7, 6], [gx - 10, gz - 2, 8, 9], [gx - 8, gz + 26, 10, 7], [gx - 26, gz - 10, 9, 8]]) {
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
  // Olive trees in the garden in front of the face (cultivation found there, Stasolla 2025; places est.).
  const oliveSpots = [[gx - 12.1, gz + 6.7], [gx - 6, gz + 18], [gx - 9.6, gz + 23.2], [gx - 22, gz - 18], [gx - 4.5, gz + 1.5]];
  // The garden's ground: stones fallen from the face at its foot and loose in the soil, grass and spring flowers;
  // none on the way from the rock to the tomb, in the plots or the forecourt.
  const bearers = [[gx, gz], [O[0] + 6, O[1]]];
  const onPath = (x, z) => { const [[ax, az], [bx, bz]] = bearers, dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t) < 2.4; };
  const free = (x, z) => !onPath(x, z) && !plots.some((r) => inside(x, z, r)) && Math.hypot(x - gx, z - gz) > 7.5 && !(Math.abs(z - O[1]) < 2.6 && x < O[0] + 9) && !oliveSpots.some(([a, c]) => Math.hypot(x - a, z - c) < 1.2);
  const garden = { at: [O[0] + 8, O[1]], rocks: [], tufts: [] };
  for (let k = 0; k < 70; k++) {
    // At the foot of the benches: blocks and spalls fallen from the face, some half buried.
    const zt = (rnd() < 0.5 ? -1 : 1) * (2.8 + rnd() * 9.5), x = O[0] + fx + 2.3 + rnd() ** 2 * 2.5, z = O[1] + zt;
    if (free(x, z)) garden.rocks.push([x, z, 0.25 + rnd() ** 2 * (rnd() < 0.2 ? 1.6 : 0.6), rnd() < 0.25]);
  }
  for (let k = 0; k < 60; k++) {
    const x = O[0] + 6 + rnd() * 24, z = O[1] + (rnd() - 0.5) * 40;
    if (free(x, z)) garden.rocks.push([x, z, 0.2 + rnd() ** 2 * 0.7, rnd() < 0.1]);
  }
  for (let k = 0; k < 420; k++) {   // grass in clumps, thinner than a lawn (and fewer thin blades to shimmer)
    const x = O[0] + fx + 2.2 + rnd() * 26, z = O[1] + (rnd() - 0.5) * 44;
    if (!plots.some((r) => inside(x, z, r)) && !(Math.abs(z - O[1]) < 1.6 && x < O[0] + 7) && Math.hypot(x - gx, z - gz) > 6.8) garden.tufts.push([x, z]);
  }
  return {
    tomb: { O, floor, door: [O[0], O[1]], cut: [O[0] - w - 0.8, O[0] + fx + 0.55, O[1] - 2.45, O[1] + 2.45], inside: [O[0] - 0.6 - w / 2, O[1]], benchTop: floor + bh, bench: { x0: O[0] + ax0, x1: O[0] + ax1, z: O[1] + cw + bd / 2 }, stone },
    rock: { x: gx, z: gz, summit, posts }, oliveSpots, plots, garden,
    keepOut: (x, z) => Math.hypot(x - gx, z - gz) < 10 || (x > O[0] - 20 && x < O[0] + 12 && Math.abs(z - O[1]) < 24) || plots.some((r) => inside(x, z, r)),
  };
}
