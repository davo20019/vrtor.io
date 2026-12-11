// The pyramid's outside, course by course from Petrie's levels (survey.js).
//
// Today: the casing is gone and the core stands as steps, one course of blocks each (exterior-layout.js lays them out;
// refs/exterior.md says what is read off photographs). Three things are drawn from the one layout, so they agree:
//   - the far shell: every block of the four faces, flat, one mesh a face, always drawn; and, unseen, the floor you
//     walk and teleport on.
//   - the blocks near you: worn stone (exterior-mesh.js), fine within a few metres and coarser beyond, made as you
//     move. The shell slips in behind them as they are made (exterior-stone.js), so nothing jumps.
//   - the entrance, the stair, the casing stones in place and the summit: exterior-north.js.
// As built: the smooth casing of fine white limestone over the same core, to the apex.
import { DirectionalLight, Mesh, ShadowGenerator, StandardMaterial, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';
import { COURSES, FACES, blockAt, chevrons, coreHalf, h3, n2, row, wear } from './exterior-layout.js';
import { Buf, COARSE, FINE, TILE, block, blockShape, rubble } from './exterior-mesh.js';
import { buildNorthFace } from './exterior-north.js';
import { casingStone, coreStone, electrum, state } from './exterior-stone.js';
import { ENTRANCE, S, casingHalf } from './survey.js';

export { FACES, buildNorthFace, casingStone, chevrons, coreHalf, coreStone, electrum, row };

// The near blocks are made and drawn within this reach, or less where they are small and many…
const REACH = 34;
// …and these many triangles in all, about; those within FINE_REACH in full detail.
const BUDGET = 78000;
const FINE_REACH = 9;
// How deep the ends of the corner stones show.
const CORNER = 1.6;
const CHUNK_COURSES = 4;
const CHUNK_LEN = 8;
// Meshes the near sun lights, and the far one doesn't (createBlocks).
const NEAR_LAYER = 0x20000000;

// ---------------------------------------------------------------- the far shell

/** How far below its own course's level a block must reach so no hole shows over the worn tops of those under it. */
function footing(fi, k, u0, u1) {
  if (!k) return 0;
  let s = 0.06;
  for (const b of spanned(row(fi, k - 1), u0, u1)) if (b.sag + 0.05 > s) s = b.sag + 0.05;
  return s;
}

/** The blocks of a course that stand between u0 and u1. */
function spanned(rw, u0, u1) {
  const bs = rw.blocks;
  const list = [];
  for (let i = bs.indexOf(blockAt(rw, u0)); i < bs.length && (bs[i].u0 < u1 || !list.length); i++) list.push(bs[i]);
  return list;
}

/** The blocks of a course in runs of up to `len` m that stand much alike: { u0, u1, rec, sag, tone, gap }. */
function runs(rw, len, apart) {
  const list = [];
  let cur = null;
  for (const b of rw.blocks) {
    if (cur && !b.gap && !cur.gap && b.u1 - cur.u0 < len && Math.abs(b.rec - cur.rec) < apart && Math.abs(b.sag - cur.sag) < apart) {
      const t = (b.u1 - b.u0) / (b.u1 - cur.u0);
      cur.rec += (b.rec - cur.rec) * t;
      cur.sag += (b.sag - cur.sag) * t;
      cur.tone = cur.tone.map((v, i) => v + (b.tone[i] - v) * t);
      cur.u1 = b.u1;
    } else {
      cur = { id: b.id, u0: b.u0, u1: b.u1, rec: b.rec, sag: b.sag, tone: b.tone, gap: b.gap };
      list.push(cur);
    }
  }
  return list;
}

/** One course of the shell or of the floor, as [corner, corner, corner, corner, kind, run] quads. */
function courseQuads(fi, k, list, emit, treads = true) {
  const f = FACES[fi];
  const rw = row(fi, k);
  const P = (u, s, y) => [f.nx * s + f.tx * u, y, f.nz * s + f.tz * u];
  // (A little past the diagonals, so there is no crack to fall through.)
  const cl = (u, d) => Math.max(-d - 0.04, Math.min(d + 0.04, u));
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (b.gap) continue;
    const s = rw.half - b.rec;
    const y1 = rw.y1 - b.sag;
    const y0 = rw.y0 - (k ? footing(fi, k, b.u0, b.u1) : 0);
    const um = (b.u0 + b.u1) / 2;
    // Low down, where single blocks show, no two top corners quite alike.
    const worn = k < 36 && treads !== 'plain' ? (0.02 + 0.12 * wear(fi, um, y1)) * Math.min(1, (36 - k) / 14) : 0;
    const j = (n) => worn * h3(b.id, n, 9);
    const tl = [b.u0 + j(1), s - j(5) * 0.6, y1 - j(2)], tr = [b.u1 - j(3), s - j(6) * 0.6, y1 - j(4)];
    emit(P(b.u0, s, y0), P(b.u1, s, y0), P(...tr), P(...tl), 'front', b);
    // The tread, in under the course above; the top course's, to the middle.
    let back = 0;
    if (k + 1 < COURSES) {
      const up = row(fi, k + 1);
      back = s - 0.3;
      const over = spanned(up, b.u0, b.u1);
      // (Before the entrance's notch only as far as the course's own stones go: exterior-north.js floors the rest.)
      if (over.some((a) => a.gap)) back = s - 1.2;
      else for (const a of over) back = Math.min(back, up.half - a.rec - 0.06);
    }
    if (treads && back < s) emit(P(cl(tl[0], s), tl[1], tl[2]), P(cl(tr[0], s), tr[1], tr[2]), P(cl(b.u1, back), back, y1), P(cl(b.u0, back), back, y1), 'tread', b);
    // The ends that stand out beyond their neighbours.
    for (let side = 0; side < 2; side++) {
      const nb = list[side ? i + 1 : i - 1];
      const out = nb ? nb.rec - b.rec : 0;
      if (out < (k < 40 ? 0.12 : 0.2)) continue;
      const into = nb.gap ? 0.3 : 0; // behind the entrance's own side stones
      const u = (side ? b.u1 - into : b.u0 + into), d = s - out;
      if (side) emit(P(u, s, y0), P(u, d, y0), P(u, d, y1), P(u, s, y1), 'side', b);
      else emit(P(u, d, y0), P(u, s, y0), P(u, s, y1), P(u, d, y1), 'side', b);
    }
    // The underside, where the course below is broken back further.
    if (k) {
      const under = blockAt(row(fi, k - 1), um);
      const below = row(fi, k - 1).half - under.rec;
      if (below < s - 0.05) emit(P(b.u0, below - 0.4, y0), P(b.u1, below - 0.4, y0), P(b.u1, s, y0), P(b.u0, s, y0), 'under', b);
    }
  }
}

