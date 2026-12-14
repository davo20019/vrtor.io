// Small shapes built on the Builder: solids from a plan, walls with a thickness, flights of steps, and columns as thin
// instances (one mesh for each kind of column, however many there are).
import { Color3, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Vector3, VertexData } from '@babylonjs/core';

export const area = (ring) => { let s = 0; for (let i = 0; i < ring.length; i++) { const [a, b] = ring[i], [c, d] = ring[(i + 1) % ring.length]; s += a * d - c * b; } return s / 2; };
export const ccw = (ring) => (area(ring) > 0 ? ring : [...ring].reverse());
const unit2 = (a) => { const l = Math.hypot(a[0], a[1]); return [a[0] / l, a[1] / l]; };
const left2 = ([x, z]) => [-z, x];
/** Offset a CCW polygon inward by t. */
export function inset(ring, t) {
  const n = ring.length, out = [];
  for (let i = 0; i < n; i++) {
    const p = ring[(i + n - 1) % n], q = ring[i], r = ring[(i + 1) % n];
    const d1 = unit2([q[0] - p[0], q[1] - p[1]]), d2 = unit2([r[0] - q[0], r[1] - q[1]]), n1 = left2(d1), n2 = left2(d2);
    const a = [p[0] + n1[0] * t, p[1] + n1[1] * t], b = [q[0] + n2[0] * t, q[1] + n2[1] * t];
    // Intersect a + s d1 with b + u d2.
    const den = d1[0] * d2[1] - d1[1] * d2[0], w = [b[0] - a[0], b[1] - a[1]], s = (w[0] * d2[1] - w[1] * d2[0]) / den;
    out.push([a[0] + d1[0] * s, a[1] + d1[1] * s]);
  }
  return out;
}

const fn = (y) => (typeof y === 'function' ? y : () => y);

/** A solid from plan `ring` [[x, z]...]: walls from y0(x, z) up to y1(x, z), and a top. Walls face out. */
export function prism(b, key, ring, y0, y1, { tile = 4, top = true, topKey = key, topTile = tile, col, sides = true, seg = 0 } = {}) {
  const r = ccw(ring), lo = fn(y0), hi = fn(y1);
  if (sides) for (let i = 0; i < r.length; i++) {
    const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], L = Math.hypot(bx - ax, bz - az);
    // Long walls over uneven ground are cut into pieces that follow it.
    const n = seg ? Math.max(1, Math.ceil(L / seg)) : 1;
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n, x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
      b.wall(key, x0, z0, x1, z1, lo(x0, z0), lo(x1, z1), hi(x0, z0), hi(x1, z1), { tile, s0: L * t0, ...(col ? { cb: col } : {}) });
    }
  }
  if (top) b.floor(topKey, [r], hi, { tile: topTile, ...(col ? { col } : {}) });
}

/** A pit: walls facing in from yTop down to yBottom, and its floor. */
export function pit(b, key, ring, yTop, yBottom, { tile = 4, floorKey = key, floor = true } = {}) {
  const r = [...ccw(ring)].reverse();
  for (let i = 0; i < r.length; i++) {
    const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length];
    b.wall(key, ax, az, bx, bz, yBottom, yBottom, yTop, yTop, { tile });
  }
  if (floor) b.floor(floorKey, [ccw(ring)], yBottom, { tile });
}

/** Is (x, z) inside polygon ring? */
export function inside(x, z, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/** A box given by its plan corners in the Temple's frame or any frame: four [x, z] corners, CCW or not. */
export const quadRing = (p, q, r, s) => [p, q, r, s];

/** A wall `t` thick along polyline `pts`, from y0(x, z) to y1(x, z). */
export function thickWall(b, key, pts, t, y0, y1, { tile = 4, seg = 12, top = true } = {}) {
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, az] = pts[k], [bx, bz] = pts[k + 1], L = Math.hypot(bx - ax, bz - az);
    if (L < 0.01) continue;
    const nx = (-(bz - az) / L) * t / 2, nz = ((bx - ax) / L) * t / 2;
    const ex = ((bx - ax) / L) * t / 2, ez = ((bz - az) / L) * t / 2;   // overlap the joints
    prism(b, key, [[ax - nx - ex, az - nz - ez], [bx - nx + ex, bz - nz + ez], [bx + nx + ex, bz + nz + ez], [ax + nx - ex, az + nz - ez]], y0, y1, { tile, seg, top });
  }
}

