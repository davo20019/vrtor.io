// Reads the meshes made by assets-src/galapagos (sdf.py's Pack): one binary file and its JSON index.
// Per vertex: position as int16 inside the mesh's box, normal as int8, and one byte of the mesh's own (a part number).
import { VertexData } from '@babylonjs/core';

export async function loadPack(url, onProgress) {
  const [index, buffer] = await Promise.all([
    fetch(url.replace(/\.bin$/, '.json')).then((r) => r.json()),
    fetchWithProgress(url, onProgress),
  ]);
  const view = new DataView(buffer);
  const cache = new Map();
  /** The mesh `name` as VertexData, plus `part` (a Float32Array) and its entry in the index. */
  function get(name) {
    if (cache.has(name)) return cache.get(name);
    const e = index[name];
    if (!e) throw new Error(`no mesh ${name} in ${url}`);
    const n = e.vertices;
    const positions = new Float32Array(n * 3);
    const normals = new Float32Array(n * 3);
    const part = new Float32Array(n);
    const span = e.hi.map((h, k) => (h - e.lo[k]) / 65534);
    for (let i = 0; i < n; i++) {
      const o = e.vertexOffset + i * 10;
      for (let k = 0; k < 3; k++) {
        positions[i * 3 + k] = e.lo[k] + (view.getInt16(o + k * 2, true) + 32767) * span[k];
        normals[i * 3 + k] = view.getInt8(o + 6 + k) / 127;
      }
      part[i] = view.getInt8(o + 9);
    }
    const indices = e.index32
      ? new Uint32Array(buffer.slice(e.indexOffset, e.indexOffset + e.indices * 4))
      : new Uint16Array(buffer.slice(e.indexOffset, e.indexOffset + e.indices * 2));
    // The files are wound for a right-handed frame; Babylon's is left-handed.
    for (let i = 0; i < indices.length; i += 3) {
      const t = indices[i + 1];
      indices[i + 1] = indices[i + 2];
      indices[i + 2] = t;
    }
    const data = new VertexData();
    data.positions = positions;
    data.normals = normals;
    data.indices = indices;
    const out = { data, part, entry: e };
    cache.set(name, out);
    return out;
  }
  return { index, get, names: Object.keys(index) };
}

async function fetchWithProgress(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  if (!res.body || !total || !onProgress) return res.arrayBuffer();
  const reader = res.body.getReader();
  const out = new Uint8Array(total);
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    out.set(value, got);
    got += value.length;
    onProgress(got / total);
  }
  return out.buffer;
}
