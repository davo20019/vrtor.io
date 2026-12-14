// Small geometry kit for the tomb: rough-cut rock surfaces as displaced grids that meet their neighbours exactly,
// lathe and tube shapes for the furniture, and a collector that merges everything by material at the end.
import { Color4, Mesh, MeshBuilder, Vector3, VertexData } from '@babylonjs/core';

export const V = (x, y, z) => new Vector3(x, y, z);

/** Deterministic value noise in 3D, about -1..1, smooth at 1/scale. */
function hash(x, y, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const s = (t) => t * t * (3 - 2 * t);
  const u = s(xf), v = s(yf), w = s(zf);
  let out = 0;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) {
    out += hash(xi + i, yi + j, zi + k) * (i ? u : 1 - u) * (j ? v : 1 - v) * (k ? w : 1 - w);
  }
  return out * 2 - 1;
}
export const fbm = (x, y, z, oct = 3) => {
  let a = 0, f = 1, amp = 0.5;
  for (let i = 0; i < oct; i++) { a += amp * noise3(x * f, y * f, z * f); f *= 2.03; amp *= 0.5; }
  return a;
};

/** Grid lines from a to b every `step`, plus any `cuts` between them. */
function lines(a, b, step, cuts = []) {
  const n = Math.max(1, Math.round((b - a) / step));
  const out = new Set();
  for (let i = 0; i <= n; i++) out.add(+(a + ((b - a) * i) / n).toFixed(4));
  for (const c of cuts) if (c > a && c < b) out.add(+c.toFixed(4));
  return [...out].sort((p, q) => p - q);
}

/**
 * Collects triangles per material key; `build` makes one mesh per key. Each `surface` is a displaced grid:
 * `o` origin, `u` and `v` unit directions (the face's normal is u × v, so pick them for the side you want lit),
 * spans `[u0, u1]`, `[v0, v1]`, `holes` rectangles in (u, v) to leave open, `rough` the displacement in metres,
 * `tile` metres per texture repeat, `tint(p)` a vertex colour.
 */
export class Builder {
  constructor() { this.parts = new Map(); }
  _part(key) {
    if (!this.parts.has(key)) this.parts.set(key, { pos: [], nrm: [], uv: [], col: [], idx: [] });
    return this.parts.get(key);
  }

