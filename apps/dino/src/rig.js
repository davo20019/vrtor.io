// Moving an animal by its joints. All in the animal's own frame, in metres: x its left, y up, z ahead.
import { Quaternion, Vector3 } from '@babylonjs/core';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ID = Quaternion.Identity();

/** The shortest turn from direction a to direction b (unit vectors). */
function turnTo(a, b, out) {
  const d = Vector3.Dot(a, b);
  out.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x, 1 + d);
  return out.normalize();
}

/**
 * `rest`: { name: [x, y, z] } joint places; `nodes`: the model's nodes by name; `parents`: { name: parent };
 * `legs`: [{ up, lo, ft, bend }] with `bend` +1 for a knee that points ahead and -1 for an elbow that points back.
 */
export function createRig({ rest, nodes, parents, legs }) {
  const order = Object.keys(rest);
  const J = {};
  for (const n of order) {
    const p = parents[n] ? rest[parents[n]] : [0, 0, 0];
    const node = nodes[n];
    node.rotationQuaternion = Quaternion.Identity();
    J[n] = {
      name: n, node, parent: parents[n] ? J[parents[n]] : null,
      rest: new Vector3(...rest[n]), off: new Vector3(rest[n][0] - p[0], rest[n][1] - p[1], rest[n][2] - p[2]),
      q: Quaternion.Identity(), move: new Vector3(), Q: Quaternion.Identity(), P: new Vector3(),
    };
  }
  const IK = legs.map(({ up, lo, ft, bend }) => {
    const a = J[up].rest, b = J[lo].rest, c = J[ft].rest;
    const ab = b.subtract(a), bc = c.subtract(b);
    const line = c.subtract(a).normalize();
    const pole = ab.subtract(line.scale(Vector3.Dot(ab, line)));
    if (pole.length() < 0.06 || pole.z * bend < 0) pole.addInPlaceFromFloats(0, 0, 0.12 * bend);
    return { up: J[up], lo: J[lo], ft: J[ft], L1: ab.length(), L2: bc.length(), d1: ab.normalizeToNew(), d2: bc.normalizeToNew(), pole: pole.normalize(), foot: new Vector3(), turn: Quaternion.Identity() };
  });
  const t1 = new Vector3(), t2 = new Vector3(), q1 = new Quaternion(), q2 = new Quaternion(), qi = new Quaternion();

  function place(j) {
    const p = j.parent;
    j.off.addToRef(j.move, t1);
    if (p) {
      t1.rotateByQuaternionToRef(p.Q, t1);
      p.P.addToRef(t1, j.P);
      p.Q.multiplyToRef(j.q, j.Q);
    } else {
      j.P.copyFrom(t1);
      j.Q.copyFrom(j.q);
    }
  }

  return {
    J, legs: IK,
    /** Every joint back where the skeleton has it. */
    reset() {
      for (const n of order) {
        J[n].q.copyFrom(ID);
        J[n].move.setAll(0);
      }
      for (const l of IK) {
        l.foot.copyFrom(l.ft.rest);
        l.turn.copyFrom(ID);
      }
    },
    /** Sets a joint's turn (radians; x nods down, y turns to its left, z leans to its right). */
    turn(n, x, y, z) { Quaternion.RotationYawPitchRollToRef(y, x, z, J[n].q); },
    /** Works out where everything goes: bodies first, then each leg so that its foot stands where it should. */
    apply() {
      for (const n of order) place(J[n]);
      for (const l of IK) {
        const H = l.up.P;
        l.foot.subtractToRef(H, t1);
        let d = t1.length();
        const reach = l.L1 + l.L2 - 0.002;
        t1.scaleInPlace(1 / d);
        d = clamp(d, Math.abs(l.L1 - l.L2) + 0.02, reach);
        const a = (l.L1 * l.L1 - l.L2 * l.L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l.L1 * l.L1 - a * a));
        const k = Vector3.Dot(l.pole, t1);
        // the knee, from the hip
        t2.set(t1.x * a + (l.pole.x - t1.x * k) * h, t1.y * a + (l.pole.y - t1.y * k) * h, t1.z * a + (l.pole.z - t1.z * k) * h);
        const kx = t2.x, ky = t2.y, kz = t2.z;
        t2.normalize();
        turnTo(l.d1, t2, q1);
        t2.set(t1.x * d - kx, t1.y * d - ky, t1.z * d - kz).normalize();
        turnTo(l.d2, t2, q2);
        l.up.parent.Q.conjugateToRef(qi);
        qi.multiplyToRef(q1, l.up.q);
        q1.conjugateToRef(qi);
        qi.multiplyToRef(q2, l.lo.q);
        q2.conjugateToRef(qi);
        qi.multiplyToRef(l.turn, l.ft.q);
      }
      for (const n of order) {
        const j = J[n];
        j.node.rotationQuaternion.copyFrom(j.q);
        j.node.position.set(j.off.x + j.move.x, j.off.y + j.move.y, j.off.z + j.move.z);
      }
    },
  };
}
