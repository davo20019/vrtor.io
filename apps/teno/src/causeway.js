// The causeways across the lake, Nezahualcoyotl's dike, the fort of Xoloc and the bridges.
//
// Cortés (Second Letter, MacNutt 1908): "This causeway is two lances broad, and so well built that eight horsemen can
// ride abreast"; at the junction with the Coyoacan causeway "another strong fortification, with two towers,
// surrounded by walls, twelve feet high with castellated tops", with "only two gates"; "a wooden bridge, ten paces
// broad, in the very outskirts of the city". Díaz (Maudslay): "eight paces in width", "in the Causeway were many
// bridges at intervals". The widths quoted run from about 7 m to 25 m (Tezozómoc's 15 brazas); 10 m is used here.
// How high it stood over the water, and where each bridge was, nobody wrote down: 1.4 m, and a bridge about every
// 1.2 km, are reconstructions. Built of stakes, stone and packed earth; wooden beams over each gap, which the
// Mexica could lift away.
import { Matrix, Mesh, MeshBuilder, Quaternion, Vector3, VertexData } from '@babylonjs/core';
import { Builder } from './builder.js';
import { solidMaterial } from './shade.js';
import { along, PLACES, ROUTE, ROUTE_S, xz } from './geo.js';

export const TOP = 1.4;           // the causeway's top over the Laguna de Mexico
export const WIDTH = 10;
const BED = -2.2;
/** Gaps in the causeway with a bridge of beams over them: distance along ROUTE and length of the gap. */
export const BRIDGES = (() => {
  const s = [1400, 2600, 4300];
  const t0 = ROUTE_S[2], t1 = ROUTE_S[4];
  for (let k = 1; k <= 5; k++) s.push(t0 + ((t1 - t0) * k) / 6.2);
  return s.map((v) => ({ s: v, gap: 7 })).concat([{ s: ROUTE_S[4] - 30, gap: 11 }]);
})();
const XOLOC_S = ROUTE_S[3];
const CITY_S = ROUTE_S[4];

/** A ribbon of cross-sections along a polyline of [x, z], each section [[offset, y], ...] left to right. */
function sweep(b, pts, section, colours, { from = 0, to = Infinity, step = 6, cuts = [] } = {}) {
  // Resample the line every `step` metres, leaving out the cuts.
  const S = [0];
  for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = Math.min(to, S[S.length - 1]);
  const at = (s) => {
    let i = 1;
    while (i < S.length - 1 && S[i] < s) i++;
    const a = pts[i - 1], c = pts[i], t = (s - S[i - 1]) / (S[i] - S[i - 1]);
    // Heading smoothed over the corner, so the ribbon bends instead of folding.
    const d0 = [c[0] - a[0], c[1] - a[1]], l0 = Math.hypot(...d0);
    let dx = d0[0] / l0, dz = d0[1] / l0;
    const near = 12;
    if (i < pts.length - 1 && S[i] - s < near) {
      const e = pts[i + 1], d1 = [e[0] - c[0], e[1] - c[1]], l1 = Math.hypot(...d1), k = 0.5 * (1 - (S[i] - s) / near);
      dx = dx * (1 - k) + (d1[0] / l1) * k; dz = dz * (1 - k) + (d1[1] / l1) * k;
    } else if (i > 1 && s - S[i - 1] < near) {
      const e = pts[i - 2], d1 = [a[0] - e[0], a[1] - e[1]], l1 = Math.hypot(...d1), k = 0.5 * (1 - (s - S[i - 1]) / near);
      dx = dx * (1 - k) + (d1[0] / l1) * k; dz = dz * (1 - k) + (d1[1] / l1) * k;
    }
    const l = Math.hypot(dx, dz);
    return { x: a[0] + (c[0] - a[0]) * t, z: a[1] + (c[1] - a[1]) * t, dx: dx / l, dz: dz / l };
  };
  const spans = [];
  let s0 = from;
  for (const c of [...cuts].sort((p, q) => p[0] - q[0])) { if (c[0] > s0) spans.push([s0, Math.min(c[0], L)]); s0 = Math.max(s0, c[1]); }
  if (s0 < L) spans.push([s0, L]);
  for (const [a, z] of spans) {
    const n = Math.max(1, Math.ceil((z - a) / step));
    const rows = [];
    for (let k = 0; k <= n; k++) {
      const p = at(a + ((z - a) * k) / n);
      // Right of travel is (dz, -dx).
      rows.push(section.map(([o, y]) => [p.x + p.dz * o, y, p.z - p.dx * o]));
    }
    for (let k = 0; k < n; k++) for (let j = 0; j < section.length - 1; j++) {
      const A = rows[k][j], B = rows[k][j + 1], C = rows[k + 1][j + 1], D = rows[k + 1][j];
      // Left to right across, forward along: counter-clockwise seen from above is A, B, C, D.
      b.poly([A, B, C, D], colours[j], colours.ao?.[j] ?? 1);
    }
    // Ends, where a bridge's gap begins: a stone face.
    for (const [ss, sign] of [[a, -1], [z, 1]]) {
      if ((ss <= from + 0.01 && sign < 0) || (ss >= L - 0.01 && sign > 0)) continue;
      const row = rows[sign < 0 ? 0 : n];
      const face = sign < 0 ? [...row].reverse() : [...row];
      b.poly(face, colours.end ?? colours[0], 0.8);
    }
  }
  return at;
}

