// The tomb as cut in the rock: the open stair with its sixteen steps, the first doorway, the sloping passage, the second
// doorway and the Antechamber, with its plastered north partition, the sealed door to the Burial Chamber and the Annexe
// doorway. Sizes in plan.js. The rock is left rough-cut, as it is: only the north partition was plastered.
import { Color3, Mesh, MeshBuilder, Vector3, VertexData } from '@babylonjs/core';
import { Builder, V, fbm, noise3 } from './geo.js';
import { AXIS_Z, BLOCK13, BLOCK4, BREACH, DOOR171, DOOR28, GATE_B, GATE_I, GROUND, PASSAGE, ROOM, STAIR } from './plan.js';

const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const PZ0 = AXIS_Z - PASSAGE.w / 2, PZ1 = AXIS_Z + PASSAGE.w / 2;
const BZ0 = AXIS_Z - GATE_B.w / 2, BZ1 = AXIS_Z + GATE_B.w / 2;

/**
 * Lucas (Carter II, app. II): "the pink colour seen everywhere, not only on the walls, but also on the ceiling and even
 * on the floor ... in occasional patches, and in a few places where there are veins of calcite the colour is scarlet."
 */
const pink = (p) => {
  const n = fbm(p.x * 0.9 + 11, p.y * 0.9, p.z * 0.9, 3);
  const k = Math.max(0, Math.min(1, (n - 0.08) * 3.2));
  const dark = 0.9 + 0.1 * noise3(p.x * 3, p.y * 3, p.z * 3);
  return [dark * (1 - 0.04 * k), dark * (1 - 0.17 * k), dark * (1 - 0.2 * k)];
};
/** In the open, the stair's rock is warmer and dustier; lower down the passage it is cleaner. */
const dusty = (p) => {
  const d = 0.88 + 0.12 * noise3(p.x * 1.7, p.y * 1.7, p.z * 1.7);
  return [d, d * 0.97, d * 0.92];
};

