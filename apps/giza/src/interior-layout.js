// Where things are inside the pyramid, worked out from survey.js: the passages' lines, the lamps, the spaces and the
// places to stand. Shared by the page (interior.js) and by the builder that makes the stone (assets-src/giza/interior),
// so the two always agree. No drawing here.
import { add, len, mul, norm, sub } from './geom.js';
import { ANTE, ENTRANCE, GALLERY, KING, PASSAGES, PIT, PLUGS, QUEEN, RELIEVING, TUNNEL, casingHalf, coreRecess } from './survey.js';

const IN = 0.0254;
const UP = [0, 1, 0];

/** The z of the core's face at height y and x along the north face. */
export function coreFaceZ(y, x) {
  const h = casingHalf(y);
  return h - coreRecess(y, x, h);
}

/** A sloping passage's line: along it (dir), across it to the right going from a to b (side), square to its floor (perp). */
function line(a, b) {
  const d = sub(b, a);
  const L = len(d), dir = norm(d), hd = norm([dir[0], 0, dir[2]]);
  const side = [-hd[2], 0, hd[0]];
  const cos = Math.hypot(dir[0], dir[2]), sin = dir[1];
  const perp = [-hd[0] * sin, cos, -hd[2] * sin];
  return { a, b, L, dir, side, perp, cos, sin, P: (s, t, v) => add(add(add(a, mul(dir, s)), mul(side, t)), mul(UP, v)) };
}

export const gallery = line(GALLERY.a, GALLERY.b);
gallery.sStep = (GALLERY.a[2] - GALLERY.step.z) / -gallery.dir[2];
// Where the gallery's floor rises clear of the Queen's passage roof and its 0.5 m of slab (spec.md).
gallery.gap = (PASSAGES.queens.roof + 0.5 - GALLERY.a[1]) / gallery.dir[1];
gallery.lap = GALLERY.overhang / GALLERY.laps;
gallery.lapH = (GALLERY.height - GALLERY.wall) / GALLERY.laps;

export const descending = line(PASSAGES.descending.a, PASSAGES.descending.b);
descending.from = (PASSAGES.descending.a[2] - ENTRANCE.mouth) / -descending.dir[2];
export const ascending = line(PASSAGES.ascending.a, PASSAGES.ascending.b);
export const lower = line(PASSAGES.lower.a, PASSAGES.lower.b);
export const deadEnd = line(PASSAGES.deadEnd.a, PASSAGES.deadEnd.b);

/**
 * Al-Ma'mun's tunnel: in from its mouth, 27 m south, east to the descending passage, and the cavity that climbs past
 * the plugs' west side into the ascending passage (refs/entrance.md). Just above the plugs the ascending passage is
 * hacked out round for some metres (photographs): `hacked` is that stretch, along the passage.
 */
export const tunnel = (() => {
  const F = TUNNEL.floor;
  const mouth = coreFaceZ(F + 1, TUNNEL.x) + 0.4;
  const zIn = mouth - TUNNEL.length;
  const sDesc = (PASSAGES.descending.a[2] - zIn) / -descending.dir[2];
  const at = descending.P(sDesc, 0, 0);
  const breakIn = PLUGS.to + 0.25;
  const target = ascending.P(breakIn + 1.0, -0.35, 0);
  return {
    mouth, zIn, sDesc, breakIn,
    main: [[TUNNEL.x, F, mouth], [TUNNEL.x, F, zIn], [at[0] - 0.5, Math.max(F, at[1]), zIn - 0.2]],
    cavity: [[TUNNEL.x + 4.4, F, zIn - 0.4], [5.1, F + 0.1, 74.8], [5.35, target[1] - 0.75, 71.6], [target[0] - 0.9, target[1] - 0.1, target[2] + 0.35], target],
    hacked: [breakIn - 0.1, 13.5],
  };
})();

