// Where the Sun stands over Everest on 16 May 2026 (Nepal time), and the code the shadow pictures use
// (assets-src/peak/light.py has the same sums).
const D = Math.PI / 180, LAT = 27.98807, LON = 86.92502;

/** At `t` hours Nepal time (5.25 = 5:15 in the morning): the unit vector to the Sun (x east, y up, z north), its height and compass angle in degrees. */
export function sunAt(t) {
  const n = 2461176.5 - 2451545 + (t - 5.75) / 24;
  const L = (280.460 + 0.9856474 * n) % 360, g = ((357.528 + 0.9856003 * n) % 360) * D;
  const lam = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D, eps = (23.439 - 4e-7 * n) * D;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)), dec = Math.asin(Math.sin(eps) * Math.sin(lam));
  const ha = ((280.46061837 + 360.98564736629 * n + LON) % 360) * D - ra, la = LAT * D;
  const el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(ha));
  // the air lifts it a little near the horizon
  const e = el + 0.3 * D * Math.exp(-Math.max(el / D + 1, 0) / 2.5);
  return { dir: [Math.sin(az) * Math.cos(e), Math.sin(e), Math.cos(az) * Math.cos(e)], el: e / D, az: ((az / D) + 360) % 360, pm: t > 11.94 };
}

/** The Sun's height (degrees) as the shadow pictures write it, 0 to 1. */
export const sunCode = (el) => Math.sqrt(Math.min(1, Math.max(0, (el + 4) / 80)));

export function clock(t) {
  const m = Math.round(t * 60), h = Math.floor(m / 60) % 24;
  return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
