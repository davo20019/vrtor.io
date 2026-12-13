// What you hear: water running in the street fountains (they never stopped), the murmur of the Forum, a cart grinding
// over the paving now and then, masons tapping at the west colonnade, swallows, the house's garden jets, your own
// steps. All made here from noise (no files), and nothing starts until you press something, as browsers ask.
// Off is remembered.
const KEY = 'vrtor.pomp.sound';

export function createAudio() {
  let ctx = null, master = null, noise = null, on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch {}
  const beds = {};
  let cart = 6, chisel = 2, bird = 3, here = { x: 0, y: 0, z: 0 };
  let mix = { water: 0, crowd: 0, garden: 0, inside: 0, masons: 0 };

  function build() {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = on ? 0.9 : 0; master.connect(ctx.destination);
    noise = makeNoise(ctx, 6);
    beds.water = bed([['bandpass', 900, 0.5], ['highshelf', 3000, 0, 4]], 0.08, 0.9, 0.25);
    beds.garden = bed([['bandpass', 1800, 0.7]], 0.04, 1.4, 0.3);
    // Voices far off: a low band of noise with a slow, uneven swell.
    beds.crowd = bed([['bandpass', 420, 1.2], ['lowpass', 900, 0.7]], 0.09, 0.13, 0.7);
    beds.inside = bed([['lowpass', 140, 0.7]], 0.05, 0.05, 0.2);
    beds.air = bed([['bandpass', 300, 0.4], ['lowpass', 700, 0.4]], 0.04, 0.07, 0.6);
    beds.air.out.gain.value = 0.04;
  }

  function bed(filters, level, rate, depth) {
    const src = ctx.createBufferSource();
    src.buffer = noise; src.loop = true;
    let node = src;
    for (const [type, f, q, gain] of filters) {
      const b = ctx.createBiquadFilter();
      b.type = type; b.frequency.value = f; b.Q.value = q; if (gain) b.gain.value = gain;
      node = node.connect(b);
    }
    const swell = ctx.createGain(); swell.gain.value = 1 - depth / 2;
    const lfo = ctx.createOscillator(); lfo.frequency.value = rate;
    const amt = ctx.createGain(); amt.gain.value = depth / 2;
    lfo.connect(amt).connect(swell.gain);
    const out = ctx.createGain(); out.gain.value = 0;
    node.connect(swell).connect(out).connect(master);
    src.start(0, Math.random() * 5); lfo.start();
    return { out, level };
  }

  function burst(freq, q, gain, ms, { type = 'bandpass', pan = 0, at = 0 } = {}) {
    if (!ctx || !on) return;
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource(); src.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (p) { p.pan.value = pan; src.connect(f).connect(g).connect(p).connect(master); } else src.connect(f).connect(g).connect(master);
    src.start(t, Math.random() * 4, ms / 1000 + 0.05);
  }

  /** A cart: iron tyres grinding on the lava blocks, the joints knocking, passing somewhere along the street. */
  function passCart(level) {
    const n = 14 + Math.floor(Math.random() * 10), pan = Math.random() * 1.6 - 0.8;
    for (let k = 0; k < n; k++) {
      const rise = Math.sin((k / n) * Math.PI);
      burst(180 + Math.random() * 120, 2, 0.05 * level * rise, 140, { at: k * 0.16, pan: pan * (1 - k / n) });
      if (Math.random() < 0.5) burst(900 + Math.random() * 600, 6, 0.03 * level * rise, 40, { at: k * 0.16 + 0.07, pan });
    }
  }

  return {
    get on() { return on; },
    unlock() {
      if (!ctx) build();
      if (ctx?.state === 'suspended') ctx.resume().catch(() => undefined);
    },
    setOn(v) {
      on = v;
      try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch {}
      if (master) master.gain.setTargetAtTime(v ? 0.9 : 0, ctx.currentTime, 0.1);
    },
    /**
     * Each frame, where you are: `near` is how close the nearest street fountain is (m), `forum` whether you're in
     * the square, `house` whether you're inside the Vettii's walls, `garden` how close to its jets.
     */
    update(dt, { near = 99, forum = false, house = false, garden = 99, masons = 99 }) {
      if (!ctx) return;
      const t = ctx.currentTime;
      mix = {
        water: house ? 0 : Math.max(0, 1 - near / 18) ** 1.5,
        garden: house ? Math.max(0.15, 1 - garden / 14) : 0,
        crowd: forum ? 1 : house ? 0.12 : 0.35,
        inside: house ? 1 : 0,
      };
      for (const [k, v] of Object.entries(mix)) beds[k]?.out.gain.setTargetAtTime(v * beds[k].level, t, 0.4);
      cart -= dt;
      if (cart < 0) { cart = 9 + Math.random() * 22; if (!house) passCart(forum ? 0.4 : 1); }
      chisel -= dt;
      if (chisel < 0) {
        const m = Math.max(0, 1 - masons / 60);
        chisel = 0.55 + Math.random() * 0.5 + (Math.random() < 0.15 ? 3 : 0);
        if (m > 0) burst(2400 + Math.random() * 900, 9, 0.05 * m, 60, { pan: -0.4 });
      }
      bird -= dt;
      if (bird < 0) {
        bird = 2 + Math.random() * 7;
        const n = 2 + Math.floor(Math.random() * 4), pan = Math.random() * 2 - 1;
        for (let k = 0; k < n; k++) {
          const o = ctx.createOscillator(), g = ctx.createGain(), s = t + k * 0.11, p = ctx.createStereoPanner?.();
          o.type = 'sine'; o.frequency.setValueAtTime(4200 + Math.random() * 1200, s); o.frequency.exponentialRampToValueAtTime(2600 + Math.random() * 600, s + 0.07);
          g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(on ? 0.012 : 0, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.08);
          if (p) { p.pan.value = pan; o.connect(g).connect(p).connect(master); } else o.connect(g).connect(master);
          o.start(s); o.stop(s + 0.1);
        }
      }
    },
    /** A footstep: hobnails on lava out in the street, a softer scuff on the house's floors. */
    step(house) {
      burst(house ? 420 + Math.random() * 100 : 2200 + Math.random() * 1200, house ? 1.4 : 2.5, house ? 0.07 : 0.05, house ? 110 : 70);
    },
  };
}

function makeNoise(ctx, seconds) {
  const n = Math.round(seconds * ctx.sampleRate), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  let low = 0;
  for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; low = low * 0.96 + w * 0.04; d[i] = low * 5 + w * 0.12; }
  const f = Math.round(0.3 * ctx.sampleRate);
  for (let i = 0; i < f; i++) { const k = i / f; d[n - f + i] = d[n - f + i] * (1 - k) + d[i] * k; }
  return b;
}
