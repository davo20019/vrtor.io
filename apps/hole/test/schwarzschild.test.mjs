// The tables the black hole is drawn from, against straight integration of the light's path and textbook values.
import test from 'node:test';
import assert from 'node:assert/strict';
import { B_CRIT, CURVES, M87, NOTHING, SGR_A, beam, curveTable, curveV, deflection, fallTime, hoverRate, inverseTable, look, roots, shadowEdge, step, sweepOf, swept, tideRadius, viewTable } from '../src/schwarzschild.js';

const near = (a, b, tol, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} is not within ${tol} of ${b}`);

/** θ0 by brute force: integrate u'' = -u + 3u²/2 in from infinity until u is reached. */
function sweptByHand(b, u) {
  const h = 1e-4;
  const y = [0, 1 / b];
  let th = 0, last = 0;
  while (y[0] < u && y[1] > 0 && th < 40) {
    last = y[0];
    step(y, h);
    th += h;
  }
  return th - (h * (y[0] - u)) / (y[0] - last || 1);
}

/** Where a ray ends: march the 2D path outward from the eye and return the angle swept, or 'black'. */
function march(r, frame, a) {
  const { b, outward } = look(r, frame, a);
  const u0 = 1 / r;
  const v = Math.sqrt(Math.max(0, 1 / (b * b) - u0 * u0 + u0 ** 3));
  const y = [u0, outward ? -v : v];
  const h = 2e-5;
  for (let phi = 0; phi < 30; phi += h) {
    const was = y[0];
    step(y, h);
    if (y[0] > 1.2 && y[1] > 0) return 'black';
    if (y[0] <= 0) return phi + (h * was) / (was - y[0]);
  }
  return 'black';
}

test('the swept angle matches integration', () => {
  for (const [b, u] of [[0.3, 0.9], [1, 0.5], [2, 0.8], [2.5, 0.66], [2.59, 1.3], [2.6, 0.5], [2.7, 0.4], [3, 0.3], [5, 0.15], [10, 0.08], [30, 0.03]]) {
    near(swept(b, u), sweptByHand(b, u), 2e-6, `b=${b} u=${u}:`);
  }
});

test('the critical impact parameter is √27/2', () => {
  near(B_CRIT, 2.598076, 1e-6);
  assert.equal(roots(B_CRIT - 1e-6).u2, null);
  near(1 / roots(B_CRIT + 1e-6).u2, 1.5, 2e-3, 'turns at the photon sphere:');
});

test('weak bending is 2 rs / b, with the next term 15π/16 (rs/b)²', () => {
  for (const b of [100, 1000]) near(deflection(b), 2 / b + (15 * Math.PI) / 16 / b ** 2, 12 / b ** 3);
});

test('strong bending follows the logarithm: -ln(b/b_c - 1) + ln(216(7 - 4√3)) - π', () => {
  const b = B_CRIT * (1 + 1e-6);
  near(deflection(b), -Math.log(1e-6) + Math.log(216 * (7 - 4 * Math.sqrt(3))) - Math.PI, 1e-4);
});

test("the shadow's size: hovering, sin = √27/2 √(1 - 1/r) / r", () => {
  near(Math.PI - shadowEdge(10, 'hover'), Math.asin((B_CRIT * Math.sqrt(0.9)) / 10), 1e-12);
  near(shadowEdge(1.5, 'hover'), Math.PI / 2, 1e-6, 'half the sky at the photon sphere:');
  near((180 / Math.PI) * (Math.PI - shadowEdge(1, 'fall')), 42.1, 0.05, 'falling through the horizon:');
});

test('falling and hovering at one place agree through special relativity', () => {
  for (const r of [1.2, 1.5, 2, 6, 30]) {
    const beta = 1 / Math.sqrt(r), c = Math.cos(shadowEdge(r, 'fall'));
    near((c + beta) / (1 + beta * c), Math.cos(shadowEdge(r, 'hover')), 1e-9, `r=${r}`);
  }
});

test('what you see in every direction matches marching the ray', () => {
  for (const [r, frame] of [[20, 'hover'], [4, 'hover'], [1.5001, 'hover'], [1.1, 'hover'], [10, 'fall'], [2, 'fall'], [1, 'fall'], [0.4, 'fall']]) {
    const edge = shadowEdge(r, frame);
    for (let a = 0.1; a < 3.1; a += 0.13) {
      if (Math.abs(a - edge) < 1e-3) continue;
      const m = march(r, frame, a), s = sweepOf(r, frame, a);
      if (m === 'black') assert.ok(s < 0 && a > edge, `r=${r} ${frame} a=${a}: black, but S=${s}`);
      else {
        assert.ok(a < edge, `r=${r} ${frame} a=${a}: sky inside the shadow`);
        near(s, m, 2e-4, `r=${r} ${frame} a=${a}:`);
      }
    }
  }
});

test('the view table, read as the shader reads it, is right to a fifth of a headset pixel', () => {
  const n = 640;
  for (const [r, frame] of [[40, 'hover'], [8, 'hover'], [2, 'hover'], [1.2, 'hover'], [1, 'fall'], [0.3, 'fall']]) {
    const t = viewTable(r, frame, n);
    for (let a = 0.02; a < t.edge - 1e-3; a += 0.037) {
      const x = (Math.log(1 + (t.edge - a) / 1e-5) / t.k[0]) * (n - 1);
      const i = Math.min(n - 2, Math.floor(x));
      near(t.data[i] + (t.data[i + 1] - t.data[i]) * (x - i), sweepOf(r, frame, a), 2e-4, `r=${r} a=${a}:`);
    }
  }
});

test('the star table undoes the view table', () => {
  const n = 640, m = 640;
  const t = viewTable(12, 'hover', n);
  const inv = inverseTable(t, n, m);
  for (let j = 5; j < m - 5; j += 50) near(sweepOf(12, 'hover', inv[j]), (2 * Math.PI * j) / (m - 1), 2e-3);
});

test('where rays cross the disk: the curve table against integration', () => {
  const t = curveTable();
  const { width, height, thetaMax } = CURVES;
  const at = (th, b) => {
    const x = (th / thetaMax) * (width - 1), y = curveV(b) * height - 0.5;
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const g = (p, q) => t[q * width + p];
    return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy;
  };
  for (const [th, b] of [[1.5, 4], [1.5, 9], [2.6, 7], [1, 1], [1.4, 2.2], [4.7, 2.8], [4.71, 3], [7.8, 2.602]]) {
    const y = [0, 1 / b];
    const k = Math.round(th / 1e-4);
    for (let i = 0; i < k; i++) step(y, th / k);
    near(at(th, b), y[0], 2e-3, `θ=${th} b=${b}:`);
  }
});

test('beams: caught inside b_c, away outside', () => {
  assert.equal(beam(10, 2.5).end, 'caught');
  assert.equal(beam(10, 2.7).end, 'away');
  assert.equal(beam(10, 8).end, 'away');
});

test('the numbers on the cards', () => {
  near(SGR_A.rs / 1e9, 12.7, 0.05, 'Sgr A* horizon radius, million km:');
  near(SGR_A.crossing, 42.4, 0.1);
  near(fallTime(1) * SGR_A.crossing, 28.2, 0.1, 'horizon to the middle, s:');
  near((fallTime(10) - fallTime(1)) * SGR_A.crossing / 60, 14.4, 0.1, 'ten rs to the horizon, min:');
  near(fallTime(tideRadius(SGR_A)) * SGR_A.crossing, 0.094, 0.005, 'tides to the end, s:');
  near(M87.rs / 1.495978707e11, 128, 1, 'M87* horizon radius, au:');
  near(hoverRate(4 / 3), 0.5, 1e-9);
  assert.equal(NOTHING, -100);
});
