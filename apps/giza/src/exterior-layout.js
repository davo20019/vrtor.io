// Where every block of the pyramid's outside stands: the rows of blocks on each face, course by course, shared by the
// far view, the blocks near you, the floors you walk on and the entrance (exterior.js, exterior-north.js).
import { ENTRANCE, S, TUNNEL, casingHalf, coreRecess } from './survey.js';

// Faces, as seen from outside: outward normal (nx, nz) and the along direction (tx, tz) running left to right.
export const FACES = [
  { name: 'north', nx: 0, nz: 1, tx: 1, tz: 0 },
  { name: 'east', nx: 1, nz: 0, tx: 0, tz: -1 },
  { name: 'south', nx: 0, nz: -1, tx: -1, tz: 0 },
  { name: 'west', nx: -1, nz: 0, tx: 0, tz: 1 },
];

// Whole courses: to the platform at the top of Petrie's course 201. Of courses 202 and 203 only fragments stand,
// which exterior-north.js lays on the platform (survey.md).
export const COURSES = 201;

// ---------------------------------------------------------------- repeatable noise, fast: a million calls at load

/** A repeatable random number in [0, 1) from three integers. */
export function h3(a, b, c) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in 2D, 0..1, with features about one unit apart. */
export function n2(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = h3(xi, yi, seed), b = h3(xi + 1, yi, seed), c = h3(xi, yi + 1, seed), d = h3(xi + 1, yi + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Smooth value noise in 3D, 0..1. */
export function n3(x, y, z, seed) {
  const zi = Math.floor(z);
  const fz = z - zi;
  const sz = fz * fz * (3 - 2 * fz);
  const a = n2(x, y, seed + zi * 7919);
  return a + (n2(x, y, seed + (zi + 1) * 7919) - a) * sz;
}

// ---------------------------------------------------------------- the core's line, and where it is broken open

/** The half-width of the core at the top of course k, before any wear: the casing line, less the casing. */
export function coreHalf(k) {
  const y = S.levels[k + 1];
  const h = casingHalf(y);
  return h - coreRecess(y, h, h);
}

let chev = null;
/** The chevron gable on the face (survey.js ENTRANCE), its blocks as outlines in x, y. */
export function chevrons() {
  if (chev) return chev;
  const c = ENTRANCE.chevron;
  const X = ENTRANCE.x;
  const P = ([dx, y], s) => [X + s * dx, y];
  // The upper block's foot: its underside length down the lower block's top from the apex (P §34).
  const top = [c.lowerOuter[0] - c.lowerApexTop[0], c.lowerOuter[1] - c.lowerApexTop[1]];
  const tl = Math.hypot(top[0], top[1]);
  const upperFoot = [(top[0] / tl) * c.upperUnder, c.lowerApexTop[1] + (top[1] / tl) * c.upperUnder];
  const blocks = [];
  // Each block stands on a level bed (its 39° 30' angle on the base is its own slope, P §34) with an upright outer end.
  for (const s of [-1, 1]) {
    blocks.push([P(c.lowerFoot, s), P([c.lowerOuter[0], c.lowerFoot[1]], s), P(c.lowerOuter, s), P(c.lowerApexTop, s), P(c.lowerApexUnder, s)]);
    blocks.push([P(upperFoot, s), P([c.upperOuter[0], upperFoot[1]], s), P(c.upperOuter, s), P(c.upperApex, s), P(c.lowerApexTop, s)]);
  }
  // Half-width of the gable's outline at height y, through its outer corners.
  const pts = [[c.lowerFoot[1], c.lowerOuter[0]], [c.lowerOuter[1], c.lowerOuter[0]], [c.upperOuter[1], c.upperOuter[0]], [c.upperApex[1], 0]];
  const outline = (y) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ya, wa] = pts[i], [yb, wb] = pts[i + 1];
      if (y >= ya && y <= yb) return wa + ((wb - wa) * (y - ya)) / (yb - ya);
    }
    return 0;
  };
  const D = (26.52 * Math.PI) / 180;
  // The passage's floor at its mouth today.
  const floor = 668.2 * 0.0254 - (4010.0 * 0.0254 - ENTRANCE.mouth) * Math.tan(D);
  chev = {
    blocks, outline, face: c.face, depth: c.thick, spring: c.lowerFoot[1], top: c.upperApex[1],
    underApex: c.lowerApexUnder[1], foot: c.lowerFoot[0],
    floor, frame: 1.4, notch: 2.6,
  };
  return chev;
}

