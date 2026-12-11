// The place: the Colossi of Memnon on the Theban plain, the land to the horizon, the trees, the houses along the road.
// x is east, y up, z north; the point half way between the statues is the origin.
import { Mesh, MeshBuilder, Quaternion, Matrix, StandardMaterial, Texture, VertexBuffer, VertexData, Vector3 } from '@babylonjs/core';
import sitePlan from './site.json';

const BASE = import.meta.env.BASE_URL;
const bytes = async (url) => {
  const r = await fetch(BASE + url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.arrayBuffer();
};
/** The statues face east of south-east. */
export const FACING = (116 * Math.PI) / 180;
const FX = Math.sin(FACING), FZ = Math.cos(FACING);
/** From the statues' own frame (x to your left as you face them, z towards you) to the place's. */
export const local = (x, z, y = 0) => new Vector3(x * FZ + z * FX, y, -x * FX + z * FZ);
/** Where you stand, and what you face. */
export const STAND = local(-1.5, 33);
export const FACE = local(-1.5, 0, 6.5);
/** The tree that the Sun shines through, and the sheet under it. */
export const TREE = local(-13.4, 29.6), SHEET = local(-11.8, 30.3);

const rand = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Gathers triangles for one mesh. */
function heap() {
  const P = [], N = [], U = [], A = [], C = [], I = [];
  return {
    P, N, U, A, C, I,
    v(p, n, u, a = 1) { P.push(...p); N.push(...n); U.push(...u); A.push(a); return P.length / 3 - 1; },
    vc(p, n, c, a = 1) { P.push(...p); N.push(...n); C.push(...c, a); return P.length / 3 - 1; },
    quad(a, b, c, d) { I.push(a, b, c, a, c, d); },
    mesh(name, scene, material, { colors = false } = {}) {
      const m = new Mesh(name, scene);
      const d = new VertexData();
      Object.assign(d, { positions: P, normals: N, indices: I });
      if (colors) d.colors = C; else d.uvs = U;
      d.applyToMesh(m);
      if (!colors) m.setVerticesBuffer(new VertexBuffer(scene.getEngine(), new Float32Array(A), 'ao', false, false, 1));
      m.material = material;
      still(m);
      return m;
    },
  };
}
function still(m) {
  m.isPickable = false;
  m.doNotSyncBoundingInfo = true;
  m.freezeWorldMatrix();
}

// ---- the statues
function statue(name, buf, scene, material) {
  const len = new DataView(buf).getUint32(0, true);
  const { n, t, lo, span } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  let at = 4 + len;
  const q = new Uint16Array(buf, at, n * 4); at += n * 8;
  const nn = new Int8Array(buf, at, n * 4); at += n * 4;
  const uv = new Uint16Array(buf, at, n * 2); at += n * 4;
  const idx = new Uint32Array(buf, at, t * 3);
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), A = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      P[i * 3 + k] = lo[k] + (q[i * 4 + k] / 65535) * span[k];
      N[i * 3 + k] = nn[i * 4 + k] / 127;
    }
    A[i] = q[i * 4 + 3] / 65535;
    U[i * 2] = uv[i * 2] / 65535;
    U[i * 2 + 1] = uv[i * 2 + 1] / 65535;
  }
  const m = new Mesh(name, scene);
  Object.assign(new VertexData(), { positions: P, normals: N, uvs: U, indices: idx }).applyToMesh(m);
  m.setVerticesBuffer(new VertexBuffer(scene.getEngine(), A, 'ao', false, false, 1));
  m.material = material;
  material.backFaceCulling = false;
  m.rotation.y = FACING;
  m.position = name === 'south' ? local(10.95, 0, -0.45) : local(-10.95, 0, -0.3);
  m.computeWorldMatrix(true);
  return m;
}

