// The arithmetic behind sitting and lying down in the headset (comfort.js): given where the head is in the room and in
// the scene, where each should be seen instead. Plain WebXR values ({ x, y, z } metres, { x, y, z, w } turns, y up,
// -z ahead), with nothing of Babylon's, so it can be tested without a headset.

/** How high a sitting or lying visitor's eyes are put above the floor (m): a standing adult's. */
export const EYES = 1.6;
/** Eyes lower than this on arriving are taken for sitting (m). */
const SITTING_BELOW = 1.25;
/** Looking up by more than this, that low, is taken for lying back (rad). */
const LYING_ABOVE = (35 * Math.PI) / 180;

const turn = (q, v) => {
  // v + 2w(q × v) + 2(q × (q × v))
  const c = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
  const t = c(q, v), u = c(q, t);
  return { x: v.x + 2 * (q.w * t.x + u.x), y: v.y + 2 * (q.w * t.y + u.y), z: v.z + 2 * (q.w * t.z + u.z) };
};
const times = (a, b) => ({
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
});
const yawed = (angle) => ({ x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) });

/** Which way a head faces over the ground (rad). Steady even looking straight up or down, where the gaze itself has no heading: the top of the head does. */
export function yawOf(q) {
  const f = turn(q, { x: 0, y: 0, z: -1 }), up = turn(q, { x: 0, y: 1, z: 0 });
  const x = f.x - up.x * f.y, z = f.z - up.z * f.y;
  return Math.atan2(-x, -z);
}

/** How far up a head looks (rad). */
export const pitchOf = (q) => Math.asin(Math.max(-1, Math.min(1, turn(q, { x: 0, y: 0, z: -1 }).y)));

/** What someone's head says they are doing: 'standing', 'sitting' or 'lying'. */
export function guess({ position, orientation }) {
  if (position.y >= SITTING_BELOW) return 'standing';
  return pitchOf(orientation) > LYING_ABOVE ? 'lying' : 'sitting';
}

/** How much to raise eyes that are `height` above the room's floor (m). */
export const liftFor = (mode, height) => (mode === 'standing' ? 0 : Math.max(0, EYES - height));

/**
 * Where the head should be, in the room's frame (`base`, whose height is the visitor's own) and in the scene's (`scene`).
 * `room` and `now` are the head's pose in the room as tracked and in the scene as it stands; `lift` is how far above
 * its tracked height it goes, `raise` how far that is above where it already is in the scene.
 * Lying down, the way the head points becomes straight ahead and level; otherwise the room's own level is kept (or put back).
 */
export function posture(mode, room, now, { lift, raise }) {
  const inRoom = yawOf(room.orientation), inScene = yawOf(now.orientation);
  const p = (from, up) => ({ x: from.x, y: from.y + up, z: from.z });
  return {
    base: { position: p(room.position, lift), orientation: mode === 'lying' ? yawed(inRoom) : room.orientation },
    scene: { position: p(now.position, raise), orientation: mode === 'lying' ? yawed(inScene) : times(yawed(inScene - inRoom), room.orientation) },
  };
}
