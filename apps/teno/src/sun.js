// The sun over Tenochtitlan on 8 November 1519 (Julian; 18 November in today's calendar), by local solar time.
// Declination -19.2° for 18 November (Astronomical Almanac's low-precision formulae; the 1519 difference is a few
// hundredths of a degree). At 19.435° N it rises at about 6:15 at an azimuth of 110°, just north of Iztaccihuatl,
// and clears the Sierra Nevada about half an hour later.
import { Color3 } from '@babylonjs/core';
import { light } from './shade.js';

const LAT = (19.435 * Math.PI) / 180;
const DEC = (-19.2 * Math.PI) / 180;

/** { alt, az } in radians (azimuth from north, clockwise) at local apparent solar time `hours`. */
export function sunAt(hours) {
  const H = ((hours - 12) * 15 * Math.PI) / 180;
  const sinAlt = Math.sin(LAT) * Math.sin(DEC) + Math.cos(LAT) * Math.cos(DEC) * Math.cos(H);
  const alt = Math.asin(sinAlt);
  const az = Math.atan2(-Math.sin(H) * Math.cos(DEC), Math.cos(LAT) * Math.sin(DEC) - Math.sin(LAT) * Math.cos(DEC) * Math.cos(H));
  return { alt, az: (az + 2 * Math.PI) % (2 * Math.PI) };
}

const C = (h) => Color3.FromHexString(h).toLinearSpace();
// Key colours by the sun's height (degrees): a dry-season dawn over the lake, then a clear, hazy morning.
const KEYS = [
  { at: -4, sun: C('#000000'), zenith: C('#16264a'), horizon: C('#6d6e80'), glow: C('#b0583a'), sky: C('#26314c'), ground: C('#141210'), haze: 0.000016 },
  { at: 0, sun: C('#b05828'), zenith: C('#1f3f78'), horizon: C('#a3a0a6'), glow: C('#e88a48'), sky: C('#3a4a68'), ground: C('#2a2018'), haze: 0.000015 },
  { at: 5, sun: C('#ffbe84'), zenith: C('#2a56a0'), horizon: C('#bcbcbe'), glow: C('#f6b27a'), sky: C('#55678a'), ground: C('#4a3a2a'), haze: 0.000014 },
  { at: 15, sun: C('#ffe4c4'), zenith: C('#2f66b4'), horizon: C('#c6ccd2'), glow: C('#f2d8b0'), sky: C('#6c80a4'), ground: C('#5e5040'), haze: 0.000013 },
  { at: 35, sun: C('#fff2de'), zenith: C('#2c62b4'), horizon: C('#c4d0dc'), glow: C('#f6ead6'), sky: C('#7890b4'), ground: C('#66584a'), haze: 0.000012 },
  { at: 60, sun: C('#fff6ea'), zenith: C('#2a5eb0'), horizon: C('#c0cede'), glow: C('#fff6ea'), sky: C('#7c94b8'), ground: C('#6a5c4c'), haze: 0.000012 },
];
const SUN_POWER = 3.2, SKY_POWER = 1.15;

/** Sets the light for local solar time `hours`. */
export function setTime(hours) {
  const { alt, az } = sunAt(hours);
  light.sunDir.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt));
  const deg = (alt * 180) / Math.PI;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].at < deg) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = Math.max(0, Math.min(1, (deg - a.at) / (b.at - a.at)));
  const mix = (k) => Color3.Lerp(a[k], b[k], t);
  // The eye adapts: as the sun climbs, the lit world is brought down against the sky, as a camera would.
  const e = 1 - 0.32 * Math.max(0, Math.min(1, (deg - 8) / 25));
  light.sun.copyFrom(mix('sun').scale(SUN_POWER * e));
  light.zenith.copyFrom(mix('zenith'));
  light.horizon.copyFrom(mix('horizon'));
  light.glow.copyFrom(mix('glow').scale(0.8));
  light.sky.copyFrom(mix('sky').scale(SKY_POWER * e));
  light.ground.copyFrom(mix('ground'));
  light.haze = a.haze + (b.haze - a.haze) * t;
  // Mist over the water after a cold November night, burning off as the sun climbs (inferred).
  light.mist = 0.00007 * Math.max(0, 1 - Math.max(0, deg - 2) / 26);
  return { alt, az };
}

/** "6:40 in the morning" for a time in hours. */
export function clock(hours) {
  const h = Math.floor(hours), m = Math.round((hours - h) * 60);
  return `${h}:${String(m).padStart(2, '0')} in the morning`;
}
