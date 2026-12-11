// soup.bin (prep.py) -> the station at three levels of detail, with the light that reaches each place worked out ahead.
//   node pack.mjs <out folder> <app's public/station folder>
// Level 0 is drawn within arm's reach to about 14 m, with the model's own pictures; 1 and 2 beyond, from one sheet of
// small copies of them (textures.mjs). A mesh is one cell (9 m square, seen from above) and, at level 0, one picture set.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const [out, dest] = process.argv.slice(2);
fs.mkdirSync(dest, { recursive: true });
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const meta = JSON.parse(fs.readFileSync(`${out}/soup.json`)), grid = JSON.parse(fs.readFileSync(`${out}/grid.json`));
const raw = fs.readFileSync(`${out}/soup.bin`);
const T = meta.tris;
const f32 = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
const P = f32.subarray(0, T * 9), N = f32.subarray(T * 9, T * 18), U = f32.subarray(T * 18, T * 24);
const SCALE = 52;                    // metres a 16-bit position spans each way
const TILE = 8;                      // the sheet is 8 by 8
const PALETTE = 63;                  // its last tile: one flat square per set, for pictures that repeat

// ---- the light from below, and from all round, that gets to a place
const vox = fs.readFileSync(`${out}/voxels.bin`);
const [vx, vy, vz] = grid.voxels, h = grid.voxel, lo = grid.lo;
const solid = (x, y, z) => {
  const i = ((x - lo[0]) / h) | 0, j = ((y - lo[1]) / h) | 0, k = ((z - lo[2]) / h) | 0;
  return i >= 0 && j >= 0 && k >= 0 && i < vx && j < vy && k < vz && vox[(i * vy + j) * vz + k] > 0;
};
const sphere = (n, cosMin, down) => Array.from({ length: n }, (_, i) => {
  const c = 1 - (1 - cosMin) * ((i + 0.5) / n), s = Math.sqrt(1 - c * c), a = i * 2.399963;
  return [s * Math.cos(a), down ? -c : c, s * Math.sin(a)];
});
const EARTH = sphere(36, Math.cos((69.7 * Math.PI) / 180), true), ALL = sphere(60, -1, false);
const STEPS = [0.28, 0.45, 0.65, 0.9, 1.2, 1.6, 2.1, 2.8, 3.7, 5, 6.5, 8.5, 11, 14];
function light(p, n) {
  const o = [p[0] + n[0] * 0.2, p[1] + n[1] * 0.2, p[2] + n[2] * 0.2];
  const open = (d, far) => {
    for (const s of STEPS) { if (s > far) break; if (solid(o[0] + d[0] * s, o[1] + d[1] * s, o[2] + d[2] * s)) return 0; }
    return 1;
  };
  let e = 0, best = 0, a = 0, w = 0;
  for (const d of EARTH) { const c = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (c > 0) e += c * open(d, 15); }
  for (const d of ALL) { const c = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (c > 0.05) { w += c; a += c * open(d, 4); } }
  const solidAngle = 2 * Math.PI * (1 - Math.cos((69.7 * Math.PI) / 180));
  return [Math.min(1, (e / EARTH.length) * solidAngle / Math.PI), w ? a / w : 1];
}

