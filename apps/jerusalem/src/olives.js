// The Mount of Olives: the road over it from Bethphage, its olive groves, and Gethsemane at its foot with an oil
// press (Corbo found late Second Temple oil-making in the Grotto of Gethsemane). Olive trees are drawn two ways: the
// grove at Gethsemane close up with leaves, the rest of the hillside as plain shapes seen from afar.
import { Color3, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Texture, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';
import { OLIVES_ROAD, PLACES, PLATFORM } from './site.js';
import { prism, rect, inside, inset, ccw } from './shapes.js';
import { seeded } from './builder.js';
import { instance, makeDatePalm, makeFarOlive, makeOlive, makeTuft, terraces } from './nature.js';

const BASE = import.meta.env.BASE_URL;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (a) => Math.hypot(a[0], a[1]);
const segDist = (p, a, b) => { const ab = sub(b, a), t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / (ab[0] ** 2 + ab[1] ** 2))); return len(sub(p, [a[0] + ab[0] * t, a[1] + ab[1] * t])); };
const lineDist = (p, pts) => { let d = Infinity; for (let k = 0; k + 1 < pts.length; k++) d = Math.min(d, segDist(p, pts[k], pts[k + 1])); return d; };

/** Gethsemane: the grove at the foot of the Mount of Olives, by the Church of All Nations today. */
export const GETHSEMANE = { grove: PLACES.allNations, press: PLACES.grotto };