/**
 * The whole pyramid as seen from afar. Returns the floor (unseen: what you stand on, pick and teleport to), with
 * `faces`, the four meshes that are seen; only those that face you are drawn.
 */
export function buildShell(scene, material = null) {
  const faces = [];
  material ??= coreStone(scene, true);
  const floor = { p: [], i: [] };
  for (let fi = 0; fi < 4; fi++) {
    const f = FACES[fi];
    const p = [], n = [], uv = [], c = [], inward = [], idx = [];
    const quad = (a, b, cc, d, kind, r) => {
      const base = p.length / 3;
      p.push(...a, ...b, ...cc, ...d);
      const t = r.tone;
      const top = kind === 'tread' ? 1.1 : 1;
      let ao, nn, w;
      if (kind === 'front') {
        ao = [0.45, 0.45, 1.16, 1.16];
        nn = [f.nx, 0, f.nz];
        w = (q) => [q[0] * f.tx + q[2] * f.tz, q[1]];
      } else if (kind === 'tread') {
        ao = [1.05, 1.05, 0.55, 0.55];
        nn = [0, 1, 0];
        w = (q) => [q[0] * f.tx + q[2] * f.tz, q[0] * f.nx + q[2] * f.nz];
      } else if (kind === 'side') {
        ao = Math.hypot(b[0] - a[0], b[2] - a[2]) > 2 ? [0.7, 0.7, 0.95, 0.95] : [0.4, 0.4, 0.75, 0.75];
        const s = Math.sign((b[0] - a[0]) * f.nx + (b[2] - a[2]) * f.nz) > 0 ? -1 : 1;
        nn = [f.tx * s, 0, f.tz * s];
        w = (q) => [q[0] * f.nx + q[2] * f.nz, q[1]];
      } else {
        ao = [0.2, 0.2, 0.35, 0.35];
        nn = [0, -1, 0];
        w = (q) => [q[0] * f.tx + q[2] * f.tz, q[0] * f.nx + q[2] * f.nz];
      }
      [a, b, cc, d].forEach((q, j) => {
        const u = w(q);
        // A front's normals lean out towards its edges, as a worn block's do.
        if (kind === 'front' && r !== dark) {
          const al = j === 1 || j === 2 ? 0.28 : -0.28, up = j > 1 ? 0.42 : -0.12;
          const l = Math.hypot(1, al, up);
          n.push((f.nx + f.tx * al) / l, up / l, (f.nz + f.tz * al) / l);
        } else n.push(nn[0], nn[1], nn[2]);
        uv.push(u[0] / TILE, u[1] / TILE);
        c.push(t[0] * top, t[1] * top, t[2] * top, ao[j]);
        inward.push(-f.nx, -f.nz);
      });
      idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    };
    const dark = { tone: [0.3, 0.28, 0.26] };
    for (let k = 0; k < COURSES; k++) {
      const rw = row(fi, k);
      // Single blocks low down; higher, where each is a pixel or two, two or three together.
      courseQuads(fi, k, runs(rw, k < 30 ? 0 : k < 45 ? 1.7 : k < 90 ? 2.2 : 3, 0.18), quad, k < 40);
      // …and their treads, which are seen only from above, longer still.
      if (k >= 40) courseQuads(fi, k, runs(rw, 6, 9), (a, b, cc, d, kind, r) => kind === 'tread' && quad(a, b, cc, d, kind, r));
      // Behind it all a plain dark wall, so no sky shows through a joint.
      const wall = Math.min(rw.half - rw.tread, rw.half - 0.5) - 0.9;
      const at = (u, y) => [f.nx * wall + f.tx * u, y, f.nz * wall + f.tz * u];
      let from = -wall;
      // (The entrance's notch has its own: exterior-north.js.)
      const gaps = fi === 0 && k >= 18 && k < 34 ? [{ u0: ENTRANCE.x - 5.3, u1: ENTRANCE.x + 5.3 }] : rw.blocks.filter((b) => b.gap);
      for (const g of [...gaps, { u0: wall, u1: wall }]) {
        if (g.u0 > from) quad(at(from, rw.y0 - 0.05), at(g.u0, rw.y0 - 0.05), at(g.u0, rw.y1 + 0.02), at(from, rw.y1 + 0.02), 'front', dark);
        from = g.u1;
      }
      // The floor: longer runs, so a ray down meets few of them.
      courseQuads(fi, k, runs(rw, fi === 0 && k === 17 ? 0 : 12, 0.3), (a, b, cc, d, kind) => {
        if (kind !== 'front' && kind !== 'tread') return;
        const base = floor.p.length / 3;
        floor.p.push(...a, ...b, ...cc, ...d);
        floor.i.push(base, base + 2, base + 1, base, base + 3, base + 2);
      }, 'plain');
    }
    const m = new Mesh(`core-${f.name}`, scene);
    const vd = new VertexData();
    vd.positions = new Float32Array(p);
    vd.normals = new Float32Array(n);
    vd.uvs = new Float32Array(uv);
    vd.colors = new Float32Array(c);
    vd.indices = new Uint32Array(idx);
    vd.applyToMesh(m);
    m.setVerticesBuffer(new VertexBuffer(scene.getEngine(), new Float32Array(inward), 'inward', false, false, 2));
    m.material = material;
    m.isPickable = false;
    m.freezeWorldMatrix();
    // Drawn only when the eye is out beyond the face's slope (or within a few metres of it, up on the steps).
    const inFrustum = m.isInFrustum.bind(m);
    m.isInFrustum = (planes) => {
      const eye = scene.activeCamera?.globalPosition;
      if (eye) {
        const out = f.nx * eye.x + f.nz * eye.z;
        if (out < casingHalf(eye.y) - 8) return false;
      }
      return inFrustum(planes);
    };
    faces.push(m);
  }
  const m = new Mesh('core-shell', scene);
  const vd = new VertexData();
  vd.positions = new Float32Array(floor.p);
  vd.indices = new Uint32Array(floor.i);
  vd.applyToMesh(m);
  // In many parts, each with its own box, so a ray tests few triangles.
  m.subdivide(256);
  m.isVisible = false;
  m.faces = faces;
  for (const fm of faces) fm.parent = m;
  m.caster = caster(scene);
  return m;
}

