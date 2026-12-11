// The jumper who leaves with you: out of the door just after you, falling a few metres off, facing you, a wave on the way
// down; then they turn, track clear and pull a little above where you should, and fly their own canopy to the meadow.
// In freefall they hold their place by you (that's their flying, not ours to solve); from the track on it is the same
// physics as yours (physics.js), with a hand on the toggles.
import { Quaternion, TransformNode, Vector3 } from '@babylonjs/core';
import { createBody } from './body.js';
import { createCanopy } from './canopy.js';
import { createJumper } from './physics.js';

/** They leave this long after you (s); they turn away at BREAK_OFF and pull by PULL (m above the landing). */
const WAIT = 1.1;
const BREAK_OFF = 2150;
const PULL = 1650;

export async function createMate(scene) {
  const rig = new TransformNode('mate', scene);
  const body = await createBody(scene, { model: 'jumper-2', other: rig });
  const canopy = createCanopy(scene, { colors: { NAVY: '#0f5a58', WHITE: '#f2ede0', RED: '#f0a21c' } });
  canopy.root.setEnabled(false);
  rig.setEnabled(false);

  let state = 'seat';
  let me = null;
  let pose = '';
  let left = 0;
  let from = new Vector3();
  let slot = new Vector3();
  let yaw = 0;
  let wave = 0;
  let frame = 0;
  let target = { x: 0, z: 0 };
  const turn = new Quaternion();
  const shoulders = new Vector3();

  /** Poses the body, once: it's set at the world's origin, then carried about by `rig`. */
  function strike(name, hands = null) {
    rig.position.setAll(0);
    rig.rotationQuaternion = Quaternion.Identity();
    rig.computeWorldMatrix(true);
    body.update({ pose: name, shoulders: Vector3.Zero(), heading: 0, hands });
    pose = name;
  }
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  function steer(s, agl, wind) {
    const dx = target.x - s.pos.x, dz = target.z - s.pos.z, d = Math.hypot(dx, dz);
    const into = Math.atan2(-wind.x, -wind.z);
    // Circle by the target until low, then turn into the wind for the last of it.
    let want = agl > 140 ? (d > 130 ? Math.atan2(dx, dz) : Math.atan2(dx, dz) + Math.PI / 2) : agl > 70 ? Math.atan2(dx, dz) : into;
    const off = wrap(want - s.heading);
    const pull = agl < 25 ? 0.25 : 0.5;
    if (agl < 3.4) return { left: 1, right: 1 };
    return { left: Math.min(pull, Math.max(0, -off * 0.6)), right: Math.min(pull, Math.max(0, off * 0.6)) };
  }

  return {
    get state() { return state; },
    get position() { return rig.position; },
    /** Back in the helicopter. `land`: where they mean to come down ({ x, z }). */
    reset(land) {
      state = 'seat';
      target = land;
      me = null;
      rig.setEnabled(false);
      canopy.root.setEnabled(false);
    },
    /**
     * `you`: the jumper (physics.js); `seat`: the door (world); `world`: { groundAt, reference, wind }. Returns true on the
     * frame they leave the helicopter.
     */
    update(you, seat, world, time, dt) {
      const s = you.state;
      frame++;
      if (state === 'seat') {
        if (s.phase !== 'freefall') { left = 0; return false; }
        left += dt;
        if (left < WAIT) return false;
        state = 'with';
        left = 0;
        from.copyFrom(seat);
        // A few metres off, ahead and to the left of how you left, and a little above.
        const f = new Vector3(Math.sin(s.heading), 0, Math.cos(s.heading)), r = new Vector3(f.z, 0, -f.x);
        slot = f.scale(3.9).addInPlace(r.scale(-1.8)).addInPlaceFromFloats(0, 0.3, 0);
        yaw = Math.atan2(-slot.x, -slot.z);
        wave = 0;
        strike('freefall');
        rig.setEnabled(true);
        return true;
      }
      if (state === 'with') {
        left += dt;
        const k = Math.min(1, left / 7), e = 1 - (1 - k) ** 3;
        // From the door, down to you.
        const start = from.subtract(new Vector3(s.pos.x, s.pos.y, s.pos.z));
        start.y = Math.min(start.y, 30);
        const at = Vector3.Lerp(start, slot, e);
        at.x += 0.16 * Math.sin(time * 0.7) + 0.05 * Math.sin(time * 2.9);
        at.y += 1.45 + 0.22 * Math.sin(time * 0.53 + 1) + 0.05 * Math.sin(time * 3.7);
        at.z += 0.16 * Math.sin(time * 0.61 + 2);
        // A wave, once settled.
        wave += dt;
        const waving = wave > 9 && wave < 12.5;
        if (waving && frame % 3 === 0) {
          const w = Math.sin(wave * 9);
          strike('freefall', { right: { pos: new Vector3(0.42 + 0.14 * w, 0.28, 0.42), grip: 0 }, left: null });
        } else if (wave >= 12.5 && wave - dt < 12.5) strike('freefall');
        rig.position.set(s.pos.x + at.x, s.pos.y + at.y, s.pos.z + at.z);
        Quaternion.RotationYawPitchRollToRef(yaw + 0.05 * Math.sin(time * 0.9), 0.06 * Math.sin(time * 1.1), 0.08 * Math.sin(time * 0.8 + 1), turn);
        rig.rotationQuaternion.copyFrom(turn);
        const agl = rig.position.y - world.groundAt(rig.position.x, rig.position.z);
        if (agl < BREAK_OFF || (s.phase !== 'freefall' && s.phase !== 'exit')) {
          state = 'away';
          left = 0;
          me = createJumper(world);
          // Turned about: away from you.
          me.reset({ x: rig.position.x, y: rig.position.y, z: rig.position.z }, yaw + Math.PI);
          me.exit();
          me.state.vel = s.phase === 'freefall' ? { ...s.vel } : { x: 0, y: -56, z: 0 };
          strike('freefall', { left: { pos: new Vector3(-0.34, 0.0, -0.46), grip: 0 }, right: { pos: new Vector3(0.34, 0.0, -0.46), grip: 0 } });
          rig.setEnabled(true);
        }
        return false;
      }
      // On their own.
      const j = me.state;
      left += dt;
      const agl = me.aboveGround();
      if (j.phase === 'freefall' && agl < PULL) { me.pull(); strike('hanging'); }
      if (j.phase === 'canopy' && j.stowed && j.sincePull > 6) me.takeToggles();
      const w = world.wind.at(agl, j.t);
      const input = j.phase === 'freefall' ? { turn: 0, track: Math.min(1, left / 1.5) } : { target, ...steer(j, agl, w) };
      for (let i = Math.max(1, Math.ceil(dt / 0.012)), n = i; i > 0; i--) me.step(dt / n, input);
      if (j.phase === 'landed' && pose !== 'standing') strike('standing');
      // The yaw turns round as they go into the track.
      const about = Math.min(1, left / 1.2);
      const heading = j.phase === 'freefall' ? j.heading - Math.PI * (1 - about) : j.heading;
      const hang = j.phase === 'freefall' ? 0 : 1.45;
      rig.position.set(j.pos.x, j.pos.y + hang, j.pos.z);
      Quaternion.RotationYawPitchRollToRef(heading, j.phase === 'freefall' ? 0.28 * about : 0, j.phase === 'canopy' ? -j.bank * 0.5 : 0, turn);
      rig.rotationQuaternion.copyFrom(turn);
      canopy.root.position.copyFrom(rig.position);
      canopy.root.rotation.y = heading;
      // Its cloth costs as much to shape as yours: far off, less often.
      const far = Vector3.DistanceSquared(rig.position, new Vector3(s.pos.x, s.pos.y, s.pos.z)) > 90 * 90;
      const open = j.phase !== 'freefall';
      if (!open || !far || j.phase === 'opening' || frame % 6 === 0) canopy.update(j, { hands: null, time, shoulder: 1.45 });
      return false;
    },
  };
}