/**
 * The notch round the entrance, read off two photographs (refs/exterior.md): how far it opens east and west of the
 * passage's line, by height, at the chevrons' plane; from the ledge (the top of course 18) to the masonry over them.
 */
export const NOTCH = {
  ledge: S.levels[18],
  top: S.levels[33],
  // [y, east, west]
  sides: [[16.9, 4.6, 4.4], [18.2, 4.3, 3.9], [19.7, 3.6, 3.4], [21.0, 4.0, 4.3], [23.4, 4.2, 4.6], [25.2, 3.9, 4.6], [26.2, 3.4, 4.0], [27.0, 2.6, 3.2], [28.3, 1.6, 1.8]],
};

/** The notch's reach [east, west] of the passage's line at height y. */
export function notchAt(y) {
  const s = NOTCH.sides;
  for (let i = 0; i < s.length - 1; i++) {
    if (y >= s[i][0] && y <= s[i + 1][0]) {
      const t = (y - s[i][0]) / (s[i + 1][0] - s[i][0]);
      return [s[i][1] + (s[i + 1][1] - s[i][1]) * t, s[i][2] + (s[i + 1][2] - s[i][2]) * t];
    }
  }
  return null;
}

/**
 * Stretches of course k on face fi with no block of the ordinary kind: [{ u0, u1, z }], z the plane the masonry is cut
 * back to. The notch round the entrance, and the hole of Al-Ma'mun's tunnel.
 */
function gaps(fi, k, y0, y1) {
  if (fi !== 0) return [];
  const y = (y0 + y1) / 2;
  if (y0 > NOTCH.ledge - 0.01 && y1 < 25.5) {
    const n = notchAt(y);
    if (n) return [{ u0: ENTRANCE.x - n[1] - 0.5 * h3(k, 1, 301), u1: ENTRANCE.x + n[0] + 0.5 * h3(k, 2, 301), z: ENTRANCE.chevron.face - 0.3 }];
  }
  // The tunnel's mouth, through the sixth and seventh courses (refs/entrance.md): wide at the sixth, narrowing to a
  // peak in the seventh (photographs, refs/exterior.md).
  const t = TUNNEL;
  if (k === 5) return [{ u0: t.x - 1.02, u1: t.x + 1.3, z: 80 }];
  if (k === 6) return [{ u0: t.x - 0.85, u1: t.x + 0.95, z: 80 }];
  return [];
}

/** Long dressed slabs laid in course k of face fi: before the entrance, and the terrace by the stair (photographs). */
function slabs(fi, k) {
  if (fi !== 0) return [];
  const X = ENTRANCE.x;
  if (k === 17) return [[X - 5.0, X - 1.3], [X + 0.9, X + 5.1]];
  if (k === 5) return [[6.7, 9.3], [9.3, 11.8]];
  return [];
}

// Vyse's breach on the south face, blown with gunpowder in 1837 (photographs, refs/exterior.md): a leaning gash about
// 4 m wide from 29 to 46 m up, some 6 m west of the middle. On the south face u runs west.
const BREACH = { y0: 29, y1: 46, u0: 4.2, u1: 7.5, half: 2.2, deep: 3.6 };

/** How far a block is broken out beyond its ordinary recess. */
function broken(fi, u, y) {
  if (fi !== 2 || y < BREACH.y0 || y > BREACH.y1) return 0;
  const t = (y - BREACH.y0) / (BREACH.y1 - BREACH.y0);
  const w = BREACH.half * (0.55 + 0.45 * Math.sin(Math.PI * t));
  const d = Math.abs(u - (BREACH.u0 + (BREACH.u1 - BREACH.u0) * t)) / w;
  return d < 1 ? BREACH.deep * (1 - d * d * 0.6) : 0;
}

/** How worn and broken the stones are at height y on face fi, 0 to 1: the lowest six courses are dressed, big and
 * nearly whole; above them every block is broken (photographs, refs/exterior.md). */
export function wear(fi, u, y) {
  const t = Math.max(0, Math.min(1, (y - 5.6) / 5));
  return Math.max(0.12 + 0.25 * n2(u / 5, y / 2, 72 + fi), Math.min(1, t * (0.6 + 0.6 * n2(u / 9, y / 6, 71 + fi))));
}

