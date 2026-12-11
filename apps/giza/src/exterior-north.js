// What stands on the pyramid's outside besides its courses: on the north face the original entrance with its gable,
// the mouth of Al-Ma'mun's tunnel, the stair of today and the last of the casing; and on top, what is left of the
// highest courses, and the mast. Placed from the survey and from photographs (refs/exterior.md, which says which).
import { chevrons, coreHalf, frontAt, h3, n2, notchAt, row } from './exterior-layout.js';
import { Buf, COARSE, FINE, MID, TILE, rubble, stone } from './exterior-mesh.js';
import { coreStone } from './exterior-stone.js';
import { ENTRANCE, S, TUNNEL } from './survey.js';

const X = ENTRANCE.x;
const GROUND = -S.pavement.thick;
const L = S.levels;

/** The colours of stone on the core's own: grey to honey, light to dark, seeded. */
const tint = (seed, l = 1, warm = 0) => {
  const m = l * (0.9 + 0.2 * h3(seed, 3, 8));
  const w = warm + (h3(seed, 4, 8) - 0.5) * 0.08;
  return [m * (1 + 0.6 * w), m, m * (1 - 1.5 * w)];
};

/**
 * Returns { meshes, floor, materials }: what is seen (the last is the summit's), what is stood on, and the material
 * made here (the gable's photograph), to be seen through with the rest.
 */
export function buildNorthFace(scene, mats) {
  const buf = new Buf(), gable = new Buf(), top = new Buf();
  const floor = new Buf();
  const flat = (x0, x1, z0, z1, y, y2 = y) => floor.face([[x0, y, z0], [x1, y, z0], [x1, y2, z1], [x0, y2, z1]], [0, 1, 0], () => [0, 0], () => [1, 1, 1]);

  entrance(buf, gable, flat);
  mouth(buf, flat);
  stair(buf, flat);
  casing(buf, flat);
  summit(top, flat);

  const meshes = [];
  const gableStone = coreStone(scene, false, true);
  for (const [b, mat, name] of [[buf, mats.core, 'north-face'], [gable, gableStone, 'north-gable'], [top, mats.core, 'summit']]) {
    const m = b.mesh(name, scene);
    m.material = mat;
    m.isPickable = false;
    m.receiveShadows = true;
    m.freezeWorldMatrix();
    meshes.push(m);
  }
  const f = floor.mesh('north-floors', scene);
  f.isVisible = false;
  f.isPickable = true;
  f.freezeWorldMatrix();
  return { meshes, floor: f, materials: [gableStone] };
}

// ---------------------------------------------------------------- the original entrance

// The gable's four blocks, read off the photograph squared up to the scanned corners (out_gable.jpg), in its pixels.
const GABLE = {
  ul: [[515, 112], [380, 195], [240, 310], [82, 435], [105, 500], [165, 600], [232, 632], [370, 520], [507, 431]],
  ur: [[517, 98], [560, 112], [640, 170], [790, 285], [945, 425], [860, 565], [790, 650], [650, 540], [512, 433]],
  ll: [[506, 440], [370, 526], [235, 634], [188, 675], [215, 790], [250, 880], [300, 915], [400, 845], [495, 760]],
  lr: [[511, 441], [640, 538], [790, 658], [898, 745], [850, 810], [770, 905], [690, 918], [600, 850], [498, 760]],
};
const px = ([a, b]) => [X + 4.6 - (a * 9.2) / 1024, 26.4 - (b * 9.2) / 1024];

