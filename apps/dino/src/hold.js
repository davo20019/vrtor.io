// Taking hold of a loose piece (the Triceratops' skull, a mammoth's tusk) with a controller or a pinch: the grip or the
// trigger, with the ray on it or the hand at it. Let go and it stays where it is for a while, then goes home.
import { Quaternion, TransformNode, Vector3 } from '@babylonjs/core';

const HOME_AFTER = 9;

export function createHold(scene, rig, beast, changed) {
  const hands = new Map();     // source -> { piece, node, p, q }
  const away = new Map();      // mesh -> { pivot, rest, t }
  const q = new Quaternion(), p = new Vector3(), dq = new Quaternion();

  /** A piece, hung from a pivot at its own middle so that it turns about that. */
  function pivotOf(mesh) {
    let a = away.get(mesh);
    if (a) return a;
    const pivot = new TransformNode('held', scene);
    const c = mesh.getBoundingInfo().boundingBox.centerWorld;
    pivot.position.copyFrom(c);
    pivot.rotationQuaternion = Quaternion.Identity();
    a = { pivot, parent: mesh.parent, t: 0, home: c.clone(), local: mesh.position.clone(), rot: mesh.rotationQuaternion?.clone() ?? null, scale: mesh.scaling.clone() };
    mesh.setParent(pivot);
    away.set(mesh, a);
    return a;
  }
  function home(mesh) {
    const a = away.get(mesh);
    if (!a) return;
    mesh.parent = a.parent;
    mesh.position.copyFrom(a.local);
    mesh.rotationQuaternion = a.rot;
    if (!a.rot) mesh.rotation.setAll(0);
    mesh.scaling.copyFrom(a.scale);
    a.pivot.dispose();
    away.delete(mesh);
  }
  const nodeOf = (s, near) => (near ? s.grip ?? s.pointer : s.pointer);

  function take(source) {
    const b = beast();
    if (!b || b.skinNow > 0) return;
    const hand = (source.grip ?? source.pointer).getAbsolutePosition();
    const aimed = rig.xr.pointerSelection?.getMeshUnderPointer(source.uniqueId)?.metadata;
    let piece = null, near = false;
    for (const [name, m] of Object.entries(b.loose)) {
      const box = m.getBoundingInfo().boundingBox, lo = box.minimumWorld, hi = box.maximumWorld;
      const d = Math.hypot(Math.max(lo.x - hand.x, 0, hand.x - hi.x), Math.max(lo.y - hand.y, 0, hand.y - hi.y), Math.max(lo.z - hand.z, 0, hand.z - hi.z));
      const key = aimed?.beast === b.kind ? aimed.part.key : '';
      const ray = name === key || (name === 'skull' && ['face', 'horn', 'nose', 'beak', 'frill'].includes(key));
      if (d < 0.04 || ray) {
        piece = m;
        near = d < 0.04;
        if (ray) break;
      }
    }
    if (!piece) return;
    const a = pivotOf(piece);
    a.t = 0;
    const n = nodeOf(source, near);
    n.computeWorldMatrix(true);
    n.getWorldMatrix().decompose(undefined, q, p);
    hands.set(source, { piece, n, p: p.clone(), q: q.clone(), at: a.pivot.position.clone(), turn: a.pivot.rotationQuaternion.clone() });
    try { source.motionController?.pulse(0.3, 30); } catch {}
    changed();
  }
  const drop = (source) => hands.delete(source);

  rig.xr.input.onControllerAddedObservable.add((source) => {
    source.onMotionControllerInitObservable.add((mc) => {
      for (const part of ['xr-standard-squeeze', 'xr-standard-trigger']) {
        mc.getComponent(part)?.onButtonStateChangedObservable.add((c) => {
          if (!c.changes.pressed) return;
          if (c.pressed) take(source);
          else drop(source);
        });
      }
    });
  });
  rig.xr.input.onControllerRemovedObservable.add(drop);

  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.05, scene.getEngine().getDeltaTime() / 1000);
    for (const h of hands.values()) {
      const a = away.get(h.piece);
      if (!a) continue;
      h.n.getWorldMatrix().decompose(undefined, q, p);
      Quaternion.InverseToRef(h.q, dq);
      q.multiplyToRef(dq, dq);
      dq.multiplyToRef(h.turn, a.pivot.rotationQuaternion);
      h.at.subtractToRef(h.p, a.pivot.position);
      a.pivot.position.rotateByQuaternionToRef(dq, a.pivot.position);
      a.pivot.position.addInPlace(p);
      a.t = 0;
    }
    if (hands.size) return;
    for (const [mesh, a] of away) {
      if ((a.t += dt) < HOME_AFTER) continue;
      const k = Math.min(1, dt * 2.2);
      Vector3.LerpToRef(a.pivot.position, a.home, k, a.pivot.position);
      Quaternion.SlerpToRef(a.pivot.rotationQuaternion, Quaternion.Identity(), k, a.pivot.rotationQuaternion);
      if (Vector3.Distance(a.pivot.position, a.home) < 0.004) home(mesh);
    }
  });

  return {
    /** Everything back where it belongs, now. */
    putBack() {
      hands.clear();
      for (const m of [...away.keys()]) home(m);
    },
  };
}
