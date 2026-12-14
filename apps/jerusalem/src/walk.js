// Where a visitor can stand. One grid of 1 m cells over the city and the Mount of Olives with the floor's height in
// each: first the land, then everything built is painted over it (courts, streets, steps, rooms) and walls and
// houses are cut out. The computer walk reads it; the headset walks and teleports on invisible floor tiles made from it.
import { Mesh, VertexData } from '@babylonjs/core';

const CELL = 1, X0 = -840, Z0 = -980, NX = 1990, NZ = 1520;

export function createWalkGrid(land) {
  const h = new Float32Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) h[j * NX + i] = land(X0 + (i + 0.5) * CELL, Z0 + (j + 0.5) * CELL);
  const kinds = new Uint8Array(NX * NZ);
  function scan(rings, fn) {
    let zmin = Infinity, zmax = -Infinity;
    for (const r of rings) for (const [, z] of r) { zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); }
    const j0 = Math.max(0, Math.ceil((zmin - Z0) / CELL - 0.5)), j1 = Math.min(NZ - 1, Math.floor((zmax - Z0) / CELL - 0.5));
    for (let j = j0; j <= j1; j++) {
      const z = Z0 + (j + 0.5) * CELL, xs = [];
      for (const r of rings) for (let k = 0; k < r.length; k++) {
        const [ax, az] = r[k], [bx, bz] = r[(k + 1) % r.length];
        if ((az <= z) !== (bz <= z)) xs.push(ax + ((z - az) / (bz - az)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((xs[k] - X0) / CELL - 0.5)), i1 = Math.min(NX - 1, Math.floor((xs[k + 1] - X0) / CELL - 0.5));
        for (let i = i0; i <= i1; i++) fn(j * NX + i, X0 + (i + 0.5) * CELL, z);
      }
    }
  }
  const cell = (x, z) => {
    const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL);
    return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i;
  };
  const grid = {
    /** Fill `rings` with the floor height(x, z) (a number for a flat floor). */
    paint(rings, height, kind = 1) { const f = typeof height === 'number' ? () => height : height; scan(rings, (n, x, z) => { h[n] = f(x, z); kinds[n] = kind; }); },
    /** Cut `rings` out of the floor (walls, houses, water). */
    block(rings) { scan(rings, (n) => { h[n] = NaN; }); },
    blockDisc(x, z, r, seg = 10) { const p = []; for (let k = 0; k < seg; k++) p.push([x + Math.cos((k * 2 * Math.PI) / seg) * r, z + Math.sin((k * 2 * Math.PI) / seg) * r]); grid.block([p]); },
    /** A band `w` wide along a polyline, at height(x, z). */
    band(pts, w, height, kind = 1) {
      for (let k = 0; k + 1 < pts.length; k++) {
        const [ax, az] = pts[k], [bx, bz] = pts[k + 1], L = Math.hypot(bx - ax, bz - az), nx = (-(bz - az) / L) * w / 2, nz = ((bx - ax) / L) * w / 2;
        const ex = ((bx - ax) / L) * 0.5, ez = ((bz - az) / L) * 0.5;
        grid.paint([[[ax - nx - ex, az - nz - ez], [bx - nx + ex, bz - nz + ez], [bx + nx + ex, bz + nz + ez], [ax + nx - ex, az + nz - ez]]], height, kind);
      }
    },
    kind(x, z) { const n = cell(x, z); return n < 0 ? 0 : kinds[n]; },
    /** Floor height at (x, z): smooth between cells that are close in height, a step where they're not; NaN off the floor. */
    at(x, z) {
      const u = (x - X0) / CELL - 0.5, v = (z - Z0) / CELL - 0.5, i = Math.floor(u), j = Math.floor(v);
      const n = cell(x, z);
      if (n < 0) return NaN;
      const c = h[n];
      if (Number.isNaN(c) || i < 0 || j < 0 || i + 1 >= NX || j + 1 >= NZ) return c;
      const a = h[j * NX + i], b = h[j * NX + i + 1], d = h[(j + 1) * NX + i], e = h[(j + 1) * NX + i + 1];
      if ([a, b, d, e].some((q) => Number.isNaN(q) || Math.abs(q - c) > 0.35)) return c;
      const tu = u - i, tv = v - j;
      return (a * (1 - tu) + b * tu) * (1 - tv) + (d * (1 - tu) + e * tu) * tv;
    },
    /** Invisible floor tiles for the headset: runs along rows of cells whose height goes on in a straight line. */
    floors(scene) {
      const T = 96, out = [];
      for (let tj = 0; tj < NZ; tj += T) for (let ti = 0; ti < NX; ti += T) {
        const p = [], idx = [];
        for (let j = tj; j < Math.min(NZ, tj + T); j += 2) {
          let i = ti;
          const end = Math.min(NX, ti + T), row = (k) => h[j * NX + k];
          while (i < end) {
            const v = row(i);
            if (Number.isNaN(v)) { i++; continue; }
            let e = i + 1;
            const slope = Number.isNaN(row(i + 1)) ? 0 : row(i + 1) - v;
            while (e < end && !Number.isNaN(row(e)) && Math.abs(row(e) - (v + slope * (e - i))) < 0.08 && e - i < 32) e++;
            const xa = X0 + i * CELL, xb = X0 + e * CELL, za = Z0 + j * CELL, zb = za + 2 * CELL, ya = v, yb = row(e - 1) + slope, k = p.length / 3;
            p.push(xa, ya, za, xb, yb, za, xb, yb, zb, xa, ya, zb);
            idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
            i = e;
          }
        }
        if (!idx.length) continue;
        const m = new Mesh('walk-floor', scene), vd = new VertexData();
        vd.positions = p; vd.indices = idx; vd.normals = p.map((_, n) => (n % 3 === 1 ? 1 : 0));
        vd.applyToMesh(m);
        m.isVisible = false; m.isPickable = true; m.freezeWorldMatrix();
        out.push(m);
      }
      return out;
    },
  };
  return grid;
}
