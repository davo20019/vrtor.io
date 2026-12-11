// Bare hands, as the headset's cameras see them: where each is, how closed a fist it makes, and whether finger and thumb
// are pinched. The cameras tremble, and lose a hand now and then (most of all a fist, seen from behind): what they say
// is eased, a hand counts as closed until it plainly opens, and one lost from sight for a moment is still there.
import { Quaternion, Vector3 } from '@babylonjs/core';

/** How long a hand lost from sight is still taken to be where it was (s). */
const GRACE = 0.45;
const clamp = (x) => Math.max(0, Math.min(1, x));

export function createBareHands() {
  const make = () => ({ seen: false, lost: 1e9, at: new Vector3(), wrist: new Vector3(), q: new Quaternion(), closed: 0, pinched: false, pinch: new Vector3(), was: new Vector3() });
  const hands = { left: make(), right: make() };
  const palm = new Vector3(), dir = new Vector3();
  return {
    /** What hand `side` is doing, read from Babylon's `hand` (null: not seen this frame); null if there's none. */
    read(side, hand, dt) {
      const h = hands[side];
      const j = (name) => hand.getJointMesh(name).position;
      // A Quest with no hands in view can still report them, every joint at one point.
      if (!hand || Vector3.Distance(j('wrist'), j('middle-finger-tip')) < 0.03) {
        h.lost += dt;
        if (h.lost > GRACE) h.seen = false;
        return h.seen ? h : null;
      }
      const wrist = j('wrist'), knuckle = j('middle-finger-phalanx-proximal');
      Vector3.LerpToRef(j('middle-finger-metacarpal'), knuckle, 0.6, palm);
      // Each finger's curl: how near its tip has come back to the wrist, by the size of the hand. Open 1.85, a fist 1.0.
      const size = Math.max(0.05, Vector3.Distance(wrist, knuckle));
      const curl = ['middle', 'ring', 'pinky'].map((f) => Vector3.Distance(wrist, j(`${f}-finger-tip`)) / size).sort()[1];
      const closed = clamp((1.62 - curl) / 0.42);
      const fresh = !h.seen;
      h.seen = true;
      h.lost = 0;
      h.closed = fresh ? closed : h.closed + (closed - h.closed) * (1 - Math.exp(-dt * 22));
      // Steady when still, quick when moving.
      const speed = fresh ? 0 : Vector3.Distance(palm, h.was) / Math.max(dt, 0.005);
      h.was.copyFrom(palm);
      const k = fresh ? 1 : 1 - Math.exp(-dt * (14 + 160 * speed));
      Vector3.LerpToRef(h.at, palm, k, h.at);
      Vector3.LerpToRef(h.wrist, wrist, k, h.wrist);
      const q = hand.getJointMesh('wrist').rotationQuaternion;
      if (fresh) h.q.copyFrom(q);
      else Quaternion.SlerpToRef(h.q, q, k, h.q);
      const gap = Vector3.Distance(j('thumb-tip'), j('index-finger-tip'));
      h.pinched = h.closed < 0.4 && gap < (h.pinched ? 0.035 : 0.018);
      Vector3.LerpToRef(h.pinch, j('index-finger-tip'), fresh ? 1 : k, h.pinch);
      return h;
    },
  };
}
