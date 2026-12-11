// A handful of snow, or a stone on the low ground: pick it up, throw it, watch it go. It falls as things fall at that height
// (gravity a quarter of a percent less than at the sea), through the air there is (39 percent of it, at the top) and across
// the wind that's blowing. In a headset: squeeze the grip (or make a fist), swing, let go. On a screen: F, or the button.
import { Vector3 } from '@babylonjs/core';
import { WIND_DIR } from './wind.js';

const MOST = 8;
export const SNOW = { r: 0.038, m: 0.095, snow: true }, STONE = { r: 0.030, m: 0.30, snow: false };

export function createThrow({ scene, near, shade, wind, sound, puffs, feel, ground, place, rig, inXr, camera }) {
  const balls = [], held = new Map(), v3 = (x, y, z) => new Vector3(x, y, z), rel = v3(0, 0, 0), n = v3(0, 0, 0);
  /** Snow or a stone, whichever is underfoot. */
  function take() {
    const what = place().stony ? STONE : SNOW;
    let b = balls.length >= MOST ? balls.splice(balls.findIndex((q) => !q.held), 1)[0] : null;
    if (b && b.what !== what) { b.mesh.dispose(); b = null; }
    b ??= { mesh: near.lump(what.snow, what.r), what };
    if (!b.shaded) { shade.add(b.mesh, true); b.shaded = true; }
    Object.assign(b, { v: v3(0, 0, 0), held: true, rest: false, age: 0, at: here() });
    b.mesh.setEnabled(true);
    balls.push(b);
    sound.at(what.snow ? 'snow' : 'stone', b.mesh.position.asArray(), 0.12, 1.5);
    return b;
  }
  const here = () => place().id;
  const slope = (x, z) => { const e = 0.12; n.set(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)); return n.normalize(); };

  function fly(b, dt) {
    const { what, v, mesh } = b, p = mesh.position, air = place();
    b.age += dt;
    // air drag against the wind: a sphere's
    rel.set(v.x - WIND_DIR[0] * wind.speed, v.y, v.z - WIND_DIR[2] * wind.speed);
    const k = (0.5 * air.air * 0.47 * Math.PI * what.r * what.r * rel.length()) / what.m;
    v.x -= rel.x * k * dt; v.z -= rel.z * k * dt; v.y -= rel.y * k * dt + air.g * dt;
    p.addInPlaceFromFloats(v.x * dt, v.y * dt, v.z * dt);
    mesh.rotation.x += v.z * dt * 3;
    mesh.rotation.z -= v.x * dt * 3;
    const y = ground(p.x, p.z);
    if (p.y - what.r * 0.8 > y) return b.age < 14;
    const hit = v.length(), d = p.asArray();
    if (what.snow) {
      if (hit > 1.2) { puffs.burst(p, v, Math.min(1, hit / 9)); sound.at('thump', d, Math.min(0.9, 0.15 + hit * 0.06)); return false; }
      p.y = y + what.r * 0.5; b.rest = true; return true;
    }
    slope(p.x, p.z);
    p.y = y + what.r * 0.8;
    const into = Vector3.Dot(v, n);
    if (into < 0) {
      if (into < -0.35) sound.at('knock', d, Math.min(0.9, -into * 0.16));
      v.addInPlace(n.scale(-into * 1.34));            // bounces, losing most of it
      v.scaleInPlace(0.80);
    }
    if (v.lengthSquared() < 0.09 && n.y > 0.8) { b.rest = true; v.setAll(0); }
    return true;
  }
  function let_go(b, v) {
    b.held = false;
    b.v.copyFrom(v);
    const s = v.length();
    if (s > 16) b.v.scaleInPlace(16 / s);
  }

  // ---- hands
  const fists = new Map();
  const tip = (hand, j) => hand.getJointMesh(j).position;
  function fist(source) {
    const hand = source.inputSource.hand && rig().xr.baseExperience.featuresManager.getEnabledFeature('xr-hand-tracking')?.getHandByControllerId(source.uniqueId);
    if (!hand) return null;
    try {
      const w = tip(hand, 'wrist'), far = ['middle-finger-tip', 'ring-finger-tip', 'pinky-finger-tip'].map((j) => Vector3.Distance(tip(hand, j), w));
      if (Vector3.Distance(w, tip(hand, 'middle-finger-phalanx-proximal')) < 0.04) return null;     // not really there
      const shut = Math.max(...far) < 0.105, open = Math.min(...far) > 0.125, was = fists.get(source) ?? false, now = shut ? true : open ? false : was;
      fists.set(source, now);
      return { down: now, at: tip(hand, 'middle-finger-phalanx-proximal') };
    } catch { return null; }
  }
  function hands() {
    for (const c of rig()?.xr.input.controllers ?? []) {
      const squeeze = c.motionController?.getComponent('xr-standard-squeeze'), f = squeeze ? null : fist(c);
      const down = squeeze ? squeeze.pressed : f?.down ?? false, at = f?.at ?? (c.grip ?? c.pointer)?.absolutePosition;
      if (!at) continue;
      let h = held.get(c);
      if (!h) held.set(c, (h = { was: down, ball: null, path: [] }));
      h.path.push([at.x, at.y, at.z, performance.now()]);
      if (h.path.length > 6) h.path.shift();
      if (down && !h.was && !h.ball) {
        // the grip also moves a card, when it's pointed at one
        const aimed = rig().xr.pointerSelection?.getMeshUnderPointer(c.uniqueId);
        if (!aimed || /floor/.test(aimed.name)) { h.ball = take(); feel.pulse(c.inputSource.handedness, 0.35, 40); }
      }
      if (h.ball) h.ball.mesh.position.copyFrom(at);
      if (!down && h.ball) {
        const a = h.path[0], b = h.path.at(-1), s = Math.max(0.01, (b[3] - a[3]) / 1000);
        let_go(h.ball, v3((b[0] - a[0]) / s, (b[1] - a[1]) / s, (b[2] - a[2]) / s).scaleInPlace(1.15));
        h.ball = null;
      }
      h.was = down;
    }
  }
  return {
    /** From a screen: ahead, and a little up. */
    toss() {
      const b = take(), f = camera().getDirection(Vector3.Forward()), r = camera().getDirection(Vector3.Right());
      b.mesh.position.copyFrom(camera().globalPosition).addInPlace(f.scale(0.5)).addInPlace(r.scale(0.22)).addInPlaceFromFloats(0, -0.22, 0);
      let_go(b, f.scale(9.5).addInPlaceFromFloats(0, 2.4, 0));
    },
    step(dt) {
      if (inXr()) hands();
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        if (b.at !== here()) { if (!b.held) { b.mesh.dispose(); balls.splice(i, 1); } continue; }
        if (b.held || b.rest) continue;
        let on = true;
        for (let k = 0; k < 3 && on && !b.rest; k++) on = fly(b, dt / 3);
        if (!on) { b.mesh.dispose(); balls.splice(i, 1); }
      }
    },
    /** For tests. */
    balls,
  };
}