/** A slab of stone with the outline `pts` (x, y), its face at z, its edges rounded off by r, `deep` thick. */
function slab(buf, pts, z, deep, r, tone) {
  // Anticlockwise as seen from the north (x runs right to left there).
  let area = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    area += p[0] * q[1] - q[0] * p[1];
  });
  if (area > 0) pts = [...pts].reverse();
  const n = pts.length;
  const cx = pts.reduce((s, p) => s + p[0], 0) / n, cy = pts.reduce((s, p) => s + p[1], 0) / n;
  // Rings: the face's edge, the rounding, the sides going in.
  const shrink = (d) => pts.map(([x, y], i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey);
    // Inward normal of the edge through the neighbours.
    const nx = ey / l, ny = -ex / l;
    const s = nx * (cx - x) + ny * (cy - y) > 0 ? 1 : -1;
    return [x + nx * d * s, y + ny * d * s];
  });
  const rings = [[shrink(r), z], [shrink(r * 0.3), z - r * 0.25], [pts, z - r * 0.9], [pts, z - deep]];
  const uv = (x, y, k) => [(x + k) / TILE, y / TILE];
  const c = buf.count;
  buf.vert(cx, cy, z, 0, 0, 1, ...uv(cx, cy, 0), ...tone, 0);
  const f = buf.count;
  rings[0][0].forEach(([x, y]) => buf.vert(x, y, z, 0, 0, 1, ...uv(x, y, 0), ...tone, 0));
  for (let i = 0; i < n; i++) buf.i.push(c, f + i, f + ((i + 1) % n));
  for (let k = 0; k < 3; k++) {
    const [pa, za] = rings[k], [pb, zb] = rings[k + 1];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ex = pts[j][0] - pts[i][0], ey = pts[j][1] - pts[i][1], l = Math.hypot(ex, ey);
      const ox = -ey / l, oy = ex / l;
      const s = ox * ((pts[i][0] + pts[j][0]) / 2 - cx) + oy * ((pts[i][1] + pts[j][1]) / 2 - cy) > 0 ? 1 : -1;
      const g = [0.8, 0.35, 0][k];
      const m = k === 2 ? 0.55 : 0.9;
      const run = k === 2 ? deep : 0;
      buf.face([[...pa[i], za], [...pa[j], za], [...pb[j], zb], [...pb[i], zb]], [ox * s, oy * s, g + 0.01], (p) => uv(p[0], p[1], (z - p[2]) * (run ? 1 : 0)), () => [...tone.map((t) => t * m), 0]);
    }
  }
}