export function buildCauseways(scene) {
  const b = new Builder();
  const mat = solidMaterial(scene, 'causeway');
  // Section, left to right: batter of stone into the water, the top of packed earth, the other batter.
  const W = WIDTH / 2;
  const section = [[-W - 1.6, BED], [-W - 0.4, 0.05], [-W, TOP - 0.1], [-W + 0.4, TOP], [W - 0.4, TOP], [W, TOP - 0.1], [W + 0.4, 0.05], [W + 1.6, BED]];
  const colours = ['#5a5348', '#7d7465', '#8f8573', '#a49580', '#8f8573', '#7d7465', '#5a5348'];
  colours.ao = [0.7, 0.85, 0.95, 1, 0.95, 0.85, 0.7];
  colours.end = '#6f675b';
  const cuts = BRIDGES.map(({ s, gap }) => [s - gap / 2, s + gap / 2]);
  sweep(b, ROUTE, section, colours, { cuts });

  // The Coyoacan causeway, joining at Xoloc from the south-west; narrower.
  const xo = PLACES.xoloc, co = PLACES.coyoacan;
  const coy = [[xo[0], xo[1]], [xo[0] - 300, xo[1] - 900], co];
  const s7 = [[-5.1, BED], [-4, 0.05], [-3.5, TOP - 0.15], [3.5, TOP - 0.15], [4, 0.05], [5.1, BED]];
  const c7 = ['#5a5348', '#7d7465', '#a49580', '#7d7465', '#5a5348']; c7.ao = [0.7, 0.85, 1, 0.85, 0.7]; c7.end = '#6f675b';
  sweep(b, coy, s7, c7, { from: 25, step: 20, cuts: [[1500, 1507], [3200, 3207]] });

  // Nezahualcoyotl's dike (1449-50): about 16 km, almost straight from Atzacoalco to Iztapalapa, keeping Texcoco's
  // salt water off the city. Width 3.5 to 20 m in the sources; 8 m here, with stakes along both sides.
  const dike = [xz(19.496, -99.087), xz(19.444, -99.088), xz(19.36, -99.0905)];
  const sd = [[-5.5, BED], [-4.2, 0.0], [-4, 1.1], [4, 1.1], [4.2, 0.0], [5.5, BED]];
  const cd = ['#5a5348', '#6d6455', '#8a7f6c', '#6d6455', '#5a5348']; cd.ao = [0.7, 0.85, 1, 0.85, 0.7]; cd.end = '#6f675b';
  const dikeLen = 15400;
  const gates = [];
  for (let k = 1; k < 7; k++) { const s = (dikeLen * k) / 7; gates.push([s, s + 9]); }
  sweep(b, dike, sd, cd, { step: 40, cuts: gates });

  // The Tlacopan causeway west to the mainland, and the Tepeyac causeway north from Tlatelolco, seen from the temple.
  const west = [xz(19.4365, -99.1528), xz(19.4440, -99.1700), PLACES.tlacopan];
  sweep(b, west, s7, c7, { step: 30, cuts: [[300, 308], [1400, 1408], [2600, 2608]] });
  const north = [xz(19.4585, -99.1335), xz(19.472, -99.126), PLACES.tepeyac];
  sweep(b, north, s7, c7, { step: 30, cuts: [[400, 408], [1500, 1508]] });
  // The aqueduct from Chapultepec's springs: Cortés, "two conduits of masonry each two paces broad, and five feet deep",
  // along a causeway into the city (it met the Tlacopan causeway; its line here is a reconstruction).
  const aq = [PLACES.chapultepec, xz(19.4310, -99.1640), xz(19.4372, -99.1560)];
  const sa = [[-4.2, BED], [-3.2, 0.0], [-3, 1.2], [-2.9, 2.6], [-0.2, 2.6], [-0.2, 2.0], [0.2, 2.0], [0.2, 2.6], [2.9, 2.6], [3, 1.2], [3.2, 0.0], [4.2, BED]];
  const ca = ['#5a5348', '#6d6455', '#9b9282', '#c9c0ae', '#7c8a86', '#c9c0ae', '#7c8a86', '#c9c0ae', '#9b9282', '#6d6455', '#5a5348'];
  ca.ao = [0.7, 0.8, 0.9, 1, 0.7, 1, 0.7, 1, 0.9, 0.8, 0.7]; ca.end = '#6f675b';
  sweep(b, aq, sa, ca, { step: 30 });

  bridges(b);
  const fort = xoloc(b);
  const mesh = b.build(scene, 'causeways', mat);
  const stakes = palisade(scene);
  return { mesh, stakes, fort, walk: walkRibbon(scene) };
}