/** A plain solid of the pyramid's size, unseen, to cast its shadow on the ground (the faces, open behind, let light by). */
function caster(scene) {
  const m = new Mesh('core-caster', scene);
  const a = coreHalf(0) - 0.6, b = coreHalf(COURSES - 1) - 0.6, y0 = -2, y1 = S.levels[COURSES] - 0.6;
  const p = [];
  for (const [h, y] of [[a, y0], [b, y1]]) p.push(-h, y, -h, h, y, -h, h, y, h, -h, y, h);
  const i = [4, 5, 6, 4, 6, 7, 4, 6, 5, 4, 7, 6];
  for (let k = 0; k < 4; k++) {
    const q = (k + 1) % 4;
    i.push(k, q, q + 4, k, q + 4, k + 4, k, q + 4, q, k, k + 4, q + 4);
  }
  const vd = new VertexData();
  vd.positions = new Float32Array(p);
  vd.indices = new Uint16Array(i);
  vd.applyToMesh(m);
  m.material = new StandardMaterial('core-caster', scene);
  m.material.disableColorWrite = true;
  m.material.disableDepthWrite = true;
  m.isPickable = false;
  m.freezeWorldMatrix();
  return m;
}

// ---------------------------------------------------------------- the blocks near you

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Block b of course rw as worn stone. */
function nearBlock(buf, rw, i, detail) {
  const { fi, k, half } = rw;
  const f = FACES[fi];
  const b = rw.blocks[i], prev = rw.blocks[i - 1], next = rw.blocks[i + 1];
  const fine = detail === FINE;
  const seed = b.id;
  const R = (n) => h3(seed, n, 2);
  // The joints: each block stands a little short of its slot, more where it is worn.
  const wide = (n) => 0.006 + (0.012 + 0.075 * R(n) ** 2) * (0.25 + 0.75 * b.wear);
  const gl = prev ? wide(1) : 0, gr = next ? wide(2) : 0;
  const u0 = b.u0 + gl, w = b.u1 - gr - u0;
  const foot = k ? Math.min(0.12, footing(fi, k, b.u0, b.u1)) : 0;
  const y0 = rw.y0 - foot, y1 = rw.y1 - b.sag;
  const h = y1 - y0;
  // Set a little askew, and leaning back.
  // At the corners the north and south faces' stones are whole, and the others' stop a little behind them.
  const whole = !(fi & 1);
  const s = half - b.rec - (!whole && (!prev || !next) ? 0.05 : 0);
  const yaw = (R(3) - 0.5) * 0.07 * b.wear, lean = (R(4) - 0.15) * 0.08 * b.wear;
  const um = (b.u0 + b.u1) / 2;
  const above = k + 1 < COURSES ? blockAt(row(fi, k + 1), um) : null;
  const aboveFront = !above ? s - 5 : above.gap ? s - 1.1 : half - rw.tread - above.rec;
  const tread = Math.max(0.15, s - aboveFront);
  const deep = tread + 0.45;
  const q = blockShape(w, h, b.wear, seed);
  const at = (a, y, d, o) => {
    const ss = s - d - lean * y - yaw * (a - w / 2);
    // The east and west faces' treads stop at the diagonals.
    const u = whole ? u0 + a : Math.max(-ss, Math.min(ss, u0 + a));
    o[0] = f.nx * ss + f.tx * u;
    o[1] = y0 + y;
    o[2] = f.nz * ss + f.tz * u;
  };
  // As deep as the tread, at least: a neighbour's top may be broken well below this one's.
  const exposed = (nb) => (nb ? Math.max(tread + 0.25, (nb.gap ? 1.2 : nb.rec - b.rec) + 0.1) : whole ? CORNER : 1.1);
  const sides = [exposed(prev), exposed(next)];
  // Rain has drawn pale streaks down the dressed courses, from their tops (photographs).
  const streaky = k < 7 ? 0.22 * (R(6) > 0.35 ? R(5) : 0) : 0;
  const shade = (kind, a, y, d, reach) => {
    if (kind === 'f') {
      let m = 0.42 + 0.62 * smooth(0, Math.min(0.6, h * 0.7), y - foot);
      if (prev && next) m *= 0.7 + 0.3 * smooth(0, 0.1, Math.min(a, w - a));
      if (streaky) m += streaky * Math.max(0, n2(a * 7, seed, 5) - 0.45) * 2 * smooth(h * (0.2 + 0.5 * n2(a * 3, seed, 6)), h, y);
      m *= 1 + 0.1 * smooth(h - 0.16, h, y);
      return [m, 0.25 * smooth(h - 0.1, h, y)];
    }
    if (kind === 't') {
      const back = above?.gap ? 0 : smooth(tread * 0.35, tread * 0.95, d);
      return [1.1 - 0.5 * back, 0.3 + 0.45 * back];
    }
    if (reach === CORNER) return shade('f', d, y, 0);
    const into = d > 0.5 ? 0.6 : 0.42;
    return [(0.62 - 0.3 * Math.min(1, d / Math.max(0.35, reach))) * into * 1.5 * (0.6 + 0.4 * smooth(0, 0.6, y)), 0];
  };
  block(buf, at, q, detail, deep, sides, b.tone, shade);

  // Sand and chips lie along the back of the tread, banked against the course above.
  const o = [0, 0, 0];
  if (above && !above.gap && k > 0) {
    const bank = 0.04 + 0.5 * n2(um / 2.6, k * 5.1, 131 + fi) * n2(um / 9, k * 2.3, 132 + fi);
    if (bank > (fine ? 0.1 : 0.18)) {
      // A drift: highest at the back, running out to nothing in front and at the block's ends.
      const n = fine ? 8 : 4;
      const base = buf.count;
      const reach = Math.min(tread * 0.8, bank * 2.2);
      for (let j = 0; j < 4; j++) {
        for (let m = 0; m <= n; m++) {
          const a = w * (0.1 + (0.8 * m) / n);
          const z = n2((u0 + a) * 2.3, k * 3.3, 133 + fi);
          const e = smooth(0, 0.8, (Math.min(m, n - m) * w * 0.8) / n) * (0.45 + 0.75 * z);
          const t = j / 3;
          at(a, h - 0.05 + (j ? bank * (fine ? 1 : 0.6) * e * [0, 0.3, 0.72, 1][j] + 0.03 * e : -0.03) - (m && m < n ? 0 : 0.15), tread - reach * (1 - t) * (0.35 + 0.65 * e) + (j === 3 ? 0.15 : 0), o);
          const l = 1.02 - 0.3 * t;
          buf.vert(o[0], o[1], o[2], 0, 1, 0, (u0 + a) / TILE, (k * 3.1 + t * reach) / TILE, b.tone[0] * 0.5 + 0.5 * l, b.tone[1] * 0.5 + 0.48 * l, b.tone[2] * 0.5 + 0.45 * l, 0.85);
        }
      }
      buf.grid(base, n, 3);
    }
  }
  if (!fine) return;
  // Loose stones on the tread, more where it is worn and deep.
  const many = Math.floor((tread > 0.35 ? 1 : 0) * (0.4 + 2.2 * b.wear) * R(60) * 2);
  for (let j = 0; j < many; j++) {
    const sz = 0.025 + 0.15 * R(61 + j) ** 3 * (0.5 + b.wear);
    at(w * (0.08 + 0.84 * R(66 + j)), h, tread * (0.3 + 0.6 * R(71 + j)), o);
    rubble(buf, o[0], o[1] + sz * 0.3, o[2], sz, sz * 0.65, sz * (0.7 + 0.5 * R(76 + j)), seed + j * 17, b.tone);
  }
  // Packing stones and mortar wedged in the joint (gypsum mortar, pinkish grey: refs/exterior.md).
  if (next && !next.gap && Math.abs(next.rec - b.rec) < 0.25 && R(80) > 0.45) {
    const g = 0.5 + 0.5 * R(81);
    for (let j = 0; j < 2 + 2 * R(82); j++) {
      const sz = 0.03 + 0.05 * R(83 + j) * (0.4 + b.wear);
      at(w + gr, h * (0.06 + 0.9 * R(87 + j)), 0.06 + 0.05 * R(90 + j) + Math.max(0, next.rec - b.rec), o);
      rubble(buf, o[0], o[1], o[2], sz, sz * 0.8, sz, seed + j * 29, [0.95 * g, 0.9 * g, 0.86 * g], 0.7);
    }
  }
}

