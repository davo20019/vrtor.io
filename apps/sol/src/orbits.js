// Where everything is on a date: the planets from JPL's approximate elements (good to a small fraction of a
// degree, 1800 to 2050), Pluto, Ceres and the moons from JPL Horizons' elements for 10 December 2026
// (elements.json), our Moon from the main terms of its theory. All in the J2000 ecliptic, AU.
import ELEMENTS_FILE from './elements.json' with { type: 'json' };

const { bodies: ELEMENTS, epoch: EPOCH } = ELEMENTS_FILE;

const RAD = Math.PI / 180;

// a (AU), e, I, L, longitude of perihelion, longitude of node (degrees); then each one's change per century.
// https://ssd.jpl.nasa.gov/planets/approx_pos.html, table 1
const PLANETS = {
  mercury: [[0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  venus: [[0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]],
  earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  mars: [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  jupiter: [[5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
  uranus: [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503], [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
  neptune: [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
};

/** Sidereal periods of the moons (days): their elements drift, their periods hardly do. */
export const PERIODS = { moon: 27.321661, io: 1.769137786, europa: 3.551181041, ganymede: 7.15455296, callisto: 16.6890184, enceladus: 1.370218, titan: 15.945421, triton: 5.876854, charon: 6.38723 };

export const julian = (date) => date.getTime() / 86400000 + 2440587.5;
export const fromJulian = (jd) => new Date((jd - 2440587.5) * 86400000);

function kepler(M, e) {
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 12; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return E;
}

/** Ecliptic [x, y, z] from elements (angles in degrees) at mean anomaly M (degrees), or at eccentric anomaly E (radians). */
function place(a, e, I, node, peri, M, E = kepler((((M % 360) + 540) % 360 - 180) * RAD, e)) {
  const px = a * (Math.cos(E) - e), py = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(peri * RAD), sw = Math.sin(peri * RAD), cn = Math.cos(node * RAD), sn = Math.sin(node * RAD), ci = Math.cos(I * RAD), si = Math.sin(I * RAD);
  return [
    (cw * cn - sw * sn * ci) * px + (-sw * cn - cw * sn * ci) * py,
    (cw * sn + sw * cn * ci) * px + (-sw * sn + cw * cn * ci) * py,
    sw * si * px + cw * si * py,
  ];
}

function planetElements(id, jd) {
  const T = (jd - 2451545) / 36525;
  const [a, e, I, L, lp, node] = PLANETS[id][0].map((v, i) => v + PLANETS[id][1][i] * T);
  return { a, e, i: I, node, peri: lp - node, M: L - lp };
}

/** A planet's or dwarf planet's place round the Sun: ecliptic [x, y, z], AU. */
export function helio(id, jd) {
  if (PLANETS[id]) {
    const o = planetElements(id, jd);
    return place(o.a, o.e, o.i, o.node, o.peri, o.M);
  }
  const o = ELEMENTS[id];
  return place(o.a, o.e, o.i, o.node, o.peri, o.M + o.n * (jd - EPOCH));
}

/** The whole orbit, `n` points round it. */
export function orbitPath(id, jd, n = 180) {
  const o = PLANETS[id] ? planetElements(id, jd) : ELEMENTS[id];
  return Array.from({ length: n + 1 }, (_, k) => place(o.a, o.e, o.i, o.node, o.peri, 0, (k / n) * 2 * Math.PI));
}

/** A moon's place round its planet: ecliptic [x, y, z]; only its direction is meant to be exact. */
export function moonAt(id, jd) {
  if (id === 'moon') return luna(jd);
  const o = ELEMENTS[id];
  return place(o.a, o.e, o.i, o.node, o.peri, o.M + (360 / PERIODS[id]) * (jd - EPOCH));
}

/** Our Moon (Meeus, Astronomical Algorithms, ch. 47, the largest terms), turned from the date's equinox to J2000's. */
function luna(jd) {
  const T = (jd - 2451545) / 36525;
  const s = (x) => Math.sin(x * RAD);
  const D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T, m = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T;
  const lon = 218.3164477 + 481267.88123421 * T + 6.288774 * s(m) + 1.274027 * s(2 * D - m) + 0.658314 * s(2 * D) + 0.213618 * s(2 * m) - 0.185116 * s(M) - 0.114332 * s(2 * F) + 0.058793 * s(2 * D - 2 * m) + 0.057066 * s(2 * D - M - m) + 0.053322 * s(2 * D + m) + 0.045758 * s(2 * D - M) - 0.040923 * s(M - m) - 0.03472 * s(D) - 0.030383 * s(M + m) - 1.397 * T;
  const lat = 5.128122 * s(F) + 0.280602 * s(m + F) + 0.277693 * s(m - F) + 0.173237 * s(2 * D - F);
  const r = 0.00257;
  return [r * Math.cos(lat * RAD) * Math.cos(lon * RAD), r * Math.cos(lat * RAD) * Math.sin(lon * RAD), r * Math.sin(lat * RAD)];
}
