// Geometry from coloured parts: boxes, sloped tiers, prisms, cylinders, quads. Colours are given as sRGB hex and
// stored linear, with the vertex alpha as baked occlusion (1 open sky, lower in corners and under eaves).
import { Mesh, VertexData } from '@babylonjs/core';
import earcut from 'earcut';

const cache = new Map();
/** Linear [r, g, b] of '#rrggbb'. */
export function lin(hex) {
  let c = cache.get(hex);
  if (!c) {
    const v = (i) => Math.pow(parseInt(hex.slice(i, i + 2), 16) / 255, 2.2);
    c = [v(1), v(3), v(5)];
    cache.set(hex, c);
  }
  return c;
}
/** The key colour that instances replace with their own tint (see shade.js). */
export const CLOTH = '#ff00ff';

export class Builder {
  constructor() {
    this.p = []; this.n = []; this.c = []; this.i = []; this.u = [];
    /** Written into every vertex's uv: [limb, pivot height] for the people's shader (people.js). */
    this.mark = [0, 0];
    this.frame = { x: 0, y: 0, z: 0, cos: 1, sin: 0, s: 1 };
    this.stack = [];
  }
  /** Moves the drawing frame to (x, y, z) turned by yaw (radians, clockwise from above, +z towards +x). */
  push(x, y, z, yaw = 0, scale = 1) {
    this.stack.push(this.frame);
    const f = this.frame;
    const [wx, wy, wz] = this.toWorld(x, y, z);
    const a = Math.atan2(f.sin, f.cos) + yaw;
    this.frame = { x: wx, y: wy, z: wz, cos: Math.cos(a), sin: Math.sin(a), s: f.s * scale };
    return this;
  }
  pop() { this.frame = this.stack.pop(); return this; }
  toWorld(x, y, z) {
    const f = this.frame;
    // yaw turns +z (forward) towards +x: x' = x cos + z sin, z' = -x sin + z cos.
    return [f.x + (x * f.cos + z * f.sin) * f.s, f.y + y * f.s, f.z + (-x * f.sin + z * f.cos) * f.s];
  }
  dirToWorld(x, y, z) {
    const f = this.frame;
    return [x * f.cos + z * f.sin, y, -x * f.sin + z * f.cos];
  }
  get count() { return this.p.length / 3; }
  /** The uv a vertex carries: its limb and the limb's pivot height, in the mesh's own frame. */
  mk() { return this.mark[0] ? [this.mark[0], this.frame.y + this.mark[1] * this.frame.s] : [0, 0]; }

  /** A flat polygon (local points [[x, y, z], ...], counter-clockwise as seen from the side it faces). */
  poly(pts, hex, ao = 1) {
    const [r, g, b] = lin(hex);
    const w = pts.map((q) => this.toWorld(...q));
    // Newell's normal; the world is left-handed, so counter-clockwise on screen is clockwise in the maths.
    let nx = 0, ny = 0, nz = 0;
    for (let k = 0; k < w.length; k++) {
      const a = w[k], c = w[(k + 1) % w.length];
      nx += (a[1] - c[1]) * (a[2] + c[2]); ny += (a[2] - c[2]) * (a[0] + c[0]); nz += (a[0] - c[0]) * (a[1] + c[1]);
    }
    const L = Math.hypot(nx, ny, nz) || 1;
    nx /= -L; ny /= -L; nz /= -L;
    const base = this.count;
    const aos = Array.isArray(ao) ? ao : null;
    w.forEach((q, k) => { this.p.push(...q); this.n.push(nx, ny, nz); this.c.push(r, g, b, aos ? aos[k] : ao); this.u.push(...this.mk()); });
    for (let k = 1; k < w.length - 1; k++) this.i.push(base, base + k, base + k + 1);
    return this;
  }
  /** Four corners, counter-clockwise from outside. */
  quad(a, b, c, d, hex, ao = 1) { return this.poly([a, b, c, d], hex, ao); }

