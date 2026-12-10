// What the headset needs to draw the body fast and well, worked out once here from the shipped GLBs:
//   - two reduced versions of every part, for drawing it from further away (index lists into the part's own vertices)
//   - how open every vertex is to the light around it, with the rest of the body in place (ao.c): the creases where
//     two muscles meet, the armpits, between the ribs
// Run after ship.py:  node assets-src/body/surface.mjs   -> apps/bdy/public/models/surface.bin (gzip), read by
// apps/bdy/src/surface.js. Vertices are numbered as the app's own Draco decoder numbers them, so it must be run again
// whenever a GLB changes (the app checks each part's vertex count, and draws without this where it differs).
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync, mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { MeshoptSimplifier } from 'meshoptimizer';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const PUB = join(HERE, '../../apps/bdy/public');
/** Each level: how far its surface may stray from the real one (m). At arm's length and at conversation distance. */
const LEVELS = [0.0005, 0.0016];
const RANK = { skeleton: 0, muscles: 2, skin: 3 };
const SEEN_THROUGH = new Set(['blood', 'ventricle', 'lung', 'lens', 'capsule', 'fascia', 'bursa']);

const body = JSON.parse(readFileSync(join(PUB, 'models/body.json')));
const nodeOf = new Map(body.nodes.filter((n) => n.el).map((n) => [n.el, n]));
// Draco's own JavaScript decoder (a plain script, not a module). Its module object has a `then`, so it is handed over in
// a wrapper: resolving a promise with it directly would never end.
const factory = new Function('require', '__dirname', '__filename', `${readFileSync(join(PUB, 'draco/draco_decoder_gltf.js'), 'utf8')}; return DracoDecoderModule;`)(createRequire(import.meta.url), HERE, '');
const { draco } = await new Promise((resolve) => factory({ onModuleLoaded: (m) => resolve({ draco: m }) }));
await MeshoptSimplifier.ready;

function decode(bytes, attrs) {
  const buf = new draco.DecoderBuffer(), dec = new draco.Decoder(), mesh = new draco.Mesh();
  buf.Init(new Int8Array(bytes), bytes.length);
  dec.DecodeBufferToMesh(buf, mesh);
  const nv = mesh.num_points(), nf = mesh.num_faces();
  const read = (id) => {
    const at = dec.GetAttributeByUniqueId(mesh, id), arr = new draco.DracoFloat32Array();
    dec.GetAttributeFloatForAllPoints(mesh, at, arr);
    const out = Float32Array.from({ length: arr.size() }, (_, i) => arr.GetValue(i));
    draco.destroy(arr);
    return out;
  };
  const pos = read(attrs.POSITION), nor = read(attrs.NORMAL), idx = new Uint32Array(nf * 3), face = new draco.DracoInt32Array();
  for (let i = 0; i < nf; i++) {
    dec.GetFaceFromMesh(mesh, i, face);
    for (let k = 0; k < 3; k++) idx[i * 3 + k] = face.GetValue(k);
  }
  for (const o of [face, mesh, dec, buf]) draco.destroy(o);
  return { nv, pos, nor, idx };
}

const parts = [];
for (const f of body.files) {
  const b = readFileSync(join(PUB, `models/body-${f}.glb`));
  const jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = b.subarray(28 + jl);
  for (const n of j.nodes) {
    const meta = nodeOf.get(n.name);
    if (!meta || n.mesh === undefined) continue;
    if (n.rotation || n.scale || n.matrix || n.children) throw new Error(`${n.name}: not a plain translation`);
    const prim = j.meshes[n.mesh].primitives;
    if (prim.length !== 1) throw new Error(`${n.name}: ${prim.length} primitives`);
    const x = prim[0].extensions.KHR_draco_mesh_compression, v = j.bufferViews[x.bufferView];
    const part = decode(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength), x.attributes);
    const t = n.translation ?? [0, 0, 0];
    for (let i = 0; i < part.pos.length; i++) part.pos[i] += t[i % 3];
    parts.push({ el: n.name, ...part, rank: RANK[meta.system] ?? 1, hides: !SEEN_THROUGH.has(meta.tissue) && meta.system !== 'fascia' });
  }
}
console.log(parts.length, 'parts', parts.reduce((a, p) => a + p.nv, 0), 'vertices', parts.reduce((a, p) => a + p.idx.length / 3, 0), 'triangles');

// ---- the reduced versions
for (const p of parts) {
  p.levels = [];
  let from = p.idx;
  for (const e of LEVELS) {
    const [idx] = MeshoptSimplifier.simplify(from, p.pos, 3, 0, e, ['ErrorAbsolute']);
    from = idx.length >= 12 ? idx : from;
    p.levels.push(from);
  }
}
LEVELS.forEach((e, k) => console.log(`level ${k + 1} (${e * 1000} mm):`, parts.reduce((a, p) => a + p.levels[k].length / 3, 0), 'triangles'));

// ---- the light
const nv = parts.reduce((a, p) => a + p.nv, 0), nt = parts.reduce((a, p) => a + p.idx.length / 3, 0);
const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), R = new Uint8Array(nv), T = new Uint32Array(nt * 3), TR = new Uint8Array(nt);
let v = 0, t = 0;
for (const p of parts) {
  P.set(p.pos, v * 3); N.set(p.nor, v * 3); R.fill(p.rank, v, v + p.nv);
  for (let i = 0; i < p.idx.length; i++) T[t * 3 + i] = p.idx[i] + v;
  TR.fill(p.hides ? p.rank : 255, t, t + p.idx.length / 3);
  p.v0 = v;
  v += p.nv; t += p.idx.length / 3;
}
const tmp = mkdtempSync(join(tmpdir(), 'bodyao-'));
const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
writeFileSync(join(tmp, 'in.bin'), Buffer.concat([bytes(new Uint32Array([nv, nt])), bytes(P), bytes(N), bytes(R), bytes(T), bytes(TR)]));
execFileSync('cc', ['-O3', '-ffast-math', '-o', join(tmp, 'ao'), join(HERE, 'ao.c'), '-lpthread'], { stdio: 'inherit' });
console.time('ao');
execFileSync(join(tmp, 'ao'), [join(tmp, 'in.bin'), join(tmp, 'out.bin')], { stdio: 'inherit' });
console.timeEnd('ao');
const ao = new Uint8Array(readFileSync(join(tmp, 'out.bin')));
rmSync(tmp, { recursive: true });
const hist = new Array(8).fill(0);
for (const x of ao) hist[x >> 5]++;
console.log('ao, share of vertices dark..open:', hist.map((h) => (h / nv).toFixed(2)).join(' '));

// ---- the file: u32 header length, the header (JSON), the light (a byte a vertex), then every part's levels, each index
// as its step from the one before (zigzag varint)
const steps = [];
const head = { levels: LEVELS, parts: [] };
for (const p of parts) {
  const sizes = p.levels.map((idx) => {
    let last = 0;
    for (const i of idx) {
      let d = i - last;
      last = i;
      d = d < 0 ? -d * 2 - 1 : d * 2;
      while (d > 127) { steps.push((d & 127) | 128); d >>>= 7; }
      steps.push(d);
    }
    return idx.length;
  });
  head.parts.push([p.el, p.nv, p.idx.length, ...sizes]);
}
const json = Buffer.from(JSON.stringify(head));
const len = Buffer.alloc(4);
len.writeUInt32LE(json.length);
const file = gzipSync(Buffer.concat([len, json, ao, Buffer.from(steps)]), { level: 9 });
writeFileSync(join(PUB, 'models/surface.bin'), file);
console.log('surface.bin', (file.length / 1e6).toFixed(2), 'MB');
