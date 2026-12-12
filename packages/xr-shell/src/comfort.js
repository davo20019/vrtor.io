// Sitting, lying down, or with one hand. The places are made for someone standing: walls, tables and rails are at real
// heights, and both sticks move you. Here the visitor says how they are (the menu's "Sit or lie down"), or the headset's
// height says it for them, and every place then sees a standing visitor:
//   - sitting: their eyes are put at a standing adult's height
//   - lying down: that, and the place is tipped so what's in front of their face is straight ahead
//   - one hand: that hand's stick turns them and picks where to go
// It is the tracking space that's raised and tipped, so the eyes, hands, controllers and everything a place works out
// from them move together, and no place has to know.
import { WebXRState } from '@babylonjs/core';
import { guess, liftFor, posture } from './posture.js';
import { createToast } from './toast.js';

/** Kept for every place: they share the site's storage. */
const KEY = 'vrtor-comfort';
/** The head is left to settle on arriving: still to within this (m), for this many frames, or this many at most. */
const STILL = 0.03, STILL_FRAMES = 40, WAIT_FRAMES = 400;
/** Someone sitting whose head goes over the first height (m) for this long (s) has stood up; under the second, sat down again. */
const UP = 1.45, DOWN = 1.3, CHANGE_SECONDS = 1.2;
/** How often to look at which controllers are there (frames). */
const HANDS_EVERY = 90;

const load = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; }
};
const save = (v) => {
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private browsing: for this page only */ }
};
const told = { standing: 'Standing: your own height', sitting: 'Sitting: raised to eye level', lying: 'This way is straight ahead' };

