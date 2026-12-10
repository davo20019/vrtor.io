// Your hands in the headset: they touch the truck's buttons and its touchscreens where they are, and take hold of the
// yoke and turn it. A controller holds with its grip, a bare hand by closing; a finger (or a controller's nose) that
// goes through a button or the glass presses it, with no ray to aim.
import { Matrix, Ray, Vector3, WebXRFeatureName } from '@babylonjs/core';

/** A bare hand is closed with its middle fingertip this near the wrist, and open again past the second (m). */
const FIST = 0.105, OPEN = 0.13;
/** After a touch, the finger has to come this far back out, the way it went in, before it touches again (m): one poke is
 *  one press, however deep. A hand just off the yoke doesn't press what it was resting on for QUIET seconds. */
const AWAY = 0.02, QUIET = 0.4;
/** A tip that jumps further than this in a frame was lost and found again, not moved (m). */
const JUMP = 0.25;

/**
 * frame: the truck's node, which the hands' positions are kept in (it moves). yoke: { near(world), local(world),
 * turnBetween(a, b) } (drive.js). on: {
 *   inside()          true while you're in the headset
 *   mayHold(source)   true when the yoke may be taken now
 *   held({ turn, right, left, hands })   each frame it's held: how far it was turned (radians, clockwise +) and
 *                     each hand's trigger, 0 to 1, or null when that hand isn't on the yoke
 *   letGo()           both hands off it
 *   touchable(mesh)   what a fingertip can press
 *   touch(pick)       it pressed it; true if that did something
 * }
 * Returns { holding(uniqueId) }.
 */
export function createCabHands(scene, rig, { frame, yoke, on }) {
  const hands = new Map();                    // controller id -> { at, tip, closed, holding, touched }
  let held = false;
  const toFrame = new Matrix();
  const ray = new Ray(Vector3.Zero(), Vector3.Forward(), 1);

  const tracked = (source) => rig.xr.baseExperience.featuresManager.getEnabledFeature(WebXRFeatureName.HAND_TRACKING)?.getHandByControllerId?.(source.uniqueId) ?? null;
  const buzz = (source, value, ms) => {
    try {
      source.motionController?.pulse(value, ms);
    } catch {}
  };

  /** Where a hand is, where it touches with, and whether it's closed. */
  function read(source, h) {
    const hand = tracked(source);
    if (hand) {
      const at = (joint) => {
        const m = hand.getJointMesh(joint);
        m.computeWorldMatrix(true);
        return m.getAbsolutePosition();
      };
      const curl = Vector3.Distance(at('middle-finger-tip'), at('wrist'));
      if (curl < 0.02) return null;           // not seen: its joints are all in one place
      return { palm: at('middle-finger-phalanx-proximal'), tip: at('index-finger-tip'), closed: curl < (h.closed ? OPEN : FIST), trigger: null };
    }
    const mc = source.motionController;
    if (!mc) return null;
    const grip = source.grip ?? source.pointer;
    grip.computeWorldMatrix(true);
    source.pointer.computeWorldMatrix(true);
    return {
      palm: grip.getAbsolutePosition(),
      tip: source.pointer.getAbsolutePosition(),
      closed: !!mc.getComponent('xr-standard-squeeze')?.pressed,
      trigger: mc.getComponent('xr-standard-trigger')?.value ?? 0,
    };
  }

  function poke(source, h, tip, was) {
    if (h.touched) {
      const out = Vector3.Dot(h.touched.at.subtract(tip), h.touched.dir);
      if (out < AWAY && Vector3.Distance(tip, h.touched.at) < JUMP) return;
      h.touched = null;
      return;
    }
    if (!was || performance.now() / 1000 < h.quiet) return;
    const world = frame.getWorldMatrix();
    const a = Vector3.TransformCoordinates(was, world), b = Vector3.TransformCoordinates(tip, world);
    const d = b.subtract(a), length = d.length();
    if (length < 5e-4 || length > JUMP) return;
    ray.origin.copyFrom(a);
    ray.direction.copyFrom(d.scaleInPlace(1 / length));
    ray.length = length;
    const pick = scene.pickWithRay(ray, on.touchable);
    if (!pick?.hit) return;
    h.touched = { at: Vector3.TransformCoordinates(pick.pickedPoint, toFrame), dir: tip.subtract(was).normalize() };
    if (on.touch(pick)) buzz(source, 0.5, 25);
  }

  scene.onBeforeRenderObservable.add(() => {
    const here = on.inside();
    if (here) frame.computeWorldMatrix(true).invertToRef(toFrame);
    let turn = 0, holding = 0, right = null, left = null;
    const seen = new Set();
    for (const source of here ? rig.xr.input.controllers : []) {
      const id = source.uniqueId;
      let h = hands.get(id);
      if (!h) hands.set(id, (h = { at: null, tip: null, closed: false, holding: false, touched: null, quiet: 0 }));
      const now = read(source, h);
      if (!now) continue;
      seen.add(id);
      const tip = Vector3.TransformCoordinates(now.tip, toFrame);
      const took = now.closed && !h.closed;
      h.closed = now.closed;
      if (!h.holding && took && yoke.near(now.palm) && on.mayHold(source)) {
        h.holding = true;
        h.at = yoke.local(now.palm);
        buzz(source, 0.6, 35);
      } else if (h.holding && !now.closed) {
        h.holding = false;
        buzz(source, 0.25, 20);
      }
      if (h.holding) {
        const at = yoke.local(now.palm);
        turn += yoke.turnBetween(h.at, at);
        h.at = at;
        holding++;
        if (source.inputSource.handedness === 'left') left = now.trigger;
        else right = now.trigger;
        h.quiet = performance.now() / 1000 + QUIET;
      } else poke(source, h, tip, h.tip);
      h.tip = tip;
    }
    for (const id of hands.keys()) if (!seen.has(id)) hands.delete(id);
    if (holding) on.held({ turn: turn / holding, right, left, hands: holding });
    else if (held) on.letGo();
    held = holding > 0;
    // No ray out of a hand that's steering.
    const select = rig.xr.pointerSelection;
    if (select && here) select.displayLaserPointer = !held;
  });

  return {
    holding: (id) => !!hands.get(id)?.holding,
  };
}
