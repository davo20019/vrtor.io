import assert from 'node:assert/strict';
import test from 'node:test';
import { FT, LANDING, LIFTOFF, called, landing, liftoff } from '../src/flight.js';

const near = (a, b, e, what) => assert.ok(Math.abs(a - b) <= e, `${what ?? ''} ${a} not ${b}`);

test('landing passes through every height Schmitt called, when he called it', () => {
  for (const [t, ft] of [[0, 300], [13, 200], [23, 110], [33, 90], [37, 80], [45, 60], [53, 40], [61, 25], [64, 20], [69, 10]]) near(landing(t).h / FT, ft, 0.01, `${t}s`);
  near(landing(0).rate / FT, -15, 0.01, '15 down at 300 feet');
  near(landing(LANDING.contact).h, 1.7, 0.01, 'the probes touch at contact');
});
test('landing only ever goes down, and gently at the end', () => {
  let was = Infinity;
  for (let t = 0; t <= LANDING.length; t += 0.05) {
    const s = landing(t);
    assert.ok(s.h <= was + 1e-9, `up again at ${t}`);
    assert.ok(Number.isFinite(s.h) && s.h >= 0);
    was = s.h;
  }
  assert.ok(LANDING.down > LANDING.stop && LANDING.down < LANDING.stop + 2, 'it falls the last metre or so');
  const hit = landing(LANDING.down - 0.01).rate;
  assert.ok(hit < 0 && hit > -3, `lands at ${hit} m/s`);
  const s = landing(LANDING.length);
  for (const v of [s.h, s.along, s.pitch]) near(v, 0, 1e-9, 'it ends where Challenger stands');
});
test('landing: dust from 110 feet, none once the engine stops; thrust about what holds 8 t up', () => {
  assert.equal(landing(10).dust, 0);
  assert.ok(landing(37).dust > 0.05 && landing(61).dust > 0.8);
  assert.equal(landing(LANDING.stop + 0.1).dust, 0);
  near(landing(45).thrust, (LANDING.mass * 1.62) / 43900, 0.05, 'hovering thrust');
});
test('liftoff: still until ignition, then up; through 1500 feet near when it was called; over Camelot at 40 s', () => {
  assert.equal(liftoff(LIFTOFF.ignition - 0.1).h, 0);
  const at = (get) => liftoff(get - 86);
  near(at(122).h / FT, 1500, 150, '188:02:02');
  near(at(136).along, 1000, 120, 'Camelot is about 1 km west');
  assert.equal(at(LIFTOFF.ignition + 86 + 9).pitch, 0, 'straight up before pitchover');
  near(at(115).pitch * 180 / Math.PI, 50, 2, 'leaning over after it');
  let was = -1;
  for (let t = LIFTOFF.ignition; t <= LIFTOFF.length; t += 0.1) { const s = liftoff(t); assert.ok(s.h > was); was = s.h; }
});
test('the call-outs come in order', () => {
  for (const f of [LANDING, LIFTOFF]) {
    for (let i = 1; i < f.calls.length; i++) assert.ok(f.calls[i][0] > f.calls[i - 1][0]);
    assert.equal(called(f, -1), null);
    assert.equal(called(f, f.length), f.calls.at(-1)[1]);
  }
});