/** Each gap's bridge: beams laid side by side across it on two sills, with a little room under for canoes. */
function bridges(b) {
  for (const { s, gap } of BRIDGES) {
    const p = along(s), yaw = Math.atan2(p.dx, p.dz);
    b.push(p.x, 0, p.z, yaw);
    const L = gap + 1.6;
    // Sills on the stone ends.
    for (const z of [-gap / 2 - 0.4, gap / 2 + 0.4]) b.box(0, z, TOP - 0.25, TOP, WIDTH - 0.4, 0.6, '#5d4630', { ao: [0.6, 0.9] });
    // Beams, 30 cm wide, laid with small gaps: they can be lifted away one by one.
    const n = Math.floor((WIDTH - 0.8) / 0.33);
    for (let k = 0; k < n; k++) {
      const x = -WIDTH / 2 + 0.4 + 0.165 + k * 0.33, h = 0.22 + ((k * 7919) % 5) * 0.012;
      b.box(x, 0, TOP - 0.02, TOP - 0.02 + h * 0.5, 0.3, L, k % 3 ? '#6e5539' : '#7a6044', { ao: [0.6, 1] });
    }
    // Stone faces of the abutments run down into the water (the sweep's ends); posts at the corners.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cylinder(sx * (WIDTH / 2 - 0.2), sz * (gap / 2 + 0.3), -1, TOP + 0.6, 0.16, 0.14, 7, '#4c3a28');
    b.pop();
  }
}

