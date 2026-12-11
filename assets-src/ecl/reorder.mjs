// Puts the statues' triangles, and then their points, in an order a graphics chip likes. Same shape, drawn faster.
//   node assets-src/ecl/reorder.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder } from 'meshoptimizer';

await MeshoptEncoder.ready;
for (const name of ['south', 'north']) {
  const url = new URL(`../../apps/ecl/public/models/${name}.bin`, import.meta.url);
  const b = readFileSync(url), buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  const len = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  const { n, t } = head, at = 4 + len;
  const idx = new Uint32Array(buf.slice(at + n * 16, at + n * 16 + t * 12));
  const misses = (I) => { const c = []; let m = 0; for (const i of I) if (!c.includes(i)) { m++; c.push(i); if (c.length > 16) c.shift(); } return (m / (I.length / 3)).toFixed(2); };
  const before = misses(idx);
  const [remap] = MeshoptEncoder.reorderMesh(idx, true, true);
  const out = new Uint8Array(buf.slice(0));
  const move = (from, size) => { for (let i = 0; i < n; i++) if (remap[i] < n) out.set(new Uint8Array(buf, from + i * size, size), from + remap[i] * size); };
  move(at, 8); move(at + n * 8, 4); move(at + n * 12, 4);
  out.set(new Uint8Array(idx.buffer), at + n * 16);
  writeFileSync(url, out);
  console.log(name, { points: n, triangles: t, missesBefore: before, missesAfter: misses(idx) });
}
