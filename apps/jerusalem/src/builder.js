// (From apps/pomp/src/geo.js.) Everything in the city is gathered into a few big meshes per material and per patch of ground (so the headset
// draws a handful of meshes, and patches out of view are skipped), each with its own vertex colours.
import { Mesh, VertexData } from '@babylonjs/core';
import earcut from 'earcut';

/** Side of the square patches the city is cut into for culling (m). */
const PATCH = 1000; // metres: big enough to keep draw calls low on a headset, small enough to cull

export class Builder {
  constructor() { this.parts = new Map(); }
  part(key, x = 0, z = 0) {
    const id = `${key}|${Math.floor(x / PATCH)}|${Math.floor(z / PATCH)}`;
    let p = this.parts.get(id);
    if (!p) { p = { key, p: [], n: [], u: [], c: [], i: [] }; this.parts.set(id, p); }
    return p;
  }
  /** A flat-shaded quad a b c d (counter-clockwise seen from the side it faces), uv per corner, one colour. */
  quad(key, a, b, c, d, uv, col = [1, 1, 1, 1]) {
    const q = this.part(key, (a[0] + c[0]) / 2, (a[2] + c[2]) / 2), k = q.p.length / 3;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const [v, t] of [[a, uv[0]], [b, uv[1]], [c, uv[2]], [d, uv[3]]]) {
      q.p.push(v[0], v[1], v[2]); q.n.push(-nx, -ny, -nz); q.u.push(t[0], t[1]);
      q.c.push(...(Array.isArray(col[0]) ? col[[a, b, c, d].indexOf(v)] : col));
    }
    q.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  /**
   * A vertical wall from (x0,z0) to (x1,z1), bottom heights y0a..y0b, top y1a..y1b, facing the left of travel
   * (x east, z north). UVs in metres along and up, divided by `tile`. Optional colours bottom and top.
   */
  wall(key, x0, z0, x1, z1, y0a, y0b, y1a, y1b, { tile = 1, s0 = 0, cb = [1, 1, 1, 1], ct = cb, vy0 = null } = {}) {
    const L = Math.hypot(x1 - x0, z1 - z0);
    const v0a = vy0 ?? y0a, v0b = vy0 ?? y0b;
    this.quad(key, [x0, y0a, z0], [x1, y0b, z1], [x1, y1b, z1], [x0, y1a, z0],
      [[s0 / tile, v0a / tile], [(s0 + L) / tile, v0b / tile], [(s0 + L) / tile, y1b / tile], [s0 / tile, y1a / tile]],
      [cb, cb, ct, ct]);
  }
  /** An axis-free box: centre, size [w,h,d], turned by `yaw` about y. Bottom face left out unless `bottom`. */
  box(key, cx, cy, cz, w, h, d, yaw = 0, { col = [1, 1, 1, 1], tile = 1, bottom = false, top = true } = {}) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (x, y, z) => [cx + x * c + z * s, cy + y, cz - x * s + z * c];
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const faces = [
      [P(-hw, -hh, hd), P(hw, -hh, hd), P(hw, hh, hd), P(-hw, hh, hd), w, h],
      [P(hw, -hh, -hd), P(-hw, -hh, -hd), P(-hw, hh, -hd), P(hw, hh, -hd), w, h],
      [P(hw, -hh, hd), P(hw, -hh, -hd), P(hw, hh, -hd), P(hw, hh, hd), d, h],
      [P(-hw, -hh, -hd), P(-hw, -hh, hd), P(-hw, hh, hd), P(-hw, hh, -hd), d, h],
    ];
    if (top) faces.push([P(-hw, hh, hd), P(hw, hh, hd), P(hw, hh, -hd), P(-hw, hh, -hd), w, d]);
    if (bottom) faces.push([P(-hw, -hh, -hd), P(hw, -hh, -hd), P(hw, -hh, hd), P(-hw, -hh, hd), w, d]);
    for (const [a, b, cc, dd, U, V] of faces) this.quad(key, a, dd, cc, b, [[0, 0], [0, V / tile], [U / tile, V / tile], [U / tile, 0]], col);
  }
  /** A cylinder (or a cone when r1 differs), `seg` sides, optional flutes as a shading ripple in the normals. */
  cylinder(key, cx, y0, cz, r0, r1, h, { seg = 16, col = [1, 1, 1, 1], tile = 1, flutes = 0, top = false } = {}) {
    const q = this.part(key, cx, cz), k = q.p.length / 3;
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a);
      // Flutes: the normal swings across each one, so they read as grooves without extra geometry.
      const f = flutes ? Math.sin(a * flutes) * 0.35 : 0, nx = x * Math.cos(f) + z * Math.sin(f), nz = z * Math.cos(f) - x * Math.sin(f);
      const slope = (r0 - r1) / h;
      for (const [r, y, v] of [[r0, y0, 0], [r1, y0 + h, h]]) {
        q.p.push(cx + x * r, y, cz + z * r);
        const l = Math.hypot(nx, slope, nz);
        q.n.push(nx / l, slope / l, nz / l);
        q.u.push((j / seg) * (Math.PI * 2 * r0) / tile, v / tile);
        q.c.push(...col);
      }
    }
    for (let j = 0; j < seg; j++) { const a = k + j * 2; q.i.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    if (top) {
      const c0 = q.p.length / 3; q.p.push(cx, y0 + h, cz); q.n.push(0, 1, 0); q.u.push(0, 0); q.c.push(...col);
      for (let j = 0; j < seg; j++) q.i.push(c0, k + (j + 1) * 2 + 1, k + j * 2 + 1);
    }
  }
  /** A flat polygon (outer ring + holes, [x,z]) at heights from y(x,z), facing up; uv in metres / tile. */
  floor(key, rings, y, { tile = 1, col = [1, 1, 1, 1], rot = 0, down = false } = {}) {
    if (typeof y !== 'function') { const y0 = y; y = () => y0; }
    const flat = [], holes = [];
    for (const r of rings) { if (flat.length) holes.push(flat.length / 2); for (const [x, z] of r) flat.push(x, z); }
    const tri = earcut(flat, holes, 2);
    if (!tri.length) return;
    let cx = 0, cz = 0; for (let i = 0; i < flat.length; i += 2) { cx += flat[i]; cz += flat[i + 1]; } cx /= flat.length / 2; cz /= flat.length / 2;
    const q = this.part(key, cx, cz), k = q.p.length / 3, c = Math.cos(rot), s = Math.sin(rot);
    for (let i = 0; i < flat.length; i += 2) {
      const x = flat[i], z = flat[i + 1];
      q.p.push(x, y(x, z), z); q.n.push(0, down ? -1 : 1, 0); q.u.push((x * c + z * s) / tile, (z * c - x * s) / tile);
      q.c.push(...(typeof col === 'function' ? col(x, z) : col));
    }
    // Front faces are counter-clockwise seen from above (x east, z north); earcut's order isn't promised.
    for (let i = 0; i < tri.length; i += 3) {
      const [a, b, c] = [tri[i], tri[i + 1], tri[i + 2]];
      const ccw = (flat[b * 2] - flat[a * 2]) * (flat[c * 2 + 1] - flat[a * 2 + 1]) - (flat[b * 2 + 1] - flat[a * 2 + 1]) * (flat[c * 2] - flat[a * 2]) > 0;
      ccw !== down ? q.i.push(k + a, k + b, k + c) : q.i.push(k + a, k + c, k + b);
    }
  }
  /** Raw triangles: positions [[x,y,z]...], indices, normals computed smooth over this batch. */
  raw(key, pos, idx, { uv = null, col = [1, 1, 1, 1] } = {}) {
    const q = this.part(key, pos[0][0], pos[0][2]), k = q.p.length / 3, n = new Array(pos.length * 3).fill(0);
    const flatPos = pos.flat();
    VertexData.ComputeNormals(flatPos, idx, n);
    for (let j = 0; j < pos.length; j++) {
      q.p.push(...pos[j]); q.n.push(n[j * 3], n[j * 3 + 1], n[j * 3 + 2]); q.u.push(...(uv ? uv[j] : [pos[j][0], pos[j][2]]));
      q.c.push(...(Array.isArray(col[0]) ? col[j] : col));
    }
    for (const i of idx) q.i.push(k + i);
  }
  /** Turn it all into meshes with `materials[key]`; returns them. */
  build(scene, materials, { pickable = false, shadows = null } = {}) {
    const out = [];
    for (const [id, q] of this.parts) {
      if (!q.i.length) continue;
      const m = new Mesh(id, scene), vd = new VertexData();
      vd.positions = q.p; vd.normals = q.n; vd.uvs = q.u; vd.colors = q.c; vd.indices = q.i;
      vd.applyToMesh(m);
      m.material = materials[q.key] ?? materials.default;
      m.isPickable = pickable; m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true;
      if (shadows) { m.receiveShadows = true; if (materials[q.key]?.castShadows !== false) shadows.push(m); }
      out.push(m);
    }
    this.parts.clear();
    return out;
  }
}

/** A seeded random number source. */
export function seeded(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
