// The houses and shops between the streets. Every block from the street plan gets its walls along the sidewalks:
// a red socle with white lime plaster above (the street-front scheme Haug 2023 calls characteristic of Pompeii; the
// socle about 1.5 to 2 m, Viitanen 2020), doors where OpenStreetMap maps a house, wide shop openings where it maps a
// shop or a bar, small shuttered windows high up, the odd timber balcony, and a tiled roof sloping in at about 20°.
// Which house has an upper floor or a balcony is a guess (most of that evidence was thrown away in the digs);
// the few fronts whose paint is recorded (the Dioscuri, Meleager, the Tragic Poet, the dark socles on Via di
// Mercurio, the striped front on Vicolo dei Vettii) are painted as recorded.
import { KERB, streetLevel } from './ground.js';
import { seeded } from './geo.js';
import { NOTICES } from './notices.js';
import { BASILICA, local, pav } from './forum.js';

/** Where visitors walk: the fronts near it get the full detail. */
export const ROUTE = [
  [[30, -63], [-15, 44], [-17, 80], [-44, 144], [-49, 150], [-89, 231], [-60, 247], [9, 289], [-14, 337], [-39, 417]],
  [[-44, 144], [-14, 163], [18, 183], [48.7, 206], [9, 289]],
  [[-44, 144], [-133, 88]],
];
const STYLE = {
  'VI.9.6': 'dioscuri', 'VI.9.7': 'dioscuri', 'VI.9.2': 'zebra', 'VI.8.5': 'tragic', 'VI.8.3': 'tragic',
  'VI.8.20': 'dark', 'VI.8.19': 'dark', 'VI.9.4': 'dark', 'VI.9.5': 'dark', 'VI.7.22': 'dark', 'VI.7.23': 'dark',
};
const TAN20 = Math.tan((20 * Math.PI) / 180);

const nearRoute = (x, z, r) => ROUTE.some((pts) => pts.some((p, k) => {
  const q = pts[k + 1];
  if (!q) return false;
  const dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / L2));
  return Math.hypot(p[0] + dx * t - x, p[1] + dz * t - z) < r;
}));

export function buildBlocks(b, site, { skip = null, extra = [] } = {}) {
  const rnd = seeded(23);
  const placedNotices = [];
  const fronts = [];
  for (const blk of site.blocks) {
    const ring = blk.ring, n = ring.length;
    const mainFacing = blk.edges.some((e) => e.s && site.streets.find((s) => s.name === e.s)?.main);
    const H = blk.forum ? 9.8 : mainFacing ? 6.8 + rnd() * 1.4 : 6.0 + rnd() * 1.2;
    blk.H = H;
    for (let i = 0; i < n; i++) {
      const a = ring[i], c = ring[(i + 1) % n], e = blk.edges[i], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (L < 0.2) continue;
      const P = (s) => [a[0] + (c[0] - a[0]) * s / L, a[1] + (c[1] - a[1]) * s / L];
      const out = [-(c[1] - a[1]) / L, (c[0] - a[0]) / L]; // outward: left of a -> c on this clockwise ring
      // Fronts on the Forum stand on its colonnades' floors (0.45 m over the paving).
      const level = e.forum ? (s) => { const [x, z] = P(s); return pav(local(x, z)[1]) + 0.45; } : (s) => { const [x, z] = P(s); return streetLevel(x, z) + KERB; };
      const mid = P(L / 2), detail = !e.cut && !e.forum && e.s && nearRoute(mid[0], mid[1], 45);
      const edge = { P, L, out, level, H, e, detail, main: !!site.streets.find((s) => s.name === e.s)?.main, rnd };
      // Where a house is built in full elsewhere (the Vettii), its stretch of the front is left to it.
      const pieces = skip ? cutOut(edge, skip) : [edge];
      for (const piece of pieces) { fronts.push(piece); facade(b, piece); }
    }
    roof(b, blk, H);
  }
  fronts.push(...extra);
  // Notices onto the fronts they were recorded on.
  for (const nt of NOTICES) {
    const spot = findNotice(nt, fronts);
    if (!spot) continue;
    const [w, h] = nt.size, { edge } = spot, [s, y] = fit(edge, spot.s, w, spot.y);
    const [x0, z0] = edge.P(s - w / 2), [x1, z1] = edge.P(s + w / 2), d = 0.014, base = edge.level(s);
    const [cx, cz] = edge.P(s);
    placedNotices.push({ nt, x: cx + edge.out[0] * d, y: base + y + h / 2, z: cz + edge.out[1] * d, nx: edge.out[0], nz: edge.out[1], w, h, title: `CIL IV ${nt.cil}`, en: nt.en });
    const p0 = [x1 + edge.out[0] * d, base + y, z1 + edge.out[1] * d], p1 = [x0 + edge.out[0] * d, base + y, z0 + edge.out[1] * d];
    b.quad('notices', p0, p1, [p1[0], p1[1] + h, p1[2]], [p0[0], p0[1] + h, p0[2]], [[nt.uv.u0, nt.uv.v0], [nt.uv.u1, nt.uv.v0], [nt.uv.u1, nt.uv.v1], [nt.uv.u0, nt.uv.v1]]);
  }
  return { notices: placedNotices, fronts };
}