// ---- the land
async function land(scene, material) {
  const load = async (n) => new Int16Array(await bytes(`land/${n}.bin`));
  const [near, far] = await Promise.all([load('near'), load('far')]);
  const out = [];
  const grid = (h, m, stepM, chunks, skip, hole) => {
    const half = ((m - 1) * stepM) / 2;
    const hy = (i, j) => { const x = -half + j * stepM, z = half - i * stepM, d2 = x * x + z * z; return h[i * m + j] / 10 - (d2 * 0.87) / (2 * 6371000); };
    const size = (m - 1) / chunks;
    for (let a = 0; a < chunks; a++) for (let b = 0; b < chunks; b++) {
      const P = [], N = [], I = [];
      const w = size + 1;
      for (let i = 0; i <= size; i++) for (let j = 0; j <= size; j++) {
        const r = a * size + i, c = b * size + j;
        P.push(-half + c * stepM, hy(r, c), half - r * stepM);
        const r0 = Math.max(0, r - 1), r1 = Math.min(m - 1, r + 1), c0 = Math.max(0, c - 1), c1 = Math.min(m - 1, c + 1);
        const nx = -(hy(r, c1) - hy(r, c0)) / ((c1 - c0) * stepM), nz = (hy(r1, c) - hy(r0, c)) / ((r1 - r0) * stepM), l = Math.hypot(nx, 1, nz);
        N.push(nx / l, 1 / l, nz / l);
        if (i < size && j < size) {
          const x = -half + (c + 0.5) * stepM, z = half - (r + 0.5) * stepM;
          if (skip && Math.max(Math.abs(x), Math.abs(z)) < skip) continue;
          if (hole?.(x, z)) continue;
          const q = i * w + j;
          I.push(q, q + 1, q + w, q + 1, q + w + 1, q + w);
        }
      }
      if (!I.length) continue;
      const g = new Mesh(`land-${stepM}-${a}-${b}`, scene);
      Object.assign(new VertexData(), { positions: P, normals: N, indices: I }).applyToMesh(g);
      g.material = material;
      still(g);
      out.push(g);
    }
  };
  // The hills behind the statues, twice as fine, their cliffs sharpened (terrain.py): 20 m apart, 211 by 241.
  const hill = (h) => {
    const W = 211, H = 241, ROWS = 4, COLS = 3;
    const hy = (i, j) => { const x = -3900 + j * 20, z = 3900 - i * 20; return h[i * W + j] / 10 - ((x * x + z * z) * 0.87) / (2 * 6371000); };
    for (let a = 0; a < ROWS; a++) for (let b = 0; b < COLS; b++) {
      const P = [], N = [], I = [], nr = 60, nc = 70;
      for (let i = 0; i <= nr; i++) for (let j = 0; j <= nc; j++) {
        const r = a * nr + i, c = b * nc + j;
        P.push(-3900 + c * 20, hy(r, c), 3900 - r * 20);
        const r0 = Math.max(0, r - 1), r1 = Math.min(H - 1, r + 1), c0 = Math.max(0, c - 1), c1 = Math.min(W - 1, c + 1);
        const nx = -(hy(r, c1) - hy(r, c0)) / ((c1 - c0) * 20), nz = (hy(r1, c) - hy(r0, c)) / ((r1 - r0) * 20), l = Math.hypot(nx, 1, nz);
        N.push(nx / l, 1 / l, nz / l);
        if (i < nr && j < nc) { const q = i * (nc + 1) + j; I.push(q, q + 1, q + nc + 1, q + 1, q + nc + 2, q + nc + 1); }
      }
      const g = new Mesh(`hill-${a}-${b}`, scene);
      Object.assign(new VertexData(), { positions: P, normals: N, indices: I }).applyToMesh(g);
      g.material = material;
      still(g);
      out.push(g);
    }
  };
  material.backFaceCulling = false;
  grid(near, 281, 30, 8, 0, (x, z) => x > -3900 && x < 300 && z > -900 && z < 3900);
  hill(new Int16Array(await bytes('land/hill.bin')));
  // Further out, every other height is enough.
  const wide = new Int16Array(101 * 101);
  for (let i = 0; i < 101; i++) for (let j = 0; j < 101; j++) wide[i * 101 + j] = far[i * 2 * 201 + j * 2];
  grid(wide, 101, 600, 5, 4200);
  // The ground's height, from the near grid.
  const at = (x, z) => {
    const c = Math.min(279.99, Math.max(0, (x + 4200) / 30)), r = Math.min(279.99, Math.max(0, (4200 - z) / 30)), i = Math.floor(r), j = Math.floor(c), u = r - i, w = c - j;
    const H = (a, b) => near[a * 281 + b] / 10;
    return (H(i, j) * (1 - w) + H(i, j + 1) * w) * (1 - u) + (H(i + 1, j) * (1 - w) + H(i + 1, j + 1) * w) * u;
  };
  return { meshes: out, at };
}

