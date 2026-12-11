// Lights the inside of the pyramid and packs it for the page (apps/giza/public/tex/in_model.bin).
//
// Two lightings go into every vertex: today's electric lamps (their light traced to the stone, with shadows, and three
// bounces on), with the direction it mostly comes from, so the stone's relief can catch it; and how open each place is
// to the room round it (ambient occlusion), for the torch. See refs/interior.md, "Light".
//
//     node --import ./assets-src/giza/interior/nobabylon.mjs assets-src/giza/interior/bake.mjs [--draft]
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { add, cross, dot, len, mul, norm, sub } from '../../../apps/giza/src/geom.js';
import { floors, lamps, zones } from './build.mjs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../../../apps/giza/public/tex/in_model.bin');
const DRAFT = process.argv.includes('--draft');
const RAYS = DRAFT ? 24 : 112;
const BOUNCES = DRAFT ? 2 : 3;
/** The brightest light stored, sqrt-coded in a byte; the shader multiplies it back (interior-material.js). */
const E_MAX = 8;
/** How far off a surface still shades a place (m). */
const AO_REACH = 1.6;

// ---------------------------------------------------------------- every triangle, in a tree

const list = [];
for (const [zone, mats] of Object.entries(zones)) for (const [mat, b] of Object.entries(mats)) list.push({ zone, mat, b });
let nV = 0, nT = 0;
for (const m of list) { m.v0 = nV; nV += m.b.count; if (m.mat !== 'marks') nT += m.b.tris; }
const pos = new Float32Array(nV * 3), nor = new Float32Array(nV * 3), alb = new Float32Array(nV * 3);
const idx = new Uint32Array(nT * 3), modern = new Uint8Array(nT);
{
  let t = 0;
  for (const m of list) {
    pos.set(m.b.p, m.v0 * 3);
    nor.set(m.b.n, m.v0 * 3);
    for (let v = 0; v < m.b.count; v++) for (let k = 0; k < 3; k++) alb[(m.v0 + v) * 3 + k] = m.b.c[v * 4 + k];
    if (m.mat === 'marks') continue;
    for (let i = 0; i < m.b.i.length; i += 3, t++) {
      for (let k = 0; k < 3; k++) idx[t * 3 + k] = m.b.i[i + k] + m.v0;
      modern[t] = m.zone === 'modern' ? (m.b.e[m.b.i[i]] ? 2 : 1) : 0;
    }
  }
}
// Where each vertex is lit from: itself, unless it runs on out of sight (mesh.mjs, courses).
const at0 = pos.slice();
for (const m of list) for (const [v, p] of m.b.lit) at0.set(p, (m.v0 + v) * 3);
const order = new Uint32Array(nT).map((_, i) => i);
const cen = new Float32Array(nT * 3), lo = new Float32Array(nT * 3), hi = new Float32Array(nT * 3);
for (let t = 0; t < nT; t++) for (let k = 0; k < 3; k++) {
  const a = pos[idx[t * 3] * 3 + k], b = pos[idx[t * 3 + 1] * 3 + k], c = pos[idx[t * 3 + 2] * 3 + k];
  lo[t * 3 + k] = Math.min(a, b, c);
  hi[t * 3 + k] = Math.max(a, b, c);
  cen[t * 3 + k] = (lo[t * 3 + k] + hi[t * 3 + k]) / 2;
}
const nodes = { b: [], l: [], n: [] }; // bounds (6), left child or first triangle, count (0 for a branch)
function build(first, count) {
  const id = nodes.l.length;
  const bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], cb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (let i = first; i < first + count; i++) for (let k = 0; k < 3; k++) {
    const t = order[i] * 3 + k;
    bb[k] = Math.min(bb[k], lo[t]); bb[k + 3] = Math.max(bb[k + 3], hi[t]);
    cb[k] = Math.min(cb[k], cen[t]); cb[k + 3] = Math.max(cb[k + 3], cen[t]);
  }
  nodes.b.push(...bb); nodes.l.push(first); nodes.n.push(count);
  const d = [0, 1, 2].map((k) => cb[k + 3] - cb[k]);
  const ax = d[0] > d[1] && d[0] > d[2] ? 0 : d[1] > d[2] ? 1 : 2;
  if (count <= 4 || d[ax] < 1e-6) return id;
  const seg = order.subarray(first, first + count);
  const sorted = Array.from(seg).sort((p, q) => cen[p * 3 + ax] - cen[q * 3 + ax]);
  seg.set(sorted);
  const half = count >> 1;
  nodes.n[id] = 0;
  const left = build(first, half);
  const right = build(first + half, count - half);
  nodes.l[id] = left; // the left child always follows its parent; keep the right one's id
  (nodes.r ??= [])[id] = right;
  return id;
}
build(0, nT);
const NB = new Float32Array(nodes.b), NL = new Int32Array(nodes.l), NN = new Int32Array(nodes.n), NR = new Int32Array(nodes.l.length);
(nodes.r ?? []).forEach((v, i) => { if (v !== undefined) NR[i] = v; });
const stack = new Int32Array(128);
const hit = { t: 0, tri: -1, u: 0, v: 0 };
/** The nearest triangle along a ray within tMax; skip: 1 leaves out today's fittings, 2 only the lamps themselves. */
function trace(ox, oy, oz, dx, dy, dz, tMax, any, skip) {
  const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
  let sp = 0, best = tMax;
  hit.tri = -1;
  stack[sp++] = 0;
  while (sp) {
    const n = stack[--sp], o = n * 6;
    const x0 = (NB[o] - ox) * ix, x1 = (NB[o + 3] - ox) * ix, y0 = (NB[o + 1] - oy) * iy, y1 = (NB[o + 4] - oy) * iy, z0 = (NB[o + 2] - oz) * iz, z1 = (NB[o + 5] - oz) * iz;
    const tn = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0), tf = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), best);
    if (!(tn <= tf)) continue;
    const c = NN[n];
    if (!c) { stack[sp++] = NR[n]; stack[sp++] = NL[n]; continue; }
    for (let q = NL[n]; q < NL[n] + c; q++) {
      const t = order[q];
      if (modern[t] && (skip === 1 || modern[t] === 2)) continue;
      const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, d = idx[t * 3 + 2] * 3;
      const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2];
      const e2x = pos[d] - pos[a], e2y = pos[d + 1] - pos[a + 1], e2z = pos[d + 2] - pos[a + 2];
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-12) continue;
      const inv = 1 / det;
      const tx = ox - pos[a], ty = oy - pos[a + 1], tz = oz - pos[a + 2];
      const u = (tx * px + ty * py + tz * pz) * inv;
      if (u < -1e-5 || u > 1.00001) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
      const v = (dx * qx + dy * qy + dz * qz) * inv;
      if (v < -1e-5 || u + v > 1.00001) continue;
      const tt = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (tt > 1e-4 && tt < best) {
        best = tt; hit.t = tt; hit.tri = t; hit.u = u; hit.v = v; hit.back = det;
        if (any) return true;
      }
    }
  }
  return hit.tri >= 0;
}