function entrance(buf, gable, flat) {
  const ch = chevrons();
  const z0 = ch.face;
  const white = [1, 1, 1];
  // The two pairs, leaning on one another: the upper a hand's breadth behind the lower.
  slab(gable, GABLE.ul.map(px), z0 - 0.03, ch.depth, 0.05, white);
  slab(gable, GABLE.ur.map(px), z0 - 0.05, ch.depth, 0.05, white);
  slab(gable, GABLE.ll.map(px), z0 + 0.04, ch.depth, 0.06, white);
  slab(gable, GABLE.lr.map(px), z0 + 0.05, ch.depth, 0.06, white);
  // The masonry they were built into, flush behind them, and the dark hollow below.
  const sheet = (x0, x1, y0, y1, z, k) => gable.face([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, 1], (p) => [p[0] / TILE, p[1] / TILE], () => [k, k, k, 0]);
  sheet(X + 1.9, X + 5.2, 16.9, 26.3, z0 - 0.4, 0.95);
  sheet(X - 5.2, X - 1.9, 16.9, 26.3, z0 - 0.4, 0.95);
  sheet(X - 1.9, X + 1.9, 20.2, 26.3, z0 - 0.4, 0.95);
  sheet(X - 2.4, X + 2.4, 17.6, 20.4, z0 - 1.5, 0.35);

  // The stones that close the notch either side of the gable: flush with it near the gable, standing out further
  // towards the notch's edges, worn.
  for (let k = 18; k < 29; k++) {
    const y0 = L[k], y1 = L[k + 1], y = (y0 + y1) / 2;
    const n = notchAt(y);
    if (!n) continue;
    for (const side of [1, -1]) {
      const reach = (side > 0 ? n[0] : n[1]) + 0.9;
      let d = Math.max(2.3, ch.outline(Math.max(18.2, y)) + 0.25);
      let i = 0;
      while (d < reach - 0.15) {
        const s = k * 31 + i * 7 + side;
        let w = 0.6 + 0.75 * h3(s, 1, 4);
        if (reach - d - w < 0.4) w = reach - d;
        // How near the notch's edge, 0 to 1.
        const t = Math.max(0, Math.min(1, (d + w / 2 - 2.6) / (reach - 2.6)));
        const out = z0 - 0.15 + 0.35 * h3(s, 2, 4) + t * t * (Math.max(0, 24.5 - y) * 0.45 + 0.8 * h3(s, 3, 4));
        const [a, b] = side > 0 ? [X + d + 0.02, X + d + w - 0.02] : [X - d - w + 0.02, X - d - 0.02];
        stone(buf, a, b, y0 + 0.01, y1 - 0.1 * h3(s, 5, 4), out, out - z0 + 0.8, { wear: 0.45 + 0.4 * t, seed: s * 131, tone: tint(s, 0.9 + 0.12 * h3(s, 6, 4), y > 23 ? 0.05 : 0), yaw: (h3(s, 7, 4) - 0.5) * 0.12 });
        d += w;
        i++;
      }
    }
  }
  // The notch's own sides, where the courses are broken through: their stones' ends.
  for (let k = 18; k < 29; k++) {
    const y0 = L[k], y1 = L[k + 1];
    const n = notchAt((y0 + y1) / 2);
    if (!n) continue;
    for (const side of [1, -1]) {
      const edge = (side > 0 ? n[0] : n[1]) + 0.5 * h3(k, side > 0 ? 2 : 1, 301);
      const end = frontAt(0, k, X + side * (edge + 0.5)) - 0.9;
      let z = 91.1, i = 0;
      while (z < end) {
        const s = 600 + k * 23 + i * 5 + side;
        const l = Math.min(end + 0.2 - z, 0.8 + 0.8 * h3(s, 1, 6));
        const jut = -0.04 + 0.4 * h3(s, 2, 6) ** 2;
        const o = { wear: 0.8, seed: s * 41, tone: tint(s, 0.86), detail: COARSE, yaw: (h3(s, 3, 6) - 0.5) * 0.15, foot: 0.5, dark: 0.95 };
        if (l > 0.3) {
          if (side > 0) stone(buf, z, z + l, y0, y1 - 0.08 * h3(s, 4, 6), -(X + edge - jut), 0.6, { ...o, turn: 3 });
          else stone(buf, -(z + l), -z, y0, y1 - 0.08 * h3(s, 4, 6), X - edge + jut, 0.6, { ...o, turn: 1 });
        }
        z += l;
        i++;
      }
    }
  }
  // A dark wall behind it all, so no sky shows through a joint.
  const wall = (x0, x1, y0, y1) => buf.face([[x0, y0, 90.3], [x1, y0, 90.3], [x1, y1, 90.3], [x0, y1, 90.3]], [0, 0, 1], (p) => [p[0] / TILE, p[1] / TILE], () => [0.25, 0.23, 0.21, 0]);
  wall(X + 2.4, X + 7.5, 16.9, 28.8);
  wall(X - 7.5, X - 2.4, 16.9, 28.8);
  wall(X - 2.4, X + 2.4, 20.4, 28.8);
  // Great stones hanging over the gable's right shoulder, tipped out of their courses.
  stone(buf, X - 3.25, X - 1.75, 24.15, 25.35, z0 + 0.85, 1.6, { wear: 0.8, seed: 811, roll: 0.24, tone: tint(811, 1.0, 0.05) });
  stone(buf, X - 4.7, X - 3.3, 24.2, 25.15, z0 + 1.15, 1.7, { wear: 0.7, seed: 812, roll: -0.1, tone: tint(812, 1.02, 0.03) });
  stone(buf, X - 4.95, X - 4.2, 22.0, 24.2, z0 + 1.5, 1.8, { wear: 0.55, seed: 813, tone: tint(813, 1.0) });
  stone(buf, X + 3.0, X + 4.3, 22.9, 23.85, z0 + 0.7, 1.3, { wear: 0.8, seed: 814, roll: -0.12, tone: tint(814, 0.95) });

  // Under the hollow the pale stones over the passage's roof, sloping down to its mouth.
  const zm = ENTRANCE.mouth, yf = ch.floor;
  const w = 41.53 * 0.0254, high = (47.24 * 0.0254) / Math.cos((26.52 * Math.PI) / 180);
  const pale = [1.12, 1.16, 1.22];
  const lean = (zm - 0.1 - (z0 + 0.6)) / (17.95 - 14.95);
  stone(buf, X - 1.62, X + 0.35, 16.5, 17.97, zm - 0.1 - lean * 1.55, 1.4, { wear: 0.2, seed: 821, tone: pale, lean, detail: FINE });
  stone(buf, X + 0.36, X + 1.6, 16.5, 17.9, zm - 0.1 - lean * 1.55, 1.4, { wear: 0.25, seed: 822, tone: tint(822, 1.1), lean, detail: FINE });
  stone(buf, X - 1.6, X + 1.6, yf + high, 16.52, zm - 0.02, 1.6, { wear: 0.2, seed: 823, tone: tint(823, 1.0), lean: 0.5, detail: FINE });
  // The mouth: a stone either side.
  for (const s of [-1, 1]) {
    const a = X + (s > 0 ? w / 2 : -1.6), b = X + (s > 0 ? 1.6 : -w / 2);
    stone(buf, a, b, yf - 0.3, yf + high + 0.02, zm + 0.02, 1.2, { wear: 0.12, seed: 830 + s, tone: tint(830 + s, 0.95) });
  }

  // The trench before it, its floor the passage's own slope carried out to where the face was.
  const zs = 97.41, ys = 14.8, ze = 98.5;
  const half = 1.57;
  const g = (p) => [p[0] / TILE, p[2] / TILE];
  const dusty = (m) => () => [m, m * 0.97, m * 0.93, 0.5];
  buf.face([[X - half - 0.1, yf, zm - 0.05], [X + half + 0.1, yf, zm - 0.05], [X + half + 0.1, ys, zs], [X - half - 0.1, ys, zs]], [0, 1, 0], g, dusty(0.85));
  buf.face([[X - half - 0.1, ys, zs], [X + half + 0.1, ys, zs], [X + half + 0.1, ys, ze], [X - half - 0.1, ys, ze]], [0, 1, 0], g, dusty(0.85));
  flat(X - half, X + half, zm - 0.1, zs, yf, ys);
  flat(X - half, X + half, zs, ze, ys);
  // Its sides and its end, in two courses.
  const ledge = L[17];
  const cut = [yf - 0.4, 15.45, ledge];
  for (const s of [-1, 1]) {
    for (let c = 0; c < 2; c++) {
      let z = 91.5;
      let i = 0;
      while (z < 99.2) {
        const l = 1.0 + 0.9 * h3(c, i, 850 + s);
        const y0 = cut[c], y1 = cut[c + 1];
        // Facing east on the trench's west side (turn 1), west on its east side (turn 3).
        const at = half + 0.02 + 0.08 * h3(c, i, 852 + s);
        const [turn, out, along] = s < 0 ? [1, X - at, [-(z + l), -z]] : [3, -(X + at), [z, z + l]];
        stone(buf, along[0] + 0.01, along[1] - 0.01, y0, y1, out, 1.2, { wear: 0.25, seed: 860 + c * 40 + i * 3 + s, turn, tone: tint(860 + i * 3 + c + s, 0.92), dust: 0.6 });
        z += l;
        i++;
      }
    }
  }
  for (let c = 0; c < 2; c++) {
    for (let i = 0; i < 3; i++) stone(buf, X - 1.7 + i * 1.15, X - 0.57 + i * 1.15, cut[c] + (c ? 0 : 1), cut[c + 1], -ze, 1.2, { wear: 0.25, seed: 900 + c * 7 + i, turn: 2, tone: tint(900 + i + c * 7, 0.9) });
  }
  // A few rough steps down into it along its end, for you to use: estimated.
  for (let i = 0; i < 4; i++) {
    const yTop = ledge - ((i + 1) * (ledge - ys)) / 5;
    const a = X - half + i * 0.5, b = a + 0.52;
    stone(buf, a, b, ys - 0.1, yTop, ze - 0.02, 0.85, { wear: 0.3, seed: 920 + i, turn: 0, tone: tint(920 + i, 1.05), foot: 0.8 });
    stone(buf, -b, -a, ys - 0.1, yTop, -(ze - 0.9), 0.4, { wear: 0.3, seed: 925 + i, turn: 2, tone: tint(920 + i, 1.0), foot: 0.8 });
    flat(a, b, ze - 0.9, ze, yTop);
  }

  // The ledge: rough slabs either side of the trench, on the top of course 17, back to the gable.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        const q = 940 + i * 9 + j * 3 + s;
        const a = half + 0.12 + j * 0.95, z = 99.3 - i * 2;
        const [x0, x1] = s > 0 ? [X + a, X + a + 0.93] : [X - a - 0.93, X - a];
        stone(buf, x0, x1, ledge - 0.5, ledge + 0.06 * h3(q, 1, 1), z + 0.1 * h3(q, 2, 1), 1.98, { wear: 0.5, seed: q * 17, tone: tint(q, 1.0), dust: 0.6, detail: COARSE });
      }
    }
    flat(X + s * half, X + s * 5, 91.5, 99.6, ledge + 0.02);
  }
  flat(X - 5, X + 5, ze, 99.9, ledge + 0.02);
  // Dressed stones standing on it beside the passage (photographs), and others fallen.
  const on = (dx0, dx1, y1, z, o) => stone(buf, X + dx0, X + dx1, ledge - 0.05, ledge + y1, z, o.deep ?? 1.4, { wear: 0.2, seed: Math.round(dx0 * 1000 + 7000), tone: tint(Math.round(dx0 * 100 + 900), 1.0), ...o });
  on(2.0, 2.75, 1.5, 92.9, { wear: 0.35 });
  on(2.8, 4.3, 1.25, 93.6, {});
  on(3.0, 4.2, 0.95, 94.9, { wear: 0.5, yaw: 0.06 });
  on(-2.75, -1.95, 1.75, 92.8, { wear: 0.6 });
  on(-4.3, -2.85, 1.45, 93.7, {});
  on(-4.6, -3.2, 0.8, 95.2, { wear: 0.6, yaw: -0.08 });
  // Sand drifted in the corners, and chips.
  for (let i = 0; i < 46; i++) {
    const s = h3(i, 1, 70) > 0.5 ? 1 : -1;
    const x = X + s * (half + 0.15 + 3 * h3(i, 2, 70)), z = 93.5 + 6 * h3(i, 3, 70);
    const r = 0.03 + 0.13 * h3(i, 4, 70) ** 3;
    rubble(buf, x, ledge + 0.05 + r * 0.25, z, r, r * 0.7, r * 0.9, i * 13 + 3, tint(i, 1.0));
  }
}