/** Where a notice `w` wide can go near `s`: between the openings and clear of other notices, or above them. */
function fit(edge, s0, w, y0) {
  edge.used ??= [];
  const free = (s, y, holes) => s - w / 2 > 0.3 && s + w / 2 < edge.L - 0.3 && !holes.some(([a, z]) => s + w / 2 > a && s - w / 2 < z) && !edge.used.some((u) => Math.abs(u.y - y) < 0.55 && s + w / 2 + 0.15 > u.a && s - w / 2 - 0.15 < u.z);
  for (const [y, holes] of [[y0, edge.holes ?? []], [y0 < 2.5 ? 2.67 : 2.05, edge.holes ?? []], [3.75, []], [4.35, []]]) {
    for (let d = 0; d <= 6; d += 0.25) for (const s of [s0 + d, s0 - d]) {
      if (!free(s, y, holes)) continue;
      edge.used.push({ a: s - w / 2, z: s + w / 2, y });
      return [s, y];
    }
  }
  return [s0, y0];
}

/** The parts of an edge outside `poly` (tested 1 m behind the front), as edges of their own. */
function cutOut(edge, poly) {
  const inside = (s) => { const [x, z] = edge.P(s); return pointIn(x - edge.out[0], z - edge.out[1], poly); };
  const runs = [];
  let start = null;
  for (let s = 0; s <= edge.L + 1e-6; s += 0.25) {
    const ok = !inside(Math.min(s, edge.L));
    if (ok && start === null) start = s;
    if ((!ok || s + 0.25 > edge.L + 1e-6) && start !== null) { const end = ok ? edge.L : s - 0.25; if (end - start > 0.3) runs.push([start, end]); start = null; }
  }
  if (runs.length === 1 && runs[0][0] === 0 && runs[0][1] >= edge.L - 1e-6) return [edge];
  return runs.map(([a, z]) => {
    const L = z - a, props = (edge.e.props ?? []).map((p) => ({ ...p, t0: (p.t0 * edge.L - a) / L, t1: (p.t1 * edge.L - a) / L })).filter((p) => p.t1 > 0 && p.t0 < 1).map((p) => ({ ...p, t0: Math.max(0, p.t0), t1: Math.min(1, p.t1) }));
    return { ...edge, L, P: (s) => edge.P(s + a), level: (s) => edge.level(s + a), e: { ...edge.e, props } };
  });
}
function pointIn(x, z, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/** Where on which front a notice goes: by its address, or along the Vettii's lane from an anchor. */
function findNotice(nt, fronts) {
  const same = NOTICES.filter((q) => (q.addr && q.addr === nt.addr) || (q.at && q.at === nt.at));
  const j = same.indexOf(nt);
  if (nt.addr) {
    for (const edge of fronts) for (const p of edge.e.props ?? []) {
      if (p.addr !== nt.addr && !(nt.name && p.name.startsWith(nt.name))) continue;
      const s0 = p.t0 * edge.L, s1 = p.t1 * edge.L;
      if (s1 - s0 < 1.5) continue;
      const s = nt.after ? Math.min(edge.L - 1, s1 + 1.2 + j * 2.3) : s0 + (s1 - s0) * (j + 0.5) / same.length;
      return { edge, s, y: 2.05 + (j % 2) * 0.62 };
    }
    if (!nt.near) return null;
  }
  if (nt.near) {
    let best = null;
    for (const edge of fronts) {
      if (edge.e.cut || edge.e.forum) continue;
      const [x0, z0] = edge.P(0), [x1, z1] = edge.P(edge.L), tx = (x1 - x0) / edge.L, tz = (z1 - z0) / edge.L;
      const s = Math.max(0.8, Math.min(edge.L - 0.8, (nt.near[0] - x0) * tx + (nt.near[1] - z0) * tz)), [px, pz] = edge.P(s), d = Math.hypot(px - nt.near[0], pz - nt.near[1]);
      if (!best || d < best.d) best = { edge, s, d };
    }
    const k = same.filter((q) => q.near).indexOf(nt);
    return best && best.d < 5 ? { edge: best.edge, s: Math.max(0.8, Math.min(best.edge.L - 0.8, best.s + (k % 2 ? 2.6 : 0))), y: 2.05 + (k % 2) * 0.62 } : null;
  }
  const anchors = { vettii: [1.0, 303.0], crossing: [13.0, 292.5], east: [6.4, 307.0] };
  const [ax, az] = anchors[nt.at], dir = [-0.432, 0.902], x = ax + dir[0] * nt.o, z = az + dir[1] * nt.o;
  let best = null;
  for (const edge of fronts) {
    if (edge.e.cut || edge.e.forum) continue;
    const [x0, z0] = edge.P(0), tx = (edge.P(edge.L)[0] - x0) / edge.L, tz = (edge.P(edge.L)[1] - z0) / edge.L;
    const s = Math.max(0.6, Math.min(edge.L - 0.6, (x - x0) * tx + (z - z0) * tz)), [px, pz] = edge.P(s), d = Math.hypot(px - x, pz - z);
    if (!best || d < best.d) best = { edge, s, d };
  }
  return best && best.d < 4 ? { edge: best.edge, s: best.s, y: 2.05 + (j % 2) * 0.55 } : null;
}

/** One street front: its features (doors, shops, bars), then wall pieces between and around them. */
function facade(b, edge) {
  const { L, e, rnd, main, detail } = edge;
  const feats = [];
  if (e.cut) { plain(b, edge, 0, L, { socle: null }); return; }
  if (e.forum) {
    // The Basilica's front is forum.js's; elsewhere the public buildings behind the colonnades open on them.
    const [mx, mz] = edge.P(L / 2), [u, v] = local(mx, mz);
    if (u < -20 && v > BASILICA[0] - 1 && v < BASILICA[1] + 1) return;
    const look = { socle: [0.82, 0.8, 0.76, 1], S: 1.1, top: [0.95, 0.94, 0.9, 1] };
    let at = 0;
    for (let c = 4.5; c + 2.5 < L; c += 9 + rnd() * 3) {
      plain(b, edge, at, c - 1.8, look);
      opening(b, edge, { c, w: 3.6, kind: 'hall' }, look);
      at = c + 1.8;
    }
    plain(b, edge, at, L, look);
    return;
  }
  const props = e.props ?? [];
  for (const p of props) {
    const s0 = p.t0 * L, s1 = p.t1 * L, len = s1 - s0;
    if (len < 1.6) continue;
    const c = (s0 + s1) / 2;
    if (p.kind === 'house') {
      feats.push({ c, w: Math.min(2.0, len - 0.6), kind: 'door', p });
      if (main && len > 13) { feats.push({ c: s0 + 2.3, w: 3.0, kind: 'shop', p }); feats.push({ c: s1 - 2.3, w: 3.0, kind: rnd() < 0.3 ? 'bar' : 'shop', p }); }
    } else feats.push({ c, w: Math.min(p.kind === 'bar' ? 3.6 : 3.3, len - 0.6), kind: p.kind, p });
  }
  // Stretches nobody has mapped: shops and doors at the usual rhythm, sparser on the lanes.
  const taken = feats.map((f) => [f.c - f.w / 2, f.c + f.w / 2]).sort((x, y) => x[0] - y[0]);
  let s = 1.2;
  for (const [t0, t1] of [...taken, [L - 1.2, L]]) {
    for (let x = s + 3; x + 3 < t0; x += main ? 7 + rnd() * 3 : 11 + rnd() * 6) {
      const kind = main ? (rnd() < 0.55 ? 'shop' : 'door') : rnd() < 0.2 ? 'shop' : 'door';
      feats.push({ c: x, w: kind === 'door' ? 1.6 + rnd() * 0.4 : 2.8 + rnd() * 0.6, kind });
    }
    s = Math.max(s, t1);
  }
  feats.sort((x, y) => x.c - y.c);
  // Keep them apart and inside the wall.
  const keep = [];
  for (const f of feats) {
    const a = f.c - f.w / 2, z = f.c + f.w / 2;
    if (a < 0.7 || z > L - 0.7 || keep.some((g) => Math.abs(g.c - f.c) < (g.w + f.w) / 2 + 0.6)) continue;
    keep.push(f);
  }
  edge.holes = keep.map((f) => [f.c - f.w / 2 - 0.35, f.c + f.w / 2 + 0.35]);
  // Each property its own socle red (or its recorded paint).
  // Red ochre, about #9a4d3a on the wall (surviving socles on Via dell'Abbondanza, faded; Mau ch. LIV: a dark base, white above).
  const reds = [[0.68, 0.34, 0.26], [0.72, 0.38, 0.28], [0.64, 0.31, 0.24], [0.7, 0.36, 0.27], [0.66, 0.32, 0.25]];
  const look = (s) => {
    const p = props.find((q) => s >= q.t0 * L - 0.3 && s <= q.t1 * L + 0.3);
    const st = p?.addr && STYLE[p.addr];
    const k = Math.floor(((p?.t0 ?? s / L) * 977 + L) % reds.length), r = reds[k];
    return { style: st, S: st === 'dioscuri' ? 2.0 : 1.55 + ((k * 0.17) % 0.4), socle: st === 'dark' ? [0.16, 0.14, 0.13, 1] : [r[0], r[1], r[2], 1] };
  };
  let at = 0;
  for (const f of keep) {
    const a = f.c - f.w / 2, z = f.c + f.w / 2;
    if (a > at) plain(b, edge, at, a, look((at + a) / 2));
    opening(b, edge, f, look(f.c));
    at = z;
  }
  if (at < L) plain(b, edge, at, L, look((at + L) / 2));
  // Upper floors: small windows high up, on some fronts; and now and then a balcony on beams.
  if (edge.H > 6.6) {
    for (let x = 1.6; x < L - 1.6; x += 3.2 + rnd() * 2.6) if (rnd() < (detail ? 0.6 : 0.4)) windowAt(b, edge, x, edge.H - 1.75);
  }
  if (detail && main && L > 9 && rnd() < 0.3) balcony(b, edge, Math.min(L - 3, 2.5 + rnd() * (L - 5)));
}

/** A plain stretch of wall: socle and plaster, or a recorded paint scheme. */
function plain(b, edge, s0, s1, { socle, S = 1.7, style = null, top = [0.94, 0.92, 0.87, 1] }) {
  const { P, level, H } = edge;
  const step = 4;
  for (let s = s0; s < s1 - 1e-6; s += step) {
    const t = Math.min(s1, s + step), [x0, z0] = P(s), [x1, z1] = P(t), l0 = level(s), l1 = level(t);
    const y0a = l0 - 0.08, y0b = l1 - 0.08;
    // Traverse from t back to s, so the wall faces out (right of travel).
    const lift = 0.6 + (Math.sin(s * 0.7) + 1) * 0.04;
    const dirt = [lift * (socle?.[0] ?? top[0]), lift * (socle?.[1] ?? top[1]), lift * (socle?.[2] ?? top[2]), 1];
    if (socle) {
      const key = style === 'zebra' ? 'zebra' : style === 'tragic' ? 'tragic' : style === 'dioscuri' ? 'panels' : 'plaster';
      const col = key === 'plaster' ? socle : [1, 1, 1, 1];
      b.wall(key, x1, z1, x0, z0, y0b, y0a, l1 + S, l0 + S, { tile: key === 'plaster' ? 2 : 2.4, s0: edge.L - t, cb: key === 'plaster' ? mix(col, dirt, 0.5) : [0.8, 0.8, 0.8, 1], ct: col, vy0: 0 });
    }
    const S2 = socle ? S : 0, upKey = style === 'dioscuri' || style === 'tragic' ? 'ashlar' : 'plaster';
    b.wall(upKey, x1, z1, x0, z0, l1 + S2, l0 + S2, l1 + H, l0 + H, { tile: upKey === 'ashlar' ? 2.4 : 2, s0: edge.L - t, cb: socle ? top : mix(top, dirt, 0.4), ct: mix(top, [0.82, 0.8, 0.76, 1], 0.5) });
  }
}

const mix = (a, c, k) => a.map((v, i) => v * (1 - k) + c[i] * k);

/** A door or a shop/bar opening, with its reveals, lintel and what's inside. */
function opening(b, edge, f, look) {
  const { P, level, H, out, rnd } = edge;
  const a = f.c - f.w / 2, z = f.c + f.w / 2, door = f.kind === 'door';
  const hall = f.kind === 'hall', h = door ? 2.9 + rnd() * 0.3 : hall ? 5.2 : 3.25, depth = door ? 0.42 : hall ? 5 : 3.1;
  const [x0, z0] = P(a), [x1, z1] = P(z), l0 = level(a), l1 = level(z), lm = level(f.c);
  const inx = -out[0], inz = -out[1];
  // Wall above the opening.
  b.wall('plaster', x1, z1, x0, z0, l1 + h, l0 + h, l1 + H, l0 + H, { tile: 2, s0: edge.L - z, cb: [0.94, 0.92, 0.87, 1], ct: [0.88, 0.86, 0.81, 1] });
  // Timber lintel.
  b.box('wood', (x0 + x1) / 2 + out[0] * 0.02, lm + h + 0.11, (z0 + z1) / 2 + out[1] * 0.02, f.w + 0.5, 0.22, 0.3, Math.atan2(out[0], out[1]), { tile: 1 });
  // Reveals.
  const dk = [0.62, 0.6, 0.56, 1];
  b.wall('plaster', x0 + inx * depth, z0 + inz * depth, x0, z0, l0 - 0.05, l0 - 0.05, l0 + h, l0 + h, { tile: 2, cb: dk, ct: dk });
  b.wall('plaster', x1, z1, x1 + inx * depth, z1 + inz * depth, l1 - 0.05, l1 - 0.05, l1 + h, l1 + h, { tile: 2, cb: dk, ct: dk });
  b.quad('plaster', [x0, lm + h, z0], [x1, lm + h, z1], [x1 + inx * depth, lm + h, z1 + inz * depth], [x0 + inx * depth, lm + h, z0 + inz * depth], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.45, 0.43, 0.4, 1]);
  // Threshold slab, with the groove the shutter boards slide in.
  b.box(door ? 'marble' : 'lava', (x0 + x1) / 2 + inx * 0.2, lm + 0.04, (z0 + z1) / 2 + inz * 0.2, f.w, 0.12, 0.5, Math.atan2(out[0], out[1]), { tile: 0.8 });
  if (door) {
    // Double door of studded planks, shut, set into the reveal.
    const d = depth - 0.06, yaw = Math.atan2(out[0], out[1]);
    b.box('door', (x0 + x1) / 2 + inx * d, lm + h / 2, (z0 + z1) / 2 + inz * d, f.w, h, 0.08, yaw, { tile: 1 });
    return;
  }
  // A shallow room: back wall, sides, beams overhead, a beaten floor.
  const bx0 = x0 + inx * depth, bz0 = z0 + inz * depth, bx1 = x1 + inx * depth, bz1 = z1 + inz * depth;
  if (hall) { b.wall('shade', bx1, bz1, bx0, bz0, lm - 0.05, lm - 0.05, lm + h, lm + h, { cb: [0.2, 0.18, 0.16, 1] }); b.floor('floor', [[[x0, z0], [x1, z1], [bx1, bz1], [bx0, bz0]]], () => lm + 0.02, { tile: 1.6, col: [0.6, 0.56, 0.52, 1] }); b.floor('plaster', [[[x0, z0], [x1, z1], [bx1, bz1], [bx0, bz0]]], () => lm + h, { down: true, col: [0.35, 0.33, 0.3, 1] }); return; }
  const room = f.kind === 'bar' ? [0.62, 0.22, 0.14, 1] : rnd() < 0.5 ? [0.78, 0.62, 0.36, 1] : [0.82, 0.8, 0.74, 1];
  const dim = room.map((v, i) => (i < 3 ? v * 0.55 : 1));
  b.wall('plaster', bx1, bz1, bx0, bz0, lm - 0.05, lm - 0.05, lm + h, lm + h, { tile: 2, cb: dim, ct: dim.map((v, i) => (i < 3 ? v * 0.7 : 1)) });
  b.floor('sidewalk', [[[x0, z0], [x1, z1], [bx1, bz1], [bx0, bz0]]], () => lm + 0.03, { tile: 1.6, col: [0.6, 0.55, 0.5, 1] });
  b.floor('wood', [[[x0, z0], [x1, z1], [bx1, bz1], [bx0, bz0]]], () => lm + h - 0.01, { tile: 1, col: [0.35, 0.3, 0.26, 1], down: true });
  const yaw = Math.atan2(out[0], out[1]);
  if (f.kind === 'bar') {
    // The masonry counter along the front with jars sunk in it, marble on top; stepped shelves at the back.
    const cw = f.w * 0.62, cx = x0 + (x1 - x0) * 0.33 + inx * 0.55, cz = z0 + (z1 - z0) * 0.33 + inz * 0.55;
    b.box('plaster', cx, lm + 0.46, cz, cw, 0.92, 0.6, yaw, { col: [0.6, 0.2, 0.12, 1] });
    b.box('marble', cx, lm + 0.95, cz, cw + 0.06, 0.06, 0.66, yaw, { tile: 0.6 });
    for (let k = 0; k < 3; k++) {
      const t = (k + 0.5) / 3 - 0.5, jx = cx + (x1 - x0) / f.w * cw * t, jz = cz + (z1 - z0) / f.w * cw * t;
      b.cylinder('jar', jx, lm + 0.985, jz, 0.17, 0.17, 0.006, { seg: 12, top: true, col: [0.1, 0.07, 0.06, 1] });
    }
    for (let k = 0; k < 3; k++) b.box('plaster', (bx0 + bx1) / 2 + out[0] * (0.2 + k * 0.18), lm + 0.95 + k * 0.28, (bz0 + bz1) / 2 + out[1] * (0.2 + k * 0.18), f.w * 0.5, 0.06, 0.18, yaw, { col: [0.55, 0.2, 0.13, 1] });
    for (let k = 0; k < 6; k++) {
      const t = (k / 5 - 0.5) * f.w * 0.42, sx = (bx0 + bx1) / 2 + (x1 - x0) / f.w * t + out[0] * 0.22, sz = (bz0 + bz1) / 2 + (z1 - z0) / f.w * t + out[1] * 0.22;
      b.cylinder('terracotta', sx, lm + 1.01 + (k % 3) * 0.28, sz, 0.06, 0.04, 0.2, { seg: 8, top: true });
    }
  } else if (rnd() < 0.7) {
    // Goods: jars against the back wall, a bench, sacks.
    for (let k = 0; k < 3 + Math.floor(rnd() * 3); k++) {
      const t = (rnd() - 0.5) * f.w * 0.7, sx = (bx0 + bx1) / 2 + (x1 - x0) / f.w * t + out[0] * 0.45, sz = (bz0 + bz1) / 2 + (z1 - z0) / f.w * t + out[1] * 0.45;
      b.cylinder('terracotta', sx, lm, sz, 0.16, 0.22, 0.55, { seg: 10, top: true });
    }
    b.box('wood', (x0 + x1) / 2 + inx * 1.3, lm + 0.42, (z0 + z1) / 2 + inz * 1.3, f.w * 0.6, 0.06, 0.7, yaw);
  }
}

