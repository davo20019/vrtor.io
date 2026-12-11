// The Sphinx: a mesh made by assets-src/giza/sphinx.py to its measured length and height, facing due east in its hollow.
import { Mesh, VertexData } from '@babylonjs/core';

// The tips of its paws, from OpenStreetMap's outline of it, and the floor it was carved down to, 20.22 m below its crown.
const AT = [363.2, -40.4, -431.5];

export async function loadSphinx(scene, url, material) {
  const buffer = await fetch(url).then((r) => {
    if (!r.ok) throw new Error('The Sphinx could not load.');
    return r.arrayBuffer();
  });
  const [nv, nt] = new Uint32Array(buffer, 0, 2);
  let at = 8;
  const take = (Type, n) => {
    const a = new Type(buffer, at, n);
    at += Math.ceil((n * Type.BYTES_PER_ELEMENT) / 4) * 4;
    return a;
  };
  const vd = new VertexData();
  vd.positions = Float32Array.from(take(Int16Array, nv * 3), (v) => v / 100);
  vd.normals = Float32Array.from(take(Int8Array, nv * 3), (v) => v / 127);
  vd.colors = Float32Array.from(take(Uint8Array, nv * 4), (v) => v / 255);
  vd.indices = take(Uint16Array, nt * 3);
  const m = new Mesh('sphinx', scene);
  vd.applyToMesh(m);
  m.position.fromArray(AT);
  m.material = material;
  return m;
}