/** How far the ridge between faces fi and fi + 1 is worn back at course k. */
function ridge(fi, k) {
  const c = fi & 3;
  return 0.12 + 0.55 * n2(k / 4, c * 13, 83) + (h3(c, k, 84) > 0.8 ? 0.5 * h3(c, k, 85) : 0);
}

// ---------------------------------------------------------------- the rows

const rows = new Map();

/**
 * Course k of face fi: blocks of seeded length from ridge to ridge, left to right. Each has `rec`, how far its front
 * stands back from the core's line (the faces' hollowing, weathering, stone taken), `sag`, how far its top has worn
 * below the course's level, `tone`, its colour on the stone's own, and `wear`. A `gap` is a stretch with no block.
 */
export function row(fi, k) {
  const key = fi * 1000 + k;
  let r = rows.get(key);
  if (r) return r;
  const half = coreHalf(k);
  // The first course goes down to the rock the pavement was laid on, where the ground is today.
  const y0 = k === 0 ? -S.pavement.thick - 0.05 : S.levels[k], y1 = S.levels[k + 1];
  const h = y1 - y0;
  const y = (y0 + y1) / 2;
  const hc = casingHalf(y);
  const corner = coreRecess(y, hc, hc);
  // How deep the tread is: a block may be worn or taken back that far before the one above would hang over it.
  const tread = k + 1 < COURSES ? half - coreHalf(k + 1) : 1;
  const eL = Math.min(tread, ridge(fi + 3, k)), eR = Math.min(tread, ridge(fi, k));
  const ua = -half + eL, ub = half - eR;
  const open = gaps(fi, k, y0, y1);
  const laid = slabs(fi, k).map(([a, b]) => ({ u0: a, u1: b, slab: true }));
  const stops = [...open, ...laid].sort((a, b) => a.u0 - b.u0);
  const blocks = [];
  const courseTone = 0.95 + 0.1 * h3(fi, k, 61) + 0.06 * (n2(k / 5, fi, 62) - 0.5);
  let u = ua;
  let i = 0;
  while (u < ub - 0.01) {
    const gap = open.find((g) => u >= g.u0 - 0.01 && u < g.u1 - 0.01);
    if (gap) {
      const end = Math.min(ub, gap.u1);
      blocks.push({ u0: u, u1: end, gap: true, rec: half - gap.z, sag: 0, wear: 1, tone: [1, 1, 1] });
      u = end;
      continue;
    }
    // Core blocks are about as long as they are tall, or up to twice that (spec.md, "Core blocks").
    let len = h * (0.62 + 1.35 * h3(fi, k * 977 + i, 1) ** 1.4) + 0.28;
    const slab = laid.find((g) => u >= g.u0 - 0.01 && u < g.u1 - 0.01);
    const next = stops.find((g) => g.u0 > u + 0.01);
    const stop = next ? Math.min(ub, next.u0) : ub;
    // No slivers left at the end of a row or against a gap.
    if (slab) len = slab.u1 - u;
    else if (stop - u < len + h * 0.6) len = stop - u > len * 1.35 ? (stop - u) / 2 : stop - u;
    const id = (fi * 211 + k) * 1009 + i;
    const mid = u + len / 2;
    const w = slab ? 0.15 : wear(fi, mid, y);
    // The hollowing of the faces, measured from the corners (survey.js, coreRecess).
    let rec = coreRecess(y, mid, hc) - corner;
    const end = i === 0 ? eL : u + len >= ub - 0.01 ? eR : 0;
    if (end) rec = end;
    else {
      const taken = n2((mid + fi * 300) / 7, y / 3.2, 11) + Math.max(0, 1 - y / 40) * 0.1 + Math.max(0, 1 - (half - Math.abs(mid)) / 6) * 0.25 * w;
      // Most stones keep their weathered skin, near the line; the rest have lost their faces, and stand back from it.
      const lost = h3(id, 14, 1) > 0.58;
      let d = 0.1 * h3(id, 7, 1) * (0.4 + w);
      if (lost) d += (0.06 + 0.3 * h3(id, 15, 1)) * (0.45 + 0.55 * w);
      // Blocks broken back or taken out: in patches, more often low down, easiest to reach, and along the ridges.
      if (slab) d = 0.02;
      else if (taken > 0.78 && h3(id, 9, 1) > 0.5) d += tread * (0.3 + 0.4 * h3(id, 13, 1));
      rec += Math.min(d, tread * 0.8);
    }
    rec += broken(fi, mid, y);
    // Beside the notch, blocks stepped back towards it.
    let cut = 0;
    if (open.length && k > 10) {
      const g = open[0];
      const d = mid < g.u0 ? g.u0 - (u + len) : u - g.u1;
      const depth = half - rec - ENTRANCE.chevron.face;
      if (d < 0.9 && d > -0.1) cut = Math.min(1.2, depth * 0.5) * (0.4 + 0.6 * h3(id, 17, 1));
    } else if (fi === 0 && y1 > 25.5 && y0 < NOTCH.top - 0.1) {
      // Over the chevrons the masonry stands flush with them (SP23, fig. 5b: to y 28.15).
      const n = notchAt(Math.min(28.3, y));
      const dx = mid - ENTRANCE.x;
      if (n && dx > -n[1] && dx < n[0]) cut = half - rec - ENTRANCE.chevron.face + 0.12 + 0.1 * h3(id, 18, 1);
    }
    // At the tunnel's mouth, a little back.
    if (fi === 0 && (k === 5 || k === 6) && Math.abs(mid - TUNNEL.x) < 2.6) rec += 0.12;
    // Tops: worn a few centimetres, the whole course dipping and rising a little; some broken well down.
    const wave = 0.05 * n2(mid / 11, k * 3.7, 91 + fi);
    let sag = wave + (0.05 + 0.13 * w) * h3(id, 5, 1) ** 1.6;
    if (w > 0.3 && h3(id, 6, 1) > 0.94) sag += h * (0.15 + 0.25 * h3(id, 8, 1));
    blocks.push({
      u0: u, u1: u + len, rec: rec + cut, sag: Math.min(sag, h * 0.45), wear: cut ? Math.max(w, 0.8) : end ? Math.max(w, 0.55 + 0.4 * h3(id, 19, 1)) : w, id,
      fresh: cut > 0 && y > 25,
      tone: tone(fi, id, mid, y, w, courseTone, cut > 0, !end && h3(id, 14, 1) > 0.58),
    });
    u += len;
    i++;
  }
  r = { fi, k, y0, y1, half, tread, blocks };
  rows.set(key, r);
  return r;
}

