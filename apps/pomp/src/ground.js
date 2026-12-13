// How high the streets are, and where a visitor can stand.
//
// Street levels are the published spot heights (metres above sea level, PBMP's RICA points as quoted in the Forum
// and Via di Mercurio literature), set along the streets they were taken on; between them the ground is
// interpolated. Everything you can walk on is drawn into one grid of half-metre cells with its height, which the
// computer walk reads directly and the headset walks and teleports on (as a few invisible floor meshes).
import { Mesh, VertexData } from '@babylonjs/core';

/** Spot heights: [x, z, metres a.s.l.]. */
const SPOTS = [
  // Via del Foro, from the Forum's NE arch to the crossroads (35.35 to 35.95; 35.75 at the crossing).
  // (Raised at the Forum end to meet the square, which CyArk's scan shows 3 m higher at its north end than its south.)
  [-17, 80, 36.75], [-30, 112, 36.35], [-40, 136, 35.95], [-44, 144, 35.75],
  // Via di Mercurio north from the Arch of Caligula: 36.35, 37.30, 38.00 at Vicolo di Mercurio, 38.80, 39.25.
  [-49, 150, 35.9], [-60, 172, 36.35], [-76, 204, 37.3], [-89, 231, 38.0], [-106, 267, 38.8], [-122, 300, 39.25],
  // Via della Fortuna falls east: 34.85, 34.20, 33.50 at Vicolo dei Vettii.
  [-14, 163, 34.85], [18, 183, 34.2], [48.7, 206, 33.5],
  // Vicolo dei Vettii climbs north: 33.90, 34.60, 35.45 at the house's SE corner, 39.40, 41.00 at the north end.
  [35, 233, 33.9], [22, 260, 34.6], [9, 289, 35.45], [-14, 337, 39.4], [-39, 417, 41.0],
  // ...and at the Vettii's door, between the surveyed points (no published height of its own).
  [1.5, 303.5, 36.6],
  // Vicolo di Mercurio between the two.
  [-30, 266, 36.6], [-60, 247, 37.6],
  // The Forum's ends (forum.js levels the square itself).
  [30, -63, 33.2], [-15, 44, 36.3],
  // Outer anchors so the rest of the plan has a sensible slope: up towards Porta Vesuvio (castellum about +43)
  // in the north, down to the south-east (Via dell'Abbondanza 31-32 near the Stabian Baths).
  [-160, 380, 41.5], [120, 380, 41.0], [200, 150, 34.5], [200, -100, 30.5], [-200, -100, 31.0], [-200, 150, 36.5], [80, 20, 32.5],
];

/** Carriageway level at (x, z): inverse-distance blend of the spot heights. */
export function streetLevel(x, z) {
  let w = 0, s = 0;
  for (const [px, pz, h] of SPOTS) {
    const d2 = (px - x) ** 2 + (pz - z) ** 2;
    if (d2 < 0.01) return h;
    const k = 1 / (d2 * d2 ** 0.5);
    w += k; s += k * h;
  }
  return s / w;
}

/** Kerb height over the carriageway (m): "often over 30 cm" (Poehler). */
export const KERB = 0.34;

const CELL = 0.5, X0 = -216, Z0 = -152, NX = 864, NZ = 1248;

/** The walkable grid: `paint(rings, height(x,z))` fills, `block(rings)` clears; `at(x,z)` reads (NaN off the floor). */
export function createWalkGrid() {
  const h = new Float32Array(NX * NZ).fill(NaN), kinds = new Uint8Array(NX * NZ);
  function scan(rings, fn) {
    let zmin = Infinity, zmax = -Infinity;
    for (const r of rings) for (const [, z] of r) { zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); }
    const j0 = Math.max(0, Math.ceil((zmin - Z0) / CELL - 0.5)), j1 = Math.min(NZ - 1, Math.floor((zmax - Z0) / CELL - 0.5));
    for (let j = j0; j <= j1; j++) {
      const z = Z0 + (j + 0.5) * CELL, xs = [];
      for (const r of rings) for (let k = 0; k < r.length; k++) {
        const [ax, az] = r[k], [bx, bz] = r[(k + 1) % r.length];
        if ((az <= z) !== (bz <= z)) xs.push(ax + (z - az) / (bz - az) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((xs[k] - X0) / CELL - 0.5)), i1 = Math.min(NX - 1, Math.floor((xs[k + 1] - X0) / CELL - 0.5));
        for (let i = i0; i <= i1; i++) fn(j * NX + i, X0 + (i + 0.5) * CELL, z);
      }
    }
  }
  const grid = {
    paint(rings, height, kind = 1) { scan(rings, (n, x, z) => { h[n] = height(x, z); kinds[n] = kind; }); },
    kind(x, z) {
      const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL);
      return i < 0 || j < 0 || i >= NX || j >= NZ ? 0 : kinds[j * NX + i];
    },
    /** Keep only cells within `r` metres of the polyline `pts` (where visitors may go). */
    keepNear(lines, r) {
      const keep = new Uint8Array(NX * NZ);
      for (const pts of lines) for (let k = 0; k + 1 < pts.length; k++) {
        const [ax, az] = pts[k], [bx, bz] = pts[k + 1], L = Math.hypot(bx - ax, bz - az);
        for (let t = 0; t <= L; t += CELL) {
          const x = ax + (bx - ax) * t / L, z = az + (bz - az) * t / L, ri = Math.ceil(r / CELL);
          const ci = Math.floor((x - X0) / CELL), cj = Math.floor((z - Z0) / CELL);
          for (let j = Math.max(0, cj - ri); j <= Math.min(NZ - 1, cj + ri); j++) for (let i = Math.max(0, ci - ri); i <= Math.min(NX - 1, ci + ri); i++)
            if ((i - ci) ** 2 + (j - cj) ** 2 <= ri * ri) keep[j * NX + i] = 1;
        }
      }
      for (let n = 0; n < h.length; n++) if (!keep[n]) h[n] = NaN;
    },
    block(rings) { scan(rings, (n) => { h[n] = NaN; }); },
    /** Clear a disc (a column, a basin). */
    blockDisc(x, z, r) { const p = []; for (let k = 0; k < 10; k++) p.push([x + Math.cos(k * 0.628) * r, z + Math.sin(k * 0.628) * r]); scan([p], (n) => { h[n] = NaN; }); },
    at(x, z) {
      const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL);
      return i < 0 || j < 0 || i >= NX || j >= NZ ? NaN : h[j * NX + i];
    },
    /** Invisible floor meshes for the headset's walking and teleport: runs of cells along each row, in 32 m tiles. */
    floors(scene) {
      const T = 64, out = [];
      for (let tj = 0; tj < NZ; tj += T) for (let ti = 0; ti < NX; ti += T) {
        const p = [], idx = [];
        for (let j = tj; j < Math.min(NZ, tj + T); j++) {
          let i = ti;
          while (i < Math.min(NX, ti + T)) {
            const v = h[j * NX + i];
            if (Number.isNaN(v)) { i++; continue; }
            let e = i + 1;
            while (e < Math.min(NX, ti + T) && !Number.isNaN(h[j * NX + e]) && Math.abs(h[j * NX + e] - h[j * NX + e - 1]) < 0.06 && e - i < 24) e++;
            const x0 = X0 + i * CELL, x1 = X0 + e * CELL, z0 = Z0 + j * CELL, z1 = z0 + CELL, ya = v, yb = h[j * NX + e - 1], k = p.length / 3;
            p.push(x0, ya, z0, x1, yb, z0, x1, yb, z1, x0, ya, z1);
            idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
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
