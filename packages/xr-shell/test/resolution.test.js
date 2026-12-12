import test from 'node:test';
import assert from 'node:assert/strict';
import { AdaptiveResolution } from '../src/resolution.js';

test('a busy dive can back off from native scale without bouncing back to the missed rate', () => {
  const resolution = new AdaptiveResolution({ allocated: 1.25, start: 1.25, floor: .88, ceiling: 1 });
  const sample = (count, missed) => {
    const period = 1000 / 72;
    for (let i = 0; i < count; i++) resolution.sample(period * (i < missed ? 2 : 1), period);
  };
  assert.equal(resolution.viewportScale, .8);
  sample(240, 0);
  assert.equal(resolution.scale, 1);
  sample(80, 5);
  assert.equal(resolution.scale, .9);
  sample(480, 0);
  assert.equal(resolution.scale, .95);
  sample(80, 5);
  assert.equal(resolution.scale, .88);
  sample(80, 5);
  assert.equal(resolution.scale, .88);
});