/** The antechamber's parts, from its north end, in inches: Petrie's lengths; the slots' spacing estimated (refs/interior.md). */
export const ante = {
  x: ANTE.x, y: ANTE.floor, zN: ANTE.north, zS: ANTE.south,
  half: 20.6 * IN, // between the wainscots' pilasters
  slot: 24.3 * IN, // in the slots (the leaf's grooves are 48.6 in apart)
  full: ANTE.width / 2, // above the wainscots
  leaf: [21.0 * IN, 36.7 * IN],
  slots: [[42.0 * IN, 63.6 * IN], [68.3 * IN, 89.9 * IN], [94.6 * IN, 116.2 * IN]],
  wainscotE: 103.1 * IN, wainscotW: 111.8 * IN,
};

// ---------------------------------------------------------------- lamps

// The visitors' lamps of today: warm white, low down. `aim` is the way each throws its light (a floodlight lying on the
// ramp throws it up the wall), `power` its strength, `kind` the fitting drawn for it.
const WARM = [1, 0.83, 0.62];
const POWER = 5;
export const lamps = [];
const lamp = (p, power, aim, kind = 'flood', axis = [0, 0, 1], color = WARM) => lamps.push({ p, power: power * POWER, aim, kind, axis, color });

// Along the gallery's ramps, against the walls, on alternate sides (photographs).
for (let s = 4.6, k = 0; s < gallery.sStep - 1; s += 4.2, k++) {
  const sgn = k % 2 ? 1 : -1;
  lamp(gallery.P(s, sgn * (GALLERY.width / 2 - 0.2), GALLERY.ramp + 0.1), 4.0, norm([sgn * 0.75, 0.65, 0]), 'flood', gallery.dir);
}
lamp([GALLERY.b[0] + 0.86, GALLERY.step.top + 0.1, -1.2], 1.2, norm([0.5, 0.7, -0.5]), 'flood', [0, 0, 1]);
// The ascending passage: low on the east side of the steps.
for (let s = 10; s < ascending.L - 2; s += 7.4) lamp(ascending.P(s, 0.43, 0.12), 0.75, norm([0.3, 0.95, 0]), 'small', ascending.dir);
// The tunnel: tucked into ledges of its walls, and one behind the pillar where it turns.
for (const [x, z, y] of [[0.78, tunnel.mouth - 5, 0.35], [-0.78, tunnel.mouth - 12, 0.35], [0.78, tunnel.mouth - 19, 0.35]]) lamp([x, TUNNEL.floor + y, z], 0.8, norm([-Math.sign(x) * 0.25, 0.95, 0]), 'small');
lamp([1.2, TUNNEL.floor + 0.3, tunnel.zIn - 0.75], 1.1, norm([0, 0.9, 0.3]), 'small');
lamp([3.4, TUNNEL.floor + 0.5, tunnel.zIn + 0.55], 0.8, norm([0, 0.9, -0.3]), 'small');
lamp([5.6, TUNNEL.floor + 0.25, 77.2], 0.8, norm([-0.2, 0.95, 0]), 'small');
lamp([5.0, 7.4, 71.3], 0.6, norm([0.1, 0.95, 0]), 'small');
// The descending passage.
for (let s = descending.from + 5; s < descending.L - 3; s += 11) lamp(descending.P(s, -0.42, 0.14), 1.3, norm([-0.2, 0.95, 0]), 'small', descending.dir);
// The horizontal passage and the Queen's Chamber.
for (const z of [34, 26, 18, 10, 5]) lamp([PASSAGES.queens.a[0] + 0.45, (z > 8.2 ? 21.75 : 21.21) + 0.12, z], 0.6, norm([-0.2, 0.95, 0]), 'small');
lamp([QUEEN.west + 0.45, QUEEN.footing + 0.14, QUEEN.south + 0.4], 1.6, norm([0.25, 0.9, 0.3]), 'flood', [1, 0, 0]);
lamp([QUEEN.east - 0.9, QUEEN.footing + 0.14, QUEEN.north - 0.35], 1.3, norm([0.1, 0.9, -0.4]), 'flood', [1, 0, 0]);
// The antechamber and the King's Chamber: battens lying on the floor along the walls.
lamp([ante.x - 0.3, ante.y + 0.12, ante.zN - 0.2], 0.5, norm([0, 1, 0]), 'small');
lamp([ante.x + 0.4, ante.y + 0.12, ante.zS + 0.35], 0.55, norm([0, 1, 0]), 'small');
lamp([KING.east - 2.0, KING.floor + 0.12, KING.south + 0.22], 9.7, norm([0, 0.8, -0.6]), 'batten', [1, 0, 0]);
lamp([KING.west + 2.6, KING.floor + 0.12, KING.south + 0.22], 8.4, norm([0, 0.8, -0.6]), 'batten', [1, 0, 0]);
lamp([KING.west + 0.22, KING.floor + 0.12, -11.0], 10.4, norm([-0.6, 0.8, 0]), 'batten', [0, 0, 1]);
lamp([KING.west + 4.2, KING.floor + 0.12, KING.north - 0.22], 9.0, norm([0, 0.8, 0.6]), 'batten', [1, 0, 0]);
lamp([KING.east - 0.22, KING.floor + 0.12, -12.0], 7.2, norm([0.6, 0.8, 0]), 'batten', [0, 0, 1]);
// The subterranean chamber.
lamp([PIT.east - 0.5, PIT.floor + 0.3, PIT.south + 0.6], 2.2, norm([-0.55, 0.75, 0.3]), 'flood', [0, 0, 1]);
lamp([2.2, PIT.floor + 0.35, PIT.north - 0.5], 2.0, norm([-0.5, 0.8, -0.2]), 'flood', [1, 0, 0]);
lamp([-2.6, PIT.roof - 1.9, -4.4], 0.9, norm([-0.6, 0.75, 0]), 'small');
// The places closed to visitors, lit as a surveyor's lamp would.
const CAMP = RELIEVING.chambers[4], DAV = RELIEVING.chambers[0];
lamp([RELIEVING.east - 1.0, CAMP.floor + 0.35, RELIEVING.z + 2.1], 3.2, norm([-0.5, 0.85, -0.2]), 'small');
lamp([RELIEVING.east - CAMP.length + 1.4, CAMP.floor + 0.35, RELIEVING.z + 1.8], 3.0, norm([0.4, 0.85, -0.3]), 'small');
lamp([RELIEVING.east - 2.2, DAV.floor + 0.45, RELIEVING.z + 1.5], 4, norm([-0.5, 0.8, 0]), 'small');
const nfcZ = ENTRANCE.chevron.face - ENTRANCE.nfc.behind;
lamp([ENTRANCE.x - 0.8, ENTRANCE.nfc.floor + 0.14, nfcZ - 2.4], 0.6, norm([0.3, 0.95, 0]), 'small');
lamp([ENTRANCE.x + 0.8, ENTRANCE.nfc.floor + 0.14, nfcZ - 6.8], 0.6, norm([-0.3, 0.95, 0]), 'small');
export const nfc = { x: ENTRANCE.x, y: ENTRANCE.nfc.floor, zN: nfcZ, zS: nfcZ - ENTRANCE.nfc.length, half: ENTRANCE.nfc.width / 2, height: ENTRANCE.nfc.height };