/** Xoloc: walls twelve feet (3.4 m) high with merlons round the junction, two gates, and two tower-shrines. */
function xoloc(b) {
  const p = along(XOLOC_S + 20), yaw = Math.atan2(p.dx, p.dz);
  b.push(p.x, TOP, p.z, yaw);
  const WALL = '#ddd5c4', BASE = '#a89c88', W2 = 15, L2 = 26, H = 3.4, T = 1.1;
  // Walls along both sides, and across the ends with a gate 5 m wide in each.
  b.box(-W2, 0, -0.6, H, T, 2 * L2, WALL, { ao: [0.7, 1] });
  b.box(W2, 0, -0.6, H, T, 2 * L2, WALL, { ao: [0.7, 1] });
  for (const z of [-L2, L2]) for (const sx of [-1, 1]) b.box(sx * (W2 + 2.5) / 2, z, -0.6, H, W2 - 2.5, T, WALL, { ao: [0.7, 1] });
  // Merlons along the tops.
  for (let z = -L2 + 0.8; z < L2; z += 1.6) for (const x of [-W2, W2]) b.box(x, z, H, H + 0.6, T, 0.8, WALL, { ao: [0.9, 1] });
  for (const z of [-L2, L2]) for (let x = -W2 + 0.8; x < W2; x += 1.6) if (Math.abs(x) > 3) b.box(x, z, H, H + 0.6, 0.8, T, WALL, { ao: [0.9, 1] });
  // The ground inside widens the causeway to the walls.
  b.box(0, 0, -1.2, 0.02, 2 * W2, 2 * L2, '#a49580', { ao: [0.8, 1], faces: [0, 0, 0, 0] });
  for (const sx of [-1, 1]) b.box(sx * (W2 - WIDTH / 2) / 2 + sx * WIDTH / 4, 0, -TOP - 2, -0.02, W2 - WIDTH / 2 + 2, 2 * L2 + 2, '#5a5348', { ao: [0.6, 0.9], noTop: true });
  // Two tower-shrines ("some buildings like towers, which are their oratories"), one each side, facing the road.
  for (const sx of [-1, 1]) temple(b, sx * 9.5, 8, 7, 6, -sx * Math.PI / 2);
  b.pop();
  return { x: p.x, z: p.z, yaw };
}

/** A small stepped temple with a shrine on top, base w x w, `tiers` high, facing local +z turned by yaw. Exported for the city. */
export function temple(b, x, z, w, tiers, yaw = 0, { stucco = '#e6dfd0', shrine = '#e9e2d4', band = '#8c3a2c', h = 1.25 } = {}) {
  b.push(x, 0, z, yaw);
  let s = w;
  for (let k = 0; k < tiers; k++) {
    b.tier(0, 0, k * h, (k + 1) * h, s, s, s - 0.5, s - 0.5, stucco, { ao: [0.75 + k * 0.03, 0.95] });
    s -= w * 0.11;
  }
  const top = tiers * h;
  // A stair up the front (+z), the alfardas beside it.
  const run = Math.min(top * 0.9, w * 0.55), sw = w * 0.32;
  b.stairs(0, w / 2 - run / 2 + 0.3, 0, top, sw, run, Math.max(4, Math.round(top / 0.3)), '#d8d0bf', { riser: '#c9c0ae' });
  // The shrine: walls, a band of paint, a flat roof and a crest.
  const sz = s * 0.7;
  b.box(0, -s * 0.12, top, top + 2.4, sz, sz * 0.8, shrine, { ao: [0.7, 1], front: '#ccc3b2' });
  b.box(0, -s * 0.12 + sz * 0.4 + 0.01, top + 0.1, top + 1.9, sz * 0.35, 0.05, '#2a2420', { ao: [0.4, 0.5], noTop: true, faces: [0, 0, 1, 0] });
  b.box(0, -s * 0.12, top + 2.4, top + 2.9, sz + 0.3, sz * 0.8 + 0.3, band, { ao: [0.8, 1] });
  for (let k = 0; k < 4; k++) b.box(-sz / 2 + sz * (k + 0.5) / 4, -s * 0.12 + sz * 0.4, top + 2.9, top + 3.6, sz / 6, 0.3, '#e9e2d4', { ao: [0.9, 1] });
  b.pop();
  return top;
}