// ---- plants: leaves from one picture (tree, palm frond, crop, bark: plants.py)
const CELL = { tree: [0, 0], frond: [0.5, 0], crop: [0, 0.5], bark: [0.5, 0.5] };
const inCell = (c, u, v) => [CELL[c][0] + (0.006 + u * 0.988) * 0.5, CELL[c][1] + (0.006 + v * 0.988) * 0.5];
function tube(h, pts, radii, sides, ao = 1) {
  const rings = pts.map((p, i) => {
    const ring = [];
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
      ring.push(h.v([p[0] + x * radii[i], p[1], p[2] + z * radii[i]], [x, 0, z], inCell('bark', k / sides, (i % 2)), ao));
    }
    return ring;
  });
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) h.quad(rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]);
}
function card(h, centre, size, right, up, n, cell, ao) {
  const p = (a, b) => [0, 1, 2].map((k) => centre[k] + right[k] * a * size[0] + up[k] * b * size[1]);
  const q = [[-0.5, -0.5, 0, 1], [0.5, -0.5, 1, 1], [0.5, 0.5, 1, 0], [-0.5, 0.5, 0, 0]].map(([a, b, u, v]) => h.v(p(a, b), n, inCell(cell, u, v), ao));
  h.quad(...q);
}
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function palm(r) {
  const h = heap();
  const H = 6.2, pts = [], rad = [];
  for (let i = 0; i <= 3; i++) { pts.push([0.35 * (i / 3) ** 2, (H * i) / 3, 0]); rad.push(0.25 - 0.07 * (i / 3)); }
  tube(h, pts, rad, 6, 0.75);
  for (let k = 0; k < 26; k++) {
    const a = k * 2.399 + r() * 0.3, t = k / 25;
    let pitch = 1.35 - 1.75 * t ** 0.9;
    const L = 2.7 + r() * 0.7, n = 3, w = 0.62 + 0.1 * r();
    let x = 0.35, y = H - 0.1, o = 0.1;
    const ids = [];
    for (let i = 0; i <= n; i++) {
      const s = [Math.cos(a), Math.sin(a)], side = [-s[1], s[0]];
      const nx = [-Math.sin(pitch) * s[0], Math.cos(pitch), -Math.sin(pitch) * s[1]];
      const ao = 0.45 + 0.55 * (i / n) * (1 - 0.4 * t);
      const q = [];
      for (const e of [-1, 0, 1]) q.push(h.v([x + o * s[0] + side[0] * w * e, y - Math.abs(e) * 0.22 * w, o * s[1] + side[1] * w * e], norm([nx[0] + side[0] * e * 0.5, nx[1], nx[2] + side[1] * e * 0.5]), inCell('frond', i / n, 0.5 + e * 0.5), ao));
      ids.push(q);
      o += Math.cos(pitch) * (L / n);
      y += Math.sin(pitch) * (L / n);
      pitch -= 0.48 + 0.10 * i;
    }
    for (let i = 0; i < n; i++) for (let e = 0; e < 2; e++) h.quad(ids[i][e], ids[i + 1][e], ids[i + 1][e + 1], ids[i][e + 1]);
  }
  return h;
}
function tree(r, { cards = 34, size = 2.0, wide = 2.5, tall = 1.75, high = 3.5, trunk = true, branches = 0 } = {}) {
  const h = heap();
  if (trunk) tube(h, [[0, -0.2, 0], [0.08, high * 0.35, 0.05], [0.2, high * 0.7, 0.1]], [0.26, 0.2, 0.13].map((v) => v * (branches ? 0.72 : 1)), branches ? 9 : 6, 0.6);
  for (let k = 0; k < branches; k++) {
    const a = k * 2.4, w = wide * (0.5 + 0.35 * r()), b = high * (0.45 + 0.25 * r());
    tube(h, [[0.1, b, 0.05], [Math.cos(a) * w * 0.5, b + (high - b) * 0.75, Math.sin(a) * w * 0.5], [Math.cos(a) * w, high + 0.3 * r(), Math.sin(a) * w]], [0.085, 0.05, 0.018], 6, 0.6);
  }
  for (let k = 0; k < cards; k++) {
    const y = 1 - (2 * (k + 0.5)) / cards, f = k * 2.39996, q = Math.sqrt(1 - y * y);
    const d = [Math.cos(f) * q, y, Math.sin(f) * q], far = 0.55 + 0.45 * Math.sqrt(r()), lump = 1 + 0.2 * Math.sin(f * 3.1);
    const c = [d[0] * wide * far * lump, high + d[1] * tall * far, d[2] * wide * far * lump];
    const n = norm([d[0] + (r() - 0.5) * 0.9, d[1] + 0.25 + (r() - 0.5) * 0.9, d[2] + (r() - 0.5) * 0.9]);
    const ref = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let rt = norm(cross(ref, n)), up = cross(n, rt);
    const a = r() * 6.28, ca = Math.cos(a), sa = Math.sin(a);
    [rt, up] = [rt.map((v, i) => v * ca + up[i] * sa), up.map((v, i) => v * ca - rt[i] * sa)];
    const s = size * (0.75 + 0.5 * r());
    card(h, c, [s, s], rt, up, norm([d[0], d[1] + 0.35, d[2]]), 'tree', (0.35 + 0.65 * far) * (0.62 + 0.38 * (d[1] * 0.5 + 0.5)));
  }
  return h;
}
function crop(r, n, w, t, cell = 'crop', ao = 0.8) {
  const h = heap();
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI + r() * 0.3;
    card(h, [(r() - 0.5) * w * 0.2, t / 2, (r() - 0.5) * w * 0.2], [w, t], [Math.cos(a), 0, Math.sin(a)], [0, 1, 0], norm([-Math.sin(a) * 0.4, 1, Math.cos(a) * 0.4]), cell, ao);
  }
  return h;
}

