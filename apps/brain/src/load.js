// The tissue's files: gzip of [u32 header length][JSON][meshoptimizer streams]. Made by assets-src/brain/pack.py.
import { BoundingInfo, Mesh, Vector3, VertexBuffer } from '@babylonjs/core';
import { MeshoptDecoder } from './vendor/meshopt_decoder.mjs';

const BASE = import.meta.env.BASE_URL;
export const url = (path) => `${BASE}${path}`;

async function bytes(path, onBytes) {
  const res = await fetch(url(path));
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  let body = res.body;
  if (onBytes) {
    const total = Number(res.headers.get('Content-Length')) || 0;
    let got = 0;
    body = body.pipeThrough(new TransformStream({ transform(chunk, out) { got += chunk.length; onBytes(got, total); out.enqueue(chunk); } }));
  }
  const raw = new Uint8Array(await new Response(body).arrayBuffer());
  if (raw[0] !== 0x1f || raw[1] !== 0x8b) return raw;
  return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/** { head, part(at: [offset, length]) } */
export async function loadPack(path, onBytes) {
  const [raw] = await Promise.all([bytes(path, onBytes), MeshoptDecoder.ready]);
  const n = new DataView(raw.buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n)));
  return { head, part: ([off, len]) => raw.subarray(4 + n + off, 4 + n + off + len) };
}

/** A tile's vertices (16 bytes each) and triangles. */
export function unpack(pack, t) {
  const verts = new Uint8Array(t.nv * 16);
  MeshoptDecoder.decodeVertexBuffer(verts, t.nv, 16, pack.part(t.v));
  const index = new Uint32Array(t.ni);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), t.ni, 4, pack.part(t.i));
  return { verts, index: t.nv < 65536 ? new Uint16Array(index) : index };
}

export function tileMesh(scene, name, t, { verts, index }, material, parent) {
  const engine = scene.getEngine();
  const mesh = new Mesh(name, scene, parent);
  const at = (kind, offset, size, type, normalized) => mesh.setVerticesBuffer(new VertexBuffer(engine, verts, kind, { offset, size, stride: 16, type, normalized, useBytes: true }));
  at('position', 0, 3, VertexBuffer.UNSIGNED_SHORT, true);
  at('along', 6, 1, VertexBuffer.UNSIGNED_SHORT, true);
  at('normal', 8, 3, VertexBuffer.BYTE, true);
  at('tag', 11, 3, VertexBuffer.UNSIGNED_BYTE, false);
  mesh.setIndices(index, t.nv);
  mesh.material = material;
  mesh.position.set(...t.lo);
  mesh.scaling.setAll(t.s);
  mesh.isPickable = false;
  const top = t.hi.map((h, k) => Math.max(0.001, (h - t.lo[k]) / t.s));
  mesh.setBoundingInfo(new BoundingInfo(Vector3.Zero(), new Vector3(...top)));
  mesh.doNotSerialize = true;
  return mesh;
}

export const loadJson = (path) => fetch(url(path)).then((r) => r.json());