/** `fade`: createXr's. `walk`: whether the left stick walks (then teleport has one hand, which can be changed). */
export function createComfort(scene, xr, { fade, walk, coveredStart }) {
  const base = xr.baseExperience, sm = base.sessionManager, camera = base.camera;
  const toast = createToast(scene);
  const stored = load();
  let mode = ['standing', 'sitting', 'lying'].includes(stored.mode) ? stored.mode : null;   // null: not said, so guessed
  let hand = ['left', 'right'].includes(stored.hand) ? stored.hand : null;                  // null: both
  let active = 'standing';                // what is applied now
  let room = null;                        // the headset's own floor space, never changed
  let lifted = 0, exact = false, stoodUp = false;
  let settling = null, changing = 0, seen = null, seenBefore = null, frames = 0, busy = false;
  const inXr = () => base.state === WebXRState.IN_XR;
  const listeners = new Set();
  const told1 = (text) => toast.show(text, camera, undefined, { along: true });
  const changed = () => listeners.forEach((f) => f());

  const headIn = (space) => space && sm.currentFrame?.getViewerPose(space)?.transform;
  /** `space` changed so that the head, now at `from` in it, is at `to`. */
  const respace = (space, from, to) => space.getOffsetReferenceSpace(from).getOffsetReferenceSpace(new XRRigidTransform(to.position, to.orientation).inverse);

  /** Puts `next` into effect, from where the head is in this frame. */
  function apply(next) {
    const at = headIn(room), now = headIn(sm.referenceSpace);
    if (!at || !now) return false;
    const lift = stoodUp && next === 'sitting' ? 0 : liftFor(next, at.position.y);
    const to = posture(next, at, now, { lift, raise: exact ? 0 : lift - lifted });
    const plain = next === 'standing' || (next === 'sitting' && lift === 0);
    if (plain && active !== 'lying' && lifted === 0) { active = next; return true; }
    sm.baseReferenceSpace = plain ? room : respace(room, at, to.base);
    sm.referenceSpace = respace(sm.referenceSpace, now, to.scene);
    lifted = lift;
    active = next;
    return true;
  }
  /** In a frame, behind the fade: the view jumps. */
  async function applySoon(next) {
    if (busy || !inXr()) return;
    busy = true;
    try {
      await fade.to(1, 180);
      await new Promise((resolve) => {
        const off = sm.onXRFrameObservable.add(() => {
          if (inXr() && !apply(next)) return;          // not tracked just now: the next frame
          sm.onXRFrameObservable.remove(off);
          resolve();
        });
        base.onStateChangedObservable.addOnce(resolve);
      });
    } finally {
      await fade.to(0, 260);
      busy = false;
    }
    changed();
  }

  const onReset = () => {
    // The headset's own "recentre": what was level and ahead is asked for again.
    if (active !== 'standing') settling = { frames: 0, still: 0, y: null, again: true };
  };
  sm.onXRReferenceSpaceInitialized.add((space) => {
    room = space;
    room.addEventListener?.('reset', onReset);
    active = 'standing';
    lifted = 0;
    exact = stoodUp = false;
    settling = { frames: 0, still: 0, y: null, again: false };
  });

  function settle() {
    const at = headIn(room);
    if (!at) return;
    const y = at.position.y, s = settling;
    s.still = s.y !== null && Math.abs(y - s.y) < STILL ? s.still + 1 : 0;
    if (!s.still) s.y = y;
    // Nearly on the floor: still in someone's hands, or the floor isn't known yet.
    if ((s.still < STILL_FRAMES || y < 0.3) && ++s.frames < WAIT_FRAMES) return;
    settling = null;
    const next = s.again ? active : mode ?? guess(at);
    if (next === 'standing') return;
    // An exact tour pose already fixes the eye height. Recording a
    // seated posture here changes no visible pose, so avoid a second
    // blackout just after the entrance fade. Lying down still rotates.
    if (coveredStart && exact && next === 'sitting' && active === 'standing' && apply(next)) {
      changed();
      return;
    }
    const guessed = !mode && !s.again;
    applySoon(next).then(() => { if (guessed) told1(told[next]); });
  }

  // ---- which hands there are
  /** The hand of the only controller with a stick, when there's just one. */
  const onlyStick = () => {
    const sticks = xr.input.controllers.filter((c) => c.motionController?.getComponent('xr-standard-thumbstick'));
    return sticks.length === 1 && xr.input.controllers.length === 1 ? sticks[0].inputSource.handedness : null;
  };
  const oneHand = () => {
    const h = hand ?? seen;
    return h === 'left' || h === 'right' ? h : null;
  };
  function setTeleportHand() {
    const t = xr.teleportation;
    if (!walk || !t) return;
    const want = oneHand() === 'left' ? 'left' : 'right';
    if (t._options.forceHandedness === want) return;
    t._options.forceHandedness = want;
    // A place that turned teleport off has it off still; it takes the hand when it's turned on again.
    if (t.attached) { t.detach(); t.attach(); }
  }
  xr.teleportation?.onAfterCameraTeleport?.add(() => { exact = false; });

  sm.onXRFrameObservable.add(() => {
    if (!inXr() || !room) return;
    if (++frames % HANDS_EVERY === 0) {
      // Twice the same, as controllers come one after the other.
      const only = onlyStick();
      if (only === seenBefore) seen = only;
      seenBefore = only;
      setTeleportHand();
    }
    if (settling) return settle();
    if (active !== 'sitting' || busy) return;
    const y = headIn(room)?.position.y;
    if (y === undefined) return;
    const other = stoodUp ? y < DOWN : y > UP && lifted > 0;
    changing = other ? changing + scene.getEngine().getDeltaTime() / 1000 : 0;
    if (changing < CHANGE_SECONDS) return;
    changing = 0;
    stoodUp = !stoodUp;
    applySoon('sitting');
  });

  const set = async (next) => {
    mode = next;
    stoodUp = false;
    settling = null;
    save({ mode, hand });
    await applySoon(next);
    for (const c of xr.input.controllers) try { c.motionController?.pulse(0.4, 60); } catch {}
    told1(told[next]);
  };

  return {
    /** 'standing', 'sitting' or 'lying': what is in effect. */
    get mode() { return active; },
    /** 'left' or 'right' when the visitor said they use that hand only, else null. */
    get hand() { return hand; },
    /** In effect from now on, here and in every other place. Lying down, the way they look now becomes ahead. */
    set,
    /** What they seem to be doing now. */
    guess: () => set((headIn(room) && guess(headIn(room))) || 'standing'),
    setHand(next) {
      hand = next;
      save({ mode, hand });
      setTeleportHand();
      changed();
    },
    /** The one hand this visitor moves with: the one they chose, or the only controller in use; null with both. */
    oneHand,
    /** Says `text` in front of their face, wherever it points. */
    say: told1,
    onChange: (f) => { listeners.add(f); },
    /** xr.js: the eyes were put at an exact height (or no longer are), which sitting and standing must not change. */
    setExact(on) { exact = on; },
  };
}