async function plants(scene, leaf, plain, at) {
  const rec = new Int16Array(await bytes('land/plants.bin'));
  const r = rand(5);
  const kinds = [palm(r), tree(r, { cards: 46, size: 1.7, wide: 3.0, tall: 1.9, high: 2.9 }), crop(r, 3, 2.6, 1.9), crop(r, 3, 8.5, 5.2, 'tree', 0.7), null, tree(r, { cards: 12, size: 1.35, wide: 0.95, tall: 0.6, high: 0.65, trunk: false })];
  const names = ['palms', 'trees', 'crops', 'far-trees', 'stones', 'bushes'];
  const lists = names.map(() => []);
  for (let i = 0; i < rec.length; i += 6) lists[rec[i]].push([rec[i + 1] / 10, rec[i + 3] / 10, rec[i + 2] / 10, rec[i + 4] / 1000, rec[i + 5] / 1000]);
  const out = {};
  kinds.forEach((h, k) => {
    const m = h ? h.mesh(names[k], scene, leaf) : stoneMesh(scene, plain, r);
    const list = lists[k], buf = new Float32Array(list.length * 16);
    list.forEach(([x, y, z, s, a], i) => Matrix.Compose(new Vector3(s, s * (k === 4 ? 0.7 : 0.9 + 0.2 * r()), s), Quaternion.RotationAxis(Vector3.Up(), a), new Vector3(x, y, z)).copyToArray(buf, i * 16));
    m.unfreezeWorldMatrix();
    m.thinInstanceSetBuffer('matrix', buf, 16, true);
    m.alwaysSelectAsActiveMesh = true;
    m.freezeWorldMatrix();
    out[names[k]] = m;
  });
  const gl = scene.getEngine()._gl;
  const near = tree(rand(11), { cards: 125, size: 1.12, wide: 3.3, tall: 1.4, high: 5.0, branches: 9 }).mesh('near-tree', scene, leaf);
  near.unfreezeWorldMatrix();
  near.position.copyFrom(TREE);
  near.position.y = at(TREE.x, TREE.z);
  near.freezeWorldMatrix();
  out.nearTree = near;
  for (const m of Object.values(out)) if (m.material === leaf) {
    // Leaves' edges by the eye buffer's own samples, so they hold still (as in /wall).
    m.onBeforeRenderObservable.add(() => gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE));
    m.onAfterRenderObservable.add(() => gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE));
  }
  return out;
}
function stoneMesh(scene, plain, r) {
  const s = MeshBuilder.CreateIcoSphere('stones', { radius: 0.5, subdivisions: 2, flat: false }, scene);
  const p = s.getVerticesData('position'), c = [];
  for (let i = 0; i < p.length; i += 3) {
    // A broken block: pushed out towards a box.
    const m = Math.max(Math.abs(p[i]), Math.abs(p[i + 1]), Math.abs(p[i + 2]));
    const k = 0.34 / Math.max(0.2, m) + 0.3, j = 0.94 + 0.12 * Math.abs(Math.sin(p[i] * 31 + p[i + 1] * 17 + p[i + 2] * 23));
    p[i] *= k * j; p[i + 1] *= k * 0.8 * j; p[i + 2] *= k * 0.75 * j;
    c.push(0.70, 0.60, 0.48, p[i + 1] < -0.1 ? 0.5 : 1);
  }
  s.setVerticesData('position', p);
  const n = [];
  VertexData.ComputeNormals(p, s.getIndices(), n);
  s.setVerticesData('normal', n);
  s.setVerticesData('color', c, false, 4);
  s.material = plain;
  still(s);
  return s;
}

