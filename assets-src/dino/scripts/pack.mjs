// node pack.mjs in.glb out.glb : a model as the app fetches it. Bones are cut in three along the body and each piece gets
// a lighter copy (<name>_lo) for when you stand back in a headset; some plants get one too; the far ground is by itself.
// Draco loses the order of triangles; the app puts them in a good one (src/order.js): meshopt's compression keeps the
// order, but made these files five times as big.
import { NodeIO } from '@gltf-transform/core';
import { KHRONOS_EXTENSIONS } from '@gltf-transform/extensions';
import { draco, prune } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';

const [src, out] = process.argv.slice(2);
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(KHRONOS_EXTENSIONS).registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule() });
const doc = await io.read(src), root = doc.getRoot(), buffer = root.listBuffers()[0], scene = root.listScenes()[0];

/** A new mesh of some of a primitive's triangles. */
function piece(prim, indices, name) {
  const map = new Map(), idx = new Uint32Array(indices.length);
  indices.forEach((v, i) => { if (!map.has(v)) map.set(v, map.size); idx[i] = map.get(v); });
  const p = doc.createPrimitive().setMaterial(prim.getMaterial()).setIndices(doc.createAccessor().setType('SCALAR').setArray(idx).setBuffer(buffer));
  for (const s of prim.listSemantics()) {
    const a = prim.getAttribute(s), n = a.getElementSize(), from = a.getArray(), to = new from.constructor(map.size * n);
    for (const [v, k] of map) for (let c = 0; c < n; c++) to[k * n + c] = from[v * n + c];
    p.setAttribute(s, doc.createAccessor().setType(a.getType()).setArray(to).setNormalized(a.getNormalized()).setBuffer(buffer));
  }
  return doc.createMesh(name).addPrimitive(p);
}
const floats = (prim, s) => new Float32Array(prim.getAttribute(s).getArray());
const corners = (prim) => new Uint32Array(prim.getIndices().getArray());

function lighterBone(prim) {
  const I = corners(prim), [idx, err] = MeshoptSimplifier.simplifyWithAttributes(I, floats(prim, 'POSITION'), 3, floats(prim, 'NORMAL'), 3, [0.3, 0.3, 0.3], null, Math.floor((I.length * 0.28) / 3) * 3, 0.004, ['LockBorder']);
  console.log('  lighter', I.length / 3, '->', idx.length / 3, err.toFixed(5));
  return idx;
}
for (const node of root.listNodes()) {
  const mesh = node.getMesh(), called = node.getName();
  if (!mesh || node.getSkin() || !/^(bones|skull|jaw|tusk[LR])$/.test(called)) continue;
  const prim = mesh.listPrimitives()[0], parent = node.getParentNode() ?? scene, at = node.getMatrix();
  const add = (m) => parent.addChild(doc.createNode(m.getName()).setMesh(m).setMatrix(at));
  let parts = [[called, Array.from(prim.getIndices().getArray())]];
  if (called === 'bones') {
    const I = parts[0][1], P = prim.getAttribute('POSITION').getArray(), zs = [];
    for (let t = 0; t < I.length; t += 3) zs.push((P[I[t] * 3 + 2] + P[I[t + 1] * 3 + 2] + P[I[t + 2] * 3 + 2]) / 3);
    const s = [...zs].sort((a, b) => a - b), cut = [s[Math.floor(s.length / 3)], s[Math.floor((2 * s.length) / 3)]];
    parts = [0, 1, 2].map((k) => [`bones${k}`, I.filter((_, i) => (zs[Math.floor(i / 3)] > cut[0]) + (zs[Math.floor(i / 3)] > cut[1]) === k)]);
  }
  for (const [name, I] of parts) {
    const full = piece(prim, I, name), fp = full.listPrimitives()[0];
    add(full);
    if (!/tusk/.test(name)) add(piece(fp, lighterBone(fp), `${name}_lo`));
  }
  node.dispose();
  mesh.dispose();
}

/** A plant of leaf strips (six corners each, in pairs from root to tip), with fewer of them: wider, two triangles each. */
function fewer(prim, keep, wide) {
  const I = prim.getIndices().getArray(), P = prim.getAttribute('POSITION').getArray(), of = [...Array(P.length / 3).keys()];
  const top = (v) => { while (of[v] !== v) v = of[v] = of[of[v]]; return v; };
  for (let t = 0; t < I.length; t += 3) for (const c of [1, 2]) of[top(I[t + c])] = top(I[t]);
  const groups = new Map();
  of.forEach((_, v) => { const g = top(v); groups.has(g) ? groups.get(g).push(v) : groups.set(g, [v]); });
  const idx = [], strips = new Set();
  let k = 0;
  for (const [g, vs] of groups) {
    if (vs.length !== 6) continue;
    strips.add(g);
    if ((k++ * keep) % 1 >= keep) continue;
    for (let i = 0; i < 6; i += 2) for (let c = 0; c < 3; c++) {
      const a = vs[i] * 3 + c, b = vs[i + 1] * 3 + c, m = (P[a] + P[b]) / 2, h = ((P[b] - P[a]) / 2) * wide;
      P[a] = m - h;
      P[b] = m + h;
    }
    idx.push(vs[0], vs[1], vs[4], vs[1], vs[5], vs[4]);
  }
  for (let t = 0; t < I.length; t += 3) if (!strips.has(top(I[t]))) idx.push(I[t], I[t + 1], I[t + 2]);
  console.log('  fewer leaves', I.length / 3, '->', idx.length / 3);
  return idx;
}
function lighterPlant(prim) {
  const I = corners(prim), idx = MeshoptSimplifier.simplifyWithAttributes(I, floats(prim, 'POSITION'), 3, floats(prim, 'TEXCOORD_0'), 2, [2, 2], null, Math.floor(I.length * 0.15) * 3, 0.05, [])[0];
  console.log('  lighter plant', I.length / 3, '->', idx.length / 3);
  return idx;
}
for (const node of root.listNodes()) {
  const name = node.getName(), mesh = node.getMesh(), prim = mesh?.listPrimitives()[0];
  const add = (n, I) => scene.addChild(doc.createNode(n).setMesh(piece(prim, I, n)));
  if (name === 'ground') {
    const I = prim.getIndices().getArray(), P = prim.getAttribute('POSITION').getArray(), near = [], far = [];
    for (let t = 0; t < I.length; t += 3) (Math.max(...[0, 1, 2].map((c) => Math.hypot(P[I[t + c] * 3], P[I[t + c] * 3 + 2]))) > 36 ? far : near).push(I[t], I[t + 1], I[t + 2]);
    add('ground', near);
    add('groundFar', far);
    node.dispose();
    mesh.dispose();
  }
  if (/^(fern[AB]|shrubA)$/.test(name)) add(`${name}_lo`, lighterPlant(prim));
  if (name === 'bush') {
    const own = piece(prim, Array.from(prim.getIndices().getArray()), name), op = own.listPrimitives()[0], idx = fewer(op, 0.62, 1.25);
    scene.addChild(doc.createNode('bush_lo').setMesh(piece(op, idx, 'bush_lo')));
    own.dispose();
  }
}
await doc.transform(prune({ keepAttributes: true, keepLeaves: true }), draco({ method: 'edgebreaker', quantizePosition: 14, quantizeTexcoord: 13, quantizeNormal: 10 }));
await io.write(out, doc);