export function buildTomb(scene, mats) {
  const b = new Builder();
  const rock = { rough: 0.035, tile: 1.2, step: 0.16 };

  // ---- The Antechamber: walls face in.
  b.surface('rock', { ...rock, o: V(0, 0, 0), u: Z, v: X, u1: ROOM.l, v1: ROOM.w, rough: 0.012, tint: pink, step: 0.2 });                                   // floor
  b.surface('rock', { ...rock, o: V(0, ROOM.h, 0), u: X, v: Z, u1: ROOM.w, v1: ROOM.l, tint: pink, rough: 0.05 });                                        // ceiling
  b.surface('rock', { ...rock, o: V(0, 0, 0), u: Y, v: Z, u1: ROOM.h, v1: ROOM.l, holes: [[0, DOOR171.z0, DOOR171.h, DOOR171.z1]], tint: pink });         // west
  b.surface('rock', { ...rock, o: V(ROOM.w, 0, 0), u: Z, v: Y, u1: ROOM.l, v1: ROOM.h, holes: [[GATE_I.z0, 0, GATE_I.z1, GATE_I.h]], tint: pink });     // east
  b.surface('rock', { ...rock, o: V(0, 0, 0), u: X, v: Y, u1: ROOM.w, v1: ROOM.h, tint: pink });                                                          // south
  // The north end is "but a blind, a mere partition wall", plastered from top to bottom; its doorway blocked and sealed.
  b.surface('plaster', { o: V(0, 0, ROOM.l), u: Y, v: X, u1: ROOM.h, v1: ROOM.w, holes: [[0, DOOR28.x0, DOOR28.h, DOOR28.x1]], rough: 0.012, step: 0.2, tile: 1.5 });

  // ---- The second doorway's reveal, 0.91 deep.
  b.surface('rock', { ...rock, o: V(GATE_I.x0, 0, GATE_I.z0), u: Z, v: X, u1: GATE_I.z1 - GATE_I.z0, v1: GATE_I.x1 - GATE_I.x0, rough: 0.01, tint: pink });
  b.surface('rock', { ...rock, o: V(GATE_I.x0, GATE_I.h, GATE_I.z0), u: X, v: Z, u1: GATE_I.x1 - GATE_I.x0, v1: GATE_I.z1 - GATE_I.z0, tint: pink });
  b.surface('rock', { ...rock, o: V(GATE_I.x0, 0, GATE_I.z0), u: X, v: Y, u1: GATE_I.x1 - GATE_I.x0, v1: GATE_I.h, tint: pink });
  b.surface('rock', { ...rock, o: V(GATE_I.x0, 0, GATE_I.z1), u: Y, v: X, u1: GATE_I.h, v1: GATE_I.x1 - GATE_I.x0, tint: pink });
  // Where the wider passage meets the doorway.
  b.surface('rock', { ...rock, o: V(GATE_I.x1, 0, PZ0), u: Y, v: Z, u1: PASSAGE.h, v1: PASSAGE.w, holes: [[0, GATE_I.z0 - PZ0, GATE_I.h, GATE_I.z1 - PZ0]], rough: 0 });

  // ---- The passage, sloping down 3.38 m over 7.67 m.
  const len = Math.hypot(PASSAGE.x1 - PASSAGE.x0, PASSAGE.drop);
  const d = V(PASSAGE.x1 - PASSAGE.x0, PASSAGE.drop, 0).normalize();
  const o = V(PASSAGE.x0, 0, PZ0);
  b.surface('passRock', { ...rock, o, u: Z, v: d, u1: PASSAGE.w, v1: len, rough: 0.012, tint: dusty });
  b.surface('passRock', { ...rock, o: o.add(V(0, PASSAGE.h, 0)), u: d, v: Z, u1: len, v1: PASSAGE.w, tint: dusty });
  b.surface('passRock', { ...rock, o, u: d, v: Y, u1: len, v1: PASSAGE.h, tint: dusty });
  b.surface('passRock', { ...rock, o: V(PASSAGE.x0, 0, PZ1), u: Y, v: d, u1: PASSAGE.h, v1: len, tint: dusty });
  // The doorway at the top is narrower and 0.2 m taller than the passage.
  const top = PASSAGE.drop + PASSAGE.h;
  b.surface('passRock', { ...rock, o: V(PASSAGE.x1, PASSAGE.drop, PZ1), u: Y, v: Z.scale(-1), u1: PASSAGE.h, v1: PASSAGE.w, holes: [[0, PZ1 - BZ1, PASSAGE.h + 0.01, PZ1 - BZ0]], rough: 0 });
  b.surface('passRock', { ...rock, o: V(PASSAGE.x1, top, BZ0), u: Y, v: Z, u1: GATE_B.h - PASSAGE.h, v1: GATE_B.w, rough: 0 });

  // ---- The first doorway, 0.99 deep; its jambs and lintel were cut back in antiquity and rebuilt in stone and plaster.
  const by = GATE_B.y, bw = GATE_B.x1 - GATE_B.x0;
  b.surface('passRock', { ...rock, o: V(GATE_B.x0, by, BZ0), u: Z, v: X, u1: GATE_B.w, v1: bw, rough: 0.01, tint: dusty });
  b.surface('passRock', { ...rock, o: V(GATE_B.x0, by + GATE_B.h, BZ0), u: X, v: Z, u1: bw, v1: GATE_B.w, tint: dusty });
  b.surface('jamb', { o: V(GATE_B.x0, by, BZ0), u: X, v: Y, u1: bw, v1: GATE_B.h, rough: 0.008, tile: 1.5, step: 0.2 });
  b.surface('jamb', { o: V(GATE_B.x0, by, BZ1), u: Y, v: X, u1: GATE_B.h, v1: bw, rough: 0.008, tile: 1.5, step: 0.2 });

  // ---- The stair.
  const sy = (k) => by + k * STAIR.rise;
  const s0 = STAIR.x0 + STAIR.landing;
  // Face of the rock round the doorway, then the roof over the lower steps and its edge.
  const roofY = by + STAIR.roofH;
  b.surface('rockOut', { ...rock, o: V(STAIR.x0, by, PZ0), u: Y, v: Z, u1: roofY - by, v1: PASSAGE.w, holes: [[0, BZ0 - PZ0, GATE_B.h, BZ1 - PZ0]], tint: dusty });
  b.surface('rockOut', { ...rock, o: V(STAIR.x0, roofY, PZ0), u: X, v: Z, u1: STAIR.roofTo - STAIR.x0, v1: PASSAGE.w, tint: dusty });
  b.surface('rockOut', { ...rock, o: V(STAIR.roofTo, roofY, PZ0), u: Y, v: Z, u1: GROUND - roofY, v1: PASSAGE.w, tint: dusty, rough: 0.05 });
  // Treads and risers. The last six steps were cut back and rebuilt in stone and gypsum (TMP).
  b.surface('step', { o: V(STAIR.x0, by, PZ0), u: Z, v: X, u1: STAIR.w, v1: STAIR.landing, rough: 0.01, tile: 1.2, tint: dusty });
  for (let k = 0; k < STAIR.n; k++) {
    const x = s0 + k * STAIR.tread, key = k < 6 ? 'stepRepaired' : 'step';
    b.surface(key, { o: V(x, sy(k), PZ0), u: Y, v: Z, u1: STAIR.rise, v1: STAIR.w, rough: 0.008, step: 0.3, tile: 1.2, tint: dusty, uvOffset: [k * 0.37, 0] });
    b.surface(key, { o: V(x, sy(k + 1), PZ0), u: Z, v: X, u1: STAIR.w, v1: STAIR.tread, rough: 0.008, step: 0.3, tile: 1.2, tint: dusty, uvOffset: [0, k * 0.29] });
  }
  // The cut's side walls, up to the ground.
  b.surface('rockOut', { ...rock, o: V(STAIR.x0, by, PZ0), u: X, v: Y, u1: STAIR.x1 - STAIR.x0, v1: GROUND - by, tint: dusty, rough: 0.05 });
  b.surface('rockOut', { ...rock, o: V(STAIR.x0, by, PZ1), u: Y, v: X, u1: GROUND - by, v1: STAIR.x1 - STAIR.x0, tint: dusty, rough: 0.05 });

  const meshes = b.build(scene, mats, 'tomb');

  // ---- The ground round the stair: the valley floor, its rock showing through chips and sand. Big, plain cells.
  const g = new Builder();
  const R = 140;
  g.surface('ground', {
    o: V(-R + 15, GROUND, -R), u: Z, v: X, u1: 2 * R, v1: 2 * R, step: 2.5,
    holes: [[PZ0 + R, STAIR.roofTo + R - 15, PZ1 + R, STAIR.x1 + R - 15]], rough: 0.12, edge: 1.5, tile: 1.2,
    tint: (p) => { const n = 0.9 + 0.1 * fbm(p.x * 0.08, 0, p.z * 0.08); return [n, n * 0.96, n * 0.9]; },
  });
  const ground = g.build(scene, mats, 'ground').ground;

  // ---- The plastered door into the Burial Chamber, flush in the partition, with its wooden lintel beams.
  const door28 = MeshBuilder.CreatePlane('door28', { width: DOOR28.x1 - DOOR28.x0, height: DOOR28.h, sideOrientation: Mesh.FRONTSIDE }, scene);
  door28.position.set((DOOR28.x0 + DOOR28.x1) / 2, DOOR28.h / 2, ROOM.l - 0.004);
  door28.material = mats.door28;
  const lintel = MeshBuilder.CreateBox('lintel28', { width: DOOR28.x1 - DOOR28.x0 + 0.3, height: 0.16, depth: 0.05 }, scene);
  lintel.position.set((DOOR28.x0 + DOOR28.x1) / 2, DOOR28.h + 0.08, ROOM.l - 0.02);
  lintel.material = mats.beam;

  // ---- The Annexe doorway: only the upper part of its blocking left, the robbers' hole below never mended.
  const annexe = buildAnnexe(scene, mats);

  // ---- The first doorway's blocking (gone by 26 November) and its whitewashed wooden lintel.
  const block4 = MeshBuilder.CreatePlane('door4', { width: GATE_B.w, height: GATE_B.h, sideOrientation: Mesh.FRONTSIDE }, scene);
  block4.position.set(BLOCK4.x1 - 0.003, by + GATE_B.h / 2, AXIS_Z);
  block4.rotation.y = -Math.PI / 2;
  block4.material = mats.door4;
  const lintel4 = MeshBuilder.CreateBox('lintel4', { width: 0.2, height: 0.17, depth: GATE_B.w + 0.12 }, scene);
  lintel4.position.set(GATE_B.x1 - 0.1, by + GATE_B.h + 0.075, AXIS_Z);
  lintel4.material = mats.lintel;

  // ---- What filled the passage: "clean white chip, mingled with dust", the robbers' tunnel in the upper left corner
  // refilled with "dark flint and chert". Seen from the first doorway on 25 November.
  const fill = buildFill(scene, mats);

  // ---- Callender's wooden grille in the first doorway, open (Carter: "a heavy wooden grille").
  const grille = buildGrille(scene, mats);

  // ---- The second doorway's blocking with Carter's breach.
  const block13 = createBlocking13(scene, mats);

  for (const m of [door28, lintel, block4, lintel4, ground, ...Object.values(meshes)]) { m.isPickable = false; }
  return { meshes, ground, door28, lintel, annexe, block4, lintel4, fill, grille, block13 };
}