// ---- what people have built
function works(scene, plain, at) {
  const h = heap();
  const r = rand(21);
  const box = (x0, x1, y0, y1, z0, z1, to, c) => {
    const faces = [[[0, 0, -1], [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]]], [[0, 0, 1], [[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]]], [[-1, 0, 0], [[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]]], [[1, 0, 0], [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]]], [[0, 1, 0], [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]]];
    for (const [n, q] of faces) h.quad(...q.map((p) => h.vc(to(p), to(n, true), c)));
  };
  // The rope fence: rough posts, a stone at each foot, a rope between.
  const post = (p) => {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * 6.283, b = ((k + 1) / 6) * 6.283, v = (t, y, rad) => [p.x + Math.cos(t) * rad, p.y + y, p.z + Math.sin(t) * rad], n = (t) => [Math.cos(t), 0, Math.sin(t)];
      h.quad(h.vc(v(a, -0.1, 0.045), n(a), [0.45, 0.36, 0.26], 0.7), h.vc(v(b, -0.1, 0.045), n(b), [0.45, 0.36, 0.26], 0.7), h.vc(v(b, 1.05, 0.035), n(b), [0.52, 0.42, 0.31]), h.vc(v(a, 1.05, 0.035), n(a), [0.52, 0.42, 0.31]));
    }
  };
  const ring = [[22, 13.5], [-22, 13.5], [-22, -8], [22, -8], [22, 13.5]];
  for (let i = 0; i < 4; i++) {
    const [a, b] = [ring[i], ring[i + 1]], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3.4);
    for (let k = 0; k < n; k++) {
      const u = k / n, u2 = (k + 1) / n, p = local(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u), q = local(a[0] + (b[0] - a[0]) * u2, a[1] + (b[1] - a[1]) * u2);
      post(p);
      const sag = 0.12 + 0.1 * r(), S = 8, across = norm([q.z - p.z, 0, p.x - q.x]);
      let prev = null;
      for (let j = 0; j <= S; j++) {
        const t = j / S, c = Vector3.Lerp(p, q, t), y = 0.93 - sag * 4 * t * (1 - t);
        const ids = [0, 1, 2, 3, 4].map((e) => { const g = (e / 5) * 6.283, ca = Math.cos(g), sa = Math.sin(g); return h.vc([c.x + across[0] * ca * 0.014, y + sa * 0.014, c.z + across[2] * ca * 0.014], [across[0] * ca, sa, across[2] * ca], [0.72, 0.66, 0.55]); });
        if (prev) for (let e = 0; e < 5; e++) h.quad(prev[e], prev[(e + 1) % 5], ids[(e + 1) % 5], ids[e]);
        prev = ids;
      }
    }
  }
  // A white sheet on the ground, under the tree.
  {
    const c = SHEET, f = [FX, 0, FZ], s = [FZ, 0, -FX], y = at(c.x, c.z) + 0.03;
    const p = (a, b) => [c.x + s[0] * a + f[0] * b, y, c.z + s[2] * a + f[2] * b];
    h.quad(...[[-1.1, -0.8], [1.1, -0.8], [1.1, 0.8], [-1.1, 0.8]].map(([a, b]) => h.vc(p(a, b), [0, 1, 0], [0.93, 0.92, 0.9])));
  }
  // Houses of the village, from the map; their heights and colours are guesses.
  const paints = [[0.74, 0.65, 0.53], [0.68, 0.58, 0.46], [0.77, 0.70, 0.60], [0.63, 0.53, 0.43], [0.78, 0.73, 0.65], [0.66, 0.67, 0.66], [0.70, 0.60, 0.50]];
  for (const q of sitePlan.houses) {
    const cx = q.reduce((a, p) => a + p[0], 0) / q.length, cz = q.reduce((a, p) => a + p[1], 0) / q.length, y0 = at(cx, cz) - 0.5;
    const high = 3.2 * (1 + Math.floor(r() * 2.3)) + 0.9, c = paints[Math.floor(r() * paints.length)];
    let area = 0;
    q.forEach((p, i) => { const b = q[(i + 1) % q.length]; area += p[0] * b[1] - b[0] * p[1]; });
    const pts = area > 0 ? q : [...q].reverse();
    const roof = pts.map((p) => h.vc([p[0], y0 + high - 0.35, p[1]], [0, 1, 0], [0.70, 0.64, 0.54]));
    for (let i = 1; i + 1 < roof.length; i++) h.I.push(roof[0], roof[i], roof[i + 1]);
    pts.forEach((p, i) => {
      const b = pts[(i + 1) % pts.length], dx = b[0] - p[0], dz = b[1] - p[1], l = Math.hypot(dx, dz);
      if (l < 0.5) return;
      const n = [dz / l, 0, -dx / l];
      h.quad(...[[p, 0, 0.7], [b, 0, 0.7], [b, high, 1], [p, high, 1]].map(([v, y, a]) => h.vc([v[0], y0 + y, v[1]], n, c, a)));
      const k = Math.floor(l / 2.8);
      for (let s = 0; s < k; s++) for (let y = 1.6; y + 1.5 < high; y += 3.2) {
        if (r() < 0.3) continue;
        const t = (s + 0.5) / k, m = [p[0] + dx * t + n[0] * 0.05, p[1] + dz * t + n[2] * 0.05], g = [dx / l * 0.42, dz / l * 0.42];
        h.quad(...[[-1, 0], [1, 0], [1, 1.15], [-1, 1.15]].map(([e, yy]) => h.vc([m[0] + g[0] * e, y0 + 0.5 + y + yy, m[1] + g[1] * e], n, [0.26, 0.22, 0.19])));
      }
    });
  }
  // The road and the car park's track, and the low wall of rubble along the road.
  const strip = (pts, w, y, c, high = 0) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const cuts = Math.ceil(l / 25);
      for (let k = 0; k < cuts; k++) {
        const p = [a[0] + ((b[0] - a[0]) * k) / cuts, a[1] + ((b[1] - a[1]) * k) / cuts], q = [a[0] + ((b[0] - a[0]) * (k + 1)) / cuts, a[1] + ((b[1] - a[1]) * (k + 1)) / cuts];
        const n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
        const v = (o, e, yy, nn) => h.vc([o[0] + n[0] * e * w * 0.5, at(o[0], o[1]) + yy, o[1] + n[1] * e * w * 0.5], nn, c);
        h.quad(v(p, -1, y, [0, 1, 0]), v(q, -1, y, [0, 1, 0]), v(q, 1, y, [0, 1, 0]), v(p, 1, y, [0, 1, 0]));
        if (high) for (const e of [-1, 1]) h.quad(v(p, e, -0.2, [n[0] * e, 0, n[1] * e]), v(q, e, -0.2, [n[0] * e, 0, n[1] * e]), v(q, e, y, [n[0] * e, 0, n[1] * e]), v(p, e, y, [n[0] * e, 0, n[1] * e]));
      }
    }
  };
  for (const [w, q] of sitePlan.roads) strip(q.filter((p) => Math.hypot(...p) < 420), w, 0.2, [0.46, 0.44, 0.42]);
  strip([[-60, 2], [10, -35], [26, -43]], 0.5, 0.75, [0.66, 0.56, 0.43], 1);
  return h.mesh('works', scene, plain, { colors: true });
}