/**
 * Makes and drops blocks as you move. Call update(eye) every frame, or a few times a second: each call works for a
 * millisecond or two at most. `sun`: the sun's light; given, the blocks (and whatever lit() is handed) are lit by a
 * twin of it with a shadow map of their own round you, sharp enough for the steps' shadows.
 */
export function createBlocks(scene, material, sun = null) {
  const live = new Map();
  const chunks = [];
  for (let fi = 0; fi < 4; fi++) {
    const f = FACES[fi];
    for (let k0 = 0; k0 < COURSES; k0 += CHUNK_COURSES) {
      const k1 = Math.min(COURSES, k0 + CHUNK_COURSES);
      const half = coreHalf(k0);
      const count = Math.max(1, Math.round((2 * half) / CHUNK_LEN));
      for (let j = 0; j < count; j++) {
        const u0 = -half + (2 * half * j) / count, u1 = -half + (2 * half * (j + 1)) / count;
        const sIn = coreHalf(k1 - 1) - 1.2, sOut = half;
        const xs = [f.nx * sIn + f.tx * u0, f.nx * sOut + f.tx * u1, f.nx * sIn + f.tx * u1, f.nx * sOut + f.tx * u0];
        const zs = [f.nz * sIn + f.tz * u0, f.nz * sOut + f.tz * u1, f.nz * sIn + f.tz * u1, f.nz * sOut + f.tz * u0];
        chunks.push({
          fi, k0, k1, u0: j ? u0 : -1e3, u1: j < count - 1 ? u1 : 1e3, d: Infinity,
          box: [Math.min(...xs), S.levels[k0] - (k0 ? 0 : 0.6), Math.min(...zs), Math.max(...xs), S.levels[k1], Math.max(...zs)],
          blocks: null, want: null,
        });
      }
    }
  }
  const twin = sun ? nearSun(scene, sun) : null;

  function blocksOf(ch) {
    if (ch.blocks) return ch.blocks;
    ch.blocks = [];
    for (let k = ch.k0; k < ch.k1; k++) {
      const rw = row(ch.fi, k);
      rw.blocks.forEach((b, i) => {
        const mid = (b.u0 + b.u1) / 2;
        if (!b.gap && mid >= ch.u0 && mid < ch.u1) ch.blocks.push([rw, i]);
      });
    }
    return ch.blocks;
  }

  /** Makes a chunk block by block, stopping whenever it has had its time. */
  function* make(ch, detail) {
    const buf = new Buf();
    for (const [rw, i] of blocksOf(ch)) {
      nearBlock(buf, rw, i, detail);
      yield null;
    }
    const m = buf.mesh(`blocks-${ch.fi}:${ch.k0}:${ch.u0.toFixed(0)}`, scene);
    m.material = material;
    m.isPickable = false;
    m.freezeWorldMatrix();
    m.doNotSyncBoundingInfo = true;
    if (twin) twin.add([m]);
    const old = live.get(ch);
    if (old) drop(ch, old);
    live.set(ch, { mesh: m, detail });
    m.setEnabled(enabled);
  }

  function drop(ch, l) {
    if (twin) twin.remove(l.mesh);
    l.mesh.dispose();
    live.delete(ch);
  }

  let enabled = true;
  let job = null;
  const planned = new Vector3(1e9, 0, 0);
  let near = [];

  /** What should stand round the eye: the nearest chunks first, fine then coarse, until the triangles are spent. */
  function plan(eye) {
    planned.copyFrom(eye);
    near = [];
    for (const ch of chunks) {
      const [x0, y0, z0, x1, y1, z1] = ch.box;
      const dx = Math.max(x0 - eye.x, 0, eye.x - x1), dy = Math.max(y0 - eye.y, 0, eye.y - y1), dz = Math.max(z0 - eye.z, 0, eye.z - z1);
      ch.d = Math.hypot(dx, dy, dz);
      ch.want = null;
      if (ch.d < REACH + 4) near.push(ch);
    }
    near.sort((a, b) => a.d - b.d);
    let spent = 0;
    for (const ch of near) {
      const n = blocksOf(ch).length;
      const had = live.get(ch)?.detail;
      const detail = ch.d < FINE_REACH + (had === FINE ? 2 : 0) && spent < BUDGET * 0.6 ? FINE : COARSE;
      spent += n * (detail === FINE ? 330 : 62);
      if (spent > BUDGET || ch.d > REACH) break;
      ch.want = detail;
    }
  }

  return {
    chunks,
    /** The near sun's shadows also fall from and on these (the north face's meshes). */
    lit(meshes) {
      twin?.add(meshes);
    },
    get count() {
      return live.size;
    },
    get triangles() {
      let t = 0;
      for (const l of live.values()) t += l.mesh.getTotalIndices() / 3;
      return t;
    },
    get busy() {
      return !!job;
    },
    setEnabled(on) {
      enabled = on;
      for (const l of live.values()) l.mesh.setEnabled(on);
      twin?.setEnabled(on);
    },
    update(eye, ms = 1.8) {
      if (!enabled) return;
      if (Vector3.DistanceSquared(eye, planned) > 1) plan(eye);
      const t0 = performance.now();
      do {
        if (!job) {
          const ch = near.find((c) => c.want && live.get(c)?.detail !== c.want);
          if (!ch) break;
          job = make(ch, ch.want);
        }
        if (job.next().done) job = null;
      } while (performance.now() - t0 < ms);
      // The shell stands aside as far out as every chunk is there; and steps back at once where one isn't.
      const missing = near.find((c) => !live.has(c));
      const target = Math.max(0, missing ? missing.d : REACH);
      state.eye.copyFrom(eye);
      state.radius = target < state.radius ? target : Math.min(target, state.radius + 1.5);
      for (const [ch, l] of live) if (!ch.want && ch.d > state.radius + 1) drop(ch, l);
      twin?.update(eye);
    },
    dispose() {
      for (const [ch, l] of [...live]) drop(ch, l);
    },
  };
}