function buildAnnexe(scene, mats) {
  const b = new Builder();
  const depth = 0.7, x = -depth;
  // Reveal, plain cut rock.
  const w = DOOR171.z1 - DOOR171.z0;
  b.surface('rock', { o: V(x, DOOR171.h, DOOR171.z0), u: X, v: Z, u1: depth, v1: w, rough: 0.01, tile: 1.2, step: 0.15 });
  b.surface('rock', { o: V(x, 0, DOOR171.z0), u: X, v: Y, u1: depth, v1: DOOR171.h, rough: 0.01, tile: 1.2, step: 0.15 });
  b.surface('rock', { o: V(x, 0, DOOR171.z1), u: Y, v: X, u1: DOOR171.h, v1: depth, rough: 0.01, tile: 1.2, step: 0.15 });
  b.surface('rock', { o: V(x, 0, DOOR171.z0), u: Z, v: X, u1: w, v1: depth, rough: 0.005, tile: 1.2, step: 0.15 });
  const parts = b.build(scene, mats, 'annexe');
  // The blocking's remaining upper part, set back 0.2 m, broken off along a ragged line.
  const pos = [], uv = [], idx = [];
  const N = 16, bx = -0.2;
  for (let i = 0; i <= N; i++) {
    const t = i / N, z = DOOR171.z0 + t * w;
    const low = 0.62 + 0.14 * Math.sin(t * 9.1) * Math.sin(t * 3.3 + 1) + 0.05 * noise3(t * 20, 0, 3);
    pos.push(bx, DOOR171.h, z, bx, low, z);
    uv.push(t, 1, t, low / DOOR171.h);
  }
  for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const face = new Mesh('door171', scene);
  const vd = new VertexData(); vd.positions = pos; vd.uvs = uv; vd.indices = idx;
  vd.normals = []; VertexData.ComputeNormals(pos, idx, vd.normals);
  vd.applyToMesh(face); face.material = mats.door171;
  // Beyond the hole: the Annexe in darkness, its floor 1.07 m lower.
  const dark = MeshBuilder.CreatePlane('annexe-dark', { width: w + 0.2, height: DOOR171.h + 1.2 }, scene);
  dark.position.set(-1.6, DOOR171.h / 2 - 0.5, (DOOR171.z0 + DOOR171.z1) / 2); dark.rotation.y = -Math.PI / 2;
  dark.material = mats.black;
  const out = [face, dark, ...Object.values(parts)];
  out.forEach((m) => { m.isPickable = false; });
  return out;
}