// ---- one mesh
function weld(tris, tint) {
  const map = new Map(), pos = [], nor = [], uv = [], ids = [], idx = [];
  for (const t of tris) for (let c = 0; c < 3; c++) {
    const p = t * 9 + c * 3, q = t * 6 + c * 2;
    const [u, v, id] = tint(t, U[q], U[q + 1]);
    const key = `${Math.round(P[p] * 1000)},${Math.round(P[p + 1] * 1000)},${Math.round(P[p + 2] * 1000)},${Math.round(N[p] * 12)},${Math.round(N[p + 1] * 12)},${Math.round(N[p + 2] * 12)},${Math.round(u * 4096)},${Math.round(v * 4096)}`;
    let i = map.get(key);
    if (i === undefined) {
      map.set(key, (i = pos.length / 3));
      pos.push(P[p], P[p + 1], P[p + 2]); nor.push(N[p], N[p + 1], N[p + 2]); uv.push(u, v); ids.push(id);
    }
    idx.push(i);
  }
  return { pos: new Float32Array(pos), nor, uv, ids, idx: new Uint32Array(idx) };
}
function simplify(m, error, uvW, level) {
  if (level === 2) {
    // Far off only the outline matters: loose small things go, then whatever the shape can spare.
    const pruned = MeshoptSimplifier.simplifyPrune(m.idx, m.pos, 3, 0.12 / MeshoptSimplifier.getScale(m.pos, 3));
    m = { ...m, idx: pruned };
  }
  const n = m.pos.length / 3;
  const attr = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) attr.set([m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2], m.uv[i * 2], m.uv[i * 2 + 1]], i * 5);
  const nw = error * (level ? 0.15 : 0.4);
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(m.idx, m.pos, 3, attr, 5, [nw, nw, nw, uvW, uvW], null, 0, error, ['ErrorAbsolute', 'Prune', 'Permissive']);
  return idx;
}
const chunks = [];
let bytes = 0;
const put = (buf) => { const at = bytes; chunks.push(Buffer.from(buf)); bytes += buf.length; const pad = (4 - (bytes % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); bytes += pad; } return [at, buf.length]; };
const clamp8 = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
const s16 = (x) => Math.max(-32767, Math.min(32767, Math.round((x / SCALE) * 32767)));
let lightCount = 0;
function pack(m, idx, uvScale, turns) {
  if (!idx.length) return null;
  idx = new Uint32Array(idx);
  const [remap, count] = MeshoptEncoder.reorderMesh(idx, true, true);
  const v = new DataView(new ArrayBuffer(count * 20));
  for (let i = 0; i < remap.length; i++) {
    const to = remap[i];
    if (to === 0xffffffff) continue;
    const o = to * 20, p = [...m.pos.subarray(i * 3, i * 3 + 3)], n = m.nor.slice(i * 3, i * 3 + 3);
    const l = Math.hypot(...n) || 1;
    for (let c = 0; c < 3; c++) { v.setInt16(o + c * 2, s16(p[c]), true); n[c] /= l; v.setInt8(o + 8 + c, Math.round(n[c] * 127)); }
    v.setUint16(o + 12, Math.max(0, Math.min(65535, Math.round(m.uv[i * 2] * uvScale))), true);
    v.setUint16(o + 14, Math.max(0, Math.min(65535, Math.round(m.uv[i * 2 + 1] * uvScale))), true);
    const [e, a] = light(p, n);
    lightCount++;
    v.setUint8(o + 16, clamp8(e)); v.setUint8(o + 17, clamp8(a)); v.setUint8(o + 18, m.ids[i]); v.setUint8(o + 19, turns ? 0 : 255);      // what turns has its light from the Earth worked out as it goes
  }
  const vb = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(v.buffer), count, 20);
  const ib = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(idx.buffer), idx.length, 4);
  return { v: count, i: idx.length, vb: put(vb), ib: put(ib) };
}
const range = (runs) => { const t = []; for (const r of runs) for (let i = 0; i < r.count; i++) t.push(r.start + i); return t; };
const box = (tris) => {
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (const t of tris) for (let c = 0; c < 9; c++) { const k = c % 3; b[k] = Math.min(b[k], P[t * 9 + c]); b[k + 3] = Math.max(b[k + 3], P[t * 9 + c]); }
  return b.map((x) => +x.toFixed(2));
};
/** Where a set's picture is on the sheet; a triangle whose picture repeats gets the set's flat colour. */
const onSheet = (setOf) => (t, u, v) => {
  const s = setOf(t), q = t * 6;
  const repeats = !meta.sets[s].diffuse || Math.max(U[q], U[q + 1], U[q + 2], U[q + 3], U[q + 4], U[q + 5]) > 1.02;
  if (repeats) {
    const col = s % 8, row = (s / 8) | 0;
    return [((PALETTE % TILE) + (col + 0.5) / 8) / TILE, (((PALETTE / TILE) | 0) + (row + 0.5) / 8) / TILE, s];
  }
  const inset = (x) => 0.004 + Math.max(0, Math.min(1, x)) * 0.992;
  return [((s % TILE) + inset(u)) / TILE, (((s / TILE) | 0) + inset(v)) / TILE, s];
};
const LEVELS = [{ error: 0.006 }, { error: 0.02, uv: 5 }, { error: 0.07, uv: 8 }];
const index = { scale: SCALE, sets: meta.sets, parts: meta.parts, cells: [] };
const files = {};
const perCell = meta.cells.map(([part]) => ({ part, near: [], mid: null, far: null }));
const total = [0, 0, 0];
const flush = (name) => { const b = Buffer.concat(chunks); const z = zlib.gzipSync(b, { level: 9 }); fs.writeFileSync(`${dest}/${name}.bin`, z); files[name] = z.length; console.log(name, (z.length / 1e6).toFixed(2), 'MB'); chunks.length = 0; bytes = 0; };
for (const [level, name] of [[2, 'far'], [1, 'mid']]) {
  meta.cells.forEach((_, c) => {
    const runs = meta.runs.filter((r) => r.cell === c), tris = range(runs);
    const setOf = (t) => runs.find((r) => t >= r.start && t < r.start + r.count).set;
    const m = weld(tris, onSheet(setOf));
    const idx = simplify(m, LEVELS[level].error, LEVELS[level].uv, level);
    perCell[c][name] = pack(m, idx, 65535, meta.cells[c][0] > 0);
    perCell[c].box ??= box(tris);
    total[level] += idx.length / 3;
  });
  flush(name);
}
meta.cells.forEach((_, c) => {
  for (const r of meta.runs.filter((x) => x.cell === c)) {
    const m = weld(range([r]), (t, u, v) => [u, v, r.set]);
    const idx = simplify(m, LEVELS[0].error, 0.3, 0);
    const g = pack(m, idx, 16384, meta.cells[c][0] > 0);
    if (g) perCell[c].near.push({ set: r.set, ...g });
    total[0] += idx.length / 3;
  }
  perCell[c].nearFile = `near-${c}`;
  flush(`near-${c}`);
});
index.cells = perCell;
fs.writeFileSync(`${dest}/station.json`, JSON.stringify(index));
console.log('triangles', total.map(Math.round), 'lit places', lightCount, 'all', (Object.values(files).reduce((a, b) => a + b) / 1e6).toFixed(1), 'MB');