  surface(key, { o, u, v, u0 = 0, u1, v0 = 0, v1, step = 0.15, holes = [], rough = 0, edge = 0.12, tile = 1.2, tint = null, seed = 0, flip = false, uvOffset = [0, 0] }) {
    const P = this._part(key);
    const us = lines(u0, u1, step, holes.flatMap((h) => [h[0], h[2]]));
    const vs = lines(v0, v1, step, holes.flatMap((h) => [h[1], h[3]]));
    const n = Vector3.Cross(u, v).normalize().scale(flip ? -1 : 1);
    const inHole = (a, b) => holes.some((h) => a > h[0] + 1e-4 && a < h[2] - 1e-4 && b > h[1] + 1e-4 && b < h[3] - 1e-4);
    // Distance to the nearest edge (the surface's own or a hole's), so displacement goes to 0 where faces meet.
    const edgeDist = (a, b) => {
      let d = Math.min(a - u0, u1 - a, b - v0, v1 - b);
      for (const h of holes) {
        const dx = Math.max(h[0] - a, 0, a - h[2]), dy = Math.max(h[1] - b, 0, b - h[3]);
        d = Math.min(d, Math.hypot(dx, dy));
      }
      return d;
    };
    const base = P.pos.length / 3;
    const W = us.length;
    for (const b of vs) for (const a of us) {
      const p = o.add(u.scale(a)).add(v.scale(b));
      if (rough) {
        const f = Math.min(1, edgeDist(a, b) / edge);
        const d = fbm(p.x * 2.1 + seed, p.y * 2.1, p.z * 2.1) * rough * f * f * (3 - 2 * f);
        p.addInPlace(n.scale(d));
      }
      P.pos.push(p.x, p.y, p.z);
      P.nrm.push(n.x, n.y, n.z);
      P.uv.push(a / tile + uvOffset[0], b / tile + uvOffset[1]);
      const c = tint ? tint(p) : [1, 1, 1];
      P.col.push(c[0], c[1], c[2], 1);
    }
    for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < W - 1; i++) {
      const cu = (us[i] + us[i + 1]) / 2, cv = (vs[j] + vs[j + 1]) / 2;
      if (inHole(cu, cv)) continue;
      const a = base + j * W + i, b = a + 1, c = a + W, d = c + 1;
      // Babylon's front faces are clockwise as seen: (a, c, b) faces along u × v.
      if (flip) P.idx.push(a, b, c, b, d, c); else P.idx.push(a, c, b, b, c, d);
    }
  }

  /** Raw triangles in world space (positions, normals, uvs, optional colours). */
  raw(key, pos, nrm, uv, idx, col = null) {
    const P = this._part(key);
    const base = P.pos.length / 3;
    P.pos.push(...pos); P.nrm.push(...nrm); P.uv.push(...uv);
    for (let i = 0; i < pos.length / 3; i++) P.col.push(...(col ? col.slice(i * 4, i * 4 + 4) : [1, 1, 1, 1]));
    for (const i of idx) P.idx.push(base + i);
  }

  /** Bake a Babylon mesh (positioned) into a part, then dispose it. */
  absorb(key, mesh, tile = 0) {
    mesh.computeWorldMatrix(true);
    const m = mesh.getWorldMatrix();
    const pos = mesh.getVerticesData('position'), nrm = mesh.getVerticesData('normal');
    const uv = mesh.getVerticesData('uv') ?? new Array((pos.length / 3) * 2).fill(0);
    const idx = mesh.getIndices();
    const wp = [], wn = [], wu = [];
    const t = Vector3.Zero(), r = Vector3.Zero();
    for (let i = 0; i < pos.length / 3; i++) {
      Vector3.TransformCoordinatesFromFloatsToRef(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], m, t);
      Vector3.TransformNormalFromFloatsToRef(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2], m, r);
      r.normalize();
      wp.push(t.x, t.y, t.z); wn.push(r.x, r.y, r.z);
      // A world-space box projection when `tile` is set, so a texture keeps its scale on any shape.
      if (tile) {
        const ax = Math.abs(r.x), ay = Math.abs(r.y), az = Math.abs(r.z);
        if (ay >= ax && ay >= az) wu.push(t.x / tile, t.z / tile);
        else if (ax >= az) wu.push(t.z / tile, t.y / tile);
        else wu.push(t.x / tile, t.y / tile);
      } else wu.push(uv[i * 2], uv[i * 2 + 1]);
    }
    // A mirrored transform (negative scale) turns the faces inside out: wind them back.
    const flip = m.determinant() < 0;
    const ix = [];
    for (let i = 0; i < idx.length; i += 3) flip ? ix.push(idx[i], idx[i + 2], idx[i + 1]) : ix.push(idx[i], idx[i + 1], idx[i + 2]);
    this.raw(key, wp, wn, wu, ix);
    mesh.dispose();
  }

  build(scene, materials, name = 'b') {
    const out = {};
    for (const [key, P] of this.parts) {
      if (!P.idx.length) continue;
      const mesh = new Mesh(`${name}-${key}`, scene);
      const vd = new VertexData();
      vd.positions = P.pos; vd.normals = P.nrm; vd.uvs = P.uv; vd.colors = P.col; vd.indices = P.idx;
      vd.applyToMesh(mesh);
      mesh.material = materials[key] ?? null;
      if (!materials[key]) console.warn('[tut] no material', key);
      mesh.isPickable = false;
      mesh.freezeWorldMatrix();
      out[key] = mesh;
    }
    this.parts.clear();
    return out;
  }
}

/** A lathe: `profile` is [radius, y] from bottom to top, turned round y. */
export function lathe(scene, profile, { tess = 24, scaleX = 1, scaleZ = 1, cap = true } = {}) {
  const shape = profile.map(([r, y]) => V(r, y, 0));
  const m = MeshBuilder.CreateLathe('lathe', { shape, tessellation: tess, closed: true, cap: cap ? Mesh.CAP_ALL : Mesh.NO_CAP, sideOrientation: Mesh.FRONTSIDE }, scene);
  m.scaling.set(scaleX, 1, scaleZ);
  return m;
}

