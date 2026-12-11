// The body drawn in a few dozen draw calls instead of 3,273: every opaque part is copied, where it belongs, into one
// mesh per tissue and stretch of the body (the batches), and the parts themselves stop drawing. A part that is lit, held, moving,
// out of its place or hidden drops out of its batch (its vertices are collapsed in the vertex shader) and draws
// as itself again, so everything that moves or lights a part keeps working on the part's own mesh. Picking and
// the hand's reach still use the parts' own meshes; the batches can't be picked.
//
// Why: on a Quest the CPU cost of a draw call, twice a frame (one per eye), held the whole body to 9 fps.
import { Matrix, MaterialPluginBase, Mesh, Vector3, VertexBuffer } from '@babylonjs/core';
import { F_ATTR, giveDetail, partDetail } from './detail.js';

const ATTR = 'bodyPartOn';
/** The parts' usual layer mask (Babylon's default); 0 keeps a camera from drawing them. */
const SHOWN = 0x0fffffff;

class BatchPlugin extends MaterialPluginBase {
  constructor(material) {
    super(material, 'BodyBatch', 210, { BODY_BATCH: false }, true, true);
  }
  getClassName() {
    return 'BodyBatch';
  }
  prepareDefines(defines, scene, mesh) {
    defines.BODY_BATCH = !!mesh?.metadata?.batch;
  }
  getAttributes(attributes, scene, mesh) {
    if (mesh?.metadata?.batch) attributes.push(ATTR);
  }
  getCustomCode(type) {
    if (type !== 'vertex') return null;
    return {
      CUSTOM_VERTEX_DEFINITIONS: `#ifdef BODY_BATCH\nattribute float ${ATTR};\n#endif`,
      // Outside the clip volume on every axis: the part's triangles are dropped before any pixel is shaded.
      CUSTOM_VERTEX_MAIN_END: `#ifdef BODY_BATCH\nif (${ATTR} < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);\n#endif`,
    };
  }
}

/**
 * The stretch of the body a part is drawn with, by its centre in the body's frame (m, y up). A batch is one tissue in
 * one stretch: what's out of view isn't drawn, and what's further off is drawn with fewer triangles.
 */
const REGIONS = ['head', 'torso', 'arms', 'legs'];
function regionOf(x, y) {
  if (y > 1.43) return 'head';
  if (Math.abs(x) > 0.21 && y > 0.6) return 'arms';
  return y > 0.82 ? 'torso' : 'legs';
}
/** A tissue with fewer triangles than this, all told, isn't split. */
const SPLIT = 12000;
/**
 * Within NEAR metres of the eye a batch draws every triangle; to FAR its first reduction; beyond, its second. In the
 * headset never every triangle: leaning in drew 1.5 million of them, at 47 frames a second, for a difference (0.5 mm)
 * hardly to be seen. A part in the hand isn't in a batch, and always draws all of its own.
 */
const NEAR = 0.3, FAR = 0.85;
/** How much further or nearer than that before it changes back (so it doesn't flicker between two). */
const SLACK = 0.06;

/**
 * Builds the batches under `frame` from `meshes` (the parts, all at home and frozen); `surface` is surface.js's (or
 * null). Returns { sync, setHeadset, ... }: call sync after anything that changes which parts are lit, moving, out of place
 * or shown; setHeadset(true) draws with fewer triangles.
 */
