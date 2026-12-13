// The streets: grey lava paving between high kerbs, the raised sidewalks, stepping stones at the crossings, the
// street fountains (four lava slabs, a spout stone, water running all the time and over into the street), the
// water tower at the Vettii's corner, and the pipe trench open in Vicolo dei Vettii.
import { KERB, streetLevel } from './ground.js';
import { seeded } from './geo.js';

export const SIDEWALK = 2, CARRIAGE = 1;

export function buildStreets(b, site, grid) {
  const rnd = seeded(79);
  // Carriageways and sidewalks: flat polygons that follow the slope.
  for (const rings of site.carriage) {
    b.floor('paving', rings, (x, z) => streetLevel(x, z), { tile: 4.5 });
    grid.paint(rings, (x, z) => streetLevel(x, z), CARRIAGE);
  }
  for (const rings of site.sidewalk) {
    b.floor('sidewalk', rings, (x, z) => streetLevel(x, z) + KERB, { tile: 2.8 });
    grid.paint(rings, (x, z) => streetLevel(x, z) + KERB, SIDEWALK);
  }
  // Kerbs: the vertical face of each carriageway edge that has a sidewalk behind it, in long lava blocks.
  for (const rings of site.carriage) for (const r of rings) {
    for (let k = 0; k < r.length; k++) {
      const [ax, az] = r[k], [bx, bz] = r[(k + 1) % r.length], L = Math.hypot(bx - ax, bz - az);
      if (L < 0.05) continue;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, nx = (bz - az) / L, nz = -(bx - ax) / L;
      // Which side is out: whichever isn't carriageway.
      const side = grid.kind(mx + nx * 0.4, mz + nz * 0.4) === SIDEWALK ? 1 : grid.kind(mx - nx * 0.4, mz - nz * 0.4) === SIDEWALK ? -1 : 0;
      if (!side) continue;
      const [x0, z0, x1, z1] = side > 0 ? [bx, bz, ax, az] : [ax, az, bx, bz];
      const y0 = streetLevel(x0, z0), y1 = streetLevel(x1, z1);
      b.wall('kerb', x0, z0, x1, z1, y0 - 0.02, y1 - 0.02, y0 + KERB, y1 + KERB, { tile: 1.2, vy0: 0 });
    }
  }
  // Stepping stones where streets cross: blocks as high as the sidewalks, long side along the traffic, gaps for wheels.
  const uses = new Map();
  const key = ([x, z]) => `${Math.round(x * 2)},${Math.round(z * 2)}`;
  for (const s of site.streets) for (const p of s.pts) uses.set(key(p), (uses.get(key(p)) ?? 0) + 1);
  const placed = [];
  for (const s of site.streets) {
    const W = s.w[0][1];
    if (W < 2.9) continue;
    for (let k = 0; k < s.pts.length; k++) {
      if ((uses.get(key(s.pts[k])) ?? 0) < 2) continue;
      for (const dir of [-1, 1]) {
        const q = s.pts[k + dir];
        if (!q) continue;
        const p = s.pts[k], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (L < 9) continue;
        const tx = (q[0] - p[0]) / L, tz = (q[1] - p[1]) / L, d = 6.2;
        const cx = p[0] + tx * d, cz = p[1] + tz * d;
        if (placed.some(([x, z]) => Math.hypot(x - cx, z - cz) < 5) || grid.kind(cx, cz) !== CARRIAGE) continue;
        placed.push([cx, cz]);
        stones(b, grid, cx, cz, tx, tz, W >= 4.4 ? 3 : W >= 3.2 ? 2 : 1, rnd);
      }
    }
  }
  // The three at the Vettii's door, as surveyed (each about 1.25 x 0.78 m).
  stones(b, grid, 2.9, 302.4, -0.432, 0.902, 3, rnd);

  for (const f of site.fountains) fountain(b, grid, f.x, f.z, rnd);
  waterTower(b, grid, 7.9, 290.6);
  pipeTrench(b, grid, rnd);
  return { fountains: site.fountains.map((f) => [f.x, f.z]) };
}

function stones(b, grid, cx, cz, tx, tz, n, rnd) {
  const ax = tz, az = -tx, gap = 0.62, w = 0.78;
  const y = streetLevel(cx, cz) + KERB;
  for (let i = 0; i < n; i++) {
    const o = (i - (n - 1) / 2) * (w + gap), x = cx + ax * o, z = cz + az * o;
    const L = 1.18 + rnd() * 0.1, base = streetLevel(x, z) - 0.05;
    b.box('lava', x, (base + y) / 2, z, w - rnd() * 0.05, y - base, L, Math.atan2(tx, tz) + (rnd() - 0.5) * 0.06, { tile: 0.9 });
    grid.paint([[[x - 0.35, z - 0.35], [x + 0.35, z - 0.35], [x + 0.35, z + 0.35], [x - 0.35, z + 0.35]]], () => y, 3);
  }
}