/**
 * A flight of `n` steps going up from (x0, z0) toward (x1, z1), `w` wide, from height ya to yb. Each step is a box
 * from the ground `base` up to its tread. Returns the floor height along the flight, for the walk grid.
 */
export function flight(b, key, [x0, z0], [x1, z1], w, ya, yb, n, { tile = 2, base = null } = {}) {
  const L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L, yaw = Math.atan2(-dz, dx), run = L / n;
  for (let k = 0; k < n; k++) {
    const y = ya + ((yb - ya) * (k + 1)) / n, cx = x0 + dx * run * (k + 0.5), cz = z0 + dz * run * (k + 0.5);
    const bottom = base ?? Math.min(ya, yb) - 0.5;
    b.box(key, cx, (y + bottom) / 2, cz, run + 0.02, y - bottom, w, yaw, { tile });
  }
  return (x, z) => {
    const t = Math.max(0, Math.min(0.9999, ((x - x0) * dx + (z - z0) * dz) / L));
    return ya + ((yb - ya) * (Math.floor(t * n) + 1)) / n;
  };
}

/** Plan rectangle (centre, along-axis length, width, yaw as in Builder.box): its four corners CCW. */
export function rect(cx, cz, len, wid, yaw = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw), P = (x, z) => [cx + x * c + z * s, cz - x * s + z * c];
  return ccw([P(-len / 2, -wid / 2), P(len / 2, -wid / 2), P(len / 2, wid / 2), P(-len / 2, wid / 2)]);
}

/**
 * Columns as thin instances: one mesh per kind (`shaft` diameter d and height h, a base and a capital), placed at
 * `spots` [[x, y, z]...]. Corinthian capitals are drawn as a flared drum with an abacus, the shaft with an entasis.
 */
