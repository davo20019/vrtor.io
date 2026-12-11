// Every sound is made here from noise and oscillators (Web Audio), so there are no recordings
// to license: the wind, which rises with airspeed into a roar in freefall, buffets, and is louder in the ear turned into
// it; your suit flapping; the canopy's fabric fluttering; the opening; the helicopter's rotor and turbine; the audible
// altimeter's beeps; the crackle of the instructor's radio; and, under the canopy, when the roar stops and you can hear
// again, the bells and birds of the town coming up.
// Browsers start audio only after a click or a button press: call start() from one.

export function createAudio() {
  let ctx = null;
  let nodes = null;

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Pink-ish noise: softer than white, closer to rushing air.
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.2;
    }
    return buffer;
  }
  function loop(buffer) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = 0;
    src.start(0, Math.random() * buffer.duration);
    return src;
  }
  function filter(type, frequency, q = 0.7) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    return f;
  }
  function gain(value = 0) {
    const g = ctx.createGain();
    g.gain.value = value;
    return g;
  }
  const chain = (...list) => list.reduce((a, b) => (a.connect(b), b));

  function build() {
    const master = gain(0.9);
    // Holds the loudest moments together, so the roar can be loud without breaking up.
    const squash = ctx.createDynamicsCompressor();
    squash.threshold.value = -14;
    squash.ratio.value = 5;
    chain(master, squash, ctx.destination);
    const noise = noiseBuffer(7);
    // Wind: a low roar all round, and in each ear its own rush, brighter with speed.
    const roarGain = gain();
    chain(loop(noise), filter('lowpass', 170), roarGain, master);
    const ears = [-1, 1].map((side) => {
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : gain(1);
      if (pan.pan) pan.pan.value = side * 0.85;
      const rush = filter('bandpass', 800, 0.45);
      const level = gain();
      chain(loop(noise), rush, level, pan, master);
      return { rush, level };
    });
    // Fabric: band-limited noise beaten by a slow, uneven flutter.
    const flutterGain = gain();
    const flutterDepth = gain(0.5);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 9;
    lfo.connect(flutterDepth);
    flutterDepth.connect(flutterGain.gain);
    lfo.start();
    const fabric = gain();
    chain(loop(noise), filter('bandpass', 1400, 1.2), flutterGain, fabric, master);
    // Helicopter: blade slap (noise chopped at the blade-pass rate) and the turbine's whine.
    const slap = gain();
    const chop = ctx.createOscillator();
    chop.type = 'square';
    chop.frequency.value = 12.8;
    const chopDepth = gain(0.5);
    chop.connect(chopDepth);
    chopDepth.connect(slap.gain);
    chop.start();
    const heli = gain();
    chain(loop(noise), filter('lowpass', 520, 1.4), slap, heli, master);
    const whine = ctx.createOscillator();
    whine.type = 'sawtooth';
    whine.frequency.value = 1780;
    const whineGain = gain(0.035);
    chain(whine, filter('bandpass', 1780, 8), whineGain, heli);
    whine.start();
    const thump = ctx.createOscillator();
    thump.frequency.value = 25.6;
    const thumpGain = gain(0.25);
    chain(thump, thumpGain, heli);
    thump.start();
    return { master, roarGain, ears, flutterGain, flutterDepth, fabric, lfo, heli, noise };
  }

  /** The radio's squelch: a short burst of static. */
  function crackle() {
    if (!nodes) return;
    const t = ctx.currentTime, src = ctx.createBufferSource(), g = gain();
    src.buffer = nodes.noise;
    g.gain.setValueAtTime(0.13, t);
    g.gain.setValueAtTime(0.13, t + 0.07);
    g.gain.linearRampToValueAtTime(0, t + 0.1);
    chain(src, filter('bandpass', 2300, 1.6), g, nodes.master);
    src.start(t, Math.random() * 3);
    src.stop(t + 0.12);
  }

  const smooth = (param, value, time = 0.12) => param.setTargetAtTime(value, ctx.currentTime, time);

  return {
    start() {
      if (!ctx) {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!Context) return;
        ctx = new Context();
        nodes = build();
      }
      if (ctx.state === 'suspended') ctx.resume();
    },
    get running() {
      return !!ctx && ctx.state === 'running';
    },
    /**
     * airspeed m/s; canopy 0..1 (how open it is); flutter 0..1 (brakes, turns, the opening);
     * heliDistance m (Infinity for none); falling 0..1; ears: how far each (left, right) is turned into the wind, -1..1.
     */
    update({ airspeed, canopy, flutter, heliDistance, falling = 0, ears = [0, 0] }) {
      if (!nodes) return;
      const k = Math.min(1, airspeed / 60);
      const t = ctx.currentTime;
      // Never steady: the air tumbles past you.
      const gust = 1 + 0.16 * Math.sin(t * 1.9) * Math.sin(t * 0.73 + 1) + 0.12 * k * Math.sin(t * 7.1 + Math.sin(t * 2.7) * 2) + 0.1 * k * (Math.random() - 0.5);
      // Under a canopy the ears are out of the freefall blast: the same airspeed sounds calmer.
      const exposure = 1 - 0.6 * canopy;
      smooth(nodes.roarGain.gain, 1.15 * k * k * exposure * gust, 0.06);
      nodes.ears.forEach((ear, i) => {
        const facing = 1 + 0.45 * ears[i];
        smooth(ear.level.gain, 0.42 * Math.pow(k, 1.4) * exposure * gust * facing, 0.08);
        smooth(ear.rush.frequency, (420 + 2500 * k) * (1 + 0.18 * ears[i]) * gust, 0.1);
      });
      // Cloth: your suit's sleeves and legs in freefall, the canopy overhead after.
      smooth(nodes.fabric.gain, Math.max(canopy * (0.035 + 0.25 * flutter), falling * 0.17 * k));
      smooth(nodes.lfo.frequency, falling ? 15 + 5 * gust * k : 6 + 14 * flutter);
      const heli = Number.isFinite(heliDistance) ? Math.min(1, 12 / Math.max(6, heliDistance)) : 0;
      smooth(nodes.heli.gain, 0.55 * heli, 0.3);
    },
    /** Church bells, some way off: two bells, a dozen strokes. */
    bells() {
      if (!nodes) return;
      const far = gain(0.11);
      chain(far, filter('lowpass', 2100), nodes.master);
      for (let i = 0; i < 14; i++) {
        const f = i % 2 ? 262 : 330;
        const at = ctx.currentTime + 0.2 + i * 1.15 + Math.random() * 0.04;
        // A bell's own partials: hum, prime, tierce, quint, nominal and above.
        for (const [ratio, loud, ring] of [[0.5, 0.5, 6], [1, 0.55, 4], [1.2, 0.5, 3], [1.5, 0.22, 2.4], [2, 0.6, 2.2], [2.67, 0.25, 1.3], [3.01, 0.2, 1]]) {
          const o = ctx.createOscillator();
          o.frequency.value = f * ratio * (1 + (Math.random() - 0.5) * 0.002);
          const g = gain();
          g.gain.setValueAtTime(0, at);
          g.gain.linearRampToValueAtTime(loud * (i < 2 ? 0.5 : 1), at + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0005, at + ring);
          chain(o, g, far);
          o.start(at);
          o.stop(at + ring + 0.1);
        }
      }
    },
    /** A bird or two, near the ground. */
    bird() {
      if (!nodes) return;
      const pan = ctx.createStereoPanner?.();
      if (!pan) return;
      pan.pan.value = Math.random() * 1.6 - 0.8;
      const out = gain(0.02 + Math.random() * 0.025);
      chain(out, pan, nodes.master);
      const base = 2800 + Math.random() * 1800, notes = 3 + Math.floor(Math.random() * 5);
      for (let i = 0; i < notes; i++) {
        const at = ctx.currentTime + i * (0.11 + Math.random() * 0.05), o = ctx.createOscillator(), g = gain(), f = base * (0.85 + Math.random() * 0.4);
        o.frequency.setValueAtTime(f, at);
        o.frequency.exponentialRampToValueAtTime(f * (0.75 + Math.random() * 0.55), at + 0.09);
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(1, at + 0.012);
        g.gain.linearRampToValueAtTime(0, at + 0.095);
        chain(o, g, out);
        o.start(at);
        o.stop(at + 0.12);
      }
    },
    /** Something soft coming down on the grass: the canopy, settling. */
    settle() {
      if (!nodes) return;
      const t = ctx.currentTime, src = ctx.createBufferSource(), g = gain();
      src.buffer = nodes.noise;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.35);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.9);
      chain(src, filter('bandpass', 1500, 0.6), g, nodes.master);
      src.start(t, Math.random() * 3);
      src.stop(t + 2);
    },
    /** The canopy opening: two seconds of violent flapping, then the snap of the slider coming down. */
    opening() {
      if (!nodes) return;
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = nodes.noise;
      const f = filter('bandpass', 900, 0.8);
      const g = gain();
      const flap = ctx.createOscillator();
      flap.frequency.setValueAtTime(22, t);
      flap.frequency.linearRampToValueAtTime(8, t + 2.4);
      const depth = gain(0.6);
      flap.connect(depth);
      depth.connect(g.gain);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.7, t + 1.4);
      g.gain.linearRampToValueAtTime(0.9, t + 2.2);
      g.gain.exponentialRampToValueAtTime(0.01, t + 3.4);
      chain(src, f, g, nodes.master);
      src.start(t, Math.random());
      flap.start(t);
      src.stop(t + 3.5);
      flap.stop(t + 3.5);
    },
    /** The audible altimeter: `count` beeps, or one long tone. */
    beep(count = 1, long = false) {
      if (!nodes) return;
      const t = ctx.currentTime;
      for (let i = 0; i < count; i++) {
        const o = ctx.createOscillator();
        o.frequency.value = 2900;
        const g = gain();
        const at = t + i * 0.22;
        const length = long ? 1.6 : 0.13;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(0.25, at + 0.01);
        g.gain.setValueAtTime(0.25, at + length - 0.02);
        g.gain.linearRampToValueAtTime(0, at + length);
        chain(o, g, nodes.master);
        o.start(at);
        o.stop(at + length + 0.05);
      }
    },
    /** Landing: a thud whose weight follows the sink rate. */
    thud(sink) {
      if (!nodes) return;
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = nodes.noise;
      const g = gain();
      g.gain.setValueAtTime(Math.min(1, 0.2 + sink * 0.15), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      chain(src, filter('lowpass', 160 + sink * 40), g, nodes.master);
      src.start(t);
      src.stop(t + 0.6);
    },
    /** A short instruction, spoken where the browser can (the radio instructor on the ground). */
    say(text) {
      try {
        if (!('speechSynthesis' in window)) return;
        speechSynthesis.cancel();
        crackle();
        const u = new SpeechSynthesisUtterance(text);
        // The least robotic voice there is.
        const voices = speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang));
        u.voice = voices.find((v) => /natural|neural|premium|enhanced/i.test(v.name)) ?? voices.find((v) => /google uk english male|daniel|google us/i.test(v.name)) ?? null;
        u.onend = crackle;
        u.rate = 1.05;
        u.volume = 1;
        speechSynthesis.speak(u);
      } catch {
        // Speech is a nicety; the wrist shows the same words.
      }
    },
  };
}