// ---------------------------------------------------------------- Al-Ma'mun's tunnel

/** The mouth: a ragged hole between great rounded blocks, narrowing to a peak 2.3 m up (photographs). */
function mouth(buf, flat) {
  const x = TUNNEL.x;
  const y0 = L[5];
  const far = 2.2;
  const big = (a, b, ya, yb, z, o = {}) => stone(buf, x + a, x + b, ya, yb, z, far, { wear: 0.85, detail: FINE, seed: Math.round(a * 991 + ya * 77 + 5000), tone: tint(Math.round(a * 91 + ya * 7 + 500), 0.98), ...o });
  // Sixth course, either side; seventh, leaning in; and the stones across the top.
  big(0.98, 2.5, y0 - 0.05, L[6] + 0.1, 108.25, { wear: 0.6 });
  big(-2.45, -0.88, y0 - 0.05, L[6] + 0.05, 108.2, { wear: 0.7 });
  big(0.72, 2.6, L[6] + 0.02, L[7] + 0.15, 108.12, { roll: 0.05 });
  big(-2.6, -0.62, L[6], L[7] + 0.12, 108.05, { roll: -0.06, wear: 1 });
  big(-1.75, 0.16, L[7] - 0.05, L[8] - 0.42, 107.95, { roll: 0.08 });
  big(0.1, 1.4, L[7] + 0.02, L[8] - 0.2, 107.85, { roll: -0.07, wear: 0.7 });
  flat(x - 1.1, x + 1.1, 106.5, 108.7, y0 + 0.06);
  for (let i = 0; i < 14; i++) {
    const r = 0.03 + 0.09 * h3(i, 4, 75) ** 2;
    rubble(buf, x + (h3(i, 2, 75) - 0.5) * 3.4, y0 + 0.03, 108.1 + 0.4 * h3(i, 3, 75), r, r * 0.7, r, i * 31, tint(i + 60, 1));
  }
}

