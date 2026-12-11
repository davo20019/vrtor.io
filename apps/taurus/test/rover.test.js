import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PARTS, TOP, createDrive, moved, pose } from '../src/rover.js';

const file = readFileSync(new URL('../public/models/rover.bin', import.meta.url));
const head = JSON.parse(file.subarray(4, 4 + file.readUInt32LE(0)).toString());
const geo = head.rover;
const flat = () => 0;
const make = (over = {}) => { const d = createDrive({ geo, height: flat, ...over }); d.put(0, 0, 0); return d; };
const run = (d, seconds, input, dt = 1 / 72) => { for (let t = 0; t < seconds; t += dt) d.step(dt, input); return d.s; };
const near = (a, b, e, what) => assert.ok(Math.abs(a - b) <= e, `${what}: ${a}, not ${b}`);

test('left alone, it stands still', () => {
  const s = run(make(), 20, {});
  near(s.v, 0, 1e-6, 'speed'); near(s.y, 0, 0.002, 'height'); near(s.x, 0, 1e-6, 'x'); near(s.z, 0, 1e-6, 'z');
});
test('a frame that takes no time changes nothing', () => {
  const d = make();
  d.step(0, { go: 1 });
  d.step(1 / 72, { go: 1 });
  assert.ok(Number.isFinite(d.s.y) && Number.isFinite(d.s.v));
});
test('flat out on the level it does 13 km/h, and takes a while to get there', () => {
  const d = make({ reach: 1000 });
  run(d, 2, { go: 1 });
  assert.ok(d.s.v > 0.8 && d.s.v < 1.6, `${d.s.v} after 2 s`);
  run(d, 30, { go: 1 });
  near(d.s.v * 3.6, 13, 0.8, 'km/h');
  near(d.s.x, 0, 1e-6, 'straight');
});
test('it goes as fast at 30 frames a second as at 90', () => {
  const a = run(make({ reach: 1000 }), 10, { go: 1, turn: 0.3 }, 1 / 30), b = run(make({ reach: 1000 }), 10, { go: 1, turn: 0.3 }, 1 / 90);
  near(a.x, b.x, 0.35, 'x'); near(a.z, b.z, 0.35, 'z');
});
test('let go of, it rolls to a stop; braked, it stops in a few metres', () => {
  const d = make({ reach: 1000 });
  run(d, 20, { go: 1 });
  const z = d.s.z;
  run(d, 8, { brake: 1 });
  assert.equal(d.s.v, 0);
  assert.ok(d.s.z - z > 4 && d.s.z - z < 12, `stopped in ${d.s.z - z} m`);
  run(d, 10, { go: 1 });
  run(d, 25, {});
  assert.equal(d.s.v, 0);
});
test('pulled back it brakes, and then backs up', () => {
  const d = make({ reach: 1000 });
  run(d, 10, { go: 1 });
  run(d, 12, { go: -1 });
  assert.ok(d.s.v < -0.8 && d.s.v > -1.6, `${d.s.v}`);
});
test('steered right it goes right, all wheels towards one middle, no tighter than 2.2 m', () => {
  const d = make();
  run(d, 4, { go: 0.25, turn: 1 });
  assert.ok(d.s.yaw > 0.1, 'clockwise');
  const [fl, fr, rl, rr] = d.s.turn;
  assert.ok(fr > fl && fl > 0, 'the inner wheel turns more');
  near(rl, -fl, 1e-9, 'rear left'); near(rr, -fr, 1e-9, 'rear right');
  assert.ok(fr < 0.75, `inner ${fr}`);
  const yaw = d.s.yaw, gone = d.s.gone;
  run(d, 3, { go: 0.25, turn: 1 });
  near((d.s.gone - gone) / (d.s.yaw - yaw), 2.2, 0.05, 'circle');
});
test('fast, full lock slides instead of tipping over', () => {
  const d = make({ reach: 1000 });
  run(d, 20, { go: 1 });
  let lean = 0;
  for (let i = 0; i < 500; i++) { d.step(1 / 72, { go: 1, turn: 1 }); lean = Math.max(lean, Math.abs(d.s.roll)); }
  assert.ok(d.s.slide > 0.5, 'slides');
  assert.ok(lean > 0.02 && lean < 0.4, `leans ${lean}`);
});
test('on a slope it stays where it is left, faces along it, and runs away only when driven', () => {
  const d = createDrive({ geo, height: (x, z) => -z * 0.27, reach: 1000 });
  d.put(0, 0, 0);
  run(d, 20, {});
  near(d.s.z, 0, 0.01, 'held');
  near(d.s.pitch, Math.atan(0.27), 0.02, 'nose down');
  run(d, 30, { go: 1 });
  assert.ok(d.s.v > TOP && d.s.v * 3.6 < 19, `downhill ${d.s.v * 3.6} km/h`);
  const up = createDrive({ geo, height: (x, z) => z * 0.27, reach: 1000 });
  up.put(0, 0, 0);
  run(up, 20, { go: 1 });
  assert.ok(up.s.v > 0.5, `climbs at ${up.s.v}`);
});
test('over a bump it leaves the ground and comes back down, and no number runs away', () => {
  const hill = (x, z) => 0.5 * Math.exp(-(((z - 30) / 1.2) ** 2)) + 0.04 * Math.sin(x * 2.1) * Math.sin(z * 1.7);
  const d = createDrive({ geo, height: hill, reach: 1000 });
  d.put(0, 0, 0);
  let up = 0;
  for (let i = 0; i < 72 * 20; i++) {
    d.step(1 / 72, { go: 1 });
    if (d.s.down.some((x) => !x)) up++;
    assert.ok(Number.isFinite(d.s.y) && Math.abs(d.s.y) < 1.5, `height ${d.s.y}`);
    assert.ok(Math.abs(d.s.pitch) < 0.6 && Math.abs(d.s.roll) < 0.4, `${d.s.pitch} ${d.s.roll}`);
  }
  assert.ok(up > 3, 'a wheel lifts');
});
test('it stops at what is solid and at the edge', () => {
  const d = make({ solids: [[0, 20, 2]] });
  run(d, 30, { go: 1 });
  near(d.s.z, 20 - 2 - 1 - 1, 0.1, 'against it'); near(d.s.v, 0, 0.1, 'stopped');
  const e = make({ reach: 40 });
  run(e, 60, { go: 1 });
  assert.ok(Math.hypot(e.s.x, e.s.z) <= 40.01 && e.s.edge);
});
test('its parts stay joined, whatever the springs and the steering do', () => {
  const m = new Float32Array(PARTS * 16), { WB, TR, HUB, PIN, ARM, LOW, UP, ROD, PARTS: [WHEEL, KNUCKLE, LOWER, UPPER, RODS] } = geo;
  for (const travel of [-0.1, -0.03, 0, 0.05, 0.11]) for (const steer of [-0.73, 0, 0.36, 0.73]) {
    pose(geo, { travel: [travel, travel, travel, travel], turn: [steer, steer, -steer, -steer], spin: [1, 2, 3, 4] }, [0.5, -0.5], m);
    for (let k = 0; k < 4; k++) {
      const sx = k % 2 ? 1 : -1, sz = k < 2 ? 1 : -1, z = sz * WB;
      const gap = (n, p, o, q) => Math.hypot(...moved(m, n, p).map((v, i) => v - moved(m, o, q)[i]));
      near(gap(LOWER + k, [sx * ARM[0], LOW[0], z], 0, [sx * ARM[0], LOW[0], z]), 0, 1e-6, 'lower arm on the chassis');
      near(gap(UPPER + k, [sx * ARM[0], UP[0], z], 0, [sx * ARM[0], UP[0], z]), 0, 1e-6, 'upper arm on the chassis');
      near(gap(LOWER + k, [sx * ARM[1], LOW[1], z], KNUCKLE + k, [sx * ARM[1], LOW[1], z]), 0, 0.02, `lower arm on the wheel's carrier (${travel}, ${steer})`);
      near(gap(UPPER + k, [sx * ARM[1], UP[1], z], KNUCKLE + k, [sx * ARM[1], UP[1], z]), 0, 0.045, `upper arm on the wheel's carrier (${travel}, ${steer})`);
      near(gap(WHEEL + k, [sx * TR, HUB, z], KNUCKLE + k, [sx * TR, HUB, z]), 0, 1e-6, 'wheel on its carrier');
      const end = [sx * ROD[1][0], ROD[1][1], z - sz * ROD[1][2]];
      near(gap(RODS + k, end, KNUCKLE + k, end), 0, 1e-6, 'steering rod on the carrier');
      // Nothing of the wheel or its fender gets into the chassis, at the tightest turn it makes.
      const inner = moved(m, WHEEL + k, [sx * (TR - 0.122), HUB, z])[0] * sx;
      assert.ok(inner > 0.5, `hub clear: ${inner}`);
    }
  }
  assert.equal(head.parts.length, PARTS);
  assert.ok(PIN < TR);
});
test('it climbs out of a hollow, forward or backing', () => {
  const slope = Math.tan(27 * Math.PI / 180);
  for (const go of [1, -1]) {
    const d = createDrive({ geo, height: (x, z) => z * slope * go, reach: 1e4 });
    d.put(0, 0, 0);
    for (let i = 0; i < 72 * 20; i++) d.step(1 / 72, { go });
    assert.ok(d.s.z * go > 2, `went ${d.s.z}`);
  }
});