// ---------------------------------------------------------------- the spaces, and which are too low to stand in

/** A box ({ box }) or a sloping passage ({ a, b, w, h }) for each space. `closed`: not open to visitors today. */
export const spaces = [];
/** The passages too low to stand in: their floor's line, width and height. */
export const low = [];
{
  const along = (name, ln, w, h, from, to, stoop = true) => {
    const s = { name, a: ln.P(from, 0, 0), b: ln.P(to, 0, 0), w, h: h / ln.cos };
    spaces.push(s);
    if (stoop) low.push({ a: s.a, b: s.b, w, h: s.h });
  };
  const box = (name, x0, y0, z0, x1, y1, z1, closed) => spaces.push({ name, box: [x0, y0, z0, x1, y1, z1], ...(closed ? { closed } : {}) });
  const P = PASSAGES, Q = QUEEN, K = KING;
  along('descending', descending, P.descending.width, P.descending.height, descending.from, descending.L);
  along('lower', lower, P.lower.width, P.lower.height, 0, lower.L);
  along('dead end', deadEnd, P.deadEnd.width, P.deadEnd.height, 0, deadEnd.L);
  along('ascending', ascending, P.ascending.width, P.ascending.height, tunnel.hacked[1], ascending.L);
  along('ascending', ascending, P.ascending.width + 0.3, 1.75, tunnel.breakIn, tunnel.hacked[1], false);
  for (const path of [tunnel.main, tunnel.cavity]) for (let i = 0; i < path.length - 1; i++) spaces.push({ name: "Al-Ma'mun's tunnel", a: path[i], b: path[i + 1], w: TUNNEL.width, h: TUNNEL.height });
  box('subterranean chamber', PIT.west, PIT.floor, PIT.south, PIT.east, PIT.roof, PIT.north);
  spaces.push({ name: 'Grand Gallery', a: gallery.a, b: gallery.b, w: GALLERY.width, h: GALLERY.height });
  const qp = P.queens, qx = qp.a[0], zGap = gallery.P(gallery.gap, 0, 0)[2];
  box("queen's passage", qx - qp.width / 2, qp.step.floor, Q.north, qx + qp.width / 2, qp.roof, qp.a[2]);
  // From a step before its roof, so you are stooping when you reach it.
  low.push({ a: [qx, qp.a[1], zGap + 1.2], b: [qx, qp.a[1], qp.step.z], w: qp.width, h: qp.roof - qp.a[1] });
  box("queen's chamber", Q.west, Q.footing, Q.south, Q.east, Q.footing + Q.ridge, Q.north);
  const pw = ANTE.passage.width, ph = ANTE.passage.height;
  for (const [zA, zB] of [[GALLERY.b[2], ANTE.north], [ANTE.south, K.north]]) {
    box('low passage', ANTE.x - pw / 2, ANTE.floor, zB, ANTE.x + pw / 2, ANTE.floor + ph, zA);
    low.push({ a: [ANTE.x, ANTE.floor, zA], b: [ANTE.x, ANTE.floor, zB], w: pw, h: ph });
  }
  low.push({ a: [ANTE.x, ANTE.floor, ante.zN - ante.leaf[0] + 0.1], b: [ANTE.x, ANTE.floor, ante.zN - ante.leaf[1] - 0.1], w: ANTE.width, h: ph });
  box('antechamber', ANTE.x - ante.half, ANTE.floor, ANTE.south, ANTE.x + ante.half, ANTE.floor + ANTE.height, ANTE.north);
  box("King's Chamber", K.west, K.floor, K.south, K.east, K.ceiling, K.north);
  const c = K.coffer;
  box('coffer', K.west + c.fromWest, K.floor, K.north - c.fromNorth - c.length, K.west + c.fromWest + c.width, K.floor + c.height, K.north - c.fromNorth);
  // Closed today: the lowest and the highest of the relieving chambers, and the North Face Corridor.
  const R = RELIEVING;
  for (const ch of [R.chambers[0], R.chambers[4]]) box(`${ch.name} chamber`, R.east - ch.length, ch.floor - 0.4, R.z - ch.width / 2, R.east, ch.apex ?? ch.ceiling, R.z + ch.width / 2, true);
  const dv = R.chambers[0];
  low.push({ a: [R.east - dv.length, dv.floor, R.z], b: [R.east, dv.floor, R.z], w: dv.width, h: dv.ceiling - dv.floor });
  box('North Face Corridor', nfc.x - nfc.half, nfc.y, nfc.zS, nfc.x + nfc.half, nfc.y + nfc.height, nfc.zN, true);
}
