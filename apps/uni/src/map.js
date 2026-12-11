// The map of everything, and where you are in it. One frame (assets-src/uni/build_data.py): light years from the Sun.
// `focus` is the place in it that sits at `at` in front of you, a metre of your room is `scale` light years, and `turn`
// is which way round it is. All of it is worked out in doubles; only the results are handed to the graphics card.
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core';

export const ease = (t) => t * t * (3 - 2 * t);
export const smooth = (a, b, x) => ease(Math.max(0, Math.min(1, (x - a) / (b - a))));

export function createMap() {
  const map = {
    focus: [0, 0, 0],
    scale: 3,
    turn: Quaternion.Identity(),
    at: new Vector3(),
    /** Where your eyes were when you came, and which way you faced: what `at` and `turn` are measured from. */
    home: new Vector3(0, 1.5, 0),
    yaw: Quaternion.Identity(),
    // Worked out by update():
    q: Quaternion.Identity(),
    anchor: new Vector3(),
    log: 0,
  };
  let trip = null;
  const tmp = new Vector3();

  map.update = (dt) => {
    if (trip) {
      trip.t = Math.min(1, trip.t + dt / trip.seconds);
      const e = ease(trip.t);
      map.scale = Math.exp(trip.s0 + (trip.s1 - trip.s0) * e);
      const a = Math.exp(trip.s0), b = Math.exp(trip.s1);
      // Pulling back, the place slides off steadily in your view, not in light years.
      const w = Math.abs(trip.s1 - trip.s0) < 0.05 ? e : Math.max(0, Math.min(1, (map.scale - a) / (b - a)));
      for (let i = 0; i < 3; i++) map.focus[i] = trip.f0[i] + (trip.f1[i] - trip.f0[i]) * w;
      Quaternion.SlerpToRef(trip.q0, trip.q1, e, map.turn);
      Vector3.LerpToRef(trip.a0, trip.a1, e, map.at);
      if (trip.t >= 1) {
        const done = trip.done;
        trip = null;
        done?.();
      }
    }
    map.yaw.multiplyToRef(map.turn, map.q);
    map.at.applyRotationQuaternionToRef(map.yaw, map.anchor).addInPlace(map.home);
    map.log = Math.log10(map.scale);
  };
  /** Glides to a view. */
  map.go = ({ focus = map.focus, scale = map.scale, turn = map.turn, at = map.at }, { seconds = null, done = null } = {}) => {
    const s0 = Math.log(map.scale), s1 = Math.log(scale);
    const span = Math.abs(s1 - s0) / Math.LN10;
    const len = seconds ?? Math.min(8, Math.max(1.6, 1.2 + span * 1.15));
    trip = { t: 0, seconds: len, s0, s1, f0: [...map.focus], f1: [...focus], q0: map.turn.clone(), q1: turn.clone(), a0: map.at.clone(), a1: at.clone(), done };
  };
  map.jump = (v) => {
    map.go(v, { seconds: 1e-6 });
    map.update(1);
  };
  map.stop = () => { trip = null; };
  Object.defineProperty(map, 'moving', { get: () => !!trip });
  /** Whether you are (or will be, when it's done moving) in the midst of it, not looking at it. */
  Object.defineProperty(map, 'inside', { get: () => (trip ? trip.a1 : map.at).length() < 0.3 });

  /** Where a place in the map is in the room. */
  map.toRoom = (p, out = new Vector3()) => {
    out.set((p[0] - map.focus[0]) / map.scale, (p[1] - map.focus[1]) / map.scale, (p[2] - map.focus[2]) / map.scale);
    return out.applyRotationQuaternionInPlace(map.q).addInPlace(map.anchor);
  };
  /** What place in the map a point of the room is. */
  map.toMap = (v) => {
    tmp.copyFrom(v).subtractInPlace(map.anchor).applyRotationQuaternionInPlace(Quaternion.Inverse(map.q));
    return [map.focus[0] + tmp.x * map.scale, map.focus[1] + tmp.y * map.scale, map.focus[2] + tmp.z * map.scale];
  };
  /** The matrix that puts data measured in units of `unit` light years, from `origin`, into the room. */
  const s = new Vector3(), t = new Vector3();
  map.matrix = (unit, origin, out) => {
    s.setAll(unit / map.scale);
    map.toRoom(origin, t);
    Matrix.ComposeToRef(s, map.q, t, out);
    return out;
  };
  /** Moves the place by `v` metres of the room. */
  map.slide = (v) => {
    trip = null;
    tmp.copyFrom(v).applyRotationQuaternionInPlace(Quaternion.Inverse(map.q));
    map.focus[0] -= tmp.x * map.scale;
    map.focus[1] -= tmp.y * map.scale;
    map.focus[2] -= tmp.z * map.scale;
  };
  /** Makes `v`, a point of the room, the one everything turns and grows about; nothing moves. */
  map.rebase = (v) => {
    trip = null;
    map.update(0);
    map.focus = map.toMap(v);
    map.at.copyFrom(v).subtractInPlace(map.home).applyRotationQuaternionInPlace(Quaternion.Inverse(map.yaw));
    map.update(0);
  };
  /** Turns it about `at` by a rotation in the visitor's own frame. */
  map.spin = (q) => {
    trip = null;
    q.multiplyToRef(map.turn, map.turn);
    map.turn.normalize();
  };
  /** Turns everything about the visitor (who turns the other way). */
  map.spinAbout = (q) => {
    map.spin(q);
    map.at.applyRotationQuaternionInPlace(q);
  };
  /** Makes it `k` times bigger about the place in front of you, as far as there's anything to see. */
  map.zoom = (k) => {
    trip = null;
    const away = Math.hypot(...map.focus);
    const least = Math.max(1.2, away * 0.0025), most = 6e10;
    map.scale = Math.max(least, Math.min(most, map.scale / k));
  };
  return map;
}

/** The turn that puts the map's direction `f` straight ahead, with `up` as near upright as can be. */
export function facing(f, up) {
  const z = Vector3.FromArray(f).normalize();
  const y = Vector3.FromArray(up);
  y.subtractInPlace(z.scale(Vector3.Dot(y, z))).normalize();
  const x = Vector3.Cross(y, z);
  return Quaternion.Inverse(Quaternion.RotationQuaternionFromAxis(x, y, z));
}
export const pitch = (a) => Quaternion.RotationAxis(Vector3.Right(), a);
export const yawBy = (a) => Quaternion.RotationAxis(Vector3.Up(), a);
// Celestial directions in the map's frame, for pointing things the way people know them.
const GAL = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.4448296300, 0.7469822445], [-0.8676661490, -0.1980763734, 0.4559837762]];
export function sky(ra, dec, d = 1) {
  const r = (ra * Math.PI) / 180, q = (dec * Math.PI) / 180;
  const v = [Math.cos(q) * Math.cos(r), Math.cos(q) * Math.sin(r), Math.sin(q)];
  const g = GAL.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
  return [-g[1] * d, g[2] * d, g[0] * d];
}
export const NORTH = sky(0, 90);