export async function createSite(scene, materials, progress) {
  const land1 = materials.make('LAND'), stoneS = materials.make('STONE'), stoneN = materials.make('STONE'), plain = materials.make('PLAIN'), leaf = materials.make('LEAF');
  const ground = await land(scene, land1);
  progress(0.3);
  const built = works(scene, plain, ground.at);
  const [green, south, north] = await Promise.all([
    plants(scene, leaf, plain, ground.at),
    bytes('models/south.bin').then((b) => statue('south', b, scene, stoneS)),
    bytes('models/north.bin').then((b) => statue('north', b, scene, stoneN)),
  ]);
  for (const [m, n] of [[stoneS, 'south'], [stoneN, 'north']]) {
    const t = new Texture(`${BASE}models/${n}.ktx2`, scene, { invertY: false });
    t.anisotropicFilteringLevel = 4;
    m.setTexture('map', t);
    t.onLoadObservable.add(() => progress(n === 'south' ? 0.7 : 0.9));
  }
  south.freezeWorldMatrix();
  north.freezeWorldMatrix();
  south.isPickable = north.isPickable = false;
  for (const m of [south, north, built, green.stones]) materials.cast(m);
  for (const m of [green.nearTree, green.palms, green.trees, green.bushes]) materials.cast(m, true);
  // What you walk on: one flat square, for the headset's floor and for taps.
  const floor = MeshBuilder.CreateGround('floor', { width: 150, height: 130 }, scene);
  floor.position.copyFrom(local(0, 25));
  floor.rotation.y = FACING;
  floor.position.y = 0.01;
  const unseen = new StandardMaterial('floor', scene);
  unseen.disableColorWrite = unseen.disableDepthWrite = unseen.disableLighting = true;
  floor.material = unseen;
  floor.computeWorldMatrix(true);
  return { ground, floor, south, north, green, built, seen: [...ground.meshes, south, north, built, ...Object.values(green)] };
}
/** Whether you may stand here: round the rope, not over it. */
export function free(x, z) {
  // Back into the statues' frame.
  const lx = x * FZ - z * FX, lz = x * FX + z * FZ;
  if (Math.abs(lx) < 22.7 && lz > -8.7 && lz < 14.2) return false;
  return Math.abs(lx) < 60 && lz > -30 && lz < 62 && Math.hypot(x - TREE.x, z - TREE.z) > 0.6;
}
