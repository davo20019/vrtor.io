// One world close enough to hold, with its moons; in the headset you take it with the grip or the trigger.
import { Quaternion, Vector3 } from '@babylonjs/core';
import { BODIES } from './bodies.js';
import { PERIODS } from './orbits.js';

export const HAND = new Vector3(0, 1.36, 0.78);
const LIGHTS = [
  ['from the side', new Vector3(-0.8, 0.32, -0.55)],
  ['from in front', new Vector3(-0.25, 0.3, -1)],
  ['from behind', new Vector3(-0.35, 0.3, 0.95)],
  ['at the edge', new Vector3(-0.9, 0.2, 0.5)],
];
/** Sharp maps kept at once. */
const KEEP = 2;

const sizeOf = (id) => (id === 'saturn' ? 0.12 : id === 'sun' ? 0.16 : 0.17);

export function createHold(scene, worlds) {
  let id = null, light = 0, grabbed = false;
  const kept = [];
  const turn = new Quaternion();

  const moonsOf = () => BODIES[id]?.moons ?? [];

  return {
    get id() { return id; },
    get world() { return id && worlds.get(id); },
    get light() { return light; },
    get radius() { return id ? sizeOf(id) : 0.17; },
    moonsOf,
    set grabbed(on) { grabbed = on; },
    enter(next, lightTo = 0) {
      this.exit();
      id = next;
      light = lightTo;
      const w = worlds.get(id);
      w.setVisible(true);
      w.setDetail('fine');
      w.setAxis('shown');
      w.glow?.setEnabled(true);
      if (id === 'sun') w.mat.setFloat('fine', 20);
      else w.mat.setFloat('ambient', 0.0015);
      this.reset();
      // Start on a face worth seeing: the map's middle, or the one given, towards you.
      w.spin = -Math.PI / 2 - ((BODIES[id].face ?? 0) * Math.PI) / 180;
      for (const m of moonsOf()) {
        worlds.get(m).setVisible(true);
        worlds.get(m).setDetail('mid');
        worlds.get(m).setAxis('shown');
      }
      w.sharpen();
      const at = kept.indexOf(id);
      if (at >= 0) kept.splice(at, 1);
      kept.push(id);
      while (kept.length > KEEP) worlds.get(kept.shift()).soften();
    },
    exit() {
      if (!id) return;
      const w = worlds.get(id);
      w.setAlt(false);
      w.setVisible(false);
      w.root.rotationQuaternion.copyFromFloats(0, 0, 0, 1);
      for (const m of moonsOf()) worlds.get(m).setVisible(false);
      id = null;
      grabbed = false;
    },
    /** Back in front of you, at its first size, the right way up. */
    reset() {
      const w = worlds.get(id);
      w.root.rotationQuaternion.copyFromFloats(0, 0, 0, 1);
      w.place(HAND, sizeOf(id));
    },
    turnLight() {
      light = (light + 1) % LIGHTS.length;
    },
    lightName: () => LIGHTS[light][0],
    update(dt, time) {
      if (!id) return;
      const w = worlds.get(id);
      w.sun.copyFrom(LIGHTS[light][1]).normalize();
      if (!grabbed) {
        const s = BODIES[id].spin;
        w.spin += dt * Math.sign(s) * (id === 'sun' ? 0.012 : Math.abs(s) > 2000 ? 0.02 : 0.07);
      }
      w.drift = -time * 0.0006;
      const r = w.root.scaling.x;
      w.root.rotationQuaternion.multiplyToRef(w.frame.rotationQuaternion, turn);
      moonsOf().forEach((m, i) => {
        const mw = worlds.get(m);
        const way = m === 'triton' ? -1 : 1;
        const a = 0.7 + i * 1.9 + way * time * 0.22 * (PERIODS[moonsOf()[0]] / PERIODS[m]) ** 0.6;
        const d = (id === 'saturn' ? 2.75 : id === 'jupiter' ? 1.75 : 2.6) + i * (id === 'saturn' ? 0.7 : 0.5);
        const p = new Vector3(Math.cos(a) * d * r, 0, Math.sin(a) * d * r).applyRotationQuaternion(turn);
        if (p.z < 0) {
          // On your side it keeps clear of your face; a big moon dips below the globe so it doesn't hide it.
          if (BODIES[m].R > BODIES[id].R * 0.1) p.y += 0.5 * p.z;
          p.z *= 0.3;
        }
        mw.place(p.addInPlace(w.root.position), Math.max(0.006, (BODIES[m].R / BODIES[id].R) * r), 0.03);
        mw.sun.copyFrom(w.sun);
        mw.spin = a + Math.PI / 2;
      });
    },
  };
}

