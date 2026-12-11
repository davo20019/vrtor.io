// What your body tells you: how fast you can walk where there is a third of the air, your boots coming down, your breath going
// faster for it and blowing away white, a gust shaking your hands.
import { Vector3 } from '@babylonjs/core';

export function createFeel({ sound, wind, puffs, groundAt, place, rig }) {
  let exertion = 0, gone = 0, foot = 1, buzz = 0, phase = 0;
  const was = new Vector3(NaN, 0, 0), fwd = new Vector3(), up = new Vector3(), tmp = new Vector3(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pulse = (hand, v, ms) => {
    for (const c of rig()?.xr.input.controllers ?? []) if (!hand || c.inputSource.handedness === hand) { try { c.motionController?.pulse(v, ms)?.catch?.(() => undefined); } catch { /* no motor in it */ } }
  };
  return {
    get exertion() { return exertion; },
    pulse,
    /** How fast you can walk here now, m/s. */
    pace: () => place().pace * (1 - 0.3 * exertion),
    /** How far the eyes rise and dip as you walk (screens only: in a headset your own do). */
    get bob() { return still ? 0 : Math.sin(phase) * 0.014; },
    step(dt, camera, inXr) {
      const p = camera.globalPosition, here = place();
      camera.getDirectionToRef(Vector3.Forward(), fwd);
      camera.getDirectionToRef(Vector3.Up(), up);
      const d = Number.isNaN(was.x) ? 0 : Math.hypot(p.x - was.x, p.z - was.z);
      was.copyFrom(p);
      if (d > 0.8) gone = here.stride * 0.7;           // set down somewhere else: one boot, then the other
      else {
        gone += d;
        phase += (d / here.stride) * Math.PI * 2;
        const effort = d / Math.max(dt, 1e-3) > 0.25 ? 1 : 0;
        exertion += (effort * here.thin * 1.3 - exertion) * Math.min(1, dt / (effort ? 5 : 11));
        exertion = Math.min(1, Math.max(0, exertion));
      }
      if (gone >= here.stride) {
        gone = 0;
        foot = -foot;
        const l = Math.hypot(fwd.x, fwd.z) || 1, x = p.x + (fwd.z / l) * 0.11 * foot, z = p.z - (fwd.x / l) * 0.11 * foot, y = groundAt(x, z) ?? p.y - 1.6;
        sound.foot(x, y, z, here.stony);
        pulse(foot > 0 ? 'right' : 'left', 0.22, 35);
      }
      const did = sound.step({ position: p, forward: fwd, up }, exertion);
      if (did === 'out' && here.cold) {
        tmp.copyFrom(fwd).scaleInPlace(0.20).addInPlaceFromFloats(p.x, p.y - 0.11, p.z);
        puffs.breath(tmp, fwd, inXr ? 0.65 : 1);
      }
      // a hard gust, in your hands
      buzz -= dt;
      if (inXr && buzz < 0 && wind.ratio > 1.4 && wind.speed > 9) { buzz = 0.09 + Math.random() * 0.12; pulse(null, Math.min(0.16, 0.10 * (wind.ratio - 1.0)), 45); }
    },
  };
}
