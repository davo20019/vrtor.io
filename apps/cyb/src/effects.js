// The truck's own sounds, parked or driving (sound.js is the ride's): doors unlatching and shutting, the windows', the
// tonneau's and the tailgate's motors, and the click of what you press, each heard from where it is in the truck.
// All estimated by ear against what these mechanisms sound like on cars; nothing is published.
import { Vector3 } from '@babylonjs/core';

const REACH = 1.2;                    // m: within this it's at its full loudness

export function createEffects(scene) {
  let ac = null, noise = null;
  function ctx() {
    if (!ac) {
      ac = new AudioContext();
      const len = ac.sampleRate * 2;
      noise = ac.createBuffer(1, len, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  }

  const rel = new Vector3();
  /** Puts a panner where `at` (a node, or a point) is from your head. */
  function place(panner, at) {
    const cam = scene.activeCamera;
    const p = at.getAbsolutePosition ? at.getAbsolutePosition() : at;
    p.subtractToRef(cam.globalPosition, rel);
    // Babylon's forward is +z, Web Audio's -z.
    panner.positionX.value = Vector3.Dot(rel, cam.getDirection(Vector3.Right()));
    panner.positionY.value = Vector3.Dot(rel, cam.getDirection(Vector3.Up()));
    panner.positionZ.value = -Vector3.Dot(rel, cam.getDirection(Vector3.Forward()));
  }
  function from(at) {
    const a = ctx();
    const p = new PannerNode(a, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: REACH });
    place(p, at);
    p.connect(a.destination);
    return p;
  }
  /** A burst of noise through a band, dying away over `s` seconds. */
  function burst(out, { hz, q = 1, gain, s, after = 0, type = 'bandpass' }) {
    const t = ac.currentTime + after;
    const src = new AudioBufferSourceNode(ac, { buffer: noise });
    const f = new BiquadFilterNode(ac, { type, frequency: hz, Q: q });
    const g = new GainNode(ac, { gain: 0 });
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(1e-4, t + s);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random());
    src.stop(t + s);
  }
  /** A thump: a low tone that falls as it dies. */
  function thump(out, { hz, gain, s, after = 0 }) {
    const t = ac.currentTime + after;
    const o = new OscillatorNode(ac, { frequency: hz });
    const g = new GainNode(ac, { gain: 0 });
    o.frequency.setValueAtTime(hz, t);
    o.frequency.exponentialRampToValueAtTime(hz * 0.55, t + s);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(1e-4, t + s);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + s);
  }

  const SOUNDS = {
    /** A button's click: two small ticks, down and up. */
    click(out) {
      burst(out, { hz: 2600, q: 3, gain: 0.28, s: 0.018 });
      burst(out, { hz: 1900, q: 3, gain: 0.16, s: 0.02, after: 0.06 });
    },
    /** The touchscreen answering a tap. */
    tap(out) {
      const t = ac.currentTime;
      const o = new OscillatorNode(ac, { frequency: 1250 });
      const g = new GainNode(ac, { gain: 0.05 });
      g.gain.exponentialRampToValueAtTime(1e-4, t + 0.05);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.05);
    },
    /** A door's electric latch letting go. */
    unlatch(out) {
      burst(out, { hz: 1500, q: 2, gain: 0.45, s: 0.04 });
      thump(out, { hz: 190, gain: 0.25, s: 0.07, after: 0.015 });
      burst(out, { hz: 900, q: 1.5, gain: 0.2, s: 0.05, after: 0.07 });
    },
    /** A heavy door shutting on its seals, then the latch. */
    shut(out) {
      thump(out, { hz: 95, gain: 0.8, s: 0.2 });
      burst(out, { hz: 320, q: 0.7, gain: 0.5, s: 0.11 });
      burst(out, { hz: 1400, q: 1.5, gain: 0.22, s: 0.035, after: 0.02 });
    },
    /** The tailgate, or a lid: lighter, ringing more. */
    clunk(out) {
      thump(out, { hz: 120, gain: 0.5, s: 0.16 });
      burst(out, { hz: 700, q: 2, gain: 0.35, s: 0.09 });
    },
    /** You've taken the yoke: the chime of self-driving letting go, a falling pair. */
    yours(out) {
      for (const [hz, after] of [[880, 0], [587, 0.14]]) {
        const t = ac.currentTime + after;
        const o = new OscillatorNode(ac, { type: 'triangle', frequency: hz });
        const g = new GainNode(ac, { gain: 0 });
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.16, t + 0.01);
        g.gain.exponentialRampToValueAtTime(1e-4, t + 0.35);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + 0.36);
      }
    },
  };

  // Motors that run while something moves: the hum of the motor and the rub of what it moves.
  const MOTORS = {
    window: { hz: 168, hum: 0.045, rub: 1700, hiss: 0.02 },
    tonneau: { hz: 74, hum: 0.13, rub: 620, hiss: 0.1, rattle: 9 },     // its slats going by, 9 a second
    gate: { hz: 118, hum: 0.06, rub: 900, hiss: 0.02 },
  };
  const running = new Map();

  return {
    /** One of SOUNDS, from a node or a point in the world. */
    play(name, at) {
      const a = ctx();
      if (a.state === 'closed' || !at) return;
      SOUNDS[name](from(at));
    },
    /** A motor (MOTORS) runs while `on`, at the node; call it every frame. */
    motor(key, kind, on, node) {
      let m = running.get(key);
      if (!on) {
        if (!m) return;
        running.delete(key);
        const t = ac.currentTime;
        m.out.gain.cancelScheduledValues(t);
        m.out.gain.setTargetAtTime(0, t, 0.04);
        for (const s of m.sources) s.stop(t + 0.3);
        return;
      }
      if (!m) {
        const a = ctx(), spec = MOTORS[kind], t = a.currentTime;
        const panner = from(node);
        const out = new GainNode(a, { gain: 0 });
        out.gain.setTargetAtTime(1, t, 0.06);
        out.connect(panner);
        const hum = new OscillatorNode(a, { type: 'sawtooth', frequency: spec.hz * 0.8 });
        hum.frequency.setTargetAtTime(spec.hz, t, 0.12);
        const soft = new BiquadFilterNode(a, { type: 'lowpass', frequency: spec.hz * 5 });
        hum.connect(soft).connect(new GainNode(a, { gain: spec.hum })).connect(out);
        const rub = new AudioBufferSourceNode(a, { buffer: noise, loop: true });
        const level = new GainNode(a, { gain: spec.hiss });
        rub.connect(new BiquadFilterNode(a, { type: 'bandpass', frequency: spec.rub, Q: 1.2 })).connect(level).connect(out);
        const sources = [hum, rub];
        if (spec.rattle) {
          const beat = new OscillatorNode(a, { frequency: spec.rattle });
          beat.connect(new GainNode(a, { gain: spec.hiss * 0.7 })).connect(level.gain);
          sources.push(beat);
        }
        for (const s of sources) s.start(t);
        running.set(key, (m = { panner, out, sources }));
      }
      place(m.panner, node);
    },
  };
}
