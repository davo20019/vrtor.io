// The body: BodyParts3D's parts and Z-Anatomy's additions, 3,273 in all (assets-src/body), each its own mesh, hung in the anatomy's own tree
// (models/body.json): Human body > system > organ > part > ... > the meshes. Every node of the tree is a
// TransformNode, so moving a node moves everything under it: take hold of the heart and its valves, walls and
// coronary vessels come along; take hold of one valve and only it comes out.
//
// A node that has been moved remembers where it belongs: let go of it close to there and it goes back in.
// Meshes and nodes that aren't moving have their world matrices frozen (3,273 meshes would otherwise be
// recomputed every frame); taking hold of a node thaws it and everything under it until it settles.
import { DracoDecoder, LoadAssetContainerAsync, Matrix, PickingInfo, Quaternion, Ray, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { createBatches } from './batch.js';
import { loadSurface } from './surface.js';
import { setWholeLight } from './detail.js';
import { createTissues } from './tissues.js';

const BASE = import.meta.env.BASE_URL;
DracoDecoder.DefaultConfiguration = {
  wasmUrl: `${BASE}draco/draco_wasm_wrapper_gltf.js`,
  wasmBinaryUrl: `${BASE}draco/draco_decoder_gltf.wasm`,
  fallbackUrl: `${BASE}draco/draco_decoder_gltf.js`,
};

/** Let go this close to where it belongs (m, and degrees) and a part goes back in. */
const HOME_DIST = 0.06;
const HOME_DEG = 25;
/** How long a part takes to glide home, or out to where it's sent (s). */
const GLIDE_S = 0.6;

const smooth = (t) => t * t * (3 - 2 * t);

/** How far along `ray` it enters the box lo..hi (0 if it starts inside), or null if it misses within its length. */
function boxEntry(ray, lo, hi) {
  let near = 0, far = ray.length;
  for (const k of ['x', 'y', 'z']) {
    const o = ray.origin[k], dir = ray.direction[k];
    if (Math.abs(dir) < 1e-12) {
      if (o < lo[k] || o > hi[k]) return null;
      continue;
    }
    let t1 = (lo[k] - o) / dir, t2 = (hi[k] - o) / dir;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > near) near = t1;
    if (t2 < far) far = t2;
    if (near > far) return null;
  }
  return near;
}

/** The squared distance from p to the triangle abc (Ericson, Real-Time Collision Detection, 5.1.5). */
function pointTriangle2(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  const off = (v, w) => {
    const x = apx - v * abx - w * acx, y = apy - v * aby - w * acy, z = apz - v * abz - w * acz;
    return x * x + y * y + z * z;
  };
  if (d1 <= 0 && d2 <= 0) return off(0, 0);
  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return off(1, 0);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return off(d1 / (d1 - d3), 0);
  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return off(0, 1);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return off(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return off(1 - w, w);
  }
  const sum = va + vb + vc;
  return sum === 0 ? off(0, 0) : off(vb / sum, vc / sum);
}

/**
 * Loads the body under `parent`. Returns the body's API (see the end). `onProgress(0..1)`; `lite` for the headset's
 * cheaper materials; `systems` to load first (the rest follow).
 */