export function buildOlives(b, scene, mats, grid, ground, { shadows, rocks: scans, city, keepOut = [], clear = [], extra = [], garden = null }) {
  const cleared = (x, z) => clear.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r);
  // ---------------------------------------------------------------- the road
  const road = OLIVES_ROAD;
  for (let k = 0; k + 1 < road.length; k++) {
    const [ax, az] = road[k], [bx, bz] = road[k + 1], L = len([bx - ax, bz - az]), n = Math.ceil(L / 4);
    for (let s = 0; s < n; s++) {
      const t0 = s / n, t1 = (s + 1) / n, p = [ax + (bx - ax) * t0, az + (bz - az) * t0], q = [ax + (bx - ax) * t1, az + (bz - az) * t1];
      const nx = (-(bz - az) / L) * 2.2, nz = ((bx - ax) / L) * 2.2;
      const P = [[p[0] - nx, p[1] - nz], [q[0] - nx, q[1] - nz], [q[0] + nx, q[1] + nz], [p[0] + nx, p[1] + nz]];
      b.raw('soil', P.map(([x, z]) => [x, ground(x, z) + 0.06, z]), [0, 2, 1, 0, 3, 2], { uv: P.map(([x, z]) => [x / 3, z / 3]) });
    }
  }

  // ---------------------------------------------------------------- olive trees
  const rnd = seeded(12);
  const far = [], near = [];
  const [gx, gz] = GETHSEMANE.grove;
  const platform = inset(ccw([PLATFORM.sw, PLATFORM.se, PLATFORM.ne, PLATFORM.nw]), -30);
  for (let k = 0; k < 9000 && far.length < 1800; k++) {
    const x = -900 + rnd() * 2700, z = -1100 + rnd() * 1700;
    if (inside(x, z, city) || inside(x, z, platform)) continue;
    if (lineDist([x, z], road) < 5) continue;
    if (keepOut.some((f) => f(x, z))) continue;
    const g = ground(x, z);
    // Groves on the Mount of Olives and on the slopes round the city; fewer on the bare tops and the Kidron's bed.
    const olives = x > 250 ? 0.75 : 0.25;
    if (rnd() > olives) continue;
    if (Math.hypot(x - gx, z - gz) < 45) continue;
    far.push([x, g, z, 0.7 + rnd() * 0.6, rnd() * 6.28]);
  }
  // The grove itself: old trees on low terraces (the eight there now are about 900 years old, from one parent;
  // Bernabei 2015), est. 40 trees.
  for (let k = 0; near.length < 46 && k < 600; k++) {
    const a = rnd() * 6.28, r = 6 + Math.sqrt(rnd()) * 40, x = gx + Math.cos(a) * r, z = gz + Math.sin(a) * r;
    if (near.some(([px, , pz]) => Math.hypot(px - x, pz - z) < 7.5)) continue;
    if (keepOut.some((f) => f(x, z)) || cleared(x, z)) continue;
    near.push([x, ground(x, z), z, 0.9 + rnd() * 0.5, rnd() * 6.28]);
    grid.blockDisc(x, z, 0.6, 8);
  }
  for (const [x, z] of extra) { near.push([x, ground(x, z), z, 0.8 + rnd() * 0.3, rnd() * 6.28]); grid.blockDisc(x, z, 0.6, 8); }
  // The slopes round the Palm Sunday road are seen close: those trees are drawn whole, with the grove's.
  const [fx, fz] = PLACES.dominusFlevit, closeBy = (x, z) => Math.hypot(x - fx, z - fz) < 125;
  for (let k = far.length - 1; k >= 0; k--) if (closeBy(far[k][0], far[k][2])) { const [t] = far.splice(k, 1); t[3] *= 1.1; near.push(t); grid.blockDisc(t[0], t[2], 0.6, 8); }
  const tint = (i) => { const t = 0.9 + ((i * 7919) % 100) / 600; return [t * 0.98, t, t * 0.95]; };
  const sink = (list) => list.map(([x, y, z, s, yaw]) => [x, y - 0.15, z, s, yaw]);
  const olive = makeOlive(scene, mats, 3, true), mid = makeOlive(scene, mats, 3, false), farOlive = makeFarOlive(scene, mats);
  // The trees drawn whole in cells of 160 m, so each cell's detail goes by its own distance (LOD is measured to a
  // thin-instanced mesh's middle): twigs and every spray to 170 m, the wood to the branches and fewer, larger sprays to
  // 450 m, then the tree drawn on crossed cards like the far groves.
  const cells = new Map();
  for (const t of near) { const key = `${Math.floor(t[0] / 160)},${Math.floor(t[2] / 160)}`; (cells.get(key) ?? cells.set(key, []).get(key)).push(t); }
  for (const list of cells.values()) {
    const L = sink(list), t = instance(olive.trunk, L, { tint }), l = instance(olive.leaves, L, { tint });
    t.addLODLevel(170, instance(mid.trunk, L, { tint })); t.addLODLevel(450, instance(farOlive.tree, L, { tint }));
    l.addLODLevel(170, instance(mid.leaves, L, { tint })); l.addLODLevel(450, null);
    shadows?.push(t, l);
  }
  // The far groves in 1 km blocks, so the blocks behind the visitor are not drawn.
  const blocks = new Map();
  for (const t of far) { const key = `${Math.floor(t[0] / 1000)},${Math.floor(t[2] / 1000)}`; (blocks.get(key) ?? blocks.set(key, []).get(key)).push(t); }
  for (const list of blocks.values()) instance(farOlive.tree, sink(list), { tint });

  // ---------------------------------------------------------------- the hillside close up
  // Date palms by the road (est.: a few, as in old photographs of Bethphage and the Kidron gardens).
  const rd = seeded(44), palms = [], rocks = [], tufts = [];
  for (let k = 0; palms.length < 9 && k < 400; k++) {
    const a = rd() * 6.28, r = 20 + rd() * 140, x = fx + Math.cos(a) * r, z = fz + Math.sin(a) * r;
    const d = lineDist([x, z], road);
    if (d < 4 || d > 25 || keepOut.some((f) => f(x, z)) || near.some(([px, , pz]) => Math.hypot(px - x, pz - z) < 5)) continue;
    palms.push([x, ground(x, z) - 0.1, z, 0.85 + rd() * 0.3, rd() * 6.28]); grid.blockDisc(x, z, 0.5, 8);
  }
  const date = makeDatePalm(scene);
  for (const m of [date.trunk, date.crown]) { const i = instance(m, palms); i.addLODLevel(450, null); shadows?.push(i); }
  // Limestone through the grass, and the grass and flowers, round the road and in the grove.
  for (const [ox, oz, R, nr, nt] of [[fx, fz, 150, 430, 3200], [gx, gz, 55, 170, 1100]]) {
    for (let k = 0; k < nr; k++) {
      const a = rd() * 6.28, r = Math.sqrt(rd()) * R, x = ox + Math.cos(a) * r, z = oz + Math.sin(a) * r;
      if (lineDist([x, z], road) < 3.2 || keepOut.some((f) => f(x, z)) || cleared(x, z)) continue;
      // Mostly loose stones and slabs a span to a metre across; one in seven an outcrop of the bedrock, up to 3.5 m.
      const big = rd() < 0.14, s = big ? 1.4 + rd() * 2.1 : 0.2 + rd() ** 2 * 0.9;
      rocks.push([x, ground(x, z) - (big ? 0.18 : 0.05) * s, z, s, rd() * 6.28, big ? 0.7 + rd() * 0.6 : 0.8 + rd() * 0.5, big]);
    }
    for (let k = 0; k < nt; k++) {
      const a = rd() * 6.28, r = Math.sqrt(rd()) * R, x = ox + Math.cos(a) * r, z = oz + Math.sin(a) * r;
      if (lineDist([x, z], road) < 2.6 || keepOut.some((f) => f(x, z))) continue;
      tufts.push([x, ground(x, z) - 0.03, z, 0.6 + rd() * 0.7, rd() * 6.28]);
    }
  }
  // The tomb's garden (golgotha.js): its own stones and grass.
  if (garden) {
    for (const [x, z, s, big] of garden.rocks) rocks.push([x, ground(x, z) - (big ? 0.2 : 0.08) * s, z, s, rd() * 6.28, big ? 0.6 + rd() * 0.5 : 0.8 + rd() * 0.5, big]);
    for (const [x, z] of garden.tufts) tufts.push([x, ground(x, z) - 0.03, z, 0.6 + rd() * 0.7, rd() * 6.28]);
  }
  // Split by place, and gone from 400 m off (the grass and stones are too small to see from there).
  const gat = garden?.at ?? [1e9, 1e9], inGarden = ([x, , z]) => Math.hypot(x - gat[0], z - gat[1]) < 60;
  const byPlace = (list) => [list.filter((r) => inGarden(r)), list.filter((r) => !inGarden(r) && Math.hypot(r[0] - fx, r[2] - fz) < 200), list.filter((r) => !inGarden(r) && Math.hypot(r[0] - fx, r[2] - fz) >= 200)];
  // The outcrops are the rounded scan (A), the loose stones mostly the flat one (B).
  const rockTint = (i) => { const t = 0.88 + ((i * 131) % 24) / 100; return [t * 1.02, t * 1.01, t * 0.97]; };
  for (const part of byPlace(rocks)) for (const [scan, pick] of [[scans.A, (r, i) => r[6] || i % 3 === 0], [scans.B, (r, i) => !r[6] && i % 3 !== 0]]) {
    const list = part.filter(pick); if (!list.length) continue;
    const m = instance(scan, list); m.thinInstanceSetBuffer('color', new Float32Array(list.flatMap((_, i) => [...rockTint(i), 1])), 4, true);
    m.addLODLevel(260, null); shadows?.push(m);
  }
  const tuft = makeTuft(scene);
  for (const part of byPlace(tufts)) { if (!part.length) continue; instance(tuft, part, { tint: (i) => { const t = 0.85 + ((i * 97) % 30) / 100; return [t, t, t * 0.95]; } }).addLODLevel(400, null); }
  // Terraces of dry stone across the slopes (the hill was farmed in steps, as its old terraces still show).
  terraces(b, ground, [fx, fz], 120, { step: 4, cell: 7, skip: (x, z) => lineDist([x, z], road) < 5 || inside(x, z, city) || keepOut.some((f) => f(x, z)) || Math.hypot(x - gx, z - gz) < 60 });

  // ---------------------------------------------------------------- Gethsemane's terraces and the oil press
  // Low dry-stone terrace walls across the slope (est.), and by the cave a beam press of the period: a crushing
  // basin with its upright stone wheel, and a beam weighted with stones over the pressing bed (as at Qatzrin and
  // Maresha; the press itself was in the cave's east recess).
  for (let k = -2; k <= 2; k++) {
    const z0 = gz + k * 14, pts = [];
    for (let s = -45; s <= 45; s += 5) pts.push([gx + s * 0.25 + k * 3, z0 + s]);
    for (let s = 0; s + 1 < pts.length; s++) {
      const [ax, az] = pts[s], [bx, bz] = pts[s + 1], m = [(ax + bx) / 2, (az + bz) / 2], g = ground(...m);
      if (near.some(([x, , z]) => Math.hypot(x - m[0], z - m[1]) < 2)) continue;
      b.box('rubble', m[0], g + 0.25, m[1], 0.8, 0.9, 5.1, Math.atan2(-(bz - az), bx - ax) + Math.PI / 2, { tile: 2 });
    }
  }
  const [px, pz] = GETHSEMANE.press, pg = ground(px, pz);
  // The cave's mouth in the hillside.
  prism(b, 'rock', rect(px + 9, pz, 14, 22, 0), pg - 2, pg + 6, { tile: 4 });
  b.box('dark', px + 1.97, pg + 1.4, pz, 0.04, 2.8, 4.0, Math.PI / 2, { top: false });
  grid.block([rect(px + 9, pz, 14, 22, 0)]);
  b.cylinder('rock', px - 4, pg, pz - 3, 1.5, 1.5, 0.8, { seg: 20, top: true });          // the crushing basin
  b.cylinder('rock', px - 4, pg + 0.8, pz - 3, 0.5, 0.5, 0.25, { seg: 16, top: true });   // its central post
  b.box('rock', px - 4.6, pg + 1.35, pz - 3, 1.1, 1.1, 0.35, 0, { tile: 1 });              // the upright crushing stone
  b.box('rock', px - 4, pg + 0.25, pz + 3, 2.2, 0.5, 2.2, 0, { tile: 1 });                 // pressing bed
  b.box('wood', px - 4, pg + 1.4, pz + 1.0, 0.3, 0.3, 9, 0.05, { tile: 1 });                // the beam
  for (const s of [-1, 1]) b.box('rock', px - 4 + s * 0.25, pg + 0.5, pz - 3.4, 0.4, 1.0, 0.4, 0, { tile: 1 });
  for (const w of [0, 1, 2]) b.cylinder('rock', px - 4.2, pg + w * 0.35, pz - 3.8 - w * 0.02, 0.35, 0.35, 0.33, { seg: 12, top: true });
  for (const [x, z, r] of [[px - 4, pz - 3, 1.7], [px - 4, pz + 3, 1.4]]) grid.blockDisc(x, z, r);
  return { near, far };
}
