// Puts a mesh's triangles and corners in the order a graphics chip likes: each triangle soon after the ones it shares
// corners with (Sander, Nehab and Barczak's "tipsify", 2007), then the corners in the order they are first asked for.
// Draco packs tightly but loses any order, so it is done here, once, as a model arrives.
import { VertexBuffer } from '@babylonjs/core';

const CACHE = 16;

function triangles(I, n) {
  const count = I.length / 3, live = new Uint32Array(n), start = new Uint32Array(n + 1);
  for (let i = 0; i < I.length; i++) live[I[i]]++;
  for (let v = 0; v < n; v++) start[v + 1] = start[v] + live[v];
  const of = new Uint32Array(I.length), fill = start.slice();
  for (let i = 0; i < I.length; i++) of[fill[I[i]]++] = (i / 3) | 0;
  const stamp = new Int32Array(n).fill(-CACHE * 4), done = new Uint8Array(count), out = new Uint32Array(I.length);
  const dead = [], ring = [];
  let time = 0, at = 0, next = 0, fan = I[0];
  while (fan >= 0) {
    ring.length = 0;
    for (let k = start[fan]; k < start[fan + 1]; k++) {
      const t = of[k];
      if (done[t]) continue;
      done[t] = 1;
      for (let c = 0; c < 3; c++) {
        const v = I[t * 3 + c];
        out[at++] = v;
        dead.push(v);
        ring.push(v);
        live[v]--;
        if (time - stamp[v] >= CACHE) stamp[v] = time++;
      }
    }
    fan = -1;
    let best = -1;
    for (const v of ring) {
      if (!live[v]) continue;
      const age = time - stamp[v], p = age + 2 * live[v] <= CACHE ? age : 0;
      if (p > best) {
        best = p;
        fan = v;
      }
    }
    while (fan < 0 && dead.length) {
      const v = dead.pop();
      if (live[v]) fan = v;
    }
    while (fan < 0 && next < n) {
      if (live[next]) fan = next;
      next++;
    }
  }
  return out;
}

/** Corners the chip works out for each triangle: 0.5 is perfect, 3 the worst. */
export function misses(I, n) {
  const stamp = new Int32Array(n).fill(-99);
  let time = 0;
  for (let i = 0; i < I.length; i++) if (time - stamp[I[i]] >= CACHE) stamp[I[i]] = time++;
  return time / (I.length / 3);
}

export function putInOrder(mesh) {
  const old = mesh.getIndices(), n = mesh.getTotalVertices();
  if (!old || old.length < 180) return;
  const I = triangles(old, n), to = new Int32Array(n).fill(-1);
  let k = 0;
  for (let i = 0; i < I.length; i++) {
    const v = I[i];
    if (to[v] < 0) to[v] = k++;
    I[i] = to[v];
  }
  const engine = mesh.getEngine();
  for (const kind of mesh.getVerticesDataKinds()) {
    const b = mesh.getVertexBuffer(kind), data = b.getData(), stride = b.byteStride, size = b.getSize(true);
    const from = data instanceof ArrayBuffer ? new Uint8Array(data) : ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(new Float32Array(data).buffer);
    const step = (size + 3) & ~3, bytes = new Uint8Array(k * step);
    for (let v = 0; v < n; v++) {
      if (to[v] < 0) continue;
      const a = b.byteOffset + v * stride, z = to[v] * step;
      for (let c = 0; c < size; c++) bytes[z + c] = from[a + c];
    }
    const words = b.type === VertexBuffer.FLOAT ? new Float32Array(bytes.buffer) : bytes;
    mesh.setVerticesBuffer(new VertexBuffer(engine, words, kind, { updatable: false, stride: step, offset: 0, size: b.getSize(), type: b.type, normalized: b.normalized, useBytes: true }), true, k);
  }
  mesh.setIndices(k < 65536 ? new Uint16Array(I) : I, k);
}