export async function loadBody(scene, parent, { version = '1', lite = false, onProgress = () => {}, onStage = () => {} } = {}) {
  const t0 = performance.now();
  const ms = () => Math.round(performance.now() - t0);
  const info = await (await fetch(`${BASE}models/body.json?v=${version}`)).json();
  const nodes = info.nodes;
  const mats = createTissues(scene, { lite });

  // glTF is right-handed: the loader's root turns it into Babylon's frame. One such root for all the files.
  const frame = new TransformNode('body-gltf', scene);
  frame.parent = parent;
  frame.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), Math.PI);
  frame.scaling = new Vector3(1, 1, -1);

  // The tree as TransformNodes (the leaves are the meshes themselves, attached below).
  const tnode = new Array(nodes.length);
  for (const n of nodes) {
    if (n.el) continue;
    const t = new TransformNode(`n${n.id}`, scene);
    t.metadata = { node: n.id };
    t.rotationQuaternion = Quaternion.Identity();
    tnode[n.id] = t;
  }
  for (const n of nodes) if (!n.el) tnode[n.id].parent = n.parent === null ? frame : tnode[n.parent];

  const byEl = new Map(nodes.filter((n) => n.el).map((n) => [n.el, n]));
  const meshOf = new Array(nodes.length);
  const nodeOfMesh = new Map();
  const systems = info.systems;

  // One file per system of BodyParts3D's parts, and one of Z-Anatomy's additions (body-za.glb, its own licence).
  const files = info.files ?? systems.map((s) => s.id);
  const progress = Object.fromEntries(files.map((f) => [f, 0]));
  const sizes = info.sizes ?? {};
  const total = files.reduce((a, f) => a + (sizes[f] ?? 1), 0);
  const report = () => onProgress(files.reduce((a, f) => a + progress[f] * (sizes[f] ?? 1), 0) / total);
  // Downloading is quick; decoding and building 3,273 meshes is what takes long on a headset, so it is counted too.
  let built = 0;

  async function loadFile(file) {
    const container = await LoadAssetContainerAsync(`${BASE}models/body-${file}.glb?v=${version}`, scene, {
      onProgress: (e) => {
        if (!e.lengthComputable) return;
        progress[file] = e.loaded / e.total;
        report();
      },
    });
    container.addAllToScene();
    for (const m of container.meshes) {
      const n = byEl.get(m.name);
      if (!n) continue;
      // From the container's own root to ours: same frame, so the mesh's own transform carries over.
      m.parent = tnode[n.parent];
      m.material = mats[n.tissue] ?? mats.muscle;
      m.metadata = { node: n.id };
      m.isPickable = true;
      m.rotationQuaternion ??= Quaternion.Identity();
      meshOf[n.id] = m;
      nodeOfMesh.set(m, n.id);
    }
    for (const m of container.meshes) if (!nodeOfMesh.has(m)) m.dispose();
    for (const mat of container.materials) mat.dispose();
    progress[file] = 1;
    report();
    onStage('build', ++built / files.length, { file, ms: ms() });
  }
  const [surface] = await Promise.all([loadSurface(version), ...files.map(loadFile)]);
  onStage('built', 1, { ms: ms() });

  // ---- the tree's helpers
  const kids = (id) => nodes[id].kids;
  const parentOf = (id) => nodes[id].parent;
  const objOf = (id) => meshOf[id] ?? tnode[id];
  function* below(id) {
    yield id;
    for (const k of kids(id)) yield* below(k);
  }
  const meshesBelow = (id) => [...below(id)].map((i) => meshOf[i]).filter(Boolean);
  const path = (id) => {
    const out = [];
    for (let i = id; i !== null; i = parentOf(i)) out.unshift(i);
    return out;
  };
  const systemOf = (id) => nodes[id].system ?? null;

  // Where each node belongs: its local transform as loaded.
  const home = new Map();
  for (const n of nodes) {
    const o = objOf(n.id);
    if (!o) continue;
    home.set(n.id, { position: o.position.clone(), rotation: (o.rotationQuaternion ?? Quaternion.Identity()).clone(), scaling: o.scaling.clone() });
  }
  const isHome = (id) => {
    const o = objOf(id), h = home.get(id);
    return Vector3.Distance(o.position, h.position) < 1e-5 && Math.abs(Quaternion.Dot(o.rotationQuaternion, h.rotation)) > 0.99999 && Vector3.Distance(o.scaling, h.scaling) < 1e-4;
  };

  // ---- freezing: everything still is frozen; a node being moved is thawed with all it carries
  const thawed = new Map();      // node id -> count of reasons
  function thaw(id) {
    thawed.set(id, (thawed.get(id) ?? 0) + 1);
    if (thawed.get(id) > 1) return;
    for (const i of below(id)) {
      const o = objOf(i);
      if (o.unfreezeWorldMatrix) o.unfreezeWorldMatrix();
    }
    unsorted();
    batching.sync();
  }
  function settle(id) {
    const c = (thawed.get(id) ?? 1) - 1;
    if (c > 0) return thawed.set(id, c);
    thawed.delete(id);
    // Frozen again once its new place is computed (a held ancestor keeps its own thaw).
    for (const i of below(id)) {
      const o = objOf(i);
      o.computeWorldMatrix(true);
      if (!heldAbove(i)) o.freezeWorldMatrix?.();
    }
    unsorted();
    batching.sync();
  }
  const heldAbove = (id) => {
    for (let i = parentOf(id); i !== null; i = parentOf(i)) if (thawed.has(i)) return true;
    return false;
  };
  function freezeAll() {
    for (const n of nodes) {
      const o = objOf(n.id);
      o.computeWorldMatrix(true);
      o.freezeWorldMatrix?.();
    }
    for (const m of meshOf) {
      if (!m) continue;
      m.material?.freeze?.();
    }
  }
  frame.computeWorldMatrix(true);
  freezeAll();
  onStage('frozen', 1, { ms: ms() });
  const batches = createBatches(scene, frame, meshOf.filter(Boolean), surface);
  // Babylon looks at every mesh in the scene every frame to see if it's in view; over 3,000 of them here draw nothing
  // (their batch draws them), and looking took half the headset's time for a frame. It's given the others only.
  let drawn = null;
  const stale = () => (drawn = null);
  scene.onNewMeshAddedObservable.add(stale);
  scene.onMeshRemovedObservable.add(stale);
  scene.getActiveMeshCandidates = () => {
    if (!drawn) {
      const data = scene.meshes.filter((m) => !nodeOfMesh.has(m) || (m.layerMask !== 0 && m.isEnabled()));
      drawn = { data, length: data.length };
    }
    return drawn;
  };
  // Once a frame at most, however many parts are moved or lit in it: going through them all takes a millisecond or two.
  let unsynced = false;
  const batching = {
    sync() {
      unsynced = true;
      stale();
    },
  };
  scene.onBeforeRenderObservable.add(() => {
    if (!unsynced) return;
    unsynced = false;
    batches.sync();
    stale();
  });
  onStage('batched', 1, { ms: ms() });

  // ---- moving a node about with a hand (or a mouse): it keeps the offset it had from the hand when taken
  const tmp = { m: new Matrix(), inv: new Matrix(), s: new Vector3(), q: new Quaternion(), p: new Vector3() };
  /** hand: a world Matrix. Returns a hold token; its `scale` grows or shrinks the part about its middle (1: as it was taken). */
  function take(id, hand) {
    const o = objOf(id);
    stopGlide(id);
    thaw(id);
    o.computeWorldMatrix(true);
    const inv = Matrix.Invert(hand);
    return { id, offset: o.getWorldMatrix().multiply(inv), pivot: Vector3.TransformCoordinates(centreOf(id), inv), scale: 1 };
  }
  /** Moves a held node so it keeps its offset from the hand. */
  function follow(hold, hand) {
    const o = objOf(hold.id);
    let desired = hold.offset;
    if (hold.scale !== 1) {
      const c = hold.pivot, k = hold.scale;
      desired = desired.multiply(Matrix.Scaling(k, k, k).setTranslationFromFloats(c.x * (1 - k), c.y * (1 - k), c.z * (1 - k)));
    }
    desired = desired.multiply(hand);
    const p = o.parent;
    p.computeWorldMatrix(true);
    p.getWorldMatrix().invertToRef(tmp.inv);
    desired.multiplyToRef(tmp.inv, tmp.m);
    tmp.m.decompose(tmp.s, tmp.q, tmp.p);
    o.position.copyFrom(tmp.p);
    o.rotationQuaternion.copyFrom(tmp.q);
    o.scaling.copyFrom(tmp.s);
  }
  /** How many times its real size a node is drawn (with everything that holds it). */
  function scaleOf(id) {
    let k = 1;
    for (let i = id; i !== null; i = parentOf(i)) {
      const h = home.get(i);
      if (h) k *= objOf(i).scaling.x / h.scaling.x;
    }
    return k;
  }
  /** Lets go: near where it belongs (and near its own size) it glides back in. Returns 'home' or 'out'. */
  function drop(hold) {
    const id = hold.id;
    const o = objOf(id), h = home.get(id);
    const grown = o.scaling.x / h.scaling.x;
    const near = Vector3.Distance(worldOf(id, o.position), worldOf(id, h.position)) < HOME_DIST
      && angleDeg(o.rotationQuaternion, h.rotation) < HOME_DEG && grown > 0.7 && grown < 1.4;
    if (near) {
      glide(id, h.position, h.rotation, () => settle(id), h.scaling);
      // The glide has its own hold on it; the hand's ends here.
      settle(id);
      return 'home';
    }
    settle(id);
    return 'out';
  }
  /** A local position of node `id`'s in world space (to compare distances as the eye sees them). */
  function worldOf(id, local) {
    const p = objOf(id).parent;
    return Vector3.TransformCoordinates(local, p.getWorldMatrix());
  }
  const angleDeg = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * 180) / Math.PI;

  // ---- gliding: back home, or out in front of the viewer
  const glides = new Map();
  function glide(id, position, rotation, done = () => {}, scaling = null) {
    const o = objOf(id);
    stopGlide(id);
    thaw(id);
    glides.set(id, { a: o.position.clone(), b: position.clone(), qa: o.rotationQuaternion.clone(), qb: rotation.clone(), sa: o.scaling.clone(), sb: (scaling ?? o.scaling).clone(), t: 0, done });
  }
  function stopGlide(id) {
    const g = glides.get(id);
    if (!g) return;
    glides.delete(id);
    settle(id);
  }
  scene.onBeforeRenderObservable.add(() => {
    if (!glides.size) return;
    const dt = scene.getEngine().getDeltaTime() / 1000;
    for (const [id, g] of glides) {
      g.t = Math.min(1, g.t + dt / GLIDE_S);
      const k = smooth(g.t);
      const o = objOf(id);
      Vector3.LerpToRef(g.a, g.b, k, o.position);
      Quaternion.SlerpToRef(g.qa, g.qb, k, o.rotationQuaternion);
      Vector3.LerpToRef(g.sa, g.sb, k, o.scaling);
      if (g.t >= 1) {
        glides.delete(id);
        g.done();
      }
    }
  });

  /** Sends a node out to a world position (its centre there), facing as it was, `grow` times the size it is now. */
  function sendTo(id, worldCentre, done, grow = 1) {
    const o = objOf(id);
    const p = o.parent;
    p.computeWorldMatrix(true);
    o.computeWorldMatrix(true);
    const inv = Matrix.Invert(p.getWorldMatrix());
    const c = Vector3.TransformCoordinates(centreOf(id), inv), to = Vector3.TransformCoordinates(worldCentre, inv);
    // Grown about its centre, its origin moves off from there by as much.
    glide(id, to.add(o.position.subtract(c).scale(grow)), o.rotationQuaternion, () => {
      settle(id);
      done?.();
    }, o.scaling.scale(grow));
  }
  /** Grows or shrinks a node where it is. */
  const grow = (id, k, done) => sendTo(id, centreOf(id), done, k);
  /** Back where it belongs, with any part of it that had been taken from it. */
  function putBack(id, done) {
    let left = 1;
    const one = () => { if (--left === 0) done?.(); };
    for (const i of below(id)) {
      if (!objOf(i) || (i !== id && isHome(i))) continue;
      left++;
      const h = home.get(i);
      glide(i, h.position, h.rotation, () => {
        settle(i);
        one();
      }, h.scaling);
    }
    one();
  }
  /** Everything taken out of a node is back in it, at once. */
  function snap(id) {
    let any = false;
    for (const i of below(id)) {
      if (i === id || !objOf(i) || (!glides.has(i) && isHome(i))) continue;
      any = true;
      stopGlide(i);
      const o = objOf(i), h = home.get(i);
      o.position.copyFrom(h.position);
      o.rotationQuaternion.copyFrom(h.rotation);
      o.scaling.copyFrom(h.scaling);
    }
    if (!any) return;
    thaw(id);
    settle(id);
  }
  /** Everything that has been moved goes back. */
  function putAllBack() {
    for (const n of nodes) {
      if (!objOf(n.id) || isHome(n.id)) continue;
      const h = home.get(n.id);
      glide(n.id, h.position, h.rotation, () => settle(n.id), h.scaling);
    }
  }
  const movedCount = () => nodes.filter((n) => objOf(n.id) && !isHome(n.id)).length;

  // ---- what's where
  function boxOf(id) {
    const lo = new Vector3(Infinity, Infinity, Infinity), hi = lo.scale(-1);
    for (const m of meshesBelow(id)) {
      if (!m.isEnabled()) continue;
      m.computeWorldMatrix(true);
      const b = m.getBoundingInfo().boundingBox;
      lo.minimizeInPlace(b.minimumWorld);
      hi.maximizeInPlace(b.maximumWorld);
    }
    return { lo, hi };
  }
  function centreOf(id) {
    const { lo, hi } = boxOf(id);
    return Number.isFinite(lo.x) ? lo.add(hi).scale(0.5) : objOf(id).getAbsolutePosition();
  }
  // ---- what a hand at a point touches. What's seen there comes first: the part the eye sees within `reach` of the point
  // (a hand goes a little into what it touches). Failing that the part whose surface is nearest, and failing that the
  // smallest one the point is inside of.
  const shape = new Map();       // mesh -> { pos, idx } in its own space, its 0.5 mm reduction if there is one
  function shapeOf(m) {
    let g = shape.get(m);
    if (!g) {
      const x = surface?.get(m.name);
      const idx = x && x.verts === m.getTotalVertices() && x.indices === m.getTotalIndices() ? x.levels[0] : m.getIndices();
      shape.set(m, (g = { pos: m.getVerticesData(VertexBuffer.PositionKind), idx }));
    }
    return g;
  }
  const toEye = new Ray(Vector3.Zero(), Vector3.Forward());
  function touch(point, reach, eye = null) {
    const ok = (m) => nodeOfMesh.has(m) && m.isEnabled() && m.isVisible && m.isPickable && batches.seen(m);
    // (With the whole skin on, the skin is all there is: no need to look.)
    if (eye && !batches.covered()) {
      const d = Vector3.Distance(eye, point);
      toEye.origin.copyFrom(eye);
      point.subtractToRef(eye, toEye.direction);
      toEye.direction.normalize();
      toEye.length = d + reach;
      const hit = pick(toEye, ok, false);
      if (hit.hit && Math.abs(hit.distance - d) <= reach) return nodeOfMesh.get(hit.pickedMesh);
    }
    if (isCut(point)) return null;
    const near = [];
    if (!cells) sortCells();
    const consider = (m) => {
      if (!ok(m)) return;
      const { minimumWorld: lo, maximumWorld: hi } = m.getBoundingInfo().boundingBox;
      const dx = Math.max(lo.x - point.x, 0, point.x - hi.x), dy = Math.max(lo.y - point.y, 0, point.y - hi.y), dz = Math.max(lo.z - point.z, 0, point.z - hi.z);
      const d = Math.hypot(dx, dy, dz);
      if (d < reach) near.push({ m, d });
    };
    for (const m of others) if (nodeOfMesh.has(m)) consider(m);
    for (const c of cells) if (point.x > c.lo.x - reach && point.x < c.hi.x + reach && point.y > c.lo.y - reach && point.y < c.hi.y + reach && point.z > c.lo.z - reach && point.z < c.hi.z + reach) c.list.forEach(consider);
    near.sort((a, b) => a.d - b.d);
    let best = null, dist = reach;
    for (const { m, d } of near) {
      if (d >= dist) break;
      const at = surfaceDistance(m, point, dist);
      if (at < dist) {
        dist = at;
        best = m;
      }
    }
    if (!best) {
      let size = Infinity;
      for (const { m, d } of near) {
        const { minimumWorld: lo, maximumWorld: hi } = m.getBoundingInfo().boundingBox;
        const v = (hi.x - lo.x) * (hi.y - lo.y) * (hi.z - lo.z);
        if (d === 0 && v < size && holds(m, point)) {
          size = v;
          best = m;
        }
      }
    }
    return best ? nodeOfMesh.get(best) : null;
  }
  const local = new Vector3();
  /** How far `point` (world) is from the mesh's surface, if it's within `limit` (else Infinity). */
  function surfaceDistance(m, point, limit) {
    const { pos, idx } = shapeOf(m);
    const w = m.getWorldMatrix();
    w.invertToRef(tmp.inv);
    Vector3.TransformCoordinatesToRef(point, tmp.inv, local);
    const k = Math.hypot(w.m[0], w.m[1], w.m[2]) || 1;
    const px = local.x, py = local.y, pz = local.z, most = limit / k;
    let best = most * most;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      const x = pos[a], y = pos[a + 1], z = pos[a + 2];
      const d = pointTriangle2(px, py, pz, x, y, z, pos[b], pos[b + 1], pos[b + 2], pos[c], pos[c + 1], pos[c + 2]);
      if (d < best) best = d;
    }
    return best < most * most ? Math.sqrt(best) * k : Infinity;
  }
  /** Whether `point` (world) is inside the mesh: a line from it crosses the surface an odd number of times. */
  function holds(m, point) {
    const { pos, idx } = shapeOf(m);
    m.getWorldMatrix().invertToRef(tmp.inv);
    Vector3.TransformCoordinatesToRef(point, tmp.inv, local);
    const { x, y, z } = local;
    let n = 0;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      // Along +x: the triangle's shadow on the yz plane, and where along x it's crossed.
      const ay = pos[a + 1] - y, az = pos[a + 2] - z, by = pos[b + 1] - y, bz = pos[b + 2] - z, cy = pos[c + 1] - y, cz = pos[c + 2] - z;
      const u = by * cz - bz * cy, v = cy * az - cz * ay, t = ay * bz - az * by;
      if ((u < 0 || v < 0 || t < 0) && (u > 0 || v > 0 || t > 0)) continue;
      const sum = u + v + t;
      if (sum === 0) continue;
      if ((pos[a] * u + pos[b] * v + pos[c] * t) / sum > x) n++;
    }
    return n % 2 === 1;
  }

  // ---- picking along a ray (the headset's controllers do it every frame, each): Babylon tests the triangles of
  // every part whose box the ray crosses, which through a whole body is hundreds of thousands of triangles, about
  // 25 ms a ray on a Quest. Parts are tried nearest box first instead, and the search stops once the next box
  // starts beyond the nearest hit: usually one or two parts. Their boxes are kept in cells of space, so a ray that
  // misses a cell misses all its parts at once.
  const CELL = 0.3;
  let cells = null;              // [{ lo, hi, list }], the still parts; null when they need sorting again
  let others = [];               // everything else: the parts being moved, and what isn't the body
  const sortCells = () => {
    const by = new Map();
    others = scene.meshes.filter((m) => !nodeOfMesh.has(m));
    for (const m of meshOf) {
      if (!m || !m.isEnabled()) continue;
      if (!m.isWorldMatrixFrozen) {
        others.push(m);
        continue;
      }
      const { centerWorld: c, minimumWorld: lo, maximumWorld: hi } = m.getBoundingInfo().boundingBox;
      const key = `${Math.floor(c.x / CELL)},${Math.floor(c.y / CELL)},${Math.floor(c.z / CELL)}`;
      let cell = by.get(key);
      if (!cell) by.set(key, (cell = { lo: lo.clone(), hi: hi.clone(), list: [] }));
      cell.lo.minimizeInPlace(lo);
      cell.hi.maximizeInPlace(hi);
      cell.list.push(m);
    }
    cells = [...by.values()];
  };
  const unsorted = () => (cells = null);
  scene.onNewMeshAddedObservable.add(unsorted);
  scene.onMeshRemovedObservable.add(unsorted);
  const candidates = [];
  const pickTmp = { inv: new Matrix(), ray: new Ray(Vector3.Zero(), Vector3.Forward()) };
  // A controller's ray (the one with the scene's own predicate) is worked out every other frame, its last answer
  // standing in between: 14 ms late can't be seen, and it's the dearest thing the headset's processor does.
  const lastPick = new WeakMap();
  scene.pickWithRay = (ray, predicate, fastCheck, trianglePredicate) => {
    if (!predicate || predicate !== scene.pointerMovePredicate || fastCheck) return pick(ray, predicate, fastCheck, trianglePredicate);
    const frameId = scene.getFrameId(), last = lastPick.get(ray);
    if (last && last.frame === frameId - 1) return last.hit;
    const hit = pick(ray, predicate, fastCheck, trianglePredicate);
    lastPick.set(ray, { frame: frameId, hit });
    return hit;
  };
  // Cut open (slice.js), the body is only there on one side of a plane: a ray that starts on the other meets it from
  // where it crosses.
  let cut = null;                // a Plane: the body in front of it (its positive side) is cut away
  const isCut = (point) => !!cut && cut.signedDistanceTo(point) > 0;
  const cutRay = new Ray(Vector3.Zero(), Vector3.Forward());
  function pick(ray, predicate, fastCheck, trianglePredicate) {
    if (!cells) sortCells();
    const eligible = (m) => (predicate ? predicate(m, -1) : m.isEnabled() && m.isVisible && m.isPickable);
    let best = null;
    // The still body is drawn cut; what's lit, or out of its place, is drawn whole.
    let skip = 0, still = ray;
    if (isCut(ray.origin)) {
      const t = ray.intersectsPlane(cut);
      if (t === null || t > ray.length) still = null;
      else {
        skip = t;
        cutRay.origin.copyFrom(ray.origin).addInPlace(ray.direction.scale(t));
        cutRay.direction.copyFrom(ray.direction);
        cutRay.length = ray.length - t;
        still = cutRay;
      }
    }
    candidates.length = 0;
    const consider = (m) => {
      const b = m.getBoundingInfo().boundingBox;
      const r = cut && batches.inBatch(m) ? still : ray;
      if (!r) return;
      const d = boxEntry(r, b.minimumWorld, b.maximumWorld);
      if (d !== null && eligible(m)) candidates.push({ d: r === ray ? d : d + skip, m, r });
    };
    // What isn't a still part is always tried: its box may be a frame behind it.
    for (const m of others) if (m.subMeshes && eligible(m)) candidates.push({ d: 0, m, r: ray });
    for (const cell of cells) if (boxEntry(ray, cell.lo, cell.hi) !== null) cell.list.forEach(consider);
    candidates.sort((a, b) => a.d - b.d);
    for (const { d, m, r } of candidates) {
      if (best?.hit && d > best.distance) break;
      // As Babylon's own pick does it, one mesh: the ray in the mesh's space, the hit back in the world's.
      const world = m.getWorldMatrix();
      world.invertToRef(pickTmp.inv);
      Ray.TransformToRef(r, pickTmp.inv, pickTmp.ray);
      const hit = m.intersects(pickTmp.ray, fastCheck, trianglePredicate, false, world);
      if (!hit?.hit) continue;
      if (r !== ray) hit.distance += skip;
      if (!best?.hit || hit.distance < best.distance) {
        hit.ray = ray;
        best = hit;
        if (fastCheck) break;
      }
    }
    return best ?? new PickingInfo();
  }

  // ---- showing and hiding: by system, or by node
  const hidden = new Set();     // node ids hidden by the visitor
  const systemOn = Object.fromEntries(systems.map((s) => [s.id, true]));
  /** "Show only this" (a node id, or several in an array for a tour's stop): everything else hidden, whatever the layer; null shows the layer again. */
  let only = null;
  let onlySet = null;
  function refreshVisibility() {
    for (const n of nodes) {
      const m = meshOf[n.id];
      if (!m) continue;
      let on, inside = false;
      if (onlySet) for (let i = n.id; i !== null; i = parentOf(i)) if (onlySet.has(i)) inside = true;
      if (only !== null) {
        on = inside;
      } else {
        // A part that only reaches an organ of another system (the penis's vessels) goes off with that organ.
        on = systemOn[n.system] !== false && (!n.with || systemOn[n.with] !== false);
        for (let i = n.id; on && i !== null; i = parentOf(i)) if (hidden.has(i)) on = false;
      }
      m.setEnabled(on);
    }
    unsorted();
    batching.sync();
  }
  function isolate(id) {
    only = id;
    onlySet = id === null ? null : new Set(Array.isArray(id) ? id : [id]);
    // The light worked out with the body whole isn't the light on a part shown alone.
    setWholeLight(scene, id === null ? 1 : 0);
    refreshVisibility();
  }
  /** The node with this exact name (tours and the quiz name their parts), or null. */
  const byName = new Map(nodes.map((n) => [n.name, n.id]));
  const idOf = (name) => byName.get(name) ?? null;
  function setSystem(id, on) {
    systemOn[id] = on;
    refreshVisibility();
  }
  function hide(id) {
    hidden.add(id);
    refreshVisibility();
  }
  function showAll() {
    hidden.clear();
    refreshVisibility();
  }

  // ---- highlight: an overlay on the meshes under a node
  const lit = new Map();         // key -> node id
  function highlight(key, id, color, strength = 0.28) {
    const before = lit.get(key);
    if (before === id) return;
    lit.set(key, id);
    if (id === null || id === undefined) lit.delete(key);
    const want = new Map();
    for (const [, v] of lit) for (const m of meshesBelow(v)) want.set(m, true);
    if (before !== undefined && before !== null) for (const m of meshesBelow(before)) if (!want.has(m)) m.renderOverlay = false;
    if (id !== null && id !== undefined) {
      for (const m of meshesBelow(id)) {
        m.renderOverlay = true;
        m.overlayColor = color;
        m.overlayAlpha = strength;
      }
    }
    batching.sync();
  }

  return {
    info,
    nodes,
    systems,
    frame,
    meshes: meshOf.filter(Boolean),
    nodeOfMesh: (m) => nodeOfMesh.get(m) ?? null,
    parentOf,
    path,
    systemOf,
    below,
    meshesBelow,
    centreOf,
    boxOf,
    touch,
    objOf,
    scaleOf,
    grow,
    snap,
    setCut: (plane) => (cut = plane),
    isHome,
    take,
    follow,
    drop,
    sendTo,
    putBack,
    putAllBack,
    movedCount,
    setSystem,
    systemOn: (id) => systemOn[id] !== false,
    hide,
    showAll,
    hiddenCount: () => hidden.size,
    isolate,
    isolated: () => only,
    idOf,
    highlight,
    count: nodes.filter((n) => n.el).length,
    batches,
  };
}
