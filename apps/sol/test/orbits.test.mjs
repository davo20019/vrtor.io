// The positions against JPL Horizons (horizons.json, fetched by assets-src/sol/fetch_elements.py).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import CHECK from './horizons.json' with { type: 'json' };
import { helio, moonAt } from '../src/orbits.js';

const angle = (a, b) => (Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b))) * 180) / Math.PI;
// Degrees allowed: the planets any date, Pluto and Ceres (fixed elements) and Jupiter's moons near the elements' date.
const LIMIT = { pluto: 1.5, ceres: 4 };
for (const [date, { jd, sun, earth, jupiter }] of Object.entries(CHECK)) {
  test(`places on ${date}`, () => {
    for (const [id, v] of Object.entries(sun)) {
      const off = angle(helio(id, jd), v);
      console.log(date, id, off.toFixed(3));
      assert.ok(off < (LIMIT[id] ?? 0.15), `${id} is ${off.toFixed(2)} degrees off`);
    }
    const moon = angle(moonAt('moon', jd), earth.moon);
    console.log(date, 'moon', moon.toFixed(3));
    assert.ok(moon < 0.5, `moon ${moon}`);
    for (const [id, v] of Object.entries(jupiter)) {
      const off = angle(moonAt(id, jd), v);
      console.log(date, id, off.toFixed(3));
      if (date === '2026-12-10') assert.ok(off < 0.5, `${id} ${off}`);
    }
  });
}
