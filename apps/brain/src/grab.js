// Taking what's in front of you with a controller: the grip or the trigger, with the ray on it or the hand at it.
// One hand carries and turns it; two also make it bigger and smaller. Based on apps/sol's.
import { Quaternion, Vector3 } from '@babylonjs/core';

/** current(): { root, radius, min, max } (radius at scaling 1, in the root's parent) or null; free(source, how, down): a press that took nothing. */
export function enableGrab(scene, rig, { current, free }) {
  const hands = [];
  let base = null, what = null;
  const nodeOf = (h) => (h.how === 'hand' ? h.source.grip ?? h.source.pointer : h.source.pointer);
  const inverse = () => what.root.parent.getWorldMatrix().clone().invert();
  function pose(h) {
    const n = nodeOf(h), q = new Quaternion(), p = new Vector3();
    n.computeWorldMatrix(true).multiply(inverse()).decompose(undefined, q, p);
    return { p, q };
  }
  function start() {
    const r = what?.root;
    base = hands.length && r ? { hands: hands.map(pose), pos: r.position.clone(), rot: (r.rotationQuaternion ??= Quaternion.FromEulerVector(r.rotation)).clone(), size: r.scaling.x } : null;
  }
  function drop(source) {
    const i = hands.findIndex((h) => h.source === source);
    if (i < 0) return false;
    hands.splice(i, 1);
    start();
    return true;
  }
  rig.xr.input.onControllerAddedObservable.add((source) => {
    source.onMotionControllerInitObservable.add((mc) => {
      const parts = new Map([[mc.getComponent('xr-standard-squeeze'), 'grip'], [mc.getComponent('xr-standard-trigger') ?? mc.getMainComponent?.(), 'trigger']]);
      for (const [part, how] of parts) part?.onButtonStateChangedObservable.add((c) => {
        if (!c.changes.pressed) return;
        if (!c.pressed) { if (!drop(source)) free(source, how, false); return; }
        if (hands.some((h) => h.source === source)) return;
        if (rig.xr.pointerSelection?.getMeshUnderPointer(source.uniqueId)) return;
        const t = current();
        if (t) {
          const at = t.root.getAbsolutePosition(), r = t.radius * t.root.scaling.x;
          const hand = (source.grip ?? source.pointer).getAbsolutePosition();
          const o = source.pointer.getAbsolutePosition(), d = source.pointer.forward;
          const k = Vector3.Dot(at.subtract(o), d);
          const near = Vector3.Distance(hand, at) < r + 0.08;
          if (near || (k > 0 && Vector3.Distance(o.add(d.scale(k)), at) < r)) {
            if (what !== t) { hands.length = 0; what = t; }
            hands.push({ source, how: near ? 'hand' : 'ray' });
            mc.pulse?.(0.3, 30)?.catch?.(() => undefined);
            start();
            return;
          }
        }
        free(source, how, true);
      });
    });
  });
  rig.xr.input.onControllerRemovedObservable.add(drop);
  scene.onBeforeRenderObservable.add(() => {
    if (!base) return;
    if (current()?.root !== what.root || !rig.inXr()) { hands.length = 0; base = null; return; }
    const now = hands.map(pose), root = what.root;
    if (now.length === 1) {
      const [a] = base.hands, [b] = now, d = b.q.multiply(Quaternion.Inverse(a.q));
      root.rotationQuaternion.copyFrom(d.multiply(base.rot));
      root.position.copyFrom(base.pos.subtract(a.p).applyRotationQuaternion(d).addInPlace(b.p));
      return;
    }
    const was = base.hands[1].p.subtract(base.hands[0].p), is = now[1].p.subtract(now[0].p);
    const k = Math.max(what.min, Math.min(what.max, (base.size * is.length()) / Math.max(0.02, was.length()))) / base.size;
    const d = new Quaternion();
    Quaternion.FromUnitVectorsToRef(was.normalize(), is.normalize(), d);
    const mid0 = base.hands[0].p.add(base.hands[1].p).scaleInPlace(0.5), mid = now[0].p.add(now[1].p).scaleInPlace(0.5);
    root.rotationQuaternion.copyFrom(d.multiply(base.rot));
    root.position.copyFrom(base.pos.subtract(mid0).scaleInPlace(k).applyRotationQuaternion(d).addInPlace(mid));
    root.scaling.setAll(base.size * k);
  });
  return { get busy() { return hands.length > 0; } };
}