// ---------------------------------------------------------------- the stair

/** Today's way up (photographs): flights of stone steps going west along the face, each on a course's tread, with
 * upright slabs for a parapet; to a terrace on the sixth course, and along the fifth to the tunnel. Where each begins
 * is estimated. */
function stair(buf, flat) {
  const worn = (s) => tint(s, 1.08, 0.01);
  const step = (x0, x1, y0, y1, zo, zi, s) => {
    stone(buf, x0, x1, y0, y1, zo, zo - zi, { wear: 0.12, seed: 1000 + s, tone: worn(s), foot: 0.75, dust: 0.25 });
    flat(x0, x1, zi - 0.1, zo, y1);
  };
  // From the ground, four great rough steps to the top of the first course.
  for (let i = 0; i < 4; i++) {
    const x1 = 27 - i * 0.75;
    const y = GROUND + ((i + 1) * (L[1] - GROUND)) / 4;
    step(x1 - 0.8, x1, GROUND - 0.1, y - (i === 3 ? 0.02 : 0), 113.9, frontAt(0, 0, x1 - 0.4) - 0.15, i);
  }
  step(23.0, 24.02, GROUND - 0.1, L[1] - 0.02, 113.9, frontAt(0, 0, 23.5) - 0.15, 9);
  // The flights: on the tread of course k, from x, six steps.
  [[0, 23.4], [1, 20.5], [2, 17.6], [3, 14.7]].forEach(([k, x], f) => {
    const y0 = L[k + 1], y1 = L[k + 2];
    const run = 0.34, n = 6;
    const end = x - n * run - 0.85;
    let zo = 0, zi = 1e9;
    for (let u = end; u <= x; u += 0.4) {
      zo = Math.max(zo, frontAt(0, k, u));
      zi = Math.min(zi, frontAt(0, k + 1, u));
    }
    zo -= 0.05;
    zi -= 0.15;
    for (let i = 0; i < n; i++) step(x - (i + 1) * run, x - i * run, y0 - 0.1, y0 + ((i + 1) * (y1 - y0)) / n, zo, zi, 20 + f * 10 + i);
    step(end, x - n * run, y0 - 0.1, y1, zo, zi, 28 + f * 10);
    // The parapet: two slabs on edge, at the flight's foot and half way up.
    for (const [a, b, h] of [[x - 1.0, x + 0.15, 1.5], [x - 2.3, x - 1.15, 2.05]]) {
      const s = 1200 + f * 10 + Math.round(h * 2);
      stone(buf, a, b, y0 - 0.1, y0 + h, zo + 0.22, 0.3, { wear: 0.3, seed: s, tone: tint(s, 1), detail: MID });
      stone(buf, -b, -a, y0 - 0.1, y0 + h, -(zo - 0.06), 0.1, { wear: 0.3, seed: s + 3, turn: 2, tone: tint(s, 0.95), detail: MID });
    }
  });
  // Off the terrace's west end, down to the fifth course again.
  const zo = frontAt(0, 4, 6) - 0.05, zi = Math.min(frontAt(0, 5, 5), frontAt(0, 5, 6)) - 0.15;
  for (let i = 0; i < 5; i++) step(6.7 - (i + 1) * 0.36, 6.7 - i * 0.36, L[5] - 0.1, L[6] - ((i + 1) * (L[6] - L[5])) / 5.5, zo, zi, 80 + i);
}