// ---------------------------------------------------------------- light

/** Each lamp as three points along its tube. */
const spots = lamps.flatMap((l) => {
  const h = l.kind === 'small' ? 0 : l.kind === 'batten' ? 0.26 : 0.17;
  return (h ? [-1, 0, 1] : [0]).map((k) => ({ p: add(add(l.p, mul(norm(l.axis), k * h)), mul(l.aim, 0.03)), aim: l.aim, I: mul(l.color, l.power / (h ? 3 : 1)) }));
});
const direct = new Float32Array(nV * 3), dom = new Float32Array(nV * 3), wSum = new Float32Array(nV);
const t0 = Date.now();
for (let v = 0; v < nV; v++) {
  const n = [nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]];
  const p = [0, 1, 2].map((k) => at0[v * 3 + k] + n[k] * 0.012);
  for (const s of spots) {
    const d = sub(s.p, p), r2 = dot(d, d);
    if (r2 > 900) continue;
    const r = Math.sqrt(r2), w = mul(d, 1 / r);
    const c = dot(n, w);
    if (c <= 0.01) continue;
    const a = Math.max(0, -dot(s.aim, w));
    // A floodlight's beam, with some spill to the sides.
    const k = ((0.12 + 0.88 * a) * c) / (r2 + 0.3);
    if (k * s.I[0] < 0.0008) continue;
    if (trace(p[0], p[1], p[2], w[0], w[1], w[2], r - 0.03, true, 2)) continue;
    for (let q = 0; q < 3; q++) { direct[v * 3 + q] += s.I[q] * k; dom[v * 3 + q] += w[q] * k * s.I[1]; }
    wSum[v] += k * s.I[1];
  }
}
console.log('direct', Date.now() - t0, 'ms');

