// The real cell: a human macrophage (a white blood cell), imaged whole in an electron microscope, 4 nanometres at a
// time, and its organelles traced, by HHMI Janelia's OpenOrganelle project (dataset jrc_macrophage-2, CC BY 4.0).
// assets-src/cell/ makes the two files read here from it: animal.json (what and where) and animal.bin (the meshes,
// packed with meshoptimizer).
//
// Frame: metres at 150,000 times life size, the cell's cut face in the plane z = 0, the cell behind it (z < 0).
import { Mesh, VertexBuffer, VertexData } from '@babylonjs/core';
import { MeshoptDecoder } from 'meshoptimizer/decoder';

const BASE = `${import.meta.env.BASE_URL}models/`;
const VERSION = 1;
/** Where the microscope's picture of the cut face is. */
export const PICTURE = `${BASE}em-cut.webp?v=${VERSION}`;

export async function loadScan(onProgress) {
  const [head, bin] = await Promise.all([
    fetch(`${BASE}animal.json?v=${VERSION}`).then((r) => { if (!r.ok) throw new Error(`animal.json: ${r.status}`); return r.json(); }),
    fetch(`${BASE}animal.bin?v=${VERSION}`).then(async (r) => {
      if (!r.ok) throw new Error(`animal.bin: ${r.status}`);
      const total = Number(r.headers.get('content-length')) || 0;
      if (!r.body || !total) return new Uint8Array(await r.arrayBuffer());
      const chunks = [];
      let got = 0;
      for (const reader = r.body.getReader(); ;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        got += value.length;
        onProgress?.(Math.min(1, got / total));
      }
      const out = new Uint8Array(got);
      let at = 0;
      for (const c of chunks) { out.set(c, at); at += c.length; }
      return out;
    }),
    MeshoptDecoder.ready,
  ]);
  return { ...head, bin };
}

/** One of the scan's meshes. Its vertex colours are how much light reaches each vertex with the cell whole. */
export function scanMesh(scene, scan, name, material = null) {
  const m = scan.meshes[name];
  if (!m) return null;
  const [vo, vl, io, il] = m.at;
  const raw = new Uint8Array(m.v * 12);
  MeshoptDecoder.decodeVertexBuffer(raw, m.v, 12, scan.bin.subarray(vo, vo + vl));
  const idx = new Uint32Array(m.i);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), m.i, 4, scan.bin.subarray(io, io + il));
  // Babylon's front faces wind the other way.
  for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  const u16 = new Uint16Array(raw.buffer), i8 = new Int8Array(raw.buffer);
  const pos = new Float32Array(m.v * 3), nrm = new Float32Array(m.v * 3), col = new Float32Array(m.v * 4);
  for (let k = 0; k < m.v; k++) {
    const light = 0.1 + 0.9 * (u16[k * 6 + 3] / 65535) ** 1.3;
    for (let c = 0; c < 3; c++) {
      pos[k * 3 + c] = m.lo[c] + (u16[k * 6 + c] / 65535) * m.s;
      nrm[k * 3 + c] = i8[k * 12 + 8 + c] / 127;
      col[k * 4 + c] = light;
    }
    col[k * 4 + 3] = 1;
  }
  const vd = new VertexData();
  vd.positions = pos;
  vd.normals = nrm;
  vd.indices = idx;
  const mesh = new Mesh(name, scene);
  vd.applyToMesh(mesh);
  mesh.setVerticesData(VertexBuffer.ColorKind, col);
  mesh.hasVertexAlpha = false;
  if (material) mesh.material = material;
  return mesh;
}
