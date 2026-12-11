// The places (sites.py) -> what the app downloads: the shapes, packed, and the pictures as KTX2.
//   node pack.mjs <bake folder> <app's public folder> [site ...]
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../package.json', import.meta.url));
const { MeshoptEncoder } = await import(require.resolve('meshoptimizer'));
const sharp = require('sharp');

const [out, dest, ...only] = process.argv.slice(2);
await MeshoptEncoder.ready;
fs.mkdirSync(`${dest}/sites`, { recursive: true });
const c8 = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
for (const site of (only.length ? only : ['garden', 'whale', 'vent']).filter((s) => s !== 'rov')) {
  const meta = JSON.parse(fs.readFileSync(`${out}/${site}.json`));
  const raw = fs.readFileSync(`${out}/${site}.bin`);
  const part = (n) => { const [at, len] = meta.parts[n]; return new (n.endsWith('I') ? Uint32Array : Float32Array)(raw.buffer.slice(raw.byteOffset + at, raw.byteOffset + at + len * 4)); };
  const chunks = [], head = {};
  let bytes = 0;
  const put = (b) => { const at = bytes; chunks.push(Buffer.from(b)); bytes += b.length; const pad = (4 - (bytes % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); bytes += pad; } return [at, b.length]; };
  // position (3 x 16 bit, 1 mm steps: +-32 m), normal, uv (16 bit), tint + shade, how much lamp light gets there
  const mesh = (name, P, idx, write) => {
    idx = new Uint32Array(idx);
    const [remap, count] = MeshoptEncoder.reorderMesh(idx, true, true);
    const v = new DataView(new ArrayBuffer(count * 24));
    for (let i = 0; i < remap.length; i++) {
      const o = remap[i] * 24;
      if (remap[i] === 0xffffffff) continue;
      for (let k = 0; k < 3; k++) v.setInt16(o + k * 2, Math.round(P[i * 3 + k] * 1000), true);
      write(v, o, i);
    }
    head[name] = { v: count, i: idx.length, vb: put(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(v.buffer), count, 24)), ib: put(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(idx.buffer), idx.length, 4)) };
  };
  const N = part('N'), U = part('U'), T = part('T'), A = part('A'), V = part('V'), L = part('L'), F = part('F');
  mesh('scan', part('P'), part('I'), (v, o, i) => {
    for (let k = 0; k < 3; k++) v.setInt8(o + 8 + k, Math.round(N[i * 3 + k] * 127));
    v.setUint16(o + 12, Math.round(Math.max(0, Math.min(1, U[i * 2])) * 65535), true);
    v.setUint16(o + 14, Math.round(Math.max(0, Math.min(1, U[i * 2 + 1])) * 65535), true);
    for (let k = 0; k < 3; k++) v.setUint8(o + 16 + k, c8(T[i * 3 + k] / 8));
    v.setUint8(o + 19, c8(A[i])); v.setUint8(o + 20, c8(V[i])); v.setUint8(o + 21, 255);
    v.setUint8(o + 22, c8(L[i])); v.setUint8(o + 23, c8(F[i]));      // alive: how much, and which
  });
  const aN = part('aN'), aC = part('aC'), aV = part('aV'), aE = part('aE');
  mesh('apron', part('aP'), part('aI'), (v, o, i) => {
    for (let k = 0; k < 3; k++) v.setInt8(o + 8 + k, Math.round(aN[i * 3 + k] * 127));
    for (let k = 0; k < 3; k++) v.setUint8(o + 16 + k, c8(Math.sqrt(Math.max(0, aC[i * 3 + k]))));
    v.setUint8(o + 19, c8(aE[i])); v.setUint8(o + 20, c8(aV[i]));
  });
  mesh('floor', part('fP'), part('fI'), () => {});
  delete meta.parts;
  const extra = fs.existsSync(`${out}/${site}_life.json`) ? JSON.parse(fs.readFileSync(`${out}/${site}_life.json`)) : {};
  fs.writeFileSync(`${dest}/sites/${site}.bin`, Buffer.concat(chunks));
  fs.writeFileSync(`${dest}/sites/${site}.json`, JSON.stringify({ ...meta, ...extra, parts: head }));
  if (!process.env.NOTEX) {
    await sharp(`${out}/${site}_c.png`).sharpen({ sigma: 0.8, m1: 0.4, m2: 0.8 }).toFile(`${out}/${site}_cs.png`);
    execFileSync('basisu', ['-ktx2', '-q', '235', '-comp_level', '2', '-mipmap', '-mip_filter', 'kaiser', '-output_file', `${dest}/sites/${site}_c.ktx2`, `${out}/${site}_cs.png`], { stdio: 'ignore' });
    await sharp(`${out}/${site}_n.png`).webp({ quality: 84 }).toFile(`${dest}/sites/${site}_n.webp`);
  }
  for (const f of fs.readdirSync(`${dest}/sites`).filter((f) => f.startsWith(site))) console.log(f, (fs.statSync(`${dest}/sites/${f}`).size / 1e6).toFixed(2), 'MB');
}

// The robot: the same kind of vertex, one picture.
if (!only.length || only.includes('rov')) {
  const raw = fs.readFileSync(`${out}/rov.bin`), b = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
  const [n, m] = new Uint32Array(b, 0, 2), F = new Float32Array(b, 8, n * 8), idx = new Uint32Array(b, 8 + n * 32, m).slice();
  const [remap, count] = MeshoptEncoder.reorderMesh(idx, true, true), v = new DataView(new ArrayBuffer(count * 24));
  for (let i = 0; i < n; i++) {
    const o = remap[i] * 24;
    for (let k = 0; k < 3; k++) { v.setInt16(o + k * 2, Math.round(F[i * 8 + k] * 1000), true); v.setInt8(o + 8 + k, Math.round(F[i * 8 + 3 + k] * 127)); }
    v.setUint16(o + 12, Math.round(F[i * 8 + 6] * 65535), true); v.setUint16(o + 14, Math.round(F[i * 8 + 7] * 65535), true);
    v.setUint32(o + 16, 0xff202020, true); v.setUint8(o + 20, 255); v.setUint8(o + 21, 255);
  }
  const vb = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(v.buffer), count, 24), ib = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(idx.buffer), m, 4);
  fs.writeFileSync(`${dest}/sites/rov.bin`, Buffer.concat([Buffer.from(vb), Buffer.from(ib)]));
  fs.writeFileSync(`${dest}/sites/rov.json`, JSON.stringify({ v: count, i: m, vb: [0, vb.length], ib: [vb.length, ib.length] }));
  await sharp(`${out}/rov_c.png`).webp({ quality: 86 }).toFile(`${dest}/sites/rov_c.webp`);
}