/** A tube along `path` (Vector3s) with radius r(t), t = 0..1; caps both ends. */
export function tube(scene, path, r, { tess = 12 } = {}) {
  const radiusFunction = typeof r === 'number' ? undefined : (i) => r(i / (path.length - 1));
  return MeshBuilder.CreateTube('tube', { path, radius: typeof r === 'number' ? r : undefined, radiusFunction, tessellation: tess, cap: Mesh.CAP_ALL }, scene);
}

/** A smooth path through points (Catmull-Rom), `n` points per span. */
export function spline(pts, n = 6) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k++) out.push(Vector3.CatmullRom(p0, p1, p2, p3, k / n));
  }
  out.push(pts[pts.length - 1].clone());
  return out;
}

/**
 * A box with softly rounded edges (radius about 8 mm, less on thin boards): made things have no knife edges, and a
 * rounded edge catches the light the way a real one does.
 */
export function box(scene, w, h, d, r = Math.min(0.008, 0.3 * Math.min(w, h, d))) {
  const half = [w / 2, h / 2, d / 2];
  const cut = (hh) => { const k = Math.min(r, hh * 0.999); return [-hh, -hh + k * 0.3, -hh + k, hh - k, hh - k * 0.3, hh]; };
  const ax = half.map(cut);
  const pos = [], nrm = [], uv = [], idx = [];
  // Each face: a grid over its two axes; every point is pulled onto the rounded box.
  const faces = [[0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1]];
  for (const [a, b, c, sgn] of faces) {
    const base = pos.length / 3, A = ax[a], B = ax[b];
    for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) {
      const p = [0, 0, 0]; p[a] = A[i]; p[b] = B[j]; p[c] = sgn * half[c];
      const q = p.map((v, k) => Math.max(-half[k] + Math.min(r, half[k]), Math.min(half[k] - Math.min(r, half[k]), v)));
      const n = p.map((v, k) => v - q[k]); const l = Math.hypot(...n) || 1;
      const rr = Math.min(r, ...half);
      const out = q.map((v, k) => v + (n[k] / l) * rr);
      pos.push(...out); nrm.push(...n.map((v) => v / l));
      uv.push((A[i] + half[a]) / (2 * half[a] || 1), (B[j] + half[b]) / (2 * half[b] || 1));
    }
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) {
      const k0 = base + j * 6 + i, k1 = k0 + 1, k2 = k0 + 6, k3 = k2 + 1;
      // Wind so the face looks outward (left-handed, clockwise seen from outside).
      const flip = sgn > 0;
      if (flip) idx.push(k0, k2, k1, k1, k2, k3); else idx.push(k0, k1, k2, k1, k3, k2);
    }
  }
  const m = new Mesh('box', scene);
  const vd = new VertexData(); vd.positions = pos; vd.normals = nrm; vd.uvs = uv; vd.indices = idx; vd.applyToMesh(m);
  return m;
}

/** A food case: an oval box, flat on top and bottom, rounded at the ends (Carter 62). Long axis along x. */
export function pillow(scene, L, H, W, seg = 16) {
  const m = MeshBuilder.CreateSphere('pillow', { diameter: 2, segments: seg }, scene);
  const pos = m.getVerticesData('position');
  const f = (v, e) => Math.sign(v) * Math.abs(v) ** e;
  for (let i = 0; i < pos.length; i += 3) { pos[i] = f(pos[i], 0.9) * L / 2; pos[i + 1] = f(pos[i + 1], 0.65) * H / 2; pos[i + 2] = f(pos[i + 2], 0.85) * W / 2; }
  m.setVerticesData('position', pos);
  const nrm = []; VertexData.ComputeNormals(pos, m.getIndices(), nrm); m.setVerticesData('normal', nrm);
  return m;
}
export const ellipsoid = (scene, rx, ry, rz, seg = 14) => { const m = MeshBuilder.CreateSphere('ell', { diameter: 2, segments: seg }, scene); m.scaling.set(rx, ry, rz); return m; };
export const cyl = (scene, r, h, tess = 16, r2 = r) => MeshBuilder.CreateCylinder('cyl', { diameterTop: 2 * r2, diameterBottom: 2 * r, height: h, tessellation: tess }, scene);
export const torus = (scene, R, r, tess = 32) => MeshBuilder.CreateTorus('torus', { diameter: 2 * R, thickness: 2 * r, tessellation: tess }, scene);

export const rgba = (r, g, b) => new Color4(r, g, b, 1);