/** A block's colour on the stone's own (refs/exterior.md, "Colour"): buff, with grey-brown varnish in patches and on
 * some blocks, honey where the stone is freshly broken, and the top few courses bleached pale. */
function tone(fi, id, u, y, w, course, cut, lost) {
  const patch = n2(u / 13 + fi * 50, y / 7, 41) * 0.6 + n2(u / 4.5 + fi * 80, y / 3, 42) * 0.4;
  // The weathered skin is darker and greyer; where a stone has lost its face the fresh stone is pale, some of it honey.
  let v = Math.max(0, Math.min(1, (patch - 0.2) * 1.35)) * (0.45 + 0.55 * w) * (0.55 + 0.6 * h3(id, 31, 1));
  if (lost) v *= 0.25;
  const top = Math.max(0, Math.min(1, (y - 128) / 7));
  v *= 1 - 0.85 * top;
  if (cut) v *= 0.2;
  const l = course * (0.92 + 0.18 * h3(id, 32, 1)) * (lost ? 1.1 : 1) * (1.04 + 0.1 * top) * (1 - 0.36 * v);
  const honey = lost && h3(id, 34, 1) > 0.6 ? 0.07 * w : 0;
  const warm = (h3(id, 33, 1) - 0.5) * 0.08 + honey + (cut ? 0.04 : 0) - 0.08 * v;
  return [l * (1 + warm * 0.6), l, l * (1 - warm * 1.5)];
}

/** The block of a row at u (by its middle), by bisection. */
export function blockAt(rw, u) {
  const b = rw.blocks;
  let lo = 0, hi = b.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (b[m].u1 <= u) lo = m + 1;
    else hi = m;
  }
  return b[lo];
}

/** How far out from the centre the front of course k stands at u on face fi (the platform's edge above the last). */
export function frontAt(fi, k, u) {
  if (k >= COURSES) return 0;
  const rw = row(fi, k);
  return rw.half - blockAt(rw, u).rec;
}
