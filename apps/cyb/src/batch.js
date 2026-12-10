// The truck drawn in far fewer draw calls. It's built of some 370 parts, each its own mesh so it can be taken apart,
// and on a headset every draw call costs twice, once an eye. While nothing is off, parts of one material that move
// together are drawn as one copy of them all; the parts themselves stay where they are for the pointer, undrawn.
//
// Two sets of copies: shut, with the doors, the tailgate and the lids as part of the body, for the road; and open,
// with each of those on its own, for while one stands open or moves. Taking the truck apart brings the parts back.
import { Mesh, Matrix, Vector3, VertexBuffer } from '@babylonjs/core';

/** Babylon's usual layer mask; 0 keeps every camera from drawing a mesh (the pointer still finds it). */
const SHOWN = 0x0fffffff;
const VEC3 = [VertexBuffer.PositionKind, VertexBuffer.NormalKind];
const VEC2 = [VertexBuffer.UVKind, VertexBuffer.UV2Kind];

/**
 * meshes: the truck's own. root: its node. moving: the nodes that turn or slide whenever they like (wheels, yoke).
 * opening: those that only move when something is opened (doors, gates). keep(mesh): true for a mesh to leave alone.
 * Returns { set(mode), mode, meshes }: mode 'parts', 'shut' or 'open'.
 */
export function createBatches(scene, { meshes, root, moving, opening, keep }) {
  const movers = new Set(moving), openers = new Set(opening);
  const rigidRoot = (m, alsoOpening) => {
    for (let n = m; n && n !== root; n = n.parent) if (movers.has(n) || (alsoOpening && openers.has(n))) return n;
    return root;
  };
  const eligible = meshes.filter((m) => !m.isAnInstance && !m.hasInstances && m.material && m.getTotalVertices() > 0
    && m.subMeshes.length === 1 && !m.material.needAlphaBlending() && !keep(m));
  root.computeWorldMatrix(true);

  function build(mode) {
    const groups = new Map();
    for (const m of eligible) {
      const r = rigidRoot(m, mode === 'open');
      const uvs = VEC2.filter((k) => m.isVerticesDataPresent(k)).join();
      const key = `${r.uniqueId}|${m.material.uniqueId}|${uvs}|${m.sideOrientation}`;
      if (!groups.has(key)) groups.set(key, { r, list: [] });
      groups.get(key).list.push(m);
    }
    const made = [], covered = [];
    for (const { r, list } of groups.values()) {
      if (list.length < 2) continue;
      made.push(merge(r, list, mode));
      covered.push(...list);
    }
    return { made, covered };
  }

  function merge(r, list, mode) {
    const inv = Matrix.Invert(r.computeWorldMatrix(true));
    const verts = list.reduce((a, m) => a + m.getTotalVertices(), 0);
    const indices = new Uint32Array(list.reduce((a, m) => a + m.getTotalIndices(), 0));
    const data = {};
    for (const k of VEC3) data[k] = new Float32Array(verts * 3);
    for (const k of VEC2) if (list[0].isVerticesDataPresent(k)) data[k] = new Float32Array(verts * 2);
    const v = new Vector3(), toRoot = new Matrix(), turn = new Matrix();
    let at = 0, i = 0;
    for (const m of list) {
      m.computeWorldMatrix(true).multiplyToRef(inv, toRoot);
      toRoot.toNormalMatrix(turn);
      const n = m.getTotalVertices();
      for (const k of VEC3) {
        const from = m.getVerticesData(k), out = data[k], normal = k === VertexBuffer.NormalKind;
        for (let j = 0; j < n; j++) {
          if (normal) {
            Vector3.TransformNormalFromFloatsToRef(from[j * 3], from[j * 3 + 1], from[j * 3 + 2], turn, v);
            v.normalize();
          } else Vector3.TransformCoordinatesFromFloatsToRef(from[j * 3], from[j * 3 + 1], from[j * 3 + 2], toRoot, v);
          v.toArray(out, (at + j) * 3);
        }
      }
      for (const k of VEC2) if (data[k]) data[k].set(m.getVerticesData(k).subarray(0, n * 2), at * 2);
      // (a part turned inside out on its way to the root has its triangles wound back)
      const flip = toRoot.determinant() < 0;
      const ix = m.getIndices();
      for (let j = 0; j < ix.length; j += 3) {
        indices[i++] = ix[j] + at;
        indices[i++] = ix[j + (flip ? 2 : 1)] + at;
        indices[i++] = ix[j + (flip ? 1 : 2)] + at;
      }
      at += n;
    }
    const mesh = new Mesh(`batch-${mode}-${list[0].material.name}`, scene);
    for (const k of Object.keys(data)) mesh.setVerticesData(k, data[k], false);
    mesh.setIndices(indices, verts);
    mesh.parent = r;
    mesh.sideOrientation = list[0].sideOrientation;
    mesh.material = list[0].material;
    mesh.isPickable = false;
    mesh.layerMask = 0;
    return mesh;
  }

  const sets = { parts: { made: [], covered: [] }, shut: build('shut'), open: build('open') };
  let mode = 'parts';
  return {
    get mode() { return mode; },
    /** Every copy, for what else draws the truck (its shadows). */
    meshes: [...sets.shut.made, ...sets.open.made],
    set(next) {
      if (next === mode) return false;
      for (const m of sets[mode].made) m.layerMask = 0;
      for (const m of sets[mode].covered) m.layerMask = SHOWN;
      mode = next;
      for (const m of sets[mode].covered) m.layerMask = 0;
      for (const m of sets[mode].made) m.layerMask = SHOWN;
      return true;
    },
  };
}
