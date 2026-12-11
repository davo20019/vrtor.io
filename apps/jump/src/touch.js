// What your hands feel, through the controllers: the rotor's shake in the door, the wind's buffet in freefall, a buzz when a
// hand is where the pilot chute's handle is, the jolt of the opening, the pull of the toggles, the ground.

/** Pulses a second: each lasts until the next. */
const EVERY = 0.06;

export function createTouch(rig) {
  let next = 0;
  let jolt = 0;
  let atHip = { left: false, right: false };
  const pulse = (controller, strength, ms) => {
    const gamepad = controller.inputSource?.gamepad;
    const motor = gamepad?.hapticActuators?.[0];
    try {
      motor?.pulse?.(Math.min(1, strength), ms)?.catch?.(() => undefined);
    } catch {
      // Not every controller can.
    }
  };
  return {
    /** The ground, met at `sink` m/s. */
    land(sink) {
      jolt = Math.max(jolt, Math.min(1, 0.35 + sink * 0.16));
    },
    update(s, input, time, dt, inHeadset) {
      jolt = Math.max(0, jolt - dt * 2.2);
      if (!inHeadset || (time < next && time > next - 1)) return;
      next = time + EVERY;
      const head = rig.camera.position;
      for (const c of rig.xr.input.controllers) {
        const side = c.inputSource?.handedness;
        if (side !== 'left' && side !== 'right') continue;
        let strength = jolt;
        if (s.phase === 'exit') strength = Math.max(strength, 0.045 + 0.025 * Math.sin(time * 40));
        if (s.phase === 'freefall') {
          const k = Math.min(1, Math.hypot(s.vel.x, s.vel.y, s.vel.z) / 58);
          strength = Math.max(strength, k * k * (0.05 + 0.07 * Math.random()));
          const hip = head.y - (c.grip ?? c.pointer).position.y > 0.45;
          if (hip && !atHip[side]) strength = 0.5;
          atHip[side] = hip;
        }
        if (s.phase === 'opening') strength = Math.max(strength, Math.min(0.9, (s.load / 9.81) * 0.26) * (0.7 + 0.3 * Math.random()));
        if (s.phase === 'canopy' && !s.stowed) {
          // The further down, the harder it pulls back.
          const b = side === 'left' ? input.left : input.right;
          strength = Math.max(strength, b > 0.04 ? 0.04 + 0.16 * b * b + (s.stall > 0.2 ? 0.2 * Math.random() : 0) : 0);
        }
        if (strength > 0.02) pulse(c, strength, EVERY * 1000 + 25);
      }
    },
  };
}