/**
 * Taking the held world with a controller: the grip or the trigger, with the ray on it or the hand at it. One hand
 * carries and turns it, two also make it bigger and smaller. The card keeps its own grip (menu.js).
 */
export function enableGrab(scene, rig, hold, isOn) {
  const hands = [];   // { source, how: 'ray' | 'hand' }
  let base = null;
  const nodeOf = (h) => (h.how === 'hand' ? h.source.grip ?? h.source.pointer : h.source.pointer);
  const pose = (h) => {
    const n = nodeOf(h);
    n.computeWorldMatrix(true);
    const q = new Quaternion(), p = new Vector3();
    n.getWorldMatrix().decompose(undefined, q, p);
    return { p, q };
  };
  function start() {
    hold.grabbed = hands.length > 0;
    const w = hold.world;
    base = hands.length && w ? { hands: hands.map(pose), pos: w.root.position.clone(), rot: w.root.rotationQuaternion.clone(), size: w.root.scaling.x } : null;
  }
  function drop(source) {
    const i = hands.findIndex((h) => h.source === source);
    if (i < 0) return;
    hands.splice(i, 1);
    start();
  }
  rig.xr.input.onControllerAddedObservable.add((source) => {
    source.onMotionControllerInitObservable.add((mc) => {
      for (const part of ['xr-standard-squeeze', 'xr-standard-trigger']) {
        mc.getComponent(part)?.onButtonStateChangedObservable.add((c) => {
          if (!c.changes.pressed) return;
          if (!c.pressed) return drop(source);
          const w = hold.world;
          if (!w || !isOn() || hands.some((h) => h.source === source)) return;
          const hand = (source.grip ?? source.pointer).getAbsolutePosition();
          const near = Vector3.Distance(hand, w.root.position) < w.root.scaling.x + 0.07;
          const aimed = rig.xr.pointerSelection?.getMeshUnderPointer(source.uniqueId)?.metadata?.world === w.id;
          if (!near && !aimed) return;
          hands.push({ source, how: near ? 'hand' : 'ray' });
          try { mc.pulse(0.3, 30); } catch {}
          start();
        });
      }
    });
  });
  rig.xr.input.onControllerRemovedObservable.add(drop);

  scene.onBeforeRenderObservable.add(() => {
    if (!base) return;
    const w = hold.world;
    if (!w || !isOn() || !rig.inXr()) {
      hands.length = 0;
      base = null;
      hold.grabbed = false;
      return;
    }
    const now = hands.map(pose);
    const root = w.root;
    if (now.length === 1) {
      const [a] = base.hands, [b] = now;
      const d = b.q.multiply(Quaternion.Inverse(a.q));
      root.rotationQuaternion.copyFrom(d.multiply(base.rot));
      root.position.copyFrom(base.pos.subtract(a.p).applyRotationQuaternion(d).addInPlace(b.p));
    } else {
      const was = base.hands[1].p.subtract(base.hands[0].p), is = now[1].p.subtract(now[0].p);
      const k = Math.max(0.05, Math.min(0.6, (base.size * is.length()) / Math.max(0.02, was.length()))) / base.size;
      const d = new Quaternion();
      Quaternion.FromUnitVectorsToRef(was.normalize(), is.normalize(), d);
      const mid0 = base.hands[0].p.add(base.hands[1].p).scaleInPlace(0.5), mid = now[0].p.add(now[1].p).scaleInPlace(0.5);
      root.rotationQuaternion.copyFrom(d.multiply(base.rot));
      root.position.copyFrom(base.pos.subtract(mid0).scaleInPlace(k).applyRotationQuaternion(d).addInPlace(mid));
      root.scaling.setAll(base.size * k);
    }
  });
}
