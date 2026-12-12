// What your hands feel through the controllers: the air pushing back on each downstroke, the buffet of the wind when
// you're fast, the ground when you land.

const EVERY = 0.06;

export function createTouch(rig) {
  let next = 0;
  let jolt = 0;
  const pulse = (controller, strength, ms) => {
    const motor = controller.inputSource?.gamepad?.hapticActuators?.[0];
    try {
      motor?.pulse?.(Math.min(1, strength), ms)?.catch?.(() => undefined);
    } catch {
      // Not every controller can.
    }
  };
  return {
    land() {
      jolt = 0.6;
    },
    update(s, input, time, dt) {
      jolt = Math.max(0, jolt - dt * 2.5);
      if (!rig.inXr() || (time < next && time > next - 1)) return;
      next = time + EVERY;
      const fast = Math.min(1, s.airspeed / 40);
      for (const c of rig.xr.input.controllers) {
        const side = c.inputSource?.handedness;
        if (side !== 'left' && side !== 'right') continue;
        let strength = jolt;
        if (s.phase === 'flying') {
          // The air against your wings as you beat them down, and the shake of speed.
          strength = Math.max(strength, input.flap * 0.35, fast * fast * (0.04 + 0.08 * Math.random()), s.stall * 0.25 * Math.random());
        }
        if (strength > 0.02) pulse(c, strength, EVERY * 1000 + 25);
      }
    },
  };
}
