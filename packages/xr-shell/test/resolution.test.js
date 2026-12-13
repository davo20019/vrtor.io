import test from 'node:test';
import assert from 'node:assert/strict';
import { AdaptiveResolution, sceneResolution } from '../src/resolution.js';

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

const darwin = { key: 'gal.darwin', start: .8, floor: .72, ceiling: .85 };
const sample = (resolution, n, ms = 14) => {
  for (let i = 0; i < n; i++) resolution.sample(ms, 1000 / 72);
};

test('only sustained results seed the next visit, scoped to place and display rate', () => {
  const data = new Map();
  const storage = () => ({ getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) });
  const load = (profile = darwin, rate = 72) => sceneResolution(1.25, profile, rate, storage);
  const dive = load();
  sample(dive, 80, 28);
  assert.equal(dive.scale, .72);
  sample(dive, 159);
  assert.equal(data.size, 0);
  sample(dive, 1);
  assert.equal(load().scale, .72);
  assert.equal(load({ ...darwin, key: 'gal.tuneles' }).scale, .8);
  assert.equal(load(darwin, 80).scale, .8);
  const next = load();
  sample(next, 240);
  assert.equal(next.scale, .77);
  assert.equal(load().scale, .72);
  sample(next, 160);
  assert.equal(load().scale, .77);
});

test('storage errors and invalid cached scales never prevent adapting', () => {
  for (const storage of [() => { throw new Error('blocked'); }, () => ({ getItem: () => '2' })]) {
    const dive = sceneResolution(1.25, darwin, 72, storage);
    assert.equal(dive.scale, darwin.start);
    sample(dive, 240);
    assert.equal(dive.scale, .85);
  }
});