/** A street fountain: four lava slabs about 1.6 x 1.4 m, a spout pillar, water at the brim. */
function fountain(b, grid, x, z, rnd) {
  const y = streetLevel(x, z), yaw = Math.atan2(-0.43, 0.9) + (rnd() < 0.5 ? 0 : Math.PI / 2), c = Math.cos(yaw), s = Math.sin(yaw);
  const P = (u, v) => [x + u * c + v * s, z - u * s + v * c];
  const W = 1.62, D = 1.4, H = 0.82, t = 0.2;
  for (const [u, v, w, d] of [[0, D / 2 - t / 2, W, t], [0, -D / 2 + t / 2, W, t], [W / 2 - t / 2, 0, t, D - 2 * t], [-W / 2 + t / 2, 0, t, D - 2 * t]]) {
    const [px, pz] = P(u, v);
    b.box('lava', px, y + H / 2 - 0.05, pz, w, H + 0.1, d, yaw, { tile: 0.9 });
  }
  const [sx, sz] = P(0, D / 2 + 0.12);
  b.box('lava', sx, y + 0.65, sz, 0.42, 1.3, 0.3, yaw, { tile: 0.9 });
  // The relief on the spout stone: a worn head, a boss in the middle.
  const [hx, hz] = P(0, D / 2 - 0.04);
  b.box('lava', hx, y + 1.0, hz, 0.24, 0.26, 0.08, yaw, { tile: 0.5 });
  const [wx, wz] = P(0, 0);
  b.box('water', wx, y + H - 0.12, wz, W - 2 * t, 0.02, D - 2 * t, yaw, { top: true });
  // The jet from the spout into the basin, and the overflow lip.
  const [jx, jz] = P(0, D / 2 - 0.25);
  b.cylinder('stream', jx, y + H - 0.12, jz, 0.025, 0.02, 0.24, { seg: 6 });
  grid.blockDisc(x, z, 1.05);
}

/** Water tower 7: a masonry pier about 6 m high with a lead tank on top, pipes up and down its grooves. */
function waterTower(b, grid, x, z) {
  const y = streetLevel(x, z) + KERB, yaw = Math.atan2(-0.432, 0.902);
  b.box('opus', x, y + 2.9, z, 1.05, 5.8, 1.05, yaw, { tile: 1.5 });
  b.box('lead', x, y + 6.1, z, 1.0, 0.6, 1.0, yaw);
  for (const o of [-0.25, 0.25]) b.cylinder('lead', x + o, y, z + 0.56, 0.05, 0.05, 6.0, { seg: 6 });
  grid.blockDisc(x, z, 0.85);
}

/** An open trench in Vicolo dei Vettii with the lead pipes lifted out for mending (Nappo's 1990s excavation). */
function pipeTrench(b, grid, rnd) {
  const ax = 33.5, az = 238, tx = -0.432, tz = 0.902, L = 11, ox = tz, oz = -tx;
  const pts = [];
  for (let t = 0; t <= L; t += 1) pts.push([ax + tx * t, az + tz * t]);
  for (let k = 0; k + 1 < pts.length; k++) {
    const [x0, z0] = pts[k], [x1, z1] = pts[k + 1], y0 = streetLevel(x0, z0), y1 = streetLevel(x1, z1);
    // The cut: dark earth sides and bottom, 0.6 m wide and 0.7 m deep, just off the middle of the lane.
    for (const s of [-1, 1]) {
      const e = 0.3 * s - 0.4;
      const [p0x, p0z, p1x, p1z] = [x0 + ox * e, z0 + oz * e, x1 + ox * e, z1 + oz * e];
      s > 0 ? b.wall('earth', p0x, p0z, p1x, p1z, y0 - 0.7, y1 - 0.7, y0 + 0.01, y1 + 0.01, { tile: 1 })
        : b.wall('earth', p1x, p1z, p0x, p0z, y1 - 0.7, y0 - 0.7, y1 + 0.01, y0 + 0.01, { tile: 1 });
    }
    b.quad('earth', [x0 + ox * -0.7, y0 - 0.7, z0 + oz * -0.7], [x0 + ox * -0.1, y0 - 0.7, z0 + oz * -0.1], [x1 + ox * -0.1, y1 - 0.7, z1 + oz * -0.1], [x1 + ox * -0.7, y1 - 0.7, z1 + oz * -0.7], [[0, 0], [0.6, 0], [0.6, 1], [0, 1]]);
  }
  const ring = [[ax + ox * -0.75, az + oz * -0.75], [ax + ox * -0.05, az + oz * -0.05], [ax + tx * L + ox * -0.05, az + tz * L + oz * -0.05], [ax + tx * L + ox * -0.75, az + tz * L + oz * -0.75]];
  // The paving over the trench mustn't show: the paving is drawn first, so lift a dark lid of earth just inside.
  b.floor('earth', [ring], (x, z) => streetLevel(x, z) - 0.69, { tile: 1 });
  grid.block([ring]);
  // Lifted pipe lengths and the spoil heap beside the cut.
  for (let i = 0; i < 3; i++) {
    const t = 1.5 + i * 3.2, x = ax + tx * t + ox * 0.55, z = az + tz * t + oz * 0.55, y = streetLevel(x, z);
    b.box('lead', x, y + 0.06, z, 0.14, 0.12, 2.6, Math.atan2(tx, tz) + (rnd() - 0.5) * 0.2);
  }
  for (let i = 0; i < 6; i++) {
    const t = 1 + i * 1.7, x = ax + tx * t + ox * -1.25, z = az + tz * t + oz * -1.25, y = streetLevel(x, z);
    b.box('earth', x, y + 0.12, z, 0.7 + rnd() * 0.3, 0.3, 1.2, rnd() * 3);
  }
}