// ---------------------------------------------------------------- the casing in place

/** The last of the casing, at the foot of the north face, on its pavement (P §26, §27; extent from photographs). */
function casing(buf, flat) {
  const c = S.casingStones;
  const west = -18.5;
  const zf = S.half;
  const lean = 1 / S.tan;
  let u = c.u1, i = 0;
  while (u > west + 0.4) {
    let l = 1.5 + 1.4 * h3(i, 91, 1);
    if (u - l < west + 0.8) l = u - west;
    const first = i === 0, last = u - l <= west + 0.01;
    const pale = 1.34 + 0.12 * h3(i, 92, 1);
    stone(buf, u - l + 0.002, u - 0.002, 0, c.height - (first ? 0.3 : last ? 0.2 : 0.02 * h3(i, 93, 1)), zf, c.top, {
      wear: first || last ? 0.9 : 0.1 + 0.25 * h3(i, 94, 1), round: first || last ? 0.08 : 0.012, seed: 1500 + i * 7, lean,
      tone: [pale, pale * 1.03, pale * 1.09], foot: 0.88, detail: FINE, dust: 0.3, skin: 0.5,
    });
    u -= l;
    i++;
  }
  // The pavement before them: white slabs, broken off irregularly, with a lower row in front.
  let x = west - 1.2;
  let j = 0;
  while (x < c.u1 + 2) {
    const w = 0.9 + 1.3 * h3(j, 95, 1);
    const out = 0.5 + 2.2 * n2(x / 4, 3, 96);
    const pale = 1.18 + 0.16 * h3(j, 97, 1);
    const tone = [pale, pale * 1.03, pale * 1.07];
    stone(buf, x + 0.006, x + w - 0.006, GROUND - 0.1, -0.015 * h3(j, 98, 1), zf + out, out + 0.6, { wear: 0.2, round: 0.02, seed: 1600 + j, tone, dust: 0.2, foot: 0.7 });
    flat(x, x + w, zf + 0.05, zf + out, 0);
    const out2 = out + 0.5 + 0.9 * h3(j, 99, 1);
    if (h3(j, 100, 1) > 0.2) {
      stone(buf, x - 0.1, x + w * 0.9, GROUND - 0.1, -0.24 - 0.04 * h3(j, 101, 1), zf + out2, out2 - out + 0.2, { wear: 0.4, seed: 1700 + j, tone: tone.map((t) => t * 0.93), dust: 0.4, foot: 0.7 });
      flat(x - 0.1, x + w * 0.9, zf + out, zf + out2, -0.25);
    }
    x += w;
    j++;
  }
  // Stones lying about the foot of the face.
  for (let k = 0; k < 16; k++) {
    const bx = -34 + 78 * h3(k, 1, 110), bz = 114.6 + 3.8 * h3(k, 2, 110);
    if (bx > west - 2 && bx < c.u1 + 3 && bz < 121) continue;
    if (bx > 21 && bx < 28) continue;
    const r = 0.25 + 0.55 * h3(k, 3, 110) ** 2;
    stone(buf, bx - r, bx + r, GROUND - 0.2, GROUND + r * 1.1, bz + r * 0.8, r * 1.6, { wear: 1, seed: 1800 + k * 3, yaw: (h3(k, 4, 110) - 0.5) * 2.4, tone: tint(k + 300, 1.02), detail: FINE });
  }
}

