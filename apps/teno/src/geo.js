// Where things are: metres from the centre of the Templo Mayor (19.4350 N, 99.1314 W), x east, z north, y up from
// the Laguna de Mexico's surface. The same projection as assets-src/teno/prepare_terrain.py.
import { Vector3 } from '@babylonjs/core';

export const LAT0 = 19.435, LON0 = -99.1314;
const M_LAT = 110697.0;
const mLon = (lat) => 111412.84 * Math.cos((lat * Math.PI) / 180) - 93.5 * Math.cos((3 * lat * Math.PI) / 180);
export const V = (x, y, z) => new Vector3(x, y, z);

/** [x, z] of a latitude and longitude. */
export function xz(lat, lon) {
  return [(lon - LON0) * mLon(lat), (lat - LAT0) * M_LAT];
}

/**
 * The city's grid, like the Templo Mayor, is turned about 6° clockwise from north: the temple's east-west lines run
 * at an azimuth of 95.6° to 95.9° (Šprajc 2000, measured on the late stages). `grid(u, v)` gives [x, z] for u along
 * the city's "east" and v along its "north".
 */
export const GRID_TURN = (5.75 * Math.PI) / 180;
export function grid(u, v) {
  const c = Math.cos(GRID_TURN), s = Math.sin(GRID_TURN);
  return [u * c + v * s, -u * s + v * c];
}
export function ungrid(x, z) {
  const c = Math.cos(GRID_TURN), s = Math.sin(GRID_TURN);
  return [x * c - z * s, x * s + z * c];
}

/**
 * The way in from Iztapalapa, 8 November 1519. Cortés: the causeway from Iztapalapa passed Mexicaltzinco and
 * Huitzilopochco (Churubusco), "two leagues" to the city; Díaz: from there it "runs so straight to the City of
 * Mexico that it does not seem to me to turn either much or little". North of Huitzilopochco it follows today's
 * Calzada de Tlalpan, San Antonio Abad and Pino Suárez. Xoloc, the fort where the Coyoacan causeway joined, is put at
 * Acachinanco (Viaducto and Tlalpan); some put it further north, at San Antonio Abad. Huitzillan, where Moctezuma
 * met Cortés, is at the Hospital de Jesús (Sahagún, Book 12: "cabe el hospital de la concepción").
 */
export const PLACES = {
  iztapalapa: xz(19.3575, -99.0925),
  mexicaltzinco: xz(19.3585, -99.1235),
  turn: xz(19.3562, -99.141),
  xoloc: xz(19.4, -99.1372),
  edge: xz(19.417, -99.1345),
  huitzillan: xz(19.4291, -99.1327),
  gate: xz(19.4333, -99.1328),
  coyoacan: xz(19.3498, -99.1622),
  tlatelolco: xz(19.4513, -99.1377),
  chapultepec: xz(19.4204, -99.1817),
  tlacopan: xz(19.4592, -99.188),
  tepeyac: xz(19.4846, -99.1176),
  azcapotzalco: xz(19.4847, -99.1844),
  texcoco: xz(19.5136, -98.8825),
  popocatepetl: xz(19.0222, -98.6278),
  iztaccihuatl: xz(19.1786, -98.6419),
  tepetzinco: xz(19.444, -99.087),
  estrella: xz(19.3378, -99.0893),
};

/** The causeway walked, as a line of points from Iztapalapa to the precinct's south gate. */
export const ROUTE = ['iztapalapa', 'mexicaltzinco', 'turn', 'xoloc', 'edge', 'huitzillan', 'gate'].map((k) => PLACES[k]);
/** Where the walk starts: on the causeway just past the turn at Huitzilopochco, the city ahead. */
export const START_S = 5180;

/** Lengths along ROUTE. */
export const ROUTE_S = (() => {
  const s = [0];
  for (let i = 1; i < ROUTE.length; i++) s.push(s[i - 1] + Math.hypot(ROUTE[i][0] - ROUTE[i - 1][0], ROUTE[i][1] - ROUTE[i - 1][1]));
  return s;
})();
export const ROUTE_LENGTH = ROUTE_S[ROUTE_S.length - 1];

/** The point and heading (unit [dx, dz]) at distance s along ROUTE. */
export function along(s) {
  s = Math.max(0, Math.min(ROUTE_LENGTH, s));
  let i = 1;
  while (i < ROUTE_S.length - 1 && ROUTE_S[i] < s) i++;
  const a = ROUTE[i - 1], b = ROUTE[i], L = ROUTE_S[i] - ROUTE_S[i - 1], t = (s - ROUTE_S[i - 1]) / L;
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / L, dz: (b[1] - a[1]) / L, seg: i - 1 };
}

/** Distance along ROUTE of the point nearest [x, z], and how far off it is. */
export function project(x, z) {
  let best = { s: 0, d: Infinity };
  for (let i = 1; i < ROUTE.length; i++) {
    const [ax, az] = ROUTE[i - 1], [bx, bz] = ROUTE[i], L = ROUTE_S[i] - ROUTE_S[i - 1];
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (L * L)));
    const px = ax + (bx - ax) * t, pz = az + (bz - az) * t, d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { s: ROUTE_S[i - 1] + t * L, d };
  }
  return best;
}

/** A small, fast, seeded random number generator (mulberry32). */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Is [x, z] inside polygon `poly` ([[x, z], ...])? */
export function inside(x, z, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/**
 * The island of Tenochtitlan and Tlatelolco, about 13 km². Its edges follow the old shore as today's streets
 * keep it (Fideicomiso del Centro Histórico, 2022): Calzada de la Ronda and the Canal del Norte, Congreso de la
 * Unión, Eje 2 Sur and San Antonio Abad, Bucareli and Avenida de la República. Drawn here with about 200 m of doubt.
 */
export const ISLAND = [
  [19.4575, -99.1485], [19.4592, -99.1405], [19.4585, -99.1300], [19.4555, -99.1225], [19.4500, -99.1178],
  [19.4420, -99.1165], [19.4330, -99.1172], [19.4250, -99.1195], [19.4195, -99.1240], [19.4168, -99.1315],
  [19.4172, -99.1395], [19.4195, -99.1465], [19.4255, -99.1525], [19.4340, -99.1540], [19.4430, -99.1535],
  [19.4510, -99.1520],
].map(([la, lo]) => xz(la, lo));
/** The canal between Tenochtitlan and Tlatelolco (Tezontlalli), today Mosqueta and Héroes de Granaditas. */
export const TLATELOLCO_LINE = xz(19.4435, -99.14)[1];
