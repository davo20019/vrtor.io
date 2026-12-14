import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { G, R, carry, createHard, fly, knock, release, createSwing, stop } from '../src/physics.js';

const flat = () => 0;
const rock = (p, v) => ({ p: { x: p[0], y: p[1], z: p[2] }, v: { x: v[0], y: v[1], z: v[2] }, w: { x: 0, y: 0, z: 0 }, still: false });
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const wall = () => { const h = createHard([{ positions: [-5, -1, 3, 5, -1, 3, 5, 5, 3, -5, 5, 3], indices: [0, 1, 2, 0, 2, 3], world: I }]); h.more(); return h; };

test('a dropped rock falls at the Moon\'s rate, at any frame rate', () => {
  for (const dt of [1 / 90, 1 / 36]) {
    const b = rock([0, 1.5 + R, 0], [0, 0, 0]);
    let t = 0, hit = 0;
    while (!hit && t < 5) { fly(b, dt, flat, null, () => { hit = t; }); t += dt; }
    assert.ok(Math.abs(hit - Math.sqrt(3 / G)) < dt * 1.5, `${hit}`);   // 1.36 s; on Earth 0.55
  }
});
test('a throw goes v² sin 2a / g', () => {
  const b = rock([0, R, 0], [7, 7, 0]);
  let x = null, t = 0, top = 0;
  while (x === null && t < 20) { fly(b, 1 / 72, flat, null, () => { x ??= b.p.x; }); t += 1 / 72; top = Math.max(top, b.p.y); }
  assert.ok(Math.abs(x - 98 / G) < 0.4, `${x}`);
  assert.ok(Math.abs(top - R - 49 / (2 * G)) < 0.05, `${top}`);
});
test('a slow frame neither slows a throw nor lets it through a wall', () => {
  const b = rock([0, 10, 0], [3, 2, 0]);
  fly(b, 0.25, flat, null);
  assert.ok(Math.abs(b.p.y - (10 + 2 * 0.25 - 0.5 * G * 0.25 ** 2)) < 1e-9 && Math.abs(b.p.x - 0.75) < 1e-9 && Math.abs(b.v.y - (2 - G * 0.25)) < 1e-9);
  const c = rock([0, 1.5, 0], [0.3, 0.5, 25]), h = wall();
  for (let t = 0; t < 4; t += 0.25) { fly(c, 0.25, flat, h); assert.ok(c.p.z < 3, `${c.p.z}`); }
});
test('it comes to rest, and stays above the ground', () => {
  const b = rock([0, 1.5, 0], [4, 2, 1]);
  for (let t = 0; t < 60 && !b.still; t += 1 / 72) { fly(b, 1 / 72, flat, null); assert.ok(b.p.y >= R * 0.59); }
  assert.ok(b.still);
});
test('a wall stops it, however hard it is thrown', () => {
  for (const s of [1, 5, 15, 40]) for (const dt of [1 / 90, 1 / 20]) {
    const b = rock([0, 1.5, 0], [0.3, 0.5, s]);
    const h = wall();
    for (let t = 0; t < 8; t += dt) { fly(b, dt, flat, h); assert.ok(b.p.z < 3, `${s} m/s at ${dt}: ${b.p.z}`); }
    assert.ok(b.v.z <= 1e-6);
  }
});
test('a knock never adds speed', () => {
  const h = wall(), b = rock([0, 2, 0], [1, 1, 9]);
  let e = Infinity;
  for (let t = 0; t < 20; t += 1 / 72) {
    fly(b, 1 / 72, flat, h);
    const now = 0.5 * (b.v.x ** 2 + b.v.y ** 2 + b.v.z ** 2) + G * b.p.y;
    assert.ok(now <= e + 0.02, `${now} after ${e}`);
    e = now;
  }
});
test('a rock in the hand stops at the wall, and comes away again', () => {
  const p = { x: 0, y: 1, z: 2.5 }, h = wall();
  assert.ok(carry(p, { x: 0, y: 1, z: 3.2 }, flat, h));
  assert.ok(p.z < 3);
  assert.ok(!carry(p, { x: 0, y: 1, z: 2.4 }, flat, h));
  assert.ok(Math.abs(p.z - 2.4) < 1e-6);
});
test('one rock hits another: what one loses the other gains', () => {
  const a = rock([0, 1, 0], [2, 0, 0]), b = rock([R * 1.9, 1, 0], [0, 0, 0]);
  assert.ok(knock(a, b));
  assert.ok(Math.abs(a.v.x + b.v.x - 2) < 1e-9 && b.v.x > a.v.x);
});
test('the hand\'s speed as it lets go', () => {
  const v = release(Array.from({ length: 10 }, (_, i) => [i * 13.9, i * 0.0139 * 3, 1 + i * 0.0139 * 2, 0]));
  assert.ok(Math.abs(v[0] - 3) < 1e-6 && Math.abs(v[1] - 2) < 1e-6);
});

