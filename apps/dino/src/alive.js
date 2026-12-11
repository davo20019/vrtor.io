// How a standing animal lives: it breathes, shifts its weight, looks about and at you, blinks; and how it walks.
// Nobody has seen either animal move. The walk is an elephant's: each back foot, then the front foot on the same side.
import { Quaternion, Vector3 } from '@babylonjs/core';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
/** Slow wandering between -1 and 1. */
const drift = (t, s) => Math.sin(t * 0.37 + s) * 0.5 + Math.sin(t * 0.83 + s * 2.3) * 0.3 + Math.sin(t * 0.21 + s * 5.1) * 0.2;

/** `o`: { kind, rig, eyes, gait: { stride, time, duty, lift, from } } */
export function createLife({ kind, rig, lids, gait, onStep }) {
  const tri = kind === 'tri';
  let t = Math.random() * 20, yaw = 0, pitch = 0, yawV = 0, pitchV = 0, blink = 0, nextBlink = 2, glance = 0, glanceFor = 0, glanceYaw = 0;
  let flap = 0, nextFlap = 5, sniff = 0, sniffTo = 0, nextSniff = 9;
  let walk = null;          // { from, s }: how far along the walk
  const phases = { L: 0, R: 0.5 };
  const legs = rig.legs.map((l) => {
    const name = l.ft.name, left = /L$/.test(name), hind = /^foot|H[LR]$/.test(name);
    return { l, hind, off: (hind ? 0 : 0.25) + (left ? 0 : 0.5), rest: l.ft.rest.clone(), neutral: l.ft.rest.clone(), was: 1 };
  });
  // Mid-stride, each foot is under its own hip or shoulder.
  for (const g of legs) g.neutral.z = g.l.up.rest.z + (g.hind ? 0.05 : tri ? -0.2 : 0.12);
  void phases;
  const life = {
    /** How far from its place, behind it (negative), while it walks. */
    get offset() { return walk ? -walk.left : 0; },
    get walking() { return !!walk; },
    startWalk(distance) { walk = { left: distance, total: distance, cycle: 0, v: 0 }; },
    stopWalk() { walk = null; },
    /** `eye`: the visitor's eyes in the animal's frame. `amount` 0..1: how alive (0 = the skeleton's own pose). */
    update(dt, eye, amount) {
      t += dt;
      rig.reset();
      if (amount <= 0) {
        rig.apply();
        return;
      }
      const A = amount, b = Math.sin(t * (tri ? 1.25 : 1.05));
      const breath = b > 0 ? b ** 0.8 : -((-b) ** 1.2);

      // ---- walking
      let w = 0, cyc = 0;
      if (walk) {
        const speed = gait.stride / gait.time;
        const slow = clamp(walk.left / 1.1, 0.12, 1);
        walk.v += (speed * slow - walk.v) * Math.min(1, dt * 1.5);
        walk.left -= walk.v * dt;
        walk.cycle += (walk.v * dt) / gait.stride;
        cyc = walk.cycle;
        w = smooth((walk.total - walk.left) / 0.5) * smooth(walk.left / 0.75);
        if (walk.left <= 0.004) walk = null;
      }

      // ---- the body
      const m = rig.J.root.move, sway = drift(t * 0.8, 1), fore = drift(t * 0.6, 4);
      m.set(0.028 * sway * A, (0.006 * breath - 0.012 - 0.006 * Math.abs(sway)) * A, 0.03 * fore * A);
      let hipRoll = 0.012 * sway * A, hipYaw = 0.01 * fore * A, chestYaw = 0, dip = 0;
      if (w > 0) {
        const c = cyc * Math.PI * 2;
        m.y += w * (-0.03 + 0.018 * Math.sin(c * 2 + 0.6));
        m.x += w * 0.045 * Math.sin(c + 0.9);
        hipRoll += w * 0.03 * Math.sin(c + 0.4);
        hipYaw += w * 0.035 * Math.sin(c);
        chestYaw = -w * 0.05 * Math.sin(c - 0.5);
        dip = w * 0.03 * Math.sin(c * 2 - 0.6);
      }
      rig.turn('hips', 0.004 * breath * A, hipYaw, hipRoll);
      rig.turn('chest', 0.006 * breath * A, chestYaw - hipYaw * 0.5, -hipRoll * 0.6);
      const S = rig.J.belly.node.scaling, k = (0.5 + 0.5 * breath) * A;
      S.set(1 + 0.028 * k, 1 + 0.018 * k, 1);

      // ---- looking: at the visitor when near enough and ahead, now and then at something else
      if ((glanceFor -= dt) < 0) {
        glance = glance ? 0 : 1;
        glanceFor = glance ? 2.5 + Math.random() * 3 : 7 + Math.random() * 9;
        glanceYaw = (Math.random() - 0.5) * 0.9;
      }
      const h = rig.J.head.rest;
      let wantY = 0.25 * drift(t * 0.5, 2), wantP = 0.03;
      if (eye && !walk) {
        const ex = eye.x - h.x, ey = eye.y - h.y - 0.1, ez = eye.z - (h.z - 1.2), far = Math.hypot(ex, ez), at = Math.atan2(ex, ez);
        if (far < 16 && Math.abs(at) < 1.9 && !glance) {
          // It turns an eye to you more than its nose: its eyes are at the sides.
          const see = clamp(at * 0.72, -0.62, 0.62);
          wantY = see;
          wantP = clamp(-Math.atan2(ey, far) * 0.5, -0.16, 0.18);
        } else if (glance) wantY = glanceYaw;
      }
      if (walk) wantY = 0.06 * drift(t, 3);
      yawV += ((wantY - yaw) * 2.2 - yawV * 2.6) * dt;
      pitchV += ((wantP - pitch) * 2.2 - pitchV * 2.6) * dt;
      yaw += yawV * dt;
      pitch += pitchV * dt;
      const nod = 0.012 * breath + 0.02 * drift(t * 0.9, 7) + dip;
      rig.turn('neck', (pitch * 0.45 + nod * 0.5) * A, yaw * 0.5 * A, 0);
      rig.turn('head', (pitch * 0.55 + nod) * A, yaw * 0.5 * A, (yaw * 0.12 + 0.02 * drift(t * 0.7, 9)) * A);

      // ---- blinking
      if ((nextBlink -= dt) < 0) {
        blink = 1;
        nextBlink = 2.5 + Math.random() * 5;
      }
      blink = Math.max(0, blink - dt / 0.34);
      lids(Math.sin(Math.min(1, blink) * Math.PI));

      // ---- tail, ears, trunk
      if (tri) {
        const c = w > 0 ? Math.sin(cyc * Math.PI * 2 + 0.5) * 0.09 * w : 0;
        rig.turn('tail1', 0.02 * drift(t, 5), (0.05 * drift(t * 0.9, 6) + c) * A, 0);
        rig.turn('tail2', 0.02 * drift(t, 8), (0.08 * drift(t * 1.1 - 0.5, 6) + c) * A, 0);
        rig.turn('tail3', 0.03 * drift(t, 11), (0.12 * drift(t * 1.3 - 1, 6) + c) * A, 0);
      } else {
        rig.turn('tail1', 0, 0.16 * drift(t * 1.4, 5) * A, 0.1 * drift(t * 2.1, 6) * A);
        rig.turn('tail2', 0.05 * drift(t, 7) * A, 0.25 * drift(t * 2.2, 5) * A, 0.12 * drift(t * 2.6, 6) * A);
        if ((nextFlap -= dt) < 0) {
          flap = 1;
          nextFlap = 4 + Math.random() * 8;
        }
        flap = Math.max(0, flap - dt / 1.6);
        const f = Math.sin(flap * Math.PI * 4) * 0.28 * Math.sin(flap * Math.PI) + 0.05 * drift(t, 3);
        rig.turn('earL', 0, f * A, 0);
        rig.turn('earR', 0, -f * A, 0);
        if ((nextSniff -= dt) < 0) {
          sniffTo = sniffTo ? 0 : 1;
          nextSniff = sniffTo ? 3.5 + Math.random() * 2 : 10 + Math.random() * 10;
        }
        sniff += (sniffTo - sniff) * Math.min(1, dt * 0.9);
        for (let i = 0; i < 8; i++) {
          const u = i / 7, d = t - u * 0.9;
          const pit = (0.03 + 0.05 * u) * drift(d * 1.3, 2) - sniff * (i < 3 ? 0.13 : i < 6 ? 0.16 : -0.22) + (w > 0 ? 0.03 * w * Math.sin(cyc * Math.PI * 4 - u * 2) : 0);
          const ya = (0.02 + 0.05 * u) * drift(d * 1.1, 8) + sniff * yaw * 0.1;
          rig.turn(`tr${i}`, pit * A, ya * A, ((0.02 + 0.05 * u) * drift(d, 5) + (w > 0 ? 0.05 * w * Math.sin(cyc * Math.PI * 2 - u * 2) : 0)) * A);
        }
      }

      // ---- the feet
      for (const g of legs) {
        const F = g.l.foot;
        F.copyFrom(g.rest);
        if (w <= 0) continue;
        const ph = (cyc + g.off) % 1, st = gait.stride;
        let z, y = 0, tilt = 0;
        if (ph < gait.duty) z = st * (gait.duty / 2 - ph);
        else {
          const u = (ph - gait.duty) / (1 - gait.duty), e = u * u * (3 - 2 * u);
          z = st * (-gait.duty / 2 + gait.duty * e);
          y = gait.lift * Math.sin(Math.PI * u ** 0.85);
          tilt = 0.55 * Math.sin(Math.PI * u) * (1 - u);
        }
        if (g.was >= gait.duty && ph < gait.duty) onStep?.(w);
        g.was = ph;
        F.z = g.rest.z + (g.neutral.z + z - g.rest.z) * w;
        F.y = g.rest.y + y * w;
        Quaternion.RotationYawPitchRollToRef(0, tilt * w, 0, g.l.turn);
      }
      rig.apply();
    },
  };
  return life;
}
void Vector3;