// ---------------------------------------------------------------- the summit

/** The platform at the top of course 201: worn slabs with gaps between; on it what is left of courses 202 and 203; and
 * the mast that marks where the apex was (photographs: sizes estimated). */
function summit(buf, flat) {
  const y = L[201];
  const half = Math.min(coreHalf(200) - 0.25, row(0, 200).half);
  const rows = 7;
  const d = (2 * half) / rows;
  let s = 2000;
  for (let j = 0; j < rows; j++) {
    const z = half - j * d;
    let x = -half;
    while (x < half - 0.05) {
      let w = 0.9 + 1.3 * h3(s, 1, 1);
      if (half - x - w < 0.6) w = half - x;
      const g = 0.02 + 0.08 * h3(s, 2, 1) ** 2;
      stone(buf, x + g, x + w - g, y - 0.35, y + 0.015 + 0.05 * h3(s, 3, 1), z - g, d - g * 2, { wear: 0.45, seed: s * 3, tone: tint(s, 1.14, 0.01), dust: 0.3, foot: 0.4, yaw: (h3(s, 4, 1) - 0.5) * 0.03 });
      x += w;
      s++;
    }
  }
  flat(-half, half, -half, half, y + 0.035);
  // Courses 202 and 203: what stands, along the east side and round the north-east corner.
  const t2 = L[202], t3 = L[203];
  const left = [
    [3.2, 4.6, 2.9, 1.5, t2], [3.0, 4.3, 1.35, 1.3, t2], [3.3, 4.5, 0.0, 1.2, t2], [1.7, 3.1, 4.2, 1.3, t2], [0.2, 1.6, 4.3, 1.2, t2],
    [3.4, 4.5, 2.8, 1.3, t3, t2], [3.2, 4.3, 1.25, 1.0, t3, t2], [2.0, 3.0, 4.1, 1.0, t3, t2], [-4.4, -3.2, 3.6, 1.1, t2], [-4.2, -3.1, -3.0, 1.0, t2 - 0.1],
  ];
  left.forEach(([x0, x1, z, deep, to, from], i) => {
    const sd = 2300 + i * 11;
    const yaw = (h3(sd, 5, 1) - 0.5) * 0.25;
    const tone = tint(sd, 1.1, 0.01);
    stone(buf, x0, x1, (from ?? y) - 0.02, to, z, deep, { wear: 0.7, seed: sd, yaw, tone, detail: FINE });
    stone(buf, -x1, -x0, (from ?? y) - 0.02, to - 0.02, -(z - deep), 0.35, { wear: 0.7, seed: sd + 5, yaw, turn: 2, tone, detail: MID });
  });
  // The mast: a pole to the height of the lost apex, three legs meeting it half way.
  const steel = [0.22, 0.21, 0.2];
  const tube = (a, b, r) => {
    const base = buf.count;
    const n = 7;
    const ax = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(...ax);
    const t = ax.map((v) => v / l);
    const p = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let e = [t[1] * p[2] - t[2] * p[1], t[2] * p[0] - t[0] * p[2], t[0] * p[1] - t[1] * p[0]];
    const el = Math.hypot(...e);
    e = e.map((v) => v / el);
    const f = [t[1] * e[2] - t[2] * e[1], t[2] * e[0] - t[0] * e[2], t[0] * e[1] - t[1] * e[0]];
    for (const q of [a, b]) {
      for (let i = 0; i <= n; i++) {
        const c = Math.cos((i / n) * Math.PI * 2), sn = Math.sin((i / n) * Math.PI * 2);
        const nn = [0, 1, 2].map((k) => e[k] * c + f[k] * sn);
        buf.vert(q[0] + nn[0] * r, q[1] + nn[1] * r, q[2] + nn[2] * r, ...nn, i / n, q[1], ...steel, 0);
      }
    }
    for (let i = 0; i < n; i++) {
      const p0 = base + i, p1 = p0 + 1, q0 = p0 + n + 1, q1 = q0 + 1;
      buf.i.push(p0, p1, q1, p0, q1, q0);
    }
  };
  const m = [0, 0];
  const joint = y + 4.9;
  tube([m[0], y, m[1]], [m[0], S.apex, m[1]], 0.045);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const foot = [m[0] + 1.6 * Math.cos(a), y + 0.02, m[1] + 1.6 * Math.sin(a)];
    tube(foot, [m[0], joint, m[1]], 0.035);
  }
}
