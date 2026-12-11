// Works out, from the buildings' bare triangles, what each wall needs to have windows drawn on it (buildings.js): which
// triangles make up one flat stretch of wall, how long and high it is, and where each corner lies along it. No Babylon
// here, so it can be run in Node.

/** Triangles meeting at less than this (cosine) are one surface. */
const FLAT = 0.985;
/** Walls are given a window about this often (m). */
const WINDOW = 2.7;
/** Buildings are handed back in squares of this many metres, so those behind you needn't be drawn. */
const SQUARE = 400;

/**
 * `positions` xyz, `rgba` the walls' colours, `indices` triangles sharing corners; `groundAt(x, z)`. Returns the same
 * triangles, square by square, with corners parted where surfaces meet: positions, normals, colors, indices, and for each corner `wall`
 * (along it in windows, height above the building's foot, the wall's height, how many windows) and `house`
 * (a number of the building's own 0..1, its footprint in metres).
 */
export function findWalls(positions, rgba, indices, groundAt) {
  const v = positions.length / 3, t = indices.length / 3;
  // Which building each corner belongs to: corners joined by triangles.
  const parent = new Uint32Array(v).map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const join = (p, a, b) => { a = p(a); b = p(b); if (a !== b) parent[a] = b; };
  for (let i = 0; i < indices.length; i += 3) { join(find, indices[i], indices[i + 1]); join(find, indices[i], indices[i + 2]); }

  // Each building's box and foot.
  const boxes = new Map();
  for (let i = 0; i < v; i++) {
    const k = find(i);
    let b = boxes.get(k);
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    if (!b) boxes.set(k, (b = { x0: x, x1: x, y0: y, y1: y, z0: z, z1: z }));
    if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x;
    if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
    if (z < b.z0) b.z0 = z; if (z > b.z1) b.z1 = z;
  }
  for (const b of boxes.values()) {
    b.x = (b.x0 + b.x1) / 2;
    b.z = (b.z0 + b.z1) / 2;
    // It may run down into the ground.
    const ground = Math.min(groundAt(b.x0, b.z0), groundAt(b.x1, b.z0), groundAt(b.x0, b.z1), groundAt(b.x1, b.z1));
    b.foot = Math.max(b.y0, ground);
    b.wide = Math.max(b.x1 - b.x0, b.z1 - b.z0);
    const s = Math.sin(b.x * 12.9898 + b.z * 78.233) * 43758.5453;
    b.seed = s - Math.floor(s);
  }

  // Which way each triangle faces: outward from the building (the survey's winding isn't to be relied on).
  const face = new Float32Array(t * 3), area = new Float32Array(t);
  for (let i = 0; i < t; i++) {
    const a = indices[i * 3] * 3, b = indices[i * 3 + 1] * 3, c = indices[i * 3 + 2] * 3;
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const wx = positions[c] - positions[a], wy = positions[c + 1] - positions[a + 1], wz = positions[c + 2] - positions[a + 2];
    let x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
    const l = Math.hypot(x, y, z) || 1;
    x /= l; y /= l; z /= l;
    const box = boxes.get(find(indices[i * 3]));
    const out = Math.abs(y) > 0.35 ? y : x * ((positions[a] + positions[b] + positions[c]) / 3 - box.x) + z * ((positions[a + 2] + positions[b + 2] + positions[c + 2]) / 3 - box.z);
    const k = out < 0 ? -1 : 1;
    face[i * 3] = x * k; face[i * 3 + 1] = y * k; face[i * 3 + 2] = z * k;
    area[i] = l;
  }

  // Triangles that share a corner and face the same way are one surface.
  const surface = new Uint32Array(t).map((_, i) => i);
  const root = (i) => { while (surface[i] !== i) i = surface[i] = surface[surface[i]]; return i; };
  const start = new Uint32Array(v + 1);
  for (const i of indices) start[i + 1]++;
  for (let i = 0; i < v; i++) start[i + 1] += start[i];
  const fill = start.slice(), of = new Uint32Array(indices.length);
  for (let i = 0; i < indices.length; i++) of[fill[indices[i]]++] = (i / 3) | 0;
  for (let i = 0; i < v; i++) {
    for (let p = start[i]; p < start[i + 1]; p++) {
      for (let q = p + 1; q < start[i + 1]; q++) {
        const a = of[p], b = of[q];
        if (face[a * 3] * face[b * 3] + face[a * 3 + 1] * face[b * 3 + 1] + face[a * 3 + 2] * face[b * 3 + 2] < FLAT) continue;
        const ra = root(a), rb = root(b);
        if (ra !== rb) surface[ra] = rb;
      }
    }
  }
  const walls = new Map();
  for (let i = 0; i < t; i++) {
    const k = root(i);
    let w = walls.get(k);
    if (!w) walls.set(k, (w = { x: 0, y: 0, z: 0, u0: Infinity, u1: -Infinity, y0: Infinity, y1: -Infinity, tris: [] }));
    w.x += face[i * 3] * area[i]; w.y += face[i * 3 + 1] * area[i]; w.z += face[i * 3 + 2] * area[i];
    w.tris.push(i);
  }

  // Corners, parted by surface.
  const parts = new Map();
  for (const w of walls.values()) {
    const l = Math.hypot(w.x, w.y, w.z) || 1;
    w.x /= l; w.y /= l; w.z /= l;
    const box = boxes.get(find(indices[w.tris[0] * 3]));
    const g = Math.hypot(w.x, w.z) || 1, tx = -w.z / g, tz = w.x / g;
    const square = `${Math.floor(box.x / SQUARE)}:${Math.floor(box.z / SQUARE)}`;
    if (!parts.has(square)) parts.set(square, { P: [], N: [], C: [], W: [], H: [], I: [] });
    const { P, N, C, W, H, I } = parts.get(square);
    const mine = new Map();
    for (const i of w.tris) {
      for (let c = 0; c < 3; c++) {
        const k = indices[i * 3 + c];
        if (!mine.has(k)) {
          const x = positions[k * 3], y = positions[k * 3 + 1], z = positions[k * 3 + 2];
          mine.set(k, { at: P.length / 3 + mine.size, x, y, z, u: (x - box.x) * tx + (z - box.z) * tz });
          const m = mine.get(k);
          w.u0 = Math.min(w.u0, m.u); w.u1 = Math.max(w.u1, m.u);
          w.y0 = Math.min(w.y0, y); w.y1 = Math.max(w.y1, y);
        }
        I.push(mine.get(k).at);
      }
    }
    const long = w.u1 - w.u0;
    const windows = long > 2 && Math.abs(w.y) < 0.35 ? Math.max(1, Math.round(long / WINDOW)) : 0;
    for (const [k, m] of mine) {
      P.push(m.x, m.y, m.z);
      N.push(w.x, w.y, w.z);
      C.push(rgba[k * 4] / 255, rgba[k * 4 + 1] / 255, rgba[k * 4 + 2] / 255, 1);
      W.push(windows ? ((m.u - w.u0) / long) * windows : 0, m.y - box.foot, w.y1 - box.foot, windows);
      H.push(box.seed, box.wide);
    }
  }
  return [...parts.values()].map(({ P, N, C, W, H, I }) => ({
    positions: new Float32Array(P), normals: new Float32Array(N), colors: new Float32Array(C), indices: new Uint32Array(I),
    wall: new Float32Array(W), house: new Float32Array(H),
  }));
}