// Challenger itself, as it stands.
const read = (name) => {
  const f = readFileSync(new URL(`../public/models/${name}.bin`, import.meta.url)), len = f.readUInt32LE(0), head = JSON.parse(f.subarray(4, 4 + len));
  const positions = [];
  for (let i = 0; i < head.v; i++) for (let k = 0; k < 3; k++) positions.push(head.lo[k] + (f.readUInt16LE(4 + len + i * (head.each ?? 14) + k * 2) / 65535) * head.size[k]);
  let o = 4 + len + head.v * (head.each ?? 14);
  o += (4 - (o % 4)) % 4;
  return { positions, indices: Array.from({ length: head.i }, (_, i) => (head.big ? f.readUInt32LE(o + i * 4) : f.readUInt16LE(o + i * 2))), world: I };
};
/** Whether the way from a to b goes through any face. */
function crosses({ positions: p, indices: ix }, a, b) {
  const d = [b.x - a.x, b.y - a.y, b.z - a.z];
  for (let i = 0; i < ix.length; i += 3) {
    const A = ix[i] * 3, B = ix[i + 1] * 3, C = ix[i + 2] * 3;
    const ex = p[B] - p[A], ey = p[B + 1] - p[A + 1], ez = p[B + 2] - p[A + 2], fx = p[C] - p[A], fy = p[C + 1] - p[A + 1], fz = p[C + 2] - p[A + 2];
    const px = d[1] * fz - d[2] * fy, py = d[2] * fx - d[0] * fz, pz = d[0] * fy - d[1] * fx, det = ex * px + ey * py + ez * pz;
    if (Math.abs(det) < 1e-12) continue;
    const sx = a.x - p[A], sy = a.y - p[A + 1], sz = a.z - p[A + 2], u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const t = (fx * qx + fy * qy + fz * qz) / det;
    if (t >= 0 && t <= 1) return true;
  }
  return false;
}
test('rocks thrown at Challenger hit it, never go through it, and come to rest', () => {
  const lm = read('lm'), h = createHard([lm]);
  h.more();
  for (let a = 0; a < 360; a += 40) for (const [s, y, sure] of [[5, 3.2, false], [14, 4.2, true]]) {
    const x = Math.sin(a * Math.PI / 180), z = Math.cos(a * Math.PI / 180);
    const b = rock([x * 7, y, z * 7], [-x * s, 0.4, -z * s]);
    let hit = false;
    for (let t = 0; t < 1.6; t += 1 / 600) {
      const was = { ...b.p };
      fly(b, 1 / 600, flat, h, (_, what) => { if (what !== 'soil') hit = true; });
      if (Math.hypot(b.p.x, b.p.z) < 5) assert.ok(!crosses(lm, was, b.p), `through it from ${a}, ${s} m/s`);
    }
    if (sure) assert.ok(hit, `missed from ${a}`);
    for (let t = 0; t < 90 && !b.still; t += 1 / 72) fly(b, 1 / 72, flat, h);
    assert.ok(b.still, `from ${a}, ${s} m/s: still going at ${JSON.stringify([b.p, b.v])}`);
  }
});
test('you can walk right up to Challenger, but not into it', () => {
  const h = createHard([read('lm')]);
  h.more();
  let nearest = 9;
  for (let a = 0; a < 360; a += 7) {
    const x = Math.sin(a * Math.PI / 180), z = Math.cos(a * Math.PI / 180), p = { x: x * 8, z: z * 8 };
    for (let t = 0; t < 8; t += 1 / 72) { p.x -= x * 1.4 / 72; p.z -= z * 1.4 / 72; stop(p, 0, 1.7, h); }
    const d = Math.hypot(p.x, p.z);
    nearest = Math.min(nearest, d);
  }
  assert.ok(nearest > 1.9, `got to ${nearest} m from its middle`);
});
test('a flag touched on the Moon swings slowly, and for a long time', () => {
  const s = createSwing(1.63, 0.025, 0.3);
  s.push(0.2);
  let t = 0, first = 0, was = 0, late = 0;
  for (; t < 30; t += 1 / 72) { s.step(1 / 72); if (!first && was > 0 && s.x <= 0) first = t; was = s.x; if (t > 20) late = Math.max(late, Math.abs(s.x)); }
  assert.ok(Math.abs(first - Math.PI / 1.63) < 0.05, `half a swing in ${first} s`);
  assert.ok(late > 0.03, `${late} m after 20 s`);
});