/** A twin of the sun for what is near you, with a shadow map 80 m across that follows you. */
function nearSun(scene, sun) {
  const light = new DirectionalLight('sun-near', sun.direction.clone(), scene);
  light.includeOnlyWithLayerMask = NEAR_LAYER;
  sun.excludeWithLayerMask = NEAR_LAYER;
  light.shadowFrustumSize = 84;
  light.autoCalcShadowZBounds = false;
  light.shadowMinZ = 1;
  light.shadowMaxZ = 300;
  const gen = new ShadowGenerator(2048, light);
  gen.usePercentageCloserFiltering = true;
  gen.filteringQuality = ShadowGenerator.QUALITY_LOW;
  gen.bias = 0.0006;
  gen.normalBias = 0.02;
  const map = gen.getShadowMap();
  map.refreshRate = 0;
  map.renderList = [];
  const at = new Vector3(1e9, 0, 0);
  let dirty = true, since = 0;
  return {
    add(meshes) {
      for (const m of meshes) {
        m.layerMask |= NEAR_LAYER;
        m.receiveShadows = true;
        map.renderList.push(m);
      }
      dirty = true;
    },
    remove(m) {
      const i = map.renderList.indexOf(m);
      if (i >= 0) map.renderList.splice(i, 1);
    },
    setEnabled(on) {
      light.setEnabled(on);
    },
    update(eye) {
      state.toSun.copyFrom(sun.direction).scaleInPlace(-1).normalize();
      light.diffuse = sun.diffuse;
      light.specular = sun.specular;
      light.intensity = sun.intensity;
      // (A degree of the sun's way is as much as a shadow near you shows.)
      if (Vector3.Dot(light.direction, sun.direction) < 0.99985) {
        light.direction.copyFrom(sun.direction);
        dirty = true;
      }
      if (Vector3.DistanceSquared(eye, at) > 36) dirty = true;
      // Drawn again when you, the sun or the blocks have moved, but not for every chunk that is made.
      since++;
      if (dirty && since > 24) {
        since = 0;
        dirty = false;
        at.copyFrom(eye);
        light.position = eye.subtract(sun.direction.normalizeToNew().scale(140));
        map.resetRefreshCounter();
      }
    },
  };
}