// A little light from nowhere in particular, so no corner is quite black.
const STRAY = [0.016, 0.0135, 0.0105];
// Bounces: each vertex looks round its hemisphere; what it sees is stone lit by the last pass. The same look gives
// the occlusion.
const ao = new Float32Array(nV).fill(1);
let prev = direct.slice(), total = direct.slice();
const halton = (i, b) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const hs = Array.from({ length: RAYS }, (_, i) => [halton(i + 1, 2), halton(i + 1, 3)]);
const rnd = (v, s) => { let h = Math.imul(v + 1, 0x9e3779b1) ^ Math.imul(s + 1, 0x85ebca6b); h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
for (let pass = 0; pass < BOUNCES; pass++) {
  const t1 = Date.now();
  const next = new Float32Array(nV * 3);
  for (let v = 0; v < nV; v++) {
    const n = [nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]];
    const p = [0, 1, 2].map((k) => at0[v * 3 + k] + n[k] * 0.015);
    const a = norm(cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n)), b = cross(n, a);
    const r1 = rnd(v, pass), r2 = rnd(v, pass + 7);
    let occ = 0;
    const acc = [0, 0, 0], dir = [0, 0, 0];
    let ws = 0;
    for (const [h1, h2] of hs) {
      const u = (h1 + r1) % 1, w = (h2 + r2) % 1;
      const rr = Math.sqrt(u), an = w * Math.PI * 2, z = Math.sqrt(1 - u);
      const x = rr * Math.cos(an), y = rr * Math.sin(an);
      const d = [a[0] * x + b[0] * y + n[0] * z, a[1] * x + b[1] * y + n[1] * z, a[2] * x + b[2] * y + n[2] * z];
      if (pass === 0 && trace(p[0], p[1], p[2], d[0], d[1], d[2], AO_REACH, false, 1)) occ += (1 - hit.t / AO_REACH) ** 1.4;
      if (!trace(p[0], p[1], p[2], d[0], d[1], d[2], 60, false, 2)) continue;
      const i0 = idx[hit.tri * 3], i1 = idx[hit.tri * 3 + 1], i2 = idx[hit.tri * 3 + 2], w0 = 1 - hit.u - hit.v;
      // The back of a stone gives no light.
      const nd = (nor[i0 * 3] + nor[i1 * 3]) * d[0] + (nor[i0 * 3 + 1] + nor[i1 * 3 + 1]) * d[1] + (nor[i0 * 3 + 2] + nor[i1 * 3 + 2]) * d[2];
      if (nd > 0) continue;
      let lum = 0;
      for (let k = 0; k < 3; k++) {
        const L = (prev[i0 * 3 + k] * w0 + prev[i1 * 3 + k] * hit.u + prev[i2 * 3 + k] * hit.v) * (alb[i0 * 3 + k] * w0 + alb[i1 * 3 + k] * hit.u + alb[i2 * 3 + k] * hit.v);
        acc[k] += Math.min(L, 4);
        if (k === 1) lum = L;
      }
      for (let k = 0; k < 3; k++) dir[k] += d[k] * lum;
      ws += lum;
    }
    if (pass === 0) {
      ao[v] = 1 - occ / RAYS;
      for (let k = 0; k < 3; k++) total[v * 3 + k] += STRAY[k] * ao[v];
    }
    for (let k = 0; k < 3; k++) { next[v * 3 + k] = acc[k] / RAYS; total[v * 3 + k] += next[v * 3 + k]; dom[v * 3 + k] += dir[k] / RAYS; }
    wSum[v] += ws / RAYS;
  }
  prev = next;
  console.log('bounce', pass + 1, Date.now() - t1, 'ms');
}

// ---------------------------------------------------------------- packing