function windowAt(b, edge, s, y) {
  const { P, level, out, rnd } = edge, w = 0.7, h = 0.85, d = 0.22;
  const [x0, z0] = P(s - w / 2), [x1, z1] = P(s + w / 2), l = level(s), o = 0.012;
  // The dark of the room behind, set back in the wall's thickness.
  b.quad('shade', [x1 - out[0] * d, l + y, z1 - out[1] * d], [x0 - out[0] * d, l + y, z0 - out[1] * d], [x0 - out[0] * d, l + y + h, z0 - out[1] * d], [x1 - out[0] * d, l + y + h, z1 - out[1] * d], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.1, 0.08, 0.07, 1]);
  for (const [ax, az, bx, bz] of [[x0 - out[0] * d, z0 - out[1] * d, x0, z0], [x1, z1, x1 - out[0] * d, z1 - out[1] * d]]) b.wall('plaster', ax, az, bx, bz, l + y, l + y, l + y + h, l + y + h, { cb: [0.6, 0.58, 0.55, 1] });
  b.quad('plaster', [x1, l + y, z1], [x0, l + y, z0], [x0 - out[0] * d, l + y, z0 - out[1] * d], [x1 - out[0] * d, l + y, z1 - out[1] * d], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.7, 0.68, 0.64, 1]);
  b.quad('plaster', [x0, l + y + h, z0], [x1, l + y + h, z1], [x1 - out[0] * d, l + y + h, z1 - out[1] * d], [x0 - out[0] * d, l + y + h, z0 - out[1] * d], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.45, 0.43, 0.4, 1]);
  // Shutters: shut, or open flat against the wall.
  const yaw = Math.atan2(out[0], out[1]);
  if (rnd() < 0.45) b.box('door', (x0 + x1) / 2 - out[0] * (d - 0.05), l + y + h / 2, (z0 + z1) / 2 - out[1] * (d - 0.05), w, h, 0.04, yaw);
  else for (const k of [-1, 1]) { const [sx, sz] = P(s + k * (w * 0.75)); b.box('door', sx + out[0] * 0.03, l + y + h / 2, sz + out[1] * 0.03, w / 2, h, 0.035, yaw); }
}