  /**
   * A tier: a rectangle w x d (local x, z) at y0 narrowing to w1 x d1 at y1, centred at (cx, cz). Sides sloped,
   * top flat (if `top`), no bottom. `colors`: one hex or { side, top, front } ('front' faces -z? no: +z).
   */
  tier(cx, cz, y0, y1, w0, d0, w1, d1, hex, { top = hex, front = hex, ao = [0.75, 1], noTop = false, faces = [1, 1, 1, 1] } = {}) {
    const P = (x, y, z) => [cx + x, y, cz + z];
    const a0 = [-w0 / 2, y0, -d0 / 2], b0 = [w0 / 2, y0, -d0 / 2], c0 = [w0 / 2, y0, d0 / 2], e0 = [-w0 / 2, y0, d0 / 2];
    const a1 = [-w1 / 2, y1, -d1 / 2], b1 = [w1 / 2, y1, -d1 / 2], c1 = [w1 / 2, y1, d1 / 2], e1 = [-w1 / 2, y1, d1 / 2];
    const s = (q) => P(...q);
    const lo = ao[0], hi = ao[1];
    // Seen from outside: -z side, +x side, +z side, -x side.
    if (faces[0]) this.poly([s(a0), s(b0), s(b1), s(a1)], hex, [lo, lo, hi, hi]);
    if (faces[1]) this.poly([s(b0), s(c0), s(c1), s(b1)], hex, [lo, lo, hi, hi]);
    if (faces[2]) this.poly([s(c0), s(e0), s(e1), s(c1)], front, [lo, lo, hi, hi]);
    if (faces[3]) this.poly([s(e0), s(a0), s(a1), s(e1)], hex, [lo, lo, hi, hi]);
    if (!noTop) this.poly([s(a1), s(b1), s(c1), s(e1)], top, 1);
    return this;
  }
  /** An upright box (no bottom). */
  box(cx, cz, y0, y1, w, d, hex, opts = {}) { return this.tier(cx, cz, y0, y1, w, d, w, d, hex, opts); }

  /** An upright prism on a polygon of local [x, z] points (any winding), from y0 to y1, with a flat top. */
  prism(pts, y0, y1, hex, { top = hex, ao = [0.75, 1], noTop = false } = {}) {
    let area = 0;
    for (let k = 0; k < pts.length; k++) { const [x0, z0] = pts[k], [x1, z1] = pts[(k + 1) % pts.length]; area += x0 * z1 - x1 * z0; }
    const ring = area > 0 ? pts : [...pts].reverse(); // counter-clockwise in x-z (seen from above with z up the page)
    for (let k = 0; k < ring.length; k++) {
      const [x0, z0] = ring[k], [x1, z1] = ring[(k + 1) % ring.length];
      this.poly([[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]], hex, [ao[0], ao[0], ao[1], ao[1]]);
    }
    if (!noTop) {
      const flat = ring.flat();
      const tri = earcut(flat);
      const [r, g, b] = lin(top);
      const base = this.count;
      for (const [x, z] of ring) { this.p.push(...this.toWorld(x, y1, z)); this.n.push(0, 1, 0); this.c.push(r, g, b, 1); this.u.push(...this.mk()); }
      for (let k = 0; k < tri.length; k += 3) {
        const [a, b, c] = [tri[k], tri[k + 1], tri[k + 2]];
        const [ax, az] = ring[a], [bx, bz] = ring[b], [cx, cz] = ring[c];
        const ccw = (bx - ax) * (cz - az) - (bz - az) * (cx - ax) > 0;
        this.i.push(base + a, ...(ccw ? [base + b, base + c] : [base + c, base + b]));
      }
    }
    return this;
  }

  /** A side profile [[z, y], ...] in the local z-y plane, extruded across x from x0 to x1 (both ends capped). */
  extrudeX(profile, x0, x1, hex, { ao = 1, end = hex } = {}) {
    let area = 0;
    for (let k = 0; k < profile.length; k++) { const [z0, y0] = profile[k], [z1, y1] = profile[(k + 1) % profile.length]; area += z0 * y1 - z1 * y0; }
    const P = area > 0 ? profile : [...profile].reverse();
    for (let k = 0; k < P.length; k++) {
      const [za, ya] = P[k], [zb, yb] = P[(k + 1) % P.length];
      this.poly([[x0, ya, za], [x0, yb, zb], [x1, yb, zb], [x1, ya, za]], hex, ao);
    }
    const tri = earcut(P.flat());
    const [r, g, b] = lin(end);
    for (const [x, nx, flip] of [[x1, 1, false], [x0, -1, true]]) {
      const base = this.count;
      const [wx, , wz] = this.dirToWorld(nx, 0, 0);
      for (const [z, y] of P) { this.p.push(...this.toWorld(x, y, z)); this.n.push(wx, 0, wz); this.c.push(r, g, b, ao); this.u.push(...this.mk()); }
      for (let k = 0; k < tri.length; k += 3) {
        const [a, bb, c] = [tri[k], tri[k + 1], tri[k + 2]];
        const [za, ya] = P[a], [zb, yb] = P[bb], [zc, yc] = P[c];
        const ccw = ((zb - za) * (yc - ya) - (yb - ya) * (zc - za) > 0) !== flip;
        this.i.push(base + a, ...(ccw ? [base + bb, base + c] : [base + c, base + bb]));
      }
    }
    return this;
  }