function buildFill(scene, mats) {
  const b = new Builder();
  // A face of packed chips across the passage just inside the doorway, leaning back a little, with a spill at its foot.
  const x = PASSAGE.x1 - 0.25;
  b.surface('chips', { o: V(x, PASSAGE.drop - 0.08, PZ0), u: Y, v: Z, u1: PASSAGE.h + 0.08, v1: PASSAGE.w, rough: 0.08, edge: 0.05, tile: 0.8, step: 0.08,
    tint: (p) => {
      // Upper left, seen from the doorway (south side, top): the robbers' tunnel, refilled with dark flint.
      const u = (p.y - PASSAGE.drop) / PASSAGE.h, v = (p.z - PZ0) / PASSAGE.w;
      const k = Math.max(0, Math.min(1, (u - 0.55) * 5)) * Math.max(0, Math.min(1, (0.45 - v) * 5));
      const n = 0.92 + 0.08 * noise3(p.y * 8, p.z * 8, 1);
      return [n * (1 - 0.62 * k), n * (1 - 0.63 * k), n * (1 - 0.64 * k)];
    } });
  b.surface('chips', { o: V(x, PASSAGE.drop + 0.02, PZ0), u: Z, v: X, u1: PASSAGE.w, v1: 0.9, rough: 0.06, edge: 0.02, tile: 0.8, step: 0.1 });
  const m = Object.values(b.build(scene, mats, 'fill'));
  return m;
}