const header = { eMax: E_MAX, meshes: [] };
const chunks = [];
let at = 0;
const put = (arr) => { const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); chunks.push(buf); const o = at; at += buf.length; const pad = (4 - (at % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); at += pad; } return o; };
const s8 = (x) => Math.max(-127, Math.min(127, Math.round(x * 127)));
const u8 = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
function pack(name, zone, mat, b, v0) {
  const n = b.count;
  if (n > 65535) throw new Error(`${name}: ${n} vertices`);
  const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], b.p[v * 3 + k]); max[k] = Math.max(max[k], b.p[v * 3 + k]); }
  const size = max.map((m, k) => Math.max(m - min[k], 1e-3));
  const P = new Uint16Array(n * 3).map((_, i) => Math.round(((b.p[i] - min[i % 3]) / size[i % 3]) * 65535));
  const m = { name, zone, mat, verts: n, index: b.i.length, min, size, p: put(P), i: put(new Uint16Array(b.i)) };
  if (v0 !== null) {
    const N8 = new Int8Array(n * 4), T8 = new Int8Array(n * 4), UV = new Int16Array(n * 2), C8 = new Uint8Array(n * 4), B8 = new Uint8Array(n * 4), D8 = new Int8Array(n * 4);
    for (let v = 0; v < n; v++) {
      const g = v0 + v;
      for (let k = 0; k < 3; k++) {
        N8[v * 4 + k] = s8(b.n[v * 3 + k]);
        C8[v * 4 + k] = u8(Math.sqrt(Math.max(0, b.c[v * 4 + k])));
        B8[v * 4 + k] = b.e[v] ? 255 : u8(Math.sqrt(Math.min(1, (total[g * 3 + k] * (zone === 'modern' ? 1.6 : 1)) / E_MAX)));
        D8[v * 4 + k] = s8(wSum[g] > 1e-6 ? dom[g * 3 + k] / Math.max(len([dom[g * 3], dom[g * 3 + 1], dom[g * 3 + 2]]), 1e-9) : b.n[v * 3 + k]);
      }
      // How much of the light comes from that one way.
      D8[v * 4 + 3] = s8(b.e[v] || wSum[g] < 1e-6 ? 0 : len([dom[g * 3], dom[g * 3 + 1], dom[g * 3 + 2]]) / wSum[g]);
      for (let k = 0; k < 4; k++) T8[v * 4 + k] = s8(b.t[v * 4 + k]);
      C8[v * 4 + 3] = u8(b.c[v * 4 + 3]);
      B8[v * 4 + 3] = u8(b.e[v] ? 1 : ao[g]);
    }
    // Texture coordinates, as fine as sixteen bits allow over the mesh's range.
    const lo2 = [1e9, 1e9], hi2 = [-1e9, -1e9];
    for (let i = 0; i < n * 2; i++) { lo2[i % 2] = Math.min(lo2[i % 2], b.uv[i]); hi2[i % 2] = Math.max(hi2[i % 2], b.uv[i]); }
    const uo = [0, 1].map((k) => Math.round((lo2[k] + hi2[k]) / 2));
    m.uv1 = Math.max(hi2[0] - lo2[0], hi2[1] - lo2[1]) / 2 + 0.5;
    for (let i = 0; i < n * 2; i++) UV[i] = Math.round(((b.uv[i] - uo[i % 2]) / m.uv1) * 32767);
    Object.assign(m, { n: put(N8), t: put(T8), uv: put(UV), c: put(C8), b: put(B8), d: put(D8) });
  }
  header.meshes.push(m);
}
for (const m of list) pack(`${m.zone}-${m.mat}`, m.zone, m.mat, m.b, m.v0);
pack('floors', 'floors', 'floors', floors, null);
const head = Buffer.from(JSON.stringify(header));
const pad = Buffer.alloc((4 - ((head.length + 8) % 4)) % 4, 32);
const pre = Buffer.alloc(8);
pre.write('GZIN', 0, 'latin1');
pre.writeUInt32LE(head.length + pad.length, 4);
const out = Buffer.concat([pre, head, pad, ...chunks]);
writeFileSync(OUT, out);
if (process.argv.includes('--list')) for (const m of header.meshes) console.log(m.name, m.index / 3, m.verts, 'uv', m.uv1);
console.log(`${nT} triangles, ${nV} vertices, ${(out.length / 1e6).toFixed(2)} MB`);
