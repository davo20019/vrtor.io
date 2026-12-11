// David's triangles in an order a graphics chip likes; the shape stays the same to the last digit.
//
//     node order.mjs        ../../apps/david/public/models/david.glb, in place (light.py writes it)
//
// The reduction leaves them in no order at all, and each vertex was worked out three to four times over, in both eyes:
// most of a headset's frame, close up. Here they are cut into SLICES from the feet to the head (apps/david draws only
// those in view), and within each slice neighbours follow each other; the vertices come in the order they are used.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder } from 'meshoptimizer';

const SLICES = 12; // apps/david/src/main.js has it too
const file = new URL('../../apps/david/public/models/david.glb', import.meta.url);
await MeshoptEncoder.ready;

const glb = readFileSync(file);
const jsonSize = glb.readUInt32LE(12);
const js = JSON.parse(glb.subarray(20, 20 + jsonSize));
const bin = Buffer.from(glb.subarray(28 + jsonSize));
const prim = js.meshes[0].primitives[0];
const view = (a) => js.bufferViews[js.accessors[a].bufferView];
const iv = view(prim.indices);
const count = js.accessors[prim.attributes.POSITION].count;
const indices = new Uint32Array(Uint8Array.from(bin.subarray(iv.byteOffset, iv.byteOffset + iv.byteLength)).buffer);
const pv = view(prim.attributes.POSITION);
const y = (v) => bin.readUInt16LE(pv.byteOffset + v * pv.byteStride + 2);

/** Vertices worked out per triangle, with a chip's memory of the last 16: 0.5 at best, 3 at worst. */
function cost(ix) {
  let miss = 0;
  const last = [];
  for (const v of ix) if (!last.includes(v)) { miss++; last.push(v); if (last.length > 16) last.shift(); }
  return (miss / (ix.length / 3)).toFixed(2);
}

const tris = indices.length / 3;
const height = Float64Array.from({ length: tris }, (_, t) => y(indices[3 * t]) + y(indices[3 * t + 1]) + y(indices[3 * t + 2]));
const order = Uint32Array.from({ length: tris }, (_, t) => t).sort((a, b) => height[a] - height[b] || a - b);
const out = new Uint32Array(indices.length);
const size = Math.ceil(tris / SLICES);
for (let s = 0; s < SLICES; s++) {
  const mine = order.subarray(s * size, Math.min(tris, (s + 1) * size));
  const ix = new Uint32Array(mine.length * 3);
  mine.forEach((t, k) => ix.set(indices.subarray(3 * t, 3 * t + 3), 3 * k));
  // Vertices numbered for this slice alone, so that the reordering can number them anew.
  const own = [], local = new Map();
  for (let k = 0; k < ix.length; k++) {
    if (!local.has(ix[k])) { local.set(ix[k], own.length); own.push(ix[k]); }
    ix[k] = local.get(ix[k]);
  }
  const [remap] = MeshoptEncoder.reorderMesh(ix, true, false);
  const back = new Uint32Array(own.length);
  own.forEach((v, k) => { back[remap[k]] = v; });
  for (let k = 0; k < ix.length; k++) out[3 * s * size + k] = back[ix[k]];
}

const to = new Int32Array(count).fill(-1);
let n = 0;
const final = out.map((v) => (to[v] < 0 ? (to[v] = n++) : to[v]));
for (let v = 0; v < count; v++) if (to[v] < 0) to[v] = n++;
const result = Buffer.from(bin);
for (const a of Object.values(prim.attributes)) {
  const b = view(a);
  for (let v = 0; v < count; v++) bin.copy(result, b.byteOffset + to[v] * b.byteStride, b.byteOffset + v * b.byteStride, b.byteOffset + (v + 1) * b.byteStride);
}
Buffer.from(final.buffer).copy(result, iv.byteOffset);
writeFileSync(file, Buffer.concat([glb.subarray(0, 28 + jsonSize), result]));
console.log(`${tris} triangles, vertices worked out per triangle: ${cost(indices)}, now ${cost(final)}`);
