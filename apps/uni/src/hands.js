// The headset's hands. Grip (or pinch, with bare hands): take hold of everything and move it; with both, turn it and make
// it bigger or smaller. Sticks: left flies, right turns and zooms; with one hand, its stick flies and turns, and zooms
// while the grip is held. A quick press of the trigger on the open sky points something out.
import { Quaternion, Ray, Vector3 } from '@babylonjs/core';

const DEAD = 0.15;
const stick = (mc) => mc?.getComponent('xr-standard-thumbstick')?.axes ?? { x: 0, y: 0 };
const pressed = (mc, id) => !!mc?.getComponent(id)?.pressed;

export function createHands(scene, map, { point, flying }) {
  const was = {};            // each side: was the trigger, the grip down; what a press began with
  let held = [], base = null, snapped = false;
  const aim = { left: null, right: null };
  const back = new Quaternion();
  const toHome = (v) => v.subtract(map.home).applyRotationQuaternionInPlace(back);

  function begin() {
    base = held.length ? { hands: held.map((h) => ({ p: h.p.clone(), q: h.q.clone() })), at: map.at.clone(), turn: map.turn.clone(), scale: map.scale } : null;
  }

  function frame(rig, dt) {
    Quaternion.InverseToRef(map.yaw, back);
    const one = rig.comfort?.oneHand?.() ?? null;
    const now = [];
    let fly = null, spin = 0, zoom = 0;
    const tracked = rig.xr.baseExperience.featuresManager.getEnabledFeature('xr-hand-tracking');
    aim.left = aim.right = null;
    for (const source of rig.xr.input.controllers) {
      const side = source.inputSource.handedness;
      if (side !== 'left' && side !== 'right') continue;
      const mc = source.motionController, node = source.grip ?? source.pointer;
      const w = (was[side] ??= { grip: false, trigger: false, t: 0, p: new Vector3(), free: false });
      const bare = !!source.inputSource.hand;
      const p = new Vector3(), q = new Quaternion();
      node.computeWorldMatrix(true);
      node.getWorldMatrix().decompose(undefined, q, p);
      const hit = rig.xr.pointerSelection?.getMeshUnderPointer(source.uniqueId);
      aim[side] = { source, p, q, hit };
      let trigger = pressed(mc, mc?.getMainComponent?.()?.id ?? 'xr-standard-trigger');
      if (bare) {
        // Thumb and finger together; a Quest with no hands in view reports every joint at one point.
        const h = tracked?.getHandByControllerId(source.uniqueId);
        trigger = false;
        if (h) {
          const j = (n) => h.getJointMesh(n).position;
          const real = Vector3.Distance(j('wrist'), j('middle-finger-tip')) > 0.04;
          trigger = real && Vector3.Distance(j('thumb-tip'), j('index-finger-tip')) < (w.trigger ? 0.032 : 0.018);
          if (real) p.copyFrom(j('index-finger-tip'));
        }
      }
      const grip = !bare && pressed(mc, 'xr-standard-squeeze');
      if (trigger && !w.trigger) {
        w.t = performance.now();
        w.p.copyFrom(p);
        w.free = !hit;
        w.pulled = false;
      }
      // Pulled along with the trigger held, it's taken hold of too.
      if (trigger && w.free && !w.pulled && (Vector3.Distance(p, w.p) > 0.035)) w.pulled = true;
      if (!trigger && w.trigger && w.free && !w.pulled && performance.now() - w.t < 450) {
        const ray = rayOf(source);
        point(ray.origin, ray.direction, source);
      }
      // A grip on the card moves the card, not the sky (menu.js).
      if (grip && !w.grip) w.sky = !hit;
      w.grip = grip;
      w.trigger = trigger;
      if ((grip && w.sky) || (trigger && w.free && w.pulled)) now.push({ side, p: toHome(p), q: back.multiply(q), source });
      const s = stick(mc);
      if (side === (one ?? 'left')) {
        if (one && grip) {
          if (Math.abs(s.y) > DEAD) zoom = -s.y;
        } else {
          const x = one ? 0 : s.x;
          if (Math.hypot(x, s.y) > DEAD) {
            const f = rig.camera.getDirection(Vector3.Forward()), r = rig.camera.getDirection(Vector3.Right());
            const k = Math.hypot(x, s.y);
            fly = f.scale(-s.y * k).add(r.scale(x * k));
          }
        }
      }
      if (side === (one ?? 'right') && !(one && grip)) {
        if (Math.abs(s.x) > 0.7 && Math.abs(s.x) > Math.abs(s.y)) {
          if (!snapped) spin = Math.sign(s.x) * (Math.PI / 6);
          snapped = true;
        } else if (Math.abs(s.x) < 0.3) snapped = false;
        if (!one && Math.abs(s.y) > 0.25 && Math.abs(s.y) > Math.abs(s.x)) zoom = -s.y;
      }
    }
    // ---- holding it
    const same = now.length === held.length && now.every((h, i) => h.side === held[i].side);
    held = now;
    if (!same) {
      begin();
      if (held.length) { map.stop(); try { held.at(-1).source.motionController?.pulse(0.3, 25); } catch {} }
    }
    if (base) {
      if (held.length === 1) {
        const [a] = base.hands, [b] = held;
        // It moves with the hand, and turns with the hand's turning from side to side.
        const d = b.q.multiply(Quaternion.Inverse(a.q));
        const f = Vector3.Forward().applyRotationQuaternionInPlace(a.q), g = f.applyRotationQuaternion(d);
        const yaw = Math.atan2(g.x, g.z) - Math.atan2(f.x, f.z);
        const r = Quaternion.RotationAxis(Vector3.Up(), Math.abs(f.y) < 0.9 ? yaw : 0);
        map.turn.copyFrom(r.multiply(base.turn));
        map.at.copyFrom(base.at.subtract(a.p).applyRotationQuaternionInPlace(r).addInPlace(b.p));
      } else {
        const v0 = base.hands[1].p.subtract(base.hands[0].p), v1 = held[1].p.subtract(held[0].p);
        const k = v1.length() / Math.max(0.03, v0.length());
        const wanted = Math.max(1.2, Math.min(6e10, base.scale / k)), real = base.scale / wanted;
        const r = new Quaternion();
        Quaternion.FromUnitVectorsToRef(v0.normalize(), v1.normalize(), r);
        const m0 = base.hands[0].p.add(base.hands[1].p).scaleInPlace(0.5), m1 = held[0].p.add(held[1].p).scaleInPlace(0.5);
        map.scale = wanted;
        map.turn.copyFrom(r.multiply(base.turn));
        map.at.copyFrom(base.at.subtract(m0).scaleInPlace(real).applyRotationQuaternionInPlace(r).addInPlace(m1));
      }
    }
    if (fly && !held.length) map.slide(fly.scaleInPlace(-flying() * dt));
    if (spin) map.spinAbout(Quaternion.RotationAxis(Vector3.Up(), -spin));
    if (zoom) {
      map.rebase(rig.camera.globalPosition.add(rig.headForward().scale(1.6)));
      map.zoom(Math.exp(zoom * dt * 1.3));
    }
    return { one };
  }
  const rays = new WeakMap();
  function rayOf(source) {
    let r = rays.get(source);
    if (!r) {
      r = new Ray(Vector3.Zero(), Vector3.Forward());
      rays.set(source, r);
    }
    source.getWorldPointerRayToRef(r);
    return r;
  }
  return { frame, aim, rayOf, get holding() { return held.length > 0; } };
}
