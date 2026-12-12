// Checks the flight's numbers headless: glide, dive and pull-out, flapping, a cliff ahead, a turn.
// Run: node scripts/check-soar-flight.mjs
import { createFlight } from '../apps/soar/src/flight.js';

const still = (x, y, z, t, out) => { out.x = out.y = out.z = 0; return out; };
function run(name, { ground = () => 0, air = still, start = { y: 500, speed: 12.5 }, input, seconds = 60, every = 10 }) {
  const f = createFlight({ groundAt: ground, air });
  f.stand(0, 0, 0, start.y);
  f.state.face = 0;
  if (start.speed) f.launch(start.speed, 0);
  const s = f.state;
  const dt = 1 / 72;
  let maxA = 0, lastV = null, swing = 0, lastVy = 0;
  const rows = [];
  for (let i = 0; i < seconds / dt; i++) {
    const t = i * dt;
    const v = { x: s.vel.x, y: s.vel.y, z: s.vel.z };
    f.step(dt, input(t, s));
    if (lastV && t > 1) maxA = Math.max(maxA, Math.hypot(s.vel.x - v.x, s.vel.y - v.y, s.vel.z - v.z) / dt);
    lastV = v;
    if (t > 5 && Math.sign(s.vel.y - lastVy) !== 0) swing = Math.max(swing, Math.abs(s.vel.y - lastVy) / dt);
    lastVy = s.vel.y;
    if (Math.abs(t / every - Math.round(t / every)) < dt / every / 2 + 1e-9) rows.push(`t ${t.toFixed(0)}s  y ${s.pos.y.toFixed(0)}  v ${Math.hypot(s.vel.x, s.vel.z).toFixed(1)}  vy ${s.vel.y.toFixed(2)}  bank ${(s.bank * 57.3).toFixed(0)}  pull ${s.pull.toFixed(2)} ${s.phase}`);
  }
  const glide = Math.hypot(s.vel.x, s.vel.z) / Math.max(0.01, -s.vel.y);
  console.log(`\n${name}: glide ${glide.toFixed(1)}:1, peak accel ${(maxA / 9.81).toFixed(2)} g, x ${s.pos.x.toFixed(0)} z ${s.pos.z.toFixed(0)}`);
  rows.forEach((r) => console.log('  ' + r));
  return f;
}
const glide = () => ({ spread: 1, pitch: 0, bank: 0, flap: 0, face: 0 });
run('glide, wings out', { input: glide });
run('dive tucked for 6 s then wings out', { input: (t) => (t < 6 ? { spread: 0, pitch: -1, bank: 0, flap: 0, face: 0 } : glide()), seconds: 40, every: 2 });
run('flapping hard, a beat a second', { input: (t) => ({ ...glide(), flap: Math.max(0, Math.sin(t * Math.PI * 2)) * 1.1 }), seconds: 60 });
run('take off from the ground by flapping', { start: { y: 0, speed: 0 }, input: (t) => ({ ...glide(), flap: Math.max(0, Math.sin(t * Math.PI * 2.2)) * 1.3 }), seconds: 12, every: 1 });
run('facing 90 degrees right', { input: () => ({ ...glide(), face: Math.PI / 2 }), seconds: 12, every: 1 });
run('arms leaned right (bank) while facing ahead', { input: () => ({ ...glide(), bank: 1 }), seconds: 12, every: 2 });
// A 400 m wall 300 m ahead.
run('cliff ahead', { start: { y: 40, speed: 13 }, ground: (x, z) => (z > 300 ? 400 : 0), input: glide, seconds: 40, every: 2 });
