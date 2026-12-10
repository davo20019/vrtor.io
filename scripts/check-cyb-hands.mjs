// Drives the Big Sur ride by hand, badly, through the steering physics (apps/cyb/src/steering.js), and checks that the
// truck stays on the pavement and in control, that good hands can drive it, and that it takes itself back.
// Run: node scripts/check-cyb-hands.mjs
import { readFileSync } from 'node:fs';
import { ACCEL, DECEL, LIMIT, createVehicle, laneOf, plan } from '../apps/cyb/src/steering.js';

const meta = JSON.parse(readFileSync(new URL('../apps/cyb/public/bigsur/bigsur.json', import.meta.url)));
const pts = meta.road.points, n = pts.length;
const road = { n, step: meta.road.step, px: new Float64Array(n), py: new Float64Array(n), pz: new Float64Array(n), rx: new Float64Array(n), rz: new Float64Array(n) };
pts.forEach(([x, y, z], i) => { road.px[i] = x; road.py[i] = y; road.pz[i] = z; });
for (let i = 0; i < n; i++) {
  const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
  const tx = road.px[b] - road.px[a], tz = road.pz[b] - road.pz[a], l = Math.hypot(tx, tz);
  road.rx[i] = tz / l;
  road.rz[i] = -tx / l;
}
const p = plan(road), lane = laneOf(road, p);
const DEG = Math.PI / 180, dt = 1 / 72;
// Its middle on the pavement: 4.6 m either side of the centre line, which is 1.8 m left of the lane's middle.
const LEFT = -6.4, RIGHT = 2.8;
let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const hands = {
  'hard right, foot down': () => ({ yoke: 170 * DEG, push: 1 }),
  'hard left, foot down': () => ({ yoke: -170 * DEG, push: 1 }),
  'straight on, foot down': () => ({ yoke: 0, push: 1 }),
  'sawing at it': (t) => ({ yoke: 120 * DEG * Math.sin(t * 5), push: 0.6 }),
  'a child at the yoke': (t, st, m) => {
    if (t >= (m.next ?? 0)) Object.assign(m, { next: t + 0.2 + random(), yoke: (random() - 0.5) * 340 * DEG, push: random() * 2 - 0.7 });
    return { yoke: m.yoke, push: m.push };
  },
  'a steady driver': (t, st, m) => {
    const a = lane(st.s + 6 + st.v * 0.5), k = lane(st.s + 4).curv;
    const want = (Math.atan(3.635 * k) - 0.08 * st.error - 0.5 * st.headingError) * 9;
    m.yoke = (m.yoke ?? 0) + (want - (m.yoke ?? 0)) * Math.min(1, dt * 8);
    return { yoke: m.yoke, push: Math.max(-1, Math.min(1, (a.v - st.v) * 0.5)) };
  },
  'cruise, hands resting': () => ({ yoke: null, push: null }),
};
const fails = [];
for (const [name, hand] of Object.entries(hands)) {
  const car = createVehicle(lane, { start: p.start, end: p.end, accel: ACCEL, decel: DECEL });
  const memory = {};
  let half = null, t = 0, left = 0, right = 0, top = 0, jolt = 0, turned = 0, lastYaw = null;
  while (t < 400 && !car.done()) {
    const st = car.step(dt, true, undefined, hand(t, car.state, memory));
    t += dt;
    if (!Number.isFinite(st.x + st.z + st.yaw + st.v)) { fails.push(`${name}: not a number`); break; }
    left = Math.min(left, st.error);
    right = Math.max(right, st.error);
    top = Math.max(top, st.v);
    turned = Math.max(turned, Math.abs(st.headingError));
    if (lastYaw !== null) jolt = Math.max(jolt, Math.abs(Math.atan2(Math.sin(st.yaw - lastYaw), Math.cos(st.yaw - lastYaw))) / dt);
    lastYaw = st.yaw;
    // Half way, handed back for a while: in its lane within 10 s?
    if (half === null && st.s > 2000) {
      for (let i = 0; i < 10 / dt; i++) car.step(dt, true);
      half = car.state.error;
      lastYaw = null;
    }
  }
  const got = car.state.s, after = half ?? 0;
  console.log(`${name.padEnd(24)} ${left.toFixed(1)}..${right.toFixed(1)} m of the lane, ${(top * 2.237).toFixed(0)} mph, turned ${(turned / DEG).toFixed(0)}°, ${(jolt / DEG).toFixed(0)}°/s, got to ${got.toFixed(0)} m, handed back ${after.toFixed(2)} m`);
  if (left < LEFT + 0.9 || right > RIGHT - 0.9) fails.push(`${name}: off the pavement`);
  if (top > LIMIT + 0.1) fails.push(`${name}: over the limit`);
  if (turned > 1.5) fails.push(`${name}: turned round`);
  if (Math.abs(after) > 0.5) fails.push(`${name}: not back in its lane`);
  if (name === 'a steady driver' && (got < p.end - 15 || Math.abs(left) > 1 || right > 1)) fails.push('good hands could not keep it in its lane');
}
console.log(fails.length ? `FAIL: ${fails.join('; ')}` : 'OK');
process.exit(fails.length ? 1 : 0);
