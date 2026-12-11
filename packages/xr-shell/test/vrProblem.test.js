// What the page says when VR won't start. Run: npm test -w @vrtor/xr-shell
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { vrProblem } from '../src/vrProblem.js';

const named = (name) => Object.assign(new Error('x'), { name });

test('a headset that refuses the session is told to try again, then restart', () => {
  for (const name of ['NotSupportedError', 'InvalidStateError']) assert.match(vrProblem(named(name), { headset: true }).body, /Enter VR again.*restart the headset/);
});

test('a computer is asked about its headset, not told to restart one', () => {
  const { body } = vrProblem(named('NotSupportedError'));
  assert.match(body, /on and connected/);
  assert.doesNotMatch(body, /restart/i);
});

test('a permission turned down says to allow it', () => {
  for (const name of ['NotAllowedError', 'SecurityError']) assert.match(vrProblem(named(name), { headset: true }).body, /Allow/);
});

test('anything else still says something', () => {
  for (const e of [undefined, null, 'x', new Error('x')]) assert.ok(vrProblem(e, { headset: true }).title);
});