export function columns(scene, name, spots, { d, h, material, seg = 12, capital = 'corinthian', shadows = null }) {
  const p = [], nrm = [], uv = [], idx = [];
  // A ring of the lathe; `lobes` > 0 swells it into leaves round the axis (the acanthus of a Corinthian capital).
  const ring = (y, r, v, lobes = 0, ph = 0) => { const k = p.length / 3; for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2, w = r * (1 + (lobes ? 0.34 * Math.max(0, Math.cos(a * lobes + ph)) ** 2 : 0)); p.push(Math.sin(a) * w, y, Math.cos(a) * w); nrm.push(Math.sin(a), 0, Math.cos(a)); uv.push(j / seg, v); } return k; };
  const band = (y0, r0, y1, r1, l0 = 0, l1 = 0, ph = 0) => {
    const a = ring(y0, r0, y0 / 3, l0, ph), c = ring(y1, r1, y1 / 3, l1, ph);
    for (let j = 0; j < seg; j++) idx.push(a + j, c + j, a + j + 1, a + j + 1, c + j, c + j + 1);
  };
  const block = (y0, y1, half) => {
    const k = p.length / 3;
    const corners = [[-half, -half], [half, -half], [half, half], [-half, half]];
    for (let f = 0; f < 4; f++) {
      const [ax, az] = corners[f], [bx, bz] = corners[(f + 1) % 4], nx = (az + bz) / 2, nz = -(ax + bx) / 2, l = Math.hypot(nx, nz);
      const q = p.length / 3;
      p.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az);
      for (let t = 0; t < 4; t++) nrm.push(-nx / l, 0, -nz / l);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      idx.push(q, q + 2, q + 1, q, q + 3, q + 2);
    }
    const q = p.length / 3;
    p.push(-half, y1, -half, half, y1, -half, half, y1, half, -half, y1, half); nrm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0); uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(q, q + 1, q + 2, q, q + 2, q + 3);
    return k;
  };
  const r = d / 2, base = 0.55 * d, cap = capital === 'corinthian' ? 1.15 * d : 0.45 * d;
  block(0, 0.18 * d, r * 1.45);                         // plinth
  band(0.18 * d, r * 1.3, 0.32 * d, r * 1.12);           // torus, roughly
  band(0.32 * d, r * 1.12, base, r);
  band(base, r, h * 0.35, r * 1.0);                      // shaft, with a slight entasis
  band(h * 0.35, r * 1.0, h - cap, r * 0.86);
  if (capital === 'corinthian') {
    // The Corinthian capital (Josephus, Ant. 15.414): a bell wrapped in two rows of acanthus leaves curling out, the
    // corner volutes under a square abacus with hollowed sides.
    const c0 = h - cap, cb = cap - 0.18 * d;
    band(c0, r * 0.9, c0 + 0.06 * d, r * 0.95);                                         // astragal
    const lv = seg >= 16 ? 8 : 6;
    band(c0 + 0.06 * d, r * 0.9, c0 + cb * 0.4, r * 1.0, 0, lv, 0);                      // lower leaves, tips curling out
    band(c0 + cb * 0.4, r * 0.92, c0 + cb * 0.72, r * 1.02, 0, lv, Math.PI / lv);        // upper leaves, between them
    band(c0 + cb * 0.72, r * 0.98, h - 0.18 * d, r * 1.12, 0, 4, Math.PI / 4);           // volutes out to the corners
    block(h - 0.18 * d, h, r * 1.38);
    // The four volutes, curling out under the abacus's corners.
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const cx = sx * r * 1.05, cz = sz * r * 1.05, e = r * 0.2, y0 = h - 0.18 * d - 0.3 * d, y1 = h - 0.18 * d, k = p.length / 3;
      for (const [x, y, z] of [[cx - e, y0, cz - e], [cx + e, y0, cz - e], [cx + e, y0, cz + e], [cx - e, y0, cz + e], [cx - e * 1.3, y1, cz - e * 1.3], [cx + e * 1.3, y1, cz - e * 1.3], [cx + e * 1.3, y1, cz + e * 1.3], [cx - e * 1.3, y1, cz + e * 1.3]]) { p.push(x, y, z); nrm.push(sx * 0.7, 0, sz * 0.7); uv.push(0, 0); }
      for (const [a0, a1] of [[0, 1], [1, 2], [2, 3], [3, 0]]) idx.push(k + a0, k + 4 + a0, k + a1, k + a1, k + 4 + a0, k + 4 + a1);
    }
  }
  else { band(h - cap, r * 0.88, h - 0.12 * d, r * 1.2); block(h - 0.12 * d, h, r * 1.3); }
  // Normals of the bands: recompute smooth (the flare needs tilted ones).
  const n2 = []; VertexData.ComputeNormals(p, idx, n2);
  // In runs of 200 (the spots come along the rows), so the runs out of view are not drawn (longer runs, fewer draws).
  const meshes = [], q = Quaternion.Identity();
  for (let s0 = 0; s0 < spots.length; s0 += 200) {
    const part = spots.slice(s0, s0 + 200);
    const m = new Mesh(spots.length > 200 ? `${name}-${s0 / 200}` : name, scene), vd = new VertexData();
    Object.assign(vd, { positions: p, indices: idx, normals: n2, uvs: uv }); vd.applyToMesh(m);
    m.material = material; m.isPickable = false; m.receiveShadows = true;
    const M = new Float32Array(part.length * 16);
    part.forEach(([x, y, z], i) => Matrix.Compose(new Vector3(1, 1, 1), q, new Vector3(x, y, z)).copyToArray(M, i * 16));
    m.thinInstanceSetBuffer('matrix', M, 16, true);
    m.thinInstanceRefreshBoundingInfo(false);
    m.freezeWorldMatrix();
    // Far off, a six-sided shaft and its capital block (the run's middle is the distance measured).
    const lo = MeshBuilder.CreateCylinder(`${m.name}-lo`, { height: h, diameterTop: d * 0.9, diameterBottom: d, tessellation: 6, cap: Mesh.NO_CAP }, scene);
    lo.position.y = h / 2; lo.bakeCurrentTransformIntoVertices(); lo.material = material; lo.isPickable = false;
    lo.thinInstanceSetBuffer('matrix', M.slice(), 16, true); lo.thinInstanceRefreshBoundingInfo(false); lo.freezeWorldMatrix();
    m.addLODLevel(80, lo);
    shadows?.push(m);
    meshes.push(m);
  }
  return meshes[0];
}
