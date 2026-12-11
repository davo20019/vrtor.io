// work/real/raw_v.bin, raw_f.bin (mm) -> sim_v.bin, sim_f.bin. node real/simplify.mjs <triangles> <error mm>
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as S } from 'meshoptimizer';
await S.ready;
const b = (n) => { const x = readFileSync(`work/real/${n}`); return x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength); };
const v = new Float32Array(b('raw_v.bin')), f = new Uint32Array(b('raw_f.bin'));
const [idx, err] = S.simplify(f, v, 3, Number(process.argv[2]) * 3, Number(process.argv[3]), ['ErrorAbsolute']);
const map = new Int32Array(v.length / 3).fill(-1); let n = 0;
for (const i of idx) if (map[i] < 0) map[i] = n++;
const ov = new Float32Array(n * 3);
for (let i = 0; i < map.length; i++) if (map[i] >= 0) ov.set(v.subarray(i * 3, i * 3 + 3), map[i] * 3);
writeFileSync('work/real/sim_v.bin', ov); writeFileSync('work/real/sim_f.bin', new Uint32Array(idx.map((i) => map[i])));
console.log(n, 'vertices', idx.length / 3, 'triangles', 'error', err.toFixed(3), 'mm');
