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

/** Flying with bare hands: pinch in the open and push your hand the way to go; pinch with both, and turn them, to turn. */
export function createPinchFlying() {
  const from = { left: null, right: null };
  const CALM = 0.025, FULL = 0.14;
  let across = null;
  const flat = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
  return {
    get flying() { return !!(from.left || from.right); },
    /** `pinches`: where each pinching hand is, or null; `free(side)`: whether one may start (not at a button, or a rail). Gives { push, spin }. */
    step(pinches, free) {
      for (const s of ['left', 'right']) {
        if (!pinches[s]) from[s] = null;
        else if (!from[s] && free(s)) from[s] = pinches[s].clone();
      }
      if (from.left && from.right) {
        const now = flat(pinches.left, pinches.right);
        let spin = across === null ? 0 : now - across;
        spin -= Math.round(spin / (2 * Math.PI)) * 2 * Math.PI;
        across = now;
        return { push: null, spin: spin * 1.5 };
      }
      if (across !== null) {
        // One let go: the other starts from where it is.
        for (const s of ['left', 'right']) if (from[s]) from[s].copyFrom(pinches[s]);
        across = null;
      }
      const s = from.left ? 'left' : from.right ? 'right' : null;
      if (!s) return { push: null, spin: 0 };
      const push = pinches[s].subtract(from[s]), far = push.length();
      if (far < CALM) return { push: null, spin: 0 };
      return { push: push.scaleInPlace(Math.min(1, (far - CALM) / (FULL - CALM)) / far), spin: 0 };
    },
  };
}
