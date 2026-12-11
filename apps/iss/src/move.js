// Moving about with nothing to stand on. You keep still and the station moves: `place` and `turn` are where it is and
// which way round, so that everything near you (your hands, the card) stays with you. `drift` is how fast it passes.
import { Quaternion, Vector3 } from '@babylonjs/core';

/** Your body, as balls (metres below the eyes, radius), for not passing through the station. */
const BODY = [[0, 0.34], [0.45, 0.36]];
const REACH = 0.2, TOP_SPEED = 0.9, PUSH = 0.42;
/** How long the safety tether is (m): NASA's is 85 feet. */
export const TETHER = 25.9;

export function createMover(solid, rails) {
  const place = new Vector3(), turn = Quaternion.Identity(), back = Quaternion.Identity();
  const drift = new Vector3();
  const head = new Vector3();
  const anchor = new Vector3();           // where the tether is hooked, in the station's axes
  let anchored = false, tethered = true;
  const tmp = new Vector3(), tmp2 = new Vector3();

  const toStation = (p, out = new Vector3()) => p.subtractToRef(place, out).applyRotationQuaternionInPlace(back);
  const toRoom = (p, out = new Vector3()) => p.applyRotationQuaternionToRef(turn, out).addInPlace(place);
  const setTurn = (q) => { turn.copyFrom(q).normalize(); Quaternion.InverseToRef(turn, back); };

  /** The nearest handrail to `p` (station axes): how far, and the nearest point of it. */
  function nearestRail(p, out = null) {
    let best = 1e9;
    for (const r of rails) {
      const dx = r[3] - r[0], dy = r[4] - r[1], dz = r[5] - r[2];
      const px = p.x - r[0], py = p.y - r[1], pz = p.z - r[2];
      if (best < 1e8 && Math.abs(px) > best + 14 ) continue;
      const len = dx * dx + dy * dy + dz * dz;
      const t = len > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / len)) : 0;
      const ex = px - dx * t, ey = py - dy * t, ez = pz - dz * t, d = ex * ex + ey * ey + ez * ez;
      if (d < best * best) {
        best = Math.sqrt(d);
        out?.set(r[0] + dx * t, r[1] + dy * t, r[2] + dz * t);
      }
    }
    return best;
  }

  // ---- hands: what each holds, in the station's axes
  const hands = { left: null, right: null };
  const speeds = { left: [], right: [] };
  function canGrab(roomPos) {
    const p = toStation(roomPos, tmp).clone();
    const rail = nearestRail(p);
    if (rail < REACH) return 'rail';
    return solid.distance(p.x, p.y, p.z) < 0.1 ? 'solid' : null;
  }
  function grab(side, roomPos) {
    const what = canGrab(roomPos);
    if (!what) return null;
    hands[side] = { at: toStation(roomPos), pos: roomPos.clone() };
    speeds[side] = [];
    drift.setAll(0);
    anchor.copyFrom(hands[side].at);
    anchored = true;
    return what;
  }
  function release(side) {
    if (!hands[side]) return;
    hands[side] = null;
    if (hands.left || hands.right) return;
    // What you were doing when you let go, you go on doing.
    const s = speeds[side];
    drift.setAll(0);
    if (s.length) {
      for (const v of s) drift.addInPlace(v);
      drift.scaleInPlace(1 / s.length);
    }
    if (drift.length() < 0.06) drift.setAll(0);
    if (drift.length() > TOP_SPEED) drift.scaleInPlace(TOP_SPEED / drift.length());
  }
  const moved = new Vector3(), was = new Vector3();
  function pull(positions, dt) {
    const held = ['left', 'right'].filter((s) => hands[s] && positions[s]);
    if (!held.length) return false;
    was.copyFrom(place);
    if (held.length === 2) {
      const [a, b] = held.map((s) => hands[s].at), [pa, pb] = held.map((s) => positions[s]);
      const v0 = toRoom(b).subtractInPlace(toRoom(a)), v1 = pb.subtract(pa);
      if (v0.length() > 0.12 && v1.length() > 0.12) {
        const q = new Quaternion();
        Quaternion.FromUnitVectorsToRef(v0.normalize(), v1.normalize(), q);
        setTurn(q.multiply(turn));
      }
      const mid = toRoom(a.add(b).scaleInPlace(0.5)).subtractInPlace(place);
      place.copyFrom(pa.add(pb).scaleInPlace(0.5)).subtractInPlace(mid);
    } else {
      const h = hands[held[0]];
      place.copyFrom(positions[held[0]]).subtractInPlace(toRoom(h.at).subtractInPlace(place));
    }
    place.subtractToRef(was, moved);
    for (const s of held) {
      speeds[s].push(moved.scale(1 / Math.max(0.005, dt)));
      if (speeds[s].length > 5) speeds[s].shift();
    }
    return true;
  }

  let bumped = 0;
  function keepOut() {
    bumped = 0;
    for (let k = 0; k < 2; k++) for (const [below, radius] of BODY) {
      tmp.copyFrom(head);
      tmp.y -= below;
      const p = toStation(tmp, tmp2);
      const d = solid.distance(p.x, p.y, p.z);
      if (d >= radius) continue;
      const out = solid.out(p.x, p.y, p.z);
      if (out.lengthSquared() < 0.5) continue;
      out.applyRotationQuaternionInPlace(turn);
      place.subtractInPlace(out.scale(radius - d));
      // The part of the drift that was going in stops; a touch of it comes back.
      const going = Vector3.Dot(drift, out);
      if (going > 0) {
        bumped = Math.max(bumped, going);
        drift.subtractInPlace(out.scale(going * 1.15));
        drift.scaleInPlace(0.94);
      }
    }
  }

  return {
    place, turn, drift, hands, anchor, toStation, toRoom, nearestRail, canGrab, grab, release,
    get bumped() { return bumped; },
    get anchored() { return anchored && tethered; },
    get tethered() { return tethered; },
    set tethered(v) { tethered = v; },
    hook(p) { anchor.copyFrom(p); anchored = true; },
    holding: () => !!(hands.left || hands.right),
    eye: () => toStation(head),
    /** Puts you at `at` in the station's axes, facing `look`, with the station's `up` as your up; `yaw` is which way you face in the room. */
    stand(at, look, yaw = 0, up = Vector3.Up()) {
      const f = look.subtract(at);
      f.subtractInPlace(up.scale(Vector3.Dot(f, up))).normalize();
      // The station's axes as they must lie in the room: `up` upright, `f` ahead.
      const inv = Quaternion.Inverse(Quaternion.RotationQuaternionFromAxis(Vector3.Cross(up, f), up, f));
      setTurn(Quaternion.RotationAxis(Vector3.Up(), yaw).multiply(inv));
      place.copyFrom(head).subtractInPlace(at.applyRotationQuaternionToRef(turn, new Vector3()));
      drift.setAll(0);
      hands.left = hands.right = null;
    },
    /** Turns you by `angle` about `axis` in the room, where you are. */
    spin(axis, angle) {
      const q = Quaternion.RotationAxis(axis, -angle);
      setTurn(q.multiply(turn));
      place.subtractInPlace(head).applyRotationQuaternionInPlace(q).addInPlace(head);
      drift.applyRotationQuaternionInPlace(q);
      hands.left = hands.right = null;
    },
    /** One step. `at`: your eyes; `positions`: your hands; `thrust`: which way the jets push you (room axes, up to 1 long). */
    step(dt, { at, positions, thrust, brake = 0 }) {
      head.copyFrom(at);
      const held = pull(positions, dt);
      if (!held) {
        if (thrust && thrust.lengthSquared() > 0.001) drift.subtractInPlace(thrust.scale(PUSH * dt));
        else if (brake) drift.scaleInPlace(Math.exp(-dt * brake));
        if (drift.length() > TOP_SPEED) drift.scaleInPlace(TOP_SPEED / drift.length());
        // The tether pays out, then draws you gently back.
        if (anchored && tethered) {
          const to = toRoom(anchor, tmp).subtractInPlace(head), far = to.length();
          if (far > TETHER) {
            to.scaleInPlace(1 / far);
            const leaving = Vector3.Dot(drift, to);
            if (leaving > 0) drift.subtractInPlace(to.scale(leaving * Math.min(1, dt * 4)));
            drift.subtractInPlace(to.scale(Math.min(0.5, (far - TETHER) * 0.35) * dt));
          }
        }
        place.addInPlace(drift.scale(dt));
      }
      keepOut();
      if (held) for (const s of ['left', 'right']) if (hands[s] && positions[s]) hands[s].at.copyFrom(toStation(positions[s], tmp));
      return held;
    },
  };
}
