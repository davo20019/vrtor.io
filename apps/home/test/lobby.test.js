import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rows } from '../public/lobby/layout.js';
import { PAGES } from '../src/pages/index.js';

test('the lobby lays out the entire catalog on one surface', () => {
  const count = Object.keys(PAGES).length;
  for (const aspect of [0.45, 1, 1.78, 2.4]) {
    for (const xr of [true, false]) {
      const sizes = rows(count, aspect, xr);
      assert.equal(
        sizes.reduce((a, b) => a + b, 0),
        count,
      );
      assert.ok(sizes.every((n) => n > 0));
      assert.ok(Math.abs(sizes[0] - sizes.at(-1)) <= 1);
      if (xr) assert.ok(Math.max(...sizes) <= 9);
    }
  }
});
