// Sitting and lying down: where the head ends up. Run: npm test -w @vrtor/xr-shell
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guess, liftFor, pitchOf, posture, yawOf } from '../src/posture.js';

const about = (x, y, z, deg) => {
  const a = (deg * Math.PI) / 360;
  return { x: x * Math.sin(a), y: y * Math.sin(a), z: z * Math.sin(a), w: Math.cos(a) };
};
const times = (a, b) => ({
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
});
const at = (y, orientation = about(0, 1, 0, 0)) => ({ position: { x: 0.3, y, z: -0.2 }, orientation });
const deg = (r) => (r * 180) / Math.PI;
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what ?? ''} ${a} ${b}`);

test('which way a head faces, however far up or down it looks', () => {
  for (const yaw of [-120, 0, 30, 90]) for (const pitch of [-90, -40, 0, 60, 90]) {
    const q = times(about(0, 1, 0, yaw), about(1, 0, 0, pitch));
    near(deg(yawOf(q)), yaw, `yaw, looking up ${pitch}`);
    assert.ok(Math.abs(deg(pitchOf(q)) - pitch) < 1e-4);
  }
});

test('sitting raises the eyes to 1.6 m, and never lowers them', () => {
  near(liftFor('sitting', 1.15), 0.45);
  near(liftFor('lying', 0.6), 1);
  near(liftFor('sitting', 1.75), 0);
  near(liftFor('standing', 1.15), 0);
  const now = { position: { x: 5, y: 3.15, z: 7 }, orientation: about(0, 1, 0, 80) };
  const { base, scene } = posture('sitting', at(1.15), now, { lift: 0.45, raise: 0.45 });
  near(base.position.y, 1.6);
  near(scene.position.y, 3.6);
  near(scene.position.x, 5);
  near(deg(yawOf(scene.orientation)), 80);
});

test('lying back, the ceiling becomes straight ahead and level, the same way round', () => {
  const up = times(about(0, 1, 0, 20), about(1, 0, 0, 85));
  const inScene = times(about(0, 1, 0, 130), about(1, 0, 0, 85));
  const { scene } = posture('lying', at(0.6, up), { position: { x: 0, y: 0.6, z: 0 }, orientation: inScene }, { lift: 1, raise: 1 });
  near(deg(pitchOf(scene.orientation)), 0);
  near(deg(yawOf(scene.orientation)), 130);
  near(scene.position.y, 1.6);
});

test('standing up again puts the place level', () => {
  // Tipped: the head is really level, but the scene shows it looking down.
  const now = { position: { x: 0, y: 1.6, z: 0 }, orientation: times(about(0, 1, 0, 130), about(1, 0, 0, -85)) };
  const { scene } = posture('standing', at(1.6, about(0, 1, 0, 20)), now, { lift: 0, raise: 0 });
  near(deg(pitchOf(scene.orientation)), 0);
  near(deg(yawOf(scene.orientation)), 130);
});

test('what someone seems to be doing', () => {
  assert.equal(guess(at(1.6)), 'standing');
  assert.equal(guess(at(1.1)), 'sitting');
  assert.equal(guess(at(0.6, about(1, 0, 0, 75))), 'lying');
  assert.equal(guess(at(1.7, about(1, 0, 0, 75))), 'standing');
});