function buildGrille(scene, mats) {
  // Made by Callender's carpenters for the first doorway on 25 November; its design is not recorded, so plain:
  // a frame of heavy battens with uprights, swung open against the passage's north wall.
  const parts = [];
  const H = GATE_B.h - 0.06, W = GATE_B.w - 0.06, t = 0.07;
  const add = (w, h, d, x, y, z) => { const m = MeshBuilder.CreateBox('grille', { width: w, height: h, depth: d }, scene); m.position.set(x, y, z); parts.push(m); };
  for (const y of [0.1, H / 2, H - 0.1]) add(t, 0.1, W, 0, y, 0);
  for (let i = 0; i < 6; i++) add(t * 0.8, H, 0.06, 0, H / 2, -W / 2 + 0.05 + (i * (W - 0.1)) / 5);
  const g = Mesh.MergeMeshes(parts, true);
  g.name = 'grille';
  g.material = mats.wood;
  g.setPivotPoint(V(0, 0, W / 2));
  g.position.set(GATE_B.x0 + 0.06, GATE_B.y, AXIS_Z - 0.03);
  g.rotation.y = Math.PI / 2 - 0.15; // open, back against the passage's north side
  g.isPickable = false;
  return g;
}

/**
 * The second doorway's blocking: a plastered face on the passage side, rough stones on the room side, and Carter's
 * breach "in the upper left hand corner", which grows: `open(stage)` with 'none', 'rod', 'candle' or 'torch'.
 */