  /** A flat rectangle at height y split into tiles of `step` metres (so the logarithmic depth stays true on it). */
  floor(x0, z0, x1, z1, y, hex, step = 10, ao = 1) {
    const nx = Math.max(1, Math.ceil((x1 - x0) / step)), nz = Math.max(1, Math.ceil((z1 - z0) / step));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const a = x0 + ((x1 - x0) * i) / nx, b = x0 + ((x1 - x0) * (i + 1)) / nx, c = z0 + ((z1 - z0) * j) / nz, d = z0 + ((z1 - z0) * (j + 1)) / nz;
      this.poly([[a, y, c], [b, y, c], [b, y, d], [a, y, d]], hex, ao);
    }
    return this;
  }

  /** A cylinder or cone frustum round (cx, cz), radius r0 at y0 to r1 at y1, `n` sides, optional top. */
  cylinder(cx, cz, y0, y1, r0, r1, n, hex, { top = hex, ao = [0.8, 1], noTop = false, arc = 2 * Math.PI, start = 0 } = {}) {
    const [r, g, b] = lin(hex);
    const base = this.count, full = arc >= 2 * Math.PI - 1e-6, segs = n;
    const slope = (r0 - r1) / Math.max(1e-6, y1 - y0);
    for (let k = 0; k <= segs; k++) {
      const a = start + (arc * k) / segs, ca = Math.cos(a), sa = Math.sin(a);
      const nl = Math.hypot(1, slope);
      const [nx, , nz] = this.dirToWorld(ca / nl, 0, sa / nl);
      this.p.push(...this.toWorld(cx + ca * r0, y0, cz + sa * r0)); this.n.push(nx, slope / nl, nz); this.c.push(r, g, b, ao[0]); this.u.push(...this.mk());
      this.p.push(...this.toWorld(cx + ca * r1, y1, cz + sa * r1)); this.n.push(nx, slope / nl, nz); this.c.push(r, g, b, ao[1]); this.u.push(...this.mk());
    }
    for (let k = 0; k < segs; k++) {
      const q = base + 2 * k;
      this.i.push(q, q + 2, q + 3, q, q + 3, q + 1);
    }
    if (!noTop && r1 > 0 && full) {
      const pts = [];
      for (let k = 0; k < segs; k++) { const a = start + (arc * k) / segs; pts.push([cx + Math.cos(a) * r1, y1, cz + Math.sin(a) * r1]); }
      this.poly(pts, top, 1);
    }
    return this;
  }

  /** A sloped stair flight as a ramp with the steps' edge lines left to the texture of light: `n` real steps. */
  stairs(cx, cz, y0, y1, width, run, n, hex, { riser = hex } = {}) {
    // Local: climbs towards -z (from z = cz + run/2 at y0 to z = cz - run/2 at y1).
    // A builder marked `lite` (for seeing from far off) lays a ramp of the same colour instead.
    if (this.lite) { this.poly([[cx + width / 2, y0, cz + run / 2], [cx - width / 2, y0, cz + run / 2], [cx - width / 2, y1, cz - run / 2], [cx + width / 2, y1, cz - run / 2]], hex, 0.9); return this; }
    const h = (y1 - y0) / n, t = run / n;
    for (let k = 0; k < n; k++) {
      const z = cz + run / 2 - k * t, y = y0 + k * h;
      // Riser (faces +z), tread (up).
      this.poly([[cx + width / 2, y, z], [cx - width / 2, y, z], [cx - width / 2, y + h, z], [cx + width / 2, y + h, z]], riser, [0.7, 0.7, 0.85, 0.85]);
      this.poly([[cx + width / 2, y + h, z], [cx - width / 2, y + h, z], [cx - width / 2, y + h, z - t], [cx + width / 2, y + h, z - t]], hex, [0.9, 0.9, 1, 1]);
    }
    return this;
  }

  /** Appends another builder's geometry. */
  add(other) {
    const base = this.count;
    this.p.push(...other.p); this.n.push(...other.n); this.c.push(...other.c); this.u.push(...other.u);
    for (const k of other.i) this.i.push(k + base);
    return this;
  }

  /** The geometry as one Mesh (not pickable, world matrix frozen). */
  build(scene, name, material) {
    const m = new Mesh(name, scene);
    if (!this.i.length) { m.setEnabled(false); return m; }
    const vd = new VertexData();
    vd.positions = this.p; vd.normals = this.n; vd.colors = this.c; vd.indices = this.i;
    if (this.forceUV || this.u.some((v) => v !== 0)) vd.uvs = this.u;
    vd.applyToMesh(m, false);
    m.material = material;
    m.isPickable = false;
    m.renderingGroupId = 1;
    m.freezeWorldMatrix();
    return m;
  }
}