// ---------------------------------------------------------------- as built

/**
 * The casing as finished: four smooth faces of fine limestone to the apex, a course at each of Petrie's levels, the
 * doorway left open on the north face. `capstone`, a mesh of its own, is the topmost stone: what covered it, if
 * anything did, is not known (casing.capstone.material = electrum(scene) for the conjecture).
 */
export function buildCasing(scene) {
  const p = [], n = [], uv = [], courses = [], idx = [];
  const top = S.levels.length - 1;
  // Above the last surviving course the courses are unknown: carry on at the last course's height to the apex.
  const levels = [...S.levels];
  const last = levels[top] - levels[top - 1];
  const CAP = 1.4; // the capstone's height (estimated)
  while (levels[levels.length - 1] + last < S.apex - CAP) levels.push(levels[levels.length - 1] + last);
  levels[levels.length - 1] = S.apex - CAP;
  const door = { x: ENTRANCE.x, y0: 668.2 * 0.0254, width: 41.53 * 0.0254, height: (47.24 * 0.0254) / Math.cos((26.52 * Math.PI) / 180) };
  const cos = Math.cos(S.slope), sin = Math.sin(S.slope);
  for (let fi = 0; fi < 4; fi++) {
    const f = FACES[fi];
    for (let k = 0; k < levels.length - 1; k++) {
      const y0 = k === 0 ? -S.pavement.thick : levels[k], y1 = levels[k + 1];
      const h0 = casingHalf(y0), h1 = casingHalf(y1);
      let segs = [[-h0, h0, -h1, h1]];
      if (fi === 0 && y1 > door.y0 && y0 < door.y0 + door.height) segs = [[-h0, door.x - door.width / 2, -h1, door.x - door.width / 2], [door.x + door.width / 2, h0, door.x + door.width / 2, h1]];
      for (const [a0, b0, a1, b1] of segs) {
        const base = p.length / 3;
        for (const [u, s, y] of [[a0, h0, y0], [b0, h0, y0], [b1, h1, y1], [a1, h1, y1]]) {
          p.push(f.nx * s + f.tx * u, y, f.nz * s + f.tz * u);
          n.push(f.nx * sin, cos, f.nz * sin);
          uv.push(u / TILE, y / sin / TILE);
          courses.push(u, (y - y0) / sin, (y1 - y0) / sin, k + fi * 300);
        }
        idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
      }
    }
  }
  // The doorway: the passage running down into the dark behind it.
  {
    const hw = door.width / 2, dn = Math.tan((26.52 * Math.PI) / 180);
    const z = (y) => casingHalf(y);
    const P = (dx, y, inn) => [door.x + dx, y - inn * dn, z(y) - inn];
    const yb = door.y0, yt = door.y0 + door.height;
    const quad = (pts, nn) => {
      const base = p.length / 3;
      pts.forEach((q, i) => {
        p.push(...q);
        n.push(...nn);
        uv.push(q[0] / TILE, q[1] / TILE);
        // Dark from its mouth in; its end wall all dark.
        courses.push(0, i > 1 || nn[2] ? 1 : 0, 1, -1);
      });
      idx.push(base, base + 2, base + 1, base, base + 3, base + 2, base, base + 1, base + 2, base, base + 2, base + 3);
    };
    const D = 4;
    quad([P(hw, yb, 0), P(-hw, yb, 0), P(-hw, yb, D), P(hw, yb, D)], [0, 1, 0]);
    quad([P(-hw, yb, 0), P(-hw, yt, 0), P(-hw, yt, D), P(-hw, yb, D)], [1, 0, 0]);
    quad([P(hw, yt, 0), P(hw, yb, 0), P(hw, yb, D), P(hw, yt, D)], [-1, 0, 0]);
    quad([P(-hw, yt, 0), P(hw, yt, 0), P(hw, yt, D), P(-hw, yt, D)], [0, -1, 0]);
    quad([P(-hw, yb, D), P(hw, yb, D), P(hw, yt, D), P(-hw, yt, D)], [0, 0, 1]);
  }
  const make = (name, pos, nor, uvs, cs, ind) => {
    const m = new Mesh(name, scene);
    const vd = new VertexData();
    vd.positions = new Float32Array(pos);
    vd.normals = new Float32Array(nor);
    vd.uvs = new Float32Array(uvs);
    vd.indices = new Uint32Array(ind);
    vd.applyToMesh(m);
    m.setVerticesBuffer(new VertexBuffer(scene.getEngine(), new Float32Array(cs), 'courses', false, false, 4));
    return m;
  };
  const m = make('casing', p, n, uv, courses, idx);
  // The capstone.
  const cp = [], cn = [], cu = [], cc = [], ci = [];
  const y0 = S.apex - CAP, h = casingHalf(y0);
  for (const f of FACES) {
    const base = cp.length / 3;
    for (const [u, s, y] of [[-h, h, y0], [h, h, y0], [0, 0, S.apex]]) {
      cp.push(f.nx * s + f.tx * u, y, f.nz * s + f.tz * u);
      cn.push(f.nx * sin, cos, f.nz * sin);
      cu.push(u / TILE, y / TILE);
      cc.push(0, 0.5, 1, 9999);
    }
    ci.push(base, base + 2, base + 1);
  }
  m.capstone = make('capstone', cp, cn, cu, cc, ci);
  m.capstone.parent = m;
  return m;
}
