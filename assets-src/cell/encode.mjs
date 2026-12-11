import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const { MeshoptEncoder } = await import(createRequire(import.meta.url).resolve('meshoptimizer').replace(/index\.\w+$/, 'index.js'));
await MeshoptEncoder.ready;
const [raw, out] = process.argv.slice(2);
const head = JSON.parse(readFileSync(`${raw}/head.json`)), V = readFileSync(`${raw}/v.bin`), I = readFileSync(`${raw}/i.bin`);
let vo = 0, io = 0, at = 0; const chunks = [];
for (const name of head.order) {
  const m = head.meshes[name];
  const verts = new Uint8Array(V.buffer.slice(V.byteOffset + vo, V.byteOffset + vo + m.v * 12)); vo += m.v * 12;
  const idx = new Uint32Array(I.buffer.slice(I.byteOffset + io, I.byteOffset + io + m.i * 4)); io += m.i * 4;
  const [remap, unique] = MeshoptEncoder.reorderMesh(idx, true, true);
  const nv = new Uint8Array(unique * 12);
  for (let k = 0; k < m.v; k++) if (remap[k] !== 0xffffffff) nv.set(verts.subarray(k * 12, k * 12 + 12), remap[k] * 12);
  const ev = MeshoptEncoder.encodeVertexBuffer(nv, unique, 12), ei = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(idx.buffer), m.i, 4);
  m.v = unique; m.at = [at, ev.length, at + ev.length, ei.length]; at += ev.length + ei.length; chunks.push(ev, ei);
}
delete head.order; delete head.strip;
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/animal.bin`, Buffer.concat(chunks.map((c) => Buffer.from(c)))); writeFileSync(`${out}/animal.json`, JSON.stringify(head));
console.log('bin', at);