/** Stakes along the causeway's sides where you are: a few hundred, moved along as you walk. */
function palisade(scene) {
  const base = MeshBuilder.CreateCylinder('stake', { height: 2.4, diameterTop: 0.13, diameterBottom: 0.16, tessellation: 5 }, scene);
  const cols = [];
  const pos = base.getVerticesData('position');
  for (let k = 0; k < pos.length / 3; k++) { const top = pos[k * 3 + 1] > 0; cols.push(...(top ? [0.18, 0.13, 0.09, 1] : [0.08, 0.07, 0.05, 0.6])); }
  base.setVerticesData('color', cols, false, 4);
  base.material = solidMaterial(scene, 'stakes', { instanced: true });
  base.isPickable = false; base.renderingGroupId = 1;
  const N = 900, buf = new Float32Array(N * 16), tint = new Float32Array(N * 4).fill(1);
  base.thinInstanceSetBuffer('matrix', buf, 16, false);
  base.thinInstanceSetBuffer('tint', tint, 4, true);
  let last = -1e9;
  const m = new Matrix(), q = new Quaternion(), sc = new Vector3(), t = new Vector3();
  return {
    mesh: base,
    /** Lays the stakes round distance `s` along the causeway. */
    update(s) {
      if (Math.abs(s - last) < 25) return;
      last = s;
      let k = 0;
      for (let d = -110; d < 110 && k < N; d += 0.5) {
        const ss = s + d;
        if (ss < 0 || ss > CITY_S) continue;
        if (BRIDGES.some((br) => Math.abs(ss - br.s) < br.gap / 2 + 0.3)) continue;
        const p = along(ss);
        for (const side of [-1, 1]) {
          if (k >= N) break;
          const j = Math.sin(ss * 12.9898 + side * 78.233) * 43758.5453, r = j - Math.floor(j);
          const o = side * (WIDTH / 2 + 0.55 + r * 0.15);
          sc.set(1, 0.85 + r * 0.3, 1);
          q.copyFrom(Quaternion.RotationYawPitchRoll(r * 6, (r - 0.5) * 0.08, side * 0.05));
          t.set(p.x + p.dz * o, -0.75 + r * 0.25, p.z - p.dx * o);
          Matrix.ComposeToRef(sc, q, t, m);
          m.copyToArray(buf, k * 16);
          k++;
        }
      }
      for (; k < N; k++) { Matrix.ScalingToRef(0, 0, 0, m); m.copyToArray(buf, k * 16); }
      base.thinInstanceBufferUpdated('matrix');
      base.thinInstanceRefreshBoundingInfo(false);
    },
  };
}

/** The surface you walk on along the causeway and over its bridges: an invisible ribbon. */
function walkRibbon(scene) {
  const pos = [], ind = [];
  const step = 8, W = WIDTH / 2 - 0.3, END = ROUTE_S[ROUTE_S.length - 1];
  const n = Math.ceil(END / step);
  for (let k = 0; k <= n; k++) {
    const p = along((END * k) / n);
    pos.push(p.x - p.dz * W, TOP, p.z + p.dx * W, p.x + p.dz * W, TOP, p.z - p.dx * W);
    if (k) { const a = 2 * (k - 1); ind.push(a, a + 2, a + 3, a, a + 3, a + 1); }
  }
  const m = new Mesh('walk-causeway', scene), vd = new VertexData();
  Object.assign(vd, { positions: pos, indices: ind }); vd.applyToMesh(m);
  m.isVisible = false; m.isPickable = true; m.freezeWorldMatrix();
  return m;
}
