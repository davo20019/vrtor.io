import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { bent, createPose, turning } from '../src/pose.js';

const file = readFileSync(new URL('../public/models/suit.bin', import.meta.url));
const { frames } = JSON.parse(file.subarray(4, 4 + file.readUInt32LE(0)).toString());
const near = (a, b, e, what) => assert.ok(Math.abs(a - b) <= e, `${what ?? ''} ${a} not ${b}`);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const how = { fwd: [0, 0, 1], top: [0, 1, 0], floor: 0, height: () => 0, eye: 1.66, dt: 1 / 72 };
const sound = (p) => { for (const v of [...p.pos, ...p.turn]) assert.ok(Number.isFinite(v)); };

test('a limb reaches as far as it is asked to, keeping its length', () => {
  for (const reach of [0.3, 0.42, 0.5, 0.559]) {
    const c = bent(0.56, 0.3, 0.2, reach);
    near(Math.hypot(...c.at.at(-1)), reach, 2e-3, 'reach');
    near(c.at.at(-1)[1], 0, 2e-3, 'aside');
    let l = 0;
    for (let i = 1; i < c.at.length; i++) l += Math.hypot(c.at[i][0] - c.at[i - 1][0], c.at[i][1] - c.at[i - 1][1]);
    near(l, 0.56, 1e-6, 'length');
  }
});
test('standing, the boots are on the ground, the neck is below the eyes and nothing is stretched', () => {
  const p = createPose(frames);
  for (let i = 0; i < 200; i++) p.stand({ ...how, head: [0, 1.66, 0] });
  sound(p);
  for (const l of p.legs) { near(l.end[1], 0.1, 0.02, 'ankle'); assert.ok(dist(l.root, l.end) < 0.775); }
  near(p.neck[1], 1.465, 0.02, 'neck');
  near(p.size, 1, 0.01, 'size');
});
test('someone taller or shorter has a body to match', () => {
  for (const tall of [1.5, 1.8]) {
    const p = createPose(frames);
    for (let i = 0; i < 600; i++) p.stand({ ...how, head: [0, tall, 0], eye: tall });
    near(p.size, tall / 1.66, 0.02, 'size');
    for (const l of p.legs) near(l.end[1], 0.1 * p.size, 0.03, 'ankle');
  }
});
test('walking leaves prints left and right by turns, a stride apart', () => {
  const p = createPose(frames), trod = [];
  for (let t = 0, z = 0; t < 8; t += 1 / 72) { z += 0.6 / 72; p.stand({ ...how, head: [0, 1.66, z], speed: [0, 0.6] }); if (p.trod) trod.push(p.trod); }
  sound(p);
  assert.equal(p.lope, false);
  assert.ok(trod.length >= 10 && trod.length <= 34, `${trod.length} prints`);
  const turns = trod.slice(2);
  for (let i = 1; i < turns.length; i++) assert.notEqual(turns[i].left, turns[i - 1].left);
  for (const t of turns) near(Math.abs(t.x), 0.135, 0.06, 'aside');
});
test('faster, you skip: prints in pairs, the right foot always ahead, a float between, both feet off the ground', () => {
  const p = createPose(frames), trod = [];
  let flying = 0, frames72 = 0;
  for (let t = 0, z = 0; t < 10; t += 1 / 72) {
    z += 1.4 / 72;
    p.stand({ ...how, head: [0, 1.66, z], speed: [0, 1.4] });
    if (p.trod) trod.push(p.trod);
    if (t > 2) { frames72++; if (p.feet.every((f) => f.y > 0.02)) flying++; }
    for (const l of p.legs) assert.ok(dist(l.root, l.end) <= 0.78, 'leg stretched');
  }
  sound(p);
  assert.equal(p.lope, true);
  // About one skip a second: two prints each.
  assert.ok(trod.length >= 14 && trod.length <= 26, `${trod.length} prints`);
  const pairs = trod.slice(2);
  for (let i = 1; i < pairs.length; i++) assert.notEqual(pairs[i].left, pairs[i - 1].left);
  for (let i = 1; i < pairs.length; i++) {
    const gap = pairs[i].z - pairs[i - 1].z;
    // Left (trailing) then right (leading) a short way on; then the long float to the next left.
    if (pairs[i].left) assert.ok(gap > 0.8 && gap < 1.6, `float ${gap}`);
    else near(gap, 0.3, 0.06, 'pair');
  }
  for (const t of pairs) near(Math.abs(t.x), 0.135, 0.03, 'aside');
  // Most of a skip is spent off the ground.
  assert.ok(flying / frames72 > 0.4 && flying / frames72 < 0.8, `in the air ${flying / frames72}`);
});
test('slowing down, the skip turns back into a walk', () => {
  const p = createPose(frames);
  let z = 0;
  for (let t = 0; t < 3; t += 1 / 72) { z += 1.4 / 72; p.stand({ ...how, head: [0, 1.66, z], speed: [0, 1.4] }); }
  assert.equal(p.lope, true);
  for (let t = 0; t < 3; t += 1 / 72) { z += 0.5 / 72; p.stand({ ...how, head: [0, 1.66, z], speed: [0, 0.5] }); }
  sound(p);
  assert.equal(p.lope, false);
  for (const l of p.legs) near(l.end[1], 0.1, 0.06, 'ankle');
});
test('standing still leaves none', () => {
  const p = createPose(frames);
  let n = 0;
  for (let i = 0; i < 720; i++) { p.stand({ ...how, head: [0.03 * Math.sin(i / 20), 1.66, 0.03 * Math.cos(i / 31)] }); if (p.trod && i > 60) n++; }
  assert.equal(n, 0);
});
test('crouching, hopping and sitting keep the body in one piece', () => {
  const p = createPose(frames);
  for (let i = 0; i < 200; i++) p.stand({ ...how, head: [0, 1.66, 0] });
  for (const extra of [{ head: [0, 1.0, 0], eye: 1.0 }, { head: [0, 0.6, 0.2], eye: 0.6 }, { head: [0, 2.1, 0], floor: 0.44, up: true }, { head: [0, 1.25, 0.2], seat: { at: [0, 0.5, 0], yaw: 0, feet: 0.4 } }, { fwd: [0, -1, 0], top: [0, 0, 1], head: [0, 1.6, 0.1] }]) {
    for (let i = 0; i < 100; i++) p.stand({ ...how, ...extra });
    sound(p);
    for (const l of p.legs) assert.ok(dist(l.root, l.end) <= 0.78);
    for (const side of [0, 1]) {
      for (const at of [[0.2, 1.2, 0.6], [-0.3, 1.9, 0.1], [0.1, 0.5, 0.2], [0, 1.3, -0.5]]) { p.arm(side, at, [0, 0, 1], [0, 1, 0]); sound(p); }
    }
    for (const [base, , , n] of frames) for (let i = base + 1; i < base + n; i++) {
      let d = 0;
      for (let k = 0; k < 4; k++) d += p.turn[i * 4 + k] * p.turn[i * 4 - 4 + k];
      assert.ok(d > 0.5, 'neighbouring frames nearly agree');
    }
  }
});
test('a turn carries the axes where it says', () => {
  const q = turning([0, 0, -1], [0, 1, 0], [1, 0, 0]);
  const x = [1 - 2 * (q[1] ** 2 + q[2] ** 2), 2 * (q[0] * q[1] + q[3] * q[2]), 2 * (q[0] * q[2] - q[3] * q[1])];
  near(dist(x, [0, 0, -1]), 0, 1e-9);
});
