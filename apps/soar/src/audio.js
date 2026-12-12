// Every sound is made here from noise and oscillators (Web Audio), so there are no recordings to license, and each comes
// from where it really is (HRTF panning, so you can hear which way a waterfall is with your eyes shut):
//   the air going past you, rising with your speed, louder in the ear turned into it; your feathers fluttering in a dive;
//   the rush of each downstroke; the waterfalls, each from its foot, the tall free-falling ones a hiss of spray and the
//   cascades a rumble; the Weisse Lütschine down the valley floor; cowbells on the alps of Mürren, Gimmelwald, Wengen and
//   Isenfluh; Lauterbrunnen's church bell striking the hours; alpine choughs round the birds' thermals; small birds in
//   the woods when you're low.
// Browsers start audio only after a click or a button press: call start() from one.

export function createAudio() {
  let ctx = null;
  let nodes = null;
  const sources = [];        // positional loops: waterfalls and the river
  const herds = [];          // cowbells
  let church = null;

  function noiseBuffer(seconds, brown = false) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.5;
      } else {
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.2;
      }
    }
    // A loop with no click where it joins.
    const fade = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      data[i] = data[i] * k + data[data.length - fade + i] * (1 - k);
    }
    return buffer;
  }
  function loop(buffer) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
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
  function panner(ref, max = 6000, rolloff = 1) {
    const p = ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = ref;
    p.maxDistance = max;
    p.rolloffFactor = rolloff;
    return p;
  }
  const chain = (...list) => list.reduce((a, b) => (a.connect(b), b));
  const place = (p, x, y, z) => {
    if (p.positionX) {
      p.positionX.setTargetAtTime(x, ctx.currentTime, 0.05);
      p.positionY.setTargetAtTime(y, ctx.currentTime, 0.05);
      p.positionZ.setTargetAtTime(z, ctx.currentTime, 0.05);
    } else p.setPosition(x, y, z);
  };

  function build() {
    const master = gain(0.9);
    const squash = ctx.createDynamicsCompressor();
    squash.threshold.value = -16;
    squash.ratio.value = 4;
    chain(master, squash, ctx.destination);
    const noise = noiseBuffer(7);
    const brown = noiseBuffer(9, true);
    // The air past you: a low roar all round, and in each ear its own rush, brighter with speed.
    const roarGain = gain();
    chain(loop(noise), filter('lowpass', 190), roarGain, master);
    const ears = [-1, 1].map((side) => {
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : gain(1);
      if (pan.pan) pan.pan.value = side * 0.85;
      const rush = filter('bandpass', 700, 0.45);
      const level = gain();
      chain(loop(noise), rush, level, pan, master);
      return { rush, level };
    });
    // Feathers: a fast flutter at the trailing edge, in a dive.
    const flutterGain = gain();
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 24;
    const depth = gain(0.5);
    lfo.connect(depth);
    depth.connect(flutterGain.gain);
    lfo.start();
    const feathers = gain();
    chain(loop(noise), filter('bandpass', 1900, 1.1), flutterGain, feathers, master);
    // The world's sounds, through one bus so the wind can cover them when you're fast.
    const world = gain(1);
    chain(world, master);
    return { master, world, roarGain, ears, feathers, lfo, noise, brown };
  }

  /** A waterfall or the river: noise shaped by its kind, at a place. */
  function waterSource({ x, y, z, kind, size }) {
    const p = panner(kind === 'river' ? 30 : 25 + size * 0.15, 6000, kind === 'river' ? 1.2 : 0.9);
    place(p, x, y, -z);
    const g = gain(0);
    if (kind === 'spray') {
      // A tall free fall arrives as spray: a broad hiss, and a soft thud underneath.
      const a = gain(0.9), b = gain(0.5);
      chain(loop(nodes.noise), filter('highpass', 700), filter('lowpass', 5200), a, g);
      chain(loop(nodes.brown), filter('lowpass', 260), b, g);
    } else if (kind === 'river') {
      const a = gain(0.7), b = gain(0.8);
      chain(loop(nodes.noise), filter('bandpass', 1100, 0.5), a, g);
      chain(loop(nodes.brown), filter('lowpass', 420), b, g);
    } else {
      // Water landing on rock, down a cascade: a deep rumble and a rushing roar.
      const a = gain(0.7), b = gain(1.1);
      chain(loop(nodes.noise), filter('bandpass', 650, 0.4), a, g);
      chain(loop(nodes.brown), filter('lowpass', 320), b, g);
    }
    chain(g, p, nodes.world);
    return { p, g, kind, size, x, y, z, loud: kind === 'river' ? 0.5 : 0.35 + Math.min(1, size / 300) * 0.65 };
  }

  /** One cow's bell: a tin bell's partials, out of tune with each other as real ones are, and a clank. */
  function bell(out, f, loud, at) {
    for (const [ratio, l, ring] of [[1, 1, 0.9], [2.31, 0.55, 0.55], [3.94, 0.4, 0.35], [5.42, 0.25, 0.25], [7.15, 0.15, 0.18]]) {
      const o = ctx.createOscillator();
      o.frequency.value = f * ratio * (1 + (Math.random() - 0.5) * 0.004);
      const g = gain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(loud * l * 0.22, at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0005, at + ring * (0.7 + Math.random() * 0.6));
      chain(o, g, out);
      o.start(at);
      o.stop(at + ring * 1.4 + 0.05);
    }
    const src = ctx.createBufferSource(), g = gain();
    src.buffer = nodes.noise;
    g.gain.setValueAtTime(loud * 0.12, at);
    g.gain.exponentialRampToValueAtTime(0.0005, at + 0.05);
    chain(src, filter('bandpass', f * 3, 2), g, out);
    src.start(at, Math.random() * 3);
    src.stop(at + 0.07);
  }

  const smooth = (param, value, time = 0.12) => param.setTargetAtTime(value, ctx.currentTime, time);

  return {
    start() {
      if (!ctx) {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!Context) return;
        ctx = new Context();
        nodes = build();
        for (const s of pending.water) sources.push(waterSource(s));
        for (const h of pending.herds) {
          const herd = { ...h, out: gain(1), p: panner(18, 2500, 1.1) };
          place(herd.p, h.x, h.y, -h.z);
          chain(herd.out, herd.p, nodes.world);
          herd.cows = Array.from({ length: 5 + Math.floor(Math.random() * 6) }, () => ({ f: 480 + Math.random() * 900, loud: 0.5 + Math.random() * 0.5, next: Math.random() * 6 }));
          herds.push(herd);
        }
        if (pending.church) {
          church = { ...pending.church, p: panner(60, 8000, 1), next: 0 };
          place(church.p, church.x, church.y, -church.z);
          church.out = gain(1);
          chain(church.out, filter('lowpass', 2600), church.p, nodes.world);
        }
      }
      if (ctx.state === 'suspended') ctx.resume();
    },
    get running() {
      return !!ctx && ctx.state === 'running';
    },
    /** Waterfalls and the river ({ x, y, z, kind: 'spray' | 'cascade' | 'river', size }), cowbell herds and the church, in world metres. */
    setPlaces({ water = [], herds: h = [], church: c = null }) {
      pending.water = water;
      pending.herds = h;
      pending.church = c;
    },
    /**
     * airspeed m/s; ears: how far each (left, right) is turned into the air, -1..1; stroke 0..1.5 (a downstroke now);
     * listener: { x, y, z, fx, fy, fz, ux, uy, uz }; river: the nearest point of the river ({ x, y, z }); agl m; t seconds.
     */
    update({ airspeed, ears = [0, 0], dive = 0, listener, river, agl, t }) {
      if (!nodes) return;
      const now = ctx.currentTime;
      const k = Math.min(1, airspeed / 45);
      const gust = 1 + 0.15 * Math.sin(now * 1.7) * Math.sin(now * 0.61 + 1) + 0.1 * k * Math.sin(now * 6.3 + Math.sin(now * 2.3) * 2);
      smooth(nodes.roarGain.gain, 1.2 * k * k * gust, 0.08);
      nodes.ears.forEach((ear, i) => {
        const facing = 1 + 0.5 * ears[i];
        // A faint breath of air even standing still on the edge.
        smooth(ear.level.gain, (0.015 + 0.5 * Math.pow(k, 1.35)) * gust * facing, 0.1);
        smooth(ear.rush.frequency, (380 + 2600 * k) * (1 + 0.18 * ears[i]) * gust, 0.12);
      });
      smooth(nodes.feathers.gain, 0.14 * Math.max(0, k - 0.45) * (0.5 + dive), 0.1);
      smooth(nodes.lfo.frequency, 16 + 22 * k);
      // Fast, the wind in your ears covers the world.
      smooth(nodes.world.gain, 1 - 0.55 * k * k, 0.2);

      const L = ctx.listener;
      if (L.positionX) {
        L.positionX.setTargetAtTime(listener.x, now, 0.02); L.positionY.setTargetAtTime(listener.y, now, 0.02); L.positionZ.setTargetAtTime(-listener.z, now, 0.02);
        L.forwardX.setTargetAtTime(listener.fx, now, 0.02); L.forwardY.setTargetAtTime(listener.fy, now, 0.02); L.forwardZ.setTargetAtTime(-listener.fz, now, 0.02);
        L.upX.setTargetAtTime(listener.ux, now, 0.02); L.upY.setTargetAtTime(listener.uy, now, 0.02); L.upZ.setTargetAtTime(-listener.uz, now, 0.02);
      } else {
        L.setPosition(listener.x, listener.y, -listener.z);
        L.setOrientation(listener.fx, listener.fy, -listener.fz, listener.ux, listener.uy, -listener.uz);
      }
      // Babylon's world is left-handed and Web Audio's right-handed: every z is flipped going in.
      for (const s of sources) {
        if (s.kind === 'river' && river) {
          place(s.p, river.x, river.y, -river.z);
          smooth(s.g.gain, s.loud, 0.3);
          continue;
        }
        const d = Math.hypot(s.x - listener.x, s.y - listener.y, s.z - listener.z);
        smooth(s.g.gain, d < 5000 ? s.loud : 0, 0.4);
      }
      // Cowbells: a cow moves her head and rings a few times, then grazes quietly a while.
      for (const h of herds) {
        const d = Math.hypot(h.x - listener.x, h.z - listener.z);
        if (d > 1600) continue;
        for (const cow of h.cows) {
          if (t < cow.next) continue;
          const rings = 1 + Math.floor(Math.random() * 4);
          for (let i = 0; i < rings; i++) bell(h.out, cow.f, cow.loud, now + i * (0.28 + Math.random() * 0.25));
          cow.next = t + rings * 0.4 + 1.5 + Math.random() * 9;
        }
      }
      // The church in Lauterbrunnen strikes the hours and quarters (a minute of flight counts as a quarter hour here,
      // so you hear it).
      if (church && t > church.next) {
        const d = Math.hypot(church.x - listener.x, church.z - listener.z);
        church.next = t + 75;
        if (d < 5000) {
          const strokes = 2 + Math.floor(Math.random() * 4);
          for (let i = 0; i < strokes; i++) {
            const at = now + 0.1 + i * 1.6;
            for (const [ratio, loud, ring] of [[0.5, 0.45, 7], [1, 0.55, 4.5], [1.19, 0.5, 3.2], [1.5, 0.22, 2.5], [2, 0.6, 2.3], [2.66, 0.22, 1.4], [3.02, 0.18, 1]]) {
              const o = ctx.createOscillator();
              o.frequency.value = 311 * ratio * (1 + (Math.random() - 0.5) * 0.002);
              const g = gain();
              g.gain.setValueAtTime(0, at);
              g.gain.linearRampToValueAtTime(loud * 0.9, at + 0.006);
              g.gain.exponentialRampToValueAtTime(0.0004, at + ring);
              chain(o, g, church.out);
              o.start(at);
              o.stop(at + ring + 0.1);
            }
          }
        }
      }
    },
    /** A downstroke starting, `strength` 0..1.5: air pushed hard past the feathers. */
    stroke(strength) {
      if (!nodes) return;
      const t = ctx.currentTime, src = ctx.createBufferSource(), g = gain(), f = filter('bandpass', 380 + 260 * strength, 0.8);
      src.buffer = nodes.noise;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.35 * Math.min(1.2, strength), t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      f.frequency.setValueAtTime(300 + 300 * strength, t);
      f.frequency.exponentialRampToValueAtTime(160, t + 0.4);
      chain(src, f, g, nodes.master);
      src.start(t, Math.random() * 3);
      src.stop(t + 0.5);
    },
    /** An alpine chough, from (x, y, z): a rippling, whistled "chirrish", high and liquid. */
    chough(x, y, z) {
      if (!nodes) return;
      const p = panner(12, 900, 1.2);
      place(p, x, y, -z);
      const out = gain(0.5);
      chain(out, p, nodes.world);
      const at0 = ctx.currentTime + Math.random() * 0.2, calls = 1 + Math.floor(Math.random() * 3);
      for (let c = 0; c < calls; c++) {
        const at = at0 + c * (0.32 + Math.random() * 0.2), o = ctx.createOscillator(), g = gain(), trill = ctx.createOscillator(), td = gain(240);
        const f = 2300 + Math.random() * 500;
        o.frequency.setValueAtTime(f * 0.86, at);
        o.frequency.exponentialRampToValueAtTime(f * 1.12, at + 0.1);
        o.frequency.exponentialRampToValueAtTime(f * 0.95, at + 0.24);
        trill.frequency.value = 38 + Math.random() * 10;
        chain(trill, td, o.frequency);
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(0.5, at + 0.03);
        g.gain.linearRampToValueAtTime(0.3, at + 0.18);
        g.gain.linearRampToValueAtTime(0, at + 0.26);
        chain(o, filter('bandpass', f, 1.5), g, out);
        o.start(at); trill.start(at);
        o.stop(at + 0.3); trill.stop(at + 0.3);
      }
    },
    /** A small bird singing in the woods below you. */
    songbird(x, y, z) {
      if (!nodes) return;
      const p = panner(6, 500, 1.4);
      place(p, x, y, -z);
      const out = gain(0.35);
      chain(out, p, nodes.world);
      const base = 2800 + Math.random() * 1800, notes = 3 + Math.floor(Math.random() * 7);
      for (let i = 0; i < notes; i++) {
        const at = ctx.currentTime + i * (0.1 + Math.random() * 0.06), o = ctx.createOscillator(), g = gain(), f = base * (0.85 + Math.random() * 0.4);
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
    /** Feet on the grass. */
    land(speed) {
      if (!nodes) return;
      const t = ctx.currentTime;
      for (let i = 0; i < 3; i++) {
        const src = ctx.createBufferSource(), g = gain(), at = t + i * 0.28;
        src.buffer = nodes.noise;
        g.gain.setValueAtTime(Math.min(0.5, 0.12 + speed * 0.05) * (1 - i * 0.25), at);
        g.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
        chain(src, filter('bandpass', 900, 0.9), g, nodes.master);
        src.start(at, Math.random() * 3);
        src.stop(at + 0.2);
      }
    },
  };
}
const pending = { water: [], herds: [], church: null };