export function createBatches(scene, frame, meshes, surface = null) {
  const engine = scene.getEngine();
  frame.computeWorldMatrix(true);
  const toFrame = Matrix.Invert(frame.getWorldMatrix());
  const byMaterial = new Map();
  const centre = new Vector3();
  for (const m of meshes) {
    if (!m.material) continue;
    if (!byMaterial.has(m.material)) byMaterial.set(m.material, []);
    byMaterial.get(m.material).push(m);
  }
  const groups = [];      // { mat, region, list }
  for (const [mat, list] of byMaterial) {
    if (!mat.pluginManager?.getPlugin('BodyBatch')) new BatchPlugin(mat);
    // A see-through tissue stays whole, so its parts keep one order, back to front.
    if (mat.needAlphaBlending() || list.reduce((a, m) => a + m.getTotalIndices() / 3, 0) < SPLIT) {
      groups.push({ mat, region: 'all', list });
      continue;
    }
    const split = Object.fromEntries(REGIONS.map((r) => [r, []]));
    for (const m of list) {
      Vector3.TransformCoordinatesToRef(m.getBoundingInfo().boundingBox.centerWorld, toFrame, centre);
      split[regionOf(centre.x, centre.y)].push(m);
    }
    for (const region of REGIONS) if (split[region].length) groups.push({ mat, region, list: split[region] });
  }

  const parts = [];        // { mesh, batch, start, count, home (Float32Array 16), on }
  const batches = [];
  const rel = new Matrix(), nrm = new Matrix(), p = new Vector3(), n = new Vector3();
  const LEVELS = 3;
  for (const { mat, region, list } of groups) {
    const extra = list.map((m) => {
      const s = surface?.get(m.name);
      return s && s.verts === m.getTotalVertices() && s.indices === m.getTotalIndices() ? s : null;
    });
    let verts = 0;
    const size = new Array(LEVELS).fill(0);
    list.forEach((m, i) => {
      verts += m.getTotalVertices();
      for (let l = 0; l < LEVELS; l++) size[l] += l && extra[i] ? extra[i].levels[l - 1].length : m.getTotalIndices();
    });
    // Small numbers (a byte a colour, two a normal): half the data for the headset to read per vertex.
    const pos = new Float32Array(verts * 3), nor = new Int16Array(verts * 4), col = new Uint8Array(verts * 4);
    const on = new Float32Array(verts);
    const fibrous = !!mat.pluginManager?.getPlugin('BodyDetail')?.fibre;
    const fib = fibrous ? new Int8Array(verts * 4) : null;
    // Every level's triangles one after another in one list; which stretch is drawn is the batch's level.
    const ind = new Uint32Array(size[0] + size[1] + size[2]);
    const first = [0, size[0], size[0] + size[1]];
    const fill = first.slice();
    let v0 = 0;
    const batch = new Mesh(`batch-${mat.name}-${region}`, scene);
    const list0 = list[0];
    list.forEach((m, i) => {
      m.getWorldMatrix().multiplyToRef(toFrame, rel);
      rel.toNormalMatrix(nrm);
      const P = m.getVerticesData(VertexBuffer.PositionKind), N = m.getVerticesData(VertexBuffer.NormalKind);
      const C = m.getVerticesData(VertexBuffer.ColorKind), I = m.getIndices();
      const count = m.getTotalVertices();
      const light = extra[i]?.light;
      for (let k = 0; k < count; k++) {
        const v = v0 + k;
        Vector3.TransformCoordinatesFromFloatsToRef(P[k * 3], P[k * 3 + 1], P[k * 3 + 2], rel, p);
        pos[v * 3] = p.x; pos[v * 3 + 1] = p.y; pos[v * 3 + 2] = p.z;
        Vector3.TransformNormalFromFloatsToRef(N[k * 3], N[k * 3 + 1], N[k * 3 + 2], nrm, n);
        n.normalize();
        nor[v * 4] = n.x * 32767; nor[v * 4 + 1] = n.y * 32767; nor[v * 4 + 2] = n.z * 32767;
        for (let c = 0; c < 3; c++) col[v * 4 + c] = C ? C[k * 4 + c] * 255 : 255;
        // The colour's fourth number is the light that reaches the vertex with the body whole (detail.js reads it); a
        // part drawn as itself has 1 there, so taken out it's lit as a thing on its own.
        col[v * 4 + 3] = light ? light[k] : 255;
      }
      for (let l = 0; l < LEVELS; l++) {
        const T = l && extra[i] ? extra[i].levels[l - 1] : I;
        for (let k = 0; k < T.length; k++) ind[fill[l]++] = T[k] + v0;
      }
      // The fibres are worked out once, here, from the part's vertices in the body; the part gets its own copy
      // (and its vertices' places in the body) only when it first draws as itself: see sync().
      const fibres = fib ? partDetail(m, rel).fibres : null;
      if (fibres) for (let k = 0; k < fibres.length; k++) fib[v0 * 4 + k] = fibres[k] * 127;
      parts.push({ mesh: m, batch, start: v0, count, home: Float32Array.from(m.getWorldMatrix().m), on: false, detail: false });
      v0 += count;
    });
    batch.setVerticesData(VertexBuffer.PositionKind, pos, false);
    batch.setVerticesBuffer(new VertexBuffer(engine, nor, VertexBuffer.NormalKind, false, false, 8, false, 0, 3, VertexBuffer.SHORT, true, true));
    batch.setVerticesBuffer(new VertexBuffer(engine, col, VertexBuffer.ColorKind, false, false, 4, false, 0, 4, VertexBuffer.UNSIGNED_BYTE, true, true));
    batch.hasVertexAlpha = false;
    batch.setIndices(ind, verts);
    if (fib) batch.setVerticesBuffer(new VertexBuffer(engine, fib, F_ATTR, false, false, 4, false, 0, 4, VertexBuffer.BYTE, true, true));
    batch.metadata = { batch: true, fib };
    const onBuffer = new VertexBuffer(engine, on, ATTR, true, false, 1);
    batch.setVerticesBuffer(onBuffer);
    // The glTF parts wind their triangles the other way from a new mesh's default.
    batch.sideOrientation = list0.sideOrientation;
    batch.parent = frame;
    batch.material = mat;
    batch.isPickable = false;
    batch.computeWorldMatrix(true);
    batch.freezeWorldMatrix();
    const sub = batch.subMeshes[0];
    sub.setBoundingInfo(batch.getBoundingInfo());
    const b = { mesh: batch, tissue: mat.name.slice(7), on, onBuffer, lo: Infinity, hi: -1, sub, first, size, level: -1 };
    setLevel(b, 0);
    batches.push(b);
    batch.metadata.index = batches.length - 1;
  }

  function setLevel(b, level) {
    if (b.level === level) return;
    b.level = level;
    b.sub.indexStart = b.first[level];
    b.sub.indexCount = b.size[level];
  }
  // Each frame, each batch's level: from how far the eye is from its box.
  let headset = false;
  // What muscle covers, while it's all on: it can't be seen but past an edge, so it's drawn with the fewest.
  const COVERED = new Set(['heart', 'valve', 'liver', 'bile', 'stomach', 'gut', 'kidney', 'spleen', 'pancreas', 'bladder', 'gland', 'bronchus', 'brain', 'whitematter', 'node']);
  let clothed = false, covered = false;
  scene.onBeforeRenderObservable.add(() => {
    const eye = scene.activeCamera?.globalPosition;
    if (!eye) return;
    for (const b of batches) {
      const { minimumWorld: lo, maximumWorld: hi } = b.mesh.getBoundingInfo().boundingBox;
      const dx = Math.max(lo.x - eye.x, 0, eye.x - hi.x), dy = Math.max(lo.y - eye.y, 0, eye.y - hi.y), dz = Math.max(lo.z - eye.z, 0, eye.z - hi.z);
      const d = clothed && COVERED.has(b.tissue) ? Infinity : Math.hypot(dx, dy, dz);
      const near = headset ? -1 : NEAR + (b.level === 0 ? SLACK : 0), far = FAR + (b.level < 2 ? SLACK : 0);
      setLevel(b, d < near ? 0 : d < far ? 1 : 2);
    }
  });

  // With the whole skin on, nothing under it can be seen (and the thin muscles of the face, an atlas's and not this
  // man's, don't show through it): only what's at the surface draws.
  const SURFACE = new Set(['skin', 'hair', 'sclera', 'eyedark', 'lens', 'tooth']);
  const skin = parts.filter((q) => q.batch.material.name === 'tissue-skin');
  const muscles = parts.filter((q) => q.batch.material.name === 'tissue-muscle');

  const skinBatches = [...new Set(skin.map((q) => q.batch))];
  const skinReady = () => skinBatches.every((m) => m.isReady(true));
  // Compiled now, not when the skin is first asked for.
  for (const m of skinBatches) m.material.forceCompilation(m);
  let waiting = false;
  scene.onBeforeRenderObservable.add(() => {
    if (waiting && skinReady()) sync();
  });

  const atHome = (part) => {
    const w = part.mesh.getWorldMatrix().m, h = part.home;
    for (let k = 0; k < 16; k++) if (Math.abs(w[k] - h[k]) > 1e-5) return false;
    return true;
  };
  function sync() {
    for (const part of parts) {
      const m = part.mesh;
      const inBatch = m.isEnabled() && !m.renderOverlay && m.isWorldMatrixFrozen && atHome(part);
      if (!inBatch && !part.detail && m.isEnabled()) {
        part.detail = true;
        const b = part.batch, fib = b.metadata.fib;
        const pos = b.getVerticesData(VertexBuffer.PositionKind).subarray(part.start * 3, (part.start + part.count) * 3);
        giveDetail(m, { pos: pos.slice(), fibres: fib ? Float32Array.from(fib.subarray(part.start * 4, (part.start + part.count) * 4), (x) => x / 127) : null });
      }
      m.layerMask = inBatch ? 0 : SHOWN;
      if (inBatch === part.on) continue;
      part.on = inBatch;
      const b = batches[part.batch.metadata.index];
      b.on.fill(inBatch ? 1 : 0, part.start, part.start + part.count);
      b.lo = Math.min(b.lo, part.start);
      b.hi = Math.max(b.hi, part.start + part.count);
    }
    clothed = muscles.filter((q) => q.on).length > muscles.length * 0.97;
    const whole = skin.length > 0 && skin.every((q) => q.mesh.isEnabled() && q.mesh.isWorldMatrixFrozen && atHome(q));
    // Not before the skin can be drawn: till its shader is compiled it isn't, and the body would be a pair of eyes and teeth.
    covered = whole && skinReady();
    waiting = whole && !covered;
    for (const b of batches) {
      if (b.hi >= 0) {
        b.onBuffer.updateDirectly(b.on.subarray(b.lo, b.hi), b.lo);
        b.any = b.on.includes(1);
        b.lo = Infinity;
        b.hi = -1;
      }
      b.mesh.setEnabled(!!b.any && (!covered || SURFACE.has(b.tissue)));
    }
  }
  sync();
  const partOf = new Map(parts.map((q) => [q.mesh, q]));
  return {
    sync,
    batches: batches.map((b) => b.mesh),
    /** Whether a part can be seen at all: not one the whole skin covers. */
    seen: (m) => !covered || !partOf.get(m)?.on || SURFACE.has(m.material.name.slice(7)),
    covered: () => covered,
    /** Whether a part is drawn by its batch (at home, still and unlit) rather than as itself. */
    inBatch: (m) => !!partOf.get(m)?.on,
    setHeadset: (on) => (headset = on), levels: () => batches.map((b) => [b.mesh.name, b.level, b.size]),
  };
}
