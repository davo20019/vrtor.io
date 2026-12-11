// What turns on the station, as on the real one: the outer trusses go round once a lap (the rotary joints, SARJ), each
// wing turns on its mast (BGA), so that the cells face the Sun; the big radiators turn edge-on to it by day, and flat to
// the Earth by night (TRRJ). A part's "rest" place is where NASA's model has it; the station's axes, where it is now.
import { Quaternion, TransformNode, Vector3 } from '@babylonjs/core';

const X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1);
/** As fast as the radiators' joints turn: 45 degrees a minute. */
const TRRJ = (45 * Math.PI) / 180 / 60;

/** `defs`: station.json's parts; 0 is all that stays still. */
export function createParts(defs, root, scene) {
  const parts = defs.map((def) => {
    const node = def.kind ? new TransformNode(`part-${def.name}`, scene) : root;
    if (def.kind) {
      node.parent = root;
      node.rotationQuaternion = Quaternion.Identity();
    }
    // Where a rest place is now: turned by `q`, then moved by `t`.
    return { ...def, node, q: Quaternion.Identity(), back: Quaternion.Identity(), t: new Vector3(), angle: 0 };
  });
  const qx = new Quaternion(), qz = new Quaternion(), pivot = new Vector3(), turned = new Vector3();
  return {
    list: parts,
    /** Puts every part as it is with the Sun at `sun` (station axes); `seconds` of the station's time since last time, or `snap`. */
    aim(sun, seconds, snap, day) {
      Quaternion.RotationAxisToRef(X, Math.atan2(sun.z, sun.y), qx);
      for (const p of parts) {
        if (!p.kind) continue;
        pivot.setAll(0);
        if (p.at) pivot.set(p.at[0], p.at[1], 0);
        if (p.kind === 'truss') p.q.copyFrom(qx);
        else if (p.kind === 'wing') {
          Quaternion.RotationAxisToRef(Z, p.face * Math.acos(Math.max(-1, Math.min(1, p.face * sun.x))), qz);
          qx.multiplyToRef(qz, p.q);
        } else {
          // Their faces' way out, (-sin, cos) of the angle, square to the Sun.
          const want = day ? Math.atan(sun.y / (Math.abs(sun.x) < 0.02 ? 0.02 : sun.x)) : 0;
          const most = TRRJ * Math.abs(seconds);
          p.angle = snap ? want : p.angle + Math.max(-most, Math.min(most, want - p.angle));
          Quaternion.RotationAxisToRef(Z, p.angle, p.q);
        }
        Quaternion.InverseToRef(p.q, p.back);
        // About the pivot: a wing's is carried round by the truss it stands on.
        if (p.kind === 'wing') {
          pivot.applyRotationQuaternionToRef(qz, turned);
          pivot.subtractToRef(turned, p.t);
          p.t.applyRotationQuaternionInPlace(qx);
        } else {
          pivot.applyRotationQuaternionToRef(p.q, turned);
          pivot.subtractToRef(turned, p.t);
        }
        p.node.rotationQuaternion.copyFrom(p.q);
        p.node.position.copyFrom(p.t);
      }
    },
    /** A place in the station's axes, as it would be with part `i` at rest; and back. */
    rest(i, v, out) {
      const p = parts[i];
      if (!p.kind) return out.copyFrom(v);
      return v.subtractToRef(p.t, out).applyRotationQuaternionInPlace(p.back);
    },
    now(i, v, out) {
      const p = parts[i];
      if (!p.kind) return out.copyFrom(v);
      return v.applyRotationQuaternionToRef(p.q, out).addInPlace(p.t);
    },
  };
}