/** A timber balcony on beam ends, like the restored one of the Casa del Balcone Pensile (VII.12.28). */
function balcony(b, edge, s) {
  const { P, level, out } = edge, w = 4.2, y = 3.9, D = 1.05, yaw = Math.atan2(out[0], out[1]);
  const [cx, cz] = P(s), l = level(s);
  const ax = (P(s + 1)[0] - cx), az = (P(s + 1)[1] - cz);
  for (let k = 0; k < 5; k++) {
    const t = (k / 4 - 0.5) * (w - 0.3);
    b.box('wood', cx + ax * t + out[0] * D / 2, l + y - 0.12, cz + az * t + out[1] * D / 2, 0.16, 0.22, D + 0.3, yaw);
  }
  b.box('wood', cx + out[0] * D / 2, l + y + 0.03, cz + out[1] * D / 2, w, 0.08, D, yaw, { tile: 1 });
  // Railing: posts, a top rail and the diagonal cross bracing of Herculaneum's Casa d'Argo.
  for (let k = 0; k < 6; k++) {
    const t = (k / 5 - 0.5) * (w - 0.1);
    b.box('wood', cx + ax * t + out[0] * (D - 0.05), l + y + 0.55, cz + az * t + out[1] * (D - 0.05), 0.08, 1.0, 0.08, yaw);
  }
  b.box('wood', cx + out[0] * (D - 0.05), l + y + 1.05, cz + out[1] * (D - 0.05), w, 0.07, 0.1, yaw);
  // The upper room's front behind it: a wide door with shutters open.
  const dd = 1.4;
  const [x0, z0] = P(s - dd / 2), [x1, z1] = P(s + dd / 2);
  b.quad('shade', [x1 + out[0] * 0.01, l + y + 0.07, z1 + out[1] * 0.01], [x0 + out[0] * 0.01, l + y + 0.07, z0 + out[1] * 0.01], [x0 + out[0] * 0.01, l + y + 2.1, z0 + out[1] * 0.01], [x1 + out[0] * 0.01, l + y + 2.1, z1 + out[1] * 0.01], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.12, 0.1, 0.08, 1]);
  // Its own little tiled roof.
  const r0 = l + y + 2.5, r1 = l + y + 2.05;
  const [ex0, ez0] = P(s - w / 2 - 0.2), [ex1, ez1] = P(s + w / 2 + 0.2);
  b.quad('tiles', [ex0, r0, ez0], [ex1, r0, ez1], [ex1 + out[0] * (D + 0.3), r1, ez1 + out[1] * (D + 0.3)], [ex0 + out[0] * (D + 0.3), r1, ez0 + out[1] * (D + 0.3)], [[0, 0], [w / 1.2, 0], [w / 1.2, 1.2], [0, 1.2]]);
}

/** The roof: tiles from the eaves (0.45 m out over the street) up to a ridge set in from the walls, then a cap. */
function roof(b, blk, H) {
  if (!blk.outer?.length) return;
  const rise = (blk.inset || 0) * TAN20;
  const ys = new Map(), k = (x, z) => `${x},${z}`;
  for (const [x, z] of blk.outer) ys.set(k(x, z), streetLevel(x, z) + KERB + H - 0.16);
  for (const r of blk.inner) for (const [x, z] of r) ys.set(k(x, z), streetLevel(x, z) + KERB + H + rise);
  const y = (x, z) => ys.get(k(x, z)) ?? streetLevel(x, z) + KERB + H;
  b.floor('tiles', [blk.outer, ...blk.inner], y, { tile: 1.6, rot: 0.45 });
  for (const r of blk.inner) b.floor('roofcap', [r], y, { tile: 1.6, rot: 0.45 });
}