// Behind the plaster the hole opens wider through the loose stones of the blocking, as a breach through rubble does.
const BACK_FLARE = 1.5;
function createBlocking13(scene, mats) {
  const w = GATE_I.z1 - GATE_I.z0, h = GATE_I.h;
  const front = new Mesh('block13', scene), back = new Mesh('block13-back', scene), sides = new Mesh('block13-hole', scene);
  front.material = mats.door13; back.material = mats.rubble; sides.material = mats.rubble;
  const all = [front, back, sides];
  all.forEach((m) => { m.isPickable = false; });
  let current = null;
  const outline = (size) => {
    if (!size) return null;
    const [a, c] = size, pts = [];
    for (let i = 0; i < 28; i++) {
      const t = (i / 28) * Math.PI * 2;
      const r = 1 + 0.22 * noise3(Math.cos(t) * 2 + 5, Math.sin(t) * 2, 7) + 0.1 * noise3(Math.cos(t) * 6, Math.sin(t) * 6, 2);
      pts.push([BREACH.z + Math.cos(t) * a * r, BREACH.y + Math.sin(t) * c * r]);
    }
    return pts;
  };
  const inside = (poly, z, y) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [zi, yi] = poly[i], [zj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && z < ((zj - zi) * (y - yi)) / (yj - yi) + zi) c = !c;
    }
    return c;
  };
  function face(mesh, x, facing, poly) {
    const pos = [], nrm = [], uv = [], idx = [];
    const step = 0.025, nz = Math.round(w / step), ny = Math.round(h / step);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nz; i++) {
      const z = GATE_I.z0 + (i / nz) * w, y = (j / ny) * h;
      // The room side is the blocking's rough stones, unplastered: give it relief.
      const bump = facing < 0 ? 0.025 * fbm(z * 6, y * 6, 3) : 0.003 * noise3(z * 9, y * 9, 1);
      pos.push(x + facing * bump, y, z); nrm.push(facing, 0, 0);
      uv.push(facing > 0 ? i / nz : z / 1.2, facing > 0 ? j / ny : y / 1.2);
    }
    const W = nz + 1;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nz; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      if (poly) {
        const corners = [a, b, c, d].map((k) => [pos[k * 3 + 2], pos[k * 3 + 1]]);
        if (corners.some(([z, y]) => inside(poly, z, y))) continue;
      }
      // Same rule as Builder.surface: (a, c, b) faces along u × v, here z × y = -x.
      if (facing > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
    const vd = new VertexData(); vd.positions = pos; vd.normals = nrm; vd.uvs = uv; vd.indices = idx;
    if (facing < 0) { vd.normals = []; VertexData.ComputeNormals(pos, idx, vd.normals); }
    vd.applyToMesh(mesh);
  }
  function tunnel(poly) {
    if (!poly) { sides.setEnabled(false); return; }
    sides.setEnabled(true);
    const pos = [], uv = [], idx = [];
    const n = poly.length;
    // The hole is cut wider at the front, where the plaster spalled off round Carter's chisel.
    for (let i = 0; i <= n; i++) {
      const [z, y] = poly[i % n];
      const k = 1.12, kb = BACK_FLARE;
      pos.push(BLOCK13.x1, BREACH.y + (y - BREACH.y) * k, BREACH.z + (z - BREACH.z) * k, BLOCK13.x0 - 0.03, BREACH.y + (y - BREACH.y) * kb, BREACH.z + (z - BREACH.z) * kb);
      uv.push(i / n * 2, 0, i / n * 2, 0.4);
    }
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const vd = new VertexData(); vd.positions = pos; vd.uvs = uv; vd.indices = idx; vd.normals = [];
    VertexData.ComputeNormals(pos, idx, vd.normals);
    vd.applyToMesh(sides);
  }
  function open(stage) {
    if (stage === current) return;
    current = stage;
    const poly = stage === 'none' ? null : outline({ rod: [0.03, 0.025], candle: [0.09, 0.075], torch: [0.16, 0.13] }[stage]);
    // Front holes a touch larger (spall), so test against the scaled outline there.
    const big = poly && poly.map(([z, y]) => [BREACH.z + (z - BREACH.z) * 1.12, BREACH.y + (y - BREACH.y) * 1.12]);
    face(front, BLOCK13.x1, 1, big);
    const wide = poly && poly.map(([z, y]) => [BREACH.z + (z - BREACH.z) * BACK_FLARE, BREACH.y + (y - BREACH.y) * BACK_FLARE]);
    face(back, BLOCK13.x0 - 0.03, -1, wide);
    tunnel(poly);
  }
  open('none');
  return {
    meshes: all, open,
    setEnabled(on) { all.forEach((m) => m.setEnabled(on && (m !== sides || current !== 'none'))); },
    get stage() { return current; },
  };
}
